// The owner's approval of a monthly update, per database (migration 258; docs/MONTHLY-UPDATE.md §4c).
//
// An item that a monthly run brought in (created while the run was open) can be published only after the owner has
// approved that database for that run. The publication functions of the gated databases call `monthlyGate` and refuse
// with the run's number while the approval is missing: observatory/store.ts publishRecord, governance-implementation
// store.ts decideObservation (confirm), intel/records.ts applyProposal (publish). Reads mu_runs and mu_dataset_approvals
// in SQL only (rule R4).
import type { Db } from '../../db.js';

/** The databases whose run items pass through the gate (the others publish nothing a run brought in by themselves). */
export const GATED_DATASETS = ['law-and-standards', 'enforcement', 'impact-assessments', 'evaluations', 'standards-implementation', 'accountability', 'governance-implementation',
  'ai-models', 'research-publications', 'observatory-developments', 'safety-commitments', 'safety-frameworks', 'strategic-measures',
  'ai-risk-register', 'ai-security-incidents', 'ai-risk-assessments', 'socioeconomic-evidence', 'socioeconomic-indicators', 'public-opinion-ai'] as const;   // aipolicy 2.0 Phase 3: the observatories' record datasets (docs/OBSERVATORIES.md §7)

export class MonthlyApprovalRequired extends Error {
  readonly code = 'monthly_approval_required';
  constructor(public readonly runId: number, public readonly dataset: string) {
    super(`This item came in with monthly update #${runId}. It can be published once the owner has approved the changes of this database for that update (Settings → Monthly update).`);
  }
}

/** SQL: a run concerns `$1` (a run started for some databases only carries options.datasets; migration 264). */
export const RUN_COVERS_SQL = `(r.options->'datasets' IS NULL OR jsonb_typeof(r.options->'datasets') <> 'array' OR (r.options->'datasets') @> to_jsonb($1::text))`;

/**
 * The run that brought in an item created at `createdAt`, when the owner has approved neither `dataset` for it nor this
 * item (`itemId`, migration 264); else null. A run started for other databases only does not hold the item.
 */
export async function pendingMonthlyApproval(db: Db, dataset: string, createdAt: Date | string | null | undefined, itemId?: string | number | null): Promise<number | null> {
  if (!createdAt || !(GATED_DATASETS as readonly string[]).includes(dataset)) return null;
  if (!(await db.query<{ t: string | null }>(`SELECT to_regclass('mu_dataset_approvals')::text AS t`)).rows[0]?.t) return null;
  const r = (await db.query<{ id: number }>(`SELECT r.id::int AS id FROM mu_runs r
      WHERE r.requested_at <= $2::timestamptz AND (r.finished_at IS NULL OR r.finished_at >= $2::timestamptz) AND ${RUN_COVERS_SQL}
        AND NOT EXISTS (SELECT 1 FROM mu_dataset_approvals a WHERE a.run_id = r.id AND a.dataset = $1 AND a.decision = 'approved')
        AND NOT ($3::text IS NOT NULL AND EXISTS (SELECT 1 FROM mu_item_approvals i WHERE i.run_id = r.id AND i.dataset = $1 AND i.item_id = $3::text AND i.decision = 'approved'))
      ORDER BY r.requested_at DESC LIMIT 1`, [dataset, createdAt instanceof Date ? createdAt.toISOString() : createdAt, itemId == null ? null : String(itemId)])).rows[0];
  return r?.id ?? null;
}

/** Throws MonthlyApprovalRequired when the item waits for the owner's approval of its database (or of itself). */
export async function monthlyGate(db: Db, dataset: string, createdAt: Date | string | null | undefined, itemId?: string | number | null) {
  const run = await pendingMonthlyApproval(db, dataset, createdAt, itemId);
  if (run != null) throw new MonthlyApprovalRequired(run, dataset);
}
