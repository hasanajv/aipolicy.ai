import type { Db } from './db.js';

/**
 * Runs fn while holding the named job lock (the same lock the worker's scheduler uses), so a job started by
 * hand in the admin panel and the scheduled run of the same job never work at the same time.
 * Returns { busy: true } without running fn if someone else holds the lock.
 */
export async function withJobLock<T>(db: Db, job: string, minutes: number, fn: () => Promise<T>): Promise<{ busy: true } | { busy: false; value: T }> {
  const lock = await db.query(`INSERT INTO job_locks (job, locked_until) VALUES ($1, now() + make_interval(mins => $2))
    ON CONFLICT (job) DO UPDATE SET locked_until = EXCLUDED.locked_until WHERE job_locks.locked_until < now() RETURNING locked_until::text AS until`, [job, minutes]);
  if (!lock.rows.length) return { busy: true };
  const until = (lock.rows[0] as { until: string }).until;
  try { return { busy: false, value: await fn() }; }
  // Release only our own lock: if this run outlived it, a newer run may hold the lock now.
  finally { await db.query(`DELETE FROM job_locks WHERE job = $1 AND locked_until::text = $2`, [job, until]); }
}
