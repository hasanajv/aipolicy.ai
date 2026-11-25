// M6.3 — dataset workspaces (brief §14.2; docs/ADMIN-CONTROL-CENTRE.md §7). One consistent overview per dataset:
// Law & Standards, the Algorithm Register, the Incident Map and every observatory (Governance Implementation and
// Accountability & Remedy included).
//
//   GET /workspaces        every dataset the person may open, with its headline figures
//   GET /workspaces/:id    one dataset: records by publication state, review backlog, collection (sources, attempts in
//                          30 days, the dataset's jobs), data-quality findings of the latest run, unresolved duplicates,
//                          the coverage summary of the latest coverage run (administrators: area "coverage"), quick
//                          links (queue, records, sources, methodology, exports) and recent activity.
//
// Area "datasets" at the route (permissions.ts); inside, each dataset additionally needs the view capability of its own
// area (Law & Standards and the Register: hub; Incident Map: incidents; observatories: observatories), the jobs need
// jobs:view and the coverage summary coverage:view. Nothing is stored: every figure is read from the existing tables
// when the page opens (no sample, no estimate); where something has never run, the answer says so.
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import type { AdminEnv } from './auth.js';
import { can, type Capability } from './permissions.js';
import { viewerOf } from './review.js';
import { queueSummary } from '../modules/review/store.js';
import { OBSERVATORY_DEFS } from '../modules/datasets/index.js';
import { PUB_STATES } from '../modules/publishing/versions.js';
import { syncJobCatalog } from '../worker.js';

type Db = Deps['db'];
const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());

export interface WorkspaceDef {
  id: string; area: string; kind: 'native' | 'observatory' | 'governance';
  /** rec_versions / pub_states subject types of the dataset's records. */
  types: string[];
  records: string;
  exports: { label: string; href: string; kind: 'public' | 'admin' }[];
}

/** The datasets that have a workspace, in the order of the dataset registry. Bias Registry (sealed), News and
 *  aipolicy Monthly (publications) have their own screens and no workspace. */
export function workspaceDefs(): WorkspaceDef[] {
  const pub = (path: string, label = 'Published records (CSV, reader account)') => ({ label, href: path, kind: 'public' as const });
  return [
    { id: 'law-and-standards', area: 'hub', kind: 'native', types: ['intel_records', 'intel_institutions'], records: '#/hub/records',
      exports: [pub('/v1/intel/export.csv'), { label: 'Data & Verification Archive (monthly workbooks)', href: '#/hub/archive', kind: 'admin' }] },
    { id: 'algorithm-register', area: 'hub', kind: 'native', types: ['algo_systems'], records: '#/hub/register', exports: [pub('/v1/algorithms/export.csv', 'Visible entries (CSV, reader account)')] },
    { id: 'incident-map', area: 'incidents', kind: 'native', types: ['im_cases'], records: '#/incident-map/cases', exports: [pub('/v1/incidents/export.csv', 'Published cases (CSV, reader account)')] },
    ...OBSERVATORY_DEFS.map((d) => ({ id: d.dataset, area: d.area, kind: 'observatory' as const, types: [d.recordType], records: `#/observatory/${d.slug}`,
      exports: [pub(`${d.apiPath}/export.csv`), pub(`${d.apiPath}/export.xlsx`, 'Published records (Excel with codebook, reader account)')] })),
    { id: 'governance-implementation', area: 'observatories', kind: 'governance', types: [], records: '#/governance', exports: [] },
  ];
}

const STATE_LABEL: Record<string, string> = PUB_STATES;

/** Records by publication state (the shared vocabulary) and by the dataset's own state, from the view pub_states. */
export async function recordStates(db: Db, d: WorkspaceDef) {
  if (d.kind === 'governance') {
    const ind = (await db.query<any>(`SELECT status AS native_state, count(*)::int AS n FROM gov_indicators GROUP BY 1 ORDER BY 1`)).rows;
    const obs = (await db.query<any>(`SELECT review_state AS native_state, count(*)::int AS n FROM gov_observations GROUP BY 1 ORDER BY 1`)).rows;
    // Governance has its own vocabulary: indicators (draft → approved) and observations (proposed → confirmed). An
    // observation is public only when it is confirmed and its indicator approved (gov_public_observations).
    const pub = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM gov_public_observations`)).rows[0]!.n;
    const total = obs.reduce((a: number, r: any) => a + r.n, 0);
    return { total, published: pub, by_pub_state: [] as { state: string; label: string; n: number }[],
      by_native_state: [...ind.map((r: any) => ({ type: 'gov_indicators', label: 'Indicators', state: r.native_state, n: r.n })), ...obs.map((r: any) => ({ type: 'gov_observations', label: 'Observations', state: r.native_state, n: r.n }))],
      note: 'Observations become public only when a person confirmed them and the indicator is approved by a researcher.' };
  }
  const rows = (await db.query<any>(`SELECT subject_type, native_state, pub_state, count(*)::int AS n FROM pub_states WHERE subject_type = ANY($1::text[]) GROUP BY 1, 2, 3 ORDER BY 1, 4 DESC`, [d.types])).rows;
  const by = new Map<string, number>();
  for (const r of rows) if (r.pub_state) by.set(r.pub_state, (by.get(r.pub_state) ?? 0) + r.n);
  const main = d.types[0];
  const mainRows = rows.filter((r: any) => r.subject_type === main);
  return {
    total: mainRows.reduce((a: number, r: any) => a + r.n, 0),
    published: mainRows.filter((r: any) => r.pub_state === 'published').reduce((a: number, r: any) => a + r.n, 0),
    by_pub_state: Object.keys(PUB_STATES).map((s) => ({ state: s, label: STATE_LABEL[s]!, n: mainRows.filter((r: any) => r.pub_state === s).reduce((a: number, r: any) => a + r.n, 0) })),
    by_native_state: rows.map((r: any) => ({ type: r.subject_type, label: r.subject_type, state: r.native_state ?? 'deleted', pub_state: r.pub_state, n: r.n })),
    note: d.types.length > 1 ? `Totals count ${main}; the other record types are listed below by state.` : null,
  };
}

async function collection(db: Db, id: string) {
  const s = (await db.query<any>(`SELECT count(*)::int AS registered, count(*) FILTER (WHERE enabled)::int AS enabled,
      count(*) FILTER (WHERE access NOT IN ('public','free_registration'))::int AS not_collected,
      count(*) FILTER (WHERE enabled AND (consecutive_failures > 0 OR last_error IS NOT NULL OR last_status IN ('error','failed')))::int AS failing,
      max(last_attempt_at) AS last_attempt_at, max(last_success_at) AS last_success_at
    FROM src_sources WHERE $1 = ANY(datasets)`, [id])).rows[0];
  const a = (await db.query<any>(`SELECT count(*)::int AS attempts, count(*) FILTER (WHERE a.ok)::int AS ok, max(a.started_at) AS last_at,
      max(a.started_at) FILTER (WHERE a.ok) AS last_ok_at
    FROM src_attempts a JOIN src_sources s ON s.id = a.source_id WHERE $1 = ANY(s.datasets) AND a.kind = 'collection' AND a.started_at > now() - interval '30 days'`, [id])).rows[0];
  return { sources_registered: s.registered, sources_enabled: s.enabled, sources_not_collected: s.not_collected, sources_failing: s.failing,
    last_attempt_at: iso(s.last_attempt_at), last_success_at: iso(s.last_success_at),
    attempts_30d: a.attempts, attempts_ok_30d: a.ok, success_rate_30d: a.attempts ? Math.round((a.ok / a.attempts) * 1000) / 1000 : null,
    last_collection_attempt_at: iso(a.last_at), last_collection_ok_at: iso(a.last_ok_at) };
}

async function jobsOf(db: Db, id: string) {
  return (await db.query<any>(`SELECT j.kind, j.name, j.label, j.schedule,
      (SELECT r.status FROM automation_runs r WHERE r.job_kind = j.kind AND r.job = j.name ORDER BY r.at DESC NULLS LAST LIMIT 1) AS last_status,
      (SELECT max(r.at) FROM automation_runs r WHERE r.job_kind = j.kind AND r.job = j.name) AS last_run_at,
      (SELECT max(r.at) FROM automation_runs r WHERE r.job_kind = j.kind AND r.job = j.name AND r.status = 'succeeded') AS last_success_at
    FROM automation_jobs j WHERE j.dataset = $1 ORDER BY j.kind, j.name`, [id])).rows
    .map((r: any) => ({ kind: r.kind, name: r.name, label: r.label, schedule: r.schedule, last_status: r.last_status ?? 'never', last_run_at: iso(r.last_run_at), last_success_at: iso(r.last_success_at),
      link: `#/jobs/${r.kind}/${encodeURIComponent(r.name)}` }));
}

async function quality(db: Db, id: string) {
  const run = (await db.query<any>(`SELECT id::int AS id, finished_at FROM qa_runs WHERE finished_at IS NOT NULL ORDER BY id DESC LIMIT 1`)).rows[0];
  if (!run) return { run: null, records_with_findings: 0, errors: 0, warnings: 0, info: 0, by_check: [] };
  const by = (await db.query<any>(`SELECT check_id, severity, count(*)::int AS n FROM qa_issues WHERE run_id = $1 AND dataset = $2 GROUP BY 1, 2 ORDER BY 3 DESC`, [run.id, id])).rows;
  const recs = (await db.query<{ n: number }>(`SELECT count(DISTINCT (subject_type, subject_id))::int AS n FROM qa_issues WHERE run_id = $1 AND dataset = $2 AND subject_type <> 'ds_datasets'`, [run.id, id])).rows[0]!.n;
  const sum = (s: string) => by.filter((r: any) => r.severity === s).reduce((a: number, r: any) => a + r.n, 0);
  return { run: { id: run.id, finished_at: iso(run.finished_at) }, records_with_findings: recs, errors: sum('error'), warnings: sum('warning'), info: sum('info'), by_check: by };
}

async function duplicates(db: Db, id: string) {
  const by = (await db.query<any>(`SELECT band, count(*)::int AS n FROM dd_candidates WHERE dataset = $1 AND state IN ('open','deferred') GROUP BY 1`, [id])).rows;
  const flag = id === 'algorithm-register'
    ? (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM algo_systems WHERE possible_duplicate_of IS NOT NULL AND hidden_at IS NULL AND withdrawn_at IS NULL`)).rows[0]!.n : null;
  const band = (b: string) => by.find((r: any) => r.band === b)?.n ?? 0;
  return { open_pairs: band('high') + band('medium') + band('low'), high: band('high'), medium: band('medium'), low: band('low'), register_flags: flag };
}

async function coverage(db: Db, id: string) {
  const r = (await db.query<any>(`SELECT day::text AS day, report FROM cov_dataset_days WHERE dataset = $1 ORDER BY day DESC LIMIT 1`, [id])).rows[0];
  if (!r) return { restricted: false, day: null, note: 'No coverage run yet (Sources & datasets → Coverage → Compute now, or the daily job "coverage").' };
  const x = r.report ?? {};
  const pick = ['sources_identified', 'sources_registered', 'sources_collected', 'sources_not_collected', 'records_collected', 'published', 'awaiting_review', 'unresolved_duplicates',
    'countries_covered', 'countries_with_primary_source_coverage', 'countries_no_records_yet', 'last_collection_at'];
  return { restricted: false, day: r.day, figures: Object.fromEntries(pick.map((k) => [k, x[k] ?? null])), known_gaps: Array.isArray(x.known_gaps) ? x.known_gaps : [] };
}

export async function activity(db: Db, d: WorkspaceDef, limit = 12) {
  if (d.kind === 'governance') {
    return (await db.query<any>(`SELECT * FROM (
        SELECT v.saved_at AS at, 'gov_indicators' AS subject_type, v.indicator_id AS subject_id, i.name AS title, 'saved version ' || v.version AS action, v.saved_by AS actor, v.change_note AS note
          FROM gov_indicator_versions v JOIN gov_indicators i ON i.id = v.indicator_id
        UNION ALL SELECT a.decided_at, 'gov_indicators', a.indicator_id, i.name, a.decision || ' (version ' || a.version || ')', a.staff_name, a.note
          FROM gov_indicator_approvals a JOIN gov_indicators i ON i.id = a.indicator_id
        UNION ALL SELECT o.confirmed_at, 'gov_observations', o.id::text, o.indicator_id || ' · ' || o.jurisdiction || ' · ' || o.period, 'confirmed', o.confirmed_by_name, NULL
          FROM gov_observations o WHERE o.confirmed_at IS NOT NULL) x
      ORDER BY at DESC NULLS LAST LIMIT ${limit}`)).rows.map((r: any) => ({ ...r, at: iso(r.at) }));
  }
  if (d.kind === 'observatory') {
    return (await db.query<any>(`SELECT h.at, o.record_type AS subject_type, h.record_id AS subject_id, o.title, h.action, h.actor, h.actor_kind, h.note
      FROM obs_history h JOIN obs_records o ON o.id = h.record_id WHERE o.dataset = $1 ORDER BY h.at DESC, h.id DESC LIMIT ${limit}`, [d.id])).rows
      .map((r: any) => ({ ...r, at: iso(r.at), link: `${d.records}/record/${encodeURIComponent(r.subject_id)}` }));
  }
  return (await db.query<any>(`SELECT v.at, v.subject_type, v.subject_id, coalesce(v.snapshot->>'title', v.snapshot->>'name', v.snapshot->>'name_en', v.snapshot->>'name_original') AS title,
      CASE WHEN v.version = 1 THEN 'version 1' ELSE 'version ' || v.version END || coalesce(' · ' || v.pub_state, ' · deleted') AS action, v.changed_by AS actor, v.reason AS note
    FROM rec_versions v WHERE v.subject_type = ANY($1::text[]) ORDER BY v.at DESC, v.id DESC LIMIT ${limit}`, [d.types])).rows.map((r: any) => ({ ...r, at: iso(r.at) }));
}

export function workspacesAdmin(deps: Deps) {
  const { db, cfg } = deps;
  const app = new Hono<AdminEnv>();
  const visible = (role: string) => workspaceDefs().filter((d) => can(role, `${d.area}:view` as Capability));
  const meta = async (ids: string[]) => new Map((await db.query<any>(`SELECT id, number, name, short_name, kind, status, public, methodology_url, page_url, update_frequency, position
    FROM ds_datasets WHERE id = ANY($1::text[])`, [ids])).rows.map((r: any) => [r.id, r]));

  app.get('/', async (c) => {
    const s = c.get('staff');
    const defs = visible(s.accountRole);
    const m = await meta(defs.map((d) => d.id));
    const v = await viewerOf(c, db);
    const queues = await queueSummary(db, v);
    const items = [];
    for (const d of defs) {
      const ds = m.get(d.id);
      if (!ds) continue;   // a dataset not (yet) registered has no workspace
      const st = await recordStates(db, d);
      const q = queues.filter((x: any) => x.dataset === d.id);
      const col = await collection(db, d.id);
      const qa = await quality(db, d.id);
      const dup = await duplicates(db, d.id);
      items.push({ id: d.id, name: ds.name, short_name: ds.short_name, kind: ds.kind, status: ds.status, public: ds.public, position: ds.position,
        records: { total: st.total, published: st.published },
        review: { tasks: q.reduce((a: number, x: any) => a + x.tasks, 0), high: q.reduce((a: number, x: any) => a + x.high, 0), overdue: q.reduce((a: number, x: any) => a + x.overdue, 0) },
        sources: { registered: col.sources_registered, failing: col.sources_failing }, last_success_at: col.last_success_at,
        quality: { errors: qa.errors, warnings: qa.warnings }, duplicates: dup.open_pairs + (dup.register_flags ?? 0), link: `#/workspaces/${d.id}` });
    }
    items.sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
    return c.json({ items, generated_at: new Date().toISOString() });
  });

  app.get('/:id', async (c) => {
    const s = c.get('staff');
    const d = visible(s.accountRole).find((x) => x.id === c.req.param('id'));
    if (!d) return c.json({ error: 'not_found' }, 404);
    const ds = (await meta([d.id])).get(d.id);
    if (!ds) return c.json({ error: 'not_found' }, 404);
    const v = await viewerOf(c, db);
    const queues = (await queueSummary(db, v)).filter((x: any) => x.dataset === d.id)
      .map((x: any) => ({ queue: x.queue, label: x.label, tasks: x.tasks, items: x.items, high: x.high, overdue: x.overdue, deferred: x.deferred, mine: x.mine, oldest: x.oldest, link: `#/review?queue=${encodeURIComponent(x.queue)}` }));
    const site = cfg.publicSiteUrl.replace(/\/$/, '');
    const canCoverage = can(s.accountRole, 'coverage:view');
    const canJobs = can(s.accountRole, 'jobs:view');
    if (canJobs) await syncJobCatalog(db);   // the catalogue of jobs (written from the code), as the health page does
    return c.json({
      dataset: { id: d.id, name: ds.name, short_name: ds.short_name, kind: ds.kind, status: ds.status, public: ds.public, update_frequency: ds.update_frequency },
      records: await recordStates(db, d),
      review: { queues, tasks: queues.reduce((a, x) => a + x.tasks, 0), high: queues.reduce((a, x) => a + x.high, 0), overdue: queues.reduce((a, x) => a + x.overdue, 0) },
      collection: await collection(db, d.id),
      jobs: canJobs ? await jobsOf(db, d.id) : null,
      quality: await quality(db, d.id),
      duplicates: await duplicates(db, d.id),
      coverage: canCoverage ? await coverage(db, d.id) : { restricted: true, note: 'The coverage report is for administrators (area “Coverage”).' },
      links: {
        queue: `#/review?dataset=${encodeURIComponent(d.id)}`, records: d.records, sources: `#/sources?dataset=${encodeURIComponent(d.id)}`, source_health: `#/source-health?dataset=${encodeURIComponent(d.id)}`,
        quality: '#/data-quality', duplicates: '#/duplicates', coverage: canCoverage ? `#/coverage` : null,
        methodology: ds.methodology_url ? `${site}${ds.methodology_url}` : null, public_page: ds.public && ds.page_url ? `${site}${ds.page_url}` : null,
        exports: d.exports,
      },
      activity: await activity(db, d),
      generated_at: new Date().toISOString(),
    });
  });
  return app;
}
