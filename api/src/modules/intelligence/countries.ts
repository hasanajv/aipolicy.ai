// Country profiles (M5.3; brief §9) and side-by-side comparisons of jurisdictions (M5.6), from published data only.
//
// Per jurisdiction in scope and per public database: the number of PUBLISHED records (counted live with the database's own
// public filter), the latest published records, the date of the latest public update, and primary-source coverage (from
// the latest daily coverage run, dated); the Bias Registry only in aggregate under its public rule; governance indicators
// only where a researcher approved the indicator, each on its own; and an explicit "missing coverage" section. A database
// without published records for the jurisdiction reads "no records published yet" — never "no activity".
//
// Never a rank, a score, an index or a total across databases. Lists of jurisdictions are ordered by name.
import type { Db } from '../../db.js';
import { adapterOf, iso, provenanceOf, publicDatasets, type Adapter, type PublicDataset } from './datasets.js';
import { biasRegistryCounts, NO_RECORDS_PUBLISHED } from '../coverage/public.js';
import { NOTES, WORDING } from './notes.js';
import { indicatorRows, publicIndicator, publicObservation, publicObservations, notCollected } from '../datasets/governance-implementation/public.js';

export interface CountOptions { registryPublicMin: number; registryCellMin: number }
export const LATEST_RECORDS = 5;
export const MAX_COMPARE = 6;

export interface Jurisdiction { code: string; name: string; kind: string; region: string | null; subregion: string | null }

/** Jurisdictions in scope: the countries list (countries, the EU, international), by name. */
export async function jurisdictionsInScope(db: Db): Promise<Jurisdiction[]> {
  return (await db.query<Jurisdiction>(`SELECT code, name, kind, region, subregion FROM countries WHERE kind IN ('country','supranational','international')`)).rows
    .sort((a, b) => a.name.localeCompare(b.name, 'en') || a.code.localeCompare(b.code));   // by name, the same collation everywhere
}
export async function jurisdiction(db: Db, code: string): Promise<Jurisdiction | null> {
  if (!/^[A-Za-z]{2,3}$/.test(code)) return null;
  return (await db.query<Jurisdiction>(`SELECT code, name, kind, region, subregion FROM countries WHERE code = $1 AND kind IN ('country','supranational','international')`, [code.toUpperCase()])).rows[0] ?? null;
}

async function coverageRun(db: Db) {
  const r = (await db.query<any>(`SELECT id, finished_at FROM cov_runs WHERE ok ORDER BY id DESC LIMIT 1`)).rows[0];
  return r ? { id: Number(r.id), at: iso(r.finished_at) } : null;
}
/** Primary-source coverage per (jurisdiction, dataset) from the latest coverage run; null when no run exists yet. */
async function primaryCoverage(db: Db, codes: string[]) {
  const run = await coverageRun(db);
  const m = new Map<string, boolean>();
  if (run) for (const c of (await db.query<any>(`SELECT jurisdiction, dataset, primary_source_coverage FROM cov_cells WHERE run_id = $1 AND jurisdiction = ANY($2::text[])`, [run.id, codes])).rows)
    m.set(`${c.jurisdiction}|${c.dataset}`, !!c.primary_source_coverage);
  return { run, get: (j: string, d: string) => (run ? m.get(`${j}|${d}`) ?? false : null) };
}

/** Published records per jurisdiction for one database: count and latest public update. */
export async function countsByJurisdiction(db: Db, a: Adapter, codes: string[] | null = null) {
  const p: unknown[] = [];
  let w = a.where;
  if (codes) { p.push(codes); w += ` AND ${a.countryExpr} = ANY($1::text[])`; }
  const rows = (await db.query<any>(`SELECT ${a.countryExpr} AS j, count(*)::int AS n, max(${a.updatedExpr}) AS u FROM ${a.from} WHERE ${w} GROUP BY 1`, p)).rows;
  return new Map(rows.filter((r) => r.j).map((r) => [String(r.j), { published: Number(r.n), latest_update: iso(r.u) }]));
}

async function latestRecords(db: Db, a: Adapter, code: string) {
  const rows = (await db.query<any>(`SELECT ${a.idExpr} AS id, ${a.titleExpr} AS title, ${a.publishedExpr} AS p, ${a.updatedExpr} AS u, ${a.yearExpr} AS y FROM ${a.from}
    WHERE ${a.where} AND ${a.countryExpr} = $1 ORDER BY ${a.publishedExpr} DESC NULLS LAST, ${a.idExpr} LIMIT ${LATEST_RECORDS}`, [code])).rows;
  return rows.map((r) => ({ id: String(r.id), title: r.title, url: a.page(String(r.id)), published_at: iso(r.p), updated_at: iso(r.u), year: r.y == null ? null : Number(r.y) }));
}

/** Governance indicators for one jurisdiction: approved indicators only, each on its own (observation or "not collected"). */
async function governanceBlock(db: Db, ds: PublicDataset | undefined, j: Jurisdiction, at: string) {
  if (!ds) return null;
  const rawRows = await indicatorRows(db, { status: 'approved' });
  const inds = rawRows.map(publicIndicator);
  const obs = await publicObservations(db, { jurisdiction: j.code });
  const byInd = new Map<string, any[]>();
  for (const o of obs) byInd.set(o.indicator_id, [...(byInd.get(o.indicator_id) ?? []), o]);
  const raw = new Map(rawRows.map((i) => [i.id, i]));
  return {
    dataset: ds.id, name: ds.name, page_url: `/governance-implementation/jurisdiction/?code=${encodeURIComponent(j.code)}`,
    indicators_approved: inds.length,
    indicators: inds.map((i) => ({
      id: i.id, name: i.name, dimension: i.dimension, dimension_label: i.dimension_label, layer: i.layer, layer_label: i.layer_label, unit: i.unit,
      observations: (byInd.get(i.id) ?? []).length ? (byInd.get(i.id) ?? []).map((o) => publicObservation(o, raw.get(i.id)!) as Record<string, unknown>) : [notCollected(i.id, j.code, j.name) as Record<string, unknown>],
    })),
    note: NOTES.governance,
    provenance: { dataset: ds.id, counted_from: 'gov_public_observations', method: 'read live from the observations a person confirmed for indicators a researcher approved', counted_at: at,
      rules: { published: 'observations confirmed by a person for an approved indicator, coded under its approved version', jurisdiction: 'the jurisdiction of the observation' } },
  };
}

/** One country profile. */
export async function countryProfile(db: Db, j: Jurisdiction, o: CountOptions) {
  const at = new Date().toISOString();
  const datasets = await publicDatasets(db);
  const cov = await primaryCoverage(db, [j.code]);
  const bias = datasets.some((d) => d.id === 'bias-registry') ? await biasRegistryCounts(db, o) : null;
  const blocks: any[] = [];
  for (const d of datasets) {
    if (d.id === 'governance-implementation') continue;   // its own section: indicators, never a record count
    if (d.id === 'bias-registry') {
      const n = bias!.live ? bias!.byCountry.get(j.code) ?? 0 : null;
      const withheld = !bias!.live ? 'below_publication_threshold' : n! < o.registryCellMin ? 'fewer_than_cell_min' : null;
      blocks.push({ dataset: d.id, name: d.name, short_name: d.short_name, page_url: d.page_url, methodology_url: d.methodology_url, aggregate_only: true,
        published: withheld ? null : n, withheld, cell_min: o.registryCellMin, latest_update: null, latest_records: [], primary_source_coverage: null, note: NOTES.bias_registry,
        provenance: { dataset: d.id, counted_from: 'reports (aggregate only)', method: 'counted live under the Registry\'s public rule', counted_at: at,
          rules: { published: 'reports whose authors agreed to an aggregated summary, not declined, merged or coded "not credible"; nothing below the publication threshold; any country count below the small-count rule withheld' } } });
      continue;
    }
    const a = adapterOf(d.id);
    if (!a) continue;
    const c = (await countsByJurisdiction(db, a, [j.code])).get(j.code) ?? { published: 0, latest_update: null };
    const extra: Record<string, unknown> = {};
    if (d.id === 'law-and-standards') {
      const n = (await db.query<any>(`SELECT count(*)::int AS n FROM intel_institutions WHERE state = 'published' AND deleted_at IS NULL AND country = $1`, [j.code])).rows[0].n;
      extra.institutions = { published: n, provenance: { dataset: d.id, counted_from: 'intel_institutions', method: 'counted live', counted_at: at, rules: { published: 'published institutions of the jurisdiction' } } };
    }
    blocks.push({
      dataset: d.id, name: d.name, short_name: d.short_name, page_url: d.page_url, methodology_url: d.methodology_url, record_unit: d.record_unit,
      published: c.published, label: c.published ? null : NO_RECORDS_PUBLISHED, latest_update: c.latest_update,
      latest_records: c.published ? await latestRecords(db, a, j.code) : [],
      primary_source_coverage: cov.get(j.code, d.id), ...extra,
      provenance: provenanceOf(a, at, { primary_source_coverage: cov.run ? `from the daily coverage run of ${cov.run.at}` : 'not computed yet' }),
    });
  }
  const gov = await governanceBlock(db, datasets.find((d) => d.id === 'governance-implementation'), j, at);
  const counted = blocks.filter((b) => !b.aggregate_only);
  return {
    wording: WORDING, generated_at: at,
    jurisdiction: { code: j.code, name: j.name, kind: j.kind, region: j.region, subregion: j.subregion },
    notes: { what: NOTES.what, published_only: NOTES.published_only, absence: NOTES.absence, not_ranking: NOTES.not_ranking, scope: NOTES.scope },
    coverage_run: cov.run ? { computed: true, at: cov.run.at } : { computed: false, at: null },
    datasets: blocks,
    governance: gov,
    missing_coverage: {
      datasets_without_published_records: counted.filter((b) => b.published === 0).map((b) => b.dataset),
      datasets_without_primary_source_coverage: cov.run ? counted.filter((b) => b.primary_source_coverage === false).map((b) => b.dataset) : null,
      governance_indicators_not_collected: gov ? gov.indicators.filter((i) => i.observations.every((x: any) => x.value_status === 'not_collected')).map((i) => i.id) : [],
      no_records_label: NO_RECORDS_PUBLISHED,
      note: NOTES.absence,
    },
  };
}

/** The jurisdictions in scope by name, each with the public databases that hold published records for it (no counts). */
export async function countryList(db: Db) {
  const at = new Date().toISOString();
  const js = await jurisdictionsInScope(db);
  const datasets = await publicDatasets(db);
  const has = new Map<string, string[]>();
  for (const d of datasets) {
    const a = adapterOf(d.id);
    if (!a) continue;
    for (const [code, c] of await countsByJurisdiction(db, a)) if (c.published > 0) has.set(code, [...(has.get(code) ?? []), d.id]);
  }
  const gov = datasets.some((d) => d.id === 'governance-implementation')
    ? new Set((await db.query<any>(`SELECT DISTINCT jurisdiction FROM gov_public_observations`)).rows.map((r) => r.jurisdiction)) : new Set<string>();
  return {
    wording: WORDING, generated_at: at, jurisdictions_in_scope: js.length, notes: { scope: NOTES.scope, absence: NOTES.absence, not_ranking: NOTES.not_ranking },
    datasets: datasets.map((d) => ({ id: d.id, name: d.name, short_name: d.short_name })),
    items: js.map((j) => ({ ...j, published_in: has.get(j.code) ?? [], governance_observations: gov.has(j.code), profile: `/v1/intelligence/countries/${j.code}` })),
    provenance: { method: 'published records counted live per database with its own public filter; the Bias Registry is not listed per jurisdiction here', counted_at: at },
  };
}

/** Side-by-side comparison of 2–6 jurisdictions: per database, published records, latest update and primary-source coverage;
 *  governance indicators each on its own. Columns are ordered by jurisdiction NAME, whatever order was asked. */
export async function compareJurisdictions(db: Db, codes: string[]) {
  const at = new Date().toISOString();
  const js = (await Promise.all([...new Set(codes.map((c) => c.toUpperCase()))].map((c) => jurisdiction(db, c)))).filter((x): x is Jurisdiction => !!x)
    .sort((a, b) => a.name.localeCompare(b.name, 'en') || a.code.localeCompare(b.code));
  const list = js.map((j) => j.code);
  const datasets = await publicDatasets(db);
  const cov = await primaryCoverage(db, list);
  const rows: any[] = [];
  for (const d of datasets) {
    const a = adapterOf(d.id);
    if (!a) continue;
    const c = await countsByJurisdiction(db, a, list);
    rows.push({ dataset: d.id, name: d.name, short_name: d.short_name, page_url: d.page_url,
      cells: Object.fromEntries(list.map((j) => { const x = c.get(j); return [j, { published: x?.published ?? 0, latest_update: x?.latest_update ?? null, primary_source_coverage: cov.get(j, d.id) }]; })),
      provenance: provenanceOf(a, at, { primary_source_coverage: cov.run ? `from the daily coverage run of ${cov.run.at}` : 'not computed yet' }) });
  }
  let governance: any = null;
  if (datasets.some((d) => d.id === 'governance-implementation')) {
    const raw = await indicatorRows(db, { status: 'approved' });
    const obs = (await Promise.all(list.map((j) => publicObservations(db, { jurisdiction: j })))).flat();
    governance = {
      note: NOTES.governance,
      indicators: raw.map((i) => ({ id: i.id, name: i.name, dimension_label: i.dimension_label,
        cells: Object.fromEntries(js.map((j) => { const os = obs.filter((o) => o.indicator_id === i.id && o.jurisdiction === j.code).map((o) => publicObservation(o, i)); return [j.code, os.length ? os : [notCollected(i.id, j.code, j.name)]]; })) })),
    };
  }
  return { wording: WORDING, generated_at: at, notes: { not_ranking: NOTES.not_ranking, absence: NOTES.absence, published_only: NOTES.published_only },
    order: 'jurisdictions by name', jurisdictions: js, datasets: rows, governance, coverage_run: cov.run ? { computed: true, at: cov.run.at } : { computed: false, at: null }, no_records_label: NO_RECORDS_PUBLISHED };
}

