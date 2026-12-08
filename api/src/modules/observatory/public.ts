// The public side of an observatory (M3.0): what the public API may read, built from the definition.
//
// THE PUBLICATION RULE: every statement here reads records through the alias `o` with `o.state = 'published'` (PUB,
// part of every WHERE clause). A candidate, a record in review, a rejected or unpublished one does not exist for the
// public: not in a list, a count, a facet, an export, and not by its id. Internal columns (notes, review note, origin,
// who created it, editor-only fields) are never selected into a public shape: publicRecord lists what is returned.
// Related records are shown only when the link is confirmed by a person AND the related record is itself public.
import ExcelJS from 'exceljs';
import type { Db } from '../../db.js';
import { isPublicField, publicNameOf, specificFields } from './registry.js';
import { dropHiddenColumns, fieldVisibility, type Visibility } from '../publishing/field-visibility.js';
import type { FieldDef, ObservatoryDef, VocabMap } from './types.js';
import { relatedRecords } from '../intelligence/related.js';
import { publicFieldProvenance } from '../research-data/field-provenance.js';

export const PUB = `o.state = 'published'`;
const names = new Intl.DisplayNames(['en'], { type: 'region' });
export const countryName = (c: string | null | undefined) => (!c ? null : c === 'EU' ? 'European Union' : c === 'INT' ? 'International' : (() => { try { return names.of(c) ?? c; } catch { return c; } })());
const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
const likeOf = (q: string) => `%${q.replace(/[%_\\]/g, (m) => '\\' + m)}%`;
export const labelOf = (m: VocabMap | undefined, v: unknown) => (v == null ? null : m?.[String(v)]?.label ?? String(v));
export const vocabList = (m: VocabMap) => Object.entries(m).map(([code, e]) => ({ code, label: e.label, definition: e.definition ?? null }));
/** A text cell that cannot be read as a formula by a spreadsheet (CSV and Excel). */
export const safeCell = (v: unknown) => { if (v == null) return ''; const s = String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' '); return /^\s*[=+\-@]/.test(s) && !/^\s*[+-]?[\d.,]+\s*$/.test(s) ? `'${s}` : s; };

export const publicFields = (d: ObservatoryDef) => d.fields.filter(isPublicField);
/** Whether the record's main date is public as its `date` and `year`. An observatory whose main date is a date of our
 *  own work (the day a status was last confirmed) keeps it internal, for ordering only: it is not the date of the thing
 *  recorded, and is never shown, exported, counted by year or offered as a year filter. */
const datePublic = (d: ObservatoryDef) => publicFields(d).some((f) => f.name === 'date_key');
/** The completeness rule of the observatory (modules/publishing/field-visibility.ts): what its public surfaces show. */
export const visibilityOf = (db: Db, d: ObservatoryDef) => fieldVisibility(db, d.dataset, 'records');
/** The public fields a surface shows: 'data' (records, lists, facets, downloads) or 'structure' (meta, codebook, dictionary). */
export const shownFields = (d: ObservatoryDef, v: Visibility | null | undefined, use: 'data' | 'structure' = 'data') =>
  publicFields(d).filter((f) => !v || (use === 'data' ? v.shows(publicNameOf(f)) : v.lists(publicNameOf(f))));
const filterFields = (d: ObservatoryDef, v?: Visibility | null) => shownFields(d, v).filter((f) => f.filter && f.kind === 'enum');
const facetFields = (d: ObservatoryDef, v?: Visibility | null) => shownFields(d, v).filter((f) => f.facet && f.kind === 'enum');
const col = (f: FieldDef) => (f.table === 'common' ? `o."${f.name}"` : `x."${f.name}"`);

type Query = Record<string, string | undefined>;
const listOf = (s: string | undefined, re: RegExp, max = 30) => (s ? [...new Set(s.split(',').map((x) => x.trim()).filter((x) => re.test(x)))].slice(0, max) : []);

/** Unknown filter values are an error, not silently ignored (a typo must not look like "no filter"). */
export function invalidQuery(d: ObservatoryDef, q: Query): string | null {
  for (const f of filterFields(d)) for (const v of (q[f.name] ?? '').split(',').map((x) => x.trim()).filter(Boolean)) if (!(v in f.vocab!)) return f.name;
  for (const k of ['year_from', 'year_to']) if (q[k] && !/^\d{4}$/.test(q[k]!)) return k;
  if (q.country && !q.country.split(',').every((x) => /^[A-Za-z]{2,3}$/.test(x.trim()))) return 'country';
  if (q.sort && !sortsOf(d)[q.sort.replace(/^-/, '')]) return 'sort';
  for (const f of d.queryFilters ?? []) {
    const vals = (q[f.name] ?? '').split(f.list ? ',' : '\u0000').map((x) => x.trim()).filter(Boolean);
    if (vals.length > 30 || vals.some((v) => v.length > 200 || !f.pattern.test(v))) return f.name;
  }
  return null;
}
export function sortsOf(d: ObservatoryDef): Record<string, string> {
  return { date: 'o.date_key', title: 'lower(o.title)', country: 'o.country', published: 'o.first_published_at', ...(d.sorts ?? {}) };
}
/** `v`: a filter on a field the public does not see is ignored (it would reveal the hidden values through the counts). */
export function buildWhere(d: ObservatoryDef, q: Query, skip?: string, v?: Visibility | null) {
  const where = [PUB, `o.dataset = '${d.dataset}'`], params: unknown[] = [];
  const p = (v: unknown) => { params.push(v); return `$${params.length}`; };
  const text = q.q?.trim().slice(0, 120);
  if (text && text.length >= 2) {
    const like = p(likeOf(text));
    where.push(`(aip_fold(o.title) ILIKE aip_fold(${like}) OR aip_fold(o.summary) ILIKE aip_fold(${like}) OR aip_fold(o.search_text) ILIKE aip_fold(${like}) OR o.id = upper(${p(text)}))`);
  }
  const countries = listOf(q.country?.toUpperCase(), /^[A-Z]{2,3}$/);
  if (countries.length && skip !== 'country') where.push(`(o.country = ANY(${p(countries)}::text[]) OR o.other_countries && $${params.length}::text[])`);
  for (const f of filterFields(d, v)) {
    const vals = listOf(q[f.name], /^[a-z_]{2,60}$/).filter((v) => v in f.vocab!);
    if (vals.length && skip !== f.name) where.push(`${col(f)} = ANY(${p(vals)}::text[])`);
  }
  if (datePublic(d) && q.year_from && /^\d{4}$/.test(q.year_from)) where.push(`o.year >= ${p(Number(q.year_from))}`);
  if (datePublic(d) && q.year_to && /^\d{4}$/.test(q.year_to)) where.push(`o.year <= ${p(Number(q.year_to))}`);
  for (const f of d.queryFilters ?? []) {
    if (skip === f.name) continue;
    const vals = (q[f.name] ?? '').split(f.list ? ',' : '\u0000').map((x) => x.trim()).filter((x) => x && x.length <= 200 && f.pattern.test(x)).slice(0, 30);
    if (vals.length) where.push(`(${vals.map((x) => f.sql(p(x))).join(' OR ')})`);
  }
  return { where: where.join(' AND '), params };
}
const FROM = (d: ObservatoryDef) => `obs_records o JOIN ${d.recordType} x ON x.id = o.id`;

/** The short public shape of a record in a list. */
export function listItem(d: ObservatoryDef, r: any, v?: Visibility | null) {
  const out: Record<string, unknown> = { id: r.id, title: r.title, country: r.country, country_name: countryName(r.country), ...(datePublic(d) ? { date: r.date_key, year: r.year } : {}), ...(!v || v.shows('summary') ? { summary: r.summary } : {}) };
  for (const f of shownFields(d, v).filter((x) => x.table === 'specific' && (x.kind === 'enum' || x.filter || x.name.endsWith('_name') || x.kind === 'number' || x.kind === 'currency' || x.kind === 'date'))) {
    out[f.name] = f.kind === 'number' && r[f.name] != null ? Number(r[f.name]) : r[f.name] ?? null;
    if (f.kind === 'enum') out[`${f.name}_label`] = labelOf(f.vocab, r[f.name]);
  }
  out.published_at = iso(r.first_published_at);
  return out;
}

export async function listPublic(db: Db, d: ObservatoryDef, q: Query) {
  const pageSize = Math.min(100, Math.max(1, Number(q.pageSize) || 25));
  const v = await visibilityOf(db, d);
  const b = buildWhere(d, q, undefined, v);
  const total = Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${FROM(d)} WHERE ${b.where}`, b.params)).rows[0]!.n);
  const page = Math.min(Math.max(1, Number(q.page) || 1), Math.max(1, Math.ceil(total / pageSize)));
  const sortKey = (q.sort ?? '-date').replace(/^-/, ''), desc = (q.sort ?? '-date').startsWith('-');
  const order = `${sortsOf(d)[sortKey] ?? 'o.date_key'} ${desc ? 'DESC' : 'ASC'} NULLS LAST, o.id`;
  const rows = (await db.query<any>(`SELECT o.*, x.* FROM ${FROM(d)} WHERE ${b.where} ORDER BY ${order} LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`, b.params)).rows;
  // Facets: each counted without its own filter, so a reader sees what the other values would give.
  const facets: Record<string, { code: string; label: string; n: number }[]> = {};
  for (const f of facetFields(d, v)) {
    const fb = buildWhere(d, q, f.name, v);
    const counts = (await db.query<any>(`SELECT ${col(f)} AS code, count(*)::int AS n FROM ${FROM(d)} WHERE ${fb.where} AND ${col(f)} IS NOT NULL GROUP BY 1`, fb.params)).rows;
    facets[f.name] = Object.keys(f.vocab!).map((code) => ({ code, label: f.vocab![code]!.label, n: counts.find((c) => c.code === code)?.n ?? 0 }));
  }
  const cb = buildWhere(d, q, 'country', v);
  facets.country = (await db.query<any>(`SELECT o.country AS code, count(*)::int AS n FROM ${FROM(d)} WHERE ${cb.where} AND o.country IS NOT NULL GROUP BY 1 ORDER BY 2 DESC, 1`, cb.params)).rows
    .map((r) => ({ code: r.code, label: countryName(r.code) ?? r.code, n: r.n }));
  if (datePublic(d)) facets.year = (await db.query<any>(`SELECT o.year::text AS code, count(*)::int AS n FROM ${FROM(d)} WHERE ${b.where} AND o.year IS NOT NULL GROUP BY 1 ORDER BY 1`, b.params)).rows.map((r) => ({ ...r, label: r.code }));
  return { total, page, pageSize, pages: Math.ceil(total / pageSize), items: rows.map((r) => listItem(d, r, v)), facets };
}

/**
 * Aggregates for the database page's charts (GET /stats, Dec 2026): counts of PUBLISHED records only, with the same
 * filters as /records (so the charts and the list always agree). Counts, never a score or a ranking:
 *   * total, distinct jurisdictions (main or other: the country filter's rule; countries_main = main only), the span of
 *     the public main date (when the date is public at all);
 *   * per facet field (enum, shown by the completeness rule): every vocabulary value in its fixed order with its count;
 *   * by_year: per year of the public main date, the count and the split by every facet field (no year when the
 *     dataset's main date is a date of our own work — it is never counted by year, see datePublic);
 *   * by_country: per country, the count and the split by every facet field;
 *   * amounts (a number field with a currency field beside it, e.g. sanction_amount / sanction_currency): per year and
 *     currency the number of records and the sum, currencies never converted or added together;
 *   * cells: the grouped counts behind all of the above, so the page can cross two fields without another request.
 */
export async function statsPublic(db: Db, d: ObservatoryDef, q: Query) {
  const v = await visibilityOf(db, d);
  const b = buildWhere(d, q, undefined, v);
  const ff = facetFields(d, v);
  const dated = datePublic(d);
  const cols = [`o.country AS country`, ...(dated ? [`o.year AS year`] : []), ...ff.map((f, i) => `${col(f)} AS f${i}`)];
  const rows = (await db.query<any>(`SELECT ${cols.join(', ')}, count(*)::int AS n FROM ${FROM(d)} WHERE ${b.where} GROUP BY ${cols.map((_, i) => i + 1).join(', ')}`, b.params)).rows;
  const span = dated ? (await db.query<any>(`SELECT min(o.date_key)::text AS lo, max(o.date_key)::text AS hi, count(*) FILTER (WHERE o.date_key IS NULL)::int AS undated FROM ${FROM(d)} WHERE ${b.where}`, b.params)).rows[0] : null;
  const split = () => Object.fromEntries(ff.map((f) => [f.name, {} as Record<string, number>]));
  const add = (o: Record<string, Record<string, number>>, r: any) => ff.forEach((f, i) => { const k = r[`f${i}`] ?? 'not_recorded'; o[f.name]![k] = (o[f.name]![k] ?? 0) + r.n; });
  const years = new Map<number, { year: number; n: number; by: Record<string, Record<string, number>> }>();
  const countries = new Map<string, { code: string; label: string; n: number; by: Record<string, Record<string, number>> }>();
  const facetsOut: Record<string, Record<string, number>> = split();
  let total = 0;
  for (const r of rows) {
    total += r.n; add(facetsOut, r);
    if (dated && r.year != null) { const y = years.get(r.year) ?? years.set(r.year, { year: Number(r.year), n: 0, by: split() }).get(r.year)!; y.n += r.n; add(y.by, r); }
    if (r.country) { const c = countries.get(r.country) ?? countries.set(r.country, { code: r.country, label: countryName(r.country) ?? r.country, n: 0, by: split() }).get(r.country)!; c.n += r.n; add(c.by, r); }
  }
  // Amounts: a public number field paired with a public currency field (the only pairing today: Enforcement's sanction).
  const shown = shownFields(d, v);
  const cur = shown.find((f) => f.kind === 'currency' && f.table === 'specific');
  const amt = cur ? shown.find((f) => f.kind === 'number' && f.table === 'specific' && f.name.replace(/_amount$/, '') === cur.name.replace(/_currency$/, '')) : undefined;
  const amounts = cur && amt ? (await db.query<any>(`SELECT ${dated ? 'o.year' : 'NULL::int'} AS year, x."${cur.name}" AS currency, count(*)::int AS n, sum(x."${amt.name}")::float8 AS sum, max(x."${amt.name}")::float8 AS max
      FROM ${FROM(d)} WHERE ${b.where} AND x."${amt.name}" IS NOT NULL AND x."${cur.name}" IS NOT NULL GROUP BY 1, 2 ORDER BY 2, 1`, b.params)).rows
    .map((r) => ({ year: r.year == null ? null : Number(r.year), currency: r.currency, n: r.n, sum: Number(r.sum), max: Number(r.max) })) : null;
  // ONE RULE for "jurisdictions" (methodology audit C1, 1 Dec 2026): a record counts for its main jurisdiction AND for every
  // other jurisdiction it names — the rule the country filter (buildWhere), Compare and Trends use. So every jurisdiction
  // counted here returns at least one record when chosen in the filter. `countries_main` is the number of distinct main
  // jurisdictions (what the map and by_country show: they place each record once, under its main jurisdiction).
  const named = (await db.query<{ n: number }>(`SELECT count(DISTINCT c)::int AS n FROM (SELECT unnest(array_remove(ARRAY[o.country], NULL) || coalesce(o.other_countries, '{}')) AS c
      FROM ${FROM(d)} WHERE ${b.where}) z WHERE c IS NOT NULL`, b.params)).rows[0]!.n;
  return {
    dataset: d.dataset, total, countries: named, countries_main: countries.size,
    countries_rule: 'A record counts for its main jurisdiction and for every other jurisdiction it names (the rule of the country filter).',
    date: dated ? { from: span?.lo ?? null, to: span?.hi ?? null, undated: span?.undated ?? 0 } : null,
    fields: ff.map((f) => ({ name: f.name, label: f.label, values: Object.keys(f.vocab!).map((code) => ({ code, label: f.vocab![code]!.label, n: facetsOut[f.name]![code] ?? 0 })),
      not_recorded: facetsOut[f.name]!.not_recorded ?? 0 })),
    by_year: [...years.values()].sort((a, b) => a.year - b.year),
    by_country: [...countries.values()].sort((a, b) => b.n - a.n || a.code.localeCompare(b.code)),
    amounts: amounts ? { field: amt!.name, currency_field: cur!.name, label: amt!.label, items: amounts } : null,
    // The grouped counts themselves (country, year, every facet field): any cross-tabulation the page draws is a sum of these.
    cells: rows.map((r) => ({ country: r.country ?? null, ...(dated ? { year: r.year == null ? null : Number(r.year) } : {}), ...Object.fromEntries(ff.map((f, i) => [f.name, r[`f${i}`] ?? null])), n: r.n })),
  };
}

/** One record exactly as the public gets it; null unless it is published (`preview`: the admin's "preview as public" only). */
export async function publicRecord(db: Db, d: ObservatoryDef, rawId: string, o: { preview?: boolean } = {}) {
  const id = rawId.toUpperCase();
  if (!new RegExp(`^${d.prefix}-[0-9A-F]{8,12}$`).test(id)) return null;
  const r = (await db.query<any>(`SELECT o.*, x.* FROM ${FROM(d)} WHERE o.id = $1 AND o.dataset = $2 AND (${PUB} OR $3::boolean)`, [id, d.dataset, !!o.preview])).rows[0];
  if (!r) return null;
  const sources = (await db.query<any>(`SELECT s.url, s.title, s.publisher, s.source_type, s.role, s.date, s.language, s.quote, s.supports, s.ok, s.last_checked, ${SOURCE_LICENCE_SQL} AS licence
    FROM obs_sources s LEFT JOIN src_sources src ON src.id = s.source_id WHERE s.record_id = $1 ORDER BY s.position, s.id`, [id])).rows;
  const events = (await db.query<any>(`SELECT date, event_type, description, source_index FROM obs_events WHERE record_id = $1 ORDER BY position, id`, [id])).rows;
  // Confirmed links only, in both directions, to public records only (modules/intelligence/related.ts, Phase 5): a record
  // shows the records it links to and the records of other observatories that link to it.
  const related = (await relatedRecords(db, 'obs_records', id, { selfMustBePublic: !o.preview })).links;
  const changes = (await db.query<any>(`SELECT change, date, note FROM obs_changes WHERE record_id = $1 ORDER BY id DESC`, [id])).rows;
  const fields: Record<string, unknown> = {}, labels: Record<string, unknown> = {}, definitions: Record<string, unknown> = {};
  const v = await visibilityOf(db, d);
  for (const f of shownFields(d, v).filter((x) => x.table === 'specific')) {
    if (f.kind === 'entity') continue;   // entity ids are internal until the entity layer is public (Phase 5); the names are public fields
    fields[f.name] = f.kind === 'number' && r[f.name] != null ? Number(r[f.name]) : r[f.name] ?? (f.kind === 'list' || f.kind === 'countries' ? [] : null);
    if (f.kind === 'enum') { labels[f.name] = labelOf(f.vocab, r[f.name]); definitions[f.name] = r[f.name] ? f.vocab?.[r[f.name]]?.definition ?? null : null; }
  }
  return {
    id: r.id, dataset: d.dataset, title: r.title, ...(v.shows('summary') ? { summary: r.summary } : {}), country: r.country, country_name: countryName(r.country),
    other_countries: (r.other_countries ?? []).map((c: string) => ({ code: c, name: countryName(c) })), jurisdiction: r.jurisdiction, ...(datePublic(d) ? { date: r.date_key, year: r.year } : {}),
    ...fields, labels, definitions,
    sources: sources.map((s, i) => ({ index: i, url: s.url, title: s.title, publisher: s.publisher, type: s.source_type, type_label: labelOf(d.sourceTypes, s.source_type), role: s.role, date: s.date,
      language: s.language, quote: s.quote, supports: s.supports, licence: s.licence, link_ok: s.ok, last_checked: iso(s.last_checked), official: d.officialSourceTypes.includes(s.source_type) })),
    events: events.map((e) => ({ date: e.date, type: e.event_type, type_label: labelOf(d.eventTypes, e.event_type), description: e.description, source: e.source_index })),
    related: related.map((x) => ({ type: x.record.type, id: x.record.id, relation: x.relation, direction: x.direction, relation_label: x.relation_label, dataset: x.record.dataset, title: x.record.title, url: x.record.url })),
    published_at: iso(r.first_published_at), updated_at: iso(r.public_updated_at ?? r.published_at), last_checked: iso(r.last_checked_at),
    changes: changes.map((c) => ({ change: c.change, date: iso(c.date), note: c.note })),
    record_version: r.record_version,
    // Track B1 (migration 388): the evidence of every backfilled field (quotation, source, archived copy, check result,
    // the proxy note where the official site could not be opened automatically; not yet reviewed by a person).
    // a backfilled date of the instrument is stored as an event ("event.<type>", shown with the events)
    field_provenance: await publicFieldProvenance(db, d.recordType, id, {
      shows: (f) => (f.startsWith('event.') ? !!d.eventTypes?.[f.slice(6)] : v.shows(f) && d.fields.some((x) => x.name === f && isPublicField(x))),
      labels: { ...Object.fromEntries(d.fields.map((f) => [f.name, f.label])), ...Object.fromEntries(Object.entries(d.eventTypes ?? {}).map(([k, x]) => [`event.${k}`, `Date: ${x.label}`])) } }),
  };
}

/** Field labels and vocabularies for /meta and the codebook. */
/** `v`: the completeness rule (structure use); the admin passes none and sees every public field. */
export function metaOf(d: ObservatoryDef, v?: Visibility | null) {
  return {
    dataset: d.dataset, label: d.label, plural: d.plural, id_prefix: `${d.prefix}-`,
    fields: [{ name: 'id', label: 'Identifier', kind: 'text' }, ...shownFields(d, v, 'structure').filter((f) => f.kind !== 'entity').map((f) => ({ name: f.name, label: f.label, kind: f.kind, help: f.help ?? null, filter: !!f.filter, facet: !!f.facet }))],
    enums: Object.fromEntries(shownFields(d, v, 'structure').filter((f) => f.vocab).map((f) => [f.name, vocabList(f.vocab!)])),
    source_types: vocabList(d.sourceTypes), event_types: d.eventTypes ? vocabList(d.eventTypes) : [],
    official_source_types: d.officialSourceTypes, sorts: Object.keys(sortsOf(d)),
  };
}

// ------------------------------------------------------------------ exports (behind the reader-account gate in app.ts)
export const exportFields = (d: ObservatoryDef) => publicFields(d).filter((f) => f.kind !== 'entity' && f.export !== false);
/** The licence of a source's content as the registry records it (owner decision of 18 Nov 2026: third-party content
 *  keeps its source's terms; a publisher that states none is shown as such, never as open). SQL over `src` (src_sources). */
export const SOURCE_LICENCE_SQL = `coalesce(src.licence, CASE WHEN src.terms_note ILIKE 'Licence not stated by the publisher%' OR src.terms_note ILIKE 'No licence stated%' THEN 'licence not stated by the publisher' END, 'the source''s own terms')`;
/** A short quotation of a third-party text for exports (FieldDef.exportQuote): at most `max` characters, cut at the last
 *  word boundary and marked with "…"; shorter texts unchanged. */
export function shortQuote(v: unknown, max: number): string | null {
  if (v == null || v === '') return null;
  const s = String(v).replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 2), at = cut.search(/\s\S*$/);
  return `${(at > max / 2 ? cut.slice(0, at) : cut).replace(/[\s,;:.–—-]+$/, '')} …`;
}
/** `use`: 'data' for a download (columns no reader may see are left out), 'structure' for the data dictionary. */
export async function exportRows(db: Db, d: ObservatoryDef, where: string, params: unknown[], recordUrl: (id: string) => string | null = () => null, ownLicence: string | null = null, use: 'data' | 'structure' = 'data') {
  if (!where.includes(PUB)) throw new Error('exportRows: the published condition is missing');
  const rows = (await db.query<any>(`SELECT o.*, x.*, (SELECT count(*)::int FROM obs_sources s WHERE s.record_id = o.id) AS sources_count,
      (SELECT s.url FROM obs_sources s WHERE s.record_id = o.id AND s.source_type = ANY($${params.length + 1}::text[]) ORDER BY s.position LIMIT 1) AS official_source_url,
      (SELECT string_agg(DISTINCT ${SOURCE_LICENCE_SQL}, '; ') FROM obs_sources s LEFT JOIN src_sources src ON src.id = s.source_id WHERE s.record_id = o.id) AS source_licence
    FROM ${FROM(d)} WHERE ${where} ORDER BY o.country, o.date_key, o.id`, [...params, d.officialSourceTypes])).rows;
  const fields = exportFields(d).filter((f) => f.table === 'specific');
  // Per record, two licences: aipolicy's own work (CC BY 4.0) and the content of its sources (their own terms).
  const dated = datePublic(d) ? ['date'] : [];
  const head = ['id', 'title', 'summary', 'country', ...dated, ...fields.map((f) => f.name), 'sources_count', 'official_source_url', 'licence', 'source_licence', 'published_at', 'updated_at', 'url'];
  const labels = ['Identifier', 'Title', 'Summary', 'Country', ...dated.map(() => 'Date'), ...fields.map((f) => f.label), 'Number of sources', 'Official source', 'Licence of aipolicy\'s work', 'Licence of the source content', 'Published', 'Last updated', 'Record page'];
  const data = rows.map((r) => [r.id, r.title, r.summary, r.country, ...dated.map(() => r.date_key), ...fields.map((f) => (f.kind === 'enum' ? labelOf(f.vocab, r[f.name]) : Array.isArray(r[f.name]) ? r[f.name].join('; ') : f.kind === 'number' && r[f.name] != null ? Number(r[f.name]) : f.exportQuote ? shortQuote(r[f.name], f.exportQuote) : r[f.name] ?? null)),
    r.sources_count, r.official_source_url, ownLicence, r.source_licence ?? null, iso(r.first_published_at)?.slice(0, 10) ?? null, iso(r.public_updated_at ?? r.published_at)?.slice(0, 10) ?? null, recordUrl(r.id)]);
  // The completeness rule: a download leaves out the columns the public does not see; the dictionary lists the structure.
  const v = await visibilityOf(db, d);
  if (use === 'structure') { const keep = head.map((h, i) => (v.lists(h) ? i : -1)).filter((i) => i >= 0); return { head: keep.map((i) => head[i]!), labels: keep.map((i) => labels[i]!), data: data.map((x) => keep.map((i) => x[i])) }; }
  return dropHiddenColumns(v, { head, labels, data });
}
export function csvOf(t: { labels: string[]; data: unknown[][] }) {
  const c = (v: unknown) => { const x = safeCell(v); return /[",\n\r]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; };
  return '﻿' + [t.labels.map(c).join(','), ...t.data.map((r) => r.map(c).join(','))].join('\r\n') + '\r\n';
}
export async function workbookOf(d: ObservatoryDef, t: { head: string[]; labels: string[]; data: unknown[][] }, about: string[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = `aipolicy: ${d.plural}`;
  const rm = wb.addWorksheet('Read me');
  rm.getColumn(1).width = 120;
  for (const line of about) rm.addRow([safeCell(line)]).alignment = { wrapText: true, vertical: 'top' };
  const ws = wb.addWorksheet('Records', { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = t.labels.map((h) => ({ header: h, width: Math.max(12, Math.min(60, h.length + 6)) }));
  ws.getRow(1).font = { bold: true };
  for (const r of t.data) ws.addRow(r.map((v) => (typeof v === 'number' ? v : safeCell(v))));
  if (t.data.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: t.labels.length } };
  const cb = wb.addWorksheet('Codebook');
  cb.columns = [{ header: 'Field', width: 30 }, { header: 'Code', width: 28 }, { header: 'Label', width: 40 }, { header: 'Definition', width: 100 }];
  for (const f of publicFields(d).filter((x) => x.vocab && t.head.includes(publicNameOf(x)))) for (const [code, e] of Object.entries(f.vocab!)) cb.addRow([f.label, code, e.label, safeCell(e.definition ?? '')]);
  for (const [code, e] of Object.entries(d.sourceTypes)) cb.addRow(['Source type', code, e.label, safeCell(e.definition ?? '')]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}
export { specificFields };
