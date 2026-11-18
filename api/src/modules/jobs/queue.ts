// The shared job queue (M4.1). One PostgreSQL table, intel_jobs, serves the Hub and News job types (their own runner,
// intel/runner.ts) and the job types registered in code (registry.ts). No extra service.
//
//   claim        FOR UPDATE SKIP LOCKED inside a transaction: any number of workers, never the same job twice. A job
//                type switched off (job_types.enabled = false) waits. A job with a concurrency key (host or source)
//                runs only while fewer than the key's limit (job_concurrency, default 1) run: the check is made under
//                an advisory lock on the key, so two workers cannot both take the last place. Other keys go on.
//   lease        locked_until + claim_token: the worker that holds the token may heartbeat, finish or fail the job; a
//                worker whose lease ran out (it stopped, or hung past its lease) can no longer touch it.
//   reclaim      an expired lease puts the job back (the attempt counts) or, after its last attempt, into the dead
//                letter. Processing must be idempotent (keyed writes), so running a job again never duplicates records.
//   retries      exponential backoff (5, 20, 80 … minutes, at most 4 hours); a permanent error goes straight to the
//                dead letter. The dead letter keeps the last error and its class until a person retries or discards.
//   idempotency  enqueue with a key: a second enqueue with the same key returns the first job (unique index).
import type { Db } from '../../db.js';
import { startHeartbeat } from '../../job-lock.js';

export const ERROR_CLASSES = ['network', 'http_4xx', 'http_5xx', 'robots', 'parse', 'ai_unavailable', 'budget', 'validation', 'worker_lost', 'bug'] as const;
export type ErrorClass = typeof ERROR_CLASSES[number];

/** A job's row as a worker sees it after claiming it. */
export interface ClaimedJob {
  id: number; type: string; queue: string; dataset: string | null; payload: any; idempotency_key: string | null; concurrency_key: string | null;
  source_id: string | null; country: string | null; document_id: string | null; record_id: string | null; story_id: string | null; mode: 'incremental' | 'full';
  attempts: number; max_attempts: number; stats: Record<string, any>; requested_by: string; claim_token: string; lease_minutes: number;
}
const COLS = ['type', 'queue', 'dataset', 'payload', 'idempotency_key', 'concurrency_key', 'source_id', 'country', 'document_id', 'record_id', 'story_id', 'mode', 'attempts', 'max_attempts', 'stats', 'requested_by'];
/** The claimed job's columns, for `UPDATE intel_jobs j … FROM job_types t … RETURNING`. */
const JOB_COLS_J = `j.id::int AS id, ${COLS.map((c) => `j.${c}`).join(', ')}, j.claim_token::text AS claim_token`;

/** An error that retrying cannot fix (bad payload, 404, robots disallow, validation): no further attempts. */
export class PermanentJobError extends Error {
  readonly permanent = true;
  constructor(message: string, readonly errorClass: ErrorClass = 'validation') { super(message); this.name = 'PermanentJobError'; }
}

/** A coarse class for an error message, for the dead letter's "retry all of this class". */
export function classifyError(e: unknown): ErrorClass {
  const x = e as { errorClass?: ErrorClass; name?: string; message?: string; status?: number };
  if (x?.errorClass && (ERROR_CLASSES as readonly string[]).includes(x.errorClass)) return x.errorClass;
  const m = String(x?.message ?? e ?? '');
  if (x?.name === 'BudgetExceeded' || /budget|limit reached|spent on/i.test(m)) return 'budget';
  if (/AI is paused|no AI provider|ai_unavailable/i.test(m)) return 'ai_unavailable';
  if (/robots/i.test(m)) return 'robots';
  const status = x?.status ?? Number(/\b(?:HTTP|status)\s*(\d{3})\b/i.exec(m)?.[1]);
  if (status >= 500 && status < 600) return 'http_5xx';
  if (status >= 400 && status < 500) return 'http_4xx';
  if (/ECONN|ENOTFOUND|ETIMEDOUT|EAI_AGAIN|socket|network|timed? ?out|aborted|fetch failed/i.test(m)) return 'network';
  if (/parse|JSON|unexpected token|invalid xml|malformed/i.test(m)) return 'parse';
  if (/invalid|required|validation|ZodError/i.test(m)) return 'validation';
  return 'bug';
}

export interface JobTypeRow { type: string; queue?: string; dataset?: string | null; label: string; class?: 'A' | 'B' | 'C'; leaseMinutes?: number; maxAttempts?: number; origin?: 'legacy' | 'registry' }
/** Registers a job type in the database (job_types). Its `enabled` flag (a person's pause) is never overwritten. */
export async function ensureJobType(db: Db, t: JobTypeRow) {
  await db.query(`INSERT INTO job_types (type, queue, dataset, label, class, lease_minutes, max_attempts, origin) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
    ON CONFLICT (type) DO UPDATE SET queue = EXCLUDED.queue, dataset = EXCLUDED.dataset, label = EXCLUDED.label, class = EXCLUDED.class,
      lease_minutes = EXCLUDED.lease_minutes, max_attempts = EXCLUDED.max_attempts, origin = EXCLUDED.origin`,
    [t.type, t.queue ?? 'default', t.dataset ?? null, t.label, t.class ?? 'A', t.leaseMinutes ?? 20, t.maxAttempts ?? 3, t.origin ?? 'registry']);
}

export interface EnqueueOpts {
  type: string; payload?: unknown; idempotencyKey?: string | null; queue?: string; dataset?: string | null; priority?: number; maxAttempts?: number;
  runAfter?: Date; concurrencyKey?: string | null; sourceRegistryId?: string | null; requestedBy?: string; leaseMinutes?: number | null;
}
/**
 * Adds a job. With an idempotency key, a job that already holds the key (queued, running, succeeded, paused or in the
 * dead letter) is returned instead: `created: false`. Cancelled and discarded jobs free their key.
 */
export async function enqueueJob(db: Db, j: EnqueueOpts): Promise<{ id: number | null; created: boolean; status: string | null }> {
  const t = (await db.query<{ queue: string; dataset: string | null; max_attempts: number }>(`SELECT queue, dataset, max_attempts FROM job_types WHERE type = $1`, [j.type])).rows[0];
  if (!t) throw new Error(`unknown job type ${j.type}: register it first`);
  const { rows } = await db.query<{ id: number }>(`INSERT INTO intel_jobs (type, queue, dataset, payload, idempotency_key, priority, max_attempts, run_after, concurrency_key, source_registry_id, requested_by, lease_minutes)
    VALUES ($1,$2,$3,$4::jsonb,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT DO NOTHING RETURNING id::int AS id`,
    [j.type, j.queue ?? t.queue, j.dataset ?? t.dataset, JSON.stringify(j.payload ?? {}), j.idempotencyKey ?? null, j.priority ?? 5, j.maxAttempts ?? t.max_attempts,
      j.runAfter ?? new Date(), j.concurrencyKey ?? null, j.sourceRegistryId ?? null, j.requestedBy ?? 'scheduler', j.leaseMinutes ?? null]);
  if (rows[0]) return { id: rows[0].id, created: true, status: 'queued' };
  if (!j.idempotencyKey) return { id: null, created: false, status: null };
  const ex = (await db.query<{ id: number; status: string }>(`SELECT id::int AS id, status FROM intel_jobs WHERE idempotency_key = $1 AND status <> 'cancelled' AND discarded_at IS NULL`, [j.idempotencyKey])).rows[0];
  return { id: ex?.id ?? null, created: false, status: ex?.status ?? null };
}

export async function jobLog(db: Db, jobId: number, level: 'info' | 'warn' | 'error', message: string) {
  await db.query('INSERT INTO intel_job_logs (job_id, level, message) VALUES ($1,$2,$3)', [jobId, level, message.slice(0, 2000)]);
}

/**
 * Expired leases: the worker stopped (or hung past its lease) mid-job. The job goes back to the queue (the attempt
 * counts) or, after its last attempt, to the dead letter. Its claim token is cleared, so the old worker cannot finish it.
 */
export async function reclaimExpired(db: Db): Promise<number> {
  const rows = (await db.query<{ id: number; status: string }>(`UPDATE intel_jobs SET
      status = CASE WHEN attempts >= max_attempts THEN 'failed' ELSE 'queued' END,
      error = CASE WHEN attempts >= max_attempts THEN 'stopped: the worker stopped during every attempt' ELSE error END,
      last_error_class = CASE WHEN attempts >= max_attempts THEN 'worker_lost' ELSE last_error_class END,
      dead_at = CASE WHEN attempts >= max_attempts THEN now() ELSE NULL END,
      finished_at = CASE WHEN attempts >= max_attempts THEN now() ELSE finished_at END,
      locked_until = NULL, claim_token = NULL
    WHERE status = 'running' AND locked_until < now() RETURNING id::int AS id, status`)).rows;
  for (const r of rows) await jobLog(db, r.id, r.status === 'failed' ? 'error' : 'warn', r.status === 'failed' ? 'Lease expired on the last attempt: moved to the dead letter' : 'Lease expired (the worker stopped); queued again');
  return rows.length;
}

/** Claim the next due job of the given types (highest priority first), or null. */
/**
 * Claim the next due job of the given types (highest priority first), or null. `payload`: only jobs whose payload
 * contains these keys and values (jsonb @>) — a run that works its own jobs (M4.5/M4.6) claims only those.
 */
export async function claimNext(db: Db, types: readonly string[], o: { payload?: Record<string, unknown> | null } = {}): Promise<ClaimedJob | null> {
  if (!types.length) return null;
  await reclaimExpired(db);
  return db.transaction(async (tx) => {
    const cands = (await tx.query<{ id: number; concurrency_key: string | null }>(`SELECT j.id::int AS id, j.concurrency_key FROM intel_jobs j JOIN job_types t ON t.type = j.type
      WHERE j.status = 'queued' AND j.run_after <= now() AND t.enabled AND j.type = ANY($1::text[]) AND ($2::jsonb IS NULL OR j.payload @> $2::jsonb)
        AND (j.concurrency_key IS NULL OR (SELECT count(*) FROM intel_jobs r WHERE r.status = 'running' AND r.concurrency_key = j.concurrency_key)
          < coalesce((SELECT c.max_running FROM job_concurrency c WHERE c.key = j.concurrency_key), 1))
      ORDER BY j.priority, j.run_after, j.id LIMIT 20 FOR UPDATE OF j SKIP LOCKED`, [types, o.payload ? JSON.stringify(o.payload) : null])).rows;
    const full = new Set<string>();
    for (const c of cands) {
      if (c.concurrency_key) {
        if (full.has(c.concurrency_key)) continue;
        // Serialise the check per key across workers (released at commit), then count again.
        await tx.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`aip-job-key:${c.concurrency_key}`]);
        const ok = (await tx.query<{ ok: boolean }>(`SELECT (SELECT count(*) FROM intel_jobs WHERE status = 'running' AND concurrency_key = $1)
          < coalesce((SELECT max_running FROM job_concurrency WHERE key = $1), 1) AS ok`, [c.concurrency_key])).rows[0]!.ok;
        if (!ok) { full.add(c.concurrency_key); continue; }
      }
      const row = (await tx.query<ClaimedJob>(`UPDATE intel_jobs j SET status = 'running', attempts = j.attempts + 1, started_at = now(), heartbeat_at = now(), claim_token = gen_random_uuid(),
          locked_until = now() + make_interval(mins => coalesce(j.lease_minutes, t.lease_minutes, 20))
        FROM job_types t WHERE t.type = j.type AND j.id = $1 AND j.status = 'queued'
        RETURNING ${JOB_COLS_J}, coalesce(j.lease_minutes, t.lease_minutes, 20)::int AS lease_minutes`, [c.id])).rows[0];
      if (row) return row;
    }
    return null;
  });
}

/** Keeps a claimed job's lease alive while it works (every third of the lease). */
export function leaseHeartbeat(db: Db, job: Pick<ClaimedJob, 'id' | 'claim_token' | 'lease_minutes'>, o: { everyMs?: number } = {}) {
  return startHeartbeat(() => db.query(`UPDATE intel_jobs SET locked_until = now() + make_interval(mins => $3), heartbeat_at = now()
      WHERE id = $1 AND claim_token = $2::uuid AND status = 'running'`, [job.id, job.claim_token, job.lease_minutes]),
    { everyMs: o.everyMs ?? Math.max(15_000, (job.lease_minutes * 60_000) / 3) });
}

/** Marks a job done. Returns false when the lease was lost (another worker holds the job now): nothing is changed. */
export async function finishJob(db: Db, job: Pick<ClaimedJob, 'id' | 'claim_token'>, stats: Record<string, unknown>): Promise<boolean> {
  // A job cancelled while running keeps its "cancelled" status.
  const r = await db.query(`UPDATE intel_jobs SET status = CASE WHEN status = 'running' THEN 'succeeded' ELSE status END, finished_at = now(), locked_until = NULL, claim_token = NULL,
      stats = $2::jsonb, error = NULL, last_error_class = NULL, dead_at = NULL
    WHERE id = $1 AND (claim_token = $3::uuid OR (claim_token IS NULL AND status = 'cancelled')) RETURNING id`, [job.id, JSON.stringify(stats), job.claim_token]);
  return r.rows.length > 0;
}

/**
 * Records a failure: retried with backoff while attempts remain and the error is not permanent; otherwise the job goes
 * to the dead letter (status failed, dead_at) with the error and its class. Returns null when the lease was lost.
 */
export async function failJob(db: Db, job: Pick<ClaimedJob, 'id' | 'claim_token' | 'attempts' | 'max_attempts'>, error: unknown,
  o: { stats?: Record<string, unknown>; permanent?: boolean; /** a job type's own retry delay (a run that waits for its jobs retries at once: 0) */ backoffMinutes?: number } = {}): Promise<'retry' | 'dead' | null> {
  const msg = String((error as Error)?.message ?? error).slice(0, 1000);
  const permanent = o.permanent ?? !!(error as { permanent?: boolean })?.permanent;
  const retry = !permanent && job.attempts < job.max_attempts;
  const backoffMin = o.backoffMinutes ?? Math.min(240, 5 * 4 ** Math.max(0, job.attempts - 1));
  const r = await db.query(`UPDATE intel_jobs SET status = $2, locked_until = NULL, claim_token = NULL, error = $3, last_error_class = $6, stats = $4::jsonb,
      run_after = CASE WHEN $2 = 'queued' THEN now() + make_interval(mins => $5) ELSE run_after END,
      finished_at = CASE WHEN $2 = 'failed' THEN now() ELSE NULL END, dead_at = CASE WHEN $2 = 'failed' THEN now() ELSE NULL END
    WHERE id = $1 AND status = 'running' AND claim_token = $7::uuid RETURNING id`,
    [job.id, retry ? 'queued' : 'failed', msg, JSON.stringify(o.stats ?? {}), backoffMin, classifyError(error), job.claim_token]);
  if (!r.rows.length) return null;
  await jobLog(db, job.id, retry ? 'warn' : 'error', retry ? `Failed (attempt ${job.attempts} of ${job.max_attempts}), retrying in ${backoffMin} min: ${msg}`
    : `${permanent ? 'Failed (permanent error, not retried)' : `Failed after ${job.attempts} attempt${job.attempts === 1 ? '' : 's'}`}: moved to the dead letter: ${msg}`);
  return retry ? 'retry' : 'dead';
}

// ---------------------------------------------------------------- the dead letter (manual retry and discard)

/** Puts dead-letter jobs back in the queue with fresh attempts. The last error stays until the job succeeds. */
export async function retryDead(db: Db, filter: { id?: number; type?: string; errorClass?: string; types?: readonly string[] }, by: string): Promise<number[]> {
  const w = [`status = 'failed'`, 'discarded_at IS NULL'], p: unknown[] = [];
  if (filter.id != null) { p.push(filter.id); w.push(`id = $${p.length}`); }
  if (filter.type) { p.push(filter.type); w.push(`type = $${p.length}`); }
  if (filter.types) { p.push(filter.types); w.push(`type = ANY($${p.length}::text[])`); }
  if (filter.errorClass) { p.push(filter.errorClass); w.push(`last_error_class = $${p.length}`); }
  const ids = (await db.query<{ id: number }>(`UPDATE intel_jobs SET status = 'queued', attempts = 0, run_after = now(), dead_at = NULL, finished_at = NULL, locked_until = NULL, claim_token = NULL
    WHERE ${w.join(' AND ')} RETURNING id::int AS id`, p)).rows.map((r) => r.id);
  for (const id of ids) await jobLog(db, id, 'info', `Retried from the dead letter by ${by}`);
  return ids;
}

/** Discards a dead-letter job with a note: it leaves the dead letter, stays in the history, and frees its idempotency key. */
export async function discardDead(db: Db, id: number, by: string, note: string): Promise<boolean> {
  const r = await db.query(`UPDATE intel_jobs SET discarded_at = now(), discarded_by = $2, discard_note = $3 WHERE id = $1 AND status = 'failed' AND discarded_at IS NULL RETURNING id`, [id, by, note.slice(0, 1000)]);
  if (r.rows.length) await jobLog(db, id, 'info', `Discarded by ${by}: ${note}`);
  return r.rows.length > 0;
}

// ---------------------------------------------------------------- per-source concurrency limits

export async function setConcurrency(db: Db, key: string, maxRunning: number | null, by: string, note?: string | null) {
  if (maxRunning == null) { await db.query(`DELETE FROM job_concurrency WHERE key = $1`, [key]); return; }
  await db.query(`INSERT INTO job_concurrency (key, max_running, note, updated_by, updated_at) VALUES ($1,$2,$3,$4,now())
    ON CONFLICT (key) DO UPDATE SET max_running = EXCLUDED.max_running, note = coalesce(EXCLUDED.note, job_concurrency.note), updated_by = EXCLUDED.updated_by, updated_at = now()`, [key, maxRunning, note ?? null, by]);
}
export async function listConcurrency(db: Db, types?: readonly string[]) {
  return (await db.query<any>(`SELECT k.key, coalesce(c.max_running, 1)::int AS max_running, c.max_running IS NOT NULL AS configured, c.note, c.updated_by, c.updated_at,
      coalesce(s.running, 0)::int AS running, coalesce(s.queued, 0)::int AS queued, coalesce(s.dead, 0)::int AS dead
    FROM (SELECT key FROM job_concurrency UNION SELECT DISTINCT concurrency_key FROM intel_jobs WHERE concurrency_key IS NOT NULL AND status IN ('queued','running','failed') ${types ? 'AND type = ANY($1::text[])' : ''}) k
    LEFT JOIN job_concurrency c ON c.key = k.key
    LEFT JOIN (SELECT concurrency_key, count(*) FILTER (WHERE status = 'running') AS running, count(*) FILTER (WHERE status = 'queued') AS queued,
        count(*) FILTER (WHERE status = 'failed' AND discarded_at IS NULL) AS dead FROM intel_jobs WHERE concurrency_key IS NOT NULL ${types ? 'AND type = ANY($1::text[])' : ''} GROUP BY 1) s ON s.concurrency_key = k.key
    ORDER BY k.key LIMIT 500`, types ? [types] : [])).rows;
}

/** Pause or resume a job type (queued jobs of a paused type wait; running ones finish). */
export async function setTypeEnabled(db: Db, type: string, enabled: boolean, by: string): Promise<boolean> {
  return (await db.query(`UPDATE job_types SET enabled = $2, updated_by = $3, updated_at = now() WHERE type = $1 RETURNING type`, [type, enabled, by])).rows.length > 0;
}
