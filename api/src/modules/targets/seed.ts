// Seeds aip_targets from the code registry and verifies it at every start-up (migrate.ts runs this after the migrations).
// Code-owned columns are brought up to date; `first_release_open` is state (owner decision of 1 Dec 2026) and is written
// only when the row is new. A row whose target left the registry is marked retired (never deleted).
// Verification: every registry target with `dsDataset` has a ds_datasets row and every ds_datasets row is a registry
// target. A mismatch stops a production start (NODE_ENV=production) and is a warning elsewhere.
import type { Db } from '../../db.js';
import { TARGETS, targetRows } from './registry.js';

export class TargetRegistryError extends Error { readonly code = 'target_registry_mismatch'; }

export async function seedTargets(db: Pick<Db, 'query'>) {
  if (!(await db.query<{ t: string | null }>(`SELECT to_regclass('aip_targets')::text AS t`)).rows[0]?.t) return { seeded: 0 };
  for (const r of targetRows()) {
    await db.query(`INSERT INTO aip_targets (id, kind, label, ds_dataset, record_tables, collector, run, gated, default_frequency, label_follows_schedule, sla_days, expected_items_per_run, min_precision, datasets, first_release_open, fail_closed)
      VALUES ($1,$2,$3,$4,$5::text[],$6::jsonb,$7,$8,$9,$10,$11,$12,$13,$14::text[],$15,$16)
      ON CONFLICT (id) DO UPDATE SET kind = EXCLUDED.kind, label = EXCLUDED.label, ds_dataset = EXCLUDED.ds_dataset, record_tables = EXCLUDED.record_tables, collector = EXCLUDED.collector,
        run = EXCLUDED.run, gated = EXCLUDED.gated, default_frequency = EXCLUDED.default_frequency, label_follows_schedule = EXCLUDED.label_follows_schedule, sla_days = EXCLUDED.sla_days,
        expected_items_per_run = EXCLUDED.expected_items_per_run, min_precision = EXCLUDED.min_precision, datasets = EXCLUDED.datasets, fail_closed = EXCLUDED.fail_closed, retired_at = NULL, seeded_at = now()
      WHERE (aip_targets.kind, aip_targets.label, aip_targets.ds_dataset, aip_targets.record_tables, aip_targets.collector, aip_targets.run, aip_targets.gated, aip_targets.default_frequency,
             aip_targets.label_follows_schedule, aip_targets.sla_days, aip_targets.expected_items_per_run, aip_targets.min_precision, aip_targets.datasets, aip_targets.fail_closed, aip_targets.retired_at)
        IS DISTINCT FROM (EXCLUDED.kind, EXCLUDED.label, EXCLUDED.ds_dataset, EXCLUDED.record_tables, EXCLUDED.collector, EXCLUDED.run, EXCLUDED.gated, EXCLUDED.default_frequency,
             EXCLUDED.label_follows_schedule, EXCLUDED.sla_days, EXCLUDED.expected_items_per_run, EXCLUDED.min_precision, EXCLUDED.datasets, EXCLUDED.fail_closed, NULL::timestamptz)`,
      [r.id, r.kind, r.label, r.ds_dataset, r.record_tables, JSON.stringify(r.collector), r.run, r.gated, r.default_frequency, r.label_follows_schedule, r.sla_days,
        r.expected_items_per_run, r.min_precision, r.datasets, r.first_release_open, r.fail_closed]);
  }
  await db.query(`UPDATE aip_targets SET retired_at = now() WHERE retired_at IS NULL AND NOT (id = ANY($1::text[]))`, [TARGETS.map((t) => t.id)]);
  return { seeded: TARGETS.length };
}

/** Registry ↔ ds_datasets, both ways. Empty when they agree. */
export async function verifyTargets(db: Pick<Db, 'query'>): Promise<string[]> {
  const ds = new Set((await db.query<{ id: string }>(`SELECT id FROM ds_datasets`)).rows.map((r) => r.id));
  const problems: string[] = [];
  for (const t of TARGETS) if (t.dsDataset && !ds.has(t.id)) problems.push(`registry target ${t.id} has no ds_datasets row`);
  const known = new Set(TARGETS.map((t) => t.id));
  for (const id of ds) if (!known.has(id)) problems.push(`ds_datasets row ${id} is not a registry target`);
  for (const t of TARGETS) if (!t.dsDataset && ds.has(t.id)) problems.push(`registry target ${t.id} says it has no ds_datasets row, but one exists`);
  return problems;
}

let warned = false;
export async function seedAndVerifyTargets(db: Pick<Db, 'query'>, env: NodeJS.ProcessEnv = process.env) {
  const r = await seedTargets(db);
  const problems = await verifyTargets(db);
  if (problems.length) {
    const msg = `Target Registry and ds_datasets disagree: ${problems.join('; ')} (api/src/modules/targets/registry.ts).`;
    if (env.NODE_ENV === 'production') throw new TargetRegistryError(msg);
    if (!warned) { warned = true; console.warn(`[targets] WARNING: ${msg}`); }
  }
  return { ...r, problems };
}

/**
 * Closes a target's first release (after it): from then on the AI-checked basis is refused by the database for every
 * item of the target (migration 359). Irreversible; written to the activity log.
 */
export async function closeFirstRelease(db: Db, targetId: string, by: { id?: string | null; name: string }, note?: string | null) {
  return db.transaction(async (tx) => {
    const r = (await tx.query<{ id: string }>(`UPDATE aip_targets SET first_release_open = false, first_release_closed_at = now(), first_release_closed_by = $2
      WHERE id = $1 AND first_release_open RETURNING id`, [targetId, by.name])).rows[0];
    if (r) await tx.query(`INSERT INTO admin_audit (actor_id, actor_name, action, target, detail) VALUES ($1,$2,'First release closed',$3,$4::jsonb)`,
      [by.id ?? null, by.name, targetId, JSON.stringify({ note: note ?? null })]);
    return { closed: !!r };
  });
}
