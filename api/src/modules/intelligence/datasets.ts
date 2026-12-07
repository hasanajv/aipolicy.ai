// The intelligence layer's view of each database (docs/INTELLIGENCE.md §2). One adapter per database: the SQL that selects
// its PUBLISHED records — the same public filter its own public route uses (modules/publishing/datasets.ts) — and the
// columns the profiles, comparisons and time series read: jurisdiction, title, dates, year, sector, record page.
//
// Every figure computed from an adapter carries its provenance (`provenanceOf`): the table, the public rule, the
// jurisdiction rule, the year rule, and the time it was counted. Nothing is estimated, weighted or combined across
// databases. The Bias Registry is aggregate only and has no adapter (see countries.ts). This module reads the dataset
// tables in SQL only and imports no dataset module (scripts/check-boundaries.mjs, R4).
//
// All SQL fragments are constants of this file; no request value is ever spliced into them.
import type { Db } from '../../db.js';
import { fieldVisibility } from '../publishing/field-visibility.js';
import { databaseOf, groupOf, memberOf, pageOf } from '../datasets/grouping.js';

export interface Adapter {
  id: string;
  /** subject type of the records (obs_links.target_type, ent_mentions.subject_type for the legacy tables) */
  recordType: string;
  table: string;
  /** FROM … WHERE … of the published records; the record alias is `r`. */
  from: string;
  where: string;
  idExpr: string; titleExpr: string; countryExpr: string;
  /** when the record became public on aipolicy, and when it last changed publicly */
  publishedExpr: string; updatedExpr: string;
  /** the record's own year (not the year of publication on aipolicy) */
  yearExpr: string;
  /** a text[] of the dataset's own sector codes (empty: none recorded); null when the database has no sector field */
  sectorExpr: string | null;
  /** The public field (completeness rule, modules/publishing/field-visibility.ts) the sector and the year are read from. */
  sectorField?: string; yearField?: string;
  /** Algorithm Register only: how the sector was assigned (stated by the source / confirmed by a person; keyword-rule sectors are not counted) */
  sectorBasisExpr?: string;
  page: (id: string) => string;
  rules: { published: string; jurisdiction: string; year: string; latest_update: string; sector: string | null };
}

const OBS_SECTOR: Record<string, { table: string; expr: string }> = {
  'impact-assessments': { table: 'ia_assessments', expr: `CASE WHEN x.sector IS NULL THEN '{}'::text[] ELSE ARRAY[x.sector] END` },
  evaluations: { table: 'evo_evaluations', expr: `CASE WHEN x.sector IS NULL THEN '{}'::text[] ELSE ARRAY[x.sector] END` },
  'standards-implementation': { table: 'std_adoptions', expr: `CASE WHEN x.sector IS NULL THEN '{}'::text[] ELSE ARRAY[x.sector] END` },
  accountability: { table: 'acc_mechanisms', expr: `coalesce(x.sectors, '{}'::text[])` },
};
/** The record-based observatories on the shared scaffold (test/intelligence.test.ts checks this against OBSERVATORY_DEFS). */
export const RECORD_OBSERVATORIES = ['impact-assessments', 'evaluations', 'enforcement', 'accountability', 'standards-implementation'] as const;
export const OBSERVATORY_SECTOR_TABLES = OBS_SECTOR;
/** Page addresses of the observatories (ds_datasets.page_url) — the record page is `<page>record/?id=…`. */
const OBS_PAGE: Record<string, string> = Object.fromEntries(RECORD_OBSERVATORIES.map((d) => [d, `/${d}/`]));

const obsAdapter = (id: string): Adapter => {
  const s = OBS_SECTOR[id];
  return {
    id, recordType: 'obs_records', table: 'obs_records',
    from: s ? `obs_records r LEFT JOIN ${s.table} x ON x.id = r.id` : `obs_records r`,
    where: `r.dataset = '${id}' AND r.state = 'published'`,
    idExpr: 'r.id', titleExpr: 'r.title', countryExpr: 'r.country',
    publishedExpr: 'coalesce(r.first_published_at, r.published_at)', updatedExpr: 'greatest(r.published_at, coalesce(r.public_updated_at, r.published_at))',
    yearExpr: 'r.year', sectorExpr: s ? s.expr : null,
    page: (rid) => `${OBS_PAGE[id]}record/?id=${encodeURIComponent(rid)}`,
    rules: {
      published: 'records of this database that have been checked against their sources and published (obs_records.state = published)',
      jurisdiction: 'the country recorded on the record',
      year: 'the year of the record\'s main date as the database defines it',
      latest_update: 'the latest publication or public update of a record',
      sector: s ? 'the record\'s sector field, as coded by the database' : null,
    },
  };
};

export const ADAPTERS: Adapter[] = [
  {
    id: 'incident-map', recordType: 'im_cases', table: 'im_cases', from: 'im_cases r', where: `r.state = 'published'`,
    idExpr: 'r.id', titleExpr: 'r.title', countryExpr: 'r.country',
    publishedExpr: 'coalesce(r.first_published_at, r.published_at)', updatedExpr: 'greatest(r.published_at, coalesce(r.public_updated_at, r.published_at))',
    yearExpr: 'r.year', sectorExpr: `CASE WHEN r.sector IS NULL THEN '{}'::text[] ELSE ARRAY[r.sector] END`, sectorField: 'sector',
    page: (id) => `/registry/incident-map/case/?id=${encodeURIComponent(id)}`,
    rules: { published: 'published cases (im_cases.state = published)', jurisdiction: 'the country where the incident took place, as recorded on the case',
      year: 'the year of the incident as recorded on the case', latest_update: 'the latest publication or public update of a case', sector: 'the case\'s sector field' },
  },
  {
    id: 'law-and-standards', recordType: 'intel_records', table: 'intel_records', from: 'intel_records r',
    where: `r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL`,
    idExpr: 'r.id::text', titleExpr: 'r.title', countryExpr: 'r.country',
    publishedExpr: 'r.published_at', updatedExpr: 'r.updated_at',
    yearExpr: `NULLIF(substring(coalesce(r.adopted_on, r.published_on, r.introduced_on, r.announced_on) FROM '^[0-9]{4}'), '')::int`,
    sectorExpr: `coalesce(r.sectors, '{}'::text[])`, sectorField: 'sectors',
    page: (id) => `/intelligence-hub/record/?id=${encodeURIComponent(id)}`,
    rules: { published: 'published records, not deleted or merged (intel_records)', jurisdiction: 'the jurisdiction of the instrument as recorded (records of no single jurisdiction count only in the database total)',
      year: 'the year of the first recorded date of the instrument: adoption, else publication, else introduction, else announcement', latest_update: 'the latest change to a published record',
      sector: 'the record\'s sectors (a record may name several)' },
  },
  {
    // The sector is the PUBLIC policy area (view algo_public_coding, migration 205): a keyword-rule code that no person has
    // checked is not counted under any sector (owner, 24 Nov 2026).
    id: 'algorithm-register', recordType: 'algo_systems', table: 'algo_systems', from: 'algo_systems r JOIN algo_public_coding pc ON pc.system_id = r.id', where: `r.hidden_at IS NULL AND r.withdrawn_at IS NULL`,
    idExpr: 'r.id', titleExpr: 'coalesce(r.name_en, r.name_original)', countryExpr: 'r.jurisdiction',
    publishedExpr: 'r.retrieved_at', updatedExpr: 'r.retrieved_at',
    yearExpr: 'r.start_year', yearField: 'start_date', sectorField: 'policy_area', sectorExpr: `CASE WHEN pc.policy_area IS NULL THEN '{}'::text[] ELSE ARRAY[pc.policy_area] END`, sectorBasisExpr: 'pc.policy_area_basis',
    page: (id) => `/intelligence-hub/algorithm-register/system/?id=${encodeURIComponent(id)}`,
    rules: { published: 'entries held from the source registers, not hidden or withdrawn (algo_systems)', jurisdiction: 'the jurisdiction of the source register (regional and city entries count under their country)',
      year: 'the year the system was introduced, as stated by the source register', latest_update: 'the latest retrieval of an entry from its source register',
      sector: 'the entry\'s policy area where the source register states it or a person has confirmed it (counted separately); a policy area assigned only by a keyword rule is not counted until a person checks it' },
  },
  ...RECORD_OBSERVATORIES.map(obsAdapter),
];
export const adapterOf = (id: string) => ADAPTERS.find((a) => a.id === id);
/**
 * The adapter as the public may use it (the completeness rule): no sector when the dataset's sector field is hidden, no
 * year when its year field is hidden (the year reads as unknown), so profiles, trends and the research assistant never
 * count or filter by a field the public does not see.
 */
export async function publicAdapter(db: Db, a: Adapter): Promise<Adapter> {
  if (!a.sectorField && !a.yearField) return a;
  const v = await fieldVisibility(db, a.id, 'records');
  return { ...a, ...(a.sectorField && !v.shows(a.sectorField) ? { sectorExpr: null, sectorBasisExpr: undefined } : {}), ...(a.yearField && !v.shows(a.yearField) ? { yearExpr: 'NULL::int' } : {}) };
}
export const publicAdapterOf = async (db: Db, id: string) => { const a = adapterOf(id); return a ? publicAdapter(db, a) : undefined; };
export const publicAdapters = async (db: Db) => Promise.all(ADAPTERS.map((a) => publicAdapter(db, a)));

export interface PublicDataset {
  id: string; number: number | null; name: string; short_name: string | null; kind: string; page_url: string | null; methodology_url: string | null; record_unit: string | null;
  /** Phase 1 grouping (modules/datasets/grouping.ts): the database this dataset is part of, and its group. */
  database?: { key: string; number: number; name: string; group: string; group_heading: string; part: string | null } | null;
}

/** Order of the grouping: the 8 databases in their order, each member in its order; anything else after them by number. */
export const groupingRank = (id: string) => {
  const d = databaseOf(id);
  return d ? d.number * 10 + d.members.findIndex((m) => m.id === id) : 1000;
};
/** The grouping block of one dataset id (null when it is no database member, e.g. an observatory row). */
export function groupingOf(id: string): PublicDataset['database'] {
  const d = databaseOf(id), g = groupOf(id), m = memberOf(id);
  return d && g && m ? { key: d.key, number: d.number, name: d.name, group: g.key, group_heading: g.heading, part: m.part } : null;
}

/** The public databases (listed, not planned), in the order of the 8 + 4 grouping (Phase 1); News and the Weekly are publications, not databases. */
export async function publicDatasets(db: Db): Promise<PublicDataset[]> {
  const rows = (await db.query<PublicDataset>(`SELECT id, number, name, short_name, kind, page_url, methodology_url, record_unit FROM ds_datasets
    WHERE public AND status <> 'planned' AND kind IN ('database','observatory','registry_aggregate') ORDER BY number NULLS LAST, id`)).rows;
  return rows.map((r, i) => ({ r, i })).sort((a, b) => groupingRank(a.r.id) - groupingRank(b.r.id) || a.i - b.i).map(({ r }) => ({ ...r, page_url: pageOf(r.id, r.page_url), database: groupingOf(r.id) }));
}

export const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());

/** Where a figure comes from. Attached to every block of figures in every response. */
export function provenanceOf(a: Adapter, countedAt: string, extra: Record<string, string> = {}) {
  return { dataset: a.id, counted_from: a.table, method: 'counted live from the published records at the time of the request', counted_at: countedAt, rules: { ...a.rules }, ...extra };
}
