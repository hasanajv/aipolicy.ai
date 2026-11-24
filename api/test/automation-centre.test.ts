// M4.2 — one view over every job run (automation_runs) and the automation control centre (/admin/api/jobs).
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { hashSecret } from '../src/crypto.js';
import { JOBS, tick, jobCatalog } from '../src/worker.js';
import { runRegisteredQueue } from '../src/modules/jobs/registry.js';
import { monthlySettings } from '../src/intel/monthly.js';
import { enqueue } from '../src/intel/queue.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const W = { 'x-admin-request': '1' };
async function staff(ctx: Ctx, role: string) {
  const email = `${role}@jobs.test`;
  await ctx.db.query(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,$4,false)`, [email, `Test ${role}`, role, await hashSecret('correct horse battery')]);
  const res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email, password: 'correct horse battery' }) });
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
  return async (method: string, path: string, body?: unknown) => {
    const r = await ctx.app.request('/admin/api' + path, { method, headers: { 'content-type': 'application/json', cookie, ...W }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => null) as any };
  };
}
const deps = (ctx: Ctx) => ({ db: ctx.db, cfg: ctx.cfg, ai: null, mail: async () => {} });

/** One sample row in each run table the view reads. */
async function sampleRuns(ctx: Ctx) {
  const q = (sql: string, p: unknown[] = []) => ctx.db.query<any>(sql, p);
  await q(`INSERT INTO job_runs (job, started_at, finished_at, ok, stats) VALUES ('hub-coverage', now() - interval '2 hours', now() - interval '2 hours' + interval '30 seconds', true, '{"processed": 12, "created": 3}')`);
  await q(`INSERT INTO job_runs (job, started_at, finished_at, ok, error) VALUES ('sources-sync', now() - interval '1 hour', now() - interval '1 hour', false, 'connection refused')`);
  const jobId = await enqueue(ctx.db, { type: 'news_cycle' });
  await q(`UPDATE intel_jobs SET status = 'succeeded', attempts = 2, started_at = now() - interval '10 minutes', finished_at = now() - interval '9 minutes', stats = '{"items": 40, "new": 7, "dropped": 30}' WHERE id = $1`, [jobId]);
  const v = (await q(`INSERT INTO intel_verification_runs (kind, label, status, requested_by, started_at, finished_at, stats) VALUES ('recheck', 'Recheck', 'completed', 'Test admin', now() - interval '3 hours', now() - interval '2 hours', '{"subjects": 4, "failed_subjects": 1}') RETURNING id`)).rows[0].id;
  await q(`INSERT INTO ai_runs (task, provider, model, ok, ref, cost_usd) VALUES ('intel.verify', 'openai', 'm', true, $1, 0.25)`, [v]);
  await q(`INSERT INTO algo_runs (period, trigger, status, requested_by, started_at, finished_at, stats, sources) VALUES ('2026-11', 'scheduled', 'partial', 'scheduler', now() - interval '1 day', now() - interval '1 day' + interval '5 minutes',
    '{"rows": 900, "new": 4, "changed": 2, "restored": 1, "withdrawn": 1, "failed": 1, "attempts": 1}', '[{"source_id":"nl-algoritmeregister","status":"ok","rows":900},{"source_id":"fr-etalab","status":"failed","error":"HTTP 503"}]')`);
  await q(`INSERT INTO im_runs (period, trigger, status, requested_by, started_at, finished_at, stats) VALUES ('2026-11', 'manual', 'completed', 'Test admin', now() - interval '1 day', now() - interval '1 day', '{"items_read": 50, "candidates_new": 2, "feeds_failed": 0}')`);
  await q(`INSERT INTO newsletter_editions (status, period_start, period_end, created_by, recipients, distributed_at) VALUES ('distributed', '2026-11-02', '2026-11-08', 'schedule', 120, now() - interval '5 days')`);
  const x = (await q(`INSERT INTO experiments (slug, title, created_by) VALUES ('bench', 'Benchmark (test)', 'Test admin') RETURNING id`)).rows[0].id;
  for (const ok of [true, false]) await q(`INSERT INTO experiment_ai_runs (experiment_id, run_id, question, provider, model_asked, temperature, case_code, profile_code, parse_ok, error, cost_usd, started_by)
    VALUES ($1, 'run-1', 'q', 'openai', 'm', 0, 'c', 'p', $2, $3, 0.1, 'Test admin')`, [x, ok, ok ? null : 'timeout']);
}

describe('automation view (M4.2)', () => {
  it('unions every run table into one shape, with cost from ai_runs where linked', async () => {
    const ctx = await setup();
    await sampleRuns(ctx);
    const tables = (await ctx.db.query<{ t: string }>(`SELECT DISTINCT source_table AS t FROM automation_runs ORDER BY 1`)).rows.map((r) => r.t);
    expect(tables).toEqual(['algo_runs', 'experiment_ai_runs', 'im_runs', 'intel_jobs', 'intel_verification_runs', 'job_runs', 'newsletter_editions']);
    const row = async (table: string) => (await ctx.db.query<any>(`SELECT job_kind, job, status, processed::int, created::int, updated::int, rejected::int, errors::int, retries::int, cost_usd::float, duration_s FROM automation_runs WHERE source_table = $1 ORDER BY at DESC LIMIT 1`, [table])).rows[0];
    expect(await row('job_runs')).toMatchObject({ job: 'sources-sync', status: 'failed', errors: 1 });
    expect(await row('intel_jobs')).toMatchObject({ job_kind: 'queue', job: 'news_cycle', status: 'succeeded', processed: 40, created: 7, rejected: 30, retries: 1, duration_s: 60 });
    expect(await row('intel_verification_runs')).toMatchObject({ job: 'hub-verify', status: 'succeeded', processed: 4, errors: 1, cost_usd: 0.25 });
    expect(await row('algo_runs')).toMatchObject({ job: 'register-monthly', status: 'partial', processed: 900, created: 4, updated: 3, rejected: 1, errors: 1, retries: 0 });
    expect(await row('im_runs')).toMatchObject({ job: 'incidents-monthly', status: 'succeeded', processed: 50, created: 2, errors: 0 });
    expect(await row('newsletter_editions')).toMatchObject({ job: 'weekly', status: 'succeeded', processed: 120, cost_usd: 0 });
    expect(await row('experiment_ai_runs')).toMatchObject({ job_kind: 'manual', job: 'lab-benchmark', status: 'partial', processed: 2, created: 1, rejected: 1, errors: 1 });
    // An unfinished tick with no live lock is shown as interrupted, not as running for ever.
    await ctx.db.query(`INSERT INTO job_runs (job, started_at) VALUES ('hub-schedule', now() - interval '10 minutes')`);
    expect((await row('job_runs')).status).toBe('interrupted');
    await ctx.db.query(`INSERT INTO job_locks (job, locked_until) VALUES ('hub-schedule', now() + interval '5 minutes')`);
    expect((await row('job_runs')).status).toBe('running');
  });

  it('the catalogue covers every scheduled job, every queue job type and the Lab benchmark', async () => {
    const ctx = await setup();
    const cat = await jobCatalog(ctx.db);
    const names = (k: string) => cat.filter((e) => e.kind === k).map((e) => e.name).sort();
    expect(names('worker')).toEqual(Object.keys(JOBS).sort());
    const types = (await ctx.db.query<{ type: string }>(`SELECT type FROM job_types ORDER BY type`)).rows.map((r) => r.type);
    expect(names('queue')).toEqual(types);
    expect(types).toEqual(expect.arrayContaining(['crawl_source', 'news_cycle', 'worker_run']));
    expect(names('manual')).toEqual(['lab-benchmark']);
    for (const e of cat) expect(e.area).toMatch(/^[a-z]+$/);
  });
});

describe('automation control centre (M4.2)', () => {
  it('lists every job with last run, next run and counts; failed runs reach the home "needs attention" count', async () => {
    const ctx = await setup();
    await sampleRuns(ctx);
    const admin = await staff(ctx, 'admin');
    const r = await admin('GET', '/jobs');
    expect(r.status).toBe(200);
    expect(r.body.can_control).toBe(true);
    const by = (id: string) => r.body.jobs.find((j: any) => j.id === id);
    for (const name of Object.keys(JOBS)) expect(by(`worker/${name}`)).toBeTruthy();
    expect(by('worker/hub-coverage')).toMatchObject({ status: 'succeeded', schedule_source: 'code', attention: false, dataset: 'law-and-standards' });
    expect(by('worker/hub-coverage').last).toMatchObject({ processed: 12, created: 3, duration_s: 30 });
    expect(by('worker/hub-coverage').next_run).toBeTruthy();
    expect(by('worker/sources-sync')).toMatchObject({ status: 'failed', attention: true });
    expect(by('worker/register-monthly')).toMatchObject({ status: 'partial', attention: true, schedule_source: 'setting', schedule_editable: true });
    expect(by('queue/news_cycle').last).toMatchObject({ processed: 40, retries: 1 });
    expect(by('manual/lab-benchmark').controls).toEqual({ run: false, pause: false, retry: false });
    expect(r.body.totals.attention).toBeGreaterThanOrEqual(3);   // sources-sync failed, register partial, lab benchmark partial
    const home = await admin('GET', '/dashboard');
    expect(home.body.queues.failing_jobs).toBe(r.body.totals.attention);
    expect(home.body.automation.jobs.map((j: any) => j.name)).toEqual(expect.arrayContaining(['sources-sync', 'register-monthly']));
    // Detail: run history and logs, with links to what the run touched.
    const d = await admin('GET', '/jobs/job/worker/register-monthly');
    expect(d.status).toBe(200);
    expect(d.body.history.items[0]).toMatchObject({ source_table: 'algo_runs', status: 'partial' });
    expect(d.body.schedule_setting).toMatchObject({ kind: 'monthly' });
    const run = await admin('GET', `/jobs/runs/algo_runs/${d.body.history.items[0].run_id}`);
    expect(run.body.parts.map((p: any) => p.status)).toEqual(['ok', 'failed']);
    expect(run.body.links[0].href).toBe('#/hub/register');
  });

  it('Run now queues the job (twice pressed = one job), the queue worker runs it, and a new press later queues again', async () => {
    const ctx = await setup();
    const admin = await staff(ctx, 'admin');
    const a = await admin('POST', '/jobs/job/worker/hub-coverage/run');
    expect(a.status).toBe(202);
    const b = await admin('POST', '/jobs/job/worker/hub-coverage/run');
    expect(b.status).toBe(200);
    expect(b.body.job_id).toBe(a.body.job_id);
    expect((await ctx.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM job_runs WHERE job = 'hub-coverage'`)).rows[0]!.n).toBe(0);   // nothing ran in the request
    const r = await runRegisteredQueue(ctx.db, deps(ctx), { types: ['worker_run'] });
    expect(r.done).toEqual({ worker_run: 1 });
    expect((await ctx.db.query<{ ok: boolean }>(`SELECT ok FROM job_runs WHERE job = 'hub-coverage'`)).rows).toEqual([{ ok: true }]);
    const c = await admin('POST', '/jobs/job/worker/hub-coverage/run');
    expect(c.status).toBe(202);
    expect(c.body.job_id).not.toBe(a.body.job_id);
    // A queue type without parameters can be queued; one that needs a source cannot.
    expect((await admin('POST', '/jobs/job/queue/coverage/run')).status).toBe(202);
    expect((await admin('POST', '/jobs/job/queue/crawl_source/run')).status).toBe(409);
    expect((await admin('POST', '/jobs/job/manual/lab-benchmark/run')).status).toBe(409);
    const log = (await ctx.db.query<{ action: string }>(`SELECT action FROM admin_audit ORDER BY id`)).rows.map((x) => x.action);
    expect(log.filter((x) => /queued an automated job/.test(x)).length).toBe(3);
  });

  it('Pause/Resume is honoured by the worker and the queue; schedules change only where they are a setting', async () => {
    const ctx = await setup();
    const admin = await staff(ctx, 'super_admin');
    expect((await admin('PUT', '/jobs/job/worker/hub-coverage/pause', { paused: true })).status).toBe(200);
    expect(await tick(deps(ctx), new Date('2026-11-18T02:20:00Z'))).not.toContain('hub-coverage');
    expect((await admin('GET', '/jobs')).body.jobs.find((j: any) => j.id === 'worker/hub-coverage')).toMatchObject({ paused: true, next_run: null });
    await admin('PUT', '/jobs/job/worker/hub-coverage/pause', { paused: false });
    expect(await tick(deps(ctx), new Date('2026-11-18T02:20:00Z'))).toContain('hub-coverage');
    // Queue type paused: its jobs wait.
    await admin('PUT', '/jobs/job/queue/worker_run/pause', { paused: true });
    await admin('POST', '/jobs/job/worker/retention/run');
    expect((await runRegisteredQueue(ctx.db, deps(ctx), { types: ['worker_run'] })).jobs).toBe(0);
    await admin('PUT', '/jobs/job/queue/worker_run/pause', { paused: false });
    expect((await runRegisteredQueue(ctx.db, deps(ctx), { types: ['worker_run'] })).jobs).toBe(1);
    // Schedules.
    const code = await admin('PUT', '/jobs/job/worker/retention/schedule', { day: 2 });
    expect(code.status).toBe(409);
    expect(code.body).toMatchObject({ error: 'code_defined' });
    expect((await admin('PUT', '/jobs/job/worker/incidents-monthly/schedule', { day: 3, hour: 4 })).status).toBe(200);
    expect(await monthlySettings(ctx.db)).toMatchObject({ day: 3, hour: 4 });
    // aipolicy Monthly (migration 245): drafted after each monthly update; optionally also on a day of the month.
    expect((await admin('PUT', '/jobs/job/worker/weekly/schedule', { monthDay: 2, prepareAt: '06:30' })).status).toBe(200);
    expect((await admin('GET', '/jobs/job/worker/weekly')).body.schedule_setting).toMatchObject({ kind: 'newsletter', cadence: 'monthly', afterMonthlyUpdate: true, monthDay: 2, prepareAt: '06:30' });
    expect((await admin('PUT', '/jobs/job/worker/weekly/schedule', { monthDay: 31, prepareAt: '6' })).status).toBe(400);
    expect((await admin('PUT', '/jobs/job/worker/weekly/schedule', { weekday: 2 })).status).toBe(400);
  });

  it('dead letter: retry failed, retry one, discard with a note; concurrency limits', async () => {
    const ctx = await setup();
    const admin = await staff(ctx, 'admin');
    const id = await enqueue(ctx.db, { type: 'coverage' });
    await ctx.db.query(`UPDATE intel_jobs SET status = 'failed', attempts = 3, error = 'HTTP 502', last_error_class = 'http_5xx', dead_at = now(), finished_at = now() WHERE id = $1`, [id]);
    const dl = await admin('GET', '/jobs/dead-letter');
    expect(dl.body.items.map((x: any) => x.id)).toEqual([id]);
    expect(dl.body.by_class).toEqual([{ class: 'http_5xx', n: 1 }]);
    expect((await admin('GET', '/jobs')).body.jobs.find((j: any) => j.id === 'queue/coverage')).toMatchObject({ attention: true, dead: 1 });
    const rt = await admin('POST', '/jobs/job/queue/coverage/retry-failed', {});
    expect(rt.body.retried).toBe(1);
    expect((await ctx.db.query<any>(`SELECT status, attempts, error FROM intel_jobs WHERE id = $1`, [id])).rows[0]).toEqual({ status: 'queued', attempts: 0, error: 'HTTP 502' });
    await ctx.db.query(`UPDATE intel_jobs SET status = 'failed', dead_at = now() WHERE id = $1`, [id]);
    expect((await admin('POST', `/jobs/queue/${id}/discard`, { note: '' })).status).toBe(400);
    expect((await admin('POST', `/jobs/queue/${id}/discard`, { note: 'duplicate of a later job' })).status).toBe(200);
    expect((await admin('POST', `/jobs/queue/${id}/retry`)).status).toBe(404);   // no longer in the dead letter
    expect((await admin('PUT', '/jobs/concurrency', { key: 'host:example.org', max_running: 2 })).status).toBe(200);
    expect((await admin('PUT', '/jobs/concurrency', { key: 'no spaces allowed', max_running: 2 })).status).toBe(400);
    expect((await admin('GET', '/jobs/concurrency')).body.items).toEqual([expect.objectContaining({ key: 'host:example.org', max_running: 2, configured: true })]);
  });

  it('roles: analysts and editors read the jobs of their own areas only and cannot use the controls', async () => {
    const ctx = await setup();
    await sampleRuns(ctx);
    const editor = await staff(ctx, 'editor'), analyst = await staff(ctx, 'analyst'), advisor = await staff(ctx, 'advisor');
    const e = await editor('GET', '/jobs');
    expect(e.status).toBe(200);
    expect(e.body.can_control).toBe(false);
    const areas = new Set(e.body.jobs.map((j: any) => j.area));
    expect([...areas].filter((a) => ['automation', 'reports', 'experiments', 'activity'].includes(a as string))).toEqual([]);   // admin-only and analyst areas
    expect(e.body.jobs.some((j: any) => j.name === 'retention' || j.name === 'incidents-monthly')).toBe(false);
    expect(e.body.jobs.every((j: any) => !j.controls.run && !j.controls.pause && !j.schedule_editable)).toBe(true);
    expect((await editor('POST', '/jobs/job/worker/news/run')).status).toBe(403);
    expect((await editor('PUT', '/jobs/job/worker/news/pause', { paused: true })).status).toBe(403);
    expect((await editor('PUT', '/jobs/concurrency', { key: 'host:x.org', max_running: 2 })).status).toBe(403);
    const a = await analyst('GET', '/jobs');
    expect(a.body.jobs.map((j: any) => j.name)).toEqual(expect.arrayContaining(['incidents-monthly', 'lab-benchmark']));
    expect(a.body.jobs.some((j: any) => j.area === 'hub')).toBe(false);
    expect((await analyst('GET', '/jobs/job/worker/news')).status).toBe(404);
    const algo = (await ctx.db.query<{ id: string }>(`SELECT id::text FROM algo_runs LIMIT 1`)).rows[0]!.id;
    expect((await analyst('GET', `/jobs/runs/algo_runs/${algo}`)).status).toBe(404);   // a Hub run
    expect((await editor('GET', `/jobs/runs/algo_runs/${algo}`)).status).toBe(200);
    expect((await analyst('POST', '/jobs/job/worker/incidents-monthly/retry-failed', {})).status).toBe(403);
    expect((await advisor('GET', '/jobs')).status).toBe(403);
    // The home count follows what the role can see: the editor sees the failed Register run, not the platform job.
    const home = await editor('GET', '/dashboard');
    expect(home.body.automation.jobs.map((j: any) => j.name)).toContain('register-monthly');
    expect(home.body.automation.jobs.map((j: any) => j.name)).not.toContain('retention');
  });
});
