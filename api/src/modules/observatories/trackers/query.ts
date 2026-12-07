// Tracker queries (docs/OBSERVATORIES.md §3): a tracker definition (registry.ts) → SQL over the shared scaffold
// (obs_records + the dataset's own table). The same functions serve the public API (mode 'public': PUBLISHED items only —
// each with a recorded approval: a person's review, the owner's decision or the first release's AI check), the admin review list and the owner's review preview (mode 'preview':
// candidates, items in review and published items; never served by the public API). Deterministic: the same data give
// the same answer; orders by date, name or title — or, with sort=content, by the tier of its stated values (Done, Partly, other, not yet assessed; owner, 2 Dec 2026) — never by a count or a score. No AI. Reads tables in SQL only (R4).
import type { Db } from '../../../db.js';
import { observatory as scaffold } from '../../observatory/registry.js';
import type { VocabMap } from '../../observatory/types.js';
import { TOPIC_INDEX } from '../taxonomy.js';
import { product } from './registry.js';
import type { ChartSpec, HeadlineSpec, ObservatoryProduct, TrackerDef, TrackerField } from './types.js';
import { valueChartData } from './value-charts.js';
import { developmentsHidden } from '../../datasets/grouping.js';
import { fromTodaySql, onOrBeforeSql, sharePercent, SHARE_ROUNDING_RULE, TODAY_SQL } from './dates.js';

export type Mode = 'public' | 'preview' | 'review';
export class TrackerError extends Error { constructor(public readonly field: string, m: string) { super(m); } }
const bad = (field: string, m: string): never => { throw new TrackerError(field, m); };
const iso = (v: unknown) => (v == null ? null : v instanceof Date ? v.toISOString() : String(v));

/** The catalogue statuses under which a record type's items are served (methodology audit D3): every status except
 *  'planned' (not started) and 'retired' (removed). Today the only such status is 'in_development'; a later "live"
 *  status keeps the trackers working without a change here. The analysis engine's rule ("dataset not retired") reads the
 *  same constant. */
export const SERVED_STATUS_SQL = (alias = 'dd') => `${alias}.status NOT IN ('planned','retired')`;
/** How many items a chart draws at most, and how many value series it reads (methodology audit C3). The total is always
 *  counted without the cap and served with the chart (`items_total`, `drawn`, `not_drawn`; named so that it cannot be
 *  read as a sum of amounts), and the note says so when any item is left out. */
export const DRAW_CAP = 400;
export const VALUE_CAP = 2000;
export const FEED_CAP = 400;
const capNote = (drawn: number, total: number, what: string) => (total > drawn ? `${what}: ${drawn} of ${total} are drawn (the newest first); ${total - drawn} are not drawn. Every item is in the tracker's table and its open data.` : null);
/** Which items a mode shows. Public: published items only. The database refuses a publication without a recorded approval
 *  (obs_published_by_a_person: a named account and a basis — a person's review, the owner's decision, or the first
 *  release's independent AI check); it does not mean a person read each item. */
const vis = (mode: Mode) => (mode === 'public' ? `o.state = 'published'` : mode === 'review' ? `o.state IN ('candidate','in_review')` : `o.state IN ('candidate','in_review','published')`);
/** The rows of a tracker (aliases o, t; profiles of institutions add e). */
export function baseSql(def: TrackerDef, mode: Mode) {
  // A VIEW tracker (the dividing rule, owner 1 Dec 2026; migration 355) reads a database through a view shaped like tracker
  // rows (id, state, title, record_type, origin, published_at, created_at, country): nothing is stored in the observatory.
  if (def.fromView) return `FROM ${def.table} o JOIN ${def.table} t ON t.id = o.id WHERE ${vis(mode)}${def.scope ? ` AND (${def.scope})` : ''}`;
  return `FROM obs_records o JOIN ${def.table} t ON t.id = o.id JOIN ds_datasets dd ON dd.id = o.dataset AND ${SERVED_STATUS_SQL()}
    WHERE o.dataset = '${def.dataset}' AND ${vis(mode)}${def.scope ? ` AND (${def.scope})` : ''}`;
}
/** The Knowledge Engine's evidence class of an item (the rule of migration 286, aip_ke_evidence_class, with the inputs of
 *  the observatory branch of ke_records, migration 290). */
const EVIDENCE = `aip_ke_evidence_class(coalesce(ev.sa, (SELECT CASE min(z.authority_tier) WHEN 1 THEN 'tier1_official_primary' WHEN 2 THEN 'tier2_igo' WHEN 3 THEN 'tier3_reputable_secondary' WHEN 4 THEN 'tier4_other' END
      FROM obs_sources w JOIN src_sources z ON z.id = w.source_id WHERE w.record_id = o.id)), coalesce(ev.hr, 'not_reviewed'), coalesce(ev.cs, 'not_assessed'), ev.cc,
    (o.record_type = 'rp_publications'), (o.origin LIKE 'submission%'))`;
const EVIDENCE_JOIN = `LEFT JOIN LATERAL (SELECT max(v.value) FILTER (WHERE v.dimension = 'source_authority') AS sa, max(v.value) FILTER (WHERE v.dimension = 'human_review') AS hr,
      max(v.value) FILTER (WHERE v.dimension = 'claim_support') AS cs, max(v.value) FILTER (WHERE v.dimension = 'classification_confidence') AS cc
    FROM ev_verification v WHERE v.current AND v.subject_type = o.record_type AND v.subject_id = o.id) ev ON true`;

/** The FROM … WHERE of a tracker with the evidence inputs joined (before the first WHERE). */
const withEvidence = (from: string) => from.replace(' WHERE ', ` ${EVIDENCE_JOIN} WHERE `);

/** The codebook of a field (a map, a registered scaffold field, or the observatories' topic taxonomy). */
export function codebookOf(f: TrackerField): VocabMap | null {
  if (!f.codebook) return null;
  if (f.codebook === 'topics') return Object.fromEntries([...TOPIC_INDEX.values()].map((t) => [t.code, { label: t.label, definition: t.definition }]));
  if (Array.isArray(f.codebook)) return scaffold(f.codebook[0])?.fields.find((x) => x.name === f.codebook![1])?.vocab ?? null;
  return f.codebook as VocabMap;
}
const fieldOf = (def: TrackerDef, key: string) => def.fields.find((f) => f.key === key) ?? bad('field', `unknown field ${key}`);
const labelOf = (f: TrackerField, code: string | null) => (code == null ? null : codebookOf(f)?.[code]?.label ?? code);

/** The public description of a tracker (no SQL). */
export function publicTracker(def: TrackerDef) {
  return { key: def.key, label: def.label, description: def.description, view: def.view, scope: def.scopeText, notes: def.notes, default_sort: def.defaultSort,
    sorts: Object.entries(def.sorts).map(([k, s]) => ({ key: k, label: s.label, dir: s.dir })),
    columns: def.columns.map((k) => { const f = fieldOf(def, k); return { key: f.key, label: f.label, kind: f.kind, note: f.note ?? null, link: f.link ?? null }; }),
    fields: def.fields.map((f) => ({ key: f.key, label: f.label, kind: f.kind, note: f.note ?? null, link: f.link ?? null, codebook: codebookOf(f) })),
    filters: def.filters.map((x) => ({ field: x.field, kind: x.kind, label: fieldOf(def, x.field).label })),
    badges: (def.badges ?? []).map((b) => ({ label: b.label, note: b.note })),
    compare: def.compare ? { max: def.compare.max, fields: def.compare.fields, note: def.compare.note } : null,
    database: def.database ?? null,
    open_data: def.view === 'table' ? { formats: ['json', 'csv', 'datapackage'], path: `/v1/observatories/${def.observatory}/trackers/${def.key}/data` } : null,
    profile: def.profile ? { items_label: def.profile.itemsLabel, note: def.profile.note, identifier: def.profile.identifier ?? null } : null,
    evidence_classes: true, inclusion: def.inclusion ?? [], upkeep: def.upkeep ?? null, display: def.display ?? null };
}

const paging = (p: Record<string, string | undefined>) => {
  const page = Math.max(1, Math.min(10000, Number(p.page) || 1));
  const size = Math.max(1, Math.min(100, Number(p.pageSize) || 25));
  return { page, size, offset: (page - 1) * size };
};

/** WHERE parts of the tracker's filters and search (validated: an unknown value is refused). */
function filterSql(def: TrackerDef, p: Record<string, string | undefined>, params: unknown[], skip?: string) {
  const w: string[] = [];
  const add = (sql: string, v: unknown) => { params.push(v); w.push(sql.replace('?', `$${params.length}`)); };
  for (const x of def.filters) {
    const v = p[x.field];
    if (!v || x.field === skip) continue;
    const f = fieldOf(def, x.field);
    if (x.kind === 'values') { if (v.length > 200) bad(x.field, 'at most 200 characters'); add(`${f.sql} = ?`, v); continue; }
    const cb = codebookOf(f) ?? {};
    if (!(v in cb)) bad(x.field, `unknown value; one of ${Object.keys(cb).join(', ')}`);
    add(x.kind === 'enum_list' ? `? = ANY(${f.sql})` : `${f.sql} = ?`, v);
  }
  for (const k of Object.keys(p)) if (!['q', 'sort', 'page', 'pageSize', 'ids'].includes(k) && !def.filters.some((x) => x.field === k)) bad(k, 'not a filter of this tracker');
  if (p.q && skip !== 'q') {
    const q = p.q.trim();
    if (q.length < 2 || q.length > 120) bad('q', '2 to 120 characters');
    params.push(`%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`);
    w.push(`(${def.search.map((s) => `coalesce(${s}, '') ILIKE $${params.length}`).join(' OR ')})`);
  }
  return w.length ? ` AND ${w.join(' AND ')}` : '';
}

const selectList = (def: TrackerDef) => [`o.id`, `o.state`, `${def.title} AS item_title`, `${def.date} AS item_date`, `${def.dateBasis ?? 'NULL::text'} AS date_basis`,
  ...def.fields.map((f) => `${f.sql} AS "f_${f.key}"`), ...(def.badges ?? []).map((b, i) => `(${b.sql}) AS "b_${i}"`), `${def.evidenceSql ?? EVIDENCE} AS evidence_class`, `o.published_at`, `o.created_at`].join(', ');

/** One row in public form: values with their codebook labels; the review state only in the preview. */
function rowOut(def: TrackerDef, r: any, mode: Mode) {
  const values: Record<string, unknown> = {};
  const labels: Record<string, unknown> = {};
  for (const f of def.fields) {
    const v = r[`f_${f.key}`];
    values[f.key] = v instanceof Date ? v.toISOString().slice(0, 10) : v ?? null;
    if (f.kind === 'enum') labels[f.key] = labelOf(f, v);
    if (f.kind === 'enum_list') labels[f.key] = (v ?? []).map((c: string) => labelOf(f, c));
  }
  return { id: r.id, title: r.item_title, date: r.item_date, date_basis: r.date_basis ?? null, values, labels, evidence_class: r.evidence_class ?? null,
    badges: (def.badges ?? []).filter((_, i) => r[`b_${i}`]).map((b) => b.label),
    ...(mode !== 'public' ? { review_state: r.state, collected_at: iso(r.created_at) } : {}) };
}

/** "Show what exists first" (owner, 2 Dec 2026). Codes that say a row has not been assessed or checked yet: such a row
 *  is an EMPTY row (it says nothing yet). "Not stated" is not one of them: that the source does not state something is a
 *  finding about the source. */
export const NOT_YET_CODES = ['not_assessed', 'not_yet_assessed', 'not_checked', 'not_yet_checked'];
/** Codes of a decided or evidenced state: Done-like first, then Partly-like. */
const DONE_CODES = ['done', 'delivered', 'fulfilled', 'completed', 'met'];
const PARTLY_CODES = ['partly', 'partial', 'partially', 'partly_done', 'in_progress'];
const lit = (xs: string[]) => xs.map((x) => `'${x}'`).join(', ');
/** The order of `sort=content`, as SQL: the tier of a row — 0 when a coded field is Done-like, 1 when Partly-like,
 *  2 for any other row, 3 for an empty row (a coded field not yet assessed or checked, and nothing Done or Partly).
 *  A tier, never a score: within a tier the tracker's own default order (alphabetical where that is the default). */
export function contentTierSql(def: TrackerDef) {
  const enums = def.fields.filter((f) => f.kind === 'enum').map((f) => `(${f.sql})::text`);
  if (!enums.length) return { tier: '2', empty: 'false' };
  const any = (codes: string[]) => `(${enums.map((e) => `${e} IN (${lit(codes)})`).join(' OR ')})`;
  return { tier: `(CASE WHEN ${any(DONE_CODES)} THEN 0 WHEN ${any(PARTLY_CODES)} THEN 1 WHEN ${any(NOT_YET_CODES)} THEN 3 ELSE 2 END)`,
    empty: `(NOT coalesce(${any(DONE_CODES)}, false) AND NOT coalesce(${any(PARTLY_CODES)}, false) AND coalesce(${any(NOT_YET_CODES)}, false))` };
}

/** The items of a tracker: filters, search, sort, pagination and facets (each counted without its own filter).
 *  sort=content (every tracker, 2 Dec 2026): Done first, then Partly, then the other rows, the rows not yet assessed
 *  last; within each tier the tracker's default order (contentTierSql). */
export async function trackerRows(db: Db, def: TrackerDef, p: Record<string, string | undefined>, mode: Mode = 'public') {
  const params: unknown[] = [];
  const where = filterSql(def, p, params);
  const sortKey = p.sort ?? def.defaultSort;
  const s = sortKey === 'content' ? def.sorts[def.defaultSort]! : def.sorts[sortKey] ?? bad('sort', `one of ${['content', ...Object.keys(def.sorts)].join(', ')}`);
  const { page, size, offset } = paging(p);
  const base = `${baseSql(def, mode)}${where}`;
  const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n ${base}`, params)).rows[0]!.n;
  const ct = contentTierSql(def);
  const lead = sortKey === 'content' ? `${ct.tier}, ` : '';
  const rows = (await db.query<any>(`SELECT ${selectList(def)}, ${ct.empty} AS content_empty ${withEvidence(baseSql(def, mode))}${where}
    ORDER BY ${lead}${s.sql} ${s.dir === 'desc' ? 'DESC NULLS LAST' : 'ASC NULLS LAST'}, lower(${def.title}), o.id LIMIT ${size} OFFSET ${offset}`, params)).rows;
  const facets: Record<string, { value: string; label: string; n: number }[]> = {};
  for (const x of def.filters) {
    const fp: unknown[] = [];
    const fw = filterSql(def, p, fp, x.field);
    const f = fieldOf(def, x.field);
    const expr = x.kind === 'enum_list' ? `unnest(${f.sql})` : f.sql;
    const fr = (await db.query<{ v: string; n: number }>(`SELECT v, count(*)::int AS n FROM (SELECT ${expr} AS v ${baseSql(def, mode)}${fw}) z WHERE v IS NOT NULL GROUP BY 1 ORDER BY lower(v) LIMIT 200`, fp)).rows;
    const cb = codebookOf(f);
    const order = cb ? Object.keys(cb) : null;
    facets[x.field] = fr.map((r) => ({ value: r.v, label: labelOf(f, r.v) ?? r.v, n: r.n })).sort((a, b) => (order ? order.indexOf(a.value) - order.indexOf(b.value) : a.label.localeCompare(b.label)));
  }
  // `empty`: the row is not yet assessed or checked (contentTierSql), so a page can set such rows apart under a quiet
  // separator; only on a tracker whose codebook has such a state.
  const hasNotYet = def.fields.some((f) => f.kind === 'enum' && Object.keys(codebookOf(f) ?? {}).some((k) => NOT_YET_CODES.includes(k)));
  return { observatory: def.observatory, tracker: def.key, mode, total, page, pageSize: size, sort: sortKey, facets,
    items: rows.map((r) => ({ ...rowOut(def, r, mode), ...(hasNotYet ? { empty: r.content_empty === true } : {}) })) };
}

/** Up to `compare.max` items side by side, as stated (the reader chooses them). */
export async function trackerCompare(db: Db, def: TrackerDef, idsParam: string | undefined, mode: Mode = 'public') {
  if (!def.compare) bad('tracker', 'this tracker has no comparison');
  const ids = [...new Set((idsParam ?? '').split(',').map((s) => s.trim()).filter(Boolean))];
  if (!ids.length || ids.length > def.compare!.max || ids.some((i) => !/^[A-Z]{2}-[0-9A-Fa-f]{8,16}$/.test(i))) bad('ids', `1 to ${def.compare!.max} item ids, comma-separated`);
  const rows = (await db.query<any>(`SELECT ${selectList(def)} ${withEvidence(baseSql(def, mode))} AND o.id = ANY($1::text[])`, [ids])).rows;
  const by = new Map(rows.map((r) => [r.id, rowOut(def, r, mode)]));
  return { observatory: def.observatory, tracker: def.key, note: def.compare!.note, fields: def.compare!.fields.map((k) => { const f = fieldOf(def, k); return { key: k, label: f.label, kind: f.kind, note: f.note ?? null }; }),
    items: ids.map((i) => by.get(i)).filter(Boolean), missing: ids.filter((i) => !by.has(i)) };
}

/** Profiles: one per entity (canonical entity, or the name where none), alphabetical; the items of each over time. */
export async function trackerProfiles(db: Db, def: TrackerDef, p: Record<string, string | undefined>, mode: Mode = 'public') {
  const pr = def.profile ?? bad('tracker', 'this tracker has no profiles');
  const { page, size, offset } = paging({ ...p, pageSize: p.pageSize ?? '20' });
  const params: unknown[] = [];
  const from = pr.unnest
    ? `${baseSql(def, mode).replace('WHERE', `CROSS JOIN LATERAL unnest(t.institution_entity_ids) AS ie(eid) JOIN ent_entities e ON e.id = ie.eid AND e.status <> 'rejected' WHERE`)}`
    : baseSql(def, mode);
  let qw = '';
  if (p.q) { const q = p.q.trim(); if (q.length < 2 || q.length > 120) bad('q', '2 to 120 characters'); params.push(`%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`); qw = ` AND ${pr.name} ILIKE $${params.length}`; }
  for (const k of Object.keys(p)) if (!['q', 'page', 'pageSize'].includes(k)) bad(k, 'profiles take q, page and pageSize');
  const groups = (await db.query<any>(`SELECT ${pr.entity} AS entity, min(${pr.name}) AS name, min(${pr.country ?? 'NULL::text'}) AS country, count(DISTINCT o.id)::int AS n,
      min(${def.date}) AS first, max(${def.date}) AS latest ${from}${qw} AND ${pr.name} IS NOT NULL GROUP BY 1 ORDER BY lower(min(${pr.name})), 1`, params)).rows;
  const slice = groups.slice(offset, offset + size);
  const ents = slice.map((g) => g.entity);
  const items = ents.length ? (await db.query<any>(`SELECT ${pr.entity} AS entity, ${selectList(def)} ${withEvidence(from)} AND ${pr.entity} = ANY($1::text[])
      ORDER BY ${def.date} DESC NULLS LAST, lower(${def.title})`, [ents])).rows : [];
  const ids = ents.filter((e) => !String(e).startsWith('name:'));
  const idents = ids.length && pr.identifier ? (await db.query<{ entity_id: string; value: string }>(`SELECT entity_id, value FROM ent_identifiers WHERE scheme = $1 AND entity_id = ANY($2::text[])`, [pr.identifier, ids])).rows : [];
  return { observatory: def.observatory, tracker: def.key, mode, total: groups.length, page, pageSize: size, items_label: pr.itemsLabel, note: pr.note,
    profiles: slice.map((g) => ({ entity: String(g.entity).startsWith('name:') ? null : g.entity, name: g.name, country: g.country, items_count: g.n, first: g.first, latest: g.latest,
      identifier: idents.find((x) => x.entity_id === g.entity) ? { scheme: pr.identifier, value: idents.find((x) => x.entity_id === g.entity)!.value } : null,
      graph_api: String(g.entity).startsWith('name:') ? null : `/v1/graph/entities/${g.entity}`,
      items: items.filter((r) => r.entity === g.entity).slice(0, 24).map((r) => rowOut(def, r, mode)) })) };
}

/** Counts per tracker and the latest dated item (the index cards and the page header). */
export async function productCounts(db: Db, p: ObservatoryProduct, mode: Mode = 'public') {
  const out: { tracker: string; label: string; items: number; latest: string | null }[] = [];
  for (const t of p.trackers.filter((x) => x.view !== 'profiles')) {
    const r = (await db.query<{ n: number; latest: string | null }>(`SELECT count(*)::int AS n, max(${t.date}) FILTER (WHERE ${onOrBeforeSql(t.date, TODAY_SQL)}) AS latest ${baseSql(t, mode)}`)).rows[0]!;
    out.push({ tracker: t.key, label: t.label, items: r.n, latest: r.latest });
  }
  return out;
}

const DEV_KINDS = () => scaffold('observatory-developments')?.fields.find((f) => f.name === 'kind')?.vocab ?? {};
const DEV_EVIDENCE = () => scaffold('observatory-developments')?.fields.find((f) => f.name === 'evidence_status')?.vocab ?? {};

/** "What's new": the observatory's developments and the items of trackers that feed it, by month. A conference counts in
 *  the month it was added to the calendar (its own dates are shown with it). */
export async function feed(db: Db, key: string, p: { month?: string }, mode: Mode = 'public') {
  const prod = product(key) ?? bad('observatory', 'unknown observatory');
  if (p.month && !/^\d{4}-\d{2}$/.test(p.month)) bad('month', 'YYYY-MM');
  const parts: string[] = [];
  const params: unknown[] = [key, prod.feedKinds];
  // Phase 1 (7 Dec 2026): the developments of AI Geopolitics fit neither observatory 1 nor 2: stored, not shown publicly.
  const hideDevs = mode === 'public' && developmentsHidden(key);
  parts.push(`SELECT o.id, o.title, CASE WHEN t.kind = 'conference' THEN to_char(coalesce(o.published_at, o.created_at), 'YYYY-MM-DD') ELSE t.event_date END AS feed_date,
      t.kind, t.actors, t.source_url, t.source_quote, t.evidence_status, t.event_date, t.end_date, t.location, o.state, o.created_at, 'developments' AS tracker
    FROM obs_records o JOIN obd_developments t ON t.id = o.id JOIN ds_datasets dd ON dd.id = o.dataset AND ${SERVED_STATUS_SQL()}
    WHERE o.dataset = 'observatory-developments' AND ${vis(mode)} AND t.observatory = $1 AND t.kind = ANY($2::text[])${hideDevs ? ' AND false' : ''}`);
  for (const t of prod.trackers.filter((x) => x.feed && x.view === 'table')) {
    parts.push(`SELECT o.id, ${t.title}, ${t.date}, '${t.feed!.kind}', ARRAY[${t.fields.find((f) => f.key === 'developer')?.sql ?? 'NULL::text'}]::text[],
        ${t.fields.find((f) => f.key === 'source_url' || f.key === 'url')?.sql ?? 'NULL::text'}, ${t.feed!.quote === 'none' ? 'NULL::text' : t.fields.find((f) => f.key === 'quote')?.sql ?? SRC_TITLE_SQL}, ${t.feed!.quote === 'none' ? 'NULL::text' : t.fields.find((f) => f.key === 'evidence_status')?.sql ?? `'announced_by_actor'`}, ${t.date}, NULL::text, NULL::text, o.state, o.created_at, '${t.key}'
      ${baseSql(t, mode)}`);
  }
  // Counted in SQL over every item (methodology audit C3: the month counts used to be worked out from the newest 400 items
  // only). The list of one month shows at most FEED_CAP items; how many it leaves out is served (`not_listed`).
  const union = `(${parts.join(' UNION ALL ')}) f`;
  const now = new Date().toISOString().slice(0, 7);
  const month = p.month ?? now;
  const order = `ORDER BY f.feed_date DESC, lower(f.title), f.id`;
  const counts = (await db.query<{ total: number; year_only: number; in_month: number }>(`SELECT count(*)::int AS total, count(*) FILTER (WHERE f.feed_date ~ '^\\d{4}$')::int AS year_only,
      count(*) FILTER (WHERE left(f.feed_date, 7) = $3)::int AS in_month FROM ${union} WHERE f.feed_date ~ '^\\d{4}'`, [...params, month])).rows[0]!;
  const monthRows = (await db.query<{ m: string; n: number }>(`SELECT left(f.feed_date, 7) AS m, count(*)::int AS n FROM ${union} WHERE f.feed_date ~ '^\\d{4}-\\d{2}' GROUP BY 1 ORDER BY 1 DESC LIMIT 12`, params)).rows;
  const items = (await db.query<any>(`SELECT * FROM ${union} WHERE f.feed_date ~ '^\\d{4}' AND left(f.feed_date, 7) = $3 ${order} LIMIT ${FEED_CAP}`, [...params, month])).rows;
  const recent = (await db.query<any>(`SELECT * FROM ${union} WHERE f.feed_date ~ '^\\d{4}' ${order} LIMIT 12`, params)).rows;
  const kinds = DEV_KINDS(), ev = DEV_EVIDENCE();
  const trackerKinds: Record<string, string> = Object.fromEntries(prod.trackers.filter((t) => t.feed).map((t) => [t.feed!.kind, t.feed!.label]));
  const out = (r: any) => ({ id: r.id, title: r.title, date: r.feed_date, kind: r.kind, kind_label: kinds[r.kind]?.label ?? trackerKinds[r.kind] ?? r.kind, actors: (r.actors ?? []).filter(Boolean), source_url: r.source_url,
    quote: r.source_quote, evidence_status: r.evidence_status, evidence_label: ev[r.evidence_status]?.label ?? null, event: r.kind === 'conference' ? { start: r.event_date, end: r.end_date, location: r.location } : null,
    tracker: r.tracker, ...(mode !== 'public' ? { review_state: r.state, collected_at: iso(r.created_at) } : {}) });
  return { observatory: key, mode, month, items: items.map(out), recent: recent.map(out),
    months: monthRows.map((r) => ({ month: r.m, items: r.n })), kinds: Object.fromEntries(prod.feedKinds.map((k) => [k, kinds[k]?.label ?? k])),
    // every dated item of the feed; those of the month; those the month's list leaves out; those dated to the year only (in no month)
    total: counts.total, month_total: counts.in_month, not_listed: Math.max(0, counts.in_month - items.length), year_only: counts.year_only, list_cap: FEED_CAP };
}
const SRC_TITLE_SQL = `(SELECT x.title FROM obs_sources x WHERE x.record_id = o.id AND coalesce(x.source_type, '') <> 'model_repository' ORDER BY x.position LIMIT 1)`;   // the source's own title (a repository's listing title is ours, not the source's words)

/** The months of a chart window: the last `n` months up to the current one (YYYY-MM), oldest first. */
export function monthWindow(n: number, now = new Date()) {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) out.push(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)).toISOString().slice(0, 7));
  return out;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthName = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1] ?? ''} ${ym.slice(0, 4)}`.trim();

/** One chart's series, computed by its written rule (no AI). */
export async function chartData(db: Db, key: string, c: ChartSpec, mode: Mode = 'public') {
  const def = product(key)?.trackers.find((t) => t.key === c.tracker) ?? bad('chart', 'unknown tracker');
  const months = monthWindow(c.months ?? 12);
  const since = months[0]!;
  const dated = `${def.date} ~ '^\\d{4}-\\d{2}' AND left(${def.date}, 7) >= $1 AND left(${def.date}, 7) <= $2`;
  // Three groups are counted apart and never mixed (lead review, 1 Dec 2026; methodology audit C2): items dated to a month
  // outside the window (`outside_window`), items dated to the YEAR ONLY (`year_only`: they have a date, but no month to
  // stand in — not "undated"), and items with no usable date at all (`undated`).
  const isDated = `coalesce(${def.date} ~ '^\\d{4}-\\d{2}', false)`;
  const isYearOnly = `coalesce(${def.date} ~ '^\\d{4}$', false)`;
  const dc = (await db.query<{ undated: number; year_only: number; first: string | null; latest: string | null }>(`SELECT count(*) FILTER (WHERE NOT ${isDated} AND NOT ${isYearOnly})::int AS undated,
      count(*) FILTER (WHERE ${isYearOnly})::int AS year_only, min(left(${def.date}, 7)) FILTER (WHERE ${isDated}) AS first, max(left(${def.date}, 7)) FILTER (WHERE ${isDated}) AS latest ${baseSql(def, mode)}`)).rows[0]!;
  const undated = dc.undated;
  const outside = (await db.query<{ n: number }>(`SELECT count(*)::int AS n ${baseSql(def, mode)} AND ${isDated} AND NOT coalesce(${dated}, false)`, [since, months.at(-1)])).rows[0]!.n;
  // The months the tracker's items cover, computed (a dated sentence in a rule goes stale; methodology audit C8).
  const coverage = dc.first ? { first: dc.first, latest: dc.latest! } : null;
  const notes = [c.note ?? null, c.coverage ? (coverage ? `DRAFT — The tracker's items are dated from ${monthName(coverage.first)} to ${monthName(coverage.latest)} (computed from the items when the chart is made).` : 'DRAFT — The tracker holds no dated item yet.') : null].filter(Boolean);
  const head = { id: c.id, label: c.label, kind: c.kind, rule: c.rule, tracker: c.tracker, months, link: c.link ?? null, wording: 'draft' as const, ...(notes.length ? { note: notes.join(' ') } : {}),
    undated, year_only: dc.year_only, ...(c.coverage ? { coverage } : {}) };
  if (c.kind === 'dots') {
    const g = fieldOf(def, c.group!), s = fieldOf(def, c.series!);
    const rows = (await db.query<any>(`SELECT o.id, ${def.title} AS title, ${def.date} AS date, ${g.sql} AS grp, ${s.sql} AS ser ${baseSql(def, mode)} AND ${dated} ORDER BY ${def.date} DESC, o.id LIMIT ${DRAW_CAP}`, [since, months.at(-1)])).rows
      .sort((a, b) => String(a.grp ?? '').toLowerCase().localeCompare(String(b.grp ?? '').toLowerCase()) || String(a.date).localeCompare(String(b.date)) || String(a.id).localeCompare(String(b.id)));
    // At most DRAW_CAP dots are drawn — the newest; the number in the window is counted without the cap and served.
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n ${baseSql(def, mode)} AND ${dated}`, [since, months.at(-1)])).rows[0]!.n;
    const cap = capNote(rows.length, total, 'Items in the window');
    const cb = codebookOf(s) ?? {};
    return { ...head, ...(cap ? { note: [head.note, cap].filter(Boolean).join(' ') } : {}), items_total: total, drawn: rows.length, not_drawn: total - rows.length, draw_cap: DRAW_CAP, series: Object.entries(cb).map(([k, v]) => ({ key: k, label: v.label })), groups: [...new Set(rows.map((r) => r.grp ?? 'Not stated'))],
      points: rows.map((r) => ({ id: r.id, title: r.title, date: r.date, group: r.grp ?? 'Not stated', series: r.ser })), outside_window: outside };
  }
  if (c.kind === 'bars') {
    // One bar per value of the field (a list field counts each value), optionally split by an enum series; the largest
    // `top` bars by count (ties by name), the rest summed as "Other". Every item of the tracker counts, dated or not.
    const g = fieldOf(def, c.group!), s = c.series ? fieldOf(def, c.series) : null;
    const gx = g.kind === 'enum_list' || g.kind === 'list' ? `unnest(${g.sql})` : g.sql;
    const scoped = `${baseSql(def, mode)}${c.where ? ` AND (${c.where})` : ''}`;
    const rows = (await db.query<{ v: string | null; s: string | null; n: number }>(`SELECT v, s, count(DISTINCT id)::int AS n FROM (SELECT o.id, ${gx} AS v, ${s ? s.sql : 'NULL::text'} AS s ${scoped}) z
      GROUP BY 1, 2`)).rows;
    const gcb = codebookOf(g) ?? {}, scb = s ? codebookOf(s) ?? {} : {};
    const totals = new Map<string, number>();
    for (const r of rows) { const k = r.v ?? 'not_stated'; totals.set(k, (totals.get(k) ?? 0) + r.n); }
    // "Not stated" always comes last (lead decision, 1 Dec 2026): the chart leads with real values
    const keys = [...totals.entries()].sort((a, b) => Number(a[0] === 'not_stated') - Number(b[0] === 'not_stated') || b[1] - a[1] || String(gcb[a[0]]?.label ?? a[0]).localeCompare(String(gcb[b[0]]?.label ?? b[0]))).map(([k]) => k);
    const top = keys.slice(0, c.top ?? 12), rest = keys.slice(c.top ?? 12);
    const present = [...new Set(rows.map((r) => r.s ?? 'not_stated'))];
    const sKeys = s ? [...Object.keys(scb).filter((k) => present.includes(k)), ...present.filter((k) => !(k in scb))] : ['all'];
    const bar = (k: string) => ({ key: k, label: k === 'not_stated' ? 'Not stated' : gcb[k]?.label ?? k, total: totals.get(k) ?? 0,
      parts: sKeys.map((sk) => ({ key: sk, n: rows.filter((r) => (r.v ?? 'not_stated') === k && (!s || (r.s ?? 'not_stated') === sk)).reduce((a, r) => a + r.n, 0) })) });
    const items = (await db.query<{ n: number }>(`SELECT count(*)::int AS n ${scoped}`)).rows[0]!.n;
    // "Other" counts ITEMS (methodology audit C4): an item with several values of a list field that fall under "Other" is
    // counted once. `value_counts` is the sum of the per-value counts of those bars (what "Other" used to show); the two
    // differ only for a list field.
    const multi = g.kind === 'enum_list' || g.kind === 'list';
    const otherItems = rest.length ? (await db.query<{ n: number }>(`SELECT count(DISTINCT id)::int AS n FROM (SELECT o.id, ${gx} AS v ${scoped}) z WHERE coalesce(v, 'not_stated') = ANY($1::text[])`, [rest])).rows[0]!.n : 0;
    return { ...head, series: sKeys.map((k) => ({ key: k, label: k === 'all' ? def.label : k === 'not_stated' ? 'Not stated' : scb[k]?.label ?? k })), bars: top.map(bar),
      other: rest.length ? { values: rest.length, total: otherItems, value_counts: rest.reduce((a, k) => a + (totals.get(k) ?? 0), 0), counts: 'items' as const } : null, items,
      multi_value: multi, ...(multi ? { counting_note: 'DRAFT — An item with several values counts once in the bar of each of its values, so the bars can add up to more than the number of items. "Other" counts each item once.' } : {}), outside_window: 0 };
  }
  if (c.kind === 'matrix') {
    // Rows = the values of `group` (a list field: each value), columns = the codes of `column` (enum or enum_list, codebook
    // order, only those present). A cell counts the items of the row that have the column's value; a row's total counts
    // its items. With `top`, the rows with most items (ties by name; the rest are summed as "Other"), else in name order.
    // Counts of what the tracker holds — never a score, never combined across columns.
    const g = fieldOf(def, c.group!), col = fieldOf(def, c.column!);
    const gx = g.kind === 'enum_list' || g.kind === 'list' ? `unnest(${g.sql})` : g.sql;
    const cx = col.kind === 'enum_list' || col.kind === 'list' ? `unnest(${col.sql})` : col.sql;
    // step 2: `where` narrows the items; `latest` keeps per row value only its latest-dated item (e.g. a framework's current
    // version); `series` splits each cell by an enum (e.g. the evidence of delivery) — still counts, never a score.
    const scoped = `${baseSql(def, mode)}${c.where ? ` AND (${c.where})` : ''}${c.latest ? ` AND o.id IN (SELECT DISTINCT ON (${g.sql}) o.id ${baseSql(def, mode)} ORDER BY ${g.sql}, ${def.date} DESC NULLS LAST, o.id)` : ''}`;
    const pairs = (await db.query<{ r: string | null; k: string | null; n: number }>(`SELECT r, k, count(DISTINCT id)::int AS n FROM (SELECT o.id, ${gx} AS r ${scoped}) a
        LEFT JOIN LATERAL (SELECT ${cx} AS k FROM ${def.fromView ? def.table : 'obs_records'} o JOIN ${def.table} t ON t.id = o.id WHERE o.id = a.id) b ON true GROUP BY 1, 2`)).rows;
    const gcb = codebookOf(g) ?? {}, ccb = codebookOf(col) ?? {};
    const totals = new Map<string, number>();
    for (const r of (await db.query<{ r: string | null; n: number }>(`SELECT r, count(DISTINCT id)::int AS n FROM (SELECT o.id, ${gx} AS r ${scoped}) a GROUP BY 1`)).rows) totals.set(r.r ?? 'not_stated', r.n);
    const label = (k: string) => (k === 'not_stated' ? 'Not stated' : gcb[k]?.label ?? k);
    const byName = [...totals.keys()].sort((a, b) => String(label(a)).localeCompare(String(label(b))));
    const keys = c.top ? [...byName].sort((a, b) => totals.get(b)! - totals.get(a)! || String(label(a)).localeCompare(String(label(b)))).slice(0, c.top) : byName;
    const rest = byName.filter((k) => !keys.includes(k));
    const present = new Set(pairs.map((p) => p.k).filter((k): k is string => !!k));
    let cols = [...Object.keys(ccb).filter((k) => present.has(k)), ...[...present].filter((k) => !(k in ccb)).sort()];
    // step 2 (§29): a time axis (`years`) shows every year from the first to the last present one, empty years included
    if (c.years && cols.length) { const ys = cols.map(Number).filter(Number.isInteger); cols = Array.from({ length: Math.max(...ys) - Math.min(...ys) + 1 }, (_, i) => String(Math.min(...ys) + i)); }
    if (c.topColumns && cols.length > c.topColumns) {
      const colN = new Map(cols.map((k) => [k, pairs.filter((p) => p.k === k).reduce((a, p) => a + p.n, 0)]));
      const keep = new Set([...cols].sort((a, b) => colN.get(b)! - colN.get(a)! || a.localeCompare(b)).slice(0, c.topColumns));
      cols = cols.filter((k) => keep.has(k));
    }
    const items = (await db.query<{ n: number }>(`SELECT count(*)::int AS n ${scoped}`)).rows[0]!.n;
    // "Other" rows count items once (methodology audit C4), as the bars do.
    const otherItems = rest.length ? (await db.query<{ n: number }>(`SELECT count(DISTINCT id)::int AS n FROM (SELECT o.id, ${gx} AS r ${scoped}) a WHERE coalesce(r, 'not_stated') = ANY($1::text[])`, [rest])).rows[0]!.n : 0;
    const sf = c.series ? fieldOf(def, c.series) : null, scb = sf ? codebookOf(sf) ?? {} : {};
    const triples = sf ? (await db.query<{ r: string | null; k: string | null; s: string | null; n: number }>(`SELECT r, k, s, count(DISTINCT id)::int AS n FROM (SELECT o.id, ${gx} AS r, ${sf.sql} AS s ${scoped}) a
        LEFT JOIN LATERAL (SELECT ${cx} AS k FROM ${def.fromView ? def.table : 'obs_records'} o JOIN ${def.table} t ON t.id = o.id WHERE o.id = a.id) b ON true GROUP BY 1, 2, 3`)).rows : [];
    const sPresent = new Set(triples.map((x) => x.s ?? 'not_stated'));
    const sKeys = [...Object.keys(scb).filter((k) => sPresent.has(k)), ...[...sPresent].filter((k) => !(k in scb)).sort()];
    return { ...head, rows: keys.map((k) => ({ key: k, label: label(k), total: totals.get(k) ?? 0 })),
      columns: cols.map((k) => ({ key: k, label: ccb[k]?.label ?? k, definition: ccb[k]?.definition ?? null })),
      cells: pairs.filter((p) => p.k && keys.includes(p.r ?? 'not_stated')).map((p) => ({ row: p.r ?? 'not_stated', column: p.k!, n: p.n,
        ...(sf ? { parts: triples.filter((x) => x.r === p.r && x.k === p.k).map((x) => ({ key: x.s ?? 'not_stated', n: x.n })) } : {}) })),
      ...(sf ? { series: sKeys.map((k) => ({ key: k, label: k === 'not_stated' ? 'Not stated' : scb[k]?.label ?? k, definition: scb[k]?.definition ?? null })) } : {}),
      ...(c.latest ? { latest: true } : {}),
      other: rest.length ? { rows: rest.length, total: otherItems, value_counts: rest.reduce((a, k) => a + (totals.get(k) ?? 0), 0), counts: 'items' as const } : null, items, outside_window: 0 };
  }
  if (c.kind === 'lines' || c.kind === 'points') return valueChartData(db, def, c, mode, head, { baseSql, codebookOf, cap: VALUE_CAP, capNote });   // step 2 (§30): published values
  if (c.kind === 'scale' || c.kind === 'amounts') {
    // step 2 (docs/OBSERVATORIES.md §27). scale: every item one mark at its numeric `value` (a power of ten) on the row of
    // its `group` (a unit) — units never share a row. amounts: every item one bar at its `value`, one panel per `group` (a
    // currency), in date order — never converted, never added up across groups, never ranked. Both coloured by `series`.
    const g = fieldOf(def, c.group!), v = fieldOf(def, c.value!), s = c.series ? fieldOf(def, c.series) : null;
    const rows = (await db.query<any>(`SELECT o.id, ${def.title} AS title, ${def.date} AS date, ${g.sql} AS grp, (${v.sql})::float8 AS val, ${s ? s.sql : 'NULL::text'} AS ser,
        ${def.fields.find((f) => f.key === 'jurisdiction')?.sql ?? 'NULL::text'} AS place, ${def.fields.find((f) => f.key === 'amount' || f.key === 'threshold')?.sql ?? 'NULL::text'} AS stated
      ${baseSql(def, mode)}${c.where ? ` AND (${c.where})` : ''} AND (${v.sql}) IS NOT NULL ORDER BY ${def.date} DESC NULLS LAST, o.id LIMIT ${DRAW_CAP}`)).rows
      .sort((a, b) => String(a.grp ?? '').localeCompare(String(b.grp ?? '')) || (a.date == null ? 1 : b.date == null ? -1 : String(a.date).localeCompare(String(b.date))) || String(a.id).localeCompare(String(b.id)));
    // At most DRAW_CAP marks are drawn — the newest; every item with a value is counted without the cap and served.
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n ${baseSql(def, mode)}${c.where ? ` AND (${c.where})` : ''} AND (${v.sql}) IS NOT NULL`)).rows[0]!.n;
    const cap = capNote(rows.length, total, 'Items with a value');
    const gcb = codebookOf(g) ?? {}, scb = s ? codebookOf(s) ?? {} : {};
    const jcb = codebookOf(def.fields.find((f) => f.key === 'jurisdiction') ?? { key: '', label: '', sql: '', kind: 'text' }) ?? {};
    const groups = [...Object.keys(gcb).filter((k) => rows.some((r) => r.grp === k)), ...[...new Set(rows.map((r) => r.grp ?? 'not_stated'))].filter((k) => !(k in gcb)).sort()];
    const present = new Set(rows.map((r) => r.ser ?? 'not_stated'));
    return { ...head, ...(cap ? { note: [head.note, cap].filter(Boolean).join(' ') } : {}), items_total: total, drawn: rows.length, not_drawn: total - rows.length, draw_cap: DRAW_CAP,
      groups: groups.map((k) => ({ key: k, label: k === 'not_stated' ? 'Not stated' : gcb[k]?.label ?? k })),
      series: [...Object.keys(scb).filter((k) => present.has(k)), ...[...present].filter((k) => !(k in scb))].map((k) => ({ key: k, label: k === 'not_stated' ? 'Not stated' : scb[k]?.label ?? k })),
      points: rows.map((r) => ({ id: r.id, title: r.title, date: r.date, group: r.grp ?? 'not_stated', value: Number(r.val), series: r.ser ?? 'not_stated', place: r.place, place_label: r.place ? jcb[r.place]?.label ?? r.place : null, stated: r.stated })),
      outside_window: 0 };
  }
  if (c.kind === 'columns') {
    const rows = (await db.query<{ m: string; n: number }>(`SELECT left(${def.date}, 7) AS m, count(*)::int AS n ${baseSql(def, mode)} AND ${dated} GROUP BY 1`, [since, months.at(-1)])).rows;
    return { ...head, series: [{ key: 'all', label: def.label, points: months.map((m) => ({ month: m, n: rows.find((r) => r.m === m)?.n ?? 0 })) }], outside_window: outside };
  }
  const s = fieldOf(def, c.series!);
  const expr = c.kind === 'multiples' ? `unnest(${s.sql})` : s.sql;
  const rows = (await db.query<{ m: string; v: string | null; n: number }>(`SELECT m, v, count(*)::int AS n FROM (SELECT left(${def.date}, 7) AS m, ${expr} AS v ${baseSql(def, mode)} AND ${dated}) z GROUP BY 1, 2`, [since, months.at(-1)])).rows;
  const cb = codebookOf(s) ?? {};
  const present = new Set(rows.map((r) => r.v ?? 'not_stated'));
  const keys = [...Object.keys(cb).filter((k) => present.has(k)), ...[...present].filter((k) => !(k in cb)).sort()];
  return { ...head, series: keys.map((k) => ({ key: k, label: cb[k]?.label ?? (k === 'not_stated' ? 'Not stated' : k), points: months.map((m) => ({ month: m, n: rows.filter((r) => (r.v ?? 'not_stated') === k && r.m === m).reduce((a, r) => a + r.n, 0) })) })),
    outside_window: outside };
}

export async function indicators(db: Db, key: string, mode: Mode = 'public') {
  const prod = product(key) ?? bad('observatory', 'unknown observatory');
  const charts = [];
  for (const c of prod.charts) charts.push(await chartData(db, key, c, mode));
  return { observatory: key, mode, wording: 'draft' as const, note: 'Counts of what the trackers hold, by written rules (no AI). Not measures of importance, and never a ranking.', charts };
}

/** The headline figures of an observatory, each with its written rule ("findings at a glance"). */
export async function headlines(db: Db, key: string, mode: Mode = 'public') {
  const prod = product(key) ?? bad('observatory', 'unknown observatory');
  const out = [];
  for (const h of prod.headlines as HeadlineSpec[]) {
    const def = prod.trackers.find((t) => t.key === h.tracker) ?? bad('headline', `unknown tracker ${h.tracker}`);
    const base = `${baseSql(def, mode)}${h.scope ? ` AND (${h.scope})` : ''}`;
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n ${base}`)).rows[0]!.n;
    let item: Record<string, unknown> = { id: h.id, label: h.label, kind: h.kind, basis: h.basis, tracker: h.tracker, of: total, tile: h.tile !== false };
    const narrowed = h.where && h.kind !== 'share' ? `${base} AND (${h.where})` : base;
    if (h.kind === 'count') item.value = h.where ? (await db.query<{ n: number }>(`SELECT count(*)::int AS n ${narrowed}`)).rows[0]!.n : total;
    else if (h.kind === 'share') {
      // Two counts and one percentage by the platform's rounding rule (dates.ts sharePercent; methodology audit C6).
      const v = (await db.query<{ n: number }>(`SELECT count(*)::int AS n ${base} AND (${h.where})`)).rows[0]!.n;
      item = { ...item, value: v, ...sharePercent(v, total) };
    }
    else if (h.kind === 'distinct' || h.kind === 'top') {
      const f = fieldOf(def, h.field!);
      const ex = f.kind === 'enum_list' || f.kind === 'list' ? `unnest(${f.sql})` : f.sql;
      if (h.kind === 'distinct') {
        item.value = (await db.query<{ n: number }>(`SELECT count(DISTINCT v)::int AS n FROM (SELECT ${ex} AS v ${narrowed}) z WHERE v IS NOT NULL`)).rows[0]!.n;
        if (h.where) item = { ...item, of: (await db.query<{ n: number }>(`SELECT count(DISTINCT v)::int AS n FROM (SELECT ${ex} AS v ${base}) z WHERE v IS NOT NULL`)).rows[0]!.n, of_distinct: true };
      } else {
        const r = (await db.query<{ v: string; n: number }>(`SELECT v, count(*)::int AS n FROM (SELECT ${ex} AS v ${narrowed}) z WHERE v IS NOT NULL GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 1`)).rows[0];
        item = { ...item, value: r ? r.n : 0, text: r ? labelOf(f, r.v) : null };
      }
    } else if (h.kind === 'rising') {
      // Two counts per value: the last `months` full months before the current one, and the `months` before those.
      const f = fieldOf(def, h.field!);
      const n = h.months ?? 3;
      const w = monthWindow(2 * n + 1).slice(0, 2 * n);
      const rows = (await db.query<{ v: string; a: number; b: number }>(`SELECT v, count(*) FILTER (WHERE m >= $3 AND m <= $4)::int AS a, count(*) FILTER (WHERE m >= $1 AND m <= $2)::int AS b
          FROM (SELECT unnest(${f.sql}) AS v, left(${def.date}, 7) AS m ${narrowed} AND ${def.date} ~ '^\\d{4}-\\d{2}') z GROUP BY 1`, [w[0], w[n - 1], w[n], w[2 * n - 1]])).rows;
      // Too little history for the earlier period (e.g. a tracker that began collecting last month): no comparison is made.
      const recentAll = rows.reduce((x, r) => x + r.a, 0), beforeAll = rows.reduce((x, r) => x + r.b, 0);
      if (beforeAll < Math.max(10, recentAll / 4)) {
        out.push({ ...item, value: null, of: rows.length, periods: { recent: [w[n], w[2 * n - 1]], before: [w[0], w[n - 1]] }, values: [], text: null, insufficient: true,
          note: `Not enough history yet: the earlier period holds ${beforeAll} topic assignments against ${recentAll} in the later one (the tracker began collecting recently). The comparison is made once the earlier period is comparable.` });
        continue;
      }
      const up = rows.filter((r) => r.a > r.b && r.a >= 2).sort((x, y) => String(labelOf(f, x.v)).localeCompare(String(labelOf(f, y.v))));   // in name order: a list, not a ranking
      item = { ...item, value: up.length, of: rows.length, periods: { recent: [w[n], w[2 * n - 1]], before: [w[0], w[n - 1]] },
        values: up.slice(0, 8).map((r) => ({ value: r.v, label: labelOf(f, r.v), recent: r.a, before: r.b })), text: up.map((r) => labelOf(f, r.v)).join(', ') || null };
    } else if (h.kind === 'next') {
      const r = (await db.query<any>(`SELECT o.id, ${def.title} AS title, ${def.date} AS date, t.end_date ${base} AND ${fromTodaySql(`coalesce(t.end_date, ${def.date})`)} ORDER BY ${def.date}, o.id LIMIT 1`)).rows[0];
      item = { ...item, value: r ? 1 : 0, text: r?.title ?? null, date: r?.date ?? null, end_date: r?.end_date ?? null };
    }
    out.push(item);
  }
  return { observatory: key, mode, wording: 'draft' as const, lead_chart: prod.leadChart, rounding_rule: `DRAFT — ${SHARE_ROUNDING_RULE}`, headlines: out };
}

/** A linked view (view 'link'): the database's records counted by the tracker's filters — totals and facets, never the items. */
export async function trackerLinkSummary(db: Db, def: TrackerDef, p: Record<string, string | undefined>, mode: Mode = 'public') {
  const r = await trackerRows(db, def, { ...p, pageSize: '1', page: '1' }, mode);
  return { observatory: def.observatory, tracker: def.key, view: 'link' as const, mode, database: def.database ?? null, total: r.total, facets: r.facets,
    note: 'DRAFT — The items are records of a database: open it with the same filter. The observatory shows counts only.' };
}

/** Open data of a table tracker: every item (JSON or CSV) with the licence, the method and the citation (owner decision of
 *  1 Dec 2026: observatory trackers are also offered as open data). Published items only on the public API. */
export async function trackerOpenData(db: Db, def: TrackerDef, mode: Mode = 'public', filters: Record<string, string | undefined> = {}) {
  // filters (full explorer, 2 Dec 2026): q and the tracker's own filters, validated as on the list ("download what you
  // see"); without them, every item.
  const f = Object.fromEntries(Object.entries(filters).filter(([k, v]) => v && (k === 'q' || def.filters.some((x) => x.field === k))));
  for (const k of Object.keys(filters)) if (!['format', 'sort', 'page', 'pageSize'].includes(k) && !(k in f) && filters[k]) bad(k, 'not a filter of this tracker');
  const items: any[] = [];
  for (let page = 1; page <= 50; page++) {
    const r = await trackerRows(db, def, { ...f, pageSize: '100', page: String(page) }, mode);
    items.push(...r.items);
    if (items.length >= r.total) break;
  }
  return { observatory: def.observatory, tracker: def.key, label: def.label, scope: def.scopeText, inclusion: def.inclusion ?? [], notes: def.notes,
    fields: def.fields.map((x) => ({ key: x.key, label: x.label, kind: x.kind, note: x.note ?? null })), generated_at: new Date().toISOString(),
    ...(Object.keys(f).length ? { filters: f } : {}), items: items.map(({ empty: _e, ...it }) => it) };
}
/** CSV of a tracker's open data: the first line is the column header (machine-readable); the licence, method and citation
 *  travel in the HTTP Link header, the JSON envelope and the data package (coordinator decision, 1 Dec 2026). A cell that
 *  a spreadsheet would read as a formula (= + - @ tab CR) is prefixed with an apostrophe. */
export function openDataCsv(d: Awaited<ReturnType<typeof trackerOpenData>>) {
  const cell = (v: unknown) => {
    let x = v == null ? '' : Array.isArray(v) ? v.join('; ') : String(v);
    if (/^[=+\-@\t\r]/.test(x)) x = `'${x}`;
    return /[",\n\r]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x;
  };
  const cols = openDataColumns(d);
  const lines = [cols.map((c) => cell(c.name)).join(',')];
  for (const it of d.items) lines.push(cols.map((c) => cell(c.value(it))).join(','));
  return lines.join('\r\n') + '\r\n';
}
const FD_TYPE: Record<string, string> = { date: 'string', number: 'number', list: 'string', enum_list: 'string' };
/** The columns of a tracker's open data, each name once: the record's own (id, title, date, date basis, evidence class),
 *  then the tracker's fields; a field named like a record column (e.g. its date) is kept once, as the field. */
function openDataColumns(d: Awaited<ReturnType<typeof trackerOpenData>>) {
  const own = new Set(d.fields.map((f) => f.key));
  const base = [
    { name: 'id', type: 'string', description: 'The record\'s identifier.', value: (it: any) => it.id },
    { name: 'title', type: 'string', description: 'Title.', value: (it: any) => it.title },
    { name: 'date', type: 'string', description: 'The item\'s date (YYYY-MM-DD, or a shorter form when only the month or year is known).', value: (it: any) => it.date },
    { name: 'date_basis', type: 'string', description: 'What the date is (e.g. announcement, repository_created), when stated.', value: (it: any) => it.date_basis },
  ].filter((c) => !own.has(c.name));
  return [
    ...base,
    ...d.fields.map((f) => ({ name: f.key, type: FD_TYPE[f.kind] ?? 'string', title: f.label, description: [f.note, f.kind === 'list' || f.kind === 'enum_list' ? 'Several values separated by "; ".' : null].filter(Boolean).join(' ') || f.label, value: (it: any) => it.values[f.key] })),
    ...(own.has('evidence_class') ? [] : [{ name: 'evidence_class', type: 'string', description: 'The class of evidence of the item.', value: (it: any) => it.evidence_class }]),
  ];
}
/** A Frictionless Data Package (datapackage.json) describing the CSV: licence, method, citation, columns. */
export function openDataPackage(d: Awaited<ReturnType<typeof trackerOpenData>>, o: { slug: string; csvPath: string; methodPath: string; licence: { id: string; name: string | null; url: string | null } | null; citation: string | null }) {
  return {
    profile: 'tabular-data-package', name: `aipolicy-${o.slug}-${d.tracker}`.toLowerCase().replace(/[^a-z0-9._-]/g, '-'), title: `${d.label} — aipolicy observatory open data`,
    description: [d.scope, ...d.inclusion].filter(Boolean).join(' '), created: d.generated_at,
    licenses: o.licence ? [{ name: o.licence.id, title: o.licence.name ?? o.licence.id, ...(o.licence.url ? { path: o.licence.url } : {}) }] : [],
    sources: [{ title: 'Method (sources, inclusion rules, review)', path: o.methodPath }], ...(o.citation ? { citation: o.citation } : {}),
    resources: [{ name: d.tracker, path: o.csvPath, profile: 'tabular-data-resource', format: 'csv', mediatype: 'text/csv', encoding: 'utf-8',
      dialect: { delimiter: ',', lineTerminator: '\r\n', header: true }, schema: { fields: openDataColumns(d).map(({ value: _v, ...f }) => f), primaryKey: ['id'] } }],
  };
}
