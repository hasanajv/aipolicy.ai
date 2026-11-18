// The data quality report (M1.14; docs/DATA-QUALITY.md; migration 054). For every live record (not archived, not
// withdrawn) of the four public datasets: missing required fields, invalid values (vocabularies, dates, country and
// jurisdiction codes, web addresses), records without sources, records whose last check is older than the dataset's
// period (outdated) or that were never checked, publication readiness of records not yet published, and the licence of
// each dataset (and of each Register source). Read-only towards the datasets; one run replaces the issue list.
//
// The field rules (with each dataset's vocabularies) are passed in by the caller (src/jobs/quality-report.ts), because
// this module may not import a dataset module (rule R4). It reads the dataset tables in SQL only.
import type { Db } from '../../db.js';
import { SUBJECTS, SUBJECT_DATASET, type DatasetSubject } from './fields.js';
import { checkRecord, publicationReadiness, type Issue, type RecordSpec } from './validate.js';

export interface QualitySpec {
  /** Field rules of one row (the dataset's vocabularies may depend on the row, e.g. statuses per kind). */
  rules: (row: Record<string, unknown>) => RecordSpec;
  /** A published record whose last check is older than this is outdated. */
  staleAfterDays: number;
  /** What "last check" means for this dataset (shown in the report). */
  lastChecked: string;
}
export type QualitySpecs = Record<DatasetSubject, QualitySpec>;
/** A further record type (an observatory, M3.0): its own load query (same underscore columns as LOAD) and spec. */
export interface ExtraQuality { subject_type: string; dataset: string; load: string; spec: QualitySpec }

/** The live records, with the facts the checks need: title, publication state, number of sources, last check. */
const LOAD: Record<DatasetSubject, string> = {
  intel_records: `SELECT r.*, r.id::text AS _id, r.title AS _title, p.pub_state AS _pub_state,
      ((SELECT count(*) FROM intel_evidence e WHERE e.record_id = r.id) + CASE WHEN nullif(btrim(r.official_url), '') IS NOT NULL THEN 1 ELSE 0 END)::int AS _sources,
      r.verification_at AS _last_checked, false AS _flag_outdated, NULL::timestamptz AS _review_overdue
    FROM intel_records r JOIN pub_states p ON p.subject_type = 'intel_records' AND p.subject_id = r.id::text WHERE p.pub_state NOT IN ('archived','withdrawn')`,
  intel_institutions: `SELECT r.*, r.id::text AS _id, r.name AS _title, p.pub_state AS _pub_state,
      ((SELECT count(*) FROM intel_evidence e WHERE e.institution_id = r.id) + CASE WHEN nullif(btrim(r.website), '') IS NOT NULL THEN 1 ELSE 0 END)::int AS _sources,
      r.verification_at AS _last_checked, false AS _flag_outdated, NULL::timestamptz AS _review_overdue
    FROM intel_institutions r JOIN pub_states p ON p.subject_type = 'intel_institutions' AND p.subject_id = r.id::text WHERE p.pub_state NOT IN ('archived','withdrawn')`,
  im_cases: `SELECT r.*, r.id AS _id, r.title AS _title, p.pub_state AS _pub_state, (SELECT count(*)::int FROM im_sources s WHERE s.case_id = r.id) AS _sources,
      (SELECT max(s.last_checked) FROM im_sources s WHERE s.case_id = r.id) AS _last_checked, r.status_review_due AS _flag_outdated,
      CASE WHEN r.review_overdue THEN r.next_review_at END AS _review_overdue
    FROM im_cases r JOIN pub_states p ON p.subject_type = 'im_cases' AND p.subject_id = r.id WHERE p.pub_state NOT IN ('archived','withdrawn')`,
  algo_systems: `SELECT r.id, r.source_id, r.entry_url, r.retrieved_at, r.jurisdiction, r.public_body, r.name_original, r.description_original, r.developer, r.start_date, r.language, r.name_en,
      r.level, r.status, r.developer_type, r.impact_assessment, r.personal_data, r.automation_level, r.id AS _id, r.name_original AS _title, p.pub_state AS _pub_state,
      CASE WHEN nullif(btrim(r.entry_url), '') IS NOT NULL THEN 1 ELSE 0 END AS _sources, r.retrieved_at AS _last_checked, false AS _flag_outdated, NULL::timestamptz AS _review_overdue
    FROM algo_systems r JOIN pub_states p ON p.subject_type = 'algo_systems' AND p.subject_id = r.id WHERE p.pub_state NOT IN ('archived','withdrawn')`,
};

interface Row { dataset: string; subject_type: string; subject_id: string; title: string | null; pub_state: string | null; check_id: string; field: string | null; detail: string; severity: string }

export async function runQuality(outer: Db, specs: QualitySpecs, by = 'quality-report', now = new Date(), extras: ExtraQuality[] = []) {
  return outer.transaction(async (db) => {
    const t0 = Date.now();
    const runId = Number((await db.query<{ id: number }>(`INSERT INTO qa_runs (run_by) VALUES ($1) RETURNING id`, [by])).rows[0]!.id);
    const stats: Record<string, any> = {};
    const out: Row[] = [];
    const all = [...SUBJECTS.map((t) => ({ subject_type: t as string, dataset: SUBJECT_DATASET[t], load: LOAD[t], spec: specs[t] })), ...extras];
    for (const { subject_type: t, dataset, load, spec } of all) {
      const s: any = stats[t] = { dataset, records: 0, by_pub_state: {}, by_check: {}, missing_required_by_field: {}, missing_optional_by_field: {}, invalid_by_field: {},
        without_sources: 0, outdated: 0, never_checked: 0, review_overdue: 0, not_published: 0, ready_for_publication: 0, stale_after_days: spec.staleAfterDays, last_checked: spec.lastChecked };
      for (const r of (await db.query<any>(load)).rows) {
        s.records++;
        s.by_pub_state[r._pub_state] = (s.by_pub_state[r._pub_state] ?? 0) + 1;
        const issues: Issue[] = checkRecord(r, spec.rules(r));
        const published = r._pub_state === 'published';
        if (published) {
          const last = r._last_checked ? new Date(r._last_checked) : null;
          if (r._flag_outdated) issues.push({ check: 'outdated', field: null, detail: 'flagged for review by the dataset\'s own check (status older than the review period)', severity: 'warning' });
          else if (!last) issues.push({ check: 'never_checked', field: null, detail: `never checked (${spec.lastChecked})`, severity: 'warning' });
          else if (now.getTime() - last.getTime() > spec.staleAfterDays * 864e5) issues.push({ check: 'outdated', field: null, detail: `last checked ${last.toISOString().slice(0, 10)}, more than ${spec.staleAfterDays} days ago (${spec.lastChecked})`, severity: 'warning' });
          // M2.1: the dataset's own periodic review is overdue (Incident Map: next review date by status group). Listed as
          // "outdated" (the report's existing check), its detail says which kind; counted apart in review_overdue too.
          if (r._review_overdue) { s.review_overdue++; if (!issues.some((i) => i.check === 'outdated')) issues.push({ check: 'outdated', field: null, detail: `periodic review overdue since ${new Date(r._review_overdue).toISOString().slice(0, 10)}`, severity: 'warning' }); }
        }
        const ready = publicationReadiness(issues, { sources: r._sources });
        if (r._sources < 1) { s.without_sources++; issues.push({ check: 'no_source', field: null, detail: 'no source is recorded', severity: published ? 'error' : 'warning' }); }
        if (!published) { s.not_published++; if (ready.ready) s.ready_for_publication++; }
        for (const i of issues) {
          s.by_check[i.check] = (s.by_check[i.check] ?? 0) + 1;
          if (i.check === 'missing_optional') { s.missing_optional_by_field[i.field!] = (s.missing_optional_by_field[i.field!] ?? 0) + 1; continue; }
          if (i.check === 'missing_required') s.missing_required_by_field[i.field!] = (s.missing_required_by_field[i.field!] ?? 0) + 1;
          if (['invalid_date', 'invalid_country', 'invalid_url', 'unknown_value'].includes(i.check)) s.invalid_by_field[i.field!] = (s.invalid_by_field[i.field!] ?? 0) + 1;
          if (i.check === 'outdated') s.outdated++;
          if (i.check === 'never_checked') s.never_checked++;
          out.push({ dataset, subject_type: t, subject_id: String(r._id), title: r._title ? String(r._title).slice(0, 300) : null, pub_state: r._pub_state, check_id: i.check, field: i.field, detail: i.detail.slice(0, 500), severity: i.severity });
        }
      }
    }
    // Licences: of each dataset (ds_datasets), and of each Register source (its open-data licence).
    const lic: any = stats.licences = { datasets_without_licence: [] as string[], register_sources_without_licence: 0 };
    for (const d of (await db.query<any>(`SELECT id, name FROM ds_datasets WHERE id IN (${[...new Set([...Object.values(SUBJECT_DATASET), ...extras.map((e) => e.dataset)])].map((x) => `'${x}'`).join(',')}) AND nullif(btrim(coalesce(licence, '')), '') IS NULL ORDER BY id`)).rows) {
      lic.datasets_without_licence.push(d.id);
      out.push({ dataset: d.id, subject_type: 'ds_datasets', subject_id: d.id, title: d.name, pub_state: null, check_id: 'no_licence', field: 'licence', detail: 'the dataset has no licence recorded (owner decision pending)', severity: 'warning' });
    }
    for (const s of (await db.query<any>(`SELECT s.id, s.name FROM algo_sources s WHERE s.ingested AND nullif(btrim(coalesce(s.licence, '')), '') IS NULL ORDER BY s.id`)).rows) {
      lic.register_sources_without_licence++;
      out.push({ dataset: 'algorithm-register', subject_type: 'algo_sources', subject_id: s.id, title: s.name, pub_state: null, check_id: 'no_licence', field: 'licence', detail: 'the source\'s licence is not recorded', severity: 'warning' });
    }
    await db.query(`DELETE FROM qa_issues WHERE run_id <> $1`, [runId]);
    for (let i = 0; i < out.length; i += 2000) {
      await db.query(`INSERT INTO qa_issues (run_id, dataset, subject_type, subject_id, title, pub_state, check_id, field, detail, severity)
        SELECT $1, x.dataset, x.subject_type, x.subject_id, x.title, x.pub_state, x.check_id, x.field, x.detail, x.severity
        FROM jsonb_to_recordset($2::jsonb) AS x(dataset text, subject_type text, subject_id text, title text, pub_state text, check_id text, field text, detail text, severity text)`, [runId, JSON.stringify(out.slice(i, i + 2000))]);
    }
    stats.issues_listed = out.length;
    stats.duration_ms = Date.now() - t0;
    await db.query(`UPDATE qa_runs SET finished_at = now(), stats = $2::jsonb WHERE id = $1`, [runId, JSON.stringify(stats)]);
    return { run_id: runId, stats };
  });
}

const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : d ?? null);
/** The latest finished run (summary) for the admin page. */
export async function latestQuality(db: Db) {
  const r = (await db.query<any>(`SELECT id::int AS id, started_at, finished_at, run_by, stats FROM qa_runs WHERE finished_at IS NOT NULL ORDER BY id DESC LIMIT 1`)).rows[0];
  return r ? { ...r, started_at: iso(r.started_at), finished_at: iso(r.finished_at) } : null;
}
/** Issues of the latest run, filtered (subject types the viewer may see are passed in). */
export async function listIssues(db: Db, q: { subject_types: string[]; dataset?: string; check?: string; field?: string; severity?: string; page?: string }) {
  const params: unknown[] = [q.subject_types];
  const p = (v: unknown) => { params.push(v); return `$${params.length}`; };
  const w = [`i.subject_type = ANY($1::text[])`, `i.run_id = (SELECT max(id) FROM qa_runs WHERE finished_at IS NOT NULL)`];
  if (q.dataset) w.push(`i.dataset = ${p(q.dataset)}`);
  if (q.check) w.push(`i.check_id = ${p(q.check)}`);
  if (q.field) w.push(`i.field = ${p(q.field)}`);
  if (q.severity) w.push(`i.severity = ${p(q.severity)}`);
  const page = Math.max(1, Math.min(2000, Number(q.page) || 1));
  const where = w.join(' AND ');
  const total = Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM qa_issues i WHERE ${where}`, params)).rows[0]!.n);
  const items = (await db.query<any>(`SELECT i.id::int AS id, i.dataset, i.subject_type, i.subject_id, i.title, i.pub_state, i.check_id, i.field, i.detail, i.severity FROM qa_issues i WHERE ${where}
    ORDER BY CASE i.severity WHEN 'error' THEN 0 WHEN 'warning' THEN 1 ELSE 2 END, i.dataset, i.check_id, i.subject_id LIMIT 50 OFFSET ${(page - 1) * 50}`, params)).rows;
  return { items, total, page, pageSize: 50 };
}
