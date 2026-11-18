import type { Db } from './db.js';

/**
 * Runs fn while holding the named job lock (the same lock the worker's scheduler uses), so a job started by
 * hand in the admin panel and the scheduled run of the same job never work at the same time.
 * Returns { busy: true } without running fn if someone else holds the lock.
 *
 * `heartbeat`: for a job whose run can take longer than its lock (the monthly jobs of the two databases). While fn
 * works, the lock is pushed forward every third of its length, so it never runs out under a run that is still alive;
 * if the process dies the pushing stops and the lock expires as before. It stops after `maxHours` (default 12), so a
 * run that hangs for ever cannot hold the lock for ever.
 */
export async function withJobLock<T>(db: Db, job: string, minutes: number, fn: () => Promise<T>, o: { heartbeat?: boolean; everyMs?: number; maxHours?: number } = {}): Promise<{ busy: true } | { busy: false; value: T }> {
  const lock = await db.query(`INSERT INTO job_locks (job, locked_until) VALUES ($1, now() + make_interval(mins => $2))
    ON CONFLICT (job) DO UPDATE SET locked_until = EXCLUDED.locked_until WHERE job_locks.locked_until < now() RETURNING locked_until::text AS until`, [job, minutes]);
  if (!lock.rows.length) return { busy: true };
  let until = (lock.rows[0] as { until: string }).until;
  let timer: ReturnType<typeof setInterval> | null = null, beating: Promise<void> = Promise.resolve();
  if (o.heartbeat) {
    const stopAt = Date.now() + (o.maxHours ?? 12) * 3_600_000;
    const beat = async () => {
      if (Date.now() > stopAt) { if (timer) clearInterval(timer); return; }
      // Only our own lock is pushed forward: if it was lost (expired and taken by someone else), nothing changes.
      const r = await db.query(`UPDATE job_locks SET locked_until = now() + make_interval(mins => $2) WHERE job = $1 AND locked_until::text = $3 RETURNING locked_until::text AS until`, [job, minutes, until]).catch(() => null);
      if (r?.rows.length) until = (r.rows[0] as { until: string }).until;
    };
    timer = setInterval(() => { beating = beating.then(beat); }, o.everyMs ?? Math.max(15_000, (minutes * 60_000) / 3));
    timer.unref?.();
  }
  try { return { busy: false, value: await fn() }; }
  // Release only our own lock: if this run outlived it, a newer run may hold the lock now.
  finally {
    if (timer) clearInterval(timer);
    await beating;
    await db.query(`DELETE FROM job_locks WHERE job = $1 AND locked_until::text = $2`, [job, until]);
  }
}
