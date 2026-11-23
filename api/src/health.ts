// GET /v1/health (and /health in the preview server): is the API up, and can it reach its database? (QA F15)
// 200 {ok:true, status:'ok', db:'ok'} when a SELECT 1 answers within 3 seconds; otherwise 503 {ok:false,
// status:'degraded', db:'unavailable'}. The Docker health check (deploy/docker-compose.yml) and deploy/setup.sh read
// only the status code, so an API whose database is gone is reported unhealthy instead of "running".
import type { Context } from 'hono';
import type { Db } from './db.js';
import { pendingMigrations } from './migrate.js';
import { WORKER_STALE_MINUTES } from './modules/health/report.js';

export async function databaseOk(db: Db, timeoutMs = 3000): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  try {
    const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), timeoutMs); });
    const r = await Promise.race([db.query<{ ok: number }>('SELECT 1 AS ok'), late]);
    return r.rows[0]?.ok === 1;
  } catch { return false; } finally { clearTimeout(timer); }
}

export const healthHandler = (db: Db) => async (c: Context) => {
  c.header('Cache-Control', 'no-store');
  return (await databaseOk(db)) ? c.json({ ok: true, status: 'ok', db: 'ok' }) : c.json({ ok: false, status: 'degraded', db: 'unavailable' }, 503);
};

// GET /v1/ready (M8.3): is the platform ready to serve and keep itself up to date? Three checks, each 'ok' or 'fail':
//   database    a SELECT 1 answers within 3 seconds;
//   migrations  every migration file shipped with this code is applied (none pending);
//   worker      the automation worker started a job within WORKER_STALE_MINUTES (job_runs; it ticks every minute).
// 200 {ok:true, status:'ready', checks} when all three pass, otherwise 503 {ok:false, status:'not_ready', checks}.
// Public on purpose (an external uptime monitor polls it), so it says nothing more: no versions, counts, timestamps,
// file names or error text. The details are in the admin panel (Settings → System health). The answer is reused for
// 5 seconds, so polling it cannot load the database. The Docker health check keeps using /v1/health: the worker waits
// for the API to be healthy, so the API's own health must not depend on the worker.

export type ReadyChecks = { database: 'ok' | 'fail'; migrations: 'ok' | 'fail'; worker: 'ok' | 'fail' };
export async function readiness(db: Db): Promise<ReadyChecks> {
  const database = (await databaseOk(db)) ? 'ok' : 'fail';
  if (database === 'fail') return { database, migrations: 'fail', worker: 'fail' };
  let migrations: 'ok' | 'fail' = 'fail', worker: 'ok' | 'fail' = 'fail';
  try { migrations = (await pendingMigrations(db)).length === 0 ? 'ok' : 'fail'; } catch { /* no schema_migrations table */ }
  try {
    // job_runs_started_idx (migration 165) answers this from the index.
    const r = await db.query<{ fresh: boolean }>(`SELECT coalesce(max(started_at) > now() - make_interval(mins => $1::int), false) AS fresh FROM job_runs`, [WORKER_STALE_MINUTES]);
    worker = r.rows[0]?.fresh ? 'ok' : 'fail';
  } catch { /* no job_runs table */ }
  return { database, migrations, worker };
}

const READY_CACHE_MS = 5000;
export const readyHandler = (db: Db) => {
  let cached: { at: number; checks: ReadyChecks } | null = null;
  return async (c: Context) => {
    c.header('Cache-Control', 'no-store');
    if (!cached || Date.now() - cached.at > READY_CACHE_MS) cached = { at: Date.now(), checks: await readiness(db) };
    const checks = cached.checks;
    const ok = checks.database === 'ok' && checks.migrations === 'ok' && checks.worker === 'ok';
    return c.json({ ok, status: ok ? 'ready' : 'not_ready', checks }, ok ? 200 : 503);
  };
};
