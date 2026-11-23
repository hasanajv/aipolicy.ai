// Admin API for the monthly monitoring run and the Data & Verification Archive (/admin/api/intel/monthly).
// Area "hub" (the mount point is behind requireArea('hub')); the schedule settings are admin-only.
// Files are only ever sent through these authenticated endpoints, looked up by their archive id, and read through
// archive.ts resolveStored(), which refuses anything outside the storage root. There is no restore endpoint: an earlier
// database version is restored from database backups (docs/HUB-MONTHLY.md), a single record from its version history.
import fs from 'node:fs';
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import type { AdminEnv } from './auth.js';
import { audit } from './auth.js';
import { fileResponse, resolveStored, verifyStored, registerOriginals, type ArchiveRow } from '../intel/archive.js';
import { log, redact } from '../core/log.js';
import { MONTHLY_JOB, monthlySettings, setMonthlySettings, nextScheduled, previousPeriod, startMonthlyRun, getRun, pauseRun, resumeRun, cancelRun, retryFailed, recheckCountries, generateArchive, compareSnapshots,
  withMonthlyLock, type MonthlyRun } from '../intel/monthly.js';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
const RUN = `id::text AS id, label, period, status, scope, progress, stats, error, requested_by, created_at, started_at, finished_at`;

/** A run for the panel: without the content-hash snapshot (large) and with the log cut to its tail. */
function shape(r: MonthlyRun, full = false) {
  const { snapshot, ...stats } = r.stats ?? {};
  const order: string[] = r.progress?.order ?? [];
  const cs = order.map((code) => ({ code, ...r.progress.countries[code]! }));
  const n = (st: string) => cs.filter((c) => c.state === st).length;
  return { id: r.id, label: r.label, period: r.period, status: r.status, scope: r.scope, error: r.error, requested_by: r.requested_by, created_at: iso(r.created_at), started_at: iso(r.started_at), finished_at: iso(r.finished_at),
    stage: r.progress?.stage ?? null, summary: { total: cs.length, queued: n('queued'), running: n('running'), done: n('done'), failed: n('failed') }, stats, has_snapshot: !!snapshot,
    countries: full || r.status === 'running' || r.status === 'paused' ? cs : cs.filter((c) => c.state === 'failed'), log: (r.progress?.log ?? []).slice(full ? -300 : -15) };
}
const file = (a: ArchiveRow) => ({ id: a.id, run_id: a.run_id, period: a.period, kind: a.kind, title: a.title, filename: a.filename, bytes: a.bytes, sha256: a.sha256, dataset_version: a.dataset_version, records: a.records,
  coverage: a.coverage, internal: a.internal, created_by: a.created_by, created_at: iso(a.created_at), status: verifyStored(a) });

export function intelMonthlyAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const adminOnly = (c: any) => c.get('staff').role === 'admin';
  const body = async (c: any) => c.req.json().catch(() => null);
  const fail = (c: any, e: any) => c.json({ error: e.code ?? 'failed', message: e.message }, e.code === 'not_found' ? 404 : e.code === 'conflict' ? 409 : 400);
  const mdeps = { ai: deps.ai ?? null, fetcher: deps.newsFetcher };

  // ---------------------------------------------------------------- control centre
  app.get('/', async (c) => {
    const settings = await monthlySettings(db);
    const now = new Date();
    const runs = (await db.query<MonthlyRun>(`SELECT ${RUN} FROM intel_verification_runs WHERE kind = 'monthly' ORDER BY period DESC LIMIT 24`)).rows;
    const current = runs.find((r) => ['running', 'queued', 'paused'].includes(r.status)) ?? null;
    const lastOk = runs.find((r) => r.status === 'completed' || r.status === 'partial') ?? null;
    const worker = (await db.query<any>(`SELECT max(started_at) AS at, max(started_at) FILTER (WHERE ok) AS ok_at FROM job_runs WHERE job = $1`, [MONTHLY_JOB])).rows[0];
    const hub = (await db.query<any>(`SELECT max(started_at) AS at FROM job_runs WHERE job = 'hub'`)).rows[0];
    const paused = ((await db.query<{ value: string[] }>(`SELECT value FROM settings WHERE key = 'jobs.paused'`)).rows[0]?.value ?? []).includes(MONTHLY_JOB);
    const queue = current ? (await db.query<any>(`SELECT type, status, count(*)::int AS n FROM intel_jobs WHERE requested_by = $1 GROUP BY 1, 2 ORDER BY 1, 2`, [`monthly ${current.period}`])).rows : [];
    const counts = (await db.query<any>(`SELECT (SELECT count(*)::int FROM intel_proposals WHERE status = 'pending') AS awaiting_review,
      (SELECT count(*)::int FROM intel_records WHERE state = 'published' AND deleted_at IS NULL AND merged_into IS NULL) AS published_records`)).rows[0];
    return c.json({ settings, next_scheduled: iso(nextScheduled(now, settings)), next_period: nextScheduled(now, settings) ? previousPeriod(nextScheduled(now, settings)!) : null, start_now_period: previousPeriod(now),
      worker: { last_tick: iso(worker?.at), last_ok_tick: iso(worker?.ok_at), hub_queue_last_ran: iso(hub?.at), job_paused: paused },
      current: current ? shape(current, true) : null, last_successful: lastOk ? shape(lastOk) : null, runs: runs.map((r) => shape(r)), queue, ...counts,
      schedule_note: 'The schedule is run by the worker service, not by a system cron. If the worker is not running, nothing starts.' });
  });

  app.put('/settings', async (c) => {
    if (!adminOnly(c)) return c.json({ error: 'not_allowed' }, 403);
    const b = z.object({ enabled: z.boolean().optional(), day: z.number().int().min(1).max(28).optional(), hour: z.number().int().min(0).max(23).optional(), concurrency: z.number().int().min(1).max(40).optional(),
      catchupDays: z.number().int().min(1).max(27).optional(), countryTimeoutHours: z.number().int().min(1).max(240).optional() }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const settings = await setMonthlySettings(db, b.data, c.get('staff').name);
    await audit(deps, c.get('staff'), 'changed the Intelligence Hub monthly run schedule', `day ${settings.day}, ${String(settings.hour).padStart(2, '0')}:00 UTC, ${settings.enabled ? 'enabled' : 'disabled'}`, { ...settings });
    return c.json({ ok: true, settings });
  });

  app.post('/start', async (c) => {
    const b = z.object({ period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(), countries: z.array(z.string().regex(/^[A-Za-z]{2,3}$/)).max(300).optional() }).strict().safeParse((await body(c)) ?? {});
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    try {
      const r = await startMonthlyRun(db, mdeps, { period: b.data.period, countries: b.data.countries, by: c.get('staff').name });
      if (r.created) await audit(deps, c.get('staff'), 'started an Intelligence Hub monthly run', r.run.period, { run: r.run.id, countries: r.run.scope.countries });
      return c.json({ created: r.created, run: shape(r.run) }, r.created ? 201 : 200);
    } catch (e) { return fail(c, e); }
  });

  app.get('/runs/:id', async (c) => {
    const run = await getRun(db, c.req.param('id'));
    if (!run) return c.json({ error: 'not_found' }, 404);
    const files = (await db.query<ArchiveRow>(`SELECT * FROM intel_archives WHERE run_id = $1 ORDER BY internal, kind, filename`, [run.id])).rows;
    return c.json({ run: shape(run, true), files: files.map(file) });
  });

  for (const [action, fn, verb] of [['pause', pauseRun, 'paused'], ['resume', resumeRun, 'resumed'], ['cancel', cancelRun, 'cancelled']] as const) {
    app.post(`/runs/:id/${action}`, async (c) => {
      const run = await getRun(db, c.req.param('id'));
      if (!run) return c.json({ error: 'not_found' }, 404);
      try { await fn(db, run.id); } catch (e) { return fail(c, e); }
      await audit(deps, c.get('staff'), `${verb} an Intelligence Hub monthly run`, run.period, { run: run.id });
      return c.json({ ok: true });
    });
  }

  // Changes to a run's progress take the same lock as the worker's tick; if a tick is working right now, ask again.
  const locked = async (c: any, fn: () => Promise<any>) => {
    try {
      const r = await withMonthlyLock(db, fn);
      return r.busy ? c.json({ error: 'busy', message: 'The worker is advancing the run right now. Try again in a moment.' }, 409) : r.value;
    } catch (e) { return fail(c, e); }
  };
  app.post('/runs/:id/retry-failed', async (c) => {
    const id = c.req.param('id');
    if (!(await getRun(db, id))) return c.json({ error: 'not_found' }, 404);
    return locked(c, async () => {
      const r = await retryFailed(db, id, c.get('staff').name);
      if (r.countries.length) await audit(deps, c.get('staff'), 'retried the failed countries of an Intelligence Hub monthly run', r.run.period, { run: id, countries: r.countries });
      return c.json({ ok: true, countries: r.countries });
    });
  });
  app.post('/runs/:id/recheck', async (c) => {
    const id = c.req.param('id');
    const b = z.object({ countries: z.array(z.string().regex(/^[A-Za-z]{2,3}$/)).min(1).max(300) }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    if (!(await getRun(db, id))) return c.json({ error: 'not_found' }, 404);
    return locked(c, async () => {
      const r = await recheckCountries(db, id, b.data.countries, c.get('staff').name);
      if (r.countries.length) await audit(deps, c.get('staff'), 'rechecked selected countries in an Intelligence Hub monthly run', r.run.period, { run: id, countries: r.countries });
      return c.json({ ok: true, countries: r.countries });
    });
  });
  // "Generate report" and "Generate Excel": write the run's files again from the database as it is now.
  for (const [part, what] of [['report', 'the monthly report'], ['workbook', 'the workbooks and CSV files'], ['all', 'the archive files']] as const) {
    app.post(`/runs/:id/generate/${part}`, async (c) => {
      const id = c.req.param('id');
      if (!(await getRun(db, id))) return c.json({ error: 'not_found' }, 404);
      return locked(c, async () => {
        const r = await generateArchive(db, id, { by: c.get('staff').name, parts: part });
        await audit(deps, c.get('staff'), `generated ${what} of an Intelligence Hub monthly run`, r.datasetVersion, { run: id, files: r.files.map((f) => f.filename) });
        return c.json({ ok: true, dataset_version: r.datasetVersion, files: r.files.map(file) });
      });
    });
  }

  // ---------------------------------------------------------------- archive
  app.get('/archive', async (c) => {
    // The original artefacts are registered on first use (idempotent), so the page is complete before the first run.
    if (!(await db.query(`SELECT 1 FROM intel_archives WHERE kind = 'original_dataset' LIMIT 1`)).rows.length) await registerOriginals(db, 'system').catch((e) => log('error', 'hub archive: original artefacts not registered', { component: 'hub-archive', error: (e as Error).name, detail: redact((e as Error).message, 200) }));
    const kind = c.req.query('kind'), period = c.req.query('period');
    const where: string[] = [], p: unknown[] = [];
    if (kind && /^[a-z_]{3,30}$/.test(kind)) { p.push(kind); where.push(`a.kind = $${p.length}`); }
    if (period && /^\d{4}-\d{2}$/.test(period)) { p.push(period); where.push(`a.period = $${p.length}`); }
    const rows = (await db.query<ArchiveRow & { run_status: string | null }>(`SELECT a.*, r.status AS run_status FROM intel_archives a LEFT JOIN intel_verification_runs r ON r.id = a.run_id
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY a.period DESC NULLS LAST, a.internal, a.kind, a.filename LIMIT 1000`, p)).rows;
    const runs = (await db.query<any>(`SELECT id::text AS id, period, status, finished_at, stats->>'dataset_version' AS dataset_version, (stats ? 'snapshot') AS has_snapshot FROM intel_verification_runs WHERE kind = 'monthly' ORDER BY period DESC`)).rows;
    return c.json({ items: rows.map((a) => ({ ...file(a), run_status: a.run_status })), runs: runs.map((r) => ({ ...r, finished_at: iso(r.finished_at) })),
      restore_note: 'Restoring an earlier version of the whole database is done from database backups (see docs/HUB-MONTHLY.md). A single record is restored from its version history under Records.' });
  });
  const archived = async (id: string) => (uuid.test(id) ? (await db.query<ArchiveRow>(`SELECT * FROM intel_archives WHERE id = $1`, [id])).rows[0] ?? null : null);
  app.get('/archive/:id/download', async (c) => {
    const a = await archived(c.req.param('id'));
    if (!a) return c.json({ error: 'not_found' }, 404);
    const res = fileResponse(a);
    if (!res) return c.json({ error: 'not_found', message: 'The file is not in the storage folder.' }, 404);
    await audit(deps, c.get('staff'), 'downloaded a file from the Intelligence Hub archive', a.filename, { archive: a.id, internal: a.internal, sha256: a.sha256 });
    return res;
  });
  // View the protocol, the codebook, a report or a run log in the panel (text files only, first 400 KB).
  app.get('/archive/:id/text', async (c) => {
    const a = await archived(c.req.param('id'));
    if (!a || !/\.(md|json|csv|txt)$/i.test(a.filename)) return c.json({ error: 'not_found' }, 404);
    const abs = resolveStored(a.storage_path);
    if (!abs) return c.json({ error: 'not_found' }, 404);
    const buf = fs.readFileSync(abs);
    return c.json({ id: a.id, title: a.title, filename: a.filename, kind: a.kind, truncated: buf.length > 400_000, text: buf.subarray(0, 400_000).toString('utf8') });
  });

  // Compare two monthly versions: record ids and content hashes kept in each run's statistics (no file is parsed).
  app.get('/compare', async (c) => {
    const [a, b] = await Promise.all([getRun(db, c.req.query('a') ?? ''), getRun(db, c.req.query('b') ?? '')]);
    if (!a || !b) return c.json({ error: 'not_found' }, 404);
    if (!a.stats?.snapshot || !b.stats?.snapshot) return c.json({ error: 'invalid', message: 'One of the runs has no archived snapshot yet (generate its Excel files first).' }, 400);
    const d = compareSnapshots(a.stats.snapshot, b.stats.snapshot);
    const ids = [...d.added, ...d.changed, ...d.removed].slice(0, 600);
    const titles = new Map<string, any>(ids.length ? (await db.query<any>(`SELECT id::text AS id, country, title, 'record' AS type FROM intel_records WHERE id = ANY($1::uuid[])
      UNION ALL SELECT id::text, country, title, 'proposal' FROM intel_proposals WHERE id = ANY($1::uuid[]) UNION ALL SELECT id::text, country, name, 'institution' FROM intel_institutions WHERE id = ANY($1::uuid[])`, [ids])).rows.map((r) => [r.id, r]) : []);
    const list = (xs: string[]) => xs.slice(0, 200).map((id) => ({ id, ...(titles.get(id) ?? { title: '(no longer in the database)', country: null, type: null }) }));
    return c.json({ a: { id: a.id, period: a.period, dataset_version: a.stats.dataset_version ?? null, total: d.a_total }, b: { id: b.id, period: b.period, dataset_version: b.stats.dataset_version ?? null, total: d.b_total },
      counts: { added: d.added.length, changed: d.changed.length, removed: d.removed.length, unchanged: d.unchanged }, added: list(d.added), changed: list(d.changed), removed: list(d.removed),
      note: 'Compared by database id and a hash of each row\'s content, as stored when the internal workbook of each run was generated. A candidate that was approved appears as removed (the proposal) and added (the record).' });
  });

  return app;
}
