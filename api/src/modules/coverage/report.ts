// Reading the coverage matrix (M4.11): matrix with filters, drill-down of one cell, the per-dataset population report,
// the export rows, and the coverage limitations people write. Everything is read from what the daily run stored
// (compute.ts); nothing is computed from estimates.
import type { Db } from '../../db.js';
import { biasCellMin } from './compute.js';
import { DATABASE_GROUPS, DATABASES, databaseOf, groupOf, memberOf, observatoryOfSlug, researchPlaceOf } from '../datasets/grouping.js';

/** Phase 1 (7 Dec 2026): where a dataset of the matrix sits in the 8 + 4 grouping (modules/datasets/grouping.ts). */
export function coverageGroupOf(id: string) {
  const d = databaseOf(id), g = groupOf(id), m = memberOf(id);
  if (d && g && m) return { group: g.key, group_heading: g.heading, database: d.key, database_name: d.name, database_number: d.number, part: m.part };
  const o = observatoryOfSlug(id);
  if (o) return { group: 'observatories', group_heading: 'Observatories', database: o.key, database_name: o.name, database_number: null, part: null };
  const r = researchPlaceOf(id);
  return r ? { group: 'research', group_heading: 'Research & Analysis', database: r.key, database_name: r.name, database_number: null, part: null } : null;
}
const rankOf = (id: string) => { const d = databaseOf(id); return d ? d.number * 10 + d.members.findIndex((m) => m.id === id) : 1000; };
const SUMMED = ['records_collected', 'published', 'awaiting_review', 'rejected', 'verified_human'] as const;
/** Per new database: its parts' headline figures added up (a figure that applies to no part stays null, never 0). */
export function groupedTotals(reports: any[]) {
  return DATABASE_GROUPS.map((g) => ({ key: g.key, heading: g.heading, databases: DATABASES.filter((d) => d.group === g.key).map((d) => {
    const parts = reports.filter((r) => d.members.some((m) => m.id === r?.dataset));
    return { key: d.key, number: d.number, name: d.name, datasets: d.members.map((m) => m.id), parts_reported: parts.map((r) => r.dataset),
      ...Object.fromEntries(SUMMED.map((k) => { const xs = parts.map((r) => r[k]).filter((v) => typeof v === 'number'); return [k, xs.length ? xs.reduce((a, b) => a + b, 0) : null]; })) };
  }) }));
}

const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());
export const NO_RECORDS = 'no records collected yet';

export async function latestRun(db: Db) {
  const r = (await db.query<any>(`SELECT id, started_at, finished_at, run_by, ok, error, stats FROM cov_runs WHERE ok ORDER BY id DESC LIMIT 1`)).rows[0];
  const last = (await db.query<any>(`SELECT id, started_at, finished_at, ok, error FROM cov_runs ORDER BY id DESC LIMIT 1`)).rows[0];
  return { run: r ? { ...r, id: Number(r.id), started_at: iso(r.started_at), finished_at: iso(r.finished_at) } : null,
    last_attempt: last ? { ...last, id: Number(last.id), started_at: iso(last.started_at), finished_at: iso(last.finished_at) } : null };
}

export async function datasetsOfMatrix(db: Db) {
  return (await db.query<any>(`SELECT d.id, d.name, d.short_name, d.status, d.public, d.aggregate_only FROM ds_datasets d WHERE EXISTS (SELECT 1 FROM cov_cells c WHERE c.dataset = d.id) ORDER BY d.number NULLS LAST, d.id`)).rows;
}

export interface MatrixQuery { dataset?: string; region?: string; kind?: string; q?: string; show?: string }
/** Rows = jurisdictions, columns = datasets. Compact cells (records, published, sources, primary-source flag). */
export async function matrix(db: Db, q: MatrixQuery) {
  const w: string[] = ['true'], p: unknown[] = [];
  if (q.kind && ['country', 'supranational', 'international', 'subnational', 'unrecorded'].includes(q.kind)) { p.push(q.kind); w.push(`j.kind = $${p.length}`); }
  else w.push(`j.kind <> 'subnational'`);
  if (q.region) { p.push(q.region); w.push(`c.region = $${p.length}`); }
  if (q.q && q.q.trim()) { p.push(`%${q.q.trim().slice(0, 60).replace(/[%_\\]/g, (m) => '\\' + m)}%`); w.push(`(j.name ILIKE $${p.length} OR j.code ILIKE $${p.length})`); }
  const juris = (await db.query<any>(`SELECT j.code, j.name, j.kind, j.country, coalesce(c.region, pc.region) AS region, coalesce(c.subregion, pc.subregion) AS subregion
      FROM cov_jurisdictions j LEFT JOIN countries c ON c.code = j.code LEFT JOIN countries pc ON pc.code = j.country WHERE ${w.join(' AND ')}
      ORDER BY CASE j.kind WHEN 'supranational' THEN 0 WHEN 'international' THEN 1 WHEN 'unrecorded' THEN 3 ELSE 2 END, j.name`, p)).rows;
  const codes = juris.map((j) => j.code);
  const cells = (await db.query<any>(`SELECT jurisdiction, dataset, records_collected, published, extracted, awaiting_review, sources_registered, sources_official, sources_collected,
      sources_success_recorded, sources_suggested, primary_source_coverage, suppressed, last_collection_at FROM cov_cells WHERE jurisdiction = ANY($1::text[])`, [codes])).rows;
  const by = new Map<string, Record<string, any>>();
  for (const c of cells) {
    const m = by.get(c.jurisdiction) ?? {};
    m[c.dataset] = { records: c.records_collected, published: c.published, extracted: c.extracted, awaiting: c.awaiting_review, sources: c.sources_registered, official: c.sources_official,
      collected_sources: c.sources_collected, success_recorded: c.sources_success_recorded, suggested: c.sources_suggested, primary: c.primary_source_coverage, suppressed: c.suppressed,
      last: iso(c.last_collection_at), label: c.suppressed ? `fewer than ${biasCellMin()} (withheld)` : (c.records_collected ?? 0) === 0 ? NO_RECORDS : null };
    by.set(c.jurisdiction, m);
  }
  const subs = new Map((await db.query<any>(`SELECT country, count(*)::int AS n FROM cov_jurisdictions WHERE kind = 'subnational' GROUP BY 1`)).rows.map((r) => [r.country, r.n]));
  let rows = juris.map((j) => ({ ...j, subnational_units: subs.get(j.code) ?? 0, cells: by.get(j.code) ?? {} }));
  const ds = q.dataset;
  if (q.show === 'with_records') rows = rows.filter((r) => Object.entries(r.cells).some(([d, c]: any) => (!ds || d === ds) && ((c.records ?? 0) > 0 || c.suppressed)));
  if (q.show === 'no_records') rows = rows.filter((r) => Object.entries(r.cells).every(([d, c]: any) => (ds && d !== ds) || ((c.records ?? 0) === 0 && !c.suppressed)));
  if (q.show === 'no_primary') rows = rows.filter((r) => Object.entries(r.cells).every(([d, c]: any) => (ds && d !== ds) || !c.primary));
  if (q.kind !== 'unrecorded') rows = rows.filter((r) => r.kind !== 'unrecorded' || Object.values(r.cells).some((c: any) => (c.records ?? 0) > 0));
  const regions = (await db.query<{ region: string }>(`SELECT DISTINCT region FROM countries WHERE region IS NOT NULL ORDER BY 1`)).rows.map((r) => r.region);
  return { ...(await latestRun(db)), datasets: await datasetsOfMatrix(db), regions, rows, total: rows.length, no_records_label: NO_RECORDS };
}

/** One jurisdiction × dataset: every figure, the sources behind it, pending suggestions, sub-national units, limitations. */
export async function cellDetail(db: Db, jurisdiction: string, dataset: string) {
  const j = (await db.query<any>(`SELECT * FROM cov_jurisdictions WHERE code = $1`, [jurisdiction])).rows[0];
  if (!j) return null;
  const cell = (await db.query<any>(`SELECT * FROM cov_cells WHERE jurisdiction = $1 AND dataset = $2`, [jurisdiction, dataset])).rows[0] ?? null;
  const dsRow = (await db.query<any>(`SELECT id, name, status FROM ds_datasets WHERE id = $1`, [dataset])).rows[0];
  if (!dsRow) return null;
  const sub = j.kind === 'subnational';
  const sources = (await db.query<any>(`SELECT s.id, s.name, s.category, s.official, s.authority_tier, s.access, s.enabled, s.trusted, s.languages, s.connector, s.last_success_at,
      (SELECT max(a.finished_at) FROM src_attempts a WHERE a.source_id = s.id AND a.kind = 'collection' AND a.ok) AS last_ok_attempt,
      (SELECT count(*)::int FROM src_attempts a WHERE a.source_id = s.id AND a.kind = 'collection') AS attempts
    FROM src_sources s WHERE $2 = ANY(s.datasets) AND ${sub ? 's.jurisdiction = $1' : 's.country = $1'} ORDER BY s.official DESC, s.authority_tier, s.name LIMIT 200`, [jurisdiction, dataset])).rows;
  const suggestions = sub ? [] : (await db.query<any>(`SELECT id, url, name, kind, found_by, official, free_public FROM src_suggestions WHERE status = 'pending' AND country = $1 AND $2 = ANY(datasets) ORDER BY seen DESC LIMIT 50`, [jurisdiction, dataset])).rows;
  const units = sub ? [] : (await db.query<any>(`SELECT j.code, j.name, c.records_collected, c.published, c.sources_registered FROM cov_jurisdictions j LEFT JOIN cov_cells c ON c.jurisdiction = j.code AND c.dataset = $2
      WHERE j.kind = 'subnational' AND j.country = $1 ORDER BY coalesce(c.records_collected, 0) DESC, j.name LIMIT 200`, [jurisdiction, dataset])).rows;
  const limitations = (await db.query<any>(`SELECT dataset, text, updated_by, updated_at FROM cov_limitations WHERE jurisdiction = $1 AND dataset IN ($2, '*')`, [jurisdiction, dataset])).rows
    .map((r) => ({ ...r, updated_at: iso(r.updated_at) }));
  return {
    jurisdiction: j, dataset: dsRow,
    cell: cell ? { ...cell, run_id: Number(cell.run_id), last_collection_at: iso(cell.last_collection_at),
      label: cell.suppressed ? `fewer than ${biasCellMin()} reports: counts withheld` : (cell.records_collected ?? 0) === 0 ? NO_RECORDS : null } : null,
    sources: sources.map((s) => ({ ...s, last_success_at: iso(s.last_success_at), last_ok_attempt: iso(s.last_ok_attempt) })),
    suggestions: suggestions.map((s) => ({ ...s, id: Number(s.id) })), subnational_units: units, limitations,
  };
}

export async function populationReport(db: Db) {
  const day = (await db.query<{ day: string }>(`SELECT max(day)::text AS day FROM cov_dataset_days`)).rows[0]?.day ?? null;
  const rows = day ? (await db.query<any>(`SELECT r.report FROM cov_dataset_days r LEFT JOIN ds_datasets d ON d.id = r.dataset WHERE r.day = $1 ORDER BY d.number NULLS LAST, r.dataset`, [day])).rows.map((r) => r.report) : [];
  // History of the headline figures per dataset (last 60 run days).
  const history = (await db.query<any>(`SELECT day::text AS day, dataset, report->'records_collected' AS records, report->'published' AS published, report->'countries_covered' AS countries,
      report->'countries_with_primary_source_coverage' AS primary FROM cov_dataset_days WHERE day > current_date - 60 ORDER BY day, dataset`)).rows;
  const datasets = rows.map((r, i) => ({ r, i })).sort((a, b) => rankOf(a.r?.dataset) - rankOf(b.r?.dataset) || a.i - b.i)
    .map(({ r }) => ({ ...r, grouping: coverageGroupOf(r?.dataset) }));
  return { ...(await latestRun(db)), day, datasets, groups: groupedTotals(datasets), history };
}

export async function setLimitation(db: Db, jurisdiction: string, dataset: string, text: string, actor: string) {
  if (!text.trim()) { await db.query(`DELETE FROM cov_limitations WHERE jurisdiction = $1 AND dataset = $2`, [jurisdiction, dataset]); return { removed: true }; }
  await db.query(`INSERT INTO cov_limitations (jurisdiction, dataset, text, updated_by) VALUES ($1,$2,$3,$4)
    ON CONFLICT (jurisdiction, dataset) DO UPDATE SET text = EXCLUDED.text, updated_by = EXCLUDED.updated_by, updated_at = now()`, [jurisdiction, dataset, text.trim(), actor]);
  return { removed: false };
}

// ------------------------------------------------------------------ export rows (CSV and Excel)

export const REPORT_COLUMNS: [string, string][] = [
  ['dataset', 'Dataset id'], ['name', 'Dataset'], ['group_heading', 'Group'], ['database_name', 'Shown in'], ['status', 'Status'], ['sources_identified', 'Sources identified'], ['sources_suggested', 'Sources suggested (pending review)'],
  ['sources_registered', 'Sources registered'], ['sources_official', 'Official sources'], ['sources_collected', 'Sources collected (successful attempt)'],
  ['sources_success_recorded', 'Sources with a success recorded by their collector'], ['sources_not_collected', 'Sources not collected'], ['sources_paid', 'Not collected: paid access'],
  ['languages', 'Source languages'], ['candidates', 'Candidates'], ['records_collected', 'Records collected'], ['extracted', 'Extracted'], ['valid', 'Passing validation'],
  ['verified_human', 'Verified: reviewed individually by a person'], ['verified_dimensions', 'Verified, per dimension'], ['published', 'Published'], ['awaiting_review', 'Awaiting review'],
  ['rejected', 'Rejected'], ['unresolved_duplicates', 'Unresolved duplicates'], ['records_without_jurisdiction', 'Records without a jurisdiction'], ['countries_covered', 'Countries covered (records collected)'],
  ['countries_with_primary_source_coverage', 'Countries with primary-source coverage'], ['countries_no_records_yet', 'Countries: no records collected yet'], ['countries_listed', 'Countries listed'],
  ['subnational_units_covered', 'Sub-national units with records'], ['last_collection_at', 'Last collection'], ['known_gaps', 'Known gaps'], ['limitations', 'Limitations (written by a person)'],
];
export const MATRIX_COLUMNS: [string, string][] = [
  ['jurisdiction', 'Jurisdiction code'], ['jurisdiction_name', 'Jurisdiction'], ['kind', 'Kind'], ['country', 'Country (sub-national units)'], ['dataset', 'Dataset'],
  ['sources_identified', 'Sources identified'], ['sources_registered', 'Sources registered'], ['sources_official', 'Official sources'], ['sources_collected', 'Sources collected'],
  ['sources_success_recorded', 'Sources with a success recorded'], ['sources_not_collected', 'Sources not collected'], ['languages', 'Languages'], ['records_collected', 'Records collected'],
  ['candidates', 'Candidates'], ['extracted', 'Extracted'], ['valid', 'Passing validation'], ['verified_human', 'Verified (individually reviewed)'], ['primary_source_records', 'Records backed by an official primary source'],
  ['published', 'Published'], ['awaiting_review', 'Awaiting review'], ['rejected', 'Rejected'], ['unresolved_duplicates', 'Unresolved duplicates'],
  ['primary_source_coverage', 'Primary-source coverage'], ['last_collection_at', 'Last collection'], ['status_label', 'Note'], ['limitations', 'Limitations'],
];
const NA = 'not applicable';
export async function exportRows(db: Db) {
  const rep = await populationReport(db);
  const report = rep.datasets.map((r: any) => ({ ...r, group_heading: r.grouping?.group_heading ?? '', database_name: r.grouping?.database_name ?? '', languages: (r.languages ?? []).join('; '), known_gaps: (r.known_gaps ?? []).join(' | '),
    verified_dimensions: Object.entries(r.verified ?? {}).map(([k, n]) => `${k}: ${n}`).join('; '),
    ...Object.fromEntries(['candidates', 'records_collected', 'extracted', 'valid', 'verified_human', 'published', 'awaiting_review', 'rejected', 'unresolved_duplicates', 'records_without_jurisdiction'].map((k) => [k, r[k] ?? NA])) }));
  const limits = new Map((await db.query<any>(`SELECT jurisdiction || '|' || dataset AS k, text FROM cov_limitations`)).rows.map((r) => [r.k, r.text]));
  const cells = (await db.query<any>(`SELECT c.*, j.name AS jurisdiction_name, j.kind, j.country FROM cov_cells c JOIN cov_jurisdictions j ON j.code = c.jurisdiction LEFT JOIN ds_datasets d ON d.id = c.dataset
      ORDER BY CASE j.kind WHEN 'subnational' THEN 1 WHEN 'unrecorded' THEN 2 ELSE 0 END, j.name, d.number NULLS LAST`)).rows;
  const matrixRows = cells.map((c) => ({
    ...Object.fromEntries(['records_collected', 'candidates', 'extracted', 'valid', 'verified_human', 'primary_source_records', 'published', 'awaiting_review', 'rejected', 'unresolved_duplicates']
      .map((k) => [k, c.suppressed ? 'withheld' : c[k] ?? NA])),
    jurisdiction: c.jurisdiction, jurisdiction_name: c.jurisdiction_name, kind: c.kind, country: c.country, dataset: c.dataset,
    sources_identified: c.sources_identified, sources_registered: c.sources_registered, sources_official: c.sources_official, sources_collected: c.sources_collected,
    sources_success_recorded: c.sources_success_recorded, sources_not_collected: c.sources_not_collected, languages: (c.languages ?? []).join('; '),
    primary_source_coverage: c.primary_source_coverage ? 'yes' : 'no', last_collection_at: iso(c.last_collection_at),
    status_label: c.suppressed ? `fewer than ${biasCellMin()}: withheld` : (c.records_collected ?? 0) === 0 ? NO_RECORDS : '',
    limitations: [limits.get(`${c.jurisdiction}|${c.dataset}`), limits.get(`${c.jurisdiction}|*`)].filter(Boolean).join(' | '),
  }));
  return { run: rep.run, day: rep.day, report, matrix: matrixRows };
}

/** RFC 4180 CSV; a cell that starts like a formula is prefixed so a spreadsheet never runs it. */
export function toCsv(columns: [string, string][], rows: Record<string, unknown>[]) {
  const cell = (v: unknown) => {
    let s = v == null ? '' : String(v);
    if (/^\s*[=+\-@]/.test(s)) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [columns.map(([, h]) => cell(h)).join(','), ...rows.map((r) => columns.map(([k]) => cell(r[k])).join(','))].join('\r\n') + '\r\n';
}
