// The AI window of the monthly cycle (aipolicy 2.0 Phase 4, WP4.2; docs/AUTOMATION.md §1, §3).
//
// Mode-B AI tasks (ai_tasks.mode = 'B': extraction, verification, analysis summaries, the newsletter) run ONLY while a
// cycle has its AI window open (mb_cycles.ai_state = 'open'). The AI gateway (ai/llm.ts) asks `modeBRefusal` before it
// contacts a provider; between cycles every mode-B request is refused, so no agent can keep working on its own.
//
// The cycle's ONE budget reservation ("the hold") is an ai_ledger_entries row in state 'held' (migration 296), reserved
// through ai/budget.ts reserve() at the cycle's start (so the cap, the share, the thresholds and the global switches all
// apply) and kept in the operational counters as `reserved`. A mode-B request of the monthly_update workflow made inside
// the window moves its estimate OUT of the hold just before its own reservation (`drawFromHold`): the counters are
// unchanged by the move, the hold shrinks, and when the hold is used up the request is refused. Whatever is left is
// released at the cycle's shutdown (`releaseHold`). A 'held' entry is never expired by the single-request rule.
//
// SQL only (module rule R4); the budget module is the shared ledger.
import type { Db } from '../../db.js';
import { reserve, routeOf, type Reservation } from '../../ai/budget.js';
import type { AiTask } from '../../ai/tasks.js';
import type { AiLimits } from '../../ai/limits.js';

export interface CycleWindow { id: number; kind: string; scope: { datasets?: string[]; agents?: string[] }; current_stage: string | null; hold_entry_id: number | null }

/** The cycle whose AI window is open now, or null (also when the table does not exist yet). */
export async function openWindow(db: Db): Promise<CycleWindow | null> {
  const r = (await db.query<any>(`SELECT id::int AS id, kind, scope, current_stage, hold_entry_id::int AS hold_entry_id FROM mb_cycles WHERE status = 'running' AND ai_state = 'open' ORDER BY id LIMIT 1`)
    .catch(() => ({ rows: [] as any[] }))).rows[0];
  return r ? { ...r, scope: r.scope ?? {} } : null;
}

/** Why a task may not run now (null: it may). Only mode-B tasks are concerned; A, C and manual tasks pass untouched. */
export async function modeBRefusal(db: Db, task: Pick<AiTask, 'task' | 'mode' | 'agent'> | null): Promise<string | null> {
  if (!task || task.mode !== 'B') return null;
  const w = await openWindow(db);
  if (!w) return `The AI task ${task.task} belongs to the monthly cycle (mode B) and runs only while a cycle has its AI window open; no cycle is open, so no AI call was made`;
  const agents = w.scope.agents;
  if (w.kind === 'interim' && Array.isArray(agents) && !agents.includes(task.agent ?? '')) return `The open interim cycle #${w.id} admits only the agents ${agents.join(', ')}; ${task.task} (${task.agent ?? 'no agent'}) is not one, so no AI call was made`;
  return null;
}

/** Workflows whose requests draw from the hold (the monthly cycle's share). The newsletter has its own share. */
export const HOLD_WORKFLOWS = new Set(['monthly_update']);

/**
 * Reserve the cycle's hold of `usd` on the operational ledger (share monthlyCycle). Throws BudgetRefused (with the
 * ledger's reason) when it does not fit: the caller postpones the AI stages.
 */
export async function reserveHold(db: Db, o: { cycleId: number; usd: number; limits: AiLimits }): Promise<{ entryId: number; usd: number }> {
  const route = { ...routeOf('monthly_cycle.hold', null), workflow: 'monthly_update', agent: 'monthly_cycle', pillar: null };
  const res: Reservation = await reserve(db, { route, provider: 'none', model: null, estimateUsd: o.usd, ref: `cycle:${o.cycleId}`, limits: { ...o.limits, maxConcurrent: Math.max(o.limits.maxConcurrent, 1) + 1 } });
  // A hold is not a request in flight: give the concurrency slot back and mark the entry as the cycle's hold.
  await db.transaction(async (tx) => {
    await tx.query(`UPDATE ai_ledger_entries SET state = 'held', cycle_id = $2, cycle_stage = 'initiation' WHERE id = $1`, [res.id, o.cycleId]);
    await tx.query(`UPDATE ai_budget_counters SET in_flight = GREATEST(0, in_flight - 1), requests = GREATEST(0, requests - 1), updated_at = now()
      WHERE ledger = 'operational' AND period = $1 AND scope IN ('global', 'share:monthlyCycle')`, [res.period]);
  });
  return { entryId: res.id, usd: res.reservedUsd };
}

const COUNTERS = `UPDATE ai_budget_counters SET reserved_usd = GREATEST(0, reserved_usd + $2::numeric), updated_at = now() WHERE ledger = 'operational' AND period = $1 AND scope IN ('global', 'share:monthlyCycle')`;

/** Move `usd` out of the open cycle's hold (just before the request's own reservation). False: the hold cannot cover it. */
export async function drawFromHold(db: Db, holdEntryId: number, usd: number): Promise<{ ok: boolean; left: number }> {
  return db.transaction(async (tx) => {
    const r = (await tx.query<{ period: string; left: string }>(`UPDATE ai_ledger_entries SET reserved_usd = reserved_usd - $2::numeric WHERE id = $1 AND state = 'held' AND reserved_usd >= $2::numeric
      RETURNING period, reserved_usd AS left`, [holdEntryId, usd])).rows[0];
    if (!r) {
      const cur = (await tx.query<{ left: string }>(`SELECT reserved_usd AS left FROM ai_ledger_entries WHERE id = $1 AND state = 'held'`, [holdEntryId])).rows[0];
      return { ok: false, left: Number(cur?.left ?? 0) };
    }
    await tx.query(COUNTERS, [r.period, -usd]);
    return { ok: true, left: Number(r.left) };
  });
}

/** Put `usd` back into the hold (the request's own reservation was refused). No-op once the hold is released. */
export async function returnToHold(db: Db, holdEntryId: number, usd: number) {
  await db.transaction(async (tx) => {
    const r = (await tx.query<{ period: string }>(`UPDATE ai_ledger_entries SET reserved_usd = reserved_usd + $2::numeric WHERE id = $1 AND state = 'held' RETURNING period`, [holdEntryId, usd])).rows[0];
    if (r) await tx.query(COUNTERS, [r.period, usd]);
  });
}

/** Release what is left of the hold (shutdown or cancellation). Returns the amount released (0 when already released). */
export async function releaseHold(db: Db, holdEntryId: number | null): Promise<number> {
  if (!holdEntryId) return 0;
  return db.transaction(async (tx) => {
    const e = (await tx.query<{ period: string; usd: string }>(`UPDATE ai_ledger_entries SET state = 'released', actual_usd = 0, settled_at = now()
      WHERE id = $1 AND state = 'held' RETURNING period, reserved_usd AS usd`, [holdEntryId])).rows[0];
    if (!e) return 0;
    await tx.query(COUNTERS, [e.period, -Number(e.usd)]);
    return Number(e.usd);
  });
}

/** Attribute a request's ledger entry to the open cycle and its current stage (costs per stage in the report). */
export async function tagEntry(db: Db, entryId: number, w: CycleWindow) {
  await db.query(`UPDATE ai_ledger_entries SET cycle_id = $2, cycle_stage = $3 WHERE id = $1`, [entryId, w.id, w.current_stage]).catch(() => {});
}
