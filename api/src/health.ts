// GET /v1/health (and /health in the preview server): is the API up, and can it reach its database? (QA F15)
// 200 {ok:true, status:'ok', db:'ok'} when a SELECT 1 answers within 3 seconds; otherwise 503 {ok:false,
// status:'degraded', db:'unavailable'}. The Docker health check (deploy/docker-compose.yml) and deploy/setup.sh read
// only the status code, so an API whose database is gone is reported unhealthy instead of "running".
import type { Context } from 'hono';
import type { Db } from './db.js';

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
