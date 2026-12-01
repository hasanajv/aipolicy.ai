// The owner's approval of a monthly update, per database (migration 258; docs/MONTHLY-UPDATE.md §4c).
//
// An item that a monthly run brought in (stamped with the run at creation, migration 358 — no longer "created while the
// run was open") can be published only after the owner has approved that database for that run. The publication functions of the gated databases call `monthlyGate` and refuse
// with the run's number while the approval is missing: observatory/store.ts publishRecord, governance-implementation
// store.ts decideObservation (confirm), intel/records.ts applyProposal (publish). Reads mu_runs and mu_dataset_approvals
// in SQL only (rule R4).
import type { Db } from '../../db.js';
import { GATED_TARGET_IDS } from '../targets/registry.js';

/** The databases whose run items pass through the gate: derived from the Target Registry (modules/targets/registry.ts). */
export const GATED_DATASETS = GATED_TARGET_IDS;

export class MonthlyApprovalRequired extends Error {
  readonly code = 'monthly_approval_required';
  constructor(public readonly runId: number, public readonly dataset: string) {
    super(`This item came in with monthly update #${runId}. It can be published once the owner has approved the changes of this database for that update (Settings → Monthly update).`);
  }
}
/** A collected item without its run stamp, after the target's first release (fail closed; migration 358). */
export class RunStampMissing extends Error {
  readonly code = 'run_stamp_missing';
  constructor(public readonly dataset: string, public readonly itemId: string) {
    super('This item was collected outside a monthly update and carries no run stamp. Adopt it into an update so that the owner approves it with that update.');
  }
}

/** SQL: a run concerns `$1` (a run started for some databases only carries options.datasets; migration 264). */
export const RUN_COVERS_SQL = `(r.options->'datasets' IS NULL OR jsonb_typeof(r.options->'datasets') <> 'array' OR (r.options->'datasets') @> to_jsonb($1::text))`;

/** Where each gated target keeps its items: table, id column, and the columns the gate reads (migration 358). */
export const GATE_TABLES: Record<string, { table: string; id: string; origin: string; dataset?: string }> = {
  'law-and-standards': { table: 'intel_proposals', id: 'id::text', origin: 'origin' },
  'governance-implementation': { table: 'gov_observations', id: 'id::text', origin: 'origin' },
  'law-provision-matrix': { table: 'lpm_cells', id: 'id::text', origin: 'NULL::text' },
  'law-thresholds': { table: 'lpm_threshold_values', id: 'id::text', origin: 'origin' },
};
const tableOf = (dataset: string) => GATE_TABLES[dataset] ?? { table: 'obs_records', id: 'id', origin: 'origin', dataset };
/** The publication paths the gate covers (test/gate-by-stamp.test.ts checks each one and greps for other writers). */
export const PUBLISH_PATHS = [
  { table: 'obs_records', column: 'state', value: 'published', fn: 'modules/observatory/store.ts publishRecord / publishByOwnerDecision', trigger: 'obs_records_run_gate' },
  { table: 'gov_observations', column: 'review_state', value: 'confirmed', fn: 'modules/datasets/governance-implementation/store.ts decideObservation', trigger: 'gov_observations_run_gate' },
  { table: 'lpm_cells', column: 'state', value: 'published', fn: 'modules/datasets/law-provisions/store.ts decideCells', trigger: 'lpm_cells_run_gate' },
  { table: 'lpm_threshold_values', column: 'state', value: 'published', fn: 'modules/datasets/law-provisions/thresholds.ts decideThresholdValues', trigger: 'lpm_threshold_values_run_gate' },
  { table: 'intel_proposals', column: 'status', value: 'approved', fn: 'intel/records.ts applyProposal (publish)', trigger: null },
] as const;

/**
 * The gate's verdict for one item, BY ITS RUN STAMP (never by time): the run it waits for, 'stamp_missing', or null when
 * it may be published. The rule itself is SQL (aip_gate_verdict, migration 358), shared with the publish triggers.
 */
export async function gateVerdict(db: Db, dataset: string, itemId: string | number): Promise<{ run: number } | { stampMissing: true } | null> {
  if (!(GATED_DATASETS as readonly string[]).includes(dataset)) return null;
  const t = tableOf(dataset);
  const r = (await db.query<{ v: string | null }>(`SELECT aip_gate_verdict($1, x.run_id, ${t.id}, ${t.origin}, x.created_at) AS v FROM ${t.table} x WHERE x.id::text = $2::text`, [dataset, String(itemId)])).rows[0];
  if (!r?.v) return null;
  return r.v === 'stamp_missing' ? { stampMissing: true } : { run: Number(r.v.slice(4)) };
}

/** The run an item waits for (its stamp), or null. Kept for callers that only need the run. */
export async function pendingMonthlyApproval(db: Db, dataset: string, itemId: string | number): Promise<number | null> {
  const v = await gateVerdict(db, dataset, itemId);
  return v && 'run' in v ? v.run : null;
}

/** Throws MonthlyApprovalRequired (or RunStampMissing) when the item may not be published yet. */
export async function monthlyGate(db: Db, dataset: string, itemId: string | number) {
  const v = await gateVerdict(db, dataset, itemId);
  if (!v) return;
  if ('run' in v) throw new MonthlyApprovalRequired(v.run, dataset);
  throw new RunStampMissing(dataset, String(itemId));
}

/**
 * Adopts collected items without a run stamp into a run (a person's decision): they then wait for the owner's approval of
 * that run like everything it brought in. Only NULL → run (the stamp never changes once set).
 */
export async function adoptIntoRun(db: Db, dataset: string, itemIds: (string | number)[], runId: number): Promise<number> {
  const t = tableOf(dataset);
  const r = await db.query<{ id: string }>(`UPDATE ${t.table} SET run_id = $1 WHERE id::text = ANY($2::text[]) AND run_id IS NULL ${t.dataset ? 'AND dataset = $3' : ''} RETURNING id::text AS id`,
    t.dataset ? [runId, itemIds.map(String), t.dataset] : [runId, itemIds.map(String)]);
  return r.rows.length;
}
