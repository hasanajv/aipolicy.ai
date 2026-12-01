// The typed job registry (M4.1): a module declares a job type once — its payload schema, queue, dataset, lease,
// attempts, concurrency key and idempotency key — and gets a typed `enqueue`. The worker's "queue" job claims and runs
// registered types with a lease heartbeat; a failure is retried with backoff and ends in the dead letter.
//
//   export const LINK_CHECK = defineJob({
//     type: 'link_check', label: 'Check one source link', queue: 'collect', dataset: 'incident-map',
//     payload: z.object({ url: z.string().url() }),
//     idempotencyKey: (p) => `link:${p.url}:${new Date().toISOString().slice(0, 7)}`,
//     concurrencyKey: (p) => `host:${new URL(p.url).hostname}`,
//     run: async (ctx, p) => ({ checked: 1 }),
//   });
//   await LINK_CHECK.enqueue(db, { url });
//
// Rules for `run`: write records keyed by a natural key (URL, hash, source id + period) with ON CONFLICT, so a job that
// runs twice (a retry, a reclaimed lease after a crash, a second enqueue with a new key) never duplicates a record.
// Throw PermanentJobError for errors a retry cannot fix. Never call an AI provider from a Class A job.
import { z } from 'zod';
import type { Db } from '../../db.js';
import { claimNext, enqueueJob, ensureJobType, failJob, finishJob, jobLog, leaseHeartbeat, PermanentJobError, type ClaimedJob, type EnqueueOpts } from './queue.js';
import { withJobStamp } from './context.js';

/** What every registered job receives; `deps` is whatever the runner was given (the worker passes its WorkerDeps). */
export interface JobContext<D = unknown> {
  db: Db; deps: D; job: ClaimedJob;
  log: (level: 'info' | 'warn' | 'error', message: string) => Promise<void>;
}
export interface JobDef<S extends z.ZodTypeAny, D = unknown> {
  type: string; label: string; queue?: string; dataset?: string | null; class?: 'A' | 'B' | 'C';
  /** Admin area whose roles may see the type in the automation centre (auth.ts AREAS); default 'automation'. */
  area?: string;
  payload: S; leaseMinutes?: number; maxAttempts?: number; priority?: number;
  /**
   * 'owner': the job belongs to a run that enqueues and works its own jobs (the monthly Register refresh, the Incident
   * Map check: M4.5/M4.6); the shared "queue" worker job leaves it alone. Default 'queue'.
   */
  runBy?: 'queue' | 'owner';
  /** Minutes before a failed attempt is tried again (default: the queue's backoff, 5, 20, 80 … minutes). */
  retryBackoffMinutes?: number;
  idempotencyKey?: (p: z.infer<S>) => string | null;
  concurrencyKey?: (p: z.infer<S>) => string | null;
  run: (ctx: JobContext<D>, payload: z.infer<S>) => Promise<Record<string, unknown> | void>;
}
export interface RegisteredJob<S extends z.ZodTypeAny, D = unknown> extends JobDef<S, D> {
  enqueue: (db: Db, payload: z.infer<S>, o?: Omit<EnqueueOpts, 'type' | 'payload'>) => Promise<{ id: number | null; created: boolean; status: string | null }>;
}

const REGISTRY = new Map<string, RegisteredJob<any, any>>();
const ensured = new WeakMap<Db, Set<string>>();
const ensure = async (db: Db, d: JobDef<any, any>) => {
  let s = ensured.get(db);
  if (!s) ensured.set(db, (s = new Set()));
  if (s.has(d.type)) return;
  await ensureJobType(db, { type: d.type, queue: d.queue, dataset: d.dataset, label: d.label, class: d.class, leaseMinutes: d.leaseMinutes, maxAttempts: d.maxAttempts, origin: 'registry' });
  s.add(d.type);
};

export function defineJob<S extends z.ZodTypeAny, D = unknown>(def: JobDef<S, D>): RegisteredJob<S, D> {
  if (!/^[a-z][a-z0-9_]{1,60}$/.test(def.type)) throw new Error(`job type "${def.type}": lower case letters, digits and _ only`);
  if (REGISTRY.has(def.type) && REGISTRY.get(def.type)!.run !== def.run) throw new Error(`job type "${def.type}" is registered twice`);
  const reg: RegisteredJob<S, D> = {
    ...def,
    enqueue: async (db, payload, o = {}) => {
      const p = def.payload.parse(payload);
      await ensure(db, def);
      return enqueueJob(db, { priority: def.priority, ...o, type: def.type, payload: p,
        idempotencyKey: o.idempotencyKey !== undefined ? o.idempotencyKey : def.idempotencyKey?.(p) ?? null,
        concurrencyKey: o.concurrencyKey !== undefined ? o.concurrencyKey : def.concurrencyKey?.(p) ?? null });
    },
  };
  REGISTRY.set(def.type, reg);
  return reg;
}

export const registeredJobs = () => [...REGISTRY.values()];
/** Writes every registered type to job_types (the worker does this at start; enqueue does it on first use). */
export async function ensureRegisteredTypes(db: Db) { for (const d of REGISTRY.values()) await ensure(db, d); }

/** Runs one claimed job: payload checked, lease kept alive, outcome recorded. */
export async function runClaimed<D>(db: Db, deps: D, job: ClaimedJob): Promise<{ ok: boolean; stats?: unknown; error?: string; outcome?: 'retry' | 'dead' | null }> {
  const def = REGISTRY.get(job.type);
  const hb = leaseHeartbeat(db, job);
  try {
    if (!def) throw new PermanentJobError(`no handler registered for job type ${job.type}`, 'bug');
    const parsed = def.payload.safeParse(job.payload);
    if (!parsed.success) throw new PermanentJobError(`invalid payload: ${parsed.error.issues.map((i: { message: string }) => i.message).join('; ')}`, 'validation');
    // The run stamp: rows the job creates carry its run and its id (modules/jobs/context.ts).
    const stats = (await withJobStamp(job, () => def.run({ db, deps, job, log: (l, m) => jobLog(db, job.id, l, m) }, parsed.data))) ?? {};
    await hb.stop();
    await finishJob(db, job, stats);
    return { ok: true, stats };
  } catch (e) {
    await hb.stop();
    const outcome = await failJob(db, job, e, { backoffMinutes: def?.retryBackoffMinutes });
    return { ok: false, error: (e as Error).message, outcome };
  }
}

/** Work the registered job types for up to `minutes` (or `maxJobs`). One failing job never stops the others. */
export async function runRegisteredQueue<D>(db: Db, deps: D, o: { minutes?: number; maxJobs?: number; types?: string[] } = {}) {
  await ensureRegisteredTypes(db);
  const types = o.types ?? [...REGISTRY.values()].filter((d) => d.runBy !== 'owner').map((d) => d.type);
  const until = Date.now() + (o.minutes ?? 4) * 60_000;
  const done: Record<string, number> = {}, failed: Record<string, number> = {};
  let n = 0;
  while (Date.now() < until && n < (o.maxJobs ?? 200)) {
    const job = await claimNext(db, types);
    if (!job) break;
    n++;
    const r = await runClaimed(db, deps, job);
    const bucket = r.ok ? done : failed;
    bucket[job.type] = (bucket[job.type] ?? 0) + 1;
  }
  return { jobs: n, done, failed };
}

/**
 * A run that owns its jobs (M4.5/M4.6) works them itself, one after the other, until none of them is due: only jobs of
 * `types` whose payload contains `payload` (the run's key) are claimed. A retried attempt (retryBackoffMinutes 0) is
 * claimed again at once; a job in the dead letter stays there. Returns the jobs it ran.
 */
export async function runOwnJobs<D>(db: Db, deps: D, types: string[], payload: Record<string, unknown>, o: { maxJobs?: number } = {}) {
  await ensureRegisteredTypes(db);
  const ran: { id: number; type: string; ok: boolean; outcome?: 'retry' | 'dead' | null }[] = [];
  while (ran.length < (o.maxJobs ?? 5000)) {
    const job = await claimNext(db, types, { payload });
    if (!job) break;
    const r = await runClaimed(db, deps, job);
    ran.push({ id: job.id, type: job.type, ok: r.ok, outcome: r.outcome });
  }
  return ran;
}
