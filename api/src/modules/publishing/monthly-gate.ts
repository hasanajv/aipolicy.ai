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
  // S2 (migration 367): every ledger row carries its own run stamp.
  'law-text-versions': { table: 'lpm_cell_versions', id: 'id::text', origin: 'NULL::text' },
  // S3 (migration 369): the item is the delivery record. A monthly change of a record that is already published is a
  // candidate sd_delivery_versions row with its own run stamp; the database trigger gates it under the record's id.
  'state-duties': { table: 'sd_delivery', id: 'id::text', origin: 'sd_gate_origin(origin)' },
};
const tableOf = (dataset: string) => GATE_TABLES[dataset] ?? { table: 'obs_records', id: 'id', origin: 'origin', dataset };
/**
 * Targets whose items live in more than one table, told apart by the form of the item id (the ids the publish triggers
 * pass to aip_gate_assert): a duty on the state 'SD-<law>-<nnn>' (sd_duties; its ledger rows are gated under the duty's
 * id), a link between two laws 'link:<id>' (lpm_law_links, migration 372).
 */
const GATE_ALT_TABLES: Record<string, { match: RegExp; table: string; id: string; origin: string; key: (item: string) => string }[]> = {
  'state-duties': [{ match: /^SD-/, table: 'sd_duties', id: 'id', origin: 'NULL::text', key: (i) => i }],
  'law-text-versions': [{ match: /^link:\d+$/, table: 'lpm_law_links', id: `'link:' || id`, origin: 'NULL::text', key: (i) => i.slice(5) }],
};
const tableFor = (dataset: string, itemId: string) => {
  const alt = GATE_ALT_TABLES[dataset]?.find((a) => a.match.test(itemId));
  return alt ? { table: alt.table, id: alt.id, origin: alt.origin, key: alt.key(itemId), dataset: undefined as string | undefined } : { ...tableOf(dataset), key: itemId };
};
/** The publication paths the gate covers (test/gate-by-stamp.test.ts checks each one and greps for other writers). */
export const PUBLISH_PATHS = [
  { table: 'obs_records', column: 'state', value: 'published', fn: 'modules/observatory/store.ts publishRecord / publishByOwnerDecision', trigger: 'obs_records_run_gate' },
  { table: 'gov_observations', column: 'review_state', value: 'confirmed', fn: 'modules/datasets/governance-implementation/store.ts decideObservation', trigger: 'gov_observations_run_gate' },
  { table: 'lpm_cells', column: 'state', value: 'published', fn: 'modules/datasets/law-provisions/store.ts decideCells', trigger: 'lpm_cells_run_gate' },
  { table: 'lpm_threshold_values', column: 'state', value: 'published', fn: 'modules/datasets/law-provisions/thresholds.ts decideThresholdValues', trigger: 'lpm_threshold_values_run_gate' },
  { table: 'lpm_cell_versions', column: 'state', value: 'published', fn: 'modules/datasets/law-provisions/versions.ts publishVersion', trigger: 'lpm_cell_versions_guard' },
  { table: 'lpm_law_links', column: 'state', value: 'published', fn: 'modules/datasets/law-provisions/versions.ts (law links)', trigger: 'lpm_law_links_guard' },
  { table: 'sd_duties', column: 'state', value: 'published', fn: 'modules/datasets/state-duties/store.ts decideDuties', trigger: 'sd_duties_guard' },
  { table: 'sd_duty_versions', column: 'state', value: 'published', fn: 'modules/datasets/state-duties/store.ts publishDutyVersion', trigger: 'sd_duty_versions_guard' },
  { table: 'sd_delivery', column: 'state', value: 'published', fn: 'modules/datasets/state-duties/delivery.ts decideDelivery', trigger: 'sd_delivery_guard' },
  { table: 'sd_delivery_versions', column: 'state', value: 'published', fn: 'modules/datasets/state-duties/delivery.ts publishDeliveryVersion', trigger: 'sd_delivery_versions_guard' },
  { table: 'intel_proposals', column: 'status', value: 'approved', fn: 'intel/records.ts applyProposal (publish)', trigger: null },
] as const;

/**
 * The gate's verdict for one item, BY ITS RUN STAMP (never by time): the run it waits for, 'stamp_missing', or null when
 * it may be published. The rule itself is SQL (aip_gate_verdict, migration 358), shared with the publish triggers.
 */
export async function gateVerdict(db: Db, dataset: string, itemId: string | number): Promise<{ run: number } | { stampMissing: true } | null> {
  if (!(GATED_DATASETS as readonly string[]).includes(dataset)) return null;
  const t = tableFor(dataset, String(itemId));
  const r = (await db.query<{ v: string | null }>(`SELECT aip_gate_verdict($1, x.run_id, ${t.id}, ${t.origin}, x.created_at) AS v FROM ${t.table} x WHERE x.id::text = $2::text`, [dataset, t.key])).rows[0];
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
  // grouped by the table each id lives in (one target may keep items in more than one table: GATE_ALT_TABLES)
  const groups = new Map<string, { t: ReturnType<typeof tableFor>; keys: string[] }>();
  for (const id of itemIds.map(String)) {
    const t = tableFor(dataset, id);
    const g = groups.get(t.table) ?? { t, keys: [] };
    g.keys.push(t.key);
    groups.set(t.table, g);
  }
  let n = 0;
  for (const { t, keys } of groups.values()) {
    const r = await db.query<{ id: string }>(`UPDATE ${t.table} SET run_id = $1 WHERE id::text = ANY($2::text[]) AND run_id IS NULL ${t.dataset ? 'AND dataset = $3' : ''} RETURNING id::text AS id`,
      t.dataset ? [runId, keys, t.dataset] : [runId, keys]);
    n += r.rows.length;
  }
  return n;
}
