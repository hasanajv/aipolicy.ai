// Law & Standards change monitoring (M2.7; docs/CHANGE-DETECTION.md §5–§7). Brief §4 dataset 3: legal change monitoring
// (new instruments, amendments, repeals, drafts, consultations, guidance, implementation dates, institutional changes)
// creating PROPOSED updates, never overwriting; version history and legal timelines.
//
//   watches     every published record's official address, every published institution's website and the primary
//               (tier 1) sources the claims of both rest on (chg_watches), re-read weekly through the shared client
//               (robots.txt, SSRF rules, politeness); each retrieval is stored as a document version (copy only where
//               the licence permits) and a new version goes through change detection (modules/changes)
//   listings    items listed by the official legislative sources in the registry (gazettes, parliaments: feeds and
//               listings collected through the connector layer, and the documents the Hub crawler already holds) are
//               matched to records (official address, instrument number, title) and read with fixed keyword, number and
//               date rules per language (modules/changes/rules.ts). No AI.
//   proposals   every detection becomes an intel_proposals row in the existing proposal flow, decided in Verify, with
//               the evidence attached (the passage of the official source, the rule, the change); a suggestion without
//               a value to propose stays a review task (source_change queue)
//   timeline    per record or institution: legal dates, versions, proposals, detected events, document changes,
//               milestones and developments in one dated list (admin)
import type { Db } from '../db.js';
import { createHttpClient, HttpError, type Fetcher } from '../core/http.js';
import { storeDocument } from '../modules/documents/store.js';
import { noteAvailable, recordUnavailable, addLegalEvent, addSuggestion, subjectInfo, registerChangeRouter } from '../modules/changes/detect.js';
import { instrumentNumbers, isDateValue, containsQuote } from '../modules/changes/text.js';
import { matchLegalEvents, mentionsAi, EVENT_LABELS, type LegalMatch } from '../modules/changes/rules.js';
import { EDITABLE, INSTITUTION_FIELDS } from './records.js';
import { LEGAL_STATUSES, statusesFor, type Kind } from './taxonomy.js';
import { titleSimilarity } from './process.js';
import { jobStamp } from '../modules/jobs/context.js';

const DETECTED = 'Detected from a change in an official source (fixed rule, no AI)';
const today = () => new Date().toISOString().slice(0, 10);

// ------------------------------------------------------------------ suggestions → proposals (the router)
interface Proposal { target_type: 'record' | 'institution'; target_id: string; country: string | null; kind: string | null; title: string; fields: Record<string, unknown>;
  previous: Record<string, unknown>; reasons: string[]; impact: 'high' | 'normal'; confidence: 'medium' | 'low'; evidence: any[]; extras: Record<string, unknown> }

async function insertProposal(db: Db, p: Proposal): Promise<string> {
  return (await db.query<{ id: string }>(`INSERT INTO intel_proposals (target_type, action, target_id, country, kind, title, fields, previous, extras, evidence, checks, confidence, impact, review_reasons, origin, run_id, collector_job_id)
    VALUES ($1,'update',$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8::jsonb,$9::jsonb,$10::jsonb,$11,$12,$13,'collector:law-monitor',$14,$15) RETURNING id::text AS id`,
    [p.target_type, p.target_id, p.country, p.kind, p.title.slice(0, 500), JSON.stringify(p.fields), JSON.stringify(p.previous), JSON.stringify(p.extras), JSON.stringify(p.evidence),
      JSON.stringify({ change_detection: p.extras.change_detection }), p.confidence, p.impact, p.reasons, jobStamp().runId, jobStamp().jobId])).rows[0]!.id;
}
const DEV_CATEGORY: Partial<Record<LegalMatch['type'], string>> = { draft: 'legislative_proposal', consultation: 'consultation', guidance: 'guidance', entry_into_force: 'implementation', amendment: 'implementation', repeal: 'status_change', institutional_change: 'institutional' };
const ABOLISHED = /(?<!\p{L})(abolished|dissolved|supprim|dissout|aufgelöst|aufgehoben|suprimid|disuelt|soppress|opgeheven|extint)/iu;

/** What a suggestion asks of a record, as a concrete proposal (null: nothing to propose, the review task stays). */
async function proposalFor(db: Db, s: any): Promise<Proposal | null> {
  const isRec = s.subject_type === 'intel_records';
  const rec = (await db.query<any>(isRec ? `SELECT * FROM intel_records WHERE id::text = $1 AND deleted_at IS NULL AND merged_into IS NULL` : `SELECT * FROM intel_institutions WHERE id::text = $1 AND deleted_at IS NULL`, [s.subject_id])).rows[0];
  if (!rec) return null;
  const ev = s.legal_event_id ? (await db.query<any>(`SELECT e.*, d.url AS doc_url, d.title AS doc_title FROM chg_legal_events e LEFT JOIN doc_documents d ON d.id = e.document_id WHERE e.id = $1`, [s.legal_event_id])).rows[0] : null;
  const doc = s.change_id ? (await db.query<any>(`SELECT d.url, d.title FROM chg_changes c JOIN doc_documents d ON d.id = c.document_id WHERE c.id = $1`, [s.change_id])).rows[0] : null;
  const url = ev?.item_url ?? ev?.doc_url ?? doc?.url ?? null;
  const fields: Record<string, unknown> = {}, previous: Record<string, unknown> = {};
  const reasons = [DETECTED];
  let development: Record<string, unknown> | null = null;
  const set = (k: string, v: unknown) => { fields[k] = v; previous[k] = rec[k] ?? null; };
  if (s.kind === 'value_changed') {
    const allowed = isRec ? (EDITABLE as readonly string[]) : (INSTITUTION_FIELDS as readonly string[]);
    const v = s.suggested_value;
    if (!allowed.includes(s.field) || v == null || (/_on$/.test(s.field) && !isDateValue(v)) || JSON.stringify(rec[s.field] ?? null) === JSON.stringify(v)) return null;
    set(s.field, v);
  } else if (s.kind === 'legal_event' && ev) {
    const t = ev.event_type as LegalMatch['type'];
    const kind = rec.kind as Kind | undefined;
    if (isRec) {
      const st = LEGAL_STATUSES[rec.status ?? ''];
      if (t === 'amendment' && kind === 'legal' && st?.group === 'applies' && rec.status !== 'amended') set('status', 'amended');
      else if (t === 'repeal' && kind === 'legal' && st?.group !== 'ended') set('status', 'repealed');
      else if (t === 'repeal' && kind && kind !== 'legal' && statusesFor(kind).superseded && rec.status !== 'superseded') set('status', 'superseded');
      else if (t === 'entry_into_force' && isDateValue(ev.detected_date) && ev.detected_date !== rec.in_force_on) set('in_force_on', ev.detected_date);
      if (!Object.keys(fields).length || t === 'entry_into_force') development = { category: DEV_CATEGORY[t] ?? 'implementation', headline: `${rec.title}: ${EVENT_LABELS[t].toLowerCase()} reported by the official source`, event_on: isDateValue(ev.detected_date) ? ev.detected_date : null, summary: ev.matched_text };
    } else if (t === 'institutional_change' && ABOLISHED.test(ev.matched_text ?? '') && rec.status !== 'abolished') set('status', 'abolished');
    reasons.push(`Rule ${ev.rule}: ${EVENT_LABELS[t]}`);
  } else return null;
  if ('status' in fields) reasons.push('Change of status');
  if (Object.keys(fields).some((k) => /_on$/.test(k) || k === 'binding')) reasons.push('Change to legal dates or bindingness');
  const legal = 'status' in fields || Object.keys(fields).some((k) => /_on$/.test(k));
  const quote = s.new_passage ?? ev?.matched_text ?? ev?.item_title ?? null;
  return {
    target_type: isRec ? 'record' : 'institution', target_id: rec.id, country: rec.country ?? null, kind: isRec ? rec.kind : null, title: isRec ? rec.title : rec.name, fields, previous,
    reasons, impact: legal ? 'high' : 'normal', confidence: Object.keys(fields).length ? 'medium' : 'low',
    evidence: url ? [{ url, field: Object.keys(fields)[0] ?? 'record', claim: Object.values(fields)[0] == null ? null : String(Object.values(fields)[0]), quote, source_title: ev?.item_title ?? ev?.doc_title ?? doc?.title ?? null, grade: 'A', quote_found: quote ? true : null }] : [],
    extras: { ...(development ? { development } : {}), change_detection: { suggestion_id: s.id, change_id: s.change_id ?? null, legal_event_id: s.legal_event_id ?? null, rule: s.rule, kind: s.kind, field: s.field,
      old_passage: s.old_passage, new_passage: s.new_passage, document_url: url, detected_at: s.created_at, origin: ev?.origin ?? 'document_change', match_basis: ev?.match_basis ?? null } },
  };
}

export const lawRouter = {
  dataset: 'law-and-standards',
  async route(db: Db, ids: number[]) {
    let proposed = 0;
    for (const id of ids) {
      const s = (await db.query<any>(`SELECT * FROM chg_suggestions WHERE id = $1 AND state = 'open' AND proposal_id IS NULL`, [id])).rows[0];
      if (!s) continue;
      const p = await proposalFor(db, s);
      if (!p) continue;
      // Two findings that ask for the same change (a claim's date and the entry-into-force rule) share one proposal.
      const same = Object.keys(p.fields).length ? (await db.query<{ id: string }>(`SELECT id::text AS id FROM intel_proposals WHERE target_id::text = $1 AND status = 'pending' AND extras ? 'change_detection'
          AND fields = $2::jsonb ORDER BY created_at LIMIT 1`, [p.target_id, JSON.stringify(p.fields)])).rows[0]?.id : null;
      const pid = same ?? await insertProposal(db, p);
      await db.query(`UPDATE chg_suggestions SET state = 'proposed', proposal_id = $2 WHERE id = $1`, [id, pid]);
      if (s.legal_event_id) await db.query(`UPDATE chg_legal_events SET state = 'proposed', proposal_id = $2 WHERE id = $1`, [s.legal_event_id, pid]);
      proposed++;
    }
    return { proposed };
  },
};
registerChangeRouter(lawRouter);

// ------------------------------------------------------------------ watches
/** The official sources to watch, kept in step with the published records and institutions. Idempotent. */
export async function syncWatches(db: Db) {
  const add = async (sql: string) => (await db.query(`INSERT INTO chg_watches (subject_type, subject_id, url, url_key, role) ${sql}
    ON CONFLICT (subject_type, subject_id, url_key) DO UPDATE SET active = true WHERE NOT chg_watches.active RETURNING id`)).rows.length;
  const pubRec = `r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL`;
  const pubInst = `i.state = 'published' AND i.deleted_at IS NULL`;
  const added = (await add(`SELECT 'intel_records', r.id::text, r.official_url, aip_url_key(r.official_url), 'official_url' FROM intel_records r WHERE ${pubRec} AND r.official_url ~* '^https?://'`))
    + (await add(`SELECT 'intel_institutions', i.id::text, i.website, aip_url_key(i.website), 'website' FROM intel_institutions i WHERE ${pubInst} AND i.website ~* '^https?://'`))
    + (await add(`SELECT DISTINCT ON (c.subject_type, c.subject_id, d.url_key) c.subject_type, c.subject_id, d.url, d.url_key, 'claim_source' FROM ev_claims c JOIN doc_documents d ON d.id = c.document_id
        WHERE c.superseded_at IS NULL AND c.source_authority = 'tier1_official_primary' AND d.url ~* '^https?://'
          AND ((c.subject_type = 'intel_records' AND EXISTS (SELECT 1 FROM intel_records r WHERE r.id::text = c.subject_id AND ${pubRec}))
            OR (c.subject_type = 'intel_institutions' AND EXISTS (SELECT 1 FROM intel_institutions i WHERE i.id::text = c.subject_id AND ${pubInst})))`));
  // No longer published, or the address is no longer the record's: the watch stops (kept, with its history).
  const stopped = (await db.query(`UPDATE chg_watches w SET active = false WHERE w.active AND (
      (w.subject_type = 'intel_records' AND NOT EXISTS (SELECT 1 FROM intel_records r WHERE r.id::text = w.subject_id AND ${pubRec}
        AND (w.role <> 'official_url' OR aip_url_key(r.official_url) = w.url_key)))
      OR (w.subject_type = 'intel_institutions' AND NOT EXISTS (SELECT 1 FROM intel_institutions i WHERE i.id::text = w.subject_id AND ${pubInst}
        AND (w.role <> 'website' OR aip_url_key(i.website) = w.url_key)))) RETURNING w.id`)).rows.length;
  await db.query(`UPDATE chg_watches w SET document_id = d.id FROM doc_documents d WHERE d.url_key = w.url_key AND w.document_id IS DISTINCT FROM d.id`);
  const active = Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM chg_watches WHERE active`)).rows[0]!.n);
  return { added, stopped, active };
}

const hostOf = (u: string) => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; } };
/** The registry source an address belongs to (same host as its website; the most authoritative first), for the licence rule. */
async function sourceForUrl(db: Db, url: string) {
  const host = hostOf(url);
  if (!host) return null;
  return (await db.query<any>(`SELECT id, name, institution, licence, terms_note, raw_storage FROM src_sources WHERE website IS NOT NULL
      AND lower(regexp_replace(substring(website from '^[A-Za-z]+://([^/:?#]+)'), '^www\\.', '')) = $1 ORDER BY authority_tier, id LIMIT 1`, [host])).rows[0] ?? null;
}

export interface WatchRunResult { checked: number; first_version: number; changed: number; unchanged: number; unavailable: number; not_judged: number }
/**
 * Re-reads the due watched addresses once each (several records may watch one address). 404/410 → "source unavailable"
 * (never a status change); any other failure (robots, time-out, 5xx, no answer) is not judged and tried again next time.
 */
export async function runWatches(db: Db, o: { fetcher?: Fetcher; limit?: number; gapMs?: number; root?: string; by?: string } = {}): Promise<WatchRunResult> {
  const res: WatchRunResult = { checked: 0, first_version: 0, changed: 0, unchanged: 0, unavailable: 0, not_judged: 0 };
  const due = (await db.query<{ url: string; url_key: string; days: number }>(`SELECT DISTINCT ON (url_key) url, url_key, frequency_days AS days FROM chg_watches WHERE active AND next_check_at <= now()
    ORDER BY url_key, next_check_at LIMIT $1`, [o.limit ?? 60])).rows;
  if (!due.length) return res;
  const http = createHttpClient({ purpose: 'hub', fetcher: o.fetcher, gapMs: o.gapMs, retries: 1, retryDelayMs: 500, honourCrawlDelay: true });
  const by = o.by ?? 'law-monitor';
  for (const w of due) {
    res.checked++;
    let outcome: string, status: number | null = null, documentId: string | null = null, error = false;
    try {
      const r = await http.request(w.url, { accept: 'text/html,application/xhtml+xml,application/pdf,application/xml;q=0.9,*/*;q=0.5' });
      status = r.status;
      if (r.status === 404 || r.status === 410) {
        documentId = (await db.query<{ id: string }>(`INSERT INTO doc_documents (url, url_key, collection_method, retrieval_state, first_seen_at) VALUES (split_part(btrim($1), '#', 1), aip_url_key($1), 'connector', 'retrieval_failed', now())
          ON CONFLICT (url_key) DO UPDATE SET updated_at = now() RETURNING id::text AS id`, [w.url])).rows[0]!.id;
        await recordUnavailable(db, { documentId, status: r.status, detectedBy: by });
        outcome = 'unavailable'; res.unavailable++;
      } else if (!r.ok) { outcome = `not_judged: HTTP ${r.status}`; res.not_judged++; error = true; }
      else {
        const src = await sourceForUrl(db, w.url);
        const s = await storeDocument(db, { url: w.url, retrieval: r, connector: 'law-monitor', retrievedBy: by, source: src, root: o.root });
        documentId = s.documentId;
        await noteAvailable(db, s.documentId, s.versionId, by);
        outcome = s.notModified || !s.changed ? 'unchanged' : (s.versionNo ?? 0) <= 1 && s.created ? 'first_version' : 'changed';
        (res as any)[outcome]++;
      }
    } catch (e) {
      const h = e instanceof HttpError ? e : null;
      outcome = `not_judged: ${h ? `${h.kind}${h.status ? ` ${h.status}` : ''}` : (e as Error).message.slice(0, 120)}`;
      status = h?.status ?? null; res.not_judged++; error = true;
    }
    await db.query(`UPDATE chg_watches SET last_checked_at = now(), last_status = $2, last_outcome = $3, next_check_at = now() + make_interval(days => frequency_days),
        consecutive_errors = CASE WHEN $4 THEN consecutive_errors + 1 ELSE 0 END, document_id = coalesce($5::uuid, document_id) WHERE url_key = $1 AND active`, [w.url_key, status, outcome, error, documentId]);
  }
  return res;
}

// ------------------------------------------------------------------ listed items (gazettes, parliaments)
export interface ListedItem { url: string | null; title: string | null; summary?: string | null; published?: string | null }
export interface ListingResult { items: number; matched: number; events: number; new_instruments: number; proposals: number; duplicates: number }
const RECORD_TYPES: LegalMatch['type'][] = ['amendment', 'repeal', 'entry_into_force', 'draft', 'consultation', 'guidance'];

async function recordsFor(db: Db, country: string | null) {
  return (await db.query<any>(`SELECT id::text AS id, title, original_title, official_url, aip_url_key(official_url) AS url_key, gazette_ref, in_force_on, country FROM intel_records
    WHERE deleted_at IS NULL AND merged_into IS NULL AND state IN ('published','verified') ${country ? `AND coalesce(country, 'INT') IN ($1, 'EU', 'INT')` : ''}`, country ? [country] : [])).rows;
}
function matchRecord(recs: any[], item: ListedItem, text: string, urlKey: string | null): { rec: any; basis: string } | null {
  if (urlKey) { const r = recs.find((x) => x.url_key && x.url_key === urlKey); if (r) return { rec: r, basis: 'official address' }; }
  const nums = new Set(instrumentNumbers(text));
  if (nums.size) for (const r of recs) {
    const hit = instrumentNumbers(`${r.title} ${r.original_title ?? ''} ${r.gazette_ref ?? ''}`).find((n) => nums.has(n));
    if (hit) return { rec: r, basis: `instrument number ${hit}` };
  }
  let best: { rec: any; s: number } | null = null;
  for (const r of recs) {
    const s = Math.max(item.title ? titleSimilarity(item.title, r.title) : 0, item.title && r.original_title ? titleSimilarity(item.title, r.original_title) : 0);
    if (s >= 0.72 && (!best || s > best.s)) best = { rec: r, s };
    else if (!best && r.original_title && r.original_title.length >= 20 && containsQuote(text, r.original_title)) best = { rec: r, s: 0.72 };
  }
  return best ? { rec: best.rec, basis: `title ${Math.round(best.s * 100)}%` } : null;
}

/**
 * Reads items listed by an official legislative source. An item tied to a record: one legal event and a suggestion per
 * rule that matches (proposed by the router). An item not tied to any record that names AI and is a draft, a
 * consultation or guidance: a proposal to create the record (always reviewed: "New legal instrument").
 */
export async function processListedItems(db: Db, i: { sourceId: string | null; items: ListedItem[]; origin?: 'listed_item' | 'crawler_document'; country?: string | null; language?: string | null; category?: string | null }): Promise<ListingResult> {
  const out: ListingResult = { items: 0, matched: 0, events: 0, new_instruments: 0, proposals: 0, duplicates: 0 };
  const src = i.sourceId ? (await db.query<any>(`SELECT id, country, languages, category FROM src_sources WHERE id = $1`, [i.sourceId])).rows[0] : null;
  const country = i.country ?? (src?.country && /^([A-Z]{2})$/.test(src.country) ? src.country : null);
  const language = i.language ?? src?.languages?.[0] ?? null;
  const category = i.category ?? src?.category ?? null;
  const recs = await recordsFor(db, country);
  const info = subjectInfo('intel_records')!;
  for (const item of i.items) {
    const text = [item.title, item.summary].filter(Boolean).join('. ').slice(0, 8000);
    if (!text.trim()) continue;
    out.items++;
    const urlKey = item.url ? (await db.query<{ k: string | null }>(`SELECT aip_url_key($1) AS k`, [item.url])).rows[0]!.k : null;
    const events = matchLegalEvents(text, { language, types: RECORD_TYPES });
    const m = matchRecord(recs, item, text, urlKey);
    const itemRef = urlKey ?? (item.title ?? '').slice(0, 120);
    if (m) {
      out.matched++;
      for (const e of events) {
        if (e.type === 'entry_into_force' && m.rec.in_force_on && e.date?.startsWith(m.rec.in_force_on)) continue;
        const evId = await addLegalEvent(db, { key: `${e.rule}|intel_records:${m.rec.id}|item:${itemRef}|${e.date ?? ''}`, type: e.type, subject_type: 'intel_records', subject_id: m.rec.id,
          source_id: src?.id ?? null, origin: i.origin ?? 'listed_item', item_url: item.url, item_title: item.title, language: e.language, rule: e.rule, matched_text: e.sentence, date: e.date,
          number: e.number, basis: m.basis });
        if (!evId) continue;
        out.events++;
        await addSuggestion(db, { legal_event_id: evId, key: `e${evId}|intel_records|${m.rec.id}|event`, info, subject_id: m.rec.id, field: e.type === 'entry_into_force' ? 'in_force_on' : ['amendment', 'repeal'].includes(e.type) ? 'status' : 'record',
          kind: 'legal_event', suggested: e.type === 'entry_into_force' ? e.date : null, new_passage: e.sentence, rule: e.rule });
      }
      continue;
    }
    // Not tied to a record: a possible new instrument (AI-related drafts, consultations, guidance only).
    const kind = events.find((e) => e.type === 'draft' || e.type === 'consultation' || e.type === 'guidance');
    if (!kind || !mentionsAi(text) || !item.url || !item.title) continue;
    const key = `new_instrument|${kind.rule}|item:${itemRef}`;
    const dup = (await db.query(`SELECT 1 FROM intel_records WHERE aip_url_key(official_url) = $1 AND deleted_at IS NULL UNION ALL
      SELECT 1 FROM intel_proposals WHERE action = 'create' AND status IN ('pending','needs_research') AND aip_url_key(fields->>'official_url') = $1 LIMIT 1`, [urlKey])).rows.length > 0;
    const evId = await addLegalEvent(db, { key, type: 'new_instrument', subject_type: null, subject_id: null, source_id: src?.id ?? null, origin: i.origin ?? 'listed_item', item_url: item.url, item_title: item.title,
      language: kind.language, rule: kind.rule, matched_text: kind.sentence, date: kind.date, number: kind.number, basis: 'not tied to a record', state: dup ? 'duplicate' : 'detected',
      note: dup ? 'A record or a pending proposal already has this address' : null });
    if (!evId) continue;
    out.new_instruments++;
    if (dup) { out.duplicates++; continue; }
    const parliament = category === 'parliament';
    const fields = kind.type === 'consultation' ? { kind: 'consultation', subtype: 'public_consultation', status: 'open' }
      : kind.type === 'draft' ? { kind: 'legal', subtype: parliament ? 'bill' : 'draft', status: parliament ? 'introduced' : 'drafted' }
      : { kind: 'legal', subtype: 'guidance', status: 'published', binding: false };
    const pid = (await db.query<{ id: string }>(`INSERT INTO intel_proposals (target_type, action, country, kind, title, fields, extras, evidence, checks, confidence, impact, review_reasons, origin, run_id, collector_job_id)
      VALUES ('record','create',$1,$2,$3,$4::jsonb,$5::jsonb,$6::jsonb,$7::jsonb,'low','high',$8,'collector:law-listing',$9,$10) RETURNING id::text AS id`,
      [country, fields.kind, item.title.slice(0, 500), JSON.stringify({ ...fields, title: item.title.slice(0, 500), original_title: item.title.slice(0, 500), original_language: language, official_url: item.url, ...(kind.date && kind.type === 'draft' ? { introduced_on: kind.date } : {}) }),
        JSON.stringify({ change_detection: { legal_event_id: evId, rule: kind.rule, origin: i.origin ?? 'listed_item', source_id: src?.id ?? null, item_title: item.title, item_summary: item.summary ?? null, published: item.published ?? null } }),
        JSON.stringify([{ url: item.url, field: 'record', claim: item.title, quote: kind.sentence, source_title: item.title, grade: 'A', quote_found: true }]),
        JSON.stringify({ change_detection: { rule: kind.rule } }),
        ['New legal instrument', `Detected by a keyword rule in an official listing (${kind.rule}; no AI)`, 'Confidence low', 'Title as listed by the source, in its own language: write the English title before approving'], jobStamp().runId, jobStamp().jobId])).rows[0]!.id;
    await db.query(`UPDATE chg_legal_events SET state = 'proposed', proposal_id = $2 WHERE id = $1`, [evId, pid]);
    out.proposals++;
  }
  return out;
}

/** Documents the Hub crawler holds from official legislative sources (gazettes, parliaments) since the last run, read as listed items. */
export async function processCrawlerDocuments(db: Db, o: { backfill?: boolean; limit?: number } = {}) {
  const st = (await db.query<{ value: { at: string } }>(`SELECT value FROM settings WHERE key = 'changes.law_crawler'`)).rows[0]?.value ?? null;
  const save = (at: string) => db.query(`INSERT INTO settings (key, value, updated_by) VALUES ('changes.law_crawler', $1::jsonb, 'law-monitor') ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`, [JSON.stringify({ at })]);
  if (!st && !o.backfill) { await save(new Date().toISOString()); return { baseline: true, documents: 0, result: null }; }
  const docs = (await db.query<any>(`SELECT x.id, x.url, x.title, left(coalesce(x.text, ''), 4000) AS text, x.language, x.first_seen_at, rs.id AS source_id, rs.category, rs.country
    FROM intel_documents x JOIN news_sources ns ON ns.id = x.source_id JOIN src_sources rs ON rs.id = ns.registry_id
    WHERE rs.category IN ('gazette','parliament') AND x.first_seen_at > $1 ORDER BY x.first_seen_at LIMIT $2`, [st?.at ?? '1970-01-01', o.limit ?? 2000])).rows;
  const total: ListingResult = { items: 0, matched: 0, events: 0, new_instruments: 0, proposals: 0, duplicates: 0 };
  for (const d of docs) {
    const r = await processListedItems(db, { sourceId: d.source_id, origin: 'crawler_document', language: d.language, items: [{ url: d.url, title: d.title, summary: d.text.slice(0, 1500) }] });
    for (const k of Object.keys(total) as (keyof ListingResult)[]) total[k] += r[k];
  }
  if (docs.length) await save(new Date(docs[docs.length - 1].first_seen_at).toISOString());
  return { baseline: false, documents: docs.length, result: total };
}

// ------------------------------------------------------------------ the legal timeline (admin)
export interface TimelineEntry { date: string | null; at: string | null; kind: string; title: string; detail?: string | null; state?: string | null; link?: string | null; by?: string | null }
const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
const DATE_LABELS: Record<string, string> = { announced_on: 'Announced', introduced_on: 'Introduced', adopted_on: 'Adopted', published_on: 'Published', in_force_on: 'Entry into force', applicable_on: 'Applicable', enforcement_on: 'Enforcement from', ends_on: 'Ends', established_on: 'Established' };

/** One dated list per record or institution: legal dates, versions, proposals, detected events, source changes, milestones, developments. */
export async function legalTimeline(db: Db, type: 'intel_records' | 'intel_institutions', id: string): Promise<{ subject: any; entries: TimelineEntry[] } | null> {
  const rec = (await db.query<any>(type === 'intel_records' ? `SELECT * FROM intel_records WHERE id::text = $1` : `SELECT * FROM intel_institutions WHERE id::text = $1`, [id])).rows[0];
  if (!rec) return null;
  const out: TimelineEntry[] = [];
  for (const [k, label] of Object.entries(DATE_LABELS)) if (isDateValue(rec[k])) out.push({ date: rec[k], at: null, kind: 'legal_date', title: label, detail: 'As recorded in the database' });
  for (const v of (await db.query<any>(`SELECT version, changes, changed_by, reason, at, pub_state FROM rec_versions WHERE subject_type = $1 AND subject_id = $2 ORDER BY version`, [type, id])).rows)
    out.push({ date: iso(v.at)!.slice(0, 10), at: iso(v.at), kind: 'version', title: `Version ${v.version}${Object.keys(v.changes ?? {}).length ? `: ${Object.keys(v.changes).slice(0, 6).join(', ')}` : ''}`, detail: v.reason, by: v.changed_by, state: v.pub_state });
  for (const p of (await db.query<any>(`SELECT id::text AS id, action, status, fields, review_reasons, created_at, decided_at, reviewer, extras->'change_detection' AS cd FROM intel_proposals WHERE target_id::text = $1 ORDER BY created_at`, [id])).rows) {
    out.push({ date: iso(p.created_at)!.slice(0, 10), at: iso(p.created_at), kind: p.cd ? 'proposal_detected' : 'proposal', title: `Proposal (${p.action}): ${Object.keys(p.fields ?? {}).join(', ') || 'no field change'}`,
      detail: (p.review_reasons ?? []).join('; '), state: p.status, link: `#/hub/verify/${p.id}` });
    if (p.decided_at) out.push({ date: iso(p.decided_at)!.slice(0, 10), at: iso(p.decided_at), kind: 'decision', title: `Proposal ${p.status}`, by: p.reviewer, link: `#/hub/verify/${p.id}` });
  }
  for (const e of (await db.query<any>(`SELECT * FROM chg_legal_events WHERE subject_type = $1 AND subject_id = $2 ORDER BY detected_at`, [type, id])).rows)
    out.push({ date: e.detected_date ?? iso(e.detected_at)!.slice(0, 10), at: iso(e.detected_at), kind: 'legal_event', title: `Detected: ${EVENT_LABELS[e.event_type as keyof typeof EVENT_LABELS] ?? e.event_type} (${e.rule})`,
      detail: e.matched_text, state: e.state, link: e.proposal_id ? `#/hub/verify/${e.proposal_id}` : e.change_id ? `#/changes/${e.change_id}` : null });
  for (const c of (await db.query<any>(`SELECT DISTINCT c.id::int AS id, c.kind, c.detected_at, c.http_status, d.url, c.stats FROM chg_suggestions s JOIN chg_changes c ON c.id = s.change_id JOIN doc_documents d ON d.id = c.document_id
      WHERE s.subject_type = $1 AND s.subject_id = $2 ORDER BY c.detected_at`, [type, id])).rows)
    out.push({ date: iso(c.detected_at)!.slice(0, 10), at: iso(c.detected_at), kind: c.kind === 'unavailable' ? 'source_unavailable' : 'source_change',
      title: c.kind === 'unavailable' ? `Source unavailable (HTTP ${c.http_status}); the record is unchanged` : `Source changed${c.stats?.added != null ? ` (+${c.stats.added} / −${c.stats.removed} paragraphs)` : ''}`, detail: c.url, link: `#/changes/${c.id}` });
  if (type === 'intel_records') {
    for (const m of (await db.query<any>(`SELECT kind, title, due_on, status FROM intel_milestones WHERE record_id::text = $1`, [id])).rows) out.push({ date: m.due_on, at: null, kind: 'milestone', title: m.title, detail: m.kind.replace(/_/g, ' '), state: m.status });
    for (const d of (await db.query<any>(`SELECT headline, category, event_on, published_on, state FROM intel_developments WHERE record_id::text = $1`, [id])).rows) out.push({ date: d.event_on ?? d.published_on, at: null, kind: 'development', title: d.headline, detail: d.category, state: d.state });
  }
  out.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || (b.at ?? '').localeCompare(a.at ?? ''));
  return { subject: { type, id, title: rec.title ?? rec.name, status: rec.status, state: rec.state, today: today() }, entries: out };
}

// ------------------------------------------------------------------ the public "Changes over time" (owner decision 18 Nov 2026, night, item 8)
// Published and applied events only: the versions of the record written while it was published (an approved change is
// applied as a version) and the approved proposals behind them, with their dates and sources. Never a pending proposal,
// a suggestion, a detected event awaiting review, a source outage, a staff name, a review note or an internal field.
export interface PublicTimelineEntry {
  date: string; kind: 'first_published' | 'change';
  /** Changed public fields; for the status and the legal dates also the values before and after. */
  fields: { field: string; from?: unknown; to?: unknown }[];
  /** The change came from an approved proposal (true), and whether change monitoring found it (detected). */
  approved: boolean; detected: boolean;
  sources: { url: string; title: string | null }[];
}
// Fields never shown: bookkeeping, internal notes and anything that names a person (as the public record page hides them).
const PUBLIC_HIDE = new Set(['version', 'updated_at', 'state', 'last_verified_at', 'verified_by', 'published_at', 'created_at', 'id', 'created_by', 'verification', 'search', 'origin',
  'deleted_at', 'merged_into', 'reviewer', 'notes', 'internal_note', 'review_note', 'published_by', 'editor_reviewed_by', 'analysis_origin', 'verification_outcome', 'verification_at']);
const VALUE_FIELDS = new Set(['status', ...Object.keys(DATE_LABELS)]);
const publicField = (f: string) => !PUBLIC_HIDE.has(f) && !/(^|_)(by|internal|note|notes|hash|enc|search)$/.test(f);
const httpUrl = (u: unknown) => typeof u === 'string' && /^https?:\/\/[^\s]+$/i.test(u);

/** null when the record or institution is not published (the public answer is then 404). */
export async function publicLegalTimeline(db: Db, type: 'intel_records' | 'intel_institutions', id: string): Promise<{ entries: PublicTimelineEntry[]; kind: string | null } | null> {
  const rec = (await db.query<any>(type === 'intel_records'
    ? `SELECT id, kind, published_at FROM intel_records WHERE id::text = $1 AND state = 'published' AND deleted_at IS NULL AND merged_into IS NULL`
    : `SELECT id, NULL::text AS kind, published_at FROM intel_institutions WHERE id::text = $1 AND state = 'published' AND deleted_at IS NULL`, [id])).rows[0];
  if (!rec) return null;
  const versions = (await db.query<any>(`SELECT version, changes, at FROM rec_versions WHERE subject_type = $1 AND subject_id = $2 AND pub_state = 'published' ORDER BY version`, [type, id])).rows;
  const proposals = (await db.query<any>(`SELECT fields, evidence, decided_at, extras->'change_detection' AS cd FROM intel_proposals
    WHERE target_id::text = $1 AND target_type = $2 AND action = 'update' AND status = 'approved' AND decided_at IS NOT NULL ORDER BY decided_at`, [id, type === 'intel_records' ? 'record' : 'institution'])).rows;
  const sourcesOf = (p: any) => {
    const seen = new Set<string>(), out: { url: string; title: string | null }[] = [];
    for (const e of Array.isArray(p.evidence) ? p.evidence : []) if (httpUrl(e?.url) && !seen.has(e.url)) { seen.add(e.url); out.push({ url: e.url, title: (e.source_title || e.publisher || null) as string | null }); }
    return out.slice(0, 8);
  };
  const used = new Set<number>();
  const out: PublicTimelineEntry[] = [];
  const firstPublished = versions[0];
  for (const v of versions) {
    const at = new Date(v.at);
    // Version 1 of most records is the backfill made when versioning began (18 Nov 2026): the first publication date
    // is the record's own published_at when that is earlier.
    if (v === firstPublished) { const pub = rec.published_at ? new Date(rec.published_at) : null;
      out.push({ date: (pub && pub < at ? pub : at).toISOString().slice(0, 10), kind: 'first_published', fields: [], approved: false, detected: false, sources: [] }); continue; }
    const changes = (v.changes && typeof v.changes === 'object' && !Array.isArray(v.changes) ? v.changes : {}) as Record<string, { from?: unknown; to?: unknown }>;
    const fields = Object.keys(changes).filter(publicField).sort().map((f) => (VALUE_FIELDS.has(f) ? { field: f, from: changes[f]?.from ?? null, to: changes[f]?.to ?? null } : { field: f }));
    if (!fields.length) continue;   // only bookkeeping changed: nothing a reader needs
    // The approved proposal applied as this version: decided at most ten minutes before it, and changing the same fields.
    let p: any = null, best = Infinity;
    proposals.forEach((x, i) => {
      const d = at.getTime() - new Date(x.decided_at).getTime();
      const overlap = Object.keys(x.fields ?? {}).some((f) => f in changes);
      if (!used.has(i) && overlap && d >= -60_000 && d <= 600_000 && Math.abs(d) < best) { best = Math.abs(d); p = { x, i }; }
    });
    if (p) used.add(p.i);
    out.push({ date: at.toISOString().slice(0, 10), kind: 'change', fields, approved: !!p, detected: !!p?.x.cd, sources: p ? sourcesOf(p.x) : [] });
  }
  // Approved proposals whose version is not among the published ones (e.g. versions recorded before versioning began).
  proposals.forEach((x, i) => {
    if (used.has(i)) return;
    const fields = Object.keys(x.fields ?? {}).filter(publicField).sort().map((f) => (VALUE_FIELDS.has(f) ? { field: f, to: x.fields[f] ?? null } : { field: f }));
    if (!fields.length || (firstPublished && new Date(x.decided_at) < new Date(firstPublished.at))) return;   // before publication: not a change of the published record
    out.push({ date: new Date(x.decided_at).toISOString().slice(0, 10), kind: 'change', fields, approved: true, detected: !!x.cd, sources: sourcesOf(x) });
  });
  out.sort((a, b) => b.date.localeCompare(a.date) || (a.kind === 'first_published' ? 1 : 0) - (b.kind === 'first_published' ? 1 : 0));
  return { entries: out, kind: rec.kind ?? null };
}
