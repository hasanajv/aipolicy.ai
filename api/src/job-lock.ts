import type { Db } from './db.js';

/**
 * A heartbeat: calls `beat` every `everyMs` while a long piece of work runs, one beat at a time, and stops after
 * `maxHours` so a run that hangs for ever cannot keep its lock or lease for ever. Built for the monthly jobs' locks
 * (withJobLock below) and reused by the job queue for leases (modules/jobs/queue.ts). `stop()` waits for a beat that is
 * in flight, so nothing is written after it returns.
 */
export function startHeartbeat(beat: () => Promise<unknown>, o: { everyMs: number; maxHours?: number }): { stop: () => Promise<void> } {
  const stopAt = Date.now() + (o.maxHours ?? 12) * 3_600_000;
  let beating: Promise<unknown> = Promise.resolve();
  let timer: ReturnType<typeof setInterval> | null = setInterval(() => {
    if (Date.now() > stopAt) { if (timer) clearInterval(timer); timer = null; return; }
    beating = beating.then(beat).catch(() => {});
  }, o.everyMs);
  timer.unref?.();
  return { stop: async () => { if (timer) clearInterval(timer); timer = null; await beating; } };
}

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
  // Only our own lock is pushed forward: if it was lost (expired and taken by someone else), nothing changes.
  const hb = o.heartbeat ? startHeartbeat(async () => {
    const r = await db.query(`UPDATE job_locks SET locked_until = now() + make_interval(mins => $2) WHERE job = $1 AND locked_until::text = $3 RETURNING locked_until::text AS until`, [job, minutes, until]).catch(() => null);
    if (r?.rows.length) until = (r.rows[0] as { until: string }).until;
  }, { everyMs: o.everyMs ?? Math.max(15_000, (minutes * 60_000) / 3), maxHours: o.maxHours }) : null;
  try { return { busy: false, value: await fn() }; }
  // Release only our own lock: if this run outlived it, a newer run may hold the lock now.
  finally {
    await hb?.stop();
    await db.query(`DELETE FROM job_locks WHERE job = $1 AND locked_until::text = $2`, [job, until]);
  }
}
