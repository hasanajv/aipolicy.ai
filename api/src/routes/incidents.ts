// Public API of the AI Incident Map (/v1/incidents), a database of the Bias Registry arm. Read-only.
// Contract: docs/INCIDENT-MAP.md.
//
// THE PUBLICATION RULE: every statement in this file reads cases through the alias `c` with `c.state = 'published'`
// (the constant PUB below, part of every WHERE clause). A case that is a candidate, in review, rejected or
// unpublished does not exist for this API: not in a list, a count, a facet, the map, the timeline, the changes, a
// download, and not by its id (404). Internal fields (the collector's confidence, the note for the reviewer, the
// editors' notes, who edited what) are never selected into a response: the shapes below list what is returned.
import { publicFieldProvenance } from '../modules/research-data/field-provenance.js';
import { IM_LABELS } from '../incidents/backfill.js';
import { Hono } from 'hono';
import type { Deps, Env } from '../app.js';
import type { Db } from '../db.js';
import { hit } from '../ratelimit.js';
import { monthlySettings, nextScheduled } from '../intel/monthly.js';
import { guardFormula } from '../algorithms/merge.js';
import { SECTORS, SYSTEM_TYPES, AI_INVOLVED, DEPLOYER_TYPES, HARM_TYPES, PROTECTED_GROUNDS, LEGAL_STATUSES, EVIDENCE_GRADES, SOURCE_TYPES, RELATED_KINDS, CHANGE_TYPES, STATUS_GROUPS, PUBLIC_ENUMS, OFFICIAL_SOURCE_TYPES,
  FIELD_LABELS, METHODOLOGY, CODEBOOK, countryName, enumList, labelOf, positionRequired, sanctionCounts, type EnumMap, type StatusGroupCode } from '../incidents/constants.js';
import { PUBLISHED, dataAsOf, iso, shapeRow } from '../incidents/store.js';
import { ISO_DATE } from '../incidents/validate.js';
import { buildWorkbook, exportColumns, exportRows, workbookName } from '../incidents/workbook.js';
import { publicBrief } from '../incidents/brief-fields.js';
import { publicVerification } from '../modules/evidence/verification.js';
import { datasetName, datasetTerms, licenceLink } from '../modules/publishing/datasets.js';
import { exportFilters, rPackage, zipResponseHeaders } from '../modules/publishing/r-package.js';
import { fieldsFor } from './dictionary.js';
import { computeVisibility, omitHidden, type Visibility } from '../modules/publishing/field-visibility.js';
import { INCIDENT_FIELDS } from '../incidents/public-fields.js';

/** The completeness rule of the Incident Map (modules/publishing/field-visibility.ts, incidents/public-fields.ts). */
export const incidentVisibility = (db: Db) => computeVisibility(db, INCIDENT_FIELDS);

const PUB = PUBLISHED;
const PAGE = 25, PAGE_MAX = 100;
/** The most items one /timeline answer carries (events=all has one item per timeline event of every published case). */
const TIMELINE_MAX = 5000;
const likeOf = (q: string) => `%${q.replace(/[%_\\]/g, (m) => '\\' + m)}%`;
const tsQuery = (q: string) => q.replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/).filter((w) => w.length > 1).slice(0, 10).map((w) => `${w}:*`).join(' & ') || null;
const csvCell = (v: unknown) => { const x = guardFormula(v == null ? '' : String(v)); return /[",\n\r]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; };
const list = (s: string | undefined, re: RegExp, max = 30) => (s ? [...new Set(s.split(',').map((x) => x.trim()).filter((x) => re.test(x)))].slice(0, max) : []);
const CODE = /^[a-z_]{2,50}$/;
const GROUP_LABELS: EnumMap = Object.fromEntries(STATUS_GROUPS.map((g) => [g.code, { label: g.label, definition: g.definition }]));
/** One count per status group, in the order of STATUS_GROUPS (the codes are constants of this code base, never request text). */
const GROUP_COUNTS = STATUS_GROUPS.map((g) => `count(*) FILTER (WHERE c.status_group = '${g.code}')::int AS ${g.code}`).join(', ');
const groupCounts = (r: any) => Object.fromEntries(STATUS_GROUPS.map((g) => [g.code, r[g.code] as number])) as Record<StatusGroupCode, number>;
/** A sanction is listed only for a case that is not in the group "not upheld": an annulled fine is not a sanction. */
const SANCTION = `c.sanction_amount IS NOT NULL AND c.status_group IS DISTINCT FROM 'not_upheld'`;

// ---------------------------------------------------------------- filters of /cases and /export.csv
/** Request parameter → column and the codes it accepts. One code, or several separated by commas. */
export const ENUM_FILTERS: Record<string, { col: string; labels: EnumMap; array?: boolean }> = {
  sector: { col: 'c.sector', labels: SECTORS }, system_type: { col: 'c.system_type', labels: SYSTEM_TYPES }, harm: { col: 'c.harm_types', labels: HARM_TYPES, array: true },
  grounds: { col: 'c.protected_grounds', labels: PROTECTED_GROUNDS, array: true }, status: { col: 'c.legal_status', labels: LEGAL_STATUSES }, status_group: { col: 'c.status_group', labels: GROUP_LABELS },
  deployer_type: { col: 'c.deployer_type', labels: DEPLOYER_TYPES }, ai: { col: 'c.ai_involved', labels: AI_INVOLVED },
};
/** The public field each filter reads (a filter on a field the public does not see is ignored, and has no facet). */
const FILTER_FIELD: Record<string, string> = { sector: 'sector', system_type: 'system_type', harm: 'harm_types', grounds: 'protected_grounds', status: 'legal_status', status_group: 'legal_status',
  deployer_type: 'deployer_type', ai: 'ai_involved', grade: 'evidence_grade' };
/** `country` sorts by the country NAME that is shown, not by its code: COUNTRY_ORDER is replaced by the position of the code in the list of codes ordered by name. */
const COUNTRY_ORDER = '/*country-by-name*/';
export const SORTS: Record<string, string> = { date: 'c.date_key', start: 'c.date_start', title: 'lower(c.title)', country: COUNTRY_ORDER, sector: 'c.sector', status: 'c.legal_status', grade: 'c.evidence_grade', deployer: 'lower(c.deployer)',
  published: 'c.first_published_at' };

type Query = Record<string, string | undefined>;
interface Built { where: string; params: unknown[]; ts: number | null }
function build(q: Query, skip?: string, v?: Visibility | null): Built {
  const where: string[] = [PUB], params: unknown[] = [];
  const p = (v: unknown) => { params.push(v); return `$${params.length}`; };
  let ts: number | null = null;
  const text = q.q?.trim().slice(0, 120);
  if (text && text.length >= 2) {
    const like = p(likeOf(text));
    const words = tsQuery(text);
    // Accent-insensitive: both sides go through aip_fold (migration 037), so "sao paulo" finds "São Paulo".
    const or = [`aip_fold(c.title) ILIKE aip_fold(${like})`, `aip_fold(c.deployer) ILIKE aip_fold(${like})`, `aip_fold(c.case_name) ILIKE aip_fold(${like})`, `aip_fold(c.system_name) ILIKE aip_fold(${like})`,
      `aip_fold(c.place) ILIKE aip_fold(${like})`, `c.id = upper(${p(text)})`];
    if (words) { const w = p(words); ts = params.length; or.unshift(`c.search @@ to_tsquery('simple', ${w})`, `c.search_fold @@ to_tsquery('simple', aip_fold(${w}))`); }
    where.push(`(${or.join(' OR ')})`);
  }
  const countries = list(q.country?.toUpperCase(), /^[A-Z]{2}$/);
  if (countries.length && skip !== 'country') where.push(`(c.country = ANY(${p(countries)}::text[]) OR c.other_countries && ${p(countries)}::text[])`);
  for (const [name, f] of Object.entries(ENUM_FILTERS)) {
    const vals = list(q[name], CODE);
    if (vals.length && skip !== name && (!v || v.shows(FILTER_FIELD[name] ?? name))) where.push(f.array ? `${f.col} && ${p(vals)}::text[]` : `${f.col} = ANY(${p(vals)}::text[])`);
  }
  const grades = list(q.grade?.toUpperCase(), /^[ABC]$/);
  if (grades.length && skip !== 'grade' && (!v || v.shows('evidence_grade'))) where.push(`c.evidence_grade = ANY(${p(grades)}::text[])`);
  const yf = Number(q.year_from), yt = Number(q.year_to);
  if (q.year_from && Number.isInteger(yf)) where.push(`c.year >= ${p(yf)}`);
  if (q.year_to && Number.isInteger(yt)) where.push(`c.year <= ${p(yt)}`);
  return { where: where.join(' AND '), params, ts };
}
/** Unknown values in a request are an error, not silently ignored: a typo must not look like "no filter". */
function invalid(q: Query): string | null {
  const vals = (name: string) => (q[name] ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  if (vals('country').some((x) => !/^[A-Za-z]{2}$/.test(x))) return 'country';
  for (const [name, f] of Object.entries(ENUM_FILTERS)) if (vals(name).some((x) => !f.labels[x])) return name;
  if (vals('grade').some((x) => !/^[ABCabc]$/.test(x))) return 'grade';
  for (const y of ['year_from', 'year_to']) if (q[y] !== undefined && q[y] !== '' && !/^\d{4}$/.test(q[y]!)) return y;
  if (q.sort !== undefined && q.sort !== '' && q.sort !== 'relevance' && !SORTS[q.sort]) return 'sort';
  if (q.dir !== undefined && q.dir !== '' && !['asc', 'desc'].includes(q.dir)) return 'dir';
  for (const n of ['page', 'pageSize']) if (q[n] !== undefined && q[n] !== '' && !/^\d{1,6}$/.test(q[n]!)) return n;
  return null;
}

// ---------------------------------------------------------------- shapes (everything the public gets is listed here)
const LIST_COLS = `c.id, c.title, c.country, c.place, c.lat, c.date_start, c.date_key, c.year, c.sector, c.system_type, c.ai_involved, c.deployer, c.deployer_type, c.harm_types, c.protected_grounds, c.legal_status, c.status_group, c.evidence_grade,
  c.people_affected, c.first_published_at`;
const labelsOf = (r: any) => ({ sector: labelOf(SECTORS, r.sector), system_type: labelOf(SYSTEM_TYPES, r.system_type), ai_involved: labelOf(AI_INVOLVED, r.ai_involved), deployer_type: labelOf(DEPLOYER_TYPES, r.deployer_type),
  legal_status: labelOf(LEGAL_STATUSES, r.legal_status), status_group: labelOf(GROUP_LABELS, r.status_group), evidence_grade: labelOf(EVIDENCE_GRADES, r.evidence_grade),
  harm_types: (r.harm_types ?? []).map((h: string) => labelOf(HARM_TYPES, h)) });
/** A case card: the item of /cases and of the dashboard's `latest`. */
const listItem = (v: Visibility) => (r: any) => omitHidden(v, {
  id: r.id, title: r.title, country: r.country, country_name: countryName(r.country), place: r.place, date_start: r.date_start, date_key: r.date_key, year: r.year, sector: r.sector, system_type: r.system_type,
  deployer: r.deployer, deployer_type: r.deployer_type, ai_involved: r.ai_involved, harm_types: r.harm_types ?? [], protected_grounds: r.protected_grounds ?? [], legal_status: r.legal_status, status_group: r.status_group, evidence_grade: r.evidence_grade,
  people_affected: r.people_affected, has_point: r.lat != null, published_at: iso(r.first_published_at), labels: labelsOf(r),
} as Record<string, unknown>);
const coded = (labels: EnumMap, rows: { code: string; n: number }[]) => rows.filter((r) => r.code != null).map((r) => ({ code: r.code, label: labelOf(labels, r.code) ?? r.code, n: r.n }));
const CHANGE_SQL = `SELECT ch.id AS change_id, ch.change, ch.baseline, ch.date, ch.note, c.id, c.title, c.country, c.sector, c.status_group FROM im_changes ch JOIN im_cases c ON c.id = ch.case_id`;
/** A case the import published is part of the baseline, not news: its "added" line is left out of every list of changes unless it is asked for. */
const NEWS = 'NOT ch.baseline';
const changeItem = (r: any) => ({ id: r.id, title: r.title, change: r.change, ...(r.baseline ? { baseline: true } : {}), change_label: labelOf(CHANGE_TYPES, r.change), date: iso(r.date), note: r.note, country: r.country, country_name: countryName(r.country), sector: r.sector,
  status_group: r.status_group });

export function incidentRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();
  // Lists and aggregates may be kept for a minute; the fixed texts (meta, methodology) for five. One case is always
  // asked for again (no-cache), so a case that is unpublished disappears at once and is not shown from a browser's cache.
  const cache = (c: any, s = 60) => c.header('Cache-Control', `public, max-age=${s}`);
  const fresh = (c: any) => c.header('Cache-Control', 'no-cache');
  // Every route is limited per client (generously: a reader never meets it, a loop does). /cases, /export.csv and /dataset have their own, tighter limits below.
  app.use('*', async (c, next) => {
    if (!(await hit(db, deps.cfg.hashSecret, 'im-read', c.get('clientKey'), 900, 10))) return c.json({ error: 'rate_limited' }, 429);
    await next();
  });
  const clock = async () => {
    const settings = await monthlySettings(db);
    return { data_as_of: await dataAsOf(db), next_update: iso(nextScheduled(new Date(), settings)), schedule: { day: settings.day, hour_utc: settings.hour, enabled: settings.enabled } };
  };
  /** Licence (migration 065) and the recommended citation, filled from the date of the data. */
  const terms = (asOf: string | null) => datasetTerms(db, 'incident-map', { facts: { version: null, data_as_of: asOf } });
  const group = async (col: string, scope = PUB, params: unknown[] = []) => (await db.query<{ code: string; n: number }>(`SELECT ${col} AS code, count(*)::int AS n FROM im_cases c WHERE ${scope} GROUP BY 1 ORDER BY 2 DESC, 1`, params)).rows;
  const unnested = async (col: string, scope = PUB, params: unknown[] = []) => (await db.query<{ code: string; n: number }>(`SELECT x AS code, count(*)::int AS n FROM im_cases c, unnest(${col}) AS x WHERE ${scope} GROUP BY 1 ORDER BY 2 DESC, 1`, params)).rows;
  const countryRows = async () => (await db.query<any>(`SELECT c.country AS code, count(*)::int AS n, ${GROUP_COUNTS}
    FROM im_cases c WHERE ${PUB} GROUP BY 1 ORDER BY 2 DESC, 1`)).rows.map((r) => ({ code: r.code, name: countryName(r.code), n: r.n, ...groupCounts(r) }));

  // ---------------------------------------------------------------- meta
  app.get('/meta', async (c) => {
    cache(c, 300);
    const k = await clock();
    const v = await incidentVisibility(db);
    return c.json({ ...k, ...(await terms(k.data_as_of)),
      enums: Object.fromEntries(Object.entries(PUBLIC_ENUMS).filter(([name]) => v.lists(name)).map(([name, m]) => [name, enumList(m)])),
      status_groups: STATUS_GROUPS.map((g) => ({ code: g.code, label: g.label, definition: g.definition, statuses: g.statuses })),
      fields: Object.fromEntries(Object.entries(FIELD_LABELS).filter(([name]) => v.lists(name))), sorts: ['relevance', ...Object.keys(SORTS)], page_size: { default: PAGE, max: PAGE_MAX },
      id_pattern: '^IM-[0-9A-F]{6,8}$', downloads: { dataset: '/v1/incidents/dataset', csv: '/v1/incidents/export.csv' }, contact: METHODOLOGY.right_of_reply.contact,
      note: 'Only cases that have been checked against their sources and published are shown. Each case shows its legal status, evidence grade and sources.' });
  });

  // ---------------------------------------------------------------- dashboard, map, timeline
  app.get('/dashboard', async (c) => {
    const totals = (await db.query<any>(`SELECT count(*)::int AS cases, count(DISTINCT c.country)::int AS countries, ${GROUP_COUNTS},
      count(*) FILTER (WHERE EXISTS (SELECT 1 FROM im_sources s WHERE s.case_id = c.id AND s.type = ANY($1::text[])))::int AS with_official_source,
      (SELECT count(*)::int FROM im_sources s JOIN im_cases c ON c.id = s.case_id WHERE ${PUB}) AS sources
      FROM im_cases c WHERE ${PUB}`, [OFFICIAL_SOURCE_TYPES])).rows[0];
    const years = (await db.query<any>(`SELECT c.year, count(*)::int AS n, ${GROUP_COUNTS} FROM im_cases c WHERE ${PUB} AND c.year IS NOT NULL GROUP BY 1 ORDER BY 1`)).rows;
    const sanctions = (await db.query<any>(`SELECT c.id, c.title, c.country, c.year, c.sanction_amount, c.sanction_currency, c.legal_status, c.status_group FROM im_cases c WHERE ${PUB} AND ${SANCTION} ORDER BY c.sanction_amount DESC, c.id LIMIT 8`)).rows;
    const nSanctions = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM im_cases c WHERE ${PUB} AND ${SANCTION}`)).rows[0]!.n;
    const latest = (await db.query<any>(`SELECT ${LIST_COLS} FROM im_cases c WHERE ${PUB} ORDER BY c.first_published_at DESC NULLS LAST, c.date_key DESC NULLS LAST, c.id LIMIT 6`)).rows;
    const changes = (await db.query<any>(`${CHANGE_SQL} WHERE ${PUB} AND ${NEWS} ORDER BY ch.id DESC LIMIT 8`)).rows;
    const v = await incidentVisibility(db);
    cache(c);
    return c.json({ ...(await clock()), totals,
      by_year: years, by_country: (await countryRows()).map(({ code, name, n, established }) => ({ code, name, n, established })),
      by_sector: coded(SECTORS, await group('c.sector')), by_system_type: coded(SYSTEM_TYPES, await group('c.system_type')), by_harm: coded(HARM_TYPES, await unnested('c.harm_types')),
      by_grounds: coded(PROTECTED_GROUNDS, await unnested('c.protected_grounds')), by_status: coded(LEGAL_STATUSES, await group('c.legal_status')).map((r) => ({ ...r, status_group: STATUS_GROUPS.find((g) => g.statuses.includes(r.code))?.code ?? null })),
      by_status_group: STATUS_GROUPS.map((g) => ({ code: g.code, label: g.label, n: totals[g.code] as number })), by_deployer_type: coded(DEPLOYER_TYPES, await group('c.deployer_type')),
      by_grade: coded(EVIDENCE_GRADES, await group('c.evidence_grade')), by_ai_involved: coded(AI_INVOLVED, await group('c.ai_involved')),
      ...(v.shows('sanction_amount') ? { sanctions: { cases_with_amount: nSanctions, note: 'Amounts are in the currency of the decision and are not converted, so the order is by number only. Cases that were not upheld are left out: an annulled fine is not a sanction.',
        largest: sanctions.map((r) => ({ id: r.id, title: r.title, country: r.country, country_name: countryName(r.country), year: r.year, amount: Number(r.sanction_amount), currency: r.sanction_currency, legal_status: r.legal_status,
          status_group: r.status_group })) } } : {}),
      latest: latest.map(listItem(v)), latest_changes: changes.map(changeItem) });
  });

  app.get('/map', async (c) => {
    const points = (await db.query<any>(`SELECT c.id, c.title, c.lat, c.lon, c.country, c.place, c.year, c.status_group, c.sector FROM im_cases c WHERE ${PUB} AND c.lat IS NOT NULL AND c.lon IS NOT NULL ORDER BY c.id`)).rows;
    cache(c);
    return c.json({ countries: await countryRows(),
      points: points.map((r) => ({ id: r.id, title: r.title, lat: Number(r.lat), lon: Number(r.lon), country: r.country, country_name: countryName(r.country), place: r.place, year: r.year, status_group: r.status_group, sector: r.sector })),
      note: 'A case that concerns a whole country has no point: it is counted on its country.' });
  });

  app.get('/timeline', async (c) => {
    const q = c.req.query() as Query;
    for (const n of ['from', 'to']) if (q[n] && !ISO_DATE.test(q[n]!)) return c.json({ error: 'invalid', field: n }, 400);   // a year, a month 01–12, a day 01–31
    if (q.events && !['key', 'all'].includes(q.events)) return c.json({ error: 'invalid', field: 'events' }, 400);
    const where = [PUB, 'c.date_key IS NOT NULL'], params: unknown[] = [];
    // Dates are ISO text of different precision (a year, a month, a day): compared as text, a year covers all of it.
    // Byte order (COLLATE "C"): under a language collation such as en_US the '~' end marker sorts before the digits.
    if (q.from) { params.push(q.from); where.push(`coalesce(t.date, c.date_key) COLLATE "C" >= $${params.length}`); }
    if (q.to) { params.push(`${q.to}~`); where.push(`coalesce(t.date, c.date_key) COLLATE "C" <= $${params.length}`); }
    const all = q.events === 'all';
    // One item per case (its key date, with the event recorded for that date), or with events=all one item per timeline event.
    const rows = (await db.query<any>(all
      ? `SELECT c.id, c.title, c.country, c.sector, c.status_group, t.date, t.event, t.position FROM im_cases c JOIN im_timeline t ON t.case_id = c.id AND t.date IS NOT NULL WHERE ${where.join(' AND ')} ORDER BY t.date, c.id, t.position LIMIT ${TIMELINE_MAX + 1}`
      : `SELECT c.id, c.title, c.country, c.sector, c.status_group, c.date_key AS date, t.event, NULL AS position FROM im_cases c
          LEFT JOIN LATERAL (SELECT NULL::text AS date, x.event FROM im_timeline x WHERE x.case_id = c.id ORDER BY (x.date = c.date_key) DESC NULLS LAST, x.position DESC LIMIT 1) t ON true
          WHERE ${where.join(' AND ')} ORDER BY c.date_key, c.id LIMIT ${TIMELINE_MAX + 1}`, params)).rows;
    cache(c);
    const truncated = rows.length > TIMELINE_MAX;
    return c.json({ items: rows.slice(0, TIMELINE_MAX).map((r) => ({ id: r.id, title: r.title, date: r.date, year: Number(String(r.date).slice(0, 4)), country: r.country, country_name: countryName(r.country), sector: r.sector, status_group: r.status_group,
      event: r.event ?? null })), events: all ? 'all' : 'key', ...(truncated ? { truncated: true, note: `Only the first ${TIMELINE_MAX} items are returned: narrow the period with from and to.` } : {}) });
  });

  // ---------------------------------------------------------------- cases
  app.get('/cases', async (c) => {
    const q = c.req.query() as Query;
    const bad = invalid(q);
    if (bad) return c.json({ error: 'invalid', field: bad }, 400);
    if (!(await hit(db, deps.cfg.hashSecret, 'im-cases', c.get('clientKey'), 240, 10))) return c.json({ error: 'rate_limited' }, 429);
    const pageSize = Math.min(PAGE_MAX, Math.max(1, Number(q.pageSize) || PAGE));
    const v = await incidentVisibility(db);
    const b = build(q, undefined, v);
    const sort = q.sort && SORTS[q.sort] ? q.sort : null;
    const dir = (q.dir ? q.dir === 'desc' : !sort || sort === 'date' || sort === 'published') ? 'DESC' : 'ASC';
    const listParams = [...b.params];
    let sortBy = sort ? SORTS[sort]! : '';
    if (sortBy === COUNTRY_ORDER) {
      const codes = (await db.query<{ code: string }>(`SELECT DISTINCT c.country AS code FROM im_cases c WHERE ${PUB}`)).rows.map((r) => r.code).sort((x, y) => countryName(x).localeCompare(countryName(y), 'en'));
      listParams.push(codes);
      sortBy = `array_position($${listParams.length}::text[], c.country)`;
    }
    const rank = b.ts ? `greatest(ts_rank(c.search, to_tsquery('simple', $${b.ts})), ts_rank(c.search_fold, to_tsquery('simple', aip_fold($${b.ts}))))` : '';
    const order = sort ? `${sortBy} ${dir} NULLS LAST, c.id` : b.ts && q.sort !== 'date' ? `${rank} DESC, c.date_key DESC NULLS LAST, c.id` : `c.date_key ${dir} NULLS LAST, c.id`;
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM im_cases c WHERE ${b.where}`, b.params)).rows[0]!.n;
    // A page beyond the last one is answered with the last page (the totals stay right), never with an empty list at an impossible offset.
    const page = Math.min(Math.max(1, Number(q.page) || 1), Math.max(1, Math.ceil(total / pageSize)));
    const items = (await db.query<any>(`SELECT ${LIST_COLS} FROM im_cases c WHERE ${b.where} ORDER BY ${order} LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`, listParams)).rows;
    const facets: Record<string, { code: string; label: string; n: number }[]> = {};
    if (q.facets !== '0') {
      const fb = build(q, 'country', v);
      facets.country = (await group('c.country', fb.where, fb.params)).map((r) => ({ code: r.code, label: countryName(r.code), n: r.n }));
      for (const [name, f] of Object.entries(ENUM_FILTERS)) { if (!v.shows(FILTER_FIELD[name] ?? name)) continue; const x = build(q, name, v); facets[name] = coded(f.labels, f.array ? await unnested(f.col, x.where, x.params) : await group(f.col, x.where, x.params)); }
      const g = build(q, 'grade', v);
      if (v.shows('evidence_grade')) facets.grade = coded(EVIDENCE_GRADES, await group('c.evidence_grade', g.where, g.params));
    }
    cache(c);
    return c.json({ total, page, pageSize, pages: Math.ceil(total / pageSize), sort: sort ?? (b.ts ? 'relevance' : 'date'), dir: dir.toLowerCase(), items: items.map(listItem(v)), facets });
  });

  app.get('/cases/:id', async (c) => {
    const item = await publicCase(db, c.req.param('id'));
    if (!item) {
      // A case merged into another (M4.9 duplicate review) answers with the case kept, when that one is public.
      const m = (await db.query<{ to: string }>(`SELECT k.id AS to FROM im_cases d JOIN im_cases k ON k.id = d.merged_into WHERE d.id = $1 AND k.state = 'published'`, [c.req.param('id')])).rows[0];
      if (m) return c.json({ merged_into: m.to }, 301);
      return c.json({ error: 'not_found' }, 404);
    }
    fresh(c);
    return c.json(item);
  });

  // ---------------------------------------------------------------- changes
  app.get('/changes', async (c) => {
    const q = c.req.query() as Query;
    if (q.page && !/^\d{1,6}$/.test(q.page)) return c.json({ error: 'invalid', field: 'page' }, 400);
    if (q.type && !CHANGE_TYPES[q.type]) return c.json({ error: 'invalid', field: 'type' }, 400);
    if (q.month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(q.month)) return c.json({ error: 'invalid', field: 'month' }, 400);
    if (q.baseline && !['exclude', 'include'].includes(q.baseline)) return c.json({ error: 'invalid', field: 'baseline' }, 400);
    const pageSize = 50;
    // The same scope for the list, its total and the months: published cases, and (unless baseline=include) no baseline lines.
    const scope = q.baseline === 'include' ? PUB : `${PUB} AND ${NEWS}`;
    const where = [scope], params: unknown[] = [];
    if (q.type) { params.push(q.type); where.push(`ch.change = $${params.length}`); }
    if (q.month) { params.push(q.month); where.push(`to_char(ch.date AT TIME ZONE 'UTC', 'YYYY-MM') = $${params.length}`); }
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM im_changes ch JOIN im_cases c ON c.id = ch.case_id WHERE ${where.join(' AND ')}`, params)).rows[0]!.n;
    const page = Math.min(Math.max(1, Number(q.page) || 1), Math.max(1, Math.ceil(total / pageSize)));
    const items = (await db.query<any>(`${CHANGE_SQL} WHERE ${where.join(' AND ')} ORDER BY ch.id DESC LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`, params)).rows;
    const months = (await db.query<any>(`SELECT to_char(ch.date AT TIME ZONE 'UTC', 'YYYY-MM') AS month, count(*) FILTER (WHERE ch.change = 'added')::int AS added, count(*) FILTER (WHERE ch.change = 'updated')::int AS updated,
      count(*) FILTER (WHERE ch.change = 'status_changed')::int AS status_changed, count(*) FILTER (WHERE ch.change = 'corrected')::int AS corrected, count(*) FILTER (WHERE ch.change = 'withdrawn')::int AS withdrawn
      FROM im_changes ch JOIN im_cases c ON c.id = ch.case_id WHERE ${scope} GROUP BY 1 ORDER BY 1 DESC`)).rows;
    const base = (await db.query<any>(`SELECT count(*)::int AS cases, max(ch.date) AS date FROM im_changes ch JOIN im_cases c ON c.id = ch.case_id WHERE ${PUB} AND ch.baseline`)).rows[0];
    cache(c);
    return c.json({ total, page, pageSize, pages: Math.ceil(total / pageSize), items: items.map(changeItem), months, types: enumList(CHANGE_TYPES),
      baseline: { cases: base.cases, date: iso(base.date), included: q.baseline === 'include',
        note: 'Cases that were part of the first dataset when it was loaded. They are not listed as "added" unless baseline=include is given.' } });
  });

  // ---------------------------------------------------------------- methodology
  app.get('/methodology', async (c) => {
    cache(c, 300);
    const k = await clock();
    return c.json({ ...k, ...METHODOLOGY, ...(await terms(k.data_as_of)),
      evidence_grades: { ...METHODOLOGY.evidence_grades, items: enumList(EVIDENCE_GRADES) },
      legal_statuses: { ...METHODOLOGY.legal_statuses, groups: STATUS_GROUPS.map((g) => ({ code: g.code, label: g.label, definition: g.definition, statuses: g.statuses.map((s) => ({ code: s, label: LEGAL_STATUSES[s]!.label, definition: LEGAL_STATUSES[s]!.definition })) })) },
      enums: Object.fromEntries(Object.entries(PUBLIC_ENUMS).map(([name, m]) => [name, enumList(m)])),
      codebook: CODEBOOK.map(([column, meaning]) => ({ column, meaning })) });
  });

  // ---------------------------------------------------------------- downloads
  // The published cases of the current filters (as /cases): one builder for the CSV, the JSON and the R package.
  const exportData = async (c: any) => {
    const q = c.req.query() as Query;
    const bad = invalid(q);
    if (bad) return { error: c.json({ error: 'invalid', field: bad }, 400) };
    if (!(await hit(db, deps.cfg.hashSecret, 'im-export', c.get('clientKey'), 30, 10))) return { error: c.json({ error: 'rate_limited' }, 429) };
    const b = build(q, undefined, await incidentVisibility(db));
    const rows = await exportRows(db, b.where, b.params);
    const cols = await exportColumns(db);   // M2.2 brief fields at the end, only while their publication switch is on
    const asOf = await dataAsOf(db);
    const t = await terms(asOf);
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('X-Total-Count', String(rows.length));
    // The licence travels as a header (RFC 8288): the CSV body stays a plain table for parsers.
    const link = licenceLink(t.licence);
    if (link) c.header('Link', link);
    cache(c);
    return { rows, cols, asOf, terms: t, q };
  };
  const columnLabel = (f: string) => FIELD_LABELS[f] ?? ({ sources_count: 'Number of sources', first_source_url: 'First source' } as Record<string, string>)[f] ?? f;
  const day = () => new Date().toISOString().slice(0, 10);
  app.get('/export.csv', async (c) => {
    const x = await exportData(c);
    if (x.error) return x.error;
    const lines = [x.cols!.map((f) => csvCell(columnLabel(f))).join(',')];
    for (const r of x.rows!) lines.push(x.cols!.map((f) => csvCell(r[f])).join(','));
    c.header('Content-Type', 'text/csv; charset=utf-8');
    c.header('Content-Disposition', `attachment; filename="aipolicy-ai-incident-map-${day()}.csv"`);
    return c.body('\ufeff' + lines.join('\r\n') + '\r\n');
  });
  // The same cases as JSON (as the observatories' export.json): licence and citation at the top, one object per case.
  app.get('/export.json', async (c) => {
    const x = await exportData(c);
    if (x.error) return x.error;
    c.header('Content-Disposition', `attachment; filename="aipolicy-ai-incident-map-${day()}.json"`);
    return c.json({ dataset: 'incident-map', exported_at: new Date().toISOString(), data_as_of: x.asOf, total: x.rows!.length, licence: x.terms!.licence, citation: x.terms!.citation,
      fields: x.cols!.map((name) => ({ name, label: columnLabel(name) })), cases: x.rows!.map((r) => Object.fromEntries(x.cols!.map((f) => [f, r[f] ?? null]))) });
  });
  // The same cases for R (owner, 24 Nov 2026): data CSV, labelled base-R load.R, codebook, README, checksums.
  app.get('/export.r.zip', async (c) => {
    const x = await exportData(c);
    if (x.error) return x.error;
    const pkg = await rPackage({
      dataset: 'incident-map', name: await datasetName(db, 'incident-map'), version: null, dataAsOf: x.asOf ?? null, generatedAt: new Date(),
      tables: [{ file: 'cases.csv', title: 'Cases', fields: await fieldsFor(db, 'incident-map', 'cases', x.cols!, x.cols!.map(columnLabel)), rows: x.rows!.map((r) => x.cols!.map((f) => r[f])) }],
      filters: exportFilters(x.q as Record<string, string>), licence: x.terms!.licence, citation: x.terms!.citation,
      sourceLicence: ['Texts and data from other sources (court and regulator documents, reports, news articles) keep their own terms; see', 'each case\'s sources (first_source_url, status_source_url, and the case page).'],
      notes: ['Please keep the legal status and its date (legal_status, status_group, status_as_of) with any case you reuse.'],
      methodologyUrl: 'https://aipolicy.ai/registry/incident-map/methodology/',
    });
    return c.body(pkg.zip as unknown as ArrayBuffer, 200, zipResponseHeaders(pkg.filename, x.rows!.length));
  });

  app.get('/dataset', async (c) => {
    if (!(await hit(db, deps.cfg.hashSecret, 'im-dataset', c.get('clientKey'), 20, 60))) return c.json({ error: 'rate_limited' }, 429);
    // Built on request from the cases that are published at this moment, so it can never contain a case that was unpublished since.
    const wb = await buildWorkbook(db);
    if (!wb.cases) return c.json({ error: 'not_found' }, 404);
    c.header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    c.header('Content-Disposition', `attachment; filename="${workbookName()}"`);
    c.header('X-Content-Type-Options', 'nosniff');
    const link = licenceLink((await terms(null)).licence);
    if (link) c.header('Link', link);
    cache(c);
    return c.body(new Uint8Array(wb.data));
  });

  return app;
}

/**
 * One case exactly as the public gets it. Returns null unless the case is published. `preview` is for the admin
 * panel's "Preview as public" only: it shows the same shape for a case in any state and is never used by a public route.
 */
export async function publicCase(db: Db, rawId: string, o: { preview?: boolean } = {}) {
  const id = rawId.toUpperCase();
  if (!/^IM-[0-9A-F]{4,12}$/.test(id)) return null;
  const row = (await db.query<any>(`SELECT c.* FROM im_cases c WHERE c.id = $1 AND (${PUB} OR $2::boolean)`, [id, !!o.preview])).rows[0];
  if (!row) return null;
    const r = shapeRow(row);
    const sources = (await db.query<any>(`SELECT url, title, publisher, type, date, language, supports, quote, retrieved_at, last_checked, ok FROM im_sources WHERE case_id = $1 ORDER BY position, id`, [id])).rows;
    const timeline = (await db.query<any>(`SELECT date, event, source_index FROM im_timeline WHERE case_id = $1 ORDER BY position, id`, [id])).rows;
    const corrections = (await db.query<any>(`SELECT to_char(date, 'YYYY-MM-DD') AS date, note FROM im_corrections WHERE case_id = $1 ORDER BY date DESC, id DESC`, [id])).rows;
    const history = (await db.query<any>(`SELECT change, baseline, date, note FROM im_changes WHERE case_id = $1 ORDER BY id DESC`, [id])).rows;
    const g = STATUS_GROUPS.find((x) => x.code === r.status_group);
    // M2.2 / M1.10: added only when the configuration centre's publication switches are on (off: DRAFT wording).
    const brief = await publicBrief(db, r), dims = await publicVerification(db, 'im_cases', id);
    // The completeness rule: fields filled for too few published cases are left out (incidents/public-fields.ts).
    const v = await incidentVisibility(db);
    const shownBrief = brief ? omitHidden(v, brief) : null;
    // Track B1: values filled from the case's own source, with the quotation, source, archived copy and check (only for
    // fields this answer shows: the brief fields only while they are public)
    const BRIEF = ['region', 'city', 'investigation_date'];
    const provenance = await publicFieldProvenance(db, 'im_cases', id, { shows: (f) => (BRIEF.includes(f) ? !!shownBrief && f in shownBrief : v.shows(f)), labels: IM_LABELS });
    return omitHidden(v, {
      id: r.id, title: r.title, case_name: r.case_name, summary: r.summary, what_the_system_did: r.what_the_system_did, country: r.country, country_name: countryName(r.country),
      other_countries: (r.other_countries ?? []).map((code: string) => ({ code, name: countryName(code) })), place: r.place, lat: r.lat, lon: r.lon, date_start: r.date_start, date_key: r.date_key, year: r.year,
      sector: r.sector, system_name: r.system_name, system_type: r.system_type, ai_involved: r.ai_involved, deployer: r.deployer, deployer_type: r.deployer_type, developer: r.developer, harm_types: r.harm_types ?? [],
      affected_groups: r.affected_groups ?? [], protected_grounds: r.protected_grounds ?? [], people_affected: r.people_affected, legal_status: r.legal_status, status_group: r.status_group, status_as_of: r.status_as_of,
      // Not upheld: an annulled or rejected amount is not a sanction. It is told in the outcome text only, never as a figure of its own.
      status_source_url: r.status_source_url, outcome: r.outcome, sanction_amount: sanctionCounts(r.status_group) ? r.sanction_amount : null, sanction_currency: sanctionCounts(r.status_group) ? r.sanction_currency : null,
      subject_position: r.subject_position, subject_position_required: positionRequired(r.status_group), evidence_grade: r.evidence_grade,
      labels: { ...labelsOf(r), protected_grounds: (r.protected_grounds ?? []).map((x: string) => labelOf(PROTECTED_GROUNDS, x)) },
      definitions: { legal_status: LEGAL_STATUSES[r.legal_status]?.definition ?? null, status_group: g?.definition ?? null, evidence_grade: EVIDENCE_GRADES[r.evidence_grade]?.definition ?? null,
        system_type: SYSTEM_TYPES[r.system_type]?.definition ?? null, ai_involved: AI_INVOLVED[r.ai_involved]?.definition ?? null },
      sources: sources.map((s, i) => ({ index: i, url: s.url, title: s.title, publisher: s.publisher, type: s.type, type_label: labelOf(SOURCE_TYPES, s.type), date: s.date, language: s.language, supports: s.supports, quote: s.quote,
        retrieved_at: iso(s.retrieved_at), last_checked: iso(s.last_checked), link_ok: s.ok, establishes_status: s.url === r.status_source_url })),
      timeline: timeline.map((t) => ({ date: t.date, event: t.event, source: t.source_index, source_url: t.source_index != null ? sources[t.source_index]?.url ?? null : null })),
      related: (r.related ?? []).map((x: any) => ({ kind: x.kind, kind_label: labelOf(RELATED_KINDS, x.kind), note: x.note ?? null, url: x.url ?? null })),
      published_at: iso(r.first_published_at), updated_at: iso(r.public_updated_at ?? r.published_at),
      corrections, history: history.map((h) => ({ date: iso(h.date), change: h.change, change_label: labelOf(CHANGE_TYPES, h.change), note: h.note, ...(h.baseline ? { baseline: true } : {}) })),
      right_of_reply: METHODOLOGY.right_of_reply,
      ...(shownBrief && Object.keys(shownBrief).length ? { brief: shownBrief } : {}), ...(dims ? { verification_dimensions: dims } : {}),
      ...(provenance.length ? { field_provenance: provenance } : {}),
    } as Record<string, any>);
}
