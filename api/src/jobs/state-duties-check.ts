// Duties on the state (S3): the monthly check (docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md §3.5), package P8.
// The step is in the monthly plan and its job type is registered (the Target Registry names it). The signatures below
// are the contract with monthly-update.ts.
//
// The step — one unit at a time, every TRACKED unit that is not done and whose duty is due within 60 days or passed:
//   for each active search place of the unit: fetch through the shared fetcher, look for the place's terms BY PROGRAM
//   (no AI: this runs with AI off), write one sd_searches row; then, always as a CANDIDATE for a person:
//     a passage matched                               → a lead (result 'possible_notice'); no status is proposed;
//     every required place read, nothing matched      → a candidate "no official notice found as of [today]";
//     a required place unreachable                    → no candidate; a review note.
//   A deadline passing changes nothing by itself.
import { z } from 'zod';
import type { Db } from '../db.js';
import type { Fetcher } from '../core/http.js';
import { defineJob } from '../modules/jobs/registry.js';
import { PermanentJobError } from '../modules/jobs/queue.js';
import { checkUnit, unitsToCheck, type UnitOutcome } from '../modules/datasets/state-duties/check.js';

export const STATE_DUTIES_STEP = 'state-duties-check';
export const STATE_DUTIES_TARGET = 'state-duties';

/** One unit of one duty. The job the Target Registry names for `state-duties` (collector.jobTypes). It works inside the
 *  monthly run that is running (its searches and candidates carry that run's stamp); outside a run it refuses. */
export const STATE_DUTIES_CHECK_UNIT = defineJob<z.ZodObject<{ duty_id: z.ZodString; unit_code: z.ZodString; period: z.ZodOptional<z.ZodString> }>, { fetcher?: Fetcher }>({
  type: 'state_duties_check_unit', label: 'Duties on the state: read the declared official places of one unit for a notice of delivery (candidates only; no AI; monthly cycle)',
  queue: 'collect', dataset: null, area: 'hub', class: 'A',
  payload: z.object({ duty_id: z.string().min(1).max(80), unit_code: z.string().min(1).max(12), period: z.string().max(10).optional() }), leaseMinutes: 20, maxAttempts: 3, priority: 7,
  idempotencyKey: (p) => `state-duties-check:${p.duty_id}:${p.unit_code}:${p.period ?? 'once'}:${new Date().toISOString().slice(0, 7)}`,
  concurrencyKey: (p) => `state-duties:${p.duty_id}:${p.unit_code}`,
  run: async (ctx, p) => {
    const run = (await ctx.db.query<{ id: number }>(`SELECT id::int AS id FROM mu_runs WHERE status = 'running' ORDER BY id DESC LIMIT 1`)).rows[0];
    if (!run) throw new PermanentJobError('The state-duties check runs inside a monthly update; no update is running.', 'validation');
    const x = (await ctx.db.query<{ id: string }>(`SELECT id::text AS id FROM sd_delivery WHERE duty_id = $1 AND unit_code = $2 AND period = $3 AND state = 'published'`, [p.duty_id, p.unit_code, p.period ?? 'once'])).rows[0];
    if (!x) throw new PermanentJobError('No published delivery record for this duty, unit and period.', 'validation');
    const out = await checkUnit(ctx.db, x.id, { runId: run.id, collectorJobId: Number(ctx.job.id) || null, fetcher: ctx.deps.fetcher ?? fetch, now: new Date() });
    return { outcome: out.kind, delivery_id: x.id };
  },
});

export interface StateDutiesCheckDeps { db: Db; /** the monthly run the searches and candidates are stamped with */ runId: number; fetcher?: Fetcher; now: Date;
  /** past the step's waiting deadline: return what is done */ final: boolean; /** work until this time (ms since epoch) */ until: number }
/** Same shape as StepResult of jobs/monthly-update.ts. `done: false` asks the cycle to call the step again. */
export interface StateDutiesCheckResult { done: boolean; summary: string; counts?: Record<string, number>; notes?: string[]; errors?: string[]; raw?: unknown; recheckMinutes?: number }

/**
 * Step state-duties-check. Works the units one by one until `until`; a unit with a search of this run is done (so a
 * resumed step continues where it stopped). The counts are read back from the run's own rows.
 */
export async function runStateDutiesCheck(d: StateDutiesCheckDeps): Promise<StateDutiesCheckResult> {
  const units = await unitsToCheck(d.db, { now: d.now });
  const seen = new Set((await d.db.query<{ id: string }>(`SELECT DISTINCT delivery_id::text AS id FROM sd_searches WHERE run_id = $1`, [d.runId])).rows.map((r) => r.id));
  const todo = units.filter((u) => !seen.has(u.delivery_id));
  const errors: string[] = [], outcomes: UnitOutcome[] = [];
  let left = todo.length;
  for (const u of todo) {
    if (Date.now() >= d.until && !d.final) break;
    try { outcomes.push(await checkUnit(d.db, u.delivery_id, { runId: d.runId, fetcher: d.fetcher ?? fetch, now: d.now })); }
    catch (e) { errors.push(`${u.duty_id} ${u.unit_code}: ${(e as Error).message}`.slice(0, 300)); }
    left--;
    if (d.final && Date.now() >= d.until + 60_000) break;
  }
  const c = (await d.db.query<Record<string, number>>(`SELECT
      (SELECT count(DISTINCT delivery_id)::int FROM sd_searches WHERE run_id = $1) AS units_checked,
      (SELECT count(DISTINCT delivery_id)::int FROM sd_searches WHERE run_id = $1 AND result = 'possible_notice') AS leads,
      (SELECT count(*)::int FROM sd_delivery_versions WHERE run_id = $1 AND state = 'candidate' AND status = 'no_official_notice_found') AS as_of_renewals,
      (SELECT count(*)::int FROM sd_searches WHERE run_id = $1 AND result = 'unreachable') AS unreachable_places,
      (SELECT count(*)::int FROM sd_delivery_versions WHERE state = 'candidate') AS candidates_waiting`, [d.runId])).rows[0]!;
  const done = left <= 0 || d.final;
  return { done, summary: `${c.units_checked} unit(s) read in the declared official places (of ${units.length} due within 60 days or passed); ${c.leads} lead(s) for a person, ${c.as_of_renewals} "no official notice found" candidate(s), ${c.unreachable_places} place(s) unreachable. Nothing is published: a person approves every change.${done ? '' : ` ${left} unit(s) still to read.`}`,
    counts: { ...c, units_due: units.length, units_left: Math.max(0, left) }, errors: errors.length ? errors : undefined, raw: { outcomes: outcomes.map((o) => ({ kind: o.kind, delivery_id: o.delivery_id })) }, recheckMinutes: done ? undefined : 1 };
}
