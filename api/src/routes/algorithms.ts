// Public API of the Global Algorithm Register (/v1/algorithms): the second database of the Intelligence Hub.
// Read-only. Contract: docs/ALGORITHM-REGISTER.md. Every statement is parameterised; column names used for sorting and
// grouping come from fixed lists in this file, never from the request.
//
// What is counted: a system that was withdrawn from its source is kept in the database and can be opened by its id,
// but it is not part of the totals or of a list unless the request asks for it (withdrawn=include|only).
// An entry an admin has HIDDEN (for example after a complaint) is left out of everything here: every statement reads
// systems through VISIBLE (s.hidden_at IS NULL), and by its id it answers 404.
// Policy area, function and role in decisions are read from the PUBLIC values (algo_public_coding, alias pc; owner,
// 24 Nov 2026: a keyword-rule code is not shown until a person checks it): lists, filters, facets, sorting, figures,
// one system, its history, the changes and the CSV/Excel downloads never carry a withheld keyword-rule value.
import { Hono } from 'hono';
import type { Deps, Env } from '../app.js';
import type { Db } from '../db.js';
import { hit } from '../ratelimit.js';
import { fileResponse } from '../intel/archive.js';
import { monthlySettings, nextScheduled } from '../intel/monthly.js';
import { KINDS, ENUMS, LEVELS, STATUSES, POLICY_AREAS, FUNCTIONS, TECHNOLOGIES, AUTOMATION_LEVELS, YES_NO, BODY_TYPES, DEVELOPER_TYPES, BASES, CHANGE_TYPES, CODEBOOK, EXPORT_COLUMNS, FIELD_LABELS,
  SPEC_FIELDS, DESCRIPTION_RULE, WITHHELD_RULE, countryName, kindLabel, labelOf, languageName } from '../algorithms/constants.js';
import { guardFormula } from '../algorithms/merge.js';
import { currentSnapshot } from '../algorithms/store.js';
import { ensureWorkbook, exportRow, workbookName } from '../algorithms/workbook.js';
import { NOT_CHECKED, PUBLIC_CHANGE_SQL, PUBLIC_COLS, PUBLIC_JOIN, WITHHELD_FIELDS, publicChangeFields, withPublicCoding } from '../algorithms/public-coding.js';
import { datasetName, datasetTerms, licenceLink } from '../modules/publishing/datasets.js';
import { exportFilters, rPackage, zipResponseHeaders } from '../modules/publishing/r-package.js';
import { fieldsFor } from './dictionary.js';
import { computeVisibility, omitHidden, type Visibility } from '../modules/publishing/field-visibility.js';
import { REGISTER_FIELDS, codebookShown } from '../algorithms/public-fields.js';

/** The completeness rule of the Register (modules/publishing/field-visibility.ts, algorithms/public-fields.ts). */
export const registerVisibility = (db: Db) => computeVisibility(db, REGISTER_FIELDS);
/** An answer without the fields the public does not see, in its top level and in its `labels`. */
const visible = <T extends Record<string, any>>(v: Visibility, o: T): T => {
  const out = omitHidden(v, o) as Record<string, any>;
  if (out.labels && typeof out.labels === 'object') out.labels = omitHidden(v, out.labels);
  return out as T;
};
import { getSetting } from '../modules/config/store.js';
import { publicFieldProvenance } from '../modules/research-data/field-provenance.js';

const PAGE = 25, PAGE_MAX = 100;
const VISIBLE = 's.hidden_at IS NULL';
/** The systems with their public coded values (pc.policy_area, pc.function, pc.automation_level and their bases). */
const SYS = `algo_systems s ${PUBLIC_JOIN}`;
/**
 * WP7.2 load test (docs/OPERATIONS.md §9.8): the view algo_public_coding reads algo_systems a second time, with every
 * text column (its confirmation check hashes them), so joining it to all 9,821 entries cost ~15 ms per statement. The
 * view has exactly ONE row per entry (the unique index algo_coding_confirmations_current allows at most one current
 * confirmation per entry and field), so a statement whose SQL does not read `pc.` gives the same rows without it.
 */
const sysFor = (...sql: string[]) => (sql.some((x) => x.includes('pc.')) ? SYS : 'algo_systems s');
const LIVE = `s.withdrawn_at IS NULL AND ${VISIBLE}`;
const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
const pct = (n: number, d: number) => (d ? Math.round((1000 * n) / d) / 10 : 0);
const likeOf = (q: string) => `%${q.replace(/[%_\\]/g, (m) => '\\' + m)}%`;
const tsQuery = (q: string) => q.replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/).filter((w) => w.length > 1).slice(0, 10).map((w) => `${w}:*`).join(' & ') || null;
const csvCell = (v: unknown) => { const x = guardFormula(v == null ? '' : String(v)); return /[",\n\r]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; };
const list = (s: string | undefined, re: RegExp, max = 30) => (s ? [...new Set(s.split(',').map((x) => x.trim()).filter((x) => re.test(x)))].slice(0, max) : []);
const CODE = /^[a-z_]{2,40}$/;

// ---------------------------------------------------------------- filters of /systems and /export.csv
/** Request parameter → column. The enum filters take one code or several separated by commas. */
const ENUM_FILTERS: Record<string, string> = { kind: 's.kind', level: 's.level', status: 's.status', policy_area: 'pc.policy_area', function: 'pc.function', technology: 's.technology', role: 'pc.automation_level',
  personal_data: 's.personal_data', impact_assessment: 's.impact_assessment' };
/** The codes each enum filter accepts (those of /meta). Any other value is answered with 400, never with an empty list. */
export const ENUM_CODES: Record<string, Record<string, unknown>> = { kind: KINDS, level: LEVELS, status: STATUSES, policy_area: POLICY_AREAS, function: FUNCTIONS, technology: TECHNOLOGIES, role: AUTOMATION_LEVELS,
  personal_data: YES_NO, impact_assessment: YES_NO };
const FACETS: Record<string, { col: string; labels?: Record<string, string> }> = {
  country: { col: 's.jurisdiction' }, kind: { col: 's.kind' }, level: { col: 's.level', labels: LEVELS }, status: { col: 's.status', labels: STATUSES }, policy_area: { col: 'pc.policy_area', labels: POLICY_AREAS },
  function: { col: 'pc.function', labels: FUNCTIONS }, technology: { col: 's.technology', labels: TECHNOLOGIES }, role: { col: 'pc.automation_level', labels: AUTOMATION_LEVELS },
  personal_data: { col: 's.personal_data', labels: YES_NO }, impact_assessment: { col: 's.impact_assessment', labels: YES_NO }, source: { col: 's.source_id' },
};
/** The public field each filter, facet and sort reads: one on a field the public does not see is ignored (no facet, no sorting by it). */
const FILTER_FIELD: Record<string, string> = { role: 'automation_level', year_from: 'start_date', year_to: 'start_date', country: 'jurisdiction', source: 'source_id' };
const SORT_FIELD: Record<string, string> = { official: 'kind', name: 'name_original', country: 'jurisdiction', source: 'source_id', updated: 'source_updated', retrieved: 'retrieved_at' };
const shows = (v: Visibility | null | undefined, name: string, map = FILTER_FIELD) => !v || v.shows(map[name] ?? name);
/** Replaced by the position of the country code in the list of codes ordered by country name. */
const COUNTRY_ORDER = '/*country-by-name*/';
/**
 * A text as it is sorted: leading punctuation, quotes, brackets, dashes and spaces are ignored (a name that starts with
 * `"`, `(` or `-` is filed under its first letter or digit, not before A), and so are capitals and accents (aip_fold).
 * Stored with each entry (generated columns name_sort / body_sort, migration 180), so a list no longer folds every name.
 */
const NAME_KEY = 's.name_sort';
/** Official register entries first, then the other kinds in the order of /meta `kinds` (the codes are constants of this code base). */
const KIND_ORDER = `array_position(ARRAY[${Object.keys(KINDS).map((k) => `'${k}'`).join(',')}]::text[], s.kind)`;
/** Sort key → ORDER BY expression (the direction is added from a fixed pair). `official` is completed in the route: kind, then country name, then name. */
export const SORTS: Record<string, string> = {
  official: KIND_ORDER,
  // Sorting follows what the reader sees: the country NAME (COUNTRY_ORDER, below), the source NAME, and "In use since" as a date
  // (start_sort, migration 037: the leading year or ISO date; anything else is NULL and comes last in both directions).
  name: NAME_KEY, public_body: 's.body_sort', country: COUNTRY_ORDER, status: 's.status', start_date: 's.start_sort', kind: 's.kind', source: 'lower(src.name)', level: 's.level',
  policy_area: 'pc.policy_area', function: 'pc.function', technology: 's.technology', updated: 's.source_updated', retrieved: 's.retrieved_at',
};

/** Shortest query that is also matched inside words (owner decision B14, 24 Nov 2026). */
export const SUBSTRING_MIN = 3;
type Query = Record<string, string | undefined>;
interface Built { where: string; params: unknown[]; ts: number | null }
/** The WHERE clause for a set of request filters. `skip` leaves one filter out (a facet counts without its own filter). */
function build(q: Query, skip?: string, v?: Visibility | null): Built {
  const where: string[] = [VISIBLE], params: unknown[] = [];
  const p = (v: unknown) => { params.push(v); return `$${params.length}`; };
  const withdrawn = q.withdrawn === 'include' || q.withdrawn === 'only' ? q.withdrawn : 'exclude';
  if (withdrawn === 'exclude') where.push('s.withdrawn_at IS NULL');
  if (withdrawn === 'only') where.push('s.withdrawn_at IS NOT NULL');
  let ts: number | null = null;
  const text = q.q?.trim().slice(0, 120);
  if (text && text.length >= 2) {
    const words = tsQuery(text);
    // Accent-insensitive: both sides go through aip_fold (migration 037), so "quebec" finds "Québec".
    // Owner decision of 24 Nov 2026 (approval pack B14): searching inside words starts from SUBSTRING_MIN (3) letters;
    // whole words (the word index below) and an entry id still match from 2.
    const or: string[] = [];
    if (text.length >= SUBSTRING_MIN) {
      const like = p(likeOf(text));
      or.push(`aip_fold(s.name_original) ILIKE aip_fold(${like})`, `aip_fold(s.name_en) ILIKE aip_fold(${like})`, `aip_fold(s.public_body) ILIKE aip_fold(${like})`, `aip_fold(s.subnational_unit) ILIKE aip_fold(${like})`);
    }
    or.push(`s.id = upper(${p(text)})`);
    if (words) { const w = p(words); ts = params.length; or.unshift(`s.search @@ to_tsquery('simple', ${w})`, `s.search_fold @@ to_tsquery('simple', aip_fold(${w}))`); }
    where.push(`(${or.join(' OR ')})`);
  }
  const countries = list(q.country?.toUpperCase(), /^[A-Z]{2}$/);
  if (countries.length && skip !== 'country') where.push(`s.jurisdiction = ANY(${p(countries)}::text[])`);
  for (const [name, col] of Object.entries(ENUM_FILTERS)) {
    const vals = list(q[name], CODE);
    if (vals.length && skip !== name && shows(v, name)) where.push(`${col} = ANY(${p(vals)}::text[])`);
  }
  const sources = list(q.source, /^[a-z0-9-]{2,60}$/);
  if (sources.length && skip !== 'source') where.push(`s.source_id = ANY(${p(sources)}::text[])`);
  const body = q.body?.trim().slice(0, 900);
  if (body) where.push(`aip_fold(s.public_body) = aip_fold(${p(body)})`);   // the same body whatever its accents and capitals
  const language = list(q.language?.toLowerCase(), /^[a-z]{2}$/);
  if (language.length) where.push(`s.language = ANY(${p(language)}::text[])`);
  const yf = Number(q.year_from), yt = Number(q.year_to);
  if (q.year_from && Number.isInteger(yf) && shows(v, 'year_from')) where.push(`s.start_year >= ${p(yf)}`);
  if (q.year_to && Number.isInteger(yt) && shows(v, 'year_to')) where.push(`s.start_year <= ${p(yt)}`);
  return { where: where.length ? where.join(' AND ') : 'true', params, ts };
}
/** Unknown values in a request are an error, not silently ignored: a typo must not look like "no filter". */
function invalid(q: Query): string | null {
  const bad = (name: string, re: RegExp) => q[name] !== undefined && q[name] !== '' && q[name]!.split(',').some((x) => !re.test(x.trim()));
  if (bad('country', /^[A-Za-z]{2}$/)) return 'country';
  for (const name of Object.keys(ENUM_FILTERS)) if (bad(name, CODE) || (q[name] ?? '').split(',').map((x) => x.trim()).filter(Boolean).some((x) => !Object.hasOwn(ENUM_CODES[name]!, x))) return name;
  if (bad('source', /^[a-z0-9-]{2,60}$/)) return 'source';
  if (bad('language', /^[A-Za-z]{2}$/)) return 'language';
  for (const y of ['year_from', 'year_to']) if (q[y] !== undefined && q[y] !== '' && !/^\d{4}$/.test(q[y]!)) return y;
  if (q.sort !== undefined && q.sort !== '' && q.sort !== 'relevance' && !SORTS[q.sort]) return 'sort';
  if (q.dir !== undefined && q.dir !== '' && !['asc', 'desc'].includes(q.dir)) return 'dir';
  if (q.withdrawn !== undefined && q.withdrawn !== '' && !['exclude', 'include', 'only'].includes(q.withdrawn)) return 'withdrawn';
  for (const n of ['page', 'pageSize']) if (q[n] !== undefined && q[n] !== '' && !/^\d{1,6}$/.test(q[n]!)) return n;
  return null;
}

// ---------------------------------------------------------------- shapes
const LIST_COLS = `s.id, s.kind, s.jurisdiction, s.level, s.subnational_unit, s.public_body, s.name_original, s.name_en, s.status, s.start_date, pc.policy_area, pc.policy_area_basis, pc.function, pc.function_basis,
  s.technology, pc.automation_level, pc.automation_basis, s.source_id, src.name AS source_name, s.language, s.withdrawn_at`;
const listItem = (v: Visibility) => (r: any) => visible(v, {
  id: r.id, kind: r.kind, country: r.jurisdiction, country_name: countryName(r.jurisdiction), level: r.level, subnational_unit: r.subnational_unit, public_body: r.public_body, name: r.name_original, name_en: r.name_en,
  status: r.status, start_date: r.start_date, policy_area: r.policy_area, function: r.function, technology: r.technology, role: r.automation_level, source_id: r.source_id, source_name: r.source_name, language: r.language,
  withdrawn_at: iso(r.withdrawn_at),
  // Added 24 Nov 2026: the public basis of the three fields that can be withheld (`not_checked`: a keyword-rule code not yet checked by a person; the code is then null).
  policy_area_basis: r.policy_area_basis, function_basis: r.function_basis, role_basis: r.automation_basis,
  labels: { kind: kindLabel(r.kind), level: labelOf(LEVELS, r.level), status: labelOf(STATUSES, r.status), policy_area: labelOf(POLICY_AREAS, r.policy_area), function: labelOf(FUNCTIONS, r.function),
    technology: labelOf(TECHNOLOGIES, r.technology), role: labelOf(AUTOMATION_LEVELS, r.automation_level) },
} as Record<string, any>);
/** The label of a withheld value in counts (code null). */
const WITHHELD_LABEL = BASES[NOT_CHECKED]!;
const coded = (labels: Record<string, string>, rows: { code: string; n: number }[]) => rows.map((r) => ({ code: r.code, label: labelOf(labels, r.code) ?? r.code, n: r.n }));
// "Kind" is the kind of record a source's entries are. It was decided for the sources in the register; for a source
// that is only listed (not ingested) the stored value is the column default "official register", which is not a
// finding about that source (several are NGO, academic or intergovernmental collections): no kind is given for it.
const sourceItem = (s: any) => ({
  id: s.id, name: s.name, owner: s.owner, country: s.jurisdiction, country_name: /^[A-Z]{2}$/.test(s.jurisdiction ?? '') ? countryName(s.jurisdiction) : s.jurisdiction, level: s.level,
  kind: s.ingested ? s.kind : null, kind_label: s.ingested ? kindLabel(s.kind) : null,
  ingested: s.ingested, not_ingested_reason: s.not_ingested_reason, licence: s.licence, mandate: s.mandate, url: s.url, data_url: s.data_url, format: s.format, first_published: s.first_published,
  update_frequency_stated: s.update_frequency_stated, entries_in_source: s.entries_in_source, entries: s.n ?? 0, withdrawn: s.withdrawn ?? 0, machine_readable: s.machine_readable,
  automation_feasibility: s.automation_feasibility, refresh_mode: s.refresh_mode, last_refreshed: iso(s.last_refreshed), last_refresh_status: s.last_refresh_status, last_refresh_error: s.last_refresh_error,
  last_refresh_snapshot: s.last_refresh_snapshot, retrieved_at: iso(s.retrieved_at), fields_available: s.fields_available, notes: s.notes,
});
// The public list of sources: an entry whose existence could not be confirmed, or that duplicates another, is kept in
// the table with its reason (migration 267) and is in no public list, page or count.
const SOURCES_SQL = `SELECT src.*, x.n, x.withdrawn FROM (SELECT * FROM algo_sources WHERE not_listed_reason IS NULL) src
  LEFT JOIN (SELECT source_id, count(*) FILTER (WHERE withdrawn_at IS NULL)::int AS n, count(*) FILTER (WHERE withdrawn_at IS NOT NULL)::int AS withdrawn FROM algo_systems WHERE hidden_at IS NULL GROUP BY 1) x ON x.source_id = src.id`;
const coverageItem = (r: any) => ({ country: /^[A-Z]{2}$/.test(r.country) ? countryName(r.country) : r.country, iso2: r.iso2, unit: r.unit, level: r.level, status: r.status, result: r.result, register_name: r.register_name, url: r.url,
  legal_mandate: r.legal_mandate, entries: r.entries, notes: r.notes, ...(r.extra ?? {}) });
const landscapeItem = (r: any) => ({ name: r.name, owner: r.owner, country: r.country, level: r.level, status: r.status, year_started: r.year_started, mandatory_or_voluntary: r.mandatory_or_voluntary,
  legal_or_policy_mandate: r.legal_or_policy_mandate, approx_entries: r.approx_entries, machine_readable: r.machine_readable, licence: r.licence, url: r.url, evidence_url: r.evidence_url, notes: r.notes });
// A recorded change of policy area, function or role in decisions may hold a keyword-rule value: those fields are left out,
// and a "changed" record with nothing else is not public (PUBLIC_CHANGE_SQL).
const CHANGE_SQL = `SELECT ch.id AS change_id, ch.snapshot, ch.change, ch.fields, ch.created_at, s.id, s.name_original, s.public_body, s.jurisdiction, s.kind, s.source_id, src.name AS source_name
  FROM algo_changes ch JOIN algo_systems s ON s.id = ch.system_id AND s.hidden_at IS NULL JOIN algo_sources src ON src.id = s.source_id WHERE ${PUBLIC_CHANGE_SQL}`;
const changeItem = (v: Visibility) => (r: any) => ({ id: r.id, name: r.name_original, public_body: r.public_body, country: r.jurisdiction, country_name: countryName(r.jurisdiction), kind: r.kind, change: r.change, snapshot: r.snapshot,
  fields: publicChangeFields(r.fields).filter((f: any) => v.shows(f.field)).map((f: any) => ({ field: f.field, label: FIELD_LABELS[f.field] ?? f.field, from: f.from ?? null, to: f.to ?? null })), source_id: r.source_id, source_name: r.source_name, date: iso(r.created_at) });

// ---------------------------------------------------------------- breakdowns shared by the dashboard, a country and a source
/** `scope` is a WHERE fragment over alias s with its parameters. */
async function breakdowns(db: Db, scope: string, params: unknown[], v: Visibility) {
  const thisYear = new Date().getUTCFullYear();
  const group = async (col: string) => (await db.query<{ code: string; n: number }>(`SELECT ${col} AS code, count(*)::int AS n FROM algo_systems s WHERE ${scope} GROUP BY 1 ORDER BY 2 DESC, 1`, params)).rows;
  // Policy area, function and role: public values only (pc). A withheld keyword-rule value is one row with code null,
  // label "not yet checked", counted apart (`withheld: true`); `by_rule` is then 0 and `by_person` counts confirmations.
  const derived = async (col: string, basis: string, labels: Record<string, string>) => (await db.query<any>(`SELECT ${col} AS code, count(*)::int AS n, count(*) FILTER (WHERE ${basis} IN ('source_field','extracted'))::int AS from_source,
    count(*) FILTER (WHERE ${basis} = 'rule')::int AS by_rule, count(*) FILTER (WHERE ${basis} = 'human_confirmed')::int AS by_person FROM ${SYS} WHERE ${scope} GROUP BY 1 ORDER BY 2 DESC, 1`, params)).rows
    .map((r) => (r.code == null ? { code: null, label: WITHHELD_LABEL, n: r.n, from_source: 0, by_rule: 0, by_person: 0, withheld: true }
      : { code: r.code, label: labelOf(labels, r.code) ?? r.code, n: r.n, from_source: r.from_source, by_rule: r.by_rule, by_person: r.by_person }));
  const years = (await db.query<{ year: number | null; n: number }>(`SELECT s.start_year AS year, count(*)::int AS n FROM algo_systems s WHERE ${scope} GROUP BY 1 ORDER BY 1`, params)).rows;
  return omitHidden(v, {
    by_kind: (await group('s.kind')).map((r) => ({ code: r.code, label: kindLabel(r.code) ?? r.code, n: r.n })),
    by_level: coded(LEVELS, await group('s.level')),
    by_status: coded(STATUSES, await group('s.status')),
    by_policy_area: await derived('pc.policy_area', 'pc.policy_area_basis', POLICY_AREAS),
    ...(v.shows('function') ? { by_function: await derived('pc.function', 'pc.function_basis', FUNCTIONS) } : {}),
    by_technology: await derived('s.technology', 's.technology_basis', TECHNOLOGIES),
    ...(v.shows('automation_level') ? { by_role: await derived('pc.automation_level', 'pc.automation_basis', AUTOMATION_LEVELS) } : {}),
    // A start date in the future (a planned system, or a typing error in the source) is kept in the data but not plotted:
    // by_year stops at the current year and `future` counts the rest.
    ...(v.shows('start_date') ? {
      by_year: years.filter((y) => y.year != null && y.year <= thisYear).map((y) => ({ year: y.year!, n: y.n })),
      future: years.filter((y) => y.year != null && y.year > thisYear).reduce((n, y) => n + y.n, 0),
      undated: years.find((y) => y.year == null)?.n ?? 0,
    } : {}),
  } as Record<string, unknown>);
}
async function transparency(db: Db, scope: string, params: unknown[]) {
  const t = (await db.query<any>(`SELECT count(*)::int AS total,
      count(*) FILTER (WHERE s.impact_assessment <> 'not_stated')::int AS impact_assessment_stated,
      count(*) FILTER (WHERE s.personal_data <> 'not_stated')::int AS personal_data_stated,
      count(*) FILTER (WHERE s.human_oversight_original IS NOT NULL)::int AS human_oversight_text,
      count(*) FILTER (WHERE s.legal_basis_original IS NOT NULL)::int AS legal_basis_text,
      count(*) FILTER (WHERE s.src_risk_label IS NOT NULL)::int AS risk_label,
      count(*) FILTER (WHERE s.developer IS NOT NULL)::int AS developer_stated
    FROM algo_systems s WHERE ${scope}`, params)).rows[0];
  const { total, ...rest } = t;
  return Object.fromEntries(Object.entries(rest).map(([k, n]) => [k, { n: n as number, pct: pct(n as number, total) }]));
}
const topBodies = async (db: Db, scope: string, params: unknown[], limit: number) => (await db.query<any>(`SELECT s.jurisdiction, min(s.public_body) AS name, count(*)::int AS n FROM algo_systems s WHERE ${scope}
  GROUP BY s.jurisdiction, s.body_norm ORDER BY 3 DESC, 2 LIMIT ${limit}`, params)).rows.map((r) => ({ country: r.jurisdiction, country_name: countryName(r.jurisdiction), name: r.name, n: r.n }));

// The texts of /methodology. They restate the register's own rules (data specification and codebook); the limits are
// the wording of the Excel deliverable's "What it is not" section.
export const LIMITS = [
  'It is not a list of all algorithms governments use. It contains only what public bodies have chosen, or been required, to declare. A country with many rows is a country that publishes more, not necessarily one that uses more. Bodies exempt from declaring (for example defence and intelligence) are absent.',
  // Owner, 24 Nov 2026 ("make it exact"): what is done to the source's text, stated exactly (was "has not been translated or edited").
  'Names and descriptions in the "as published" fields are taken from the official source\'s own fields, in their original language; nothing is translated. Where a source describes a system in several fields, they are joined into one description, usually each under a label naming the field; formatting such as HTML tags is removed; descriptions longer than about 4,000 characters are cut, and the cut is marked in the text or in the notes. An empty field means the source does not state it; nothing was guessed.',
  'Fields marked "derived" (policy area, what it does, technology, role in decisions) are our classifications. They were assigned only by written keyword and mapping rules, and each has a "basis": source_field (mapped from the source\'s own category), rule (keyword rule on the source text) or not_coded. They have not been checked row by row by a person. Policy area, what it does and role in decisions are published only where the source states them (source_field) or a person has confirmed them (human_confirmed); a code from a keyword rule alone is not published until a person has checked it (the field is empty and its basis is not_checked).',
  'The same system can appear twice when two sources list it (for example a city register and a national one). Such rows are flagged as possibly the same system, not removed.',
  'Risk and impact labels are each source\'s own wording. Labels from different sources are not comparable.',
  'Sources without an automatic monthly download are carried forward as they were last retrieved; each source shows its retrieval date.',
];
const DERIVED_RULES = [
  { field: 'policy_area', rule: 'If the source\'s own category label maps to an area, the first such label is used (basis: source_field). Otherwise keyword rules on the source text: the area with the most distinct matching keywords wins; ties follow a fixed order. No keyword: not_coded.' },
  { field: 'function', rule: 'Keyword rules on the source text, tried in a fixed order; the first rule with a matching keyword wins. Where a source has its own task label that maps, that label is used (basis: source_field). No keyword: not_coded.' },
  { field: 'technology', rule: 'Every technology family with a matching keyword is collected, then a fixed precedence applies: generative AI, computer vision, natural language processing, robotic process automation, machine learning, statistical model, rule-based. Rule-based together with a learning family gives "mixed". A phrase that negates learning (for example "not self-learning") does not count as learning. No keyword: not_stated.' },
  { field: 'automation_level', rule: 'Only from explicit statements in the source (a dedicated field, or wording such as "fully automated" or "a person decides"). Negated statements are checked first. No explicit statement: not_stated.' },
  { field: 'status', rule: 'Mapped from the source\'s own status wording by a fixed table; the source wording is kept next to it. No mapping: not_stated.' },
  { field: 'impact_assessment, personal_data', rule: 'yes or no only where the source has an explicit field; otherwise not_stated.' },
];

export function algorithmRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();
  // Lists and aggregates may be kept for a minute; the fixed texts (meta, methodology, landscape, coverage) for five.
  // One system is always asked for again (no-cache), so an entry that is hidden disappears at once.
  const cache = (c: any, s = 60) => c.header('Cache-Control', `public, max-age=${s}`);
  // Every route is limited per client (generously). /systems, /export.csv and /dataset have their own, tighter limits below.
  app.use('*', async (c, next) => {
    if (!(await hit(db, deps.cfg.hashSecret, 'algo-read', c.get('clientKey'), 900, 10))) return c.json({ error: 'rate_limited' }, 429);
    await next();
  });
  const clock = async () => {
    const snap = await currentSnapshot(db);
    const settings = await monthlySettings(db);
    return { snapshot: snap?.id ?? null, data_as_of: iso(snap?.data_as_of), next_update: iso(nextScheduled(new Date(), settings)), schedule: { day: settings.day, hour_utc: settings.hour, enabled: settings.enabled } };
  };
  /** Licence (migration 065) and the recommended citation, filled from the current snapshot. */
  const terms = (k: { snapshot: string | null; data_as_of: string | null }) => datasetTerms(db, 'algorithm-register', { facts: { version: k.snapshot, data_as_of: k.data_as_of } });
  const kindScope = (kind: string | undefined) => {
    const kinds = list(kind, CODE);
    return kinds.length ? { scope: `${LIVE} AND s.kind = ANY($1::text[])`, params: [kinds] as unknown[] } : { scope: LIVE, params: [] as unknown[] };
  };
  const countryRows = async (scope: string, params: unknown[]) => (await db.query<any>(`SELECT s.jurisdiction AS code, count(*)::int AS n, count(*) FILTER (WHERE s.kind = 'official_register')::int AS official,
      count(*) FILTER (WHERE s.level = 'national')::int AS national, count(*) FILTER (WHERE s.level = 'regional')::int AS regional, count(*) FILTER (WHERE s.level = 'local')::int AS local,
      count(*) FILTER (WHERE s.level NOT IN ('national','regional','local'))::int AS other, count(DISTINCT s.body_norm)::int AS bodies, count(DISTINCT s.source_id)::int AS sources
    FROM algo_systems s WHERE ${scope} GROUP BY 1 ORDER BY 2 DESC, 1`, params)).rows.map((r) => ({ code: r.code, name: countryName(r.code), n: r.n, official: r.official, national: r.national, regional: r.regional,
      local: r.local, other: r.other, bodies: r.bodies, sources: r.sources }));

  // ---------------------------------------------------------------- meta
  app.get('/meta', async (c) => {
    const k = await clock();
    const v = await registerVisibility(db);
    cache(c, 300);
    return c.json({ ...k, ...(await terms(k)),
      kinds: Object.entries(KINDS).map(([code, v]) => ({ code, label: v.label, definition: v.definition })),
      enums: Object.fromEntries(Object.entries({ ...ENUMS, kind: Object.fromEntries(Object.entries(KINDS).map(([code, x]) => [code, x.label])) })
        .filter(([name]) => v.lists(name)).map(([name, labels]) => [name, Object.entries(labels).map(([code, label]) => ({ code, label }))])),
      fields: Object.fromEntries(SPEC_FIELDS.filter((f) => v.lists(f)).map((f) => [f, FIELD_LABELS[f] ?? f])),
      sorts: ['relevance', ...Object.keys(SORTS).filter((x) => v.lists(SORT_FIELD[x] ?? x))], page_size: { default: PAGE, max: PAGE_MAX },
      downloads: { dataset: '/v1/algorithms/dataset', csv: '/v1/algorithms/export.csv' },
      note: 'The register shows what public bodies declare, not everything they use. No AI is used to build or refresh it.' });
  });

  // ---------------------------------------------------------------- dashboard, map
  app.get('/dashboard', async (c) => {
    const kq = c.req.query('kind');
    if (kq && kq.split(',').some((x) => !KINDS[x.trim()])) return c.json({ error: 'invalid', field: 'kind' }, 400);
    const { scope, params } = kindScope(kq);
    const k = await clock();
    const totals = (await db.query<any>(`SELECT count(*)::int AS systems, count(*) FILTER (WHERE s.kind = 'official_register')::int AS official_entries, count(DISTINCT s.jurisdiction)::int AS countries,
      count(DISTINCT s.source_id)::int AS sources, count(DISTINCT (s.jurisdiction, s.body_norm))::int AS public_bodies, count(*) FILTER (WHERE s.possible_duplicate_of IS NOT NULL)::int AS possible_duplicates
      FROM algo_systems s WHERE ${scope}`, params)).rows[0];
    const extra = (await db.query<any>(`SELECT (SELECT count(*)::int FROM algo_sources WHERE not_listed_reason IS NULL) AS sources_listed, (SELECT count(*)::int FROM algo_systems WHERE withdrawn_at IS NOT NULL AND hidden_at IS NULL) AS withdrawn`)).rows[0];
    const topSources = (await db.query<any>(`SELECT src.id, src.name, src.kind, src.jurisdiction AS country, count(*)::int AS n FROM algo_systems s JOIN algo_sources src ON src.id = s.source_id WHERE ${scope}
      GROUP BY src.id, src.name, src.kind, src.jurisdiction ORDER BY 5 DESC, 1 LIMIT 12`, params)).rows.map((r) => ({ ...r, kind_label: kindLabel(r.kind) }));
    const v = await registerVisibility(db);
    const changes = (await db.query<any>(`${CHANGE_SQL} ORDER BY ch.id DESC LIMIT 10`)).rows.map(changeItem(v));
    cache(c);
    return c.json({ snapshot: k.snapshot, data_as_of: k.data_as_of, next_update: k.next_update, kind: list(kq, CODE),
      totals: omitHidden(v, { ...totals, ...extra }), ...(await breakdowns(db, scope, params, v)),
      by_country: (await countryRows(scope, params)).map(({ code, name, n, official }) => ({ code, name, n, official })),
      top_sources: topSources, top_bodies: await topBodies(db, scope, params, 15), transparency: await transparency(db, scope, params), latest_changes: changes,
      // Policy area by level of government (Dec 2026, the dashboard's cross table): public values only (pc), a withheld
      // keyword-rule value counted as code null ("not yet checked"), exactly as by_policy_area.
      ...(v.shows('level') ? { area_by_level: (await db.query<any>(`SELECT pc.policy_area AS area, s.level, count(*)::int AS n FROM ${SYS} WHERE ${scope} GROUP BY 1, 2 ORDER BY 1, 2`, params)).rows
        .map((r) => ({ area: r.area, area_label: r.area == null ? WITHHELD_LABEL : labelOf(POLICY_AREAS, r.area) ?? r.area, level: r.level, level_label: r.level == null ? null : labelOf(LEVELS, r.level) ?? r.level, n: r.n })) } : {}) });
  });

  app.get('/map', async (c) => {
    const kq = c.req.query('kind');
    if (kq && kq.split(',').some((x) => !KINDS[x.trim()])) return c.json({ error: 'invalid', field: 'kind' }, 400);
    const { scope, params } = kindScope(kq);
    cache(c);
    return c.json({ items: (await countryRows(scope, params)).map(({ code, name, n, official }) => ({ code, name, n, official })) });
  });

  // ---------------------------------------------------------------- systems
  app.get('/systems', async (c) => {
    const q = c.req.query() as Query;
    const bad = invalid(q);
    if (bad) return c.json({ error: 'invalid', field: bad }, 400);
    if (!(await hit(db, deps.cfg.hashSecret, 'algo-systems', c.get('clientKey'), 240, 10))) return c.json({ error: 'rate_limited' }, 429);
    const pageSize = Math.min(PAGE_MAX, Math.max(1, Number(q.pageSize) || PAGE));
    const v = await registerVisibility(db);
    const b = build(q, undefined, v);
    const dir = q.dir === 'desc' ? 'DESC' : 'ASC';
    const sort = q.sort && SORTS[q.sort] && shows(v, q.sort, SORT_FIELD) ? q.sort : null;
    const listParams = [...b.params];
    const byCountryName = async () => {
      const codes = (await db.query<{ code: string }>(`SELECT DISTINCT jurisdiction AS code FROM algo_systems`)).rows.map((r) => r.code).sort((x, y) => countryName(x).localeCompare(countryName(y), 'en'));
      listParams.push(codes);
      return `array_position($${listParams.length}::text[], s.jurisdiction)`;
    };
    const rank = b.ts ? `greatest(ts_rank(s.search, to_tsquery('simple', $${b.ts})), ts_rank(s.search_fold, to_tsquery('simple', aip_fold($${b.ts}))))` : '';
    // Without q and without sort the default is `official`: official register entries first, then the other kinds, each by country name and system name.
    const official = async (d: string) => `${KIND_ORDER} ${d} NULLS LAST, ${await byCountryName()}, ${NAME_KEY}, s.id`;
    const order = sort === 'official' ? await official(dir) : sort ? `${SORTS[sort] === COUNTRY_ORDER ? await byCountryName() : SORTS[sort]} ${dir} NULLS LAST, ${NAME_KEY}, s.id`
      : b.ts ? `${rank} DESC, ${NAME_KEY}, s.id` : await official(dir);
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${sysFor(b.where)} WHERE ${b.where}`, b.params)).rows[0]!.n;
    // A page beyond the last one is answered with the last page (the totals stay right), never with an empty list at an impossible offset.
    const page = Math.min(Math.max(1, Number(q.page) || 1), Math.max(1, Math.ceil(total / pageSize)));
    // When neither the filters nor the order read the public coding (pc) or the source (src), the page is chosen from
    // algo_systems alone and only its rows are joined (the same rows in the same order; 55 → 25 ms for the first page).
    const items = (await db.query<any>(sysFor(b.where, order) === SYS || order.includes('src.')
      ? `SELECT ${LIST_COLS} FROM ${SYS} JOIN algo_sources src ON src.id = s.source_id WHERE ${b.where} ORDER BY ${order} LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`
      : `SELECT ${LIST_COLS} FROM (SELECT s.* FROM algo_systems s WHERE ${b.where} ORDER BY ${order} LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}) s ${PUBLIC_JOIN}
          JOIN algo_sources src ON src.id = s.source_id ORDER BY ${order}`, listParams)).rows;
    const facets: Record<string, { code: string; label: string; n: number }[]> = {};
    if (q.facets !== '0') {
      const names = new Map((await db.query<{ id: string; name: string }>(`SELECT id, name FROM algo_sources WHERE ingested`)).rows.map((r) => [r.id, r.name]));
      for (const [name, f] of Object.entries(FACETS)) {
        if (!shows(v, name)) continue;
        const fb = build(q, name, v);
        const rows = (await db.query<{ code: string; n: number }>(`SELECT ${f.col} AS code, count(*)::int AS n FROM ${sysFor(f.col, fb.where)} WHERE ${fb.where} GROUP BY 1 ORDER BY 2 DESC, 1`, fb.params)).rows;
        // A withheld keyword-rule value counts under code null ("not yet checked"); it cannot be chosen as a filter.
        facets[name] = rows.map((r) => ({ code: r.code, n: r.n, label: r.code == null ? WITHHELD_LABEL : name === 'country' ? countryName(r.code) : name === 'kind' ? kindLabel(r.code) ?? r.code : name === 'source' ? names.get(r.code) ?? r.code : labelOf(f.labels!, r.code) ?? r.code }));
      }
    }
    cache(c);
    return c.json({ total, page, pageSize, pages: Math.ceil(total / pageSize), sort: sort ?? (b.ts ? 'relevance' : 'official'), dir: dir.toLowerCase(), items: items.map(listItem(v)), facets });
  });

  app.get('/systems/:id', async (c) => {
    const id = c.req.param('id').toUpperCase();
    if (!/^AR-[0-9A-F]{6,16}$/.test(id)) return c.json({ error: 'not_found' }, 404);
    const row = (await db.query<any>(`SELECT s.*, ${PUBLIC_COLS}, src.name AS source_name, src.owner AS source_owner, src.licence AS source_licence, src.url AS source_url, src.refresh_mode, src.last_refreshed, src.last_refresh_status
      FROM ${SYS} JOIN algo_sources src ON src.id = s.source_id WHERE s.id = $1 AND ${VISIBLE}`, [id])).rows[0];
    if (!row) return c.json({ error: 'not_found' }, 404);
    const r = withPublicCoding(row);   // policy area, function, role in decisions: the public values (a keyword-rule code not yet checked → null, basis not_checked)
    const dups = (await db.query<any>(`SELECT s.id, s.name_original, s.public_body, s.kind, s.source_id, src.name AS source_name, s.withdrawn_at FROM algo_systems s JOIN algo_sources src ON src.id = s.source_id
      WHERE (s.id = $2 OR s.possible_duplicate_of = $1) AND ${VISIBLE} ORDER BY s.id`, [id, r.possible_duplicate_of])).rows;
    const history = (await db.query<any>(`SELECT ch.snapshot, ch.change, ch.fields, ch.created_at FROM algo_changes ch WHERE ch.system_id = $1 AND ${PUBLIC_CHANGE_SQL} ORDER BY ch.id DESC`, [id])).rows;
    // M2.10, approved by the owner on 24 Nov 2026 (A5.1): the basis in force of each coded field (a current confirmation by a
    // person → human_confirmed). Field, code and basis only — never who confirmed it, when or the note. Behind the switch.
    // Policy area, function and role in decisions come from the public values (withheld keyword-rule codes stay null, basis not_checked).
    const provenance = (await getSetting<boolean>(db, 'publication.register_provenance_public'))
      ? (await db.query<{ field: string; code: string | null; basis: string | null }>(`SELECT field, code, basis FROM algo_coding_provenance WHERE system_id = $1 ORDER BY field`, [id])).rows
        .map((p) => { const w = WITHHELD_FIELDS.find(([f]) => f === p.field); return w ? { field: p.field, code: r[w[0]] ?? null, basis: r[w[1]] ?? null } : p; })
      : null;
    c.header('Cache-Control', 'no-cache');
    const v = await registerVisibility(db);
    return c.json(visible(v, {
      id: r.id, kind: r.kind, kind_label: kindLabel(r.kind), country: r.jurisdiction, country_name: countryName(r.jurisdiction), name: r.name_original, role: r.automation_level,
      ...Object.fromEntries(SPEC_FIELDS.map((f) => [f, f === 'retrieved_at' ? iso(r[f]) : r[f] ?? null])),
      language_name: languageName(r.language),
      labels: { kind: kindLabel(r.kind), level: labelOf(LEVELS, r.level), public_body_type: labelOf(BODY_TYPES, r.public_body_type), status: labelOf(STATUSES, r.status), developer_type: labelOf(DEVELOPER_TYPES, r.developer_type),
        impact_assessment: labelOf(YES_NO, r.impact_assessment), personal_data: labelOf(YES_NO, r.personal_data), policy_area: labelOf(POLICY_AREAS, r.policy_area), policy_area_basis: labelOf(BASES, r.policy_area_basis),
        function: labelOf(FUNCTIONS, r.function), function_basis: labelOf(BASES, r.function_basis), technology: labelOf(TECHNOLOGIES, r.technology), technology_basis: labelOf(BASES, r.technology_basis),
        automation_level: labelOf(AUTOMATION_LEVELS, r.automation_level), automation_basis: labelOf(BASES, r.automation_basis) },
      source: { id: r.source_id, name: r.source_name, owner: r.source_owner, licence: r.source_licence, url: r.source_url, kind: r.kind, refresh_mode: r.refresh_mode, last_refreshed: iso(r.last_refreshed), last_refresh_status: r.last_refresh_status },
      possible_duplicates: dups.map((d) => ({ id: d.id, name: d.name_original, public_body: d.public_body, kind: d.kind, kind_label: kindLabel(d.kind), source_id: d.source_id, source_name: d.source_name, withdrawn_at: iso(d.withdrawn_at) })),
      first_seen: r.first_seen, last_seen: r.last_seen, withdrawn_at: iso(r.withdrawn_at),
      // Track B1 (migration 388): the register's own "first published" date, where a backfill filled it from the source,
      // and the evidence of every backfilled field (quotation, source, archived copy, check result; not yet reviewed by a person).
      ...(r.first_published ? { first_published: r.first_published } : {}),
      field_provenance: await publicFieldProvenance(db, 'algo_systems', id, { shows: (f) => f === 'first_published' || v.shows(f), labels: FIELD_LABELS }),
      history: history.map((h) => ({ snapshot: h.snapshot, change: h.change, date: iso(h.created_at), fields: publicChangeFields(h.fields).filter((f: any) => v.shows(f.field)).map((f: any) => ({ field: f.field, label: FIELD_LABELS[f.field] ?? f.field, from: f.from ?? null, to: f.to ?? null })) })),
      ...(provenance ? { coding_provenance: provenance.filter((p) => v.shows(p.field)).map((p) => ({ field: p.field, code: p.code ?? null, basis: p.basis ?? 'not_coded' })) } : {}),
    } as Record<string, any>));
  });

  // ---------------------------------------------------------------- countries
  app.get('/countries', async (c) => { cache(c); return c.json(await countryRows(LIVE, [])); });

  app.get('/countries/:code', async (c) => {
    const code = c.req.param('code').toUpperCase();
    if (!/^[A-Z]{2}$/.test(code)) return c.json({ error: 'not_found' }, 404);
    const scope = `${LIVE} AND s.jurisdiction = $1`, params = [code];
    const row = (await countryRows(scope, params))[0];
    const coverage = (await db.query<any>(`SELECT * FROM algo_coverage WHERE iso2 = $1 ORDER BY position`, [code])).rows;
    if (!row && !coverage.length) return c.json({ error: 'not_found' }, 404);
    const sources = (await db.query<any>(`${SOURCES_SQL} WHERE src.id IN (SELECT DISTINCT source_id FROM algo_systems s WHERE s.jurisdiction = $1 AND ${VISIBLE}) OR src.jurisdiction = $1 ORDER BY x.n DESC NULLS LAST, src.name`, [code])).rows;
    const landscape = (await db.query<any>(`SELECT * FROM algo_landscape WHERE country = $1 OR country = $2 ORDER BY position`, [code, countryName(code)])).rows;
    const official = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM algo_systems s WHERE ${scope} AND s.kind = 'official_register'`, params)).rows[0]!.n;
    const v = await registerVisibility(db);
    cache(c);
    return c.json({ code, name: countryName(code),
      totals: { systems: row?.n ?? 0, official_entries: official, public_bodies: row?.bodies ?? 0, sources: row?.sources ?? 0, national: row?.national ?? 0, regional: row?.regional ?? 0, local: row?.local ?? 0, other: row?.other ?? 0 },
      ...(await breakdowns(db, scope, params, v)), transparency: await transparency(db, scope, params),
      sources: sources.map(sourceItem), top_bodies: (await topBodies(db, scope, params, 20)).map(({ name, n }) => ({ name, n })),
      coverage: coverage.map(coverageItem), landscape: landscape.map(landscapeItem) });
  });

  // ---------------------------------------------------------------- sources
  app.get('/sources', async (c) => {
    const rows = (await db.query<any>(`${SOURCES_SQL} ORDER BY src.ingested DESC, x.n DESC NULLS LAST, src.position`)).rows;
    const n = (f: (s: any) => boolean) => rows.filter(f).length;
    cache(c);
    return c.json({ totals: { listed: rows.length, ingested: n((s) => s.ingested), not_ingested: n((s) => !s.ingested), automatic: n((s) => s.refresh_mode === 'automatic'), manual: n((s) => s.refresh_mode === 'manual') },
      items: rows.map(sourceItem) });
  });

  app.get('/sources/:id', async (c) => {
    const id = c.req.param('id');
    if (!/^[a-z0-9-]{2,60}$/.test(id)) return c.json({ error: 'not_found' }, 404);
    const s = (await db.query<any>(`${SOURCES_SQL} WHERE src.id = $1`, [id])).rows[0];
    if (!s) return c.json({ error: 'not_found' }, 404);
    const scope = `${LIVE} AND s.source_id = $1`, params = [id];
    const total = s.n ?? 0;
    const fill = total ? (await db.query<any>(`SELECT ${['description_original', 'start_date', 'developer', 'src_risk_label', 'human_oversight_original', 'legal_basis_original', 'src_category', 'name_en']
      .map((f) => `count(*) FILTER (WHERE s.${f} IS NOT NULL)::int AS ${f}`).join(', ')},
      ${['status', 'impact_assessment', 'personal_data', 'technology'].map((f) => `count(*) FILTER (WHERE s.${f} <> 'not_stated')::int AS ${f}`).join(', ')},
      count(*) FILTER (WHERE pc.automation_level <> 'not_stated')::int AS automation_level,
      ${['policy_area', 'function'].map((f) => `count(*) FILTER (WHERE pc.${f} <> 'not_coded')::int AS ${f}`).join(', ')} FROM ${SYS} WHERE ${scope}`, params)).rows[0] : {};
    const v = await registerVisibility(db);
    const changes = (await db.query<any>(`${CHANGE_SQL} AND ch.source_id = $1 ORDER BY ch.id DESC LIMIT 20`, [id])).rows.map(changeItem(v));
    cache(c);
    return c.json({ ...sourceItem(s), extra: s.extra ?? {}, ...(total ? await breakdowns(db, scope, params, v) : {}),
      countries: total ? (await countryRows(scope, params)).map(({ code, name, n }) => ({ code, name, n })) : [],
      completeness: Object.entries(fill).map(([field, n]) => ({ field, label: FIELD_LABELS[field] ?? field, n: n as number, pct: pct(n as number, total) })), latest_changes: changes });
  });

  // ---------------------------------------------------------------- landscape, coverage
  app.get('/landscape', async (c) => {
    const rows = (await db.query<any>(`SELECT * FROM algo_landscape ORDER BY country, name`)).rows;
    cache(c, 300);
    return c.json({ total: rows.length, items: rows.map(landscapeItem) });
  });
  app.get('/coverage', async (c) => {
    const rows = (await db.query<any>(`SELECT * FROM algo_coverage ORDER BY position`)).rows;
    const by: Record<string, number> = {};
    for (const r of rows) by[r.result] = (by[r.result] ?? 0) + 1;
    cache(c, 300);
    return c.json({ total: rows.length, by_result: by,
      results: { ingested: 'Register found and taken in', found_not_ingested: 'Register or inventory found, not taken in', none_found: 'No register found', not_checked: 'Not checked individually' },
      items: rows.map(coverageItem) });
  });

  // ---------------------------------------------------------------- changes
  app.get('/changes', async (c) => {
    const q = c.req.query() as Query;
    if (q.type && !CHANGE_TYPES[q.type]) return c.json({ error: 'invalid', field: 'type' }, 400);
    if (q.country && !/^[A-Za-z]{2}$/.test(q.country)) return c.json({ error: 'invalid', field: 'country' }, 400);
    if (q.snapshot && !/^[0-9a-z-]{4,20}$/.test(q.snapshot)) return c.json({ error: 'invalid', field: 'snapshot' }, 400);
    if (q.page && !/^\d{1,6}$/.test(q.page)) return c.json({ error: 'invalid', field: 'page' }, 400);
    const pageSize = 50;
    const where: string[] = ['true'], params: unknown[] = [];
    if (q.snapshot) { params.push(q.snapshot); where.push(`ch.snapshot = $${params.length}`); }
    if (q.type) { params.push(q.type); where.push(`ch.change = $${params.length}`); }
    if (q.country) { params.push(q.country.toUpperCase()); where.push(`s.jurisdiction = $${params.length}`); }
    const snapshots = (await db.query<any>(`SELECT sn.id, sn.kind, sn.data_as_of, sn.imported_at, count(ch.id) FILTER (WHERE ch.change = 'new')::int AS new, count(ch.id) FILTER (WHERE ch.change = 'changed')::int AS changed,
      count(ch.id) FILTER (WHERE ch.change = 'withdrawn')::int AS withdrawn FROM algo_snapshots sn LEFT JOIN algo_changes ch ON ch.snapshot = sn.id AND NOT EXISTS (SELECT 1 FROM algo_systems h WHERE h.id = ch.system_id AND h.hidden_at IS NOT NULL)
        AND ${PUBLIC_CHANGE_SQL} GROUP BY sn.id ORDER BY sn.imported_at DESC, sn.id DESC`)).rows;
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM algo_changes ch JOIN algo_systems s ON s.id = ch.system_id AND s.hidden_at IS NULL WHERE ${PUBLIC_CHANGE_SQL} AND ${where.join(' AND ')}`, params)).rows[0]!.n;
    const page = Math.min(Math.max(1, Number(q.page) || 1), Math.max(1, Math.ceil(total / pageSize)));
    const items = (await db.query<any>(`${CHANGE_SQL} AND ${where.join(' AND ')} ORDER BY ch.id DESC LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`, params)).rows;
    const v = await registerVisibility(db);
    cache(c);
    return c.json({ snapshots: snapshots.map((s) => ({ id: s.id, kind: s.kind, baseline: s.kind === 'baseline', data_as_of: iso(s.data_as_of), date: iso(s.imported_at), new: s.new, changed: s.changed, withdrawn: s.withdrawn })),
      total, page, pageSize, pages: Math.ceil(total / pageSize), items: items.map(changeItem(v)),
      note: 'The first snapshot is the baseline: its systems are the starting point and are not listed as new.' });
  });

  // ---------------------------------------------------------------- methodology
  app.get('/methodology', async (c) => {
    const k = await clock();
    const s = (await db.query<any>(`SELECT count(*)::int AS listed, count(*) FILTER (WHERE ingested)::int AS ingested, count(*) FILTER (WHERE refresh_mode = 'automatic')::int AS automatic,
      count(*) FILTER (WHERE refresh_mode = 'manual')::int AS manual FROM algo_sources`)).rows[0];
    const v = await registerVisibility(db);
    cache(c, 300);
    return c.json({ ...k, ...(await terms(k)),
      what_it_is: 'A database of algorithmic and AI systems that public bodies themselves have declared in official registers and inventories. One row is one system as described in one source entry.',
      caveat: 'The register shows what public bodies declare, not everything they use.',
      limits: LIMITS,
      kinds: Object.entries(KINDS).map(([code, v]) => ({ code, label: v.label, definition: v.definition })),
      codebook: CODEBOOK.filter(([column]) => codebookShown(column, v.hiddenStructure)).map(([column, meaning, kind]) => ({ column, meaning, kind })),
      derived_rules: DERIVED_RULES.filter((r) => r.field.split(/,\s*/).some((f) => v.lists(f))),
      enums: Object.fromEntries(Object.entries(ENUMS).filter(([name]) => v.lists(name)).map(([name, labels]) => [name, Object.entries(labels).map(([code, label]) => ({ code, label }))])),
      update: { schedule: k.schedule, next_update: k.next_update, uses_ai: false, sources: s,
        how: ['On the same day and hour as the Intelligence Hub\'s monthly run, each source that has an automatic download is retrieved again from its official address and compared with the register.',
          'A system that was not in the source before is recorded as new. A system whose published fields changed is recorded as changed, with the old and the new value. A system that is no longer in its source is kept and marked withdrawn, with the date.',
          'If a source cannot be retrieved or its format has changed, its rows stay as they were and the failure is recorded.',
          'Sources without an automatic download are carried forward; each source shows when it was last retrieved.'] },
      ids: 'A system\'s id is derived from its source and its id in that source. It does not change from one monthly snapshot to the next.' });
  });

  // ---------------------------------------------------------------- downloads
  // The register entries of the current filters (as /systems), with the public coded values only (keyword-rule codes
  // withheld, migration 205): one builder for the CSV, the JSON and the R package.
  const exportData = async (c: any) => {
    const q = c.req.query() as Query;
    const bad = invalid(q);
    if (bad) return { error: c.json({ error: 'invalid', field: bad }, 400) };
    if (!(await hit(db, deps.cfg.hashSecret, 'algo-export', c.get('clientKey'), 30, 10))) return { error: c.json({ error: 'rate_limited' }, 429) };
    const v = await registerVisibility(db);
    const cols = EXPORT_COLUMNS.filter(([f]) => v.shows(f));   // the completeness rule: hidden fields are not exported
    const b = build(q, undefined, v);
    const raw = (await db.query<any>(`SELECT s.*, ${PUBLIC_COLS}, (SELECT d.id FROM algo_systems d WHERE d.id = s.possible_duplicate_of AND d.hidden_at IS NULL) AS possible_duplicate_of, src.name AS source_name, src.licence AS source_licence_text FROM ${SYS} JOIN algo_sources src ON src.id = s.source_id WHERE ${b.where} ORDER BY s.jurisdiction, s.source_id, s.body_norm, lower(s.name_original), s.id`, b.params)).rows.map(withPublicCoding);
    const rows = raw.map(exportRow);
    // Each source's licence, as the Register's Sources page shows it (for the R package's README).
    const licences = [...new Map(raw.map((r) => [r.source_id as string, `${r.source_name} (${r.source_id}): ${r.source_licence_text ?? 'licence not stated by the publisher'}`])).values()];
    const snap = await currentSnapshot(db);
    const t = await terms({ snapshot: snap?.id ?? null, data_as_of: iso(snap?.data_as_of) });
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('X-Total-Count', String(rows.length));
    // The licence travels as a header (RFC 8288): the CSV body stays a plain table for parsers.
    const link = licenceLink(t.licence);
    if (link) c.header('Link', link);
    cache(c);
    return { rows, licences, snap, terms: t, q, cols };
  };
  const fileName = (snap: { id: string } | null, ext: string) => `aipolicy-global-algorithm-register-${snap?.id ?? 'export'}.${ext}`;
  app.get('/export.csv', async (c) => {
    const x = await exportData(c);
    if (x.error) return x.error;
    const lines = [x.cols!.map(([f]) => csvCell(FIELD_LABELS[f] ?? f)).join(',')];
    for (const r of x.rows!) lines.push(x.cols!.map(([f]) => csvCell(r[f])).join(','));
    c.header('Content-Type', 'text/csv; charset=utf-8');
    c.header('Content-Disposition', `attachment; filename="${fileName(x.snap!, 'csv')}"`);
    return c.body('\ufeff' + lines.join('\r\n') + '\r\n');
  });
  // The same entries as JSON (as the observatories' export.json): licence and citation at the top, one object per entry.
  app.get('/export.json', async (c) => {
    const x = await exportData(c);
    if (x.error) return x.error;
    c.header('Content-Disposition', `attachment; filename="${fileName(x.snap!, 'json')}"`);
    return c.json({ dataset: 'algorithm-register', exported_at: new Date().toISOString(), snapshot: x.snap?.id ?? null, data_as_of: iso(x.snap?.data_as_of), total: x.rows!.length,
      licence: x.terms!.licence, citation: x.terms!.citation, source_licences: x.licences, fields: x.cols!.map(([name]) => ({ name, label: FIELD_LABELS[name] ?? name })),
      systems: x.rows!.map((r) => Object.fromEntries(x.cols!.map(([f]) => [f, r[f] ?? null]))) });
  });
  // The same entries for R (owner, 24 Nov 2026): data CSV, labelled base-R load.R, codebook, README, checksums.
  app.get('/export.r.zip', async (c) => {
    const x = await exportData(c);
    if (x.error) return x.error;
    const head = x.cols!.map(([f]) => f);
    const pkg = await rPackage({
      dataset: 'algorithm-register', name: await datasetName(db, 'algorithm-register'), version: x.snap?.id ?? null, dataAsOf: iso(x.snap?.data_as_of), generatedAt: new Date(),
      tables: [{ file: 'systems.csv', title: 'Register entries', fields: await fieldsFor(db, 'algorithm-register', 'systems', head, head.map((f) => FIELD_LABELS[f] ?? f)), rows: x.rows!.map((r) => head.map((f) => r[f])) }],
      filters: exportFilters(x.q as Record<string, string>), licence: x.terms!.licence, citation: x.terms!.citation,
      sourceLicence: ['Register entries keep the licence of their register (column source_id). The licences of the registers in this file:', ...x.licences!.map((l) => `  ${l}`)],
      notes: [WITHHELD_RULE, DESCRIPTION_RULE],
      methodologyUrl: 'https://aipolicy.ai/intelligence-hub/algorithm-register/methodology/',
    });
    return c.body(pkg.zip as unknown as ArrayBuffer, 200, zipResponseHeaders(pkg.filename, x.rows!.length));
  });

  app.get('/dataset', async (c) => {
    if (!(await hit(db, deps.cfg.hashSecret, 'algo-dataset', c.get('clientKey'), 20, 60))) return c.json({ error: 'rate_limited' }, 429);
    const snap = await currentSnapshot(db);
    if (!snap) return c.json({ error: 'not_found' }, 404);
    const f = await ensureWorkbook(db);
    const res = fileResponse({ storage_path: f.storage_path, filename: workbookName(snap.id), sha256: f.sha256 });
    if (!res) return c.json({ error: 'not_found' }, 404);
    res.headers.set('Cache-Control', 'public, max-age=300');
    const link = licenceLink((await terms({ snapshot: snap.id, data_as_of: iso(snap.data_as_of) })).licence);
    if (link) res.headers.set('Link', link);
    return res;
  });

  return app;
}
