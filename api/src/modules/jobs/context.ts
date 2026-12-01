// The run stamp (technical backbone review of 1 Dec 2026, §2.3; record contract E15). Every row a collector creates
// carries the monthly run (run_id) and the queue job (collector_job_id) that created it, set at creation and never
// changed. The job runner (modules/jobs/registry.ts runClaimed) opens this context around each job; a monthly-run step
// opens it with its run. Writers read it with jobStamp(). Outside a job both are null (a person's entry, a CLI import).
import { AsyncLocalStorage } from 'node:async_hooks';

export interface JobStamp { runId: number | null; jobId: number | null }
const store = new AsyncLocalStorage<JobStamp>();

/** The run of a job: its payload's monthly_update (tagged sub-jobs), a step's run_id, or the ":run-<id>" suffix of its idempotency key. */
export function runOfJob(job: { type: string; payload?: any; idempotency_key?: string | null }): number | null {
  const p = job.payload ?? {};
  const n = Number(p.monthly_update ?? (job.type === 'monthly_update_step' ? p.run_id : NaN));
  if (Number.isInteger(n) && n > 0) return n;
  const m = /:run-(\d+)$/.exec(job.idempotency_key ?? '');
  return m ? Number(m[1]) : null;
}
/** Runs `fn` with the stamp of `job` (an inner job inherits the outer run when it carries none itself). */
export function withJobStamp<T>(job: { id: number; type: string; payload?: any; idempotency_key?: string | null }, fn: () => Promise<T>): Promise<T> {
  const outer = store.getStore();
  return store.run({ runId: runOfJob(job) ?? outer?.runId ?? null, jobId: job.id }, fn);
}
/** The stamp to write on a row created now. */
export const jobStamp = (): JobStamp => store.getStore() ?? { runId: null, jobId: null };
