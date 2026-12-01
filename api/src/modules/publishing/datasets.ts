// Dataset metadata registry (M1.4; docs/architecture/data-architecture.md §9.9, docs/DATASETS.md).
//
// The descriptive metadata lives in ds_datasets (migration 042). Record counts, the version and the date of the data
// are read live from each dataset's own tables, with the same public filter its public route uses:
//   Incident Map        im_cases.state = 'published'                                    (incidents/store.ts PUBLISHED)
//   Law & Standards     intel_records published, not deleted, not merged                (routes/intel.ts PUB)
//   Algorithm Register  algo_systems not hidden, not withdrawn                          (routes/algorithms.ts LIVE)
//   Bias Registry       AGGREGATE ONLY: the number of reports that qualify for the public statistics
//                       (routes/registry.ts), shown only once it reaches REGISTRY_PUBLIC_MIN; otherwise null.
//                       No report field other than status, consent and coding verdict is read.
//   News / Weekly       published articles / distributed editions (internal listing only)
// Planned observatories have no tables and never get counts.
//
// This module reads legacy tables in SQL only; it imports no dataset module (scripts/check-boundaries.mjs, R4).
import type { Db } from '../../db.js';

export interface DatasetRow {
  id: string; number: number | null; name: string; short_name: string | null; kind: string; status: string; public: boolean; aggregate_only: boolean;
  description: string | null; coverage: string | null; update_frequency: string | null; update_policy: string | null; version_source: string | null;
  licence: string | null; licence_name?: string | null; licence_url?: string | null; licence_scope?: string | null; citation: string | null; limitations: string[]; methodology_url: string | null; page_url: string | null; api_url: string | null;
  record_unit: string | null; position: number; updated_at: Date | string; updated_by: string;
}
export interface LiveFacts { counts: Record<string, number | null> | null; version: string | null; data_as_of: string | null; note?: string }
export interface CountOptions { registryPublicMin: number; registryCellMin: number }

const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());

type Counter = (db: Db, o: CountOptions) => Promise<LiveFacts>;
const COUNTERS: Record<string, Counter> = {
  'incident-map': async (db) => {
    const r = (await db.query<any>(`SELECT count(*)::int AS cases, count(DISTINCT c.country)::int AS countries,
        (SELECT count(*)::int FROM im_sources s JOIN im_cases x ON x.id = s.case_id WHERE x.state = 'published') AS sources,
        max(greatest(c.published_at, coalesce(c.public_updated_at, c.published_at))) AS last_change
      FROM im_cases c WHERE c.state = 'published'`)).rows[0];
    const run = (await db.query<any>(`SELECT max(finished_at) AS at FROM im_runs WHERE status IN ('completed','partial')`)).rows[0];
    const asOf = r.last_change ? (run?.at && new Date(run.at) > new Date(r.last_change) ? run.at : r.last_change) : null;
    return { counts: { cases: r.cases, countries: r.countries, sources: r.sources }, version: null, data_as_of: iso(asOf) };
  },
  'law-and-standards': async (db) => {
    const r = (await db.query<any>(`SELECT count(*)::int AS records, count(DISTINCT country)::int AS jurisdictions, max(updated_at) AS last_change,
        (SELECT count(*)::int FROM intel_institutions WHERE state = 'published' AND deleted_at IS NULL) AS institutions
      FROM intel_records WHERE state = 'published' AND deleted_at IS NULL AND merged_into IS NULL`)).rows[0];
    const a = (await db.query<any>(`SELECT a.dataset_version, a.created_at FROM intel_archives a JOIN intel_verification_runs v ON v.id = a.run_id
      WHERE a.kind = 'workbook' AND NOT a.internal AND v.kind = 'monthly' AND v.status IN ('completed','partial') ORDER BY a.period DESC, a.created_at DESC LIMIT 1`)).rows[0];
    return { counts: { records: r.records, jurisdictions: r.jurisdictions, institutions: r.institutions }, version: a?.dataset_version ?? null, data_as_of: iso(a?.created_at ?? r.last_change) };
  },
  'algorithm-register': async (db) => {
    const r = (await db.query<any>(`SELECT count(*)::int AS systems, count(DISTINCT jurisdiction)::int AS jurisdictions, count(DISTINCT source_id)::int AS sources_with_systems
      FROM algo_systems WHERE hidden_at IS NULL AND withdrawn_at IS NULL`)).rows[0];
    const s = (await db.query<any>(`SELECT count(*)::int AS listed, count(*) FILTER (WHERE ingested)::int AS ingested FROM algo_sources WHERE not_listed_reason IS NULL`)).rows[0];
    const snap = (await db.query<any>(`SELECT id, data_as_of FROM algo_snapshots ORDER BY data_as_of DESC, imported_at DESC LIMIT 1`)).rows[0];
    return { counts: { systems: r.systems, jurisdictions: r.jurisdictions, sources_listed: s.listed, sources_ingested: s.ingested }, version: snap?.id ?? null, data_as_of: iso(snap?.data_as_of) };
  },
  'bias-registry': async (db, o) => {
    const n = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM reports r LEFT JOIN report_coding c ON c.report_id = r.id
      WHERE r.consent_publish AND r.status NOT IN ('rejected','merged') AND coalesce(c.verification, '') <> 'not_credible'`)).rows[0]!.n;
    const live = n >= o.registryPublicMin;
    return { counts: { reports_in_public_statistics: live ? n : null }, version: null, data_as_of: null,
      note: live ? undefined : `below_publication_threshold:${o.registryPublicMin}` };
  },
  // M3.25 Governance Implementation: public observations only (confirmed, indicator approved), and the approved indicators.
  'governance-implementation': async (db) => {
    const r = (await db.query<any>(`SELECT count(*)::int AS observations, count(DISTINCT jurisdiction)::int AS jurisdictions, max(confirmed_at) AS last_change FROM gov_public_observations`)).rows[0];
    const i = (await db.query<any>(`SELECT count(*)::int AS n FROM gov_indicators WHERE status = 'approved'`)).rows[0];
    return { counts: { indicators_approved: i.n, observations: r.observations, jurisdictions: r.jurisdictions }, version: null, data_as_of: iso(r.last_change) };
  },
  news: async (db) => {
    const r = (await db.query<any>(`SELECT count(*)::int AS n, max(published_at) AS at FROM news_stories WHERE status = 'published' AND slug IS NOT NULL`)).rows[0];
    return { counts: { articles: r.n }, version: null, data_as_of: iso(r.at) };
  },
  weekly: async (db) => {
    const r = (await db.query<any>(`SELECT count(*)::int AS n FROM newsletter_editions WHERE status = 'distributed' AND number IS NOT NULL`)).rows[0];
    return { counts: { editions: r.n }, version: null, data_as_of: null };
  },
};

export async function datasetRows(db: Db, opts: { publicOnly: boolean }): Promise<DatasetRow[]> {
  return (await db.query<DatasetRow>(`SELECT * FROM ds_datasets ${opts.publicOnly ? 'WHERE public' : ''} ORDER BY position, id`)).rows;
}

/** Observatories built on the shared scaffold (M3.0): published records in obs_records, read live. */
async function observatoryFacts(db: Db, id: string): Promise<LiveFacts> {
  const x = (await db.query<any>(`SELECT count(*)::int AS records, count(DISTINCT country)::int AS countries,
      max(greatest(published_at, coalesce(public_updated_at, published_at))) AS last_change FROM obs_records WHERE dataset = $1 AND state = 'published'`, [id])).rows[0];
  return { counts: { records: x.records, countries: x.countries }, version: null, data_as_of: iso(x.last_change) };
}

export async function liveFacts(db: Db, d: Pick<DatasetRow, 'id' | 'status'> & { kind?: string }, o: CountOptions): Promise<LiveFacts> {
  if (d.status === 'planned') return { counts: null, version: null, data_as_of: null };
  const counter = COUNTERS[d.id];
  if (!counter && d.kind === 'observatory') return observatoryFacts(db, d.id);
  if (!counter) return { counts: null, version: null, data_as_of: null };
  return counter(db, o);
}

/**
 * Fills a citation template; null when no template exists or the data it needs is not known yet.
 *   {version}  the dataset version (042 templates; the citation is null while there is none)
 *   {edition}  "version <v>, data as of <date>", or "data as of <date>" for a dataset without versions (065 templates;
 *              null while the dataset has neither a version nor a date of the data)
 *   {date}     the date of the data (YYYY-MM-DD), else today; {year} its year
 *   {accessed} the day of access: `accessed` (default today); null writes "[date of access]" for a stored file that
 *              is downloaded later
 */
export function citationFor(template: string | null, facts: Pick<LiveFacts, 'version' | 'data_as_of'>, today = new Date(), accessed: Date | null = today): string | null {
  if (!template) return null;
  if (template.includes('{version}') && !facts.version) return null;
  if (template.includes('{edition}') && !facts.version && !facts.data_as_of) return null;
  const date = (facts.data_as_of ?? today.toISOString()).slice(0, 10);
  const edition = [facts.version ? `version ${facts.version}` : null, facts.data_as_of ? `data as of ${facts.data_as_of.slice(0, 10)}` : null].filter(Boolean).join(', ');
  return template.replaceAll('{version}', facts.version ?? '').replaceAll('{edition}', edition).replaceAll('{year}', date.slice(0, 4)).replaceAll('{date}', date)
    .replaceAll('{accessed}', accessed ? accessed.toISOString().slice(0, 10) : '[date of access]');
}

/** The licence of a dataset as published: SPDX identifier, name, URL and what it covers; null while none is set. */
export function licenceOf(d: Pick<DatasetRow, 'licence' | 'licence_name' | 'licence_url' | 'licence_scope'>) {
  return d.licence ? { id: d.licence, name: d.licence_name ?? null, url: d.licence_url ?? null, scope: d.licence_scope ?? null } : null;
}
export type Licence = NonNullable<ReturnType<typeof licenceOf>>;

/** The recommended citation as an object: the text plus the version and data date it was filled from. */
export function citationOf(template: string | null, facts: Pick<LiveFacts, 'version' | 'data_as_of'>, today = new Date(), accessed: Date | null = today) {
  const text = citationFor(template, facts, today, accessed);
  return text ? { text, version: facts.version ?? null, data_as_of: facts.data_as_of ?? null, accessed: accessed ? accessed.toISOString().slice(0, 10) : null } : null;
}
export type Citation = NonNullable<ReturnType<typeof citationOf>>;

/** HTTP Link header for a licence (RFC 8288, rel="license"), so a CSV download carries its licence without a change to its body. */
export const licenceLink = (l: Licence | null) => (l?.url ? `<${l.url}>; rel="license"` : null);

/**
 * Licence and recommended citation of one dataset, for the dataset's own routes and files. `facts` gives the version
 * and data date of a particular file (a stored workbook); by default they are read live, as for /v1/datasets.
 */
export async function datasetTerms(db: Db, id: string, o: { facts?: Pick<LiveFacts, 'version' | 'data_as_of'>; accessed?: Date | null; now?: Date } = {}) {
  const d = (await db.query<DatasetRow>(`SELECT * FROM ds_datasets WHERE id = $1`, [id])).rows[0];
  if (!d) return { licence: null, citation: null };
  const facts = o.facts ?? await liveFacts(db, d, { registryPublicMin: Number.MAX_SAFE_INTEGER, registryCellMin: Number.MAX_SAFE_INTEGER });
  const now = o.now ?? new Date();
  return { licence: licenceOf(d), citation: citationOf(d.citation, facts, now, o.accessed === undefined ? now : o.accessed) };
}

/** The name of a dataset as ds_datasets gives it (its id when there is no row). */
export async function datasetName(db: Db, id: string): Promise<string> {
  return (await db.query<{ name: string }>(`SELECT name FROM ds_datasets WHERE id = $1`, [id])).rows[0]?.name ?? id;
}

/** The public shape of one dataset. Internal columns (position, updated_by) are not part of it. */
/**
 * `extra.status`: the target's row of aip_target_status (migration 361). The public "Updates" label is then derived from
 * the schedule (auto_schedules), not from ds_datasets.update_frequency, and "last updated" and "stale" come with it.
 */
export function publicDataset(d: DatasetRow, facts: LiveFacts, o: CountOptions, extra: { next_update?: string | null; status?: { public_frequency: string; last_updated: string | null; stale: boolean } | null } = {}) {
  return {
    id: d.id, number: d.number, name: d.name, short_name: d.short_name, kind: d.kind, status: d.status, aggregate_only: d.aggregate_only,
    description: d.description, coverage: d.coverage,
    update: { frequency: extra.status ? extra.status.public_frequency : d.update_frequency, policy: d.update_policy, next_update: extra.next_update ?? null,
      ...(extra.status ? { last_updated: extra.status.last_updated, stale: extra.status.stale } : {}) },
    version: facts.version, data_as_of: facts.data_as_of,
    records: facts.counts, record_unit: d.record_unit, counted_at: new Date().toISOString(),
    ...(facts.note?.startsWith('below_publication_threshold') ? { records_withheld: { reason: 'below_publication_threshold', threshold: o.registryPublicMin } } : {}),
    licence: licenceOf(d), citation: citationOf(d.citation, facts),
    limitations: (d.limitations ?? []).map((t) => t.replace('{k}', String(o.registryCellMin))),
    methodology_url: d.methodology_url, page_url: d.page_url, api_url: d.api_url,
  };
}
