// The governance feed (the dividing rule, owner decision of 1 Dec 2026; migration 355; docs/OBSERVATORIES.md §29): the
// Geopolitics collectors now feed the GLOBAL AI LAW & STANDARDS DATABASE, not the observatory.
//   * Federal Register API (us-federal-register-bis): each BIS rule that meets the written inclusion rule (collect.ts:
//     FR_RELEVANT, FR_EXCLUDED, FR_PROCEDURAL; quote = the abstract's first two sentences) becomes a Law & Standards CANDIDATE
//     through the normal intake — an intel_proposals row (status 'pending', kind 'legal', subtype 'export_control') with the
//     Federal Register's own words as evidence — decided by a person in the verification queue.
//   * Official pages of the curated list (int-obs-geopolitics-official-pages, curated.ts): a THRESHOLD becomes a candidate
//     value of the AI Law Provision Matrix's threshold provision (lpm_threshold_values), attached to its instrument's Law &
//     Standards record — or, when the instrument has none, to a Law & Standards candidate created for it; an EXPORT CONTROL or
//     CHIP MEASURE becomes a Law & Standards candidate (subtype export_control or chip_policy).
// Never twice: a rule already proposed or recorded (same Federal Register number or official address), or a value already
// held (same source, value, unit and article), is not proposed again. Nothing is published; no AI. Monthly cycle only; the
// sources' own frequency (src_sources.frequency_hours) sets how often.
import { z } from 'zod';
import type { Db } from '../../../db.js';
import type { Fetcher } from '../../../core/http.js';
import { collectSource, NotCollectableError } from '../../connectors/registry.js';
import type { CollectedItem } from '../../connectors/types.js';
import { defineJob } from '../../jobs/registry.js';
import { PermanentJobError } from '../../jobs/queue.js';
import { collectable } from '../../sources/vocab.js';
import { linkSources } from '../../observatories/link-sources.js';
import { CURATED_MEASURES, FR_STATUS, type CuratedMeasure } from './curated.js';
import { FR_SOURCE, PAGES_SOURCE, firstSentences } from './collect.js';
import { jobStamp } from '../../jobs/context.js';

export const GOVERNANCE_FEED_SOURCES = [FR_SOURCE, PAGES_SOURCE];
const LS_STATUS: Record<string, string> = { in_force: 'in_force', applies_from: 'adopted', adopted: 'adopted', announced: 'announced', revoked: 'repealed', rescinded: 'repealed' };
const day = (d: string | null | undefined) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);

export type FeedStats = { source_id: string; ok: boolean; error: string | null; error_class: string | null; items: number; proposals: number; values: number; existing: number; refused: number; documents: number; notes: string[] };

/** A Law & Standards candidate (intel_proposals, pending) — or the existing proposal/record of the same instrument. */
async function proposeInstrument(db: Db, p: { title: string; country: string; subtype: string; url: string; quote: string; publisher: string; event_date: string | null; effective_date?: string | null;
  status?: string | null; fr?: string | null; key: string; measure_type?: string | null; issuing_body?: string | null; reason: string }): Promise<{ proposal_id: string | null; record_id: string | null; created: boolean }> {
  const rec = (await db.query<{ id: string }>(`SELECT id::text AS id FROM intel_records WHERE deleted_at IS NULL AND (official_url = $1 OR ($2::text IS NOT NULL AND gazette_ref = 'Federal Register ' || $2)) LIMIT 1`, [p.url, p.fr ?? null])).rows[0];
  if (rec) return { proposal_id: null, record_id: rec.id, created: false };
  const prop = (await db.query<{ id: string }>(`SELECT id::text AS id FROM intel_proposals WHERE action = 'create' AND status IN ('pending','needs_research','approved')
      AND (extras->>'feed_key' = $1 OR ($2::text IS NOT NULL AND extras->>'fr_document_number' = $2) OR fields->>'official_url' = $3) ORDER BY created_at LIMIT 1`, [p.key, p.fr ?? null, p.url])).rows[0];
  if (prop) return { proposal_id: prop.id, record_id: null, created: false };
  const fields = Object.fromEntries(Object.entries({ kind: 'legal', subtype: p.subtype, title: p.title, status: p.status ? LS_STATUS[p.status] ?? null : null, published_on: day(p.event_date), in_force_on: day(p.effective_date),
    official_url: p.url, gazette_ref: p.fr ? `Federal Register ${p.fr}` : null }).filter(([, v]) => v != null));
  const r = await db.query<{ id: string }>(`INSERT INTO intel_proposals (target_type, action, country, kind, title, fields, extras, evidence, checks, confidence, impact, review_reasons, status, origin, run_id, collector_job_id)
    VALUES ('record','create',$1,'legal',$2,$3::jsonb,$4::jsonb,$5::jsonb,$6::jsonb,'high','normal',$7,'pending','collector:governance-feed',$8,$9) RETURNING id::text AS id`,
    [p.country, p.title, JSON.stringify(fields),
      JSON.stringify({ feed: 'governance-feed', feed_key: p.key, fr_document_number: p.fr ?? null, measure_type: p.measure_type ?? null, issuing_body: p.issuing_body ?? null, event_date: p.event_date, effective_date: p.effective_date ?? null }),
      JSON.stringify([{ field: 'title', claim: p.title, quote: p.quote, url: p.url, source_title: p.title, publisher: p.publisher, published_on: day(p.event_date), quote_found: true }]),
      JSON.stringify({ quote_rule: 'found word for word by the collector', checked_on: new Date().toISOString().slice(0, 10) }), [p.reason], jobStamp().runId, jobStamp().jobId]);
  return { proposal_id: r.rows[0]!.id, record_id: null, created: true };
}

/** A candidate threshold value of the Provision Matrix, attached to the instrument's record (or its candidate). */
async function proposeThreshold(db: Db, m: CuratedMeasure, stats: FeedStats) {
  const held = (await db.query(`SELECT 1 FROM lpm_threshold_values WHERE origin_key = $1 OR (source_url = $2 AND value_log10 = $3 AND unit = $4 AND article = $5)`,
    [`curated:${m.key}`, m.source_url, m.threshold_log10, m.threshold_unit, m.article])).rows.length;
  if (held) { stats.existing++; return; }
  let record_id: string | null = null, proposal_id: string | null = null;
  if (m.ls_record_id && (await db.query(`SELECT 1 FROM intel_records WHERE id::text = $1 AND deleted_at IS NULL`, [m.ls_record_id])).rows.length) record_id = m.ls_record_id;
  else {
    const fr = /\/(\d{4}-\d{5})\.pdf$/.exec(m.source_url)?.[1] ?? null;
    const p = await proposeInstrument(db, { title: m.instrument_title, country: m.jurisdiction, subtype: m.measure_type === 'compute_threshold' && fr ? 'export_control' : 'regulation', url: m.source_url, quote: m.source_quote,
      publisher: m.source_publisher, event_date: m.event_date, effective_date: m.effective_date, status: m.status, fr, key: `curated:${m.key}:instrument`, reason: 'an instrument carrying a legal threshold (governance feed)' });
    record_id = p.record_id; proposal_id = p.proposal_id; if (p.created) stats.proposals++;
  }
  await db.query(`INSERT INTO lpm_threshold_values (record_id, proposal_id, law_id, value_text, value_log10, unit, triggers, article, quote, source_url, source_publisher, status, status_quote, status_url,
      event_date, effective_date, date_basis, jurisdiction, title, verification, state, origin, origin_key, run_id, collector_job_id)
    VALUES ($1::uuid,$2::uuid,(SELECT id FROM lpm_laws WHERE record_id = $1::uuid),$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'stated in the instrument or by its issuing authority',$16,$17,$18::jsonb,'candidate',$19,$20,$21,$22)`,
    [record_id, proposal_id, m.threshold_text, m.threshold_log10, m.threshold_unit, m.threshold_triggers ?? null, m.article, m.source_quote, m.source_url, m.source_publisher, m.status ?? null, m.status_quote ?? null, m.status_url ?? null,
      m.event_date, m.effective_date ?? null, m.jurisdiction, m.title, JSON.stringify({ quote_rule: 'found word for word by the collector', checked_on: new Date().toISOString().slice(0, 10) }), `collector:${PAGES_SOURCE}`, `curated:${m.key}`, jobStamp().runId, jobStamp().jobId]);
  stats.values++;
}

/** Turn the items of a feed source into Law & Standards candidates (also used by tests with items in hand). */
export async function governanceCandidates(db: Db, sourceId: string, items: CollectedItem[], stats: FeedStats) {
  for (const it of items) {
    const f = (it.fields ?? {}) as Record<string, any>;
    try {
      if (sourceId === FR_SOURCE) {
        const st = FR_STATUS[f.fr];
        const r = await proposeInstrument(db, { title: String(it.title), country: 'US', subtype: 'export_control', url: String(it.url), quote: firstSentences(String(f.abstract)), publisher: 'Federal Register',
          event_date: it.published, effective_date: f.effective_on ?? null, status: st?.status ?? null, fr: f.fr, key: `fr:${f.fr}`, measure_type: f.measure_type ?? null, issuing_body: 'Bureau of Industry and Security (US Department of Commerce)',
          reason: 'a BIS rule on advanced computing or AI chips (Federal Register, written inclusion rule)' });
        if (r.created) stats.proposals++; else stats.existing++;
      } else {
        const m = CURATED_MEASURES.find((x) => x.key === f.measure);
        if (!m || m.track === 'investment') continue;   // investments are the observatory's own items (collect.ts)
        if (m.track === 'threshold') await proposeThreshold(db, m, stats);
        else {
          const r = await proposeInstrument(db, { title: m.instrument_title, country: m.jurisdiction, subtype: m.measure_type === 'subsidy_industrial' ? 'chip_policy' : 'export_control', url: m.source_url, quote: m.source_quote,
            publisher: m.source_publisher, event_date: m.event_date, effective_date: m.effective_date, status: m.status, key: `curated:${m.key}`, measure_type: m.measure_type, issuing_body: m.issuing_body,
            reason: 'an export-control or chip measure from the government\'s own page (curated list)' });
          if (r.created) stats.proposals++; else stats.existing++;
        }
      }
    } catch (e) { stats.refused++; stats.notes.push(`refused ${it.key}: ${(e as Error).message.slice(0, 160)}`); }
  }
}

export async function collectGovernanceFeed(db: Db, sourceId: string, o: { fetcher?: Fetcher; jobId?: number | null } = {}): Promise<FeedStats> {
  const link = (await db.query<any>(`SELECT l.collect, s.access FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id WHERE l.dataset = 'law-and-standards' AND l.source_id = $1`, [sourceId])).rows[0];
  if (!link || !GOVERNANCE_FEED_SOURCES.includes(sourceId)) throw new NotCollectableError(`${sourceId} is not a governance feed of Law & Standards`);
  if (!link.collect || !collectable(link.access)) throw new NotCollectableError(`${sourceId}: not collected`);
  const r = await collectSource(db, sourceId, { fetcher: o.fetcher, jobId: o.jobId ?? null, actor: 'law-and-standards governance feed', keepItems: true });
  const stats: FeedStats = { source_id: sourceId, ok: r.ok, error: r.error ?? null, error_class: r.error_class ?? null, items: r.items, proposals: 0, values: 0, existing: 0, refused: 0, documents: r.documents, notes: r.notes };
  if (r.ok) await governanceCandidates(db, sourceId, r.all ?? [], stats);
  return stats;
}

export const GOVERNANCE_FEED_COLLECT = defineJob<z.ZodObject<{ source_id: z.ZodString }>, { fetcher?: Fetcher }>({
  type: 'law_standards_governance_feed', label: 'Law & Standards: governance feed (Federal Register BIS rules, thresholds and chip measures from official pages) into the intake (candidates only; monthly cycle)',
  queue: 'collect', dataset: 'law-and-standards', area: 'hub', class: 'A',
  payload: z.object({ source_id: z.string().min(1).max(200) }), leaseMinutes: 20, maxAttempts: 3, priority: 7,
  idempotencyKey: (p) => `law-standards-governance-feed:${p.source_id}:${new Date().toISOString().slice(0, 7)}`,
  concurrencyKey: (p) => `source:${p.source_id}`,
  run: async (ctx, p) => {
    let r;
    try { r = await collectGovernanceFeed(ctx.db, p.source_id, { fetcher: ctx.deps?.fetcher, jobId: ctx.job.id }); }
    catch (e) { if (e instanceof NotCollectableError) throw new PermanentJobError(e.message, 'validation'); throw e; }
    await ctx.log(r.ok ? 'info' : 'warn', r.ok ? `${r.items} items: ${r.proposals} new Law & Standards candidates, ${r.values} threshold values, ${r.existing} already held` : `${r.error_class}: ${r.error}`);
    if (!r.ok && ['network', 'http_5xx'].includes(r.error_class ?? '')) throw Object.assign(new Error(r.error ?? 'collection failed'), { errorClass: r.error_class });
    return r;
  },
});

/** Sources due in this cycle (their own frequency_hours decides how often; the monthly cycle runs them). */
export async function governanceFeedSourcesToCollect(db: Db) {
  return (await db.query<{ id: string }>(`SELECT s.id FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id
    WHERE l.dataset = 'law-and-standards' AND l.collect AND s.enabled AND s.access IN ('public','free_registration') AND s.id = ANY($1::text[])
      AND (s.frequency_hours IS NULL OR s.last_success_at IS NULL OR s.last_success_at < now() - make_interval(hours => s.frequency_hours) + interval '2 days') ORDER BY s.id`, [GOVERNANCE_FEED_SOURCES])).rows.map((r) => r.id);
}
export const linkGovernanceFeedSources = (db: Db) => linkSources(db, 'law-and-standards', [
  { id: FR_SOURCE, collect: true, note: 'governance feed: BIS rules on advanced computing and AI from the Federal Register API (written inclusion rule) → Law & Standards candidates' },
  { id: PAGES_SOURCE, collect: true, note: 'governance feed: thresholds (Provision Matrix values) and chip measures from official pages (curated.ts) → Law & Standards candidates' },
], 'law-and-standards governance feed');
