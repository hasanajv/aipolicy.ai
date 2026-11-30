// Coverage matrix and population report (M4.11; migration 086; docs/COVERAGE.md). Computed from the real tables only:
// the source registry (src_sources, src_attempts, src_suggestions), each dataset's own tables, the verification
// dimensions (ev_verification) and the latest data-quality run (qa_issues). No AI, no network, nothing in the datasets is
// changed. A number that does not apply to a dataset is NULL (shown as "not applicable"), never 0; a jurisdiction with no
// record is "no records collected yet", never "no activity".
//
// Reads legacy tables in SQL only (boundary rule R4). Bias Registry: counts only (status, country, coding verdict);
// no report field is read beyond those, and a jurisdiction with fewer than biasCellMin() reports has its counts withheld.
import type { Db } from '../../db.js';

/** The platform's small-count rule for the Bias Registry (REGISTRY_CELL_MIN, default 10; config.ts registryCellMin). */
export const biasCellMin = () => Number(process.env.REGISTRY_CELL_MIN ?? 10) || 10;
/** Datasets of the matrix: every ds_datasets row except the two publications (News, Weekly) and the six intelligence
 *  observatories (views over the databases, migration 290: their records are counted in their own databases). */
export const EXCLUDED_DATASETS = ['news', 'weekly'];
const NONE = '(none)';

export interface Cell {
  jurisdiction: string; dataset: string;
  sources_identified: number; sources_suggested: number; sources_registered: number; sources_official: number; sources_collected: number; sources_success_recorded: number;
  sources_not_collected: number; sources_paid: number; languages: string[];
  records_collected: number | null; candidates: number | null; extracted: number | null; valid: number | null; verified: Record<string, number>; verified_human: number | null;
  primary_source_records: number | null; published: number | null; awaiting_review: number | null; rejected: number | null; unresolved_duplicates: number | null;
  suppressed: boolean; last_collection_at: string | null; primary_source_coverage: boolean;
}
type Metric = 'records_collected' | 'candidates' | 'extracted' | 'published' | 'awaiting_review' | 'rejected' | 'unresolved_duplicates' | 'verified_human' | 'primary_source_records';
/** Which record metrics exist for a dataset (others stay NULL = not applicable). */
export const APPLICABLE: Record<string, Metric[] | 'observatory'> = {
  'incident-map': ['records_collected', 'candidates', 'extracted', 'published', 'awaiting_review', 'rejected', 'unresolved_duplicates', 'verified_human', 'primary_source_records'],
  'law-and-standards': ['records_collected', 'candidates', 'extracted', 'published', 'awaiting_review', 'rejected', 'unresolved_duplicates', 'verified_human', 'primary_source_records'],
  'algorithm-register': ['records_collected', 'extracted', 'published', 'rejected', 'unresolved_duplicates', 'verified_human', 'primary_source_records'],
  'bias-registry': ['records_collected', 'extracted', 'awaiting_review', 'rejected'],
  // M3.25 Governance Implementation: observations of indicators (proposals = candidates, confirmed = extracted, public = published)
  'governance-implementation': ['records_collected', 'candidates', 'extracted', 'published', 'awaiting_review', 'rejected'],
};
const applicable = (d: string): Metric[] => {
  const a = APPLICABLE[d];
  return Array.isArray(a) ? a : ['records_collected', 'candidates', 'extracted', 'published', 'awaiting_review', 'rejected', 'unresolved_duplicates', 'verified_human', 'primary_source_records'];
};
const hasValid = (d: string) => d !== 'bias-registry';

/** The values of each verification dimension that count as verified (brief §7: separate dimensions, no single score). */
export const VERIFIED_VALUES: Record<string, string[]> = {
  source_accessibility: ['retrieved'], source_authority: ['tier1_official_primary'], retrieval: ['retrieved_and_read'], claim_support: ['supported'],
  completeness: ['complete'], classification_confidence: ['stated_by_source', 'human_confirmed'], human_review: ['individually_reviewed'], current_status: ['confirmed_current_at:*'],
};
const VERIFIED_SQL = `(${Object.entries(VERIFIED_VALUES).map(([d, vs]) => vs.map((v) => v.endsWith('*') ? `(v.dimension = '${d}' AND v.value LIKE '${v.slice(0, -1)}%')` : `(v.dimension = '${d}' AND v.value = '${v}')`).join(' OR ')).join(' OR ')})`;

// ------------------------------------------------------------------ jurisdictions

const SUB_ISO = `^[A-Z]{2}-[A-Z0-9]{1,3}$`;
/** A record's jurisdiction key: its country when the countries list knows it, else "no jurisdiction recorded". */
const jOf = (col: string) => `CASE WHEN EXISTS (SELECT 1 FROM countries cc WHERE cc.code = ${col}) THEN ${col} ELSE '${NONE}' END`;
async function jurisdictions(db: Db, runId: number) {
  await db.query(`DELETE FROM cov_jurisdictions`);
  await db.query(`INSERT INTO cov_jurisdictions (code, name, kind, country, basis, run_id)
    SELECT code, name, CASE WHEN kind IN ('country','supranational','international') THEN kind ELSE 'country' END, NULL, 'countries', $1::bigint FROM countries`, [runId]);
  // Sub-national units present in the data.
  await db.query(`INSERT INTO cov_jurisdictions (code, name, kind, country, basis, run_id)
    SELECT DISTINCT ON (a.jurisdiction || ':' || a.subnational_unit) a.jurisdiction || ':' || a.subnational_unit, a.subnational_unit, 'subnational', a.jurisdiction, 'algo_systems.subnational_unit', $1::bigint
    FROM algo_systems a JOIN countries c ON c.code = a.jurisdiction WHERE a.subnational_unit IS NOT NULL AND btrim(a.subnational_unit) <> '' ON CONFLICT (code) DO NOTHING`, [runId]);
  for (const [t, col] of [['obs_records', 'jurisdiction'], ['src_sources', 'jurisdiction']] as const) {
    await db.query(`INSERT INTO cov_jurisdictions (code, name, kind, country, basis, run_id)
      SELECT DISTINCT x.${col}, x.${col}, 'subnational', substring(x.${col} from 1 for 2), '${t}.${col}', $1::bigint FROM ${t} x JOIN countries c ON c.code = substring(x.${col} from 1 for 2)
      WHERE x.${col} ~ '${SUB_ISO}' ON CONFLICT (code) DO NOTHING`, [runId]);
  }
  await db.query(`INSERT INTO cov_jurisdictions (code, name, kind, country, basis, run_id) VALUES ($1, 'No jurisdiction recorded (or a code outside the countries list)', 'unrecorded', NULL, 'records without a country', $2::bigint) ON CONFLICT (code) DO NOTHING`, [NONE, runId]);
  return (await db.query<{ code: string; kind: string }>(`SELECT code, kind FROM cov_jurisdictions`)).rows;
}

// ------------------------------------------------------------------ record queries per dataset

/**
 * "Unresolved duplicates" (M4.9): a record that is part of at least one open or deferred pair of the deduplication engine
 * (dd_candidates). Counted per record, so a record in two pairs counts once.
 */
const DUP = (type: string, id: string) => `(EXISTS (SELECT 1 FROM dd_candidates d WHERE d.subject_type = '${type}' AND d.state IN ('open','deferred') AND d.left_id = ${id})
  OR EXISTS (SELECT 1 FROM dd_candidates d WHERE d.subject_type = '${type}' AND d.state IN ('open','deferred') AND d.right_id = ${id}))`;

/**
 * Per dataset: the records with their jurisdiction (country; sub-national key where the data has one) and their state
 * flags. One SELECT per dataset, every row one record (or candidate) with: j, sub (sub-national key or NULL), sid (the
 * record id for the verification and quality joins, NULL for candidates), and 0/1 flags.
 */
const RECORDS: Record<string, { sql: string; types: string[] } | null> = {
  'incident-map': { types: ['im_cases'], sql: `
    SELECT ${jOf('c.country')} AS j, NULL::text AS sub, c.id AS sid, 1 AS collected, (c.state = 'candidate')::int AS candidate, 1 AS extracted,
      (c.state = 'published')::int AS published, (c.state IN ('candidate','in_review'))::int AS awaiting, (c.state = 'rejected')::int AS rejected, (${DUP('im_cases', 'c.id')})::int AS dup, NULL::timestamptz AS collected_at
    FROM im_cases c
    UNION ALL
    SELECT ${jOf('f.country')}, NULL, NULL, 1, (k.state = 'new')::int, 0, 0, (k.state = 'new')::int, (k.state = 'dismissed')::int,
      (k.state = 'new' AND jsonb_array_length(k.possible_duplicates) > 0)::int, k.fetched_at
    FROM im_candidates k LEFT JOIN im_feeds f ON f.id = k.feed_id WHERE k.state <> 'promoted'` },
  // A Law & Standards record without a country is an international instrument (intel/public-fields.ts): it counts in
  // the "International" row, as its public page files it.
  'law-and-standards': { types: ['intel_records'], sql: `
    SELECT ${jOf(`coalesce(r.country, 'INT')`)} AS j, NULL::text AS sub, r.id::text AS sid, 1 AS collected, (r.state IN ('discovered','retrieved','processing','classified'))::int AS candidate,
      (r.state NOT IN ('discovered','retrieved','processing','classified'))::int AS extracted, (r.state = 'published')::int AS published,
      (r.state = 'awaiting_verification' OR EXISTS (SELECT 1 FROM law_reviews lr WHERE lr.record_id = r.id AND lr.state <> 'reviewed' AND r.state = 'published'))::int AS awaiting,
      (r.state = 'rejected')::int AS rejected, (${DUP('intel_records', 'r.id::text')})::int AS dup, NULL::timestamptz AS collected_at
    FROM intel_records r WHERE r.deleted_at IS NULL AND r.merged_into IS NULL
    UNION ALL
    SELECT ${jOf('p.country')}, NULL, NULL, (p.action = 'create')::int, (p.action = 'create' AND p.status IN ('pending','needs_research'))::int, 0, 0,
      (p.status IN ('pending','needs_research'))::int, (p.status = 'rejected')::int, 0, NULL
    FROM intel_proposals p WHERE p.status IN ('pending','needs_research','rejected')
    UNION ALL
    SELECT ${jOf('d.country')}, NULL, NULL, 0, 0, 0, 0, 0, 0, 0, d.fetched_at FROM intel_documents d WHERE d.fetched_at IS NOT NULL AND d.state NOT IN ('failed')` },
  'algorithm-register': { types: ['algo_systems'], sql: `
    SELECT ${jOf('a.jurisdiction')} AS j, CASE WHEN a.subnational_unit IS NOT NULL AND btrim(a.subnational_unit) <> '' THEN a.jurisdiction || ':' || a.subnational_unit END AS sub,
      a.id AS sid, 1 AS collected, 0 AS candidate, (a.withdrawn_at IS NULL)::int AS extracted, (a.withdrawn_at IS NULL AND a.hidden_at IS NULL)::int AS published, 0 AS awaiting,
      (a.hidden_at IS NOT NULL)::int AS rejected, (a.hidden_at IS NULL AND a.withdrawn_at IS NULL AND (${DUP('algo_systems', 'a.id')}
        OR (a.possible_duplicate_of IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dd_candidates d WHERE d.subject_type = 'algo_systems' AND d.state IN ('same','different','related')
          AND d.left_id = LEAST(a.id, a.possible_duplicate_of) AND d.right_id = GREATEST(a.id, a.possible_duplicate_of)))))::int AS dup, a.retrieved_at AS collected_at
    FROM algo_systems a` },
  // Counts only; nothing of a report beyond its status, country and whether it was coded.
  'bias-registry': { types: [], sql: `
    SELECT ${jOf('r.country')} AS j, NULL::text AS sub, NULL::text AS sid, 1 AS collected, 0 AS candidate,
      (EXISTS (SELECT 1 FROM report_coding c WHERE c.report_id = r.id))::int AS extracted, 0 AS published,
      (r.status IN ('received','screening','triage','in_review','verifying'))::int AS awaiting, (r.status = 'rejected')::int AS rejected, 0 AS dup, NULL::timestamptz AS collected_at
    FROM reports r` },
  // M3.25 Governance Implementation (migration 145): one row per observation (not withdrawn). Published = shown by the public
  // view gov_public_observations (confirmed, indicator approved, its approved version). No verification dimensions.
  'governance-implementation': { types: [], sql: `
    SELECT ${jOf('o.jurisdiction')} AS j, NULL::text AS sub, NULL::text AS sid, 1 AS collected, (o.review_state = 'proposed')::int AS candidate, (o.review_state = 'confirmed')::int AS extracted,
      (EXISTS (SELECT 1 FROM gov_public_observations p WHERE p.id = o.id))::int AS published, (o.review_state = 'proposed')::int AS awaiting, (o.review_state = 'rejected')::int AS rejected,
      0 AS dup, NULL::timestamptz AS collected_at
    FROM gov_observations o WHERE o.review_state <> 'withdrawn'` },
};
const observatorySql = (dataset: string) => `
  SELECT ${jOf('o.country')} AS j, CASE WHEN o.jurisdiction ~ '${SUB_ISO}' THEN o.jurisdiction END AS sub, o.id AS sid, 1 AS collected, (o.state = 'candidate')::int AS candidate,
    (o.state <> 'candidate')::int AS extracted, (o.state = 'published')::int AS published, (o.state IN ('candidate','in_review'))::int AS awaiting,
    (o.state = 'rejected')::int AS rejected, (${DUP('obs_records', 'o.id')})::int AS dup, NULL::timestamptz AS collected_at
  FROM obs_records o WHERE o.dataset = '${dataset.replace(/'/g, "''")}' AND o.state <> 'archived'`;

// ------------------------------------------------------------------ the run

const k = (j: string, d: string) => `${j}|${d}`;
/** Column types of a cov_cells row in insert order (multi-row VALUES need them on both engines). */
const CAST = ['text', 'text', 'bigint', 'int', 'int', 'int', 'int', 'int', 'int', 'int', 'int', 'text[]', 'int', 'int', 'int', 'int', 'jsonb', 'int', 'int', 'int', 'int', 'int', 'int', 'boolean', 'timestamptz', 'boolean'];

export async function computeCoverage(outer: Db, by = 'coverage') {
  const started = Date.now();
  const runId = Number((await outer.query<{ id: string }>(`INSERT INTO cov_runs (run_by) VALUES ($1) RETURNING id`, [by])).rows[0]!.id);
  try {
    const result = await outer.transaction(async (db) => {
      const juris = await jurisdictions(db, runId);
      const kindOf = new Map(juris.map((j) => [j.code, j.kind]));
      const datasets = (await db.query<{ id: string; status: string; name: string }>(`SELECT id, status, name FROM ds_datasets WHERE id <> ALL($1::text[]) AND kind <> 'intelligence_observatory' ORDER BY number NULLS LAST, id`, [EXCLUDED_DATASETS])).rows;
      const cells = new Map<string, Cell>();
      const cell = (j: string, d: string) => {
        let c = cells.get(k(j, d));
        if (!c) {
          const appl = applicable(d);
          const n = (m: Metric) => (appl.includes(m) ? 0 : null);
          c = { jurisdiction: j, dataset: d, sources_identified: 0, sources_suggested: 0, sources_registered: 0, sources_official: 0, sources_collected: 0, sources_success_recorded: 0,
            sources_not_collected: 0, sources_paid: 0, languages: [], records_collected: n('records_collected'), candidates: n('candidates'), extracted: n('extracted'), valid: null, verified: {},
            verified_human: n('verified_human'), primary_source_records: n('primary_source_records'), published: n('published'), awaiting_review: n('awaiting_review'), rejected: n('rejected'),
            unresolved_duplicates: n('unresolved_duplicates'), suppressed: false, last_collection_at: null, primary_source_coverage: false };
          cells.set(k(j, d), c);
        }
        return c;
      };
      const later = (a: string | null, b: unknown) => { if (!b) return a; const x = new Date(b as string).toISOString(); return !a || x > a ? x : a; };
      // Every country × every dataset exists, with zeros (or NULL where not applicable).
      for (const j of juris) if (j.kind !== 'subnational' && j.kind !== 'unrecorded') for (const d of datasets) cell(j.code, d.id);
      const ids = datasets.map((d) => d.id);
      const known = (j: string | null) => (j && kindOf.has(j) ? j : null);

      // ---- sources (registry), by country and by ISO 3166-2 jurisdiction
      for (const [col, filter] of [['s.country', `s.country IS NOT NULL`], ['s.jurisdiction', `s.jurisdiction ~ '${SUB_ISO}'`]] as const) {
        const rows = (await db.query<any>(`SELECT ${col} AS j, d, count(*)::int AS registered, count(*) FILTER (WHERE s.official)::int AS official,
            count(*) FILTER (WHERE EXISTS (SELECT 1 FROM src_attempts a WHERE a.source_id = s.id AND a.kind = 'collection' AND a.ok))::int AS collected,
            count(*) FILTER (WHERE s.last_success_at IS NOT NULL)::int AS success,
            count(*) FILTER (WHERE s.access NOT IN ('public','free_registration'))::int AS not_collected, count(*) FILTER (WHERE s.access = 'not_collected_paid')::int AS paid,
            bool_or(s.authority_tier = 1 AND (s.last_success_at IS NOT NULL OR EXISTS (SELECT 1 FROM src_attempts a WHERE a.source_id = s.id AND a.kind = 'collection' AND a.ok))) AS primary_ok,
            max((SELECT max(a.finished_at) FROM src_attempts a WHERE a.source_id = s.id AND a.kind = 'collection' AND a.ok)) AS last_attempt, max(s.last_success_at) AS last_success
          FROM src_sources s, unnest(s.datasets) d WHERE ${filter} AND d = ANY($1::text[]) GROUP BY 1, 2`, [ids])).rows;
        for (const r of rows) {
          const j = known(r.j);
          if (!j) continue;
          const c = cell(j, r.d);
          Object.assign(c, { sources_registered: r.registered, sources_official: r.official, sources_collected: r.collected, sources_success_recorded: r.success,
            sources_not_collected: r.not_collected, sources_paid: r.paid });
          c.primary_source_coverage ||= !!r.primary_ok;
          c.last_collection_at = later(later(c.last_collection_at, r.last_attempt), r.last_success);
        }
        const langs = (await db.query<any>(`SELECT ${col} AS j, d, array_agg(DISTINCT l ORDER BY l) AS languages FROM src_sources s, unnest(s.datasets) d, unnest(s.languages) l
          WHERE ${filter} AND d = ANY($1::text[]) GROUP BY 1, 2`, [ids])).rows;
        for (const r of langs) { const j = known(r.j); if (j) cell(j, r.d).languages = r.languages; }
      }
      for (const r of (await db.query<any>(`SELECT country AS j, d, count(*)::int AS n FROM src_suggestions, unnest(datasets) d WHERE status = 'pending' AND country IS NOT NULL AND d = ANY($1::text[]) GROUP BY 1, 2`, [ids])).rows) {
        const j = known(r.j);
        if (j) cell(j, r.d).sources_suggested = r.n;
      }

      // ---- records
      const qa = (await db.query<{ id: string }>(`SELECT id FROM qa_runs WHERE finished_at IS NOT NULL ORDER BY id DESC LIMIT 1`)).rows[0];
      for (const d of datasets) {
        const def = RECORDS[d.id] ?? (d.id in RECORDS ? null : { sql: observatorySql(d.id), types: [] as string[] });
        if (!def) continue;
        const keys = ['j', 'sub'] as const;
        for (const key of keys) {
          const rows = (await db.query<any>(`SELECT x.${key} AS j, sum(x.collected)::int AS collected, sum(x.candidate)::int AS candidates, sum(x.extracted)::int AS extracted,
              sum(x.published)::int AS published, sum(x.awaiting)::int AS awaiting, sum(x.rejected)::int AS rejected, sum(x.dup)::int AS dup, max(x.collected_at) AS collected_at
            FROM (${def.sql}) x WHERE x.${key} IS NOT NULL GROUP BY 1`)).rows;
          for (const r of rows) {
            const j = known(r.j);
            if (!j) continue;
            const c = cell(j, d.id);
            const appl = applicable(d.id);
            const set = (m: Metric, v: number) => { if (appl.includes(m)) (c as any)[m] = v; };
            set('records_collected', r.collected); set('candidates', r.candidates); set('extracted', r.extracted); set('published', r.published);
            set('awaiting_review', r.awaiting); set('rejected', r.rejected); set('unresolved_duplicates', r.dup);
            c.last_collection_at = later(c.last_collection_at, r.collected_at);
          }
          if (d.id === 'bias-registry') continue;
          // verification dimensions of the records (current rows), and validity in the latest data-quality run
          const ver = (await db.query<any>(`SELECT x.${key} AS j, v.dimension, count(DISTINCT x.sid)::int AS n FROM (${def.sql}) x
              JOIN ev_verification v ON v.subject_id = x.sid AND v.current WHERE x.${key} IS NOT NULL AND x.sid IS NOT NULL AND x.extracted = 1 AND ${VERIFIED_SQL} GROUP BY 1, 2`)).rows;
          for (const r of ver) {
            const j = known(r.j);
            if (!j) continue;
            const c = cell(j, d.id);
            c.verified[r.dimension] = r.n;
            if (r.dimension === 'human_review' && c.verified_human !== null) c.verified_human = r.n;
            if (r.dimension === 'source_authority' && c.primary_source_records !== null) { c.primary_source_records = r.n; if (r.n > 0) c.primary_source_coverage = true; }
          }
          if (qa && hasValid(d.id)) {
            const bad = new Map((await db.query<any>(`SELECT x.${key} AS j, count(DISTINCT x.sid)::int AS n FROM (${def.sql}) x
                WHERE x.${key} IS NOT NULL AND x.extracted = 1 AND EXISTS (SELECT 1 FROM qa_issues i WHERE i.run_id = $1 AND i.subject_id = x.sid AND i.severity = 'error') GROUP BY 1`, [qa.id])).rows.map((r) => [r.j, r.n]));
            for (const c of cells.values()) if (c.dataset === d.id && (key === 'j' ? kindOf.get(c.jurisdiction) !== 'subnational' : kindOf.get(c.jurisdiction) === 'subnational'))
              c.valid = c.extracted == null ? null : c.extracted - (bad.get(c.jurisdiction) ?? 0);
          }
        }
      }
      // ---- Bias Registry: small counts withheld
      for (const c of cells.values()) if (c.dataset === 'bias-registry' && c.records_collected != null && c.records_collected > 0 && c.records_collected < biasCellMin()) {
        Object.assign(c, { records_collected: null, extracted: null, awaiting_review: null, rejected: null, suppressed: true });
      }
      for (const c of cells.values()) c.sources_identified = c.sources_registered + c.sources_suggested;

      // ---- write
      await db.query(`DELETE FROM cov_cells`);
      const list = [...cells.values()].filter((c) => kindOf.get(c.jurisdiction) !== 'subnational' && kindOf.get(c.jurisdiction) !== 'unrecorded'
        || c.sources_registered > 0 || (c.records_collected ?? 0) > 0 || c.suppressed || c.sources_suggested > 0);
      for (let i = 0; i < list.length; i += 200) {
        const chunk = list.slice(i, i + 200);
        const vals: unknown[] = [];
        const rows = chunk.map((c) => {
          const v = [c.jurisdiction, c.dataset, runId, c.sources_identified, c.sources_suggested, c.sources_registered, c.sources_official, c.sources_collected, c.sources_success_recorded,
            c.sources_not_collected, c.sources_paid, c.languages, c.records_collected, c.candidates, c.extracted, c.valid, JSON.stringify(c.verified), c.verified_human, c.primary_source_records,
            c.published, c.awaiting_review, c.rejected, c.unresolved_duplicates, c.suppressed, c.last_collection_at, c.primary_source_coverage];
          const base = vals.length;
          vals.push(...v);
          return `(${v.map((_, n) => `$${base + n + 1}::${CAST[n]}`).join(',')})`;
        });
        await db.query(`INSERT INTO cov_cells (jurisdiction, dataset, run_id, sources_identified, sources_suggested, sources_registered, sources_official, sources_collected, sources_success_recorded,
            sources_not_collected, sources_paid, languages, records_collected, candidates, extracted, valid, verified, verified_human, primary_source_records, published, awaiting_review, rejected,
            unresolved_duplicates, suppressed, last_collection_at, primary_source_coverage) VALUES ${rows.join(',')}`, vals);
      }
      // ---- the per-dataset report of the day
      const reports = await datasetReports(db, datasets, qa ? Number(qa.id) : null);
      for (const r of reports) {
        await db.query(`INSERT INTO cov_dataset_days (day, dataset, run_id, report) VALUES (current_date, $1, $2::bigint, $3::jsonb)
          ON CONFLICT (day, dataset) DO UPDATE SET run_id = EXCLUDED.run_id, report = EXCLUDED.report`, [r.dataset, runId, JSON.stringify(r)]);
      }
      return { cells: list.length, jurisdictions: juris.length, datasets: datasets.length, quality_run: qa ? Number(qa.id) : null,
        summary: Object.fromEntries(reports.map((r) => [r.dataset, { countries_covered: r.countries_covered, countries_with_primary_source_coverage: r.countries_with_primary_source_coverage, records_collected: r.records_collected }])) };
    });
    const stats = { ...result, ms: Date.now() - started };
    await outer.query(`UPDATE cov_runs SET finished_at = now(), ok = true, stats = $2::jsonb WHERE id = $1`, [runId, JSON.stringify(stats)]);
    return { run_id: runId, ...stats };
  } catch (e) {
    await outer.query(`UPDATE cov_runs SET finished_at = now(), ok = false, error = $2 WHERE id = $1`, [runId, (e as Error).message.slice(0, 1000)]);
    throw e;
  }
}

// ------------------------------------------------------------------ the per-dataset population report (brief §27)

export interface DatasetReport {
  dataset: string; name: string; status: string;
  sources_identified: number; sources_suggested: number; sources_registered: number; sources_official: number; sources_collected: number; sources_success_recorded: number;
  sources_not_collected: number; sources_paid: number; sources_without_country: number; languages: string[];
  candidates: number | null; records_collected: number | null; extracted: number | null; valid: number | null; verified: Record<string, number>; verified_human: number | null;
  published: number | null; awaiting_review: number | null; rejected: number | null; unresolved_duplicates: number | null; records_without_jurisdiction: number | null;
  countries_listed: number; countries_covered: number; countries_with_primary_source_coverage: number; countries_no_records_yet: number; subnational_units_covered: number;
  last_collection_at: string | null; known_gaps: string[]; limitations: string | null;
}

const sumOf = (xs: (number | null)[]) => (xs.every((x) => x === null) ? null : xs.reduce<number>((a, x) => a + (x ?? 0), 0));

async function datasetReports(db: Db, datasets: { id: string; status: string; name: string }[], qaRun: number | null): Promise<DatasetReport[]> {
  const cells = (await db.query<any>(`SELECT c.*, j.kind FROM cov_cells c JOIN cov_jurisdictions j ON j.code = c.jurisdiction`)).rows;
  const notes = new Map((await db.query<any>(`SELECT dataset, text FROM cov_limitations WHERE jurisdiction = '*'`)).rows.map((r) => [r.dataset, r.text]));
  const countries = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM cov_jurisdictions WHERE kind IN ('country','supranational','international')`)).rows[0]!.n;
  const out: DatasetReport[] = [];
  for (const d of datasets) {
    const all = cells.filter((c) => c.dataset === d.id);
    const top = all.filter((c) => c.kind !== 'subnational');   // countries + "no jurisdiction recorded": no double counting
    const nat = top.filter((c) => c.kind !== 'unrecorded');
    // Sources: distinct registry rows of the dataset, whatever their country.
    const s = (await db.query<any>(`SELECT count(*)::int AS registered, count(*) FILTER (WHERE official)::int AS official,
        count(*) FILTER (WHERE EXISTS (SELECT 1 FROM src_attempts a WHERE a.source_id = s.id AND a.kind = 'collection' AND a.ok))::int AS collected,
        count(*) FILTER (WHERE last_success_at IS NOT NULL)::int AS success, count(*) FILTER (WHERE access NOT IN ('public','free_registration'))::int AS not_collected,
        count(*) FILTER (WHERE access = 'not_collected_paid')::int AS paid, count(*) FILTER (WHERE country IS NULL)::int AS no_country,
        coalesce((SELECT array_agg(DISTINCT l ORDER BY l) FROM src_sources s2, unnest(s2.languages) l WHERE $1 = ANY(s2.datasets)), '{}') AS languages
      FROM src_sources s WHERE $1 = ANY(s.datasets)`, [d.id])).rows[0];
    const suggested = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM src_suggestions WHERE status = 'pending' AND $1 = ANY(datasets)`, [d.id])).rows[0]!.n;
    const verified: Record<string, number> = {};
    for (const c of top) for (const [dim, n] of Object.entries(c.verified ?? {})) verified[dim] = (verified[dim] ?? 0) + (n as number);
    const covered = nat.filter((c) => (c.records_collected ?? 0) > 0 || c.suppressed).length;
    const primary = nat.filter((c) => c.primary_source_coverage).length;
    const unrecorded = top.find((c) => c.kind === 'unrecorded');
    const last = all.map((c) => c.last_collection_at).filter(Boolean).map((x: any) => new Date(x).toISOString()).sort().pop() ?? null;
    let records = sumOf(top.map((c) => c.records_collected));
    // Bias Registry totals are counted directly (the withheld small cells are part of the total; no country is named).
    const bias = d.id === 'bias-registry' ? (await db.query<any>(`SELECT count(*)::int AS collected, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM report_coding c WHERE c.report_id = r.id))::int AS extracted,
        count(*) FILTER (WHERE r.status IN ('received','screening','triage','in_review','verifying'))::int AS awaiting, count(*) FILTER (WHERE r.status = 'rejected')::int AS rejected FROM reports r`)).rows[0] : null;
    if (bias) records = bias.collected;
    const gaps: string[] = [];
    if (d.status === 'planned') gaps.push('Planned observatory: no records collected yet (no schema or collection built).');
    gaps.push(`${countries - covered} of ${countries} jurisdictions in the countries list: no records collected yet (this is not evidence of no activity).`);
    if (countries - primary > 0) gaps.push(`${countries - primary} of ${countries} without primary-source coverage (no official source collected and no record backed by an official primary source).`);
    if (s.registered === 0) gaps.push('No source registered for this dataset yet.');
    if (s.registered > 0 && s.collected === 0) gaps.push(`None of the ${s.registered} registered sources has a successful collection attempt recorded in the source registry yet${s.success ? ` (${s.success} have a success recorded by their own collector)` : ''}.`);
    if (s.not_collected) gaps.push(`${s.not_collected} registered sources are not collected (${s.paid} paid access; the others by terms, robots.txt, login, technical reasons or scope).`);
    if (s.no_country) gaps.push(`${s.no_country} registered sources have no country recorded (international or generated families).`);
    if (unrecorded && (unrecorded.records_collected ?? 0) > 0) gaps.push(`${unrecorded.records_collected} records have no jurisdiction recorded, or a code outside the countries list.`);
    if (d.id !== 'bias-registry' && qaRun === null) gaps.push('No data-quality run yet: "passing validation" is not computed.');
    if (d.id === 'bias-registry') gaps.push(`Reports are submissions, not collected from sources; counts per country below ${biasCellMin()} reports are withheld; reports are never published individually.`);
    out.push({
      dataset: d.id, name: d.name, status: d.status,
      sources_identified: s.registered + suggested, sources_suggested: suggested, sources_registered: s.registered, sources_official: s.official, sources_collected: s.collected,
      sources_success_recorded: s.success, sources_not_collected: s.not_collected, sources_paid: s.paid, sources_without_country: s.no_country, languages: s.languages,
      candidates: sumOf(top.map((c) => c.candidates)), records_collected: records, extracted: bias ? bias.extracted : sumOf(top.map((c) => c.extracted)), valid: qaRun === null ? null : sumOf(top.map((c) => c.valid)),
      verified, verified_human: sumOf(top.map((c) => c.verified_human)), published: sumOf(top.map((c) => c.published)), awaiting_review: bias ? bias.awaiting : sumOf(top.map((c) => c.awaiting_review)),
      rejected: bias ? bias.rejected : sumOf(top.map((c) => c.rejected)), unresolved_duplicates: sumOf(top.map((c) => c.unresolved_duplicates)), records_without_jurisdiction: unrecorded ? unrecorded.records_collected : (records === null ? null : 0),
      countries_listed: countries, countries_covered: covered, countries_with_primary_source_coverage: primary, countries_no_records_yet: countries - covered,
      subnational_units_covered: all.filter((c) => c.kind === 'subnational' && (c.records_collected ?? 0) > 0).length,
      last_collection_at: last, known_gaps: gaps, limitations: notes.get(d.id) ?? null,
    });
  }
  return out;
}
