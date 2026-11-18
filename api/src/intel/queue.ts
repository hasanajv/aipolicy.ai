// The Intelligence Hub job queue: persistent, in PostgreSQL (no extra service to run).
//   - workers claim jobs with FOR UPDATE SKIP LOCKED, so any number of workers can run without taking the same job;
//   - a claimed job carries a lease (locked_until); a worker that dies leaves it to be reclaimed when the lease ends;
//   - failures retry with exponential backoff up to max_attempts; processing is idempotent (keyed on URL / document);
//   - the crawler can be paused globally (settings "intel.crawler") or per job; queued jobs then wait.
// Since M4.1 the claim, lease, heartbeat, dead letter and per-type pause are the shared queue's (modules/jobs/queue.ts):
// a job that used its last attempt is kept in the dead letter (status failed, dead_at, last error and its class) until a
// person retries or discards it in the automation centre; a worker whose lease ran out can no longer finish the job.
import type { Db } from '../db.js';
import { claimNext, finishJob, failJob } from '../modules/jobs/queue.js';

export type JobType = 'crawl_source' | 'process_document' | 'discover' | 'discover_sources' | 'import_external' | 'recheck' | 'embed' | 'coverage' | 'briefing'
  | 'news_crawl' | 'news_cycle' | 'news_write' | 'news_research' | 'news_discover';
const NEWS_TYPES = ['news_crawl', 'news_cycle', 'news_write', 'news_research', 'news_discover'];
/** Every type this runner handles (intel/runner.ts). Registered types (modules/jobs/registry.ts) are run by the worker's "queue" job. */
export const INTEL_TYPES: JobType[] = ['crawl_source', 'process_document', 'discover', 'discover_sources', 'import_external', 'recheck', 'embed', 'coverage', 'briefing', ...NEWS_TYPES as JobType[]];
export interface Job { id: number; type: JobType; source_id: string | null; country: string | null; document_id: string | null; record_id: string | null; story_id?: string | null; mode: 'incremental' | 'full'; attempts: number; max_attempts: number; stats: Record<string, number>; requested_by: string;
  /** The lease holder's token and lease length (set by claim; leases: job_types.lease_minutes, 120 min for imports and discovery). */
  claim_token?: string; lease_minutes?: number }

export async function enqueue(db: Db, j: { type: JobType; source_id?: string | null; country?: string | null; document_id?: string | null; record_id?: string | null; story_id?: string | null; mode?: 'incremental' | 'full'; priority?: number; requested_by?: string; run_after?: Date }) {
  // One open crawl per source and one open processing job per document (unique partial indexes): a duplicate request is a no-op.
  const { rows } = await db.query<{ id: number }>(`INSERT INTO intel_jobs (type, source_id, country, document_id, record_id, story_id, mode, priority, requested_by, run_after)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT DO NOTHING RETURNING id::int AS id`,
    [j.type, j.source_id ?? null, j.country ?? null, j.document_id ?? null, j.record_id ?? null, j.story_id ?? null, j.mode ?? 'incremental', j.priority ?? 5, j.requested_by ?? 'scheduler', j.run_after ?? new Date()]);
  return rows[0]?.id ?? null;
}

export async function crawlerPaused(db: Db, key = 'intel.crawler'): Promise<boolean> {
  const v = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = $1`, [key])).rows[0]?.value;
  return !!v?.paused;
}
export async function setCrawlerPaused(db: Db, paused: boolean, by: string, key = 'intel.crawler') {
  await db.query(`INSERT INTO settings (key, value, updated_by, updated_at) VALUES ($3, $1::jsonb, $2, now())
    ON CONFLICT (key) DO UPDATE SET value = settings.value || EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`, [JSON.stringify({ paused }), by, key]);
}

/** Claim the next due job (highest priority first). Returns null when there is nothing to do or the crawler is paused. */
export async function claim(db: Db, types?: JobType[]): Promise<Job | null> {
  // The Hub crawler and the newsroom can be paused separately.
  const hubPaused = await crawlerPaused(db), newsPaused = await crawlerPaused(db, 'news.crawler');
  let allowed: string[] | undefined = types;
  if (hubPaused || newsPaused) {
    const all = types ?? INTEL_TYPES;
    allowed = all.filter((t) => (NEWS_TYPES.includes(t) ? !newsPaused : !hubPaused));
    if (!allowed.length) return null;
  }
  // Expired leases are put back (or into the dead letter after the last attempt) by the shared claim.
  return (await claimNext(db, allowed ?? INTEL_TYPES)) as unknown as Job | null;
}

export async function log(db: Db, jobId: number, level: 'info' | 'warn' | 'error', message: string) {
  await db.query('INSERT INTO intel_job_logs (job_id, level, message) VALUES ($1,$2,$3)', [jobId, level, message.slice(0, 2000)]);
}

export async function finish(db: Db, job: Job, stats: Record<string, unknown>) {
  // A job that was cancelled while running keeps its "cancelled" status.
  await finishJob(db, { id: job.id, claim_token: job.claim_token! }, stats);
}

export async function fail(db: Db, job: Job, error: string, stats: Record<string, unknown> = {}) {
  await failJob(db, { id: job.id, claim_token: job.claim_token!, attempts: job.attempts, max_attempts: job.max_attempts }, new Error(error), { stats });
}

export async function isCancelled(db: Db, jobId: number) {
  return (await db.query<{ status: string }>('SELECT status FROM intel_jobs WHERE id = $1', [jobId])).rows[0]?.status === 'cancelled';
}

/** The scheduler: queue a crawl for every active hub source whose frequency says it is due. */
export async function scheduleDue(db: Db, opts: { limit?: number } = {}) {
  const { rows } = await db.query<{ id: string; priority: number }>(`SELECT s.id, s.priority FROM news_sources s
    WHERE s.hub AND s.active AND s.deleted_at IS NULL
      AND (s.last_fetched_at IS NULL OR s.last_fetched_at < now() - (s.frequency_hours || ' hours')::interval)
      AND NOT EXISTS (SELECT 1 FROM intel_jobs j WHERE j.source_id = s.id AND j.type = 'crawl_source' AND j.status IN ('queued','running','paused'))
    ORDER BY s.priority, s.last_fetched_at NULLS FIRST LIMIT $1`, [opts.limit ?? 200]);
  let n = 0;
  for (const s of rows) if (await enqueue(db, { type: 'crawl_source', source_id: s.id, priority: s.priority })) n++;
  return n;
}

/** Queue crawls for every hub source of a country (or an institution's sources), e.g. from the crawler control centre. */
export async function enqueueCountry(db: Db, country: string, by: string, mode: 'incremental' | 'full' = 'incremental') {
  const { rows } = await db.query<{ id: string; priority: number }>(`SELECT DISTINCT s.id, s.priority FROM news_sources s
    LEFT JOIN intel_source_countries sc ON sc.source_id = s.id
    WHERE s.hub AND s.active AND s.deleted_at IS NULL AND (s.country = $1 OR sc.country = $1)`, [country]);
  let n = 0;
  for (const s of rows) if (await enqueue(db, { type: 'crawl_source', source_id: s.id, mode, priority: Math.max(1, s.priority - 1), requested_by: by })) n++;
  return n;
}
