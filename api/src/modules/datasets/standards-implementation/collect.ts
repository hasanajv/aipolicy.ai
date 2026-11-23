// Collection for the Standards Implementation Tracker (M3.19), on the shared connector interface and HTTP client (M4.3):
// each linked source with `collect` on (obs_dataset_sources) is read by its GENERIC connector (configuration only: the
// European Commission's AI Act standardisation page, whose links to Official Journal acts are kept by the link pattern),
// its documents are stored by the runner by their licence (M4.4), and every item that matches the source's written rules
// becomes a CANDIDATE in review — one per act, never two (an act already cited by a record of the tracker, under any of its
// addresses — ELI or OJ L number — is not added again). Nothing is published; no AI is used; the act itself is not fetched.
//
// A candidate holds only what the listing states: the act's address and its title as listed, the page that links it, and
// the kind "recognition in law" by keyword rule. It never fills which standard, which version, what the act states, or a
// claim: a person reads the act and records the reference, the version and the official reference with their source.
import { z } from 'zod';
import type { Db } from '../../../db.js';
import type { Fetcher } from '../../../core/http.js';
import { collectSource, NotCollectableError } from '../../connectors/registry.js';
import { defineJob } from '../../jobs/registry.js';
import { PermanentJobError } from '../../jobs/queue.js';
import { collectable } from '../../sources/vocab.js';
import { createRecord, type Actor } from '../../observatory/store.js';
import { STANDARDS_IMPLEMENTATION } from './definition.js';
import { STANDARDS_SOURCES } from './sources.js';
import { ojActKey } from './catalogue.js';

export const COLLECTOR = (sourceId: string): Actor => ({ name: `standards collection (${sourceId})`, kind: 'system' });

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
/** Whole-word, accent- and case-insensitive matching of written keywords (short capitals such as OJ must match in capitals). */
export function keywordMatcher(keywords: string[]) {
  const rules = keywords.filter((k) => k.trim()).map((k) => ({ k, re: new RegExp(`(^|[^\\p{L}\\p{N}])${esc(fold(k.trim()))}(?=$|[^\\p{L}\\p{N}])`, /^[A-Z.]{2,4}$/.test(k.trim()) ? 'u' : 'iu') }));
  return (text: string) => { const t = fold(text); return rules.filter((r) => r.re.test(t)).map((r) => r.k); };
}

/** An act (or an address) already cited by a record of the tracker: the same act never makes two candidates. */
export async function alreadyCited(db: Db, url: string, exceptKey?: string) {
  const base = `FROM obs_sources s JOIN obs_records o ON o.id = s.record_id WHERE o.dataset = 'standards-implementation' AND ($2::text IS NULL OR o.key <> $2)`;
  if ((await db.query(`SELECT 1 ${base} AND aip_url_key(s.url) = aip_url_key($1) LIMIT 1`, [url, exceptKey ?? null])).rows.length) return true;
  const act = ojActKey(url);
  if (!act) return false;
  const rows = (await db.query<{ url: string }>(`SELECT s.url ${base} AND s.url ~* 'eur-lex\\.europa\\.eu' AND $1::text IS NOT NULL`, [url, exceptKey ?? null])).rows;
  return rows.some((r) => ojActKey(r.url) === act);
}
const urlKey = (u: string) => { try { const x = new URL(u); x.hash = ''; return `${x.protocol}//${x.host.toLowerCase()}${x.pathname.replace(/\/+$/, '')}${x.search}`; } catch { return u; } };

export async function collectForStandards(db: Db, sourceId: string, o: { fetcher?: Fetcher; jobId?: number | null; now?: Date } = {}) {
  const link = (await db.query<any>(`SELECT l.collect, l.keywords, s.name, s.country, s.institution, s.enabled, s.access, s.connector, s.website FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id
    WHERE l.dataset = 'standards-implementation' AND l.source_id = $1`, [sourceId])).rows[0];
  if (!link) throw new NotCollectableError(`${sourceId} is not a source of the Standards Implementation Tracker`);
  if (!link.collect) throw new NotCollectableError(`${sourceId} is read by a person or through the seed for the Standards Implementation Tracker (collection is off)`);
  if (!collectable(link.access)) throw new NotCollectableError(`${sourceId}: only free public sources are collected`);
  const r = await collectSource(db, sourceId, { fetcher: o.fetcher, jobId: o.jobId ?? null, actor: 'standards collection', keepItems: true, now: o.now });
  const stats = { source_id: sourceId, ok: r.ok, error: r.error ?? null, error_class: r.error_class ?? null, items: r.items, matched: 0, created: 0, existing: 0, already_cited: 0,
    failed: [] as string[], documents: r.documents };
  if (!r.ok) return stats;
  const match = keywordMatcher(link.keywords?.length ? link.keywords : STANDARDS_IMPLEMENTATION.keywords);
  const today = (o.now ?? new Date()).toISOString().slice(0, 10);
  const publisher: string = STANDARDS_SOURCES.find((s) => s.id === sourceId)?.publisher ?? link.institution ?? link.name;
  for (const it of r.all ?? []) {
    if (!it.url) continue;
    const kws = match(`${it.title ?? ''} ${it.summary ?? ''} ${decodeURIComponent(it.url)}`);
    if (!kws.length) continue;
    stats.matched++;
    const act = ojActKey(it.url);
    const key = act ? `collected:${sourceId}:${act}` : `collected:${sourceId}:${urlKey(it.url)}`;
    const exists = (await db.query(`SELECT 1 FROM obs_records WHERE key = $1`, [key])).rows.length > 0;
    if (!exists && await alreadyCited(db, it.url)) { stats.already_cited++; continue; }
    const listed = it.title?.trim() || null;
    const shown = listed ?? (act ? `Official Journal act ${act.slice(3)}` : it.url);
    const note = [`Collected from ${link.name}: the page links this ${act ? 'Official Journal act' : 'address'}${listed ? ` as “${listed}”` : ''}; matched: ${kws.join(', ')}.`,
      'Read the act. Record the standard reference and its version as the act states them, the official reference (the act’s own title and address) and the sentence that publishes or references the standard, each with the act as the source.',
      'A standard’s publication is not its adoption, and an act that publishes a reference does not show that anyone complies. Reject the candidate if the act does not concern a standard.'].join(' ');
    try {
      const res = await createRecord(db, STANDARDS_IMPLEMENTATION, {
        key, origin: `collector:${sourceId}`, origin_ref: it.url,
        methodNote: `collected by connector from ${sourceId}; only the link's address and text copied; not yet reviewed`,
        fields: {
          title: `${publisher} — ${shown}`.slice(0, 300), country: /^[A-Z]{2}$/.test(link.country ?? '') || ['EU', 'INT'].includes(link.country) ? link.country : null,
          evidence_type: 'legal_recognition', evidence_basis: 'keyword_rule', official_reference_url: it.url,
          status_as_of: today, review_note: note,
          selection_basis: `Collection: ${link.name}; written rules (address pattern of the connector configuration and keywords: ${kws.join(', ')})`,
        },
        sources: [
          { url: it.url, title: shown.slice(0, 600), publisher: 'Official Journal of the European Union', source_type: 'official_journal', role: 'establishes_status', source_id: null, origin: `collector:${sourceId}` },
          { url: link.website, title: link.name, publisher, source_type: 'authority_publication', role: 'supporting', source_id: sourceId, origin: `collector:${sourceId}` },
        ],
      }, COLLECTOR(sourceId));
      if (res.created) stats.created++; else stats.existing++;
    } catch (e) { const x = e as Error & { extra?: { field?: string; message?: string } }; stats.failed.push(`${it.url}: ${x.message}${x.extra?.field ? ` (${x.extra.field}: ${x.extra.message ?? ''})` : ''}`.slice(0, 240)); }
  }
  return stats;
}

export const STANDARDS_COLLECT = defineJob<z.ZodObject<{ source_id: z.ZodString }>, { fetcher?: Fetcher }>({
  type: 'standards_collect_source', label: 'Standards Implementation Tracker: collect one source into the review queue (candidates only)', queue: 'collect', dataset: 'standards-implementation', area: 'observatories', class: 'A',
  payload: z.object({ source_id: z.string().min(1).max(200) }), leaseMinutes: 20, maxAttempts: 3, priority: 6,
  idempotencyKey: (p) => `standards-collect:${p.source_id}:${new Date().toISOString().slice(0, 10)}`,
  concurrencyKey: (p) => `source:${p.source_id}`,
  run: async (ctx, p) => {
    let r;
    try { r = await collectForStandards(ctx.db, p.source_id, { fetcher: ctx.deps?.fetcher, jobId: ctx.job.id }); }
    catch (e) { if (e instanceof NotCollectableError) throw new PermanentJobError(e.message, 'validation'); throw e; }
    await ctx.log(r.ok ? 'info' : 'warn', r.ok ? `${r.items} items, ${r.matched} matched, ${r.created} new candidates, ${r.already_cited} already cited` : `${r.error_class}: ${r.error}`);
    if (!r.ok && ['network', 'http_5xx'].includes(r.error_class ?? '')) throw Object.assign(new Error(r.error ?? 'collection failed'), { errorClass: r.error_class });
    return r;
  },
});

/**
 * Queue the tracker's collected sources that are due (worker job standards-collect, daily): a source is due when its last
 * collection attempt is older than its frequency (default monthly). `all` queues every collected source now (the admin's
 * "Queue collection"). Sources that need a key are left out.
 */
export async function scheduleStandardsCollection(db: Db, o: { all?: boolean } = {}) {
  const rows = (await db.query<{ id: string }>(`SELECT s.id FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id
    WHERE l.dataset = 'standards-implementation' AND l.collect AND s.enabled AND s.access IN ('public','free_registration') AND s.auth_secret_name IS NULL
      AND ($1::boolean OR coalesce((SELECT max(a.started_at) FROM src_attempts a WHERE a.source_id = s.id AND a.kind = 'collection'), '-infinity'::timestamptz)
        < now() - make_interval(hours => coalesce(s.frequency_hours, 720)) + interval '1 hour')
    ORDER BY s.id`, [!!o.all])).rows;
  let queued = 0;
  for (const s of rows) if ((await STANDARDS_COLLECT.enqueue(db, { source_id: s.id }, { sourceRegistryId: s.id })).created) queued++;
  return { sources: rows.length, queued };
}
