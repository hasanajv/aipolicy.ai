// Admin API of the shared record layer (Phase 1):
//
//   Record panels on the existing record screens (M1.9 verification dimensions, M1.11 history), mounted under each
//   dataset's own area so the same people see them as see the record:
//     GET /intel/record-info/:type/:id                 (hub area: intel_records, intel_institutions, algo_systems)
//     GET /intel/record-info/:type/:id/versions/:v
//     GET /incidents/record-info/im_cases/:id          (reports area: Incident Map cases)
//     GET /incidents/record-info/im_cases/:id/versions/:v
//   Unified review tasks (M1.12), read view, any signed-in staff member; each sees only the tasks of their own areas:
//     GET /review                 list with filters and grouping       POST /review/sync   mirror the queues now
//   Data quality (M1.14), datasets area (advisors have no access); issues limited to the datasets of the person's areas:
//     GET /datasets/quality       latest report      GET /datasets/quality/issues      POST /datasets/quality/run
//     POST /datasets/quality/derive   recompute verification dimensions and record versions now (same as the jobs)
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import { audit, areasFor, isAdminRole, type AdminEnv } from './auth.js';
import { recordVerification, RECORD_DIMENSIONS, DIMENSION_LABELS, VALUE_LABELS } from '../modules/evidence/verification.js';
import { recordHistory, versionSnapshot, PUB_STATES, PUB_STATE_MAPPING, type DatasetSubject } from '../modules/publishing/versions.js';
import { listTasks, taskCounts } from '../modules/review/store.js';
import { latestQuality, listIssues } from '../modules/quality/report.js';
import { SUBJECT_LABEL } from '../modules/quality/fields.js';
import { runReviewSync } from '../jobs/review-sync.js';
import { runQualityReport } from '../jobs/quality-report.js';
import { runVerificationSync } from '../jobs/verification-sync.js';
import { runVersionsSync } from '../jobs/versions-sync.js';
import { OBSERVATORY_DEFS } from '../modules/datasets/index.js';

const ID: Record<DatasetSubject, RegExp> = {
  intel_records: /^[0-9a-f-]{36}$/, intel_institutions: /^[0-9a-f-]{36}$/, im_cases: /^IM-[0-9A-F]{6,8}$/, algo_systems: /^AR-[0-9A-F]{10}$/,
};
/** The admin area each record type belongs to (the same as its own screens). */
export const AREA_OF: Record<DatasetSubject, 'hub' | 'reports'> = { intel_records: 'hub', intel_institutions: 'hub', algo_systems: 'hub', im_cases: 'reports' };

/** The record panels for the given record types (mounted once under /intel and once under /incidents). */
export function recordInfoAdmin(deps: Deps, types: DatasetSubject[]) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const typeOf = (t: string | undefined) => (types as string[]).includes(t ?? '') ? (t as DatasetSubject) : null;
  app.get('/:type/:id', async (c) => {
    const t = typeOf(c.req.param('type')), id = c.req.param('id');
    if (!t || !ID[t].test(id)) return c.json({ error: 'not_found' }, 404);
    const [verification, history] = await Promise.all([recordVerification(db, t, id), recordHistory(db, t, id)]);
    return c.json({ subject_type: t, subject_label: SUBJECT_LABEL[t], id, verification, history, mapping: PUB_STATE_MAPPING[t] });
  });
  app.get('/:type/:id/versions/:v', async (c) => {
    const t = typeOf(c.req.param('type')), id = c.req.param('id'), v = Number(c.req.param('v'));
    if (!t || !ID[t].test(id) || !Number.isInteger(v) || v < 1) return c.json({ error: 'not_found' }, 404);
    const r = await versionSnapshot(db, t, id, v);
    return r ? c.json(r) : c.json({ error: 'not_found' }, 404);
  });
  return app;
}

const viewer = (c: { get: (k: 'staff') => { accountRole: Parameters<typeof areasFor>[0]; role: string } }) => {
  const s = c.get('staff');
  return { areas: areasFor(s.accountRole) as string[], admin: isAdminRole(s.role) };
};

export function reviewAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  app.get('/', async (c) => c.json({ ...(await listTasks(db, viewer(c), c.req.query())), counts: await taskCounts(db, viewer(c)) }));
  app.post('/sync', async (c) => {
    const r = await runReviewSync(db, c.get('staff').name);
    await audit(deps, c.get('staff'), 'mirrored the review queues into the review list', null);
    // Only the queues of the person's own areas are reported back.
    const v = viewer(c);
    return c.json({ ok: true, open: (await taskCounts(db, v)).reduce((a, x) => a + x.tasks, 0), queues: Object.keys(r.stats).length });
  });
  return app;
}

export function qualityAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const visibleTypes = (c: any): DatasetSubject[] => {
    const a = viewer(c).areas;
    return (Object.keys(AREA_OF) as DatasetSubject[]).filter((t) => a.includes(AREA_OF[t]));
  };
  /** Observatories (M3.0) whose area the person opens. */
  const obsTypes = (c: any) => OBSERVATORY_DEFS.filter((d) => viewer(c).areas.includes(d.area));
  app.get('/', async (c) => {
    const types = visibleTypes(c);
    const run = await latestQuality(db);
    const stats = run?.stats ?? {};
    const datasets: any[] = [...types.map((t) => ({ subject_type: t, label: SUBJECT_LABEL[t], ...(stats[t] ?? {}) })),
      ...obsTypes(c).map((d) => ({ subject_type: d.recordType, label: `${d.label} (${d.plural})`, ...(stats[d.recordType] ?? {}) }))];
    const licences = stats.licences ? {
      datasets_without_licence: (stats.licences.datasets_without_licence as string[]).filter((d) => datasets.some((x: any) => x.dataset === d)),
      register_sources_without_licence: types.includes('algo_systems') ? stats.licences.register_sources_without_licence : null,
    } : null;
    return c.json({ run: run ? { id: run.id, started_at: run.started_at, finished_at: run.finished_at, run_by: run.run_by, duration_ms: stats.duration_ms } : null, datasets, licences,
      dimensions: RECORD_DIMENSIONS.map((d) => ({ id: d, label: DIMENSION_LABELS[d] })), values: VALUE_LABELS, pub_states: PUB_STATES });
  });
  app.get('/issues', async (c) => {
    const types = visibleTypes(c);
    const subject_types = [...types, ...obsTypes(c).map((d) => d.recordType), ...(types.includes('algo_systems') ? ['algo_sources'] : []), ...(types.length || obsTypes(c).length ? ['ds_datasets'] : [])];
    const q = c.req.query();
    const r = await listIssues(db, { subject_types, dataset: q.dataset, check: q.check, field: q.field, severity: q.severity, page: q.page });
    // A dataset-level licence row is only shown for datasets the person may see.
    const allowed = new Set([...types.map((t) => ({ intel_records: 'law-and-standards', intel_institutions: 'law-and-standards', im_cases: 'incident-map', algo_systems: 'algorithm-register' })[t]), ...obsTypes(c).map((d) => d.dataset)]);
    return c.json({ ...r, items: r.items.filter((i: any) => i.subject_type !== 'ds_datasets' || allowed.has(i.dataset)) });
  });
  app.post('/run', async (c) => {
    const r = await runQualityReport(db, c.get('staff').name);
    await audit(deps, c.get('staff'), 'ran the data quality report', String(r.run_id));
    return c.json({ ok: true, run_id: r.run_id });
  });
  app.post('/derive', async (c) => {
    const v = await runVerificationSync(db, c.get('staff').name);
    const s = await runVersionsSync(db, c.get('staff').name);
    await audit(deps, c.get('staff'), 'recomputed the verification dimensions and record versions', null, { dimensions_created: v.stats.rows_created, versions_backfilled: s.stats.backfilled });
    const types = visibleTypes(c);   // counts only for the datasets of the person's own areas
    return c.json({ ok: true, records: Object.fromEntries(types.map((t) => [t, v.stats.records[t] ?? 0])), versions_backfilled: Object.fromEntries(types.map((t) => [t, s.stats.backfilled[t] ?? 0])) });
  });
  return app;
}
