// Reading and writing cases of the AI Incident Map: one place for the column list, the audit trail, the public list
// of changes, the pre-publication checklist and the editorial moves (publish, unpublish, reject, reopen).
//
// The publication rule (docs/INCIDENT-MAP.md): nothing is public unless a person published it. Every function here
// that changes a case writes a line to im_history with who did it; every change the public can see on a published
// case writes a line to im_changes.
import type { Db } from '../db.js';
import { TEXT_FIELDS, ARRAY_FIELDS, NUMBER_FIELDS, REQUIRED_FIELDS, FIELD_LABELS, LEGAL_STATUSES, FEED_SEEDS, DEFAULT_SETTINGS, statusGroupOf, labelOf, type IncidentSettings } from './constants.js';
import { words, type CaseEvent, type CaseSource } from './validate.js';

export const PUBLISHED = `c.state = 'published'`;
export const yearOf = (v: string | null | undefined) => (v && /^\d{4}/.test(v) ? Number(v.slice(0, 4)) : null);
export const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);

export interface FieldDiff { field: string; from: unknown; to: unknown }
/** Columns a person (or an import) may set, with the SQL cast each needs. */
const CASTS: Record<string, string> = {
  ...Object.fromEntries(TEXT_FIELDS.map((f) => [f, ''])), ...Object.fromEntries(ARRAY_FIELDS.map((f) => [f, '::text[]'])), ...Object.fromEntries(NUMBER_FIELDS.map((f) => [f, f === 'sanction_amount' ? '::numeric' : '::double precision'])),
  related: '::jsonb', collector_confidence: '', review_note: '', editor_notes: '', hold_reason: '', status_source_url: '', key: '',
};
export const EDITABLE_FIELDS = Object.keys(CASTS);
/** Fields the public can see: a change to one of these on a published case is a public update. */
export const PUBLIC_FIELDS = [...TEXT_FIELDS, ...ARRAY_FIELDS, ...NUMBER_FIELDS, 'related', 'status_source_url', 'sources', 'timeline'] as string[];

/** JSON with object keys in a fixed order (PostgreSQL returns jsonb keys in its own order). */
const canon = (v: unknown): string => JSON.stringify(v ?? null, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x));
const same = (a: unknown, b: unknown) => canon(a) === canon(b);
const numeric = (v: unknown) => (v == null || v === '' ? null : Number(v));
/** A case row as the application uses it: numbers as numbers. */
export function shapeRow(r: any) {
  return { ...r, lat: numeric(r.lat), lon: numeric(r.lon), sanction_amount: numeric(r.sanction_amount) };
}
export function diffFields(old: Record<string, unknown>, patch: Record<string, unknown>): FieldDiff[] {
  const out: FieldDiff[] = [];
  for (const [f, to] of Object.entries(patch)) {
    if (!(f in CASTS)) continue;
    const from = NUMBER_FIELDS.includes(f as never) ? numeric(old[f]) : old[f] ?? null;
    if (!same(from, to ?? null)) out.push({ field: f, from: from ?? null, to: to ?? null });
  }
  return out;
}

export async function addHistory(db: Db, caseId: string, actor: string, action: string, fields: FieldDiff[] = [], note: string | null = null) {
  const short = (v: unknown) => (typeof v === 'string' && v.length > 1500 ? `${v.slice(0, 1500)} […]` : v);
  await db.query(`INSERT INTO im_history (case_id, actor, action, fields, note) VALUES ($1,$2,$3,$4::jsonb,$5)`, [caseId, actor, action, JSON.stringify(fields.map((f) => ({ field: f.field, from: short(f.from), to: short(f.to) }))), note]);
}
export async function addChange(db: Db, caseId: string, change: 'added' | 'updated' | 'status_changed' | 'corrected' | 'withdrawn', note: string | null, by: string) {
  await db.query(`INSERT INTO im_changes (case_id, change, note, created_by) VALUES ($1,$2,$3,$4)`, [caseId, change, note, by]);
  await db.query(`UPDATE im_cases SET public_updated_at = now() WHERE id = $1`, [caseId]);
}

/** Write the given fields of one case. Returns nothing; the caller records history. */
export async function setFields(db: Db, id: string, patch: Record<string, unknown>, extra = '') {
  const cols = Object.keys(patch).filter((f) => f in CASTS);
  const params: unknown[] = [id];
  const sets = cols.map((f) => { const v = patch[f]; params.push(f === 'related' ? JSON.stringify(v ?? []) : v ?? null); return `"${f}" = $${params.length}${CASTS[f]}`; });
  if (extra) sets.push(extra);
  if (!sets.length) return;
  await db.query(`UPDATE im_cases SET ${sets.join(', ')}, updated_at = now() WHERE id = $1`, params);
  if ('date_key' in patch || 'date_start' in patch) await db.query(`UPDATE im_cases SET year = nullif(substring(coalesce(nullif(date_key, ''), date_start, '') from '^[0-9]{4}'), '')::int WHERE id = $1`, [id]);
}

// ---------------------------------------------------------------- sources and timeline
const SRC_COLS = `id::int AS id, position, url, title, publisher, type, date, language, retrieved_at, supports, quote, http_status, last_checked, ok, check_note`;
export const sourcesOf = async (db: Db, id: string) => (await db.query<any>(`SELECT ${SRC_COLS} FROM im_sources WHERE case_id = $1 ORDER BY position, id`, [id])).rows;
export const timelineOf = async (db: Db, id: string) => (await db.query<any>(`SELECT id::int AS id, position, date, event, source_index FROM im_timeline WHERE case_id = $1 ORDER BY position, id`, [id])).rows;
/** The part of a source that is content (compared by imports and edits); the link health is not. */
export const sourceContent = (s: any): Omit<CaseSource, 'http_status' | 'retrieved_at'> => ({ url: s.url, title: s.title ?? null, publisher: s.publisher ?? null, type: s.type ?? null, date: s.date ?? null, language: s.language ?? null,
  supports: s.supports ?? null, quote: s.quote ?? null });
export const eventContent = (t: any): CaseEvent => ({ date: t.date ?? null, event: t.event, source: t.source ?? t.source_index ?? null });

/** Replace the sources of a case. The link health of an address that stays is kept. */
export async function replaceSources(db: Db, id: string, sources: Partial<CaseSource>[]) {
  const old = new Map((await sourcesOf(db, id)).map((s) => [s.url, s]));
  await db.query(`DELETE FROM im_sources WHERE case_id = $1`, [id]);
  let position = 0;
  for (const s of sources) {
    const o = old.get(s.url!);
    await db.query(`INSERT INTO im_sources (case_id, position, url, title, publisher, type, date, language, retrieved_at, supports, quote, http_status, last_checked, ok, check_note) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [id, position++, s.url, s.title ?? null, s.publisher ?? null, s.type ?? null, s.date ?? null, s.language ?? null, s.retrieved_at ?? o?.retrieved_at ?? null, s.supports ?? null, s.quote ?? null,
        o?.last_checked ? o.http_status : s.http_status ?? o?.http_status ?? null, o?.last_checked ?? null, o?.ok ?? null, o?.check_note ?? null]);
  }
  await db.query(`UPDATE im_cases c SET dead_primary_source = coalesce((SELECT s.ok = false FROM im_sources s WHERE s.case_id = c.id ORDER BY s.position LIMIT 1), false) WHERE c.id = $1`, [id]);
}
export async function replaceTimeline(db: Db, id: string, timeline: CaseEvent[]) {
  await db.query(`DELETE FROM im_timeline WHERE case_id = $1`, [id]);
  let position = 0;
  for (const t of timeline) await db.query(`INSERT INTO im_timeline (case_id, position, date, event, source_index) VALUES ($1,$2,$3,$4,$5)`, [id, position++, t.date ?? null, t.event, t.source ?? null]);
}

// ---------------------------------------------------------------- one case, in full (internal shape)
export async function loadCase(db: Db, id: string) {
  const r = (await db.query<any>(`SELECT * FROM im_cases WHERE id = $1`, [id])).rows[0];
  if (!r) return null;
  const { search: _s, ...c } = shapeRow(r);
  return { ...c, sources: await sourcesOf(db, id), timeline: await timelineOf(db, id) };
}

// ---------------------------------------------------------------- the pre-publication checklist
export interface CheckItem { id: string; ok: boolean; text: string; hint?: string }
/** Reachable as far as we know: the monthly check found it, or (not checked yet) the collector retrieved it. */
export const reachable = (s: { ok: boolean | null; http_status: number | null; last_checked?: unknown }) => s.ok === true || (s.ok == null && s.http_status != null && s.http_status >= 200 && s.http_status < 400);
/**
 * Computed by the server for every case. An open item is a warning: an admin may publish anyway, and that is logged.
 */
export function checklist(c: any): CheckItem[] {
  const sources: any[] = c.sources ?? [];
  const missing = (REQUIRED_FIELDS as readonly string[]).filter((f) => c[f] == null || String(c[f]).trim() === '');
  if (!(c.harm_types ?? []).length) missing.push('harm_types');
  const group = statusGroupOf(c.legal_status);
  const n = words(c.summary);
  const items: CheckItem[] = [
    { id: 'required', ok: !missing.length, text: missing.length ? `Required fields are empty: ${missing.map((f) => FIELD_LABELS[f] ?? f).join(', ')}` : 'Every required field is filled in' },
    { id: 'source', ok: sources.some(reachable), text: !sources.length ? 'The case has no source' : sources.some(reachable) ? `${sources.filter(reachable).length} of ${sources.length} sources can be opened` : 'None of the sources is known to open',
      hint: 'A published case needs at least one source a reader can open.' },
    { id: 'status_source', ok: !!c.status_source_url && sources.some((s) => s.url === c.status_source_url),
      text: c.status_source_url && sources.some((s) => s.url === c.status_source_url) ? 'The legal status has a source' : 'The legal status has no source among the sources of the case',
      hint: 'Choose the source that establishes the legal status (normally the court or regulator document).' },
    { id: 'subject_position', ok: group === 'established' || !!c.subject_position?.trim(),
      text: group === 'established' ? 'Decided or acknowledged: the organisation\'s position is not required' : c.subject_position?.trim() ? 'The organisation\'s position is recorded' : 'The organisation\'s position is missing',
      hint: 'For a matter that is not established, record what the organisation said, or "No public statement found in the sources consulted".' },
    { id: 'summary', ok: n >= 15 && n <= 125, text: n < 15 ? `The summary is very short (${n} words)` : n > 125 ? `The summary has ${n} words (about 110 at most)` : `The summary has ${n} words`,
      hint: 'About 110 words at most, neutral, in our own words.' },
    { id: 'title', ok: !!c.title && c.title.length <= 90, text: !c.title ? 'There is no title' : c.title.length > 90 ? `The title has ${c.title.length} characters (90 at most)` : 'The title fits' },
  ];
  if (c.hold_reason?.trim()) items.push({ id: 'hold', ok: false, text: `Held for editorial decision: ${c.hold_reason.trim().slice(0, 600)}`, hint: 'Decide the point, then clear the hold in the case (Internal). Until then only an admin can publish it, and that is logged.' });
  if (c.evidence_grade === 'C' && c.legal_status && c.legal_status !== 'reported_only') items.push({ id: 'grade', ok: false, text: `Evidence grade C with the status "${labelOf(LEGAL_STATUSES, c.legal_status)}"`,
    hint: 'A case that rests on press or NGO reporting only is labelled "Reported only".' });
  if (c.dead_primary_source) items.push({ id: 'dead_source', ok: false, text: 'The first source no longer opens', hint: 'Replace the link or put a working source first.' });
  if (c.review_note?.trim() && c.state !== 'published' && !c.first_published_at) items.push({ id: 'review_note', ok: false, text: `The collector asks for a check: ${c.review_note.trim().slice(0, 400)}`,
    hint: 'Check the point, then clear the note for the reviewer (or publish anyway if it is settled).' });
  return items;
}

// ---------------------------------------------------------------- editorial moves
export class EditorialError extends Error { constructor(public code: string, public status = 409, public extra: Record<string, unknown> = {}) { super(code); } }

/** Publish one case. Open checklist items stop it unless `anyway` is set by someone who may override (an admin). */
export async function publishCase(db: Db, id: string, o: { by: string; anyway?: boolean; canOverride?: boolean; publisher?: string }) {
  const c = await loadCase(db, id);
  if (!c) throw new EditorialError('not_found', 404);
  if (c.state === 'published') return { id, state: 'published', already: true, open: [] as string[] };
  const open = checklist(c).filter((x) => !x.ok);
  if (open.length && !(o.anyway && o.canOverride)) throw new EditorialError('checklist_open', 409, { open: open.map((x) => x.text), canOverride: !!o.canOverride });
  await db.query(`UPDATE im_cases SET state = 'published', published_at = now(), published_by = $2, first_published_at = coalesce(first_published_at, now()), state_reason = NULL, updated_at = now() WHERE id = $1`, [id, o.publisher ?? o.by]);
  await addHistory(db, id, o.by, open.length ? 'published_anyway' : 'published', [{ field: 'state', from: c.state, to: 'published' }], open.length ? `Published with open checklist items: ${open.map((x) => x.text).join(' | ')}` : null);
  await addChange(db, id, 'added', c.first_published_at ? 'Published again.' : null, o.by);
  return { id, state: 'published', already: false, open: open.map((x) => x.text) };
}
/** Take a published case off the public site (state 'unpublished'), or reject a case that was never public, or reopen one. */
export async function moveCase(db: Db, id: string, to: 'unpublished' | 'rejected' | 'in_review' | 'candidate', o: { by: string; reason?: string | null }) {
  const c = (await db.query<any>(`SELECT id, state FROM im_cases WHERE id = $1`, [id])).rows[0];
  if (!c) throw new EditorialError('not_found', 404);
  if (c.state === to) return { id, state: to };
  if (to === 'unpublished' && c.state !== 'published') throw new EditorialError('wrong_state', 409, { state: c.state });
  if (to === 'rejected' && c.state === 'published') throw new EditorialError('wrong_state', 409, { state: c.state, message: 'Unpublish the case first.' });
  if ((to === 'in_review' || to === 'candidate') && c.state === 'published') throw new EditorialError('wrong_state', 409, { state: c.state, message: 'Unpublish the case first.' });
  await db.query(`UPDATE im_cases SET state = $2, state_reason = $3, published_at = CASE WHEN $2 = 'unpublished' THEN NULL ELSE published_at END, published_by = CASE WHEN $2 = 'unpublished' THEN NULL ELSE published_by END, updated_at = now() WHERE id = $1`,
    [id, to, o.reason ?? null]);
  await addHistory(db, id, o.by, to === 'unpublished' ? 'unpublished' : to === 'rejected' ? 'rejected' : 'reopened', [{ field: 'state', from: c.state, to }], o.reason ?? null);
  if (to === 'unpublished') await addChange(db, id, 'withdrawn', null, o.by);
  return { id, state: to };
}

// ---------------------------------------------------------------- settings and feeds
export async function incidentSettings(db: Db): Promise<IncidentSettings> {
  const v = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'incidents.settings'`)).rows[0]?.value ?? {};
  const kw = Array.isArray(v.keywords) ? v.keywords.filter((k: unknown) => typeof k === 'string' && k.trim()).map((k: string) => k.trim().slice(0, 80)).slice(0, 400) : null;
  return { keywords: kw?.length ? kw : DEFAULT_SETTINGS.keywords, statusReviewMonths: Number.isInteger(v.statusReviewMonths) && v.statusReviewMonths >= 1 && v.statusReviewMonths <= 60 ? v.statusReviewMonths : DEFAULT_SETTINGS.statusReviewMonths,
    linkGapMs: DEFAULT_SETTINGS.linkGapMs };
}
export async function setIncidentSettings(db: Db, patch: Partial<Pick<IncidentSettings, 'keywords' | 'statusReviewMonths'>>, by: string) {
  const cur = await incidentSettings(db);
  const next = { keywords: patch.keywords ?? cur.keywords, statusReviewMonths: patch.statusReviewMonths ?? cur.statusReviewMonths };
  await db.query(`INSERT INTO settings (key, value, updated_by, updated_at) VALUES ('incidents.settings', $1::jsonb, $2, now()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`, [JSON.stringify(next), by]);
  return incidentSettings(db);
}
/** The seed list of official feeds, added once. A feed removed in the admin panel is not added again (settings "incidents.feeds_seeded"). */
export async function ensureFeeds(db: Db) {
  const seeded: string[] = (await db.query<{ value: string[] }>(`SELECT value FROM settings WHERE key = 'incidents.feeds_seeded'`)).rows[0]?.value ?? [];
  const fresh = FEED_SEEDS.filter((f) => !seeded.includes(f.id));
  if (!fresh.length) return 0;
  let position = seeded.length;
  for (const f of fresh) await db.query(`INSERT INTO im_feeds (id, name, publisher, url, kind, country, language, enabled, disabled_reason, position) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (id) DO NOTHING`,
    [f.id, f.name, f.publisher, f.url, f.kind, f.country, f.language, f.enabled, f.disabled_reason ?? null, position++]);
  await db.query(`INSERT INTO settings (key, value, updated_by, updated_at) VALUES ('incidents.feeds_seeded', $1::jsonb, 'system', now()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`, [JSON.stringify([...seeded, ...fresh.map((f) => f.id)])]);
  return fresh.length;
}

/** When the public data last changed: the latest publication, public edit or completed monthly check. Null before the first publication. */
export async function dataAsOf(db: Db): Promise<string | null> {
  const r = (await db.query<any>(`SELECT (SELECT max(greatest(c.published_at, coalesce(c.public_updated_at, c.published_at))) FROM im_cases c WHERE ${PUBLISHED}) AS cases,
    (SELECT max(finished_at) FROM im_runs WHERE status IN ('completed','partial')) AS run`)).rows[0];
  if (!r.cases) return null;
  return iso(r.run && new Date(r.run) > new Date(r.cases) ? r.run : r.cases);
}
