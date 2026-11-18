// The automation centre's read model (M4.2): the catalogue of jobs (automation_jobs, written from the code) and every
// run of every job through one view (automation_runs, migration 056). The admin API (admin/jobs.ts) adds what only the
// code knows (next run, pause state, links into the admin) and enforces roles.
import type { Db } from '../../db.js';

export type JobKind = 'worker' | 'queue' | 'manual';
export interface CatalogEntry {
  kind: JobKind; name: string; label: string; dataset: string | null;
  /** Admin area whose roles may read the job (auth.ts AREAS). Controls are for admins only. */
  area: string;
  schedule: string;
  /** Where the schedule lives: in the code (read-only), a setting (editable), the queue (jobs added by other jobs), by hand. */
  scheduleSource: 'code' | 'setting' | 'queue' | 'manual';
  /** Run tables the view reads for this job; the first is where its own runs are. */
  runTables: string[];
  class?: 'A' | 'B' | 'C';
}

export interface RunRow {
  job_kind: JobKind; job: string; source_table: string; run_id: string; at: string | null; started_at: string | null; finished_at: string | null; duration_s: number | null;
  status: string; processed: number | null; created: number | null; updated: number | null; rejected: number | null; errors: number; retries: number;
  error: string | null; cost_usd: number; triggered_by: string | null; period: string | null; dataset: string | null; area: string | null;
}
const RUN_COLS = `job_kind, job, source_table, run_id, at, started_at, finished_at, duration_s, status, processed::int AS processed, created::int AS created, updated::int AS updated,
  rejected::int AS rejected, errors::int AS errors, retries::int AS retries, error, cost_usd::float AS cost_usd, triggered_by, period, dataset, area`;
const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());
const shape = (r: any): RunRow => ({ ...r, at: iso(r.at), started_at: iso(r.started_at), finished_at: iso(r.finished_at), cost_usd: Number(r.cost_usd ?? 0) });

/** Statuses that mean a run did not do its work and nobody has dealt with it. */
export const FAILED = ['failed', 'interrupted', 'dead'];

/** Writes the catalogue (idempotent); entries no longer in the code are removed. */
export async function syncCatalog(db: Db, entries: CatalogEntry[]) {
  await db.transaction(async (tx) => {
    for (const e of entries) {
      await tx.query(`INSERT INTO automation_jobs (kind, name, label, dataset, area, schedule, schedule_source, run_tables, synced_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::text[],now())
        ON CONFLICT (kind, name) DO UPDATE SET label = EXCLUDED.label, dataset = EXCLUDED.dataset, area = EXCLUDED.area, schedule = EXCLUDED.schedule,
          schedule_source = EXCLUDED.schedule_source, run_tables = EXCLUDED.run_tables, synced_at = now()`,
        [e.kind, e.name, e.label, e.dataset, e.area, e.schedule, e.scheduleSource, e.runTables]);
    }
    await tx.query(`DELETE FROM automation_jobs a WHERE NOT (a.kind || ':' || a.name = ANY($1::text[]))`, [entries.map((e) => `${e.kind}:${e.name}`)]);
  });
}

/** The latest run of a job in one of its run tables (or in any, without `table`). */
export async function latestRun(db: Db, kind: JobKind, name: string, table?: string): Promise<RunRow | null> {
  const r = (await db.query<any>(`SELECT ${RUN_COLS} FROM automation_runs WHERE job_kind = $1 AND job = $2 ${table ? 'AND source_table = $3' : ''} ORDER BY at DESC NULLS LAST LIMIT 1`,
    table ? [kind, name, table] : [kind, name])).rows[0];
  return r ? shape(r) : null;
}

export interface JobSummary {
  last: RunRow | null;
  /** The latest worker tick, for jobs whose real runs live in their own table (the monthly runs, Weekly editions). */
  last_tick: RunRow | null;
  status: string;
  attention: boolean;
  attention_reason: string | null;
  dead: number;
  queued: number;
  running: number;
  failed_7d: number;
  runs_7d: number;
  cost_30d_usd: number;
}

/** Last run, derived status and counts for one catalogue entry. */
export async function summarise(db: Db, e: CatalogEntry): Promise<JobSummary> {
  const own = e.runTables.find((t) => t !== 'job_runs') ?? e.runTables[0] ?? null;
  const last = own ? await latestRun(db, e.kind, e.name, own) : await latestRun(db, e.kind, e.name);
  const lastTick = e.kind === 'worker' && own !== 'job_runs' && e.runTables.includes('job_runs') ? await latestRun(db, e.kind, e.name, 'job_runs') : null;
  const c = (await db.query<any>(`SELECT count(*) FILTER (WHERE at > now() - interval '7 days')::int AS runs_7d,
      count(*) FILTER (WHERE at > now() - interval '7 days' AND status = ANY($3::text[]))::int AS failed_7d,
      count(*) FILTER (WHERE status = 'dead')::int AS dead, count(*) FILTER (WHERE status = 'queued')::int AS queued, count(*) FILTER (WHERE status = 'running')::int AS running,
      coalesce(sum(cost_usd) FILTER (WHERE at > now() - interval '30 days'), 0)::float AS cost_30d_usd
    FROM automation_runs WHERE job_kind = $1 AND job = $2 AND (at > now() - interval '30 days' OR status IN ('dead','queued','running'))`, [e.kind, e.name, FAILED])).rows[0];
  let status = last?.status ?? 'never';
  let reason: string | null = null;
  if (last && FAILED.includes(last.status)) reason = last.status === 'interrupted' ? 'The last run stopped before it finished' : 'The last run failed';
  else if (lastTick && FAILED.includes(lastTick.status)) { status = 'failed'; reason = 'The worker job failed on its last run'; }
  else if (last?.status === 'partial') reason = `The last run finished with ${last.errors || 'some'} error${last.errors === 1 ? '' : 's'}`;
  if (!reason && c.dead > 0) reason = `${c.dead} job${c.dead === 1 ? '' : 's'} in the dead letter`;
  return { last, last_tick: lastTick, status, attention: !!reason, attention_reason: reason, dead: c.dead, queued: c.queued, running: c.running,
    failed_7d: c.failed_7d, runs_7d: c.runs_7d, cost_30d_usd: Math.round(c.cost_30d_usd * 10000) / 10000 };
}

/** Run history of one job, newest first. */
export async function runHistory(db: Db, kind: JobKind, name: string, o: { limit?: number; offset?: number; status?: string; table?: string } = {}) {
  const p: unknown[] = [kind, name], w = ['job_kind = $1', 'job = $2'];
  if (o.status) { p.push(o.status === 'failed' ? FAILED : [o.status]); w.push(`status = ANY($${p.length}::text[])`); }
  if (o.table) { p.push(o.table); w.push(`source_table = $${p.length}`); }
  const limit = Math.min(200, Math.max(1, o.limit ?? 50)), offset = Math.max(0, o.offset ?? 0);
  const rows = (await db.query<any>(`SELECT ${RUN_COLS} FROM automation_runs WHERE ${w.join(' AND ')} ORDER BY at DESC NULLS LAST LIMIT ${limit} OFFSET ${offset}`, p)).rows.map(shape);
  return { items: rows, limit, offset };
}

/** One run through the view (any table), or null. */
export async function runById(db: Db, table: string, id: string): Promise<RunRow | null> {
  const r = (await db.query<any>(`SELECT ${RUN_COLS} FROM automation_runs WHERE source_table = $1 AND run_id = $2`, [table, id])).rows[0];
  return r ? shape(r) : null;
}

/** The log lines of a run, from the table that keeps them. */
export async function runLogs(db: Db, table: string, id: string): Promise<{ at: string | null; level: string; message: string }[]> {
  if (table === 'intel_jobs' && /^\d+$/.test(id)) return (await db.query<any>(`SELECT at, level, message FROM intel_job_logs WHERE job_id = $1 ORDER BY id LIMIT 500`, [Number(id)])).rows.map((l) => ({ ...l, at: iso(l.at) }));
  const fromJson = async (sql: string) => {
    const log = (await db.query<{ log: any }>(sql, [Number(id)])).rows[0]?.log;
    return Array.isArray(log) ? log.slice(-300).map((l: any) => (typeof l === 'string' ? { at: null, level: 'info', message: l } : { at: l.at ?? null, level: l.level ?? 'info', message: String(l.message ?? '') })) : [];
  };
  if (table === 'algo_runs' && /^\d+$/.test(id)) return fromJson(`SELECT log FROM algo_runs WHERE id = $1`);
  if (table === 'im_runs' && /^\d+$/.test(id)) return fromJson(`SELECT log FROM im_runs WHERE id = $1`);
  if (table === 'job_runs' && /^\d+$/.test(id)) {
    const r = (await db.query<any>(`SELECT started_at, finished_at, ok, error FROM job_runs WHERE id = $1`, [Number(id)])).rows[0];
    if (!r) return [];
    return [{ at: iso(r.started_at), level: 'info', message: 'Started' },
      ...(r.finished_at ? [{ at: iso(r.finished_at), level: r.ok ? 'info' : 'error', message: r.ok ? 'Finished' : `Failed: ${r.error ?? 'no message'}` }] : [])];
  }
  return [];
}

/** Counts for the admin home: jobs whose last run failed (or whose dead letter is not empty) and dead-letter items. */
export async function attentionCounts(db: Db, entries: CatalogEntry[]) {
  let failed = 0, partial = 0, withDead = 0;
  const jobs: { kind: JobKind; name: string; label: string; reason: string }[] = [];
  for (const e of entries) {
    const s = await summarise(db, e);
    if (!s.attention) continue;
    if (FAILED.includes(s.status)) failed++; else if (s.status === 'partial') partial++; else withDead++;
    jobs.push({ kind: e.kind, name: e.name, label: e.label, reason: s.attention_reason! });
  }
  const types = entries.filter((e) => e.kind === 'queue').map((e) => e.name);
  const dead = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM dead_letter WHERE type = ANY($1::text[])`, [types])).rows[0]!.n;
  return { attention: jobs.length, failed_jobs: failed, partial_jobs: partial, jobs_with_dead_letter: withDead, dead_letter: dead, jobs };
}
