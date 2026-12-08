// Records of an observatory (M3.0): create, edit, review, publish, unpublish, reject, reopen — one implementation for
// every observatory, driven by its definition (types.ts).
//
// THE PUBLICATION RULE. Publishing needs a person: an Actor of kind 'person' with a staff account. The database refuses
// a published row without the staff accounts of the approver and the publisher (migration 066), so a collector, a seed
// step or an AI operation — none of which has a staff account — can only create candidates. A record is published from
// 'in review' only, when the server-side checklist has no open blocking item; warnings must be acknowledged; blocking
// items cannot be overridden by anyone.
//
// Every write records: an obs_history line (who, person or system, what, field changes), the shared record version
// (rec_versions via modules/publishing/versions.ts), the entity mentions of the entity fields (ent_mentions), the
// claims of its sources and of its field-level quotations (ev_claims), and its separate verification dimensions
// (ev_verification). A change a reader can see on a published record writes the public list of changes (obs_changes).
import crypto from 'node:crypto';
import type { Db } from '../../db.js';
import { recordVersion } from '../publishing/versions.js';
import { monthlyGate } from '../publishing/monthly-gate.js';
import { cleanText, httpUrl, isBlank, isCalendarDate, isIsoCountry, isJurisdiction, partialDate, completeness, type RecordSpec } from '../quality/validate.js';
import { INTERNAL_COMMON, commonFields, isPublicField, isRequired, specificFields } from './registry.js';
import { SHORTEN_MESSAGE, isOpenReuseLicence, quoteItems, quoteViolations } from './licence.js';
import type { CheckItem, FieldDef, FullRecord, ObsClaim, ObsEvent, ObsLink, ObsSource, ObservatoryDef } from './types.js';
import { jobStamp } from '../jobs/context.js';

/** 'ai_check': the first-release account (owner decision of 1 Dec 2026). It can only publish through
 *  publishFirstReleaseAiChecked, and the database limits it to first-release items (migration 359). */
export interface Actor { name: string; kind: 'person' | 'system' | 'ai_check'; staffId?: string | null; admin?: boolean }
export class ObservatoryError extends Error {
  constructor(public code: string, public status = 409, public extra: Record<string, unknown> = {}) { super(code); }
}
const md5 = (s: string) => crypto.createHash('md5').update(s).digest('hex');
const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
const canon = (v: unknown): string => JSON.stringify(v ?? null, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x));
export const words = (s: unknown) => (typeof s === 'string' ? s.trim().split(/\s+/).filter(Boolean).length : 0);

const CAST: Record<FieldDef['kind'], string> = { text: '', longtext: '', date: '', enum: '', number: '::numeric', currency: '', url: '', entity: '', list: '::text[]', country: '', countries: '::text[]' };
const INTERNAL_KIND: Record<(typeof INTERNAL_COMMON)[number], 'text' | 'longtext' | 'fulldate'> = { reviewer: 'text', next_review_at: 'fulldate', method_note: 'longtext', review_note: 'longtext', editor_notes: 'longtext' };

// ------------------------------------------------------------------ ids
/** The public id: prefix + 8 hex of the md5 of the key (longer only if two keys ever collide). */
export async function recordIdFor(db: Db, d: ObservatoryDef, key: string): Promise<string> {
  const h = md5(`${d.dataset}|${key}`).toUpperCase();
  for (const n of [8, 10, 12]) {
    const id = `${d.prefix}-${h.slice(0, n)}`;
    const row = (await db.query<{ key: string }>(`SELECT key FROM obs_records WHERE id = $1`, [id])).rows[0];
    if (!row || row.key === key) return id;
  }
  throw new ObservatoryError('id_collision', 500);
}
export const idPattern = (d: ObservatoryDef) => new RegExp(`^${d.prefix}-[0-9A-F]{8,12}$`);

// ------------------------------------------------------------------ values
function bad(field: string, message: string): never { throw new ObservatoryError('invalid', 400, { field, message }); }
/** One value as stored, by its field kind; '' and null are "empty" (null). Throws 400 for a value that is not valid. */
export function cleanValue(f: Pick<FieldDef, 'name' | 'kind' | 'vocab' | 'max'>, v: unknown): unknown {
  const max = f.max ?? (f.kind === 'longtext' ? 20000 : 1000);
  if (f.kind === 'list' || f.kind === 'countries') {
    if (v == null || v === '') return [];
    if (!Array.isArray(v)) bad(f.name, 'a list is expected');
    const out = [...new Set(v.map((x) => cleanText(x)).filter((x): x is string => !!x))].slice(0, 60);
    if (f.kind === 'countries') { const up = out.map((x) => x.toUpperCase()); for (const c of up) if (!isJurisdiction(c)) bad(f.name, `${c} is not a country code`); return up; }
    for (const x of out) if (x.length > 500) bad(f.name, 'an entry is too long');
    return out;
  }
  if (v == null || (typeof v === 'string' && !v.trim())) return null;
  switch (f.kind) {
    case 'number': { const n = typeof v === 'number' ? v : Number(String(v).replace(/[\s,]/g, '')); if (!Number.isFinite(n) || n < 0 || n > 1e15) bad(f.name, 'a number of 0 or more is expected'); return n; }
    case 'date': { const d = partialDate(v); if (!d || !isCalendarDate(d)) bad(f.name, 'a date as YYYY, YYYY-MM or YYYY-MM-DD is expected'); return d; }
    case 'enum': { const s = String(v); if (!f.vocab || !(s in f.vocab)) bad(f.name, `"${s.slice(0, 40)}" is not one of the values of this field`); return s; }
    case 'currency': { const s = String(v).trim().toUpperCase(); if (!/^[A-Z]{3}$/.test(s)) bad(f.name, 'a three-letter currency code (ISO 4217) is expected'); return s; }
    case 'url': { const u = httpUrl(v, { max: 2000 }); if (!u) bad(f.name, 'a web address (http or https) is expected'); return u; }
    case 'entity': { const s = String(v).trim(); if (!/^E-[A-Z]{2,6}-[0-9A-F]{10}$/.test(s)) bad(f.name, 'an entity id (E-…) is expected'); return s; }
    case 'country': { const s = String(v).trim().toUpperCase(); if (!isJurisdiction(s)) bad(f.name, 'a country code (ISO 3166-1), EU or INT is expected'); return s; }
    default: { const s = cleanText(v); if (s && s.length > max) bad(f.name, `at most ${max} characters`); return s; }
  }
}
/** The fields of a patch a person (or a seed) may set: the defined fields and the internal common columns. */
export function cleanFields(d: ObservatoryDef, input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const known = new Set([...d.fields.map((f) => f.name), ...INTERNAL_COMMON]);
  for (const k of Object.keys(input)) if (!known.has(k)) bad(k, 'not a field of this record');
  for (const f of d.fields) if (f.name in input) out[f.name] = cleanValue(f, input[f.name]);
  for (const k of INTERNAL_COMMON) if (k in input) {
    const kind = INTERNAL_KIND[k];
    if (kind === 'fulldate') { const v = cleanText(input[k]); if (v && !(/^\d{4}-\d{2}-\d{2}$/.test(v) && isCalendarDate(v))) bad(k, 'a full date (YYYY-MM-DD) is expected'); out[k] = v; }
    else out[k] = cleanValue({ name: k, kind, max: kind === 'text' ? 200 : 20000 }, input[k]);
  }
  return out;
}

// ------------------------------------------------------------------ documents
/** The document (doc_documents, M1.8) of an address, created as "cited, not retrieved" when we do not hold it yet. */
export async function ensureDocument(db: Db, url: string, meta: { title?: string | null; publisher?: string | null; sourceId?: string | null; method?: 'manual' | 'connector' } = {}): Promise<string | null> {
  const r = (await db.query<{ id: string }>(`INSERT INTO doc_documents (url, url_key, title, publisher, source_id, collection_method, first_seen_at, synced_at)
      SELECT split_part(btrim($1), '#', 1), aip_url_key($1), $2, $3, (SELECT id FROM src_sources WHERE id = $4), $5, now(), now() WHERE aip_url_key($1) IS NOT NULL
    ON CONFLICT (url_key) DO UPDATE SET url_key = EXCLUDED.url_key RETURNING id`, [url, meta.title ?? null, meta.publisher ?? null, meta.sourceId ?? null, meta.method ?? 'manual'])).rows[0];
  return r?.id ?? null;
}
/** A registered source whose website host is the host of `url`, when exactly one matches. */
async function sourceOfUrl(db: Db, url: string): Promise<string | null> {
  let host: string;
  try { host = new URL(url).hostname.replace(/^www\./, ''); } catch { return null; }
  const rows = (await db.query<{ id: string }>(`SELECT id FROM src_sources WHERE regexp_replace(lower(substring(coalesce(website, feed_url, '') from '^[a-z]+://([^/:?#]+)')), '^www\\.', '') = $1 LIMIT 2`, [host])).rows;
  return rows.length === 1 ? rows[0]!.id : null;
}

// ------------------------------------------------------------------ loading
const SOURCE_COLS = `id::int AS id, position, url, title, publisher, source_type, role, date, language, quote, supports, source_id, document_id::text AS document_id, http_status, ok, last_checked, origin`;
export async function sourcesOf(db: Db, id: string): Promise<ObsSource[]> {
  return (await db.query<any>(`SELECT ${SOURCE_COLS} FROM obs_sources WHERE record_id = $1 ORDER BY position, id`, [id])).rows.map((s) => ({ ...s, last_checked: iso(s.last_checked) }));
}
const TARGET_TITLE = `CASE l.target_type WHEN 'im_cases' THEN (SELECT c.title FROM im_cases c WHERE c.id = l.target_id) WHEN 'intel_records' THEN (SELECT r.title FROM intel_records r WHERE r.id::text = l.target_id)
  WHEN 'algo_systems' THEN (SELECT coalesce(a.name_en, a.name_original) FROM algo_systems a WHERE a.id = l.target_id) WHEN 'obs_records' THEN (SELECT o.title FROM obs_records o WHERE o.id = l.target_id) END`;
const TARGET_PUBLIC = `CASE l.target_type WHEN 'im_cases' THEN EXISTS (SELECT 1 FROM im_cases c WHERE c.id = l.target_id AND c.state = 'published')
  WHEN 'intel_records' THEN EXISTS (SELECT 1 FROM intel_records r WHERE r.id::text = l.target_id AND r.state = 'published' AND r.deleted_at IS NULL)
  WHEN 'algo_systems' THEN EXISTS (SELECT 1 FROM algo_systems a WHERE a.id = l.target_id AND a.hidden_at IS NULL)
  WHEN 'obs_records' THEN EXISTS (SELECT 1 FROM obs_records o WHERE o.id = l.target_id AND o.state = 'published') END`;
export async function linksOf(db: Db, id: string): Promise<(ObsLink & { target_title: string | null; target_public: boolean })[]> {
  return (await db.query<any>(`SELECT l.id::int AS id, l.target_type, l.target_id, l.relation, l.basis, l.document_id::text AS document_id, l.state, l.note, ${TARGET_TITLE} AS target_title, ${TARGET_PUBLIC} AS target_public
    FROM obs_links l WHERE l.record_id = $1 ORDER BY l.id`, [id])).rows;
}

export async function loadRecord(db: Db, d: ObservatoryDef, id: string): Promise<FullRecord | null> {
  const r = (await db.query<any>(`SELECT o.*, x.* FROM obs_records o JOIN ${d.recordType} x ON x.id = o.id WHERE o.id = $1 AND o.dataset = $2`, [id, d.dataset])).rows[0];
  if (!r) return null;
  for (const f of d.fields) if (f.kind === 'number' && r[f.name] != null) r[f.name] = Number(r[f.name]);
  const events = (await db.query<any>(`SELECT date, event_type, description, source_index FROM obs_events WHERE record_id = $1 ORDER BY position, id`, [id])).rows;
  const claims = (await db.query<any>(`SELECT c.id::int AS id, c.field, c.claim_text AS statement, c.quote, c.page, c.section, c.claim_support, c.method, c.url, c.origin_table, c.origin_part
    FROM ev_claims c WHERE c.subject_type = $1 AND c.subject_id = $2 AND c.superseded_at IS NULL ORDER BY c.id`, [d.recordType, id])).rows;
  const sources = await sourcesOf(db, id);
  if (sources.length) {
    // the registry's licence of each source (read only; short quotations at entry, licence.ts)
    const lic = new Map((await db.query<{ id: number; licence: string | null }>(`SELECT s.id::int AS id, src.licence FROM obs_sources s LEFT JOIN src_sources src ON src.id = s.source_id WHERE s.record_id = $1`, [id])).rows.map((x) => [x.id, x.licence]));
    for (const s of sources) { s.licence = lic.get(s.id!) ?? null; s.licence_open = isOpenReuseLicence(s.licence); }
  }
  const byUrl = new Map(sources.map((s, i) => [s.url, i]));
  return { ...r, created_at: iso(r.created_at), updated_at: iso(r.updated_at), approved_at: iso(r.approved_at), published_at: iso(r.published_at), first_published_at: iso(r.first_published_at),
    public_updated_at: iso(r.public_updated_at), reviewed_at: iso(r.reviewed_at), last_checked_at: iso(r.last_checked_at),
    next_review_at: r.next_review_at ? (r.next_review_at instanceof Date ? r.next_review_at.toISOString().slice(0, 10) : String(r.next_review_at).slice(0, 10)) : null,
    sources, events, links: await linksOf(db, id),
    claims: claims.filter((c) => c.origin_table === 'obs_records').map((c) => ({ id: c.id, field: c.field, statement: c.statement, quote: c.quote, page: c.page, section: c.section, claim_support: c.claim_support, method: c.method,
      source_index: c.url != null ? byUrl.get(c.url) ?? null : null })),
    source_claims: claims.filter((c) => c.origin_table === 'obs_sources').length,
  } as FullRecord;
}

// ------------------------------------------------------------------ the checklist (computed by the server)
const REACHABLE = (s: ObsSource) => s.ok === true || (s.ok == null && s.http_status != null && s.http_status >= 200 && s.http_status < 400);
/** The field rules of a record for completeness and data quality. */
export function recordSpec(d: ObservatoryDef): RecordSpec {
  const spec: RecordSpec = {};
  for (const f of d.fields) {
    const cond = typeof f.required === 'function' ? f.required : null;
    spec[f.name] = {
      required: cond ? true : !!f.required, ...(cond ? { when: (r: Record<string, unknown>) => cond(r) } : {}),
      kind: f.kind === 'date' ? 'date' : f.kind === 'country' ? 'jurisdiction' : f.kind === 'url' ? 'url' : f.kind === 'list' || f.kind === 'countries' ? 'list' : undefined,
      vocab: f.vocab,
    };
  }
  return spec;
}
export function checklist(d: ObservatoryDef, r: FullRecord): CheckItem[] {
  const missing = d.fields.filter((f) => isRequired(f, r) && isBlank(r[f.name])).map((f) => f.label);
  const official = r.sources.filter((s) => d.officialSourceTypes.includes(s.source_type ?? ''));
  const n = words(r.summary);
  const items: CheckItem[] = [
    { id: 'required', ok: !missing.length, blocking: true, text: missing.length ? `Required fields are empty: ${missing.join(', ')}` : 'Every required field is filled in' },
    { id: 'source', ok: r.sources.length > 0, blocking: true, text: r.sources.length ? `${r.sources.length} source(s)` : 'The record has no source', hint: 'Every published record shows its sources.' },
    { id: 'official_source', ok: official.length > 0, blocking: true, text: official.length ? `${official.length} official source(s)` : 'No official source (a decision, judgment, filing or the authority’s own publication)',
      hint: 'A record that names an organisation needs at least one official primary source.' },
    { id: 'reachable', ok: r.sources.some(REACHABLE), warn: true, text: r.sources.some(REACHABLE) ? `${r.sources.filter(REACHABLE).length} of ${r.sources.length} sources are known to open` : 'No source is known to open (not checked yet, or broken)',
      hint: 'Open the sources before publishing; a link check records the result.' },
    // a tracker record type shows no summary publicly (ObservatoryDef.publicSummary = false): no summary item at all
    ...(d.publicSummary === false ? [] : [{ id: 'summary', ok: n >= 15 && n <= 160, warn: true, text: n < 15 ? `The summary is very short (${n} words)` : n > 160 ? `The summary has ${n} words (about 140 at most)` : `The summary has ${n} words` }]),
    { id: 'title', ok: !!r.title && r.title.length <= 140, warn: true, text: r.title.length > 140 ? `The title has ${r.title.length} characters (140 at most)` : 'The title fits' },
    { id: 'person', ok: true, text: 'Publication is by a person: the approval records your name, and nothing is published automatically' },
  ];
  return [...items, ...quoteItems(d.fields, r), ...(d.checklist?.(r) ?? [])];
}
/** Short quotations at entry: a quoted field (FieldDef.quoteLimit) whose text, or whose source, changed in this write may
 *  not be longer than its source's licence allows (licence.ts). `only` unset: every quoted field (a new record). */
async function checkQuotations(db: Db, d: ObservatoryDef, id: string, only?: Set<string>) {
  if (!d.fields.some((f) => f.quoteLimit) || (only && !only.size)) return;
  const v = quoteViolations(d.fields, (await loadRecord(db, d, id))!, only)[0];
  if (v) bad(v.f.name, `${v.f.label} (${v.n} characters): ${SHORTEN_MESSAGE(v.max)}`);
}
const openBlocking = (items: CheckItem[]) => items.filter((x) => !x.ok && !x.warn);
const openWarnings = (items: CheckItem[]) => items.filter((x) => !x.ok && x.warn);

// ------------------------------------------------------------------ writing the parts
async function writeSources(db: Db, d: ObservatoryDef, id: string, list: ObsSource[], actor: Actor) {
  const old = new Map((await sourcesOf(db, id)).map((s) => [s.url, s]));
  // who first added a source, and when, stays with the source when the list is rewritten (no provenance is lost by an edit)
  const first = new Map((await db.query<{ url: string; added_by: string; created_at: unknown }>(`SELECT url, added_by, created_at FROM obs_sources WHERE record_id = $1`, [id])).rows.map((s) => [s.url, s]));
  const seen = new Set<string>();
  await db.query(`DELETE FROM obs_sources WHERE record_id = $1`, [id]);
  let position = 0;
  for (const raw of list.slice(0, 100)) {
    const url = httpUrl(raw.url, { max: 2000 });
    if (!url) bad('sources', `not a web address: ${String(raw.url).slice(0, 80)}`);
    if (seen.has(url)) continue;
    seen.add(url);
    const type = raw.source_type && raw.source_type in d.sourceTypes ? raw.source_type : raw.source_type ? bad('sources', `unknown source type ${raw.source_type}`) : 'other';
    const role = ['official_decision', 'establishes_status', 'supporting', 'background'].includes(raw.role ?? '') ? raw.role! : 'supporting';
    const o = old.get(url);
    const sourceId = raw.source_id ?? o?.source_id ?? (await sourceOfUrl(db, url));
    const docId = await ensureDocument(db, url, { title: cleanText(raw.title), publisher: cleanText(raw.publisher), sourceId, method: actor.kind === 'system' && raw.origin?.startsWith('collector') ? 'connector' : 'manual' });
    const date = raw.date ? partialDate(raw.date) : null;
    await db.query(`INSERT INTO obs_sources (record_id, position, url, document_id, source_id, title, publisher, source_type, role, date, language, quote, supports, http_status, ok, last_checked, origin, added_by, created_at)
      VALUES ($1,$2,$3,$4,(SELECT id FROM src_sources WHERE id = $5),$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,coalesce($19::timestamptz, now()))`,
      [id, position++, url, docId, sourceId, cleanText(raw.title)?.slice(0, 600) ?? null, cleanText(raw.publisher)?.slice(0, 300) ?? null, type, role, date, cleanText(raw.language)?.slice(0, 12) ?? null,
        cleanText(raw.quote)?.slice(0, 4000) ?? null, cleanText(raw.supports)?.slice(0, 2000) ?? null, o?.http_status ?? raw.http_status ?? null, o?.last_checked ? o.ok : raw.ok ?? o?.ok ?? null,
        o?.last_checked ?? raw.last_checked ?? null, o?.origin ?? raw.origin ?? (actor.kind === 'person' ? 'person' : 'system'), first.get(url)?.added_by ?? actor.name, first.get(url)?.created_at ?? null]);
  }
}
async function writeEvents(db: Db, d: ObservatoryDef, id: string, list: ObsEvent[]) {
  await db.query(`DELETE FROM obs_events WHERE record_id = $1`, [id]);
  let position = 0;
  for (const e of list.slice(0, 200)) {
    const desc = cleanText(e.description);
    if (!desc) bad('events', 'every event needs a description');
    if (d.eventTypes && !(e.event_type in d.eventTypes)) bad('events', `unknown event type ${e.event_type}`);
    const date = e.date ? partialDate(e.date) : null;
    if (e.date && !date) bad('events', 'an event date is YYYY, YYYY-MM or YYYY-MM-DD');
    await db.query(`INSERT INTO obs_events (record_id, position, date, event_type, description, source_index) VALUES ($1,$2,$3,$4,$5,$6)`,
      [id, position++, date, e.event_type, desc.slice(0, 2000), Number.isInteger(e.source_index) ? e.source_index : null]);
  }
}
const RELATIONS = ['RELATES_TO', 'ADDRESSED_BY', 'INVESTIGATES', 'APPLIES', 'HAS_ASSESSMENT', 'ASSESSES', 'EVALUATES', 'CONCERNS_STANDARD', 'REFERENCED_IN_LAW', 'HAS_LEGAL_BASIS'];   // ASSESSES: migration 105; EVALUATES: migration 120; CONCERNS_STANDARD, REFERENCED_IN_LAW: migration 135; HAS_LEGAL_BASIS: migration 140
const BASES = ['shared_source_document', 'seed_origin', 'person', 'shared_entity_and_name'];
async function writeLinks(db: Db, id: string, list: ObsLink[], actor: Actor) {
  const keep: number[] = [];
  for (const l of list.slice(0, 100)) {
    if (!['im_cases', 'intel_records', 'algo_systems', 'obs_records'].includes(l.target_type) || !RELATIONS.includes(l.relation)) bad('links', 'unknown link type');
    // Only a person confirms a link; a system step can only propose one (and the database refuses a confirmation without a person, migration 075).
    const state = ['proposed', 'confirmed', 'rejected'].includes(l.state) && (l.state !== 'confirmed' || actor.kind === 'person') ? l.state : 'proposed';
    const r = (await db.query<{ id: number }>(`INSERT INTO obs_links (record_id, target_type, target_id, relation, basis, document_id, state, note, created_by, confirmed_by)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
      ON CONFLICT (record_id, target_type, target_id, relation) DO UPDATE SET state = EXCLUDED.state, note = coalesce(EXCLUDED.note, obs_links.note),
        confirmed_by = CASE WHEN EXCLUDED.state = 'confirmed' AND obs_links.state <> 'confirmed' THEN EXCLUDED.confirmed_by ELSE obs_links.confirmed_by END RETURNING id::int AS id`,
      [id, l.target_type, String(l.target_id).slice(0, 80), l.relation, BASES.includes(l.basis) ? l.basis : 'person', l.document_id ?? null, state,
        cleanText(l.note)?.slice(0, 600) ?? null, actor.name, state === 'confirmed' && actor.kind === 'person' ? actor.name : null])).rows[0]!;
    keep.push(r.id);
  }
  await db.query(`DELETE FROM obs_links WHERE record_id = $1 AND NOT (id = ANY($2::bigint[]))`, [id, keep]);
}

const TIER_OF_SOURCE = async (db: Db, d: ObservatoryDef, s: ObsSource) => {
  if (s.source_id) { const t = (await db.query<{ t: number }>(`SELECT authority_tier AS t FROM src_sources WHERE id = $1`, [s.source_id])).rows[0]?.t; if (t) return ['tier1_official_primary', 'tier2_igo', 'tier3_reputable_secondary', 'tier4_other'][t - 1]!; }
  return d.officialSourceTypes.includes(s.source_type ?? '') ? 'tier1_official_primary' : 'tier3_reputable_secondary';
};
const ACCESS_OF = (s: ObsSource) => (s.ok === true || REACHABLE(s) ? 'retrieved' : s.ok === false ? (s.http_status === 404 || s.http_status === 410 ? 'broken' : 'error') : 'not_attempted');

/** Claims (ev_claims): one per source (what it supports, its quotation), and the field-level quotations a person recorded. */
async function writeClaims(db: Db, d: ObservatoryDef, id: string, fieldClaims: ObsClaim[] | undefined, actor: Actor, methodNote: string | null) {
  const sources = await sourcesOf(db, id);
  const method = actor.kind === 'person' ? 'human' : 'imported_snapshot';
  const rows: { origin_table: string; origin_id: string; origin_part: string; field: string; text: string | null; quote: string | null; page: number | null; section: string | null; src: ObsSource | null }[] = [];
  for (const s of sources) rows.push({ origin_table: 'obs_sources', origin_id: `${id}|${s.url}`, origin_part: '', field: 'record', text: s.supports ?? null, quote: s.quote ?? null, page: null, section: null, src: s });
  const current = fieldClaims ?? (await loadRecord(db, d, id))?.claims ?? [];
  for (const c of current.slice(0, 200)) {
    const field = c.field === 'record' || d.fields.some((f) => f.name === c.field) ? c.field : bad('claims', `unknown field ${c.field}`);
    const src = c.source_index != null ? sources[c.source_index] ?? null : null;
    if (!src && c.source_index != null) bad('claims', 'a claim points at a source that does not exist');
    const quote = cleanText(c.quote)?.slice(0, 4000) ?? null, text = cleanText(c.statement)?.slice(0, 2000) ?? null;
    if (!quote && !text) bad('claims', 'a claim needs a statement or a quotation');
    rows.push({ origin_table: 'obs_records', origin_id: id, origin_part: `claim:${field}:${md5(`${text}|${quote}|${src?.url ?? ''}|${c.page ?? ''}|${c.section ?? ''}`).slice(0, 12)}`, field, text, quote,
      page: Number.isInteger(c.page) ? c.page! : null, section: cleanText(c.section)?.slice(0, 200) ?? null, src });
  }
  const keep: string[] = [];
  for (const r of rows) {
    const hash = md5(canon([r.field, r.text, r.quote, r.page, r.section, r.src?.url ?? null, r.src?.source_type ?? null, r.src?.ok ?? null]));
    keep.push(`${r.origin_table}|${r.origin_id}|${r.origin_part}`);
    const cur = (await db.query<{ id: number; origin_hash: string }>(`SELECT id::int AS id, origin_hash FROM ev_claims WHERE origin_table = $1 AND origin_id = $2 AND origin_part = $3 AND superseded_at IS NULL`,
      [r.origin_table, r.origin_id, r.origin_part])).rows[0];
    if (cur?.origin_hash === hash) continue;
    if (cur) await db.query(`UPDATE ev_claims SET superseded_at = now() WHERE id = $1`, [cur.id]);
    const ins = (await db.query<{ id: number }>(`INSERT INTO ev_claims (subject_type, subject_id, field, claim_text, document_id, url, quote, page, section, method, method_note, source_accessibility, source_authority, retrieval,
        claim_support, human_review, verification_basis, recorded_at, origin_table, origin_id, origin_part, origin_hash, created_by)
      VALUES ($1,$2,$3,$4,$5::uuid,$6,$7,$8,$9,$10,$11,$12,$13,
        CASE WHEN EXISTS (SELECT 1 FROM doc_versions v WHERE v.document_id = $5::uuid AND v.content_retrieved) THEN 'retrieved_not_assessed' ELSE 'not_retrieved' END,
        'not_assessed', 'not_reviewed', $14::jsonb, now(), $15,$16,$17,$18,$19) RETURNING id::int AS id`,
      [d.recordType, id, r.field, r.text, r.src?.document_id ?? null, r.src?.url ?? null, r.quote, r.page, r.section, method, methodNote, r.src ? ACCESS_OF(r.src) : 'not_attempted',
        r.src ? await TIER_OF_SOURCE(db, d, r.src) : null, JSON.stringify({ source_accessibility: 'obs_sources.ok / http_status', source_authority: 'src_sources.authority_tier, else the source type' }),
        r.origin_table, r.origin_id, r.origin_part, hash, actor.name])).rows[0]!;
    if (cur) await db.query(`UPDATE ev_claims SET superseded_by = $2 WHERE id = $1`, [cur.id, ins.id]);
  }
  await db.query(`UPDATE ev_claims SET superseded_at = now() WHERE subject_type = $1 AND subject_id = $2 AND superseded_at IS NULL AND origin_table IN ('obs_sources','obs_records')
    AND NOT ((origin_table || '|' || origin_id || '|' || origin_part) = ANY($3::text[]))`, [d.recordType, id, keep]);
}

/** Entity mentions (ent_mentions) of the entity fields: a person's choice ('person'), or a seed's resolution. */
async function writeMentions(db: Db, d: ObservatoryDef, r: FullRecord, actor: Actor, seedMatch: Record<string, string> = {}) {
  for (const f of d.fields.filter((x) => x.kind === 'entity' && x.entity)) {
    const ent = r[f.name] as string | null, name = (r[f.entity!.nameField] as string | null) ?? null;
    if (!ent) { await db.query(`UPDATE ent_mentions SET gone_at = now(), updated_at = now() WHERE subject_type = $1 AND subject_id = $2 AND field = $3 AND gone_at IS NULL`, [d.recordType, r.id, f.name]); continue; }
    const e = (await db.query<{ name: string; type: string }>(`SELECT name, type FROM ent_entities WHERE id = $1`, [ent])).rows[0];
    if (!e) bad(f.name, 'no such entity');
    if (!f.entity!.types.includes(e.type)) bad(f.name, `an entity of type ${f.entity!.types.join(' or ')} is expected`);
    const match = actor.kind === 'person' ? 'person' : seedMatch[f.name] ?? 'same_name';
    await db.query(`INSERT INTO ent_mentions (entity_id, subject_type, subject_id, field, ordinal, raw_value, name, role, country_scope, match, confidence, signals)
        VALUES ($1,$2,$3,$4,0,$5,$6,$7,$8,$9,$10,$11::jsonb)
      ON CONFLICT (subject_type, subject_id, field, ordinal) DO UPDATE SET entity_id = EXCLUDED.entity_id, raw_value = EXCLUDED.raw_value, name = EXCLUDED.name, role = EXCLUDED.role,
        match = EXCLUDED.match, confidence = EXCLUDED.confidence, signals = EXCLUDED.signals, gone_at = NULL, updated_at = now()`,
      [ent, d.recordType, r.id, f.name, name ?? e.name, name ?? e.name, f.entity!.role, r.country ?? null, match, match === 'person' ? 'high' : 'medium',
        JSON.stringify({ by: actor.name, kind: actor.kind })]);
  }
}

/** The separate verification dimensions of a record (ev_verification), by fixed rules; never one score. */
export function deriveDimensions(d: ObservatoryDef, r: FullRecord, claimSupport: string[]): { dimension: string; value: string; basis: string; detail?: Record<string, unknown> }[] {
  const pick = (vals: string[], order: string[]) => order.find((o) => vals.includes(o));
  const access = pick(r.sources.map(ACCESS_OF), ['retrieved', 'broken', 'error', 'not_attempted']) ?? 'not_attempted';
  const official = r.sources.some((s) => d.officialSourceTypes.includes(s.source_type ?? ''));
  const comp = completeness(r, recordSpec(d));
  const statusAsOf = typeof r.status_as_of === 'string' && /^\d{4}(-\d{2}(-\d{2})?)?$/.test(r.status_as_of) ? r.status_as_of : null;
  return [
    { dimension: 'source_accessibility', value: access, basis: 'best link health of the sources (obs_sources.ok, http_status)' },
    { dimension: 'source_authority', value: official ? 'tier1_official_primary' : r.sources.length ? 'tier3_reputable_secondary' : 'not_recorded', basis: 'an official source type among the sources' },
    { dimension: 'retrieval', value: 'not_retrieved', basis: 'observatory sources are cited; retrieval by connector is recorded on the document' },
    { dimension: 'claim_support', value: pick(claimSupport, ['contradicted', 'supported', 'partly_supported', 'not_stated', 'not_assessed']) ?? 'not_assessed', basis: 'claims of the record (ev_claims)' },
    { dimension: 'completeness', value: comp.value, basis: 'the field rules of the observatory', detail: { required: comp.required, optional: comp.optional } },
    { dimension: 'classification_confidence', value: r.approved_by_staff ? 'human_confirmed' : r.created_by_kind === 'system' ? 'extracted' : 'human_confirmed',
      basis: r.approved_by_staff ? 'approved by a person' : r.created_by_kind === 'system' ? `derived by a fixed rule from ${r.origin}; not yet confirmed by a person` : 'entered by a person' },
    // A record published by the owner's decision after an independent source check (migration 257) was not reviewed by a
    // person one by one: it never reads as an individual review.
    r.approval_basis === 'owner_decision' && r.state === 'published'
      ? { dimension: 'human_review', value: 'bulk_published_no_individual_review', basis: `published by an owner decision after an independent source check (${String(r.approval_decision ?? '').slice(0, 200)}): not individually reviewed by a person` }
      : { dimension: 'human_review', value: r.state === 'rejected' ? 'rejected' : r.approved_by_staff ? 'individually_reviewed' : 'not_reviewed', basis: 'approval by a person (obs_records.approved_by_staff)' },
    { dimension: 'current_status', value: r.last_checked_at ? `confirmed_current_at:${String(r.last_checked_at).slice(0, 10)}` : statusAsOf ? `stated_as_of:${statusAsOf}` : 'not_checked',
      basis: r.approval_basis === 'owner_decision' && r.last_checked_at ? 'the date of the independent source check, else the status date stated' : 'last check by a person, else the status date stated' },
  ];
}
async function writeDimensions(db: Db, d: ObservatoryDef, r: FullRecord) {
  const support = (await db.query<{ v: string }>(`SELECT claim_support AS v FROM ev_claims WHERE subject_type = $1 AND subject_id = $2 AND superseded_at IS NULL AND claim_support IS NOT NULL`, [d.recordType, r.id])).rows.map((x) => x.v);
  for (const x of deriveDimensions(d, r, support)) {
    const h = md5(canon([x.value, x.detail ?? {}]));
    const cur = (await db.query<{ id: number; value_hash: string }>(`SELECT id::int AS id, value_hash FROM ev_verification WHERE current AND subject_type = $1 AND subject_id = $2 AND dimension = $3`, [d.recordType, r.id, x.dimension])).rows[0];
    if (cur?.value_hash === h) continue;
    if (cur) await db.query(`UPDATE ev_verification SET current = false, superseded_at = now() WHERE id = $1`, [cur.id]);
    await db.query(`INSERT INTO ev_verification (subject_type, subject_id, dimension, value, basis, detail, method, assessed_by, value_hash) VALUES ($1,$2,$3,$4,$5,$6::jsonb,'program','observatory record write',$7)`,
      [d.recordType, r.id, x.dimension, x.value, x.basis, JSON.stringify(x.detail ?? {}), h]);
  }
}

interface Diff { field: string; from: unknown; to: unknown }
async function addHistory(db: Db, id: string, actor: Actor, action: string, fields: Diff[] = [], note: string | null = null) {
  const short = (v: unknown) => (typeof v === 'string' && v.length > 1500 ? `${v.slice(0, 1500)} […]` : v);
  await db.query(`INSERT INTO obs_history (record_id, actor, actor_kind, action, fields, note) VALUES ($1,$2,$3,$4,$5::jsonb,$6)`,
    [id, actor.name, actor.kind, action, JSON.stringify(fields.map((f) => ({ field: f.field, from: short(f.from), to: short(f.to) }))), note]);
}
/** After every write: history, derived columns, mentions, claims, dimensions, version. */
async function afterWrite(db: Db, d: ObservatoryDef, id: string, actor: Actor, action: string, diff: Diff[], note: string | null, o: { claims?: ObsClaim[]; seedMatch?: Record<string, string>; methodNote?: string | null } = {}) {
  await addHistory(db, id, actor, action, diff, note);
  await writeClaims(db, d, id, o.claims, actor, o.methodNote ?? null);
  const r = (await loadRecord(db, d, id))!;
  await db.query(`UPDATE obs_records SET search_text = $2, card = $3::jsonb, year = nullif(substring(coalesce(date_key, '') from '^[0-9]{4}'), '')::int WHERE id = $1`,
    [id, d.searchText(r).slice(0, 20000), JSON.stringify(d.card(r))]);
  await writeMentions(db, d, r, actor, o.seedMatch);
  await writeDimensions(db, d, r);
  await recordVersion(db, d.recordType, id, { by: actor.name, reason: note ?? action.replace(/_/g, ' '), origin: `observatory.${action}` });
  await db.query(`UPDATE obs_records SET record_version = coalesce((SELECT max(version) FROM rec_versions WHERE subject_type = $2 AND subject_id = $1), 0) WHERE id = $1`, [id, d.recordType]);
}

// ------------------------------------------------------------------ create and edit
export interface RecordInput { key?: string; fields: Record<string, unknown>; sources?: ObsSource[]; events?: ObsEvent[]; links?: ObsLink[]; claims?: ObsClaim[]; origin?: string; origin_ref?: string | null; seedMatch?: Record<string, string>; methodNote?: string | null }

async function writeColumns(db: Db, d: ObservatoryDef, id: string, values: Record<string, unknown>) {
  const common = Object.keys(values).filter((k) => commonFields(d).some((f) => f.name === k) || (INTERNAL_COMMON as readonly string[]).includes(k));
  const specific = Object.keys(values).filter((k) => specificFields(d).some((f) => f.name === k));
  const set = async (table: string, cols: string[]) => {
    if (!cols.length) return;
    const params: unknown[] = [id];
    const sets = cols.map((k) => { params.push(values[k]); const f = d.fields.find((x) => x.name === k); return `"${k}" = $${params.length}${f ? CAST[f.kind] : k === 'next_review_at' ? '::date' : ''}`; });
    await db.query(`UPDATE ${table} SET ${sets.join(', ')}${table === 'obs_records' ? ', updated_at = now()' : ''} WHERE id = $1`, params);
  };
  await set('obs_records', common);
  await set(d.recordType, specific);
}

/** Create a record as a CANDIDATE (by a person or by a system step). An existing key is never overwritten. */
export async function createRecord(outer: Db, d: ObservatoryDef, input: RecordInput, actor: Actor): Promise<{ id: string; created: boolean }> {
  return outer.transaction(async (db) => {
    const key = input.key ?? `manual:${crypto.randomUUID()}`;
    const existing = (await db.query<{ id: string }>(`SELECT id FROM obs_records WHERE key = $1`, [key])).rows[0];
    if (existing) return { id: existing.id, created: false };
    let values = cleanFields(d, input.fields);
    if (d.normalise) values = { ...values, ...d.normalise({ ...values }) };
    const title = values.title as string | null;
    if (!title) bad('title', 'a record needs a title');
    const id = await recordIdFor(db, d, key);
    const stamp = jobStamp();   // the run and the collector job that create it (set once, never changed; migration 358)
    await db.query(`INSERT INTO obs_records (id, dataset, record_type, key, title, origin, origin_ref, created_by, created_by_kind, run_id, collector_job_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [id, d.dataset, d.recordType, key, title, input.origin ?? (actor.kind === 'person' ? 'manual' : 'system'), input.origin_ref ?? null, actor.name, actor.kind, stamp.runId, stamp.jobId]);
    await db.query(`INSERT INTO ${d.recordType} (id) VALUES ($1)`, [id]);
    await writeColumns(db, d, id, values);
    if (input.sources) await writeSources(db, d, id, input.sources, actor);
    if (input.events) await writeEvents(db, d, id, input.events);
    if (input.links) await writeLinks(db, id, input.links, actor);
    await checkQuotations(db, d, id);
    const action = actor.kind === 'person' ? 'created' : input.origin?.startsWith('collector') ? 'collected' : 'seeded';
    await afterWrite(db, d, id, actor, action, [], input.origin_ref ? `from ${input.origin ?? 'system'} ${input.origin_ref}` : null, { claims: input.claims ?? [], seedMatch: input.seedMatch, methodNote: input.methodNote });
    return { id, created: true };
  });
}

/** Edit a record (a person). A published record may not be left with a newly open blocking checklist item. */
export async function updateRecord(outer: Db, d: ObservatoryDef, id: string, patch: Omit<RecordInput, 'key'>, actor: Actor, o: { note?: string | null } = {}) {
  if (actor.kind !== 'person') throw new ObservatoryError('person_required', 403);
  return outer.transaction(async (db) => {
    const cur = await loadRecord(db, d, id);
    if (!cur) throw new ObservatoryError('not_found', 404);
    if (cur.state === 'archived') throw new ObservatoryError('wrong_state', 409, { state: cur.state });
    let values = cleanFields(d, patch.fields ?? {});
    if (d.normalise) values = { ...values, ...Object.fromEntries(Object.entries(d.normalise({ ...cur, ...values })).filter(([k]) => d.fields.some((f) => f.name === k))) };
    if ('title' in values && !values.title) bad('title', 'a record needs a title');
    const diff: Diff[] = Object.entries(values).filter(([k, v]) => canon(cur[k] ?? (Array.isArray(v) ? [] : null)) !== canon(v ?? (Array.isArray(v) ? [] : null))).map(([field, to]) => ({ field, from: cur[field] ?? null, to }));
    const changedValues = Object.fromEntries(diff.map((x) => [x.field, x.to]));
    const srcChanged = patch.sources && canon(patch.sources.map((s) => [s.url, s.title ?? null, s.publisher ?? null, s.source_type ?? 'other', s.role ?? 'supporting', s.date ?? null, s.quote ?? null, s.supports ?? null]))
      !== canon(cur.sources.map((s) => [s.url, s.title ?? null, s.publisher ?? null, s.source_type ?? 'other', s.role ?? 'supporting', s.date ?? null, s.quote ?? null, s.supports ?? null]));
    if (cur.state === 'published') {
      const after = { ...cur, ...changedValues, sources: patch.sources ? patch.sources.map((s) => ({ ...cur.sources.find((x) => x.url === s.url), ...s })) : cur.sources } as FullRecord;
      const was = new Set(openBlocking(checklist(d, cur)).map((x) => x.id));
      const opened = openBlocking(checklist(d, after)).filter((x) => !was.has(x.id));
      if (opened.length) throw new ObservatoryError('checklist_would_open', 409, { open: opened.map((x) => x.text), message: 'This record is published. With this change it would no longer pass the checklist.' });
    }
    await writeColumns(db, d, id, changedValues);
    if (patch.sources) await writeSources(db, d, id, patch.sources, actor);
    if (patch.events) await writeEvents(db, d, id, patch.events);
    if (patch.links) await writeLinks(db, id, patch.links, actor);
    const changed = new Set(diff.map((x) => x.field));
    await checkQuotations(db, d, id, new Set(d.fields.filter((f) => f.quoteLimit && (changed.has(f.name) || changed.has(f.quoteLimit.source))).map((f) => f.name)));
    const fields = [...diff.map((x) => x.field), ...(srcChanged ? ['sources'] : []), ...(patch.events ? ['events'] : [])];
    if (fields.length) await db.query(`UPDATE obs_records SET edited_fields = (SELECT array_agg(DISTINCT f) FROM unnest(edited_fields || $2::text[]) f), updated_at = now() WHERE id = $1`, [id, fields]);
    const publicChange = diff.some((x) => { const f = d.fields.find((y) => y.name === x.field); return f && isPublicField(f); }) || srcChanged || !!patch.events;
    if (cur.state === 'published' && publicChange) {
      const statusChanged = !!d.statusField && diff.some((x) => x.field === d.statusField);
      await db.query(`INSERT INTO obs_changes (record_id, change, note, created_by) VALUES ($1,$2,$3,$4)`, [id, statusChanged ? 'status_changed' : 'updated', cleanText(o.note)?.slice(0, 600) ?? null, actor.name]);
      await db.query(`UPDATE obs_records SET public_updated_at = now() WHERE id = $1`, [id]);
    }
    await afterWrite(db, d, id, actor, 'edited', srcChanged ? [...diff, { field: 'sources', from: cur.sources.length, to: patch.sources!.length }] : diff, cleanText(o.note) ?? null, { claims: patch.claims });
    return loadRecord(db, d, id);
  });
}

/**
 * A system step PROPOSES a link to a related record (never confirms one): a new link only, in state 'proposed', with its
 * basis and note; the record's trail and version follow. An existing link (proposed, confirmed or rejected by a person)
 * is left as it is. Returns whether a link was added.
 */
export async function proposeLink(outer: Db, d: ObservatoryDef, id: string, l: Omit<ObsLink, 'state' | 'id'>, actor: Actor): Promise<boolean> {
  if (!['im_cases', 'intel_records', 'algo_systems', 'obs_records'].includes(l.target_type) || !RELATIONS.includes(l.relation) || !BASES.includes(l.basis)) bad('links', 'unknown link type');
  return outer.transaction(async (db) => {
    const r = (await db.query(`INSERT INTO obs_links (record_id, target_type, target_id, relation, basis, document_id, state, note, created_by)
        SELECT $1,$2,$3,$4,$5,$6,'proposed',$7,$8 WHERE EXISTS (SELECT 1 FROM obs_records WHERE id = $1 AND dataset = $9)
      ON CONFLICT (record_id, target_type, target_id, relation) DO NOTHING RETURNING id`,
      [id, l.target_type, String(l.target_id).slice(0, 80), l.relation, l.basis, l.document_id ?? null, cleanText(l.note)?.slice(0, 600) ?? null, actor.name, d.dataset])).rows.length > 0;
    if (!r) return false;
    await addHistory(db, id, actor, 'link_proposed', [{ field: 'links', from: null, to: `${l.target_type} ${l.target_id} (${l.relation}, proposed)` }], cleanText(l.note) ?? null);
    await recordVersion(db, d.recordType, id, { by: actor.name, reason: 'link proposed', origin: 'observatory.link_proposed' });
    await db.query(`UPDATE obs_records SET record_version = coalesce((SELECT max(version) FROM rec_versions WHERE subject_type = $2 AND subject_id = $1), 0) WHERE id = $1`, [id, d.recordType]);
    return true;
  });
}

/**
 * A PERSON confirms or rejects a proposed link, or reopens a decided one (the relationship review list, M5.1). The record's
 * trail and version follow, as for an edit. Refused for a system actor (and the database refuses a confirmation without
 * a person, migration 075). Returns the link's state before and after, or null when there is no such link on the record.
 */
export async function decideLink(outer: Db, d: ObservatoryDef, id: string, linkId: number, decision: 'confirmed' | 'rejected' | 'reopened', actor: Actor, reason: string): Promise<{ from: string; to: string } | null> {
  return outer.transaction((db) => decideLinkIn(db, d, id, linkId, decision, actor, reason));
}
/** decideLink inside the caller's transaction. */
export async function decideLinkIn(db: Db, d: ObservatoryDef, id: string, linkId: number, decision: 'confirmed' | 'rejected' | 'reopened', actor: Actor, reason: string): Promise<{ from: string; to: string } | null> {
  needPerson(actor);
  {
    const l = (await db.query<{ state: string; target_type: string; target_id: string; relation: string }>(`SELECT l.state, l.target_type, l.target_id, l.relation FROM obs_links l JOIN obs_records o ON o.id = l.record_id
        WHERE l.id = $1 AND l.record_id = $2 AND o.dataset = $3 FOR UPDATE OF l`, [linkId, id, d.dataset])).rows[0];
    if (!l) return null;
    const to = decision === 'reopened' ? 'proposed' : decision;
    if ((decision === 'reopened') === (l.state === 'proposed')) throw new ObservatoryError('wrong_state', 409, { message: decision === 'reopened' ? 'This link is still proposed.' : 'Only a proposed link can be confirmed or rejected.' });
    await db.query(`UPDATE obs_links SET state = $2, confirmed_by = CASE WHEN $2 = 'confirmed' THEN $3 ELSE NULL END WHERE id = $1`, [linkId, to, actor.name]);
    await addHistory(db, id, actor, `link_${decision}`, [{ field: 'links', from: `${l.target_type} ${l.target_id} (${l.relation}, ${l.state})`, to: `${l.target_type} ${l.target_id} (${l.relation}, ${to})` }], cleanText(reason)?.slice(0, 600) ?? null);
    await recordVersion(db, d.recordType, id, { by: actor.name, reason: `link ${decision}`, origin: `observatory.link_${decision}` });
    await db.query(`UPDATE obs_records SET record_version = coalesce((SELECT max(version) FROM rec_versions WHERE subject_type = $2 AND subject_id = $1), 0) WHERE id = $1`, [id, d.recordType]);
    return { from: l.state, to };
  }
}

/**
 * Confirm or reject a PROPOSED link by a RECORDED DECISION that is not a person's review (owner decision 17 of 8 Dec 2026:
 * no human review queue; the final decision comes from two independent judges, a third on a tie). confirmed_by names the
 * panel; the trail names the system step and the reference. Returns null when there is no such link on the record.
 */
export async function decideLinkByDecision(outer: Db, d: ObservatoryDef, id: string, linkId: number, decision: 'confirmed' | 'rejected', o: { by: string; reason: string; reference: string }) {
  const actor: Actor = { name: o.by, kind: 'system' };
  const why = cleanText(o.reason)?.slice(0, 600) ?? null;
  if (!why) throw new ObservatoryError('reason_required', 400);
  return outer.transaction(async (db) => {
    const l = (await db.query<{ state: string; target_type: string; target_id: string; relation: string }>(`SELECT l.state, l.target_type, l.target_id, l.relation FROM obs_links l JOIN obs_records o ON o.id = l.record_id
        WHERE l.id = $1 AND l.record_id = $2 AND o.dataset = $3 FOR UPDATE OF l`, [linkId, id, d.dataset])).rows[0];
    if (!l) return null;
    if (l.state === decision) return { from: l.state, to: decision, unchanged: true };
    if (l.state !== 'proposed') throw new ObservatoryError('wrong_state', 409, { message: 'Only a proposed link can be confirmed or rejected.' });
    await db.query(`UPDATE obs_links SET state = $2, confirmed_by = CASE WHEN $2 = 'confirmed' THEN $3 ELSE NULL END WHERE id = $1`, [linkId, decision, o.by.slice(0, 200)]);
    await addHistory(db, id, actor, `link_${decision}`, [{ field: 'links', from: `${l.target_type} ${l.target_id} (${l.relation}, proposed)`, to: `${l.target_type} ${l.target_id} (${l.relation}, ${decision})` }], `${why} (${o.reference})`.slice(0, 1000));
    await recordVersion(db, d.recordType, id, { by: o.by, reason: `link ${decision} (independent judges)`, origin: `observatory.link_${decision}` });
    await db.query(`UPDATE obs_records SET record_version = coalesce((SELECT max(version) FROM rec_versions WHERE subject_type = $2 AND subject_id = $1), 0) WHERE id = $1`, [id, d.recordType]);
    return { from: l.state, to: decision, unchanged: false };
  });
}

// ------------------------------------------------------------------ editorial moves
const needPerson = (a: Actor) => { if (a.kind !== 'person' || !a.staffId) throw new ObservatoryError('person_required', 403, { message: 'Only a signed-in person can do this.' }); };
async function stateOf(db: Db, d: ObservatoryDef, id: string) {
  const r = (await db.query<{ state: string; first_published_at: unknown; created_at: Date | string }>(`SELECT state, first_published_at, created_at FROM obs_records WHERE id = $1 AND dataset = $2 FOR UPDATE`, [id, d.dataset])).rows[0];
  if (!r) throw new ObservatoryError('not_found', 404);
  return r;
}
/** candidate → in review. */
export async function submitRecord(outer: Db, d: ObservatoryDef, id: string, actor: Actor, note?: string | null) {
  needPerson(actor);
  return outer.transaction(async (db) => {
    const s = await stateOf(db, d, id);
    if (s.state !== 'candidate') throw new ObservatoryError('wrong_state', 409, { state: s.state });
    await db.query(`UPDATE obs_records SET state = 'in_review', state_reason = NULL, updated_at = now() WHERE id = $1`, [id]);
    await afterWrite(db, d, id, actor, 'submitted', [{ field: 'state', from: s.state, to: 'in_review' }], note ?? null);
    return { id, state: 'in_review' };
  });
}
/**
 * Approve and publish (one decision of one person, recorded with the checklist as it stood). From 'in review' only; no
 * open blocking item; open warnings must be acknowledged. Nobody can override a blocking item.
 */
export async function publishRecord(outer: Db, d: ObservatoryDef, id: string, actor: Actor, o: { acknowledge?: boolean; note?: string | null; relaxRequired?: string[]; relaxItems?: string[] } = {}) {
  needPerson(actor);
  return outer.transaction(async (db) => {
    const s = await stateOf(db, d, id);
    if (s.state !== 'in_review') throw new ObservatoryError('wrong_state', 409, { state: s.state, message: s.state === 'candidate' ? 'Send the record to review first.' : undefined });
    await gate(db, d, id);
    const r = (await loadRecord(db, d, id))!;
    // relaxRequired / relaxItems: only for a record held by the source check of 24 Nov 2026, approved by a person from the
    // held list (admin/held.ts) under the same documented rule as the collection it belongs to (template-summary.ts).
    const { items, blocking, warnings } = relaxedChecklist(d, r, o.relaxRequired, o.relaxItems);
    if (blocking.length) throw new ObservatoryError('checklist_open', 409, { open: blocking.map((x) => x.text), items: blocking });
    if (warnings.length && !o.acknowledge) throw new ObservatoryError('warnings_unacknowledged', 409, { open: warnings.map((x) => x.text), items: warnings });
    await db.query(`UPDATE obs_records SET state = 'published', state_reason = NULL, approval_basis = 'person', approval_decision = NULL, approved_by = $2, approved_by_staff = $3, approved_at = now(), approval_checklist = $4::jsonb,
        published_by = $2, published_by_staff = $3, published_at = now(), first_published_at = coalesce(first_published_at, now()), public_updated_at = now(),
        reviewer = coalesce(reviewer, $2), reviewed_at = now(), last_checked_at = now(), updated_at = now() WHERE id = $1`,
      [id, actor.name, actor.staffId, JSON.stringify({ items, acknowledged: warnings.map((x) => x.id), at: new Date().toISOString() })]);
    await db.query(`INSERT INTO obs_changes (record_id, change, note, created_by) VALUES ($1,'added',$2,$3)`, [id, s.first_published_at ? 'Published again.' : null, actor.name]);
    await afterWrite(db, d, id, actor, 'approved_published', [{ field: 'state', from: s.state, to: 'published' }], cleanText(o.note) ?? (warnings.length ? `Warnings acknowledged: ${warnings.map((x) => x.text).join(' | ')}` : null));
    return { id, state: 'published' };
  });
}
/**
 * FIRST RELEASE ONLY (owner decision of 1 Dec 2026; jobs/first-release-approve.ts): publishes a never-published item on
 * the basis 'first_release_ai_checked' under the AI-check account, naming the verdicts it rests on (approvalRef). The
 * caller has checked the verdicts; this function keeps the server checklist (no relaxation, nothing acknowledged: an open
 * warning other than reachability leaves the item for a person) and the run gate; the database refuses it for an item that
 * was ever published, came in with a monthly run, or whose target's first release is closed (migration 359).
 */
export async function publishFirstReleaseAiChecked(outer: Db, d: ObservatoryDef, id: string, actor: Actor, o: { approvalRef: string; note: string }) {
  if (actor.kind !== 'ai_check' || !actor.staffId || !o.approvalRef?.trim()) throw new ObservatoryError('ai_check_required', 403, { message: 'Only the AI-check account, naming its verdicts, publishes a first-release item this way.' });
  return outer.transaction(async (db) => {
    const s = await stateOf(db, d, id);
    if (s.state !== 'candidate' && s.state !== 'in_review') throw new ObservatoryError('wrong_state', 409, { state: s.state });
    if (s.first_published_at) throw new ObservatoryError('published_before', 409, { message: 'Published before: a person decides.' });
    await gate(db, d, id);
    const r = (await loadRecord(db, d, id))!;
    const items = checklist(d, r);
    const blocking = openBlocking(items), warnings = openWarnings(items).filter((x) => x.id !== 'reachable');
    if (blocking.length) throw new ObservatoryError('checklist_open', 409, { open: blocking.map((x) => x.text) });
    if (warnings.length) throw new ObservatoryError('warnings_unacknowledged', 409, { open: warnings.map((x) => x.text) });
    if (s.state === 'candidate') {
      await db.query(`UPDATE obs_records SET state = 'in_review', state_reason = NULL, updated_at = now() WHERE id = $1`, [id]);
      await afterWrite(db, d, id, actor, 'submitted', [{ field: 'state', from: 'candidate', to: 'in_review' }], o.note);
    }
    await db.query(`UPDATE obs_records SET state = 'published', state_reason = NULL, approval_basis = 'first_release_ai_checked', approval_ref = $4, approval_decision = NULL,
        approved_by = $2, approved_by_staff = $3, approved_at = now(), approval_checklist = $5::jsonb, published_by = $2, published_by_staff = $3, published_at = now(),
        first_published_at = now(), public_updated_at = now(), reviewer = coalesce(reviewer, $2), reviewed_at = now(), last_checked_at = now(), updated_at = now() WHERE id = $1`,
      [id, actor.name, actor.staffId, o.approvalRef, JSON.stringify({ items, acknowledged: [], at: new Date().toISOString(), basis: 'first_release_ai_checked' })]);
    await db.query(`INSERT INTO obs_changes (record_id, change, note, created_by) VALUES ($1,'added',NULL,$2)`, [id, actor.name]);
    await afterWrite(db, d, id, actor, 'approved_published', [{ field: 'state', from: 'in_review', to: 'published' }], `${o.note} Verdicts: ${o.approvalRef}.`);
    return { id, state: 'published' };
  });
}
/** The owner's per-database approval of a monthly update (modules/publishing/monthly-gate.ts), in the observatory's words. */
async function gate(db: Db, d: ObservatoryDef, id: string) {
  try { await monthlyGate(db, d.dataset, id); } catch (e) {
    if ((e as { code?: string }).code === 'monthly_approval_required') throw new ObservatoryError('monthly_approval_required', 409, { message: (e as Error).message, run: (e as { runId?: number }).runId });
    if ((e as { code?: string }).code === 'run_stamp_missing') throw new ObservatoryError('run_stamp_missing', 409, { message: (e as Error).message });
    throw e;
  }
}

/** The server's checklist with the documented relaxations of 24 Nov 2026 (empty required fields, empty coded values). */
export function relaxedChecklist(d: ObservatoryDef, r: FullRecord, relaxRequired: string[] = [], relaxItems: string[] = []) {
  const relax = new Set(relaxRequired);
  const missing = d.fields.filter((f) => isRequired(f, r) && isBlank(r[f.name]));
  const waived = missing.filter((f) => relax.has(f.name));
  const items = checklist(d, r).map((x) => (x.id === 'required' && !x.ok && missing.length && missing.every((f) => relax.has(f.name))
    ? { ...x, ok: true, text: `Required fields left empty under the owner's decision of 24 Nov 2026 (hidden publicly while too few records have them): ${waived.map((f) => f.label).join(', ')}` } : x));
  const relaxedItems = new Set(relaxItems);
  const kept = openBlocking(items).filter((x) => relaxedItems.has(x.id));
  return { items, waived, blocking: openBlocking(items).filter((x) => !relaxedItems.has(x.id)), warnings: [...openWarnings(items), ...kept.map((x) => ({ ...x, warn: true }))] };
}

/** How a record published by an owner decision is approved (migration 257). */
export interface OwnerDecision {
  /** obs_records.approved_by: the decision, e.g. "Owner decision of 24 Nov 2026". */
  approver: string;
  /** obs_records.published_by: who carried it out; ends in "publication" (a bulk actor, never a person's review). */
  publisher: string;
  /** obs_records.approval_decision: where the decision and the check are written down. */
  reference: string;
  /** The note of the history line. */
  note: string;
  /** The date of the independent source check (obs_records.last_checked_at). */
  checkedOn: string;
  /** Required fields that may stay empty under this decision (documented with the decision; hidden publicly by the
   *  completeness rule while too few records have them). Every other blocking checklist item still blocks. */
  relaxRequired?: string[];
  /** Checklist items (by id) that may stay open under the decision because they only say a coded value is still empty. */
  relaxItems?: string[];
}
/**
 * Publish a record by the OWNER'S DECISION after an independent source check (owner, 24 Nov 2026; migration 257). Not a
 * person's review: the approval names the decision (approval_basis 'owner_decision'), the trail line is written by the
 * system, and the verification dimension human_review reads "bulk-published, not individually reviewed". A candidate is
 * sent to review and published in one step. The checklist is the server's own: every open blocking item refuses the
 * record, except required fields named in `relaxRequired` that are empty; warnings are recorded as acknowledged by the
 * decision. Returns the open items that were waived or acknowledged.
 */
export async function publishByOwnerDecision(outer: Db, d: ObservatoryDef, id: string, o: OwnerDecision) {
  const actor: Actor = { name: o.publisher, kind: 'system' };
  return outer.transaction(async (db) => {
    const s = await stateOf(db, d, id);
    if (s.state !== 'candidate' && s.state !== 'in_review') throw new ObservatoryError('wrong_state', 409, { state: s.state });
    await gate(db, d, id);
    const r = (await loadRecord(db, d, id))!;
    const { items, waived, blocking, warnings } = relaxedChecklist(d, r, o.relaxRequired, o.relaxItems);
    if (blocking.length) throw new ObservatoryError('checklist_open', 409, { open: blocking.map((x) => x.text), items: blocking });
    if (s.state === 'candidate') {
      await db.query(`UPDATE obs_records SET state = 'in_review', state_reason = NULL, updated_at = now() WHERE id = $1`, [id]);
      await addHistory(db, id, actor, 'submitted', [{ field: 'state', from: 'candidate', to: 'in_review' }], o.note);
    }
    await db.query(`UPDATE obs_records SET state = 'published', state_reason = NULL, approval_basis = 'owner_decision', approval_decision = $4, approved_by = $2, approved_by_staff = NULL, approved_at = now(),
        approval_checklist = $5::jsonb, published_by = $3, published_by_staff = NULL, published_at = now(), first_published_at = coalesce(first_published_at, now()), public_updated_at = now(),
        reviewed_at = NULL, last_checked_at = $6::date, updated_at = now() WHERE id = $1`,
      [id, o.approver, o.publisher, o.reference, JSON.stringify({ items, acknowledged: warnings.map((x) => x.id), waived_required: waived.map((f) => f.name), basis: 'owner_decision', at: new Date().toISOString() }), o.checkedOn]);
    await db.query(`INSERT INTO obs_changes (record_id, change, note, created_by) VALUES ($1,'added',$2,$3)`, [id, s.first_published_at ? 'Published again.' : null, o.publisher]);
    await afterWrite(db, d, id, actor, 'published_by_owner_decision', [{ field: 'state', from: s.state, to: 'published' }],
      `${o.note}${warnings.length ? ` Warnings recorded: ${warnings.map((x) => x.text).join(' | ')}` : ''}${waived.length ? ` Required fields left empty: ${waived.map((f) => f.name).join(', ')}.` : ''}`.slice(0, 4000));
    return { id, state: 'published', waived: waived.map((f) => f.name), warnings: warnings.map((x) => x.id) };
  });
}

/**
 * Owner decision 17 (8 Dec 2026): no human review queue. A record decided by the independent judges carries the decision in
 * obs_records.approval_decision (its reference names "owner decision 17"); the dataset review screens (admin/where-to-turn.ts,
 * admin/commitments-tracker.ts) no longer list such a record as waiting for the owner. Its public label stays "not yet
 * reviewed by a person" (approval basis owner_decision); a person can still open and accept it in the editor.
 */
export const JUDGES_DECISION_MARK = 'owner decision 17';
export const NOT_DECIDED_BY_JUDGES = (alias = 'o') => `coalesce(${alias}.approval_decision, '') NOT ILIKE '%${JUDGES_DECISION_MARK}%'`;

/**
 * Record a later owner decision on a record that is ALREADY published by an owner decision (approval basis stays
 * 'owner_decision': still not reviewed by a person). The decision and its reference replace the earlier one (the earlier
 * one stays in the trail and the record versions); a trail line and a record version are written. Used for the independent
 * judges' final decision (owner decision 17) on records published earlier under decision P.
 */
export async function recordOwnerDecision(outer: Db, d: ObservatoryDef, id: string, o: Pick<OwnerDecision, 'approver' | 'publisher' | 'reference' | 'note'>) {
  const actor: Actor = { name: o.publisher, kind: 'system' };
  return outer.transaction(async (db) => {
    const s = await stateOf(db, d, id);
    const cur = (await db.query<{ approval_basis: string; approval_decision: string | null; approved_by: string | null }>(`SELECT approval_basis, approval_decision, approved_by FROM obs_records WHERE id = $1`, [id])).rows[0]!;
    if (s.state !== 'published' || cur.approval_basis !== 'owner_decision') throw new ObservatoryError('wrong_state', 409, { state: s.state, basis: cur.approval_basis, message: 'Only a record published by an owner decision and not yet reviewed by a person.' });
    if (cur.approval_decision === o.reference && cur.approved_by === o.approver) return { id, unchanged: true };
    await db.query(`UPDATE obs_records SET approved_by = $2, approval_decision = $3, approved_at = now(), updated_at = now() WHERE id = $1`, [id, o.approver, o.reference]);
    await afterWrite(db, d, id, actor, 'decided_by_owner_decision', [{ field: 'approval_decision', from: cur.approval_decision, to: o.reference }], o.note.slice(0, 4000));
    return { id, unchanged: false };
  });
}

/**
 * The owner ACCEPTS a record published by an owner decision (decision P, 2 Dec 2026: "publish first, review later"): the
 * record stays published and from now on counts as reviewed by a person (approval basis 'person', the person's staff
 * account; human_review = individually_reviewed, so it may show as Verified). The server checklist must have no open
 * blocking item. A trail line, the verification dimensions and a record version are written (afterWrite).
 */
export async function acceptOwnerDecisionRecord(outer: Db, d: ObservatoryDef, id: string, actor: Actor, o: { note?: string | null } = {}) {
  needPerson(actor);
  return outer.transaction(async (db) => {
    const s = await stateOf(db, d, id);
    const basis = (await db.query<{ approval_basis: string }>(`SELECT approval_basis FROM obs_records WHERE id = $1`, [id])).rows[0]?.approval_basis;
    if (s.state !== 'published' || basis !== 'owner_decision') throw new ObservatoryError('wrong_state', 409, { state: s.state, basis, message: 'Only a record published by an owner decision and not yet reviewed can be accepted.' });
    const r = (await loadRecord(db, d, id))!;
    const items = checklist(d, r);
    const blocking = openBlocking(items);
    if (blocking.length) throw new ObservatoryError('checklist_open', 409, { open: blocking.map((x) => x.text), items: blocking });
    await db.query(`UPDATE obs_records SET approval_basis = 'person', approval_decision = NULL, approved_by = $2, approved_by_staff = $3, approved_at = now(), published_by_staff = $3,
        approval_checklist = $4::jsonb, reviewer = $2, reviewed_at = now(), last_checked_at = now(), updated_at = now() WHERE id = $1`,
      [id, actor.name, actor.staffId, JSON.stringify({ items, acknowledged: openWarnings(items).map((x) => x.id), basis: 'accepted_after_owner_decision', at: new Date().toISOString() })]);
    await afterWrite(db, d, id, actor, 'accepted', [{ field: 'approval_basis', from: 'owner_decision', to: 'person' }], cleanText(o.note) ?? 'Accepted by the owner after publication under decision P.');
    return { id, state: 'published', reviewed: true };
  });
}

/**
 * Apply corrections from an independent check to a record that is not yet published (the system writes them, with the
 * check named in the trail; a person's edit uses updateRecord). Same cleaning, normalisation, trail, claims and version as
 * an edit. `fields`: values by field name; `sources`: the full new source list, when the check corrected a source.
 */
export async function applyCheckCorrections(outer: Db, d: ObservatoryDef, id: string, patch: { fields?: Record<string, unknown>; sources?: ObsSource[]; events?: ObsEvent[]; claims?: ObsClaim[] }, by: string, note: string, o: { allowPublished?: boolean } = {}) {
  const actor: Actor = { name: by, kind: 'system' };
  return outer.transaction(async (db) => {
    const cur = await loadRecord(db, d, id);
    if (!cur) throw new ObservatoryError('not_found', 404);
    // allowPublished: an independent audit of the PUBLISHED data corrects a record in place (the public change log gets a line)
    if ((cur.state === 'published' && !o.allowPublished) || cur.state === 'archived') throw new ObservatoryError('wrong_state', 409, { state: cur.state });
    let values = cleanFields(d, patch.fields ?? {});
    if (d.normalise) values = { ...values, ...Object.fromEntries(Object.entries(d.normalise({ ...cur, ...values })).filter(([k]) => d.fields.some((f) => f.name === k))) };
    const diff: Diff[] = Object.entries(values).filter(([k, v]) => canon(cur[k] ?? (Array.isArray(v) ? [] : null)) !== canon(v ?? (Array.isArray(v) ? [] : null))).map(([field, to]) => ({ field, from: cur[field] ?? null, to }));
    await writeColumns(db, d, id, Object.fromEntries(diff.map((x) => [x.field, x.to])));
    if (patch.sources) await writeSources(db, d, id, patch.sources, actor);
    // events (a backfilled date of the instrument, Track B1): the caller passes the full list, the existing events first
    if (patch.events) await writeEvents(db, d, id, patch.events);
    await checkQuotations(db, d, id);
    if (cur.state === 'published' && (diff.length || patch.sources || patch.events || patch.claims)) {
      await db.query(`INSERT INTO obs_changes (record_id, change, note, created_by) VALUES ($1,'updated',$2,$3)`, [id, note.slice(0, 600), by]);
      await db.query(`UPDATE obs_records SET public_updated_at = now() WHERE id = $1`, [id]);
    }
    if (cur.state === 'published' && !diff.length && !patch.sources && !patch.events && !patch.claims) return { changed: [] as string[], sources: false, events: false };
    const parts: Diff[] = [...diff];
    if (patch.sources) parts.push({ field: 'sources', from: cur.sources.length, to: patch.sources.length });
    if (patch.events) parts.push({ field: 'events', from: cur.events.length, to: patch.events.length });
    if (patch.claims) parts.push({ field: 'claims', from: cur.claims.length, to: patch.claims.length });
    await afterWrite(db, d, id, actor, 'corrected_by_check', parts, note.slice(0, 4000), { claims: patch.claims });
    return { changed: diff.map((x) => x.field), sources: !!patch.sources, events: !!patch.events };
  });
}

/**
 * An independent audit takes a PUBLISHED record out of publication for the owner's decision: it goes back to review (the
 * public change log lists it as withdrawn, with the reason); the caller records the hold (publishing/holds.ts). A system
 * step, named in the trail. Returns false when the record is not published.
 */
export async function withdrawForAudit(outer: Db, d: ObservatoryDef, id: string, by: string, reason: string): Promise<boolean> {
  const actor: Actor = { name: by, kind: 'system' };
  return outer.transaction(async (db) => {
    const s = await stateOf(db, d, id);
    if (s.state !== 'published') return false;
    await db.query(`UPDATE obs_records SET state = 'in_review', state_reason = $2, published_at = NULL, published_by = NULL, published_by_staff = NULL, approved_by_staff = NULL, approved_at = NULL,
        approval_basis = 'person', approval_decision = NULL, updated_at = now() WHERE id = $1`, [id, reason.slice(0, 1000)]);
    await db.query(`INSERT INTO obs_changes (record_id, change, note, created_by) VALUES ($1,'withdrawn',$2,$3)`, [id, reason.slice(0, 600), by]);
    await afterWrite(db, d, id, actor, 'unpublished', [{ field: 'state', from: 'published', to: 'in_review' }], reason.slice(0, 1000));
    return true;
  });
}

/**
 * Take a PUBLISHED record out of publication by a RECORDED DECISION that is not a person's review (owner decision 15 of
 * 8 Dec 2026: a section still below the publication bar is removed; its records that fit no other database stay in the
 * internal database, unpublished with the reason). published → unpublished, with the reason; never deleted. The public
 * change log lists it as withdrawn; a system step, named in the trail with the decision (reference). Returns
 * { unchanged: true } when the record is not published.
 */
export async function unpublishByDecision(outer: Db, d: ObservatoryDef, id: string, o: { by: string; reason: string; reference: string }) {
  const actor: Actor = { name: o.by, kind: 'system' };
  const why = cleanText(o.reason)?.slice(0, 1000) ?? null;
  if (!why) throw new ObservatoryError('reason_required', 400);
  return outer.transaction(async (db) => {
    const s = await stateOf(db, d, id);
    if (s.state !== 'published') return { id, state: s.state, unchanged: true };
    await db.query(`UPDATE obs_records SET state = 'unpublished', state_reason = $2, published_at = NULL, published_by = NULL, published_by_staff = NULL,
        updated_at = now() WHERE id = $1`, [id, why]);
    await db.query(`INSERT INTO obs_changes (record_id, change, note, created_by) VALUES ($1,'withdrawn',$2,$3)`, [id, why, o.by]);
    await afterWrite(db, d, id, actor, 'unpublished', [{ field: 'state', from: 'published', to: 'unpublished' }], `${why} (${o.reference})`.slice(0, 4000));
    return { id, state: 'unpublished', unchanged: false };
  });
}

/**
 * Reject a never-published candidate by a RECORDED DECISION that is not a person's review (owner decision 17 of 8 Dec 2026:
 * no human review queue; held records get a final decision from independent judges). candidate/in review → rejected, with
 * the reason (a record withdrawn to review after an earlier publication → unpublished, with the reason); never deleted. The trail line names the system step and the decision (reference); a record version follows.
 */
export async function rejectByDecision(outer: Db, d: ObservatoryDef, id: string, o: { by: string; reason: string; reference: string }) {
  const actor: Actor = { name: o.by, kind: 'system' };
  const why = cleanText(o.reason)?.slice(0, 1000) ?? null;
  if (!why) throw new ObservatoryError('reason_required', 400);
  return outer.transaction(async (db) => {
    const s = await stateOf(db, d, id);
    // A record published before and since withdrawn to review (an audit; already listed publicly as withdrawn) is not
    // "rejected" (it was public once): it becomes unpublished, with the reason. A published record is refused.
    const to = s.first_published_at ? 'unpublished' : 'rejected';
    if (s.state === to) return { id, state: to, unchanged: true };
    if (s.state !== 'candidate' && s.state !== 'in_review') throw new ObservatoryError('wrong_state', 409, { state: s.state });
    await db.query(`UPDATE obs_records SET state = $3, state_reason = $2, updated_at = now() WHERE id = $1`, [id, why, to]);
    await afterWrite(db, d, id, actor, to, [{ field: 'state', from: s.state, to }], `${why} (${o.reference})`.slice(0, 4000));
    return { id, state: to, unchanged: false };
  });
}

/** published → unpublished (with a reason; listed publicly as withdrawn); candidate/in review → rejected; rejected/unpublished → in review. */
export async function moveRecord(outer: Db, d: ObservatoryDef, id: string, to: 'unpublished' | 'rejected' | 'in_review' | 'archived', actor: Actor, reason?: string | null) {
  needPerson(actor);
  const why = cleanText(reason)?.slice(0, 1000) ?? null;
  return outer.transaction(async (db) => {
    const s = await stateOf(db, d, id);
    const allowed: Record<string, string[]> = { unpublished: ['published'], rejected: ['candidate', 'in_review'], in_review: ['rejected', 'unpublished'], archived: ['rejected', 'unpublished'] };
    if (!allowed[to]!.includes(s.state)) throw new ObservatoryError('wrong_state', 409, { state: s.state });
    if ((to === 'unpublished' || to === 'rejected') && !why) throw new ObservatoryError('reason_required', 400);
    await db.query(`UPDATE obs_records SET state = $2, state_reason = $3, published_at = CASE WHEN $2 = 'unpublished' THEN NULL ELSE published_at END,
        published_by = CASE WHEN $2 = 'unpublished' THEN NULL ELSE published_by END, published_by_staff = CASE WHEN $2 = 'unpublished' THEN NULL ELSE published_by_staff END,
        approved_by_staff = CASE WHEN $2 IN ('unpublished','in_review') THEN NULL ELSE approved_by_staff END, approved_at = CASE WHEN $2 IN ('unpublished','in_review') THEN NULL ELSE approved_at END,
        approval_basis = CASE WHEN $2 IN ('unpublished','in_review') THEN 'person' ELSE approval_basis END, approval_decision = CASE WHEN $2 IN ('unpublished','in_review') THEN NULL ELSE approval_decision END,
        updated_at = now() WHERE id = $1`, [id, to, why]);
    if (to === 'unpublished') await db.query(`INSERT INTO obs_changes (record_id, change, note, created_by) VALUES ($1,'withdrawn',$2,$3)`, [id, why, actor.name]);
    await afterWrite(db, d, id, actor, to === 'in_review' ? 'reopened' : to, [{ field: 'state', from: s.state, to }], why);
    return { id, state: to };
  });
}

// ------------------------------------------------------------------ lists and history (admin)
const likeOf = (q: string) => `%${q.replace(/[%_\\]/g, (m) => '\\' + m)}%`;
export async function listRecords(db: Db, d: ObservatoryDef, q: Record<string, string | undefined>) {
  const where = [`o.dataset = '${d.dataset}'`], params: unknown[] = [];
  const p = (v: unknown) => { params.push(v); return `$${params.length}`; };
  if (q.state === 'open') where.push(`o.state IN ('candidate','in_review')`);
  else if (q.state && ['candidate', 'in_review', 'published', 'unpublished', 'rejected', 'archived'].includes(q.state)) where.push(`o.state = ${p(q.state)}`);
  if (q.q?.trim()) where.push(`(aip_fold(o.title) ILIKE aip_fold(${p(likeOf(q.q.trim().slice(0, 120)))}) OR o.id = upper(${p(q.q.trim())}) OR aip_fold(o.search_text) ILIKE aip_fold($${params.length - 1}))`);
  if (q.country && /^[A-Za-z]{2,3}$/.test(q.country)) where.push(`o.country = ${p(q.country.toUpperCase())}`);
  if (q.origin) where.push(q.origin === 'manual' ? `o.origin = 'manual'` : `o.origin LIKE ${p(`${q.origin.replace(/[%_]/g, '')}%`)}`);
  for (const f of d.fields.filter((x) => x.filter && x.kind === 'enum' && x.table === 'specific')) if (q[f.name] && f.vocab && q[f.name]! in f.vocab) where.push(`x."${f.name}" = ${p(q[f.name])}`);
  const page = Math.max(1, Math.min(10_000, Number(q.page) || 1)), size = 30;
  const w = where.join(' AND ');
  const total = Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM obs_records o JOIN ${d.recordType} x ON x.id = o.id WHERE ${w}`, params)).rows[0]!.n);
  const cols = specificFields(d).filter((f) => f.filter || f.kind === 'enum' || f.name.endsWith('_name')).map((f) => `x."${f.name}"`).join(', ');
  const items = (await db.query<any>(`SELECT o.id, o.title, o.country, o.date_key, o.state, o.pub_state, o.origin, o.origin_ref, o.created_by_kind, o.reviewer, o.updated_at, o.published_at${cols ? ', ' + cols : ''},
      (SELECT count(*)::int FROM obs_sources s WHERE s.record_id = o.id) AS sources, (SELECT count(*)::int FROM obs_links l WHERE l.record_id = o.id) AS links
    FROM obs_records o JOIN ${d.recordType} x ON x.id = o.id WHERE ${w} ORDER BY CASE o.state WHEN 'in_review' THEN 0 WHEN 'candidate' THEN 1 ELSE 2 END, o.updated_at DESC, o.id LIMIT ${size} OFFSET ${(page - 1) * size}`, params)).rows;
  const counts = (await db.query<any>(`SELECT state, count(*)::int AS n FROM obs_records WHERE dataset = $1 GROUP BY 1`, [d.dataset])).rows;
  const origins = (await db.query<any>(`SELECT split_part(origin, ':', 1) || CASE WHEN origin LIKE '%:%' THEN ':' || split_part(origin, ':', 2) ELSE '' END AS origin, count(*)::int AS n FROM obs_records WHERE dataset = $1 GROUP BY 1 ORDER BY 2 DESC`, [d.dataset])).rows;
  return { total, page, pageSize: size, items: items.map((r) => ({ ...r, updated_at: iso(r.updated_at), published_at: iso(r.published_at) })), counts, origins };
}
export async function historyOf(db: Db, id: string) {
  return (await db.query<any>(`SELECT id::int AS id, at, actor, actor_kind, action, fields, note FROM obs_history WHERE record_id = $1 ORDER BY id DESC LIMIT 400`, [id])).rows.map((h) => ({ ...h, at: iso(h.at) }));
}
export async function verificationOf(db: Db, d: ObservatoryDef, id: string) {
  return (await db.query<any>(`SELECT dimension, value, basis, detail, assessed_at FROM ev_verification WHERE current AND subject_type = $1 AND subject_id = $2 ORDER BY dimension`, [d.recordType, id])).rows.map((x) => ({ ...x, assessed_at: iso(x.assessed_at) }));
}
export async function mentionsOf(db: Db, d: ObservatoryDef, id: string) {
  return (await db.query<any>(`SELECT m.field, m.role, m.name, m.match, m.confidence, m.entity_id, e.name AS entity_name, e.type AS entity_type, e.status AS entity_status
    FROM ent_mentions m LEFT JOIN ent_entities e ON e.id = m.entity_id WHERE m.subject_type = $1 AND m.subject_id = $2 AND m.gone_at IS NULL ORDER BY m.field`, [d.recordType, id])).rows;
}
export { isIsoCountry };
