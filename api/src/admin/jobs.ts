// Automation control centre (M4.2, brief §14.4), mounted at /admin/api/jobs.
//
// Reading: every staff role except advisors (area "jobs"), each seeing only the jobs of the areas their role covers
// (an editor the Hub, News and Weekly jobs; an analyst the Incident Map, Registry and Lab jobs; admins everything).
// Controls — Run now, Pause/Resume, Retry failed, Change schedule, dead-letter retry/discard, concurrency limits — are
// for admins and super admins only, and every control writes one line to the activity log.
// Nothing here runs a job inside the web request: "Run now" queues it (worker_run on the shared queue).
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, areasFor, isAdminRole, type AdminEnv } from './auth.js';
import { JOBS, pausedJobs, syncJobCatalog, nextRunOf, WORKER_RUN } from '../worker.js';
import { summarise, runHistory, runById, runLogs, attentionCounts, type CatalogEntry, type RunRow } from '../modules/jobs/automation.js';
import { retryDead, discardDead, setConcurrency, listConcurrency, setTypeEnabled, ERROR_CLASSES } from '../modules/jobs/queue.js';
import { enqueue, type JobType } from '../intel/queue.js';
import { MONTHLY_JOB, monthlySettings, setMonthlySettings, withMonthlyLock, retryFailed as retryFailedCountries } from '../intel/monthly.js';
import { REGISTER_JOB, queueRefresh } from '../algorithms/refresh.js';
import { currentSnapshot } from '../algorithms/store.js';
import { INCIDENTS_JOB, queueRun as queueIncidents } from '../incidents/monthly.js';
import { weeklySettings, setWeeklySetting } from '../weekly/settings.js';

type Entry = CatalogEntry & { runnable: boolean };
const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());
const CODE_NOTE = 'This schedule is defined in the code (api/src/worker.ts) and changes only with a release. It can be paused here.';
const QUEUE_NOTE = 'Jobs of this type are added to the queue by other jobs or by hand; there is no schedule of its own.';
const MANUAL_NOTE = 'Started by hand where the work is done (the study page in the Research Lab).';
const DATASET_LABEL: Record<string, string> = { 'incident-map': 'AI Incident Map', 'bias-registry': 'Bias Registry', 'law-and-standards': 'Law & Standards', 'algorithm-register': 'Algorithm Register', news: 'AI Policy News', weekly: 'aipolicy Monthly' };

/** Links from a run into the admin pages of what it touched (where the run table records it). */
async function runLinks(db: Deps['db'], run: RunRow): Promise<{ label: string; href: string }[]> {
  const out: { label: string; href: string }[] = [];
  if (run.source_table === 'intel_jobs') {
    const j = (await db.query<any>(`SELECT j.source_id, s.name AS source, s.hub, j.document_id, d.title AS document, j.record_id, r.title AS record, j.story_id, j.type FROM intel_jobs j
      LEFT JOIN news_sources s ON s.id = j.source_id LEFT JOIN intel_documents d ON d.id = j.document_id LEFT JOIN intel_records r ON r.id = j.record_id WHERE j.id = $1`, [Number(run.run_id)])).rows[0];
    if (!j) return out;
    if (!j.type.startsWith('news_') && j.type !== 'worker_run') out.push({ label: 'Job in the Hub crawler', href: `#/hub/jobs/${run.run_id}` });
    if (j.source_id) out.push({ label: `Source: ${j.source ?? j.source_id}`, href: j.hub ? `#/hub/sources/${encodeURIComponent(j.source_id)}` : '#/aipolicy-news/sources' });
    if (j.document_id) out.push({ label: `Document: ${j.document ?? j.document_id}`, href: `#/hub/documents/${j.document_id}` });
    if (j.record_id) out.push({ label: `Record: ${j.record ?? j.record_id}`, href: `#/hub/records/${j.record_id}` });
    if (j.story_id) out.push({ label: 'Story in Editorial intelligence', href: '#/aipolicy-news/candidates' });
  } else if (run.source_table === 'intel_verification_runs') {
    out.push(run.job === 'hub-monthly' ? { label: `Monthly run ${run.period ?? ''}`.trim(), href: '#/hub/monthly' } : { label: 'Verification run', href: `#/hub/verification/${run.run_id}` });
  } else if (run.source_table === 'algo_runs') {
    out.push({ label: 'Algorithm Register: runs and changes', href: '#/hub/register' });
  } else if (run.source_table === 'im_runs') {
    out.push({ label: 'Incident Map: candidates from this check', href: '#/incident-map/candidates' }, { label: 'Incident Map: cases', href: '#/incident-map/cases' });
  } else if (run.source_table === 'newsletter_editions') {
    out.push({ label: 'The edition', href: `#/newsletter/${run.run_id}` });
  } else if (run.source_table === 'experiment_ai_runs') {
    out.push({ label: 'The study', href: `#/experiments/${run.run_id.split(':')[0]}` });
  }
  return out;
}

/** Per-source results a run table keeps (Register sources, Incident Map feeds), for the run page. */
async function runParts(db: Deps['db'], run: RunRow) {
  if (run.source_table === 'algo_runs') return ((await db.query<{ sources: any[] }>(`SELECT sources FROM algo_runs WHERE id = $1`, [Number(run.run_id)])).rows[0]?.sources ?? [])
    .map((s: any) => ({ name: s.source_id, status: s.status, error: s.error ?? null, figures: { rows: s.rows, new: s.new, changed: s.changed, withdrawn: s.withdrawn } }));
  if (run.source_table === 'im_runs') return ((await db.query<{ feeds: any[] }>(`SELECT feeds FROM im_runs WHERE id = $1`, [Number(run.run_id)])).rows[0]?.feeds ?? [])
    .map((f: any) => ({ name: f.name ?? f.id ?? f.feed_id, status: f.status ?? (f.error ? 'failed' : 'ok'), error: f.error ?? null, figures: { items: f.items ?? f.items_read, matched: f.matched ?? f.items_matched } }));
  return [];
}

export function jobsAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const by = (c: Context<AdminEnv>) => c.get('staff').name;
  const control = (c: Context<AdminEnv>) => isAdminRole(c.get('staff').accountRole);
  const denied = (c: Context<AdminEnv>) => c.json({ error: 'not_allowed', message: 'Only admins can change automated jobs.' }, 403);
  const visible = async (c: Context<AdminEnv>): Promise<Entry[]> => {
    const areas = areasFor(c.get('staff').accountRole) as string[];
    return (await syncJobCatalog(db)).filter((e) => areas.includes(e.area));
  };
  const find = async (c: Context<AdminEnv>) => (await visible(c)).find((e) => e.kind === c.req.param('kind') && e.name === c.req.param('name')) ?? null;

  /** The state of one job beyond its runs: pause, lock, next run, what can be done with it. */
  const stateOf = async (e: Entry, paused: Set<string>, canControl: boolean) => {
    const s = await summarise(db, e);
    let isPaused = false, next: string | null = null, lockUntil: string | null = null;
    if (e.kind === 'worker') {
      isPaused = paused.has(e.name);
      const lastTick = (await db.query<{ at: string | null }>(`SELECT max(started_at) AS at FROM job_runs WHERE job = $1`, [e.name])).rows[0]?.at;
      next = isPaused ? null : iso(await nextRunOf(db, e.name, lastTick ? new Date(lastTick) : null));
      lockUntil = iso((await db.query<{ u: string }>(`SELECT locked_until AS u FROM job_locks WHERE job = $1 AND locked_until > now()`, [e.name])).rows[0]?.u);
    } else if (e.kind === 'queue') {
      const t = (await db.query<{ enabled: boolean; next: string | null }>(`SELECT t.enabled, (SELECT min(run_after) FROM intel_jobs j WHERE j.type = t.type AND j.status = 'queued') AS next FROM job_types t WHERE t.type = $1`, [e.name])).rows[0];
      isPaused = t ? !t.enabled : false;
      next = isPaused ? null : iso(t?.next);
    }
    const schedule_note = e.scheduleSource === 'code' ? CODE_NOTE : e.scheduleSource === 'queue' ? QUEUE_NOTE : e.scheduleSource === 'manual' ? MANUAL_NOTE : null;
    return { kind: e.kind, name: e.name, id: `${e.kind}/${e.name}`, label: e.label, dataset: e.dataset, dataset_label: e.dataset ? DATASET_LABEL[e.dataset] ?? e.dataset : 'Platform', area: e.area,
      class: e.class ?? 'A', schedule: e.schedule, schedule_source: e.scheduleSource, schedule_note, schedule_editable: canControl && e.scheduleSource === 'setting',
      paused: isPaused, next_run: next, lock_until: lockUntil, run_tables: e.runTables, ...s,
      controls: { run: canControl && e.runnable, pause: canControl && e.kind !== 'manual', retry: canControl && e.kind !== 'manual' } };
  };

  app.get('/', async (c) => {
    const entries = await visible(c);
    const paused = new Set(await pausedJobs(db));
    const canControl = control(c);
    const jobs = [];
    for (const e of entries) jobs.push(await stateOf(e, paused, canControl));
    const att = await attentionCounts(db, entries);
    return c.json({ jobs, can_control: canControl,
      totals: { jobs: jobs.length, attention: att.attention, failed: att.failed_jobs, partial: att.partial_jobs, dead_letter: att.dead_letter, running: jobs.filter((j) => j.running > 0 || j.lock_until).length, paused: jobs.filter((j) => j.paused).length },
      note: 'One list of every automated job: the worker\'s scheduled jobs, the job queue\'s types and jobs started by hand. Counts come from each job\'s own run record; a dash means the job does not record that figure. Cost is the AI cost recorded for the run (0 while AI is paused).' });
  });

  app.get('/job/:kind/:name', async (c) => {
    const e = await find(c);
    if (!e) return c.json({ error: 'not_found' }, 404);
    const q = c.req.query();
    const job = await stateOf(e, new Set(await pausedJobs(db)), control(c));
    const history = await runHistory(db, e.kind, e.name, { limit: Number(q.limit) || 50, offset: Number(q.offset) || 0, status: /^[a-z]+$/.test(q.status ?? '') ? q.status : undefined,
      table: e.runTables.includes(q.table ?? '') ? q.table : undefined });
    let schedule_setting: Record<string, unknown> | null = null;
    if (e.scheduleSource === 'setting') {
      if (e.name === 'weekly') { const s = (await weeklySettings(db)).schedule; schedule_setting = { kind: 'newsletter', cadence: 'monthly', afterMonthlyUpdate: s.afterMonthlyUpdate, monthDay: s.monthDay, prepareAt: s.prepareAt, note: 'aipolicy Monthly: a draft after each monthly update (and, if set, on a day of the month at this time, UTC). Sending follows the approval of each edition.' }; }
      else { const s = await monthlySettings(db); schedule_setting = { kind: 'monthly', enabled: s.enabled, day: s.day, hour: s.hour, note: 'One schedule for the three monthly database updates (Law & Standards, Algorithm Register, Incident Map).' }; }
    }
    const dead = e.kind === 'queue' ? (await db.query<any>(`SELECT id::int AS id, idempotency_key, concurrency_key, payload, source_id, document_id, attempts, max_attempts, error, last_error_class, dead_at, requested_by
      FROM dead_letter WHERE type = $1 ORDER BY dead_at DESC NULLS LAST LIMIT 100`, [e.name])).rows.map((r) => ({ ...r, dead_at: iso(r.dead_at) })) : [];
    const concurrency = e.kind === 'queue' ? await listConcurrency(db, [e.name]) : [];
    return c.json({ job, history, schedule_setting, dead_letter: dead, concurrency: concurrency.map((k) => ({ ...k, updated_at: iso(k.updated_at) })), error_classes: ERROR_CLASSES });
  });

  app.get('/runs/:table/:id', async (c) => {
    const run = await runById(db, c.req.param('table'), c.req.param('id'));
    if (!run) return c.json({ error: 'not_found' }, 404);
    const e = (await visible(c)).find((x) => x.kind === run.job_kind && x.name === run.job);
    if (!e) return c.json({ error: 'not_found' }, 404);
    let detail: Record<string, unknown> = {};
    if (run.source_table === 'intel_jobs') {
      const j = (await db.query<any>(`SELECT type, queue, payload, idempotency_key, concurrency_key, priority, attempts, max_attempts, run_after, locked_until, heartbeat_at, last_error_class, dead_at,
          discarded_at, discarded_by, discard_note, stats FROM intel_jobs WHERE id = $1`, [Number(run.run_id)])).rows[0];
      if (j) detail = { ...j, run_after: iso(j.run_after), locked_until: iso(j.locked_until), heartbeat_at: iso(j.heartbeat_at), dead_at: iso(j.dead_at), discarded_at: iso(j.discarded_at) };
    } else if (run.source_table === 'job_runs') detail = { stats: (await db.query<any>(`SELECT stats FROM job_runs WHERE id = $1`, [Number(run.run_id)])).rows[0]?.stats ?? {} };
    else if (['algo_runs', 'im_runs'].includes(run.source_table)) detail = { stats: (await db.query<any>(`SELECT stats FROM ${run.source_table} WHERE id = $1`, [Number(run.run_id)])).rows[0]?.stats ?? {} };
    return c.json({ run, job: { kind: e.kind, name: e.name, label: e.label }, logs: await runLogs(db, run.source_table, run.run_id), links: await runLinks(db, run), parts: await runParts(db, run), detail });
  });

  // ---------------------------------------------------------------- controls (admins)
  const runNow = async (e: Entry, who: string): Promise<{ queued: boolean; message: string; job_id?: number | null }> => {
    if (e.kind === 'worker') {
      const last = (await db.query<{ id: number | null }>(`SELECT max(id)::int AS id FROM intel_jobs WHERE type = 'worker_run' AND payload->>'job' = $1 AND status IN ('succeeded','failed','cancelled')`, [e.name])).rows[0]?.id ?? 0;
      // The key names the last finished request: two presses before the worker picks it up are one job.
      const r = await WORKER_RUN.enqueue(db, { job: e.name }, { idempotencyKey: `run-now:${e.name}:${last}`, requestedBy: who });
      return { queued: r.created, job_id: r.id, message: r.created ? 'Queued. The worker starts it within a minute.' : 'A run of this job is already waiting or running.' };
    }
    if (e.kind === 'queue' && e.runnable) {
      const id = await enqueue(db, { type: e.name as JobType, priority: 3, requested_by: who });
      return { queued: !!id, job_id: id, message: id ? 'Queued. The worker starts it within a few minutes.' : 'A job of this type is already waiting or running.' };
    }
    return { queued: false, message: 'This job cannot be started from here.' };
  };

  app.post('/job/:kind/:name/run', async (c) => {
    if (!control(c)) return denied(c);
    const e = await find(c);
    if (!e) return c.json({ error: 'not_found' }, 404);
    if (!e.runnable) return c.json({ error: 'not_runnable', message: e.kind === 'manual' ? MANUAL_NOTE : 'Jobs of this type need a source or a document; start them from their own page.' }, 409);
    const r = await runNow(e, by(c));
    if (r.queued) await audit(deps, c.get('staff'), 'queued an automated job to run now (automation centre)', e.label, { job: `${e.kind}/${e.name}`, queue_job: r.job_id });
    return c.json(r, r.queued ? 202 : 200);
  });

  app.put('/job/:kind/:name/pause', async (c) => {
    if (!control(c)) return denied(c);
    const e = await find(c);
    if (!e) return c.json({ error: 'not_found' }, 404);
    const b = z.object({ paused: z.boolean() }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    if (e.kind === 'worker') {
      const set = new Set(await pausedJobs(db));
      if (b.data.paused) set.add(e.name); else set.delete(e.name);
      await db.query(`INSERT INTO settings (key, value, updated_by) VALUES ('jobs.paused', $1::jsonb, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`, [JSON.stringify([...set]), by(c)]);
    } else if (e.kind === 'queue') await setTypeEnabled(db, e.name, !b.data.paused, by(c));
    else return c.json({ error: 'not_pausable', message: MANUAL_NOTE }, 409);
    await audit(deps, c.get('staff'), b.data.paused ? 'paused an automated job' : 'resumed an automated job', e.label, { job: `${e.kind}/${e.name}` });
    return c.json({ ok: true, paused: b.data.paused });
  });

  const FAILED_WORKER = (s: Awaited<ReturnType<typeof summarise>>) => ['failed', 'interrupted'].includes(s.last?.status ?? '') || ['failed', 'interrupted'].includes(s.last_tick?.status ?? '');
  app.post('/job/:kind/:name/retry-failed', async (c) => {
    if (!control(c)) return denied(c);
    const e = await find(c);
    if (!e) return c.json({ error: 'not_found' }, 404);
    const who = by(c);
    let message = '', retried = 0;
    if (e.kind === 'queue') {
      const b = z.object({ errorClass: z.enum(ERROR_CLASSES).optional() }).strict().safeParse((await readJson(c)) ?? {});
      if (!b.success) return c.json({ error: 'invalid' }, 400);
      retried = (await retryDead(db, { type: e.name, errorClass: b.data.errorClass }, who)).length;
      message = retried ? `${retried} job${retried === 1 ? '' : 's'} from the dead letter queued again.` : 'Nothing in the dead letter for this job.';
    } else if (e.kind === 'worker') {
      // Queue jobs that ran this job by hand and died first.
      for (const d of (await db.query<{ id: number }>(`SELECT id::int AS id FROM dead_letter WHERE type = 'worker_run' AND payload->>'job' = $1`, [e.name])).rows) retried += (await retryDead(db, { id: d.id }, who)).length;
      const last = await summarise(db, e);
      const failedRun = last.last && ['failed', 'partial', 'interrupted'].includes(last.last.status);
      if (e.name === REGISTER_JOB && failedRun) {
        if (!(await currentSnapshot(db))) return c.json({ error: 'not_imported', message: 'The register has not been imported on this server yet.' }, 409);
        const srcs = ((await db.query<{ sources: any[] }>(`SELECT sources FROM algo_runs WHERE id = $1`, [Number(last.last!.run_id)])).rows[0]?.sources ?? []).filter((s: any) => s.status === 'failed').map((s: any) => s.source_id);
        const r = await queueRefresh(db, { by: who, trigger: 'manual', sources: srcs.length ? srcs : null });
        retried += r.created ? 1 : 0;
        message = r.created ? (srcs.length ? `A refresh of the ${srcs.length} failed source${srcs.length === 1 ? '' : 's'} is queued.` : 'A new refresh is queued.') : 'A refresh is already waiting or running.';
      } else if (e.name === INCIDENTS_JOB && failedRun) {
        const r = await queueIncidents(db, { by: who, trigger: 'manual' });
        retried += r.created ? 1 : 0;
        message = r.created ? 'The monthly check is queued again (every feed; feeds that answered are read again without creating duplicates).' : 'A check is already waiting or running.';
      } else if (e.name === MONTHLY_JOB && failedRun) {
        const r = await withMonthlyLock(db, () => retryFailedCountries(db, last.last!.run_id, who));
        if (r.busy) return c.json({ error: 'busy', message: 'The worker is advancing the run right now. Try again in a moment.' }, 409);
        retried += r.value.countries.length;
        message = r.value.countries.length ? `${r.value.countries.length} failed jurisdiction${r.value.countries.length === 1 ? '' : 's'} queued again.` : 'No failed jurisdictions in the last monthly run.';
      } else if (FAILED_WORKER(last) && JOBS[e.name] && e.runnable) {
        const r = await runNow(e, who);
        retried += r.queued ? 1 : 0;
        message = r.queued ? 'The last run failed: the job is queued to run again.' : r.message;
      } else if (!retried) message = 'The last run did not fail: nothing to retry.';
      else message = 'Queued again.';
    } else return c.json({ error: 'not_retryable', message: MANUAL_NOTE }, 409);
    if (retried) await audit(deps, c.get('staff'), 'retried failed work of an automated job', e.label, { job: `${e.kind}/${e.name}`, retried });
    return c.json({ ok: true, retried, message });
  });

  app.put('/job/:kind/:name/schedule', async (c) => {
    if (!control(c)) return denied(c);
    const e = await find(c);
    if (!e) return c.json({ error: 'not_found' }, 404);
    if (e.scheduleSource !== 'setting') return c.json({ error: 'code_defined', message: e.scheduleSource === 'code' ? CODE_NOTE : e.scheduleSource === 'queue' ? QUEUE_NOTE : MANUAL_NOTE }, 409);
    const raw = await readJson(c);
    if (e.name === 'weekly') {
      const b = z.object({ afterMonthlyUpdate: z.boolean().optional(), monthDay: z.number().int().min(1).max(28).nullable().optional(), prepareAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional() }).strict().safeParse(raw);
      if (!b.success) return c.json({ error: 'invalid' }, 400);
      const cur = (await weeklySettings(db)).schedule;
      const next = { ...cur, ...Object.fromEntries(Object.entries(b.data).filter(([, v]) => v !== undefined)) };
      await setWeeklySetting(db, 'schedule', next, by(c));
      await audit(deps, c.get('staff'), 'changed the schedule of an automated job', e.label, { afterMonthlyUpdate: next.afterMonthlyUpdate, monthDay: next.monthDay, prepareAt: next.prepareAt });
    } else {
      const b = z.object({ enabled: z.boolean().optional(), day: z.number().int().min(1).max(28).optional(), hour: z.number().int().min(0).max(23).optional() }).strict().safeParse(raw);
      if (!b.success) return c.json({ error: 'invalid' }, 400);
      const s = await setMonthlySettings(db, b.data, by(c));
      await audit(deps, c.get('staff'), 'changed the monthly schedule of the three databases (automation centre)', e.label, { day: s.day, hour: s.hour, enabled: s.enabled });
    }
    const paused = new Set(await pausedJobs(db));
    return c.json({ ok: true, job: await stateOf(e, paused, true) });
  });

  // ---------------------------------------------------------------- the dead letter and concurrency limits
  const visibleTypes = async (c: Context<AdminEnv>) => (await visible(c)).filter((e) => e.kind === 'queue').map((e) => e.name);
  app.get('/dead-letter', async (c) => {
    const q = c.req.query(), types = await visibleTypes(c);
    const p: unknown[] = [types], w = ['type = ANY($1::text[])'];
    if (q.type) { p.push(q.type); w.push(`type = $${p.length}`); }
    if (q.class) { p.push(q.class); w.push(`last_error_class = $${p.length}`); }
    const rows = (await db.query<any>(`SELECT id::int AS id, type, dataset, idempotency_key, concurrency_key, payload, source_id, document_id, attempts, max_attempts, error, last_error_class, dead_at, requested_by
      FROM dead_letter WHERE ${w.join(' AND ')} ORDER BY dead_at DESC NULLS LAST LIMIT 200`, p)).rows.map((r) => ({ ...r, dead_at: iso(r.dead_at) }));
    const byClass = (await db.query<any>(`SELECT coalesce(last_error_class, 'bug') AS class, count(*)::int AS n FROM dead_letter WHERE type = ANY($1::text[]) GROUP BY 1 ORDER BY 2 DESC`, [types])).rows;
    return c.json({ items: rows, by_class: byClass, can_control: control(c) });
  });
  const deadJob = async (c: Context<AdminEnv>) => {
    const id = Number(c.req.param('id'));
    if (!Number.isInteger(id)) return null;
    const types = await visibleTypes(c);
    return (await db.query<{ id: number; type: string }>(`SELECT id::int AS id, type FROM dead_letter WHERE id = $1 AND type = ANY($2::text[])`, [id, types])).rows[0] ?? null;
  };
  app.post('/queue/:id/retry', async (c) => {
    if (!control(c)) return denied(c);
    const j = await deadJob(c);
    if (!j) return c.json({ error: 'not_found', message: 'Not in the dead letter.' }, 404);
    await retryDead(db, { id: j.id }, by(c));
    await audit(deps, c.get('staff'), 'retried a job from the dead letter', `${j.type} #${j.id}`);
    return c.json({ ok: true });
  });
  app.post('/queue/:id/discard', async (c) => {
    if (!control(c)) return denied(c);
    const b = z.object({ note: z.string().trim().min(3).max(1000) }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', message: 'Say in a few words why the job is discarded.' }, 400);
    const j = await deadJob(c);
    if (!j) return c.json({ error: 'not_found', message: 'Not in the dead letter.' }, 404);
    await discardDead(db, j.id, by(c), b.data.note);
    await audit(deps, c.get('staff'), 'discarded a job from the dead letter', `${j.type} #${j.id}`, { note: b.data.note });
    return c.json({ ok: true });
  });
  app.get('/concurrency', async (c) => c.json({ items: (await listConcurrency(db, await visibleTypes(c))).map((k) => ({ ...k, updated_at: iso(k.updated_at) })), default_limit: 1,
    note: 'Jobs that name a source or host run at most this many at a time; jobs of other sources are not held up. Keys without a limit run one job at a time.', can_control: control(c) }));
  app.put('/concurrency', async (c) => {
    if (!control(c)) return denied(c);
    const b = z.object({ key: z.string().trim().min(1).max(200).regex(/^[a-z_]+:[^\s]+$/i), max_running: z.number().int().min(1).max(50).nullable(), note: z.string().trim().max(300).nullable().optional() }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', message: 'A key looks like "host:example.org" or "source:<id>"; the limit is 1 to 50.' }, 400);
    await setConcurrency(db, b.data.key, b.data.max_running, by(c), b.data.note ?? null);
    await audit(deps, c.get('staff'), b.data.max_running == null ? 'removed a concurrency limit' : 'set a concurrency limit', b.data.key, { max_running: b.data.max_running });
    return c.json({ ok: true });
  });

  return app;
}

/** For the admin home: what needs attention among the jobs this role can see. */
export async function jobsAttention(db: Deps['db'], areas: string[]) {
  const entries = (await syncJobCatalog(db)).filter((e) => areas.includes(e.area));
  return attentionCounts(db, entries);
}
