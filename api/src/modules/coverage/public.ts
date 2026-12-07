// The public coverage view (owner decision of 18 November 2026, night, item 9; docs/COVERAGE.md "Public view").
//
// Built from the coverage matrix the daily job stores (compute.ts, M4.11), reduced to what may be shown to anyone:
// per jurisdiction in scope (the countries list: countries, the EU, international) × public database, the number of
// PUBLISHED records and whether the jurisdiction has primary-source coverage. Nothing else of the matrix is returned:
// no sources registered or collected, no candidates, extracted, awaiting review, rejected or duplicate counts, no
// limitations text, no sub-national units, no run statistics.
//
// The Bias Registry publishes no individual report. Its column is counted here, live, under the Registry's own public
// rule (routes/registry.ts): only reports whose author agreed to an aggregated summary and that were not declined,
// merged or coded "not credible"; nothing until REGISTRY_PUBLIC_MIN such reports exist; and any country count below
// REGISTRY_CELL_MIN withheld ("fewer than N"). It never reads cov_cells for the Registry (those count every report).
//
// A cell with no published record reads "no records published yet" — never "no activity": an empty cell is a gap in our
// collection, not evidence that nothing happened.
import type { Db } from '../../db.js';
import { coverageGroupOf } from './report.js';
import { publicGrouping } from '../datasets/grouping.js';

const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());
export const NO_RECORDS_PUBLISHED = 'no records published yet';

export interface PublicCoverageOptions { registryPublicMin: number; registryCellMin: number }
export type PublicCell =
  | { published: number; primary_source_coverage: boolean }
  | { published: null; withheld: 'below_publication_threshold' | 'fewer_than_cell_min'; primary_source_coverage: null };

export async function publicCoverage(db: Db, o: PublicCoverageOptions) {
  const run = (await db.query<any>(`SELECT finished_at FROM cov_runs WHERE ok ORDER BY id DESC LIMIT 1`)).rows[0];
  // Public databases and observatories, plus the Bias Registry's aggregate column; publications (News, Weekly) are not databases.
  const datasets = (await db.query<any>(`SELECT id, name, short_name, kind, aggregate_only, page_url FROM ds_datasets
      WHERE public AND status <> 'planned' AND kind IN ('database','observatory','registry_aggregate') ORDER BY number NULLS LAST, id`)).rows
    // Phase 1 (7 Dec 2026): in the order of the 8 + 4 grouping, each column with the database it is part of
    .map((d: any) => ({ ...d, grouping: coverageGroupOf(d.id) }))
    .sort((a: any, b: any) => (a.grouping?.database_number ?? 99) - (b.grouping?.database_number ?? 99));
  const base = { generated_at: iso(run?.finished_at), cell_min: o.registryCellMin, no_records_label: NO_RECORDS_PUBLISHED, groups: publicGrouping().database_groups };
  if (!run) return { ...base, computed: false, datasets: datasets.map((d) => ({ ...d, published: null, jurisdictions_with_records: null, jurisdictions_with_primary_source_coverage: null })), rows: [] };

  const juris = (await db.query<any>(`SELECT j.code, j.name, j.kind, c.region, c.subregion FROM cov_jurisdictions j JOIN countries c ON c.code = j.code
      WHERE j.kind IN ('country','supranational','international')
      ORDER BY CASE j.kind WHEN 'supranational' THEN 0 WHEN 'international' THEN 1 ELSE 2 END, j.name`)).rows;
  const codes = juris.map((j) => j.code);
  const ids = datasets.filter((d) => d.id !== 'bias-registry').map((d) => d.id);
  const cells = new Map<string, PublicCell>();
  for (const c of (await db.query<any>(`SELECT jurisdiction, dataset, published, primary_source_coverage FROM cov_cells WHERE jurisdiction = ANY($1::text[]) AND dataset = ANY($2::text[])`, [codes, ids])).rows)
    cells.set(`${c.jurisdiction}|${c.dataset}`, { published: Number(c.published ?? 0), primary_source_coverage: !!c.primary_source_coverage });

  // The Bias Registry, under its public rule (counts only, nothing per report).
  const bias = datasets.some((d) => d.id === 'bias-registry') ? await biasRegistryCounts(db, o) : null;

  const rows = juris.map((j) => ({
    code: j.code, name: j.name, kind: j.kind, region: j.region ?? null, subregion: j.subregion ?? null,
    cells: Object.fromEntries(datasets.map((d) => {
      if (d.id === 'bias-registry') {
        const n = bias!.live ? bias!.byCountry.get(j.code) ?? 0 : null;
        const cell: PublicCell = !bias!.live ? { published: null, withheld: 'below_publication_threshold', primary_source_coverage: null }
          // As in the Registry's public statistics, any count below the small-count rule is withheld, zero included.
          : n! < o.registryCellMin ? { published: null, withheld: 'fewer_than_cell_min', primary_source_coverage: null }
          : { published: n!, primary_source_coverage: false };
        return [d.id, cell];
      }
      return [d.id, cells.get(`${j.code}|${d.id}`) ?? { published: 0, primary_source_coverage: false }];
    })),
  }));

  const day = (await db.query<{ day: string }>(`SELECT max(day)::text AS day FROM cov_dataset_days`)).rows[0]?.day ?? null;
  const totals = new Map<string, number>(day ? (await db.query<any>(`SELECT dataset, (report->>'published')::int AS n FROM cov_dataset_days WHERE day = $1 AND report ? 'published' AND jsonb_typeof(report->'published') = 'number'`, [day])).rows.map((r) => [r.dataset, Number(r.n)]) : []);
  // Dataset totals: published records counted from the same cells (jurisdictions in scope only) and the jurisdictions
  // with at least one published record or with primary-source coverage. Never the internal pipeline figures.
  const summary = datasets.map((d) => {
    if (d.id === 'bias-registry') return { ...d, published: bias!.live ? bias!.total : null, withheld: bias!.live ? null : 'below_publication_threshold',
      jurisdictions_with_records: bias!.live ? rows.filter((r) => ((r.cells[d.id] as any).published ?? 0) > 0).length : null,
      jurisdictions_with_primary_source_coverage: null };
    const list = rows.map((r) => r.cells[d.id] as { published: number; primary_source_coverage: boolean });
    // The database total comes from the same run's per-dataset report: it also counts published records that are not in a
    // jurisdiction row (no single jurisdiction recorded, e.g. instruments of the law database without a country).
    const total = totals.get(d.id);
    return { ...d, published: total ?? list.reduce((a, c) => a + c.published, 0), published_in_rows: list.reduce((a, c) => a + c.published, 0), jurisdictions_with_records: list.filter((c) => c.published > 0).length,
      jurisdictions_with_primary_source_coverage: list.filter((c) => c.primary_source_coverage).length };
  });
  return { ...base, computed: true, jurisdictions_in_scope: rows.length, datasets: summary, rows };
}

/** Per-country counts of the reports that the Registry's public statistics may include (routes/registry.ts rules). */
export async function biasRegistryCounts(db: Db, o: PublicCoverageOptions) {
  // reviewed reports only: the one definition is the view registry_public_reports (migration 371)
  const rows = (await db.query<{ country: string | null; n: number }>(`SELECT r.country, count(*)::int AS n FROM registry_public_reports r GROUP BY 1`)).rows;
  const total = rows.reduce((a, r) => a + r.n, 0);
  return { live: total >= o.registryPublicMin, total, byCountry: new Map(rows.filter((r) => r.country).map((r) => [String(r.country).toUpperCase(), r.n])) };
}
