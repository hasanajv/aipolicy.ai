// The Intelligence Hub job queue: persistent, in PostgreSQL (no extra service to run).
//   - workers claim jobs with FOR UPDATE SKIP LOCKED, so any number of workers can run without taking the same job;
//   - a claimed job carries a lease (locked_until); a worker that dies leaves it to be reclaimed when the lease ends;
//   - failures retry with exponential backoff up to max_attempts; processing is idempotent (keyed on URL / document);
//   - the crawler can be paused globally (settings "intel.crawler") or per job; queued jobs then wait.
import type { Db } from '../db.js';

export type JobType = 'crawl_source' | 'process_document' | 'discover' | 'discover_sources' | 'import_external' | 'recheck' | 'embed' | 'coverage' | 'briefing'
  | 'news_crawl' | 'news_cycle' | 'news_write' | 'news_research' | 'news_discover';
const NEWS_TYPES = ['news_crawl', 'news_cycle', 'news_write', 'news_research', 'news_discover'];
export interface Job { id: number; type: JobType; source_id: string | null; country: string | null; document_id: string | null; record_id: string | null; story_id?: string | null; mode: 'incremental' | 'full'; attempts: number; max_attempts: number; stats: Record<string, number>; requested_by: string }
const LEASE_MIN = 20;
// Imports and discovery can run for a long time (a 100 MB OECD file, hundreds of searches): a longer lease.
const LONG_LEASE_MIN = 120;

export async function enqueue(db: Db, j: { type: JobType; source_id?: string | null; country?: string | null; document_id?: string | null; record_id?: string | null; story_id?: string | null; mode?: 'incremental' | 'full'; priority?: number; requested_by?: string; run_after?: Date }) {
  // One open crawl per source and one open processing job per document (unique partial indexes): a duplicate request is a no-op.
  const { rows } = await db.query<{ id: number }>(`INSERT INTO intel_jobs (type, source_id, country, document_id, record_id, story_id, mode, priority, requested_by, run_after)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT DO NOTHING RETURNING id`,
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
    const all = types ?? ['crawl_source', 'process_document', 'discover', 'discover_sources', 'import_external', 'recheck', 'embed', 'coverage', 'briefing', ...NEWS_TYPES];
    allowed = all.filter((t) => (NEWS_TYPES.includes(t) ? !newsPaused : !hubPaused));
    if (!allowed.length) return null;
  }
  types = allowed as JobType[] | undefined;
  // Expired leases: a worker died mid-job. Put the job back (it counted as an attempt), unless it has used them all:
  // a job that keeps killing the worker must not be retried forever.
  await db.query(`UPDATE intel_jobs SET status = CASE WHEN attempts >= max_attempts THEN 'failed' ELSE 'queued' END,
    error = CASE WHEN attempts >= max_attempts THEN 'stopped: the worker stopped during every attempt' ELSE error END,
    finished_at = CASE WHEN attempts >= max_attempts THEN now() ELSE finished_at END, locked_until = NULL
    WHERE status = 'running' AND locked_until < now()`);
  const { rows } = await db.query<Job>(`UPDATE intel_jobs SET status = 'running', attempts = attempts + 1, started_at = now(), locked_until = now() + make_interval(mins => CASE WHEN type IN ('import_external','discover','discover_sources') THEN ${LONG_LEASE_MIN} ELSE ${LEASE_MIN} END)
    WHERE id = (SELECT id FROM intel_jobs WHERE status = 'queued' AND run_after <= now() ${types ? 'AND type = ANY($1::text[])' : ''}
      ORDER BY priority, run_after, id LIMIT 1 FOR UPDATE SKIP LOCKED)
    RETURNING id, type, source_id, country, document_id, record_id, story_id, mode, attempts, max_attempts, stats, requested_by`, types ? [types] : []);
  return rows[0] ?? null;
}

export async function log(db: Db, jobId: number, level: 'info' | 'warn' | 'error', message: string) {
  await db.query('INSERT INTO intel_job_logs (job_id, level, message) VALUES ($1,$2,$3)', [jobId, level, message.slice(0, 2000)]);
}

export async function finish(db: Db, job: Job, stats: Record<string, unknown>) {
  // A job that was cancelled while running keeps its "cancelled" status.
  await db.query(`UPDATE intel_jobs SET status = CASE WHEN status = 'running' THEN 'succeeded' ELSE status END, finished_at = now(), locked_until = NULL, stats = $2::jsonb, error = NULL WHERE id = $1`, [job.id, JSON.stringify(stats)]);
}

export async function fail(db: Db, job: Job, error: string, stats: Record<string, unknown> = {}) {
  const retry = job.attempts < job.max_attempts;
  const backoffMin = Math.min(240, 5 * 4 ** (job.attempts - 1));   // 5, 20, 80 … minutes
  await db.query(`UPDATE intel_jobs SET status = $2, locked_until = NULL, error = $3, stats = $4::jsonb,
      run_after = CASE WHEN $2 = 'queued' THEN now() + ($5 || ' minutes')::interval ELSE run_after END, finished_at = CASE WHEN $2 = 'failed' THEN now() ELSE NULL END
    WHERE id = $1 AND status = 'running'`, [job.id, retry ? 'queued' : 'failed', error.slice(0, 1000), JSON.stringify(stats), String(backoffMin)]);
  await log(db, job.id, retry ? 'warn' : 'error', retry ? `Failed (attempt ${job.attempts} of ${job.max_attempts}), retrying in ${backoffMin} min: ${error}` : `Failed: ${error}`);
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
