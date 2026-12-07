// The owner's approval of a monthly update, database by database (owner, 24 Nov 2026: "once monthly updates come, I
// should be able to approve the new changes for each database"; migration 258; docs/MONTHLY-UPDATE.md §4c).
//
// An item that a run brought in — created while the run was open — cannot be published until the owner (a Super
// Administrator) has approved its database for that run (modules/publishing/monthly-gate.ts, checked inside the
// publication functions). The owner decides per database, after the run has finished:
//   * approve: the decision is recorded first, then the run's items of that database go through the NORMAL publication
//     path as the owner's own approval — observatory submitRecord + publishRecord (the server checklist still blocks;
//     warnings are acknowledged by the approval), Governance decideObservation (confirm). An item the checklist refuses,
//     or one held by a source check, stays in review and is listed with the reason. Law & Standards: approving releases
//     the gate; each proposal is still decided in Verify (the brief's mandatory human review of legal instruments).
//   * decline: nothing is published; the items stay in review, and they stay unpublishable for that run until the owner
//     approves the database later.
// Databases outside the gate (Incident Map intake candidates become cases only through a person; the Algorithm Register's
// refresh is applied by hand; the Bias Registry collects nothing) are listed for information.
import type { Db } from '../db.js';
import '../modules/datasets/index.js';
import { observatory } from '../modules/observatory/registry.js';
import { moveRecord, publishRecord, submitRecord, ObservatoryError } from '../modules/observatory/store.js';
import { rejectProposal } from '../intel/records.js';
import { decideObservation } from '../modules/datasets/governance-implementation/store.js';
import { snapshotAll } from './dataset-snapshots.js';
import { countSeries } from '../modules/series/index.js';
import { monthlyIndex } from '../modules/accountability-index/edition.js';
import { GATED_DATASETS } from '../modules/publishing/monthly-gate.js';
/** The statuses of a finished run (migration 210). */
const TERMINAL_RUN = ['completed', 'partial', 'failed', 'cancelled'];

export interface Staff { id: string; name: string; role: string }
interface Window { id: number; status: string; from: string; to: string | null; scope: string[] | null }
const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);

async function windowOf(db: Db, runId: number): Promise<Window | null> {
  const r = (await db.query<any>(`SELECT id::int AS id, status, requested_at, finished_at, options FROM mu_runs WHERE id = $1`, [runId])).rows[0];
  return r ? { id: r.id, status: r.status, from: iso(r.requested_at)!, to: iso(r.finished_at), scope: Array.isArray(r.options?.datasets) ? r.options.datasets : null } : null;
}

/** SQL: the item ($id column) has no decision of its own for this run (migration 264). */

/** The run's items of one database that wait for a decision (ids), in a fixed order. Items the owner decided one by one are not listed. */
export async function runItems(db: Db, runId: number, dataset: string): Promise<string[]> {
  // By the run STAMP (migration 358), never by time: whatever the run created, in or out of the run's scope.
  const w = await windowOf(db, runId);
  if (!w) return [];
  const p = [dataset, runId];
  const ND = (col: string) => `NOT EXISTS (SELECT 1 FROM mu_item_approvals ia WHERE ia.run_id = $2 AND ia.dataset = $1 AND ia.item_id = ${col})`;
  if (dataset === 'governance-implementation')
    return (await db.query<{ id: string }>(`SELECT id::text AS id FROM gov_observations WHERE $1 = $1 AND run_id = $2 AND review_state = 'proposed' AND ${ND('id::text')} ORDER BY id`, p)).rows.map((r) => r.id);
  if (dataset === 'law-and-standards')
    return (await db.query<{ id: string }>(`SELECT id::text AS id FROM intel_proposals WHERE $1 = $1 AND run_id = $2 AND status IN ('pending','needs_research') AND ${ND('id::text')} ORDER BY created_at, id`, p)).rows.map((r) => r.id);
  if (dataset === 'law-provision-matrix')
    return (await db.query<{ id: string }>(`SELECT id::text AS id FROM lpm_cells WHERE $1 = $1 AND run_id = $2 AND state = 'candidate' AND ${ND('id::text')} ORDER BY id`, p)).rows.map((r) => r.id);
  if (dataset === 'law-thresholds')
    return (await db.query<{ id: string }>(`SELECT id::text AS id FROM lpm_threshold_values WHERE $1 = $1 AND run_id = $2 AND state = 'candidate' AND ${ND('id::text')} ORDER BY id`, p)).rows.map((r) => r.id);
  // S2 (migration 367): candidate answer versions the run brought in.
  if (dataset === 'law-text-versions')
    // and candidate links between two laws, as 'link:<id>' (their own item ids under the gate, migration 372)
    return (await db.query<{ id: string }>(`SELECT x.id FROM (SELECT id::text AS id, 0 AS o, id AS n FROM lpm_cell_versions WHERE run_id = $2 AND state = 'candidate'
        UNION ALL SELECT 'link:' || id, 1, id FROM lpm_law_links WHERE run_id = $2 AND state = 'candidate') x WHERE $1 = $1 AND ${ND('x.id')} ORDER BY x.o, x.n`, p)).rows.map((r) => r.id);
  // S3 (migration 369): delivery records the run created, and published records for which it wrote a candidate version;
  if (dataset === 'state-duties')
    // and duties the run brought in (a moved deadline: a candidate duty version), under the duty's id 'SD-…' (the id the
    // triggers of sd_duties and sd_duty_versions pass to the gate)
    return (await db.query<{ id: string }>(`SELECT x.id FROM (SELECT d.id::text AS id, 0 AS o, d.id::text AS k FROM sd_delivery d WHERE d.run_id = $2 AND d.state = 'candidate'
        UNION SELECT v.delivery_id::text, 0, v.delivery_id::text FROM sd_delivery_versions v WHERE v.run_id = $2 AND v.state = 'candidate'
        UNION SELECT s.id, 1, s.id FROM sd_duties s WHERE s.run_id = $2 AND s.state = 'candidate'
        UNION SELECT w.duty_id, 1, w.duty_id FROM sd_duty_versions w WHERE w.run_id = $2 AND w.state = 'candidate') x
      WHERE $1 = $1 AND ${ND('x.id')} ORDER BY x.o, lpad(x.k, 24, '0')`, p)).rows.map((r) => r.id);
  return (await db.query<{ id: string }>(`SELECT id FROM obs_records WHERE dataset = $1 AND run_id = $2 AND state IN ('candidate','in_review') AND ${ND('id')} ORDER BY id`, p)).rows.map((r) => r.id);
}
/** Datasets whose items are released by an approval but still decided one by one by a person in their own review. */
const RELEASE_ONLY = new Set(['law-and-standards', 'law-provision-matrix', 'law-thresholds', 'law-text-versions', 'state-duties']);

/** Per gated database: how many items the run brought in that wait, and the owner's decision if there is one. */
export async function approvalsOf(db: Db, runId: number) {
  const decisions = (await db.query<any>(`SELECT dataset, decision, staff_name, staff_role, note, outcome, decided_at FROM mu_dataset_approvals WHERE run_id = $1`, [runId])).rows;
  const w = await windowOf(db, runId);
  const out = [];
  for (const dataset of GATED_DATASETS) {
    const waiting = (await runItems(db, runId, dataset)).length;
    const d = decisions.find((x) => x.dataset === dataset);
    if (w?.scope && !w.scope.includes(dataset) && !waiting && !d) continue;   // out of scope and nothing stamped with this run
    out.push({ dataset, waiting, decision: d ? { ...d, decided_at: iso(d.decided_at) } : null,
      effect: dataset === 'law-and-standards' ? 'Approving lets the run\'s proposals be published; each is still decided in Verify.'
        : RELEASE_ONLY.has(dataset) ? 'Approving lets the run\'s items be published; each is still decided by a person in the Provision Matrix review.'
        : 'Approving publishes the run\'s items of this database that pass the publication checklist, as your approval; the rest stay in review.' });
  }
  return out;
}

export class ApprovalError extends Error { constructor(public code: string, public status: 400 | 403 | 404 | 409, message: string) { super(message); } }

/** The owner approves or declines one database's changes of one finished run. */
export async function decideDataset(db: Db, runId: number, dataset: string, decision: 'approve' | 'decline', staff: Staff, note: string | null,
  o: { registryPublicMin?: number; registryCellMin?: number } = {}) {
  if (staff.role !== 'super_admin') throw new ApprovalError('owner_only', 403, 'Only the owner (a Super Administrator) approves a monthly update per database.');
  if (!(GATED_DATASETS as readonly string[]).includes(dataset)) throw new ApprovalError('not_gated', 400, 'This database publishes nothing a run brings in by itself.');
  const w = await windowOf(db, runId);
  if (!w) throw new ApprovalError('not_found', 404, 'No such update.');
  if (w.scope && !w.scope.includes(dataset) && !(await runItems(db, runId, dataset)).length && !(await db.query(`SELECT 1 FROM mu_dataset_approvals WHERE run_id = $1 AND dataset = $2`, [runId, dataset])).rows.length)
    throw new ApprovalError('not_in_run', 400, 'This update was started for other databases: it brought nothing into this one.');
  if (!TERMINAL_RUN.includes(w.status)) throw new ApprovalError('run_open', 409, 'The update is still running: decide when it has finished.');
  const cur = (await db.query<{ decision: string }>(`SELECT decision FROM mu_dataset_approvals WHERE run_id = $1 AND dataset = $2`, [runId, dataset])).rows[0];
  if (cur?.decision === 'approved') throw new ApprovalError('decided', 409, 'This database is already approved for this update.');
  if (cur?.decision === 'declined' && decision === 'decline') throw new ApprovalError('decided', 409, 'This database is already declined for this update.');
  const items = await runItems(db, runId, dataset);
  const row = [runId, dataset, decision === 'approve' ? 'approved' : 'declined', staff.id, staff.name, staff.role, note];
  // The decision is recorded first: the gate then lets the items through the publication functions below.
  if (cur) await db.query(`UPDATE mu_dataset_approvals SET decision = $3, staff_id = $4, staff_name = $5, staff_role = $6, note = $7, decided_at = now(), outcome = '{}' WHERE run_id = $1 AND dataset = $2`, row);
  else await db.query(`INSERT INTO mu_dataset_approvals (run_id, dataset, decision, staff_id, staff_name, staff_role, note) VALUES ($1,$2,$3,$4,$5,$6,$7)`, row);
  const outcome = { items: items.length, published: [] as string[], left_in_review: [] as { id: string; reason: string }[], released: 0 };
  if (decision === 'approve') {
    const why = `Monthly update #${runId}: changes of this database approved by ${staff.name}${note ? ` (${note})` : ''}.`;
    const held = new Set((await db.query<{ id: string }>(`SELECT subject_id AS id FROM pub_holds WHERE state = 'held'`)).rows.map((r) => r.id));
    for (const id of items) {
      if (held.has(id)) { outcome.left_in_review.push({ id, reason: 'held by a source check' }); continue; }
      try {
        if (RELEASE_ONLY.has(dataset)) { outcome.released++; continue; }
        if (dataset === 'governance-implementation') { await decideObservation(db, Number(id), { decision: 'confirm', note: why }, { name: staff.name, staffId: staff.id, role: staff.role }); outcome.published.push(id); continue; }
        const d = observatory(dataset)!;
        const actor = { name: staff.name, kind: 'person' as const, staffId: staff.id };
        const st = (await db.query<{ state: string }>(`SELECT state FROM obs_records WHERE id = $1`, [id])).rows[0]?.state;
        if (st === 'candidate') await submitRecord(db, d, id, actor, why);
        await publishRecord(db, d, id, actor, { acknowledge: true, note: why });
        outcome.published.push(id);
      } catch (e) {
        const extra = e instanceof ObservatoryError ? (e.extra.open as string[] | undefined)?.join('; ') : null;
        outcome.left_in_review.push({ id, reason: (extra || (e as Error).message).slice(0, 300) });
      }
    }
  }
  // Phase 4 (Monday prompt, 7 Dec 2026): a dated snapshot after every approval — every dataset (a dataset whose published
  // records did not change keeps its latest snapshot), then this month's kind (b) series from it. A failure here never
  // undoes the approval; it is recorded in the outcome and the next approval or monthly step repeats it.
  if (decision === 'approve') {
    try {
      const snaps = await snapshotAll(db, { registryPublicMin: o.registryPublicMin ?? 50, registryCellMin: o.registryCellMin ?? 10 }, [], `monthly update #${runId} approval`);
      const series = await countSeries(db, { runId, kinds: ['b'] });
      Object.assign(outcome, { snapshots: snaps.filter((x) => x.created).length, series_points: series.reduce((n, x) => n + x.b, 0) });
    } catch (e) { Object.assign(outcome, { snapshot_error: String((e as Error).message).slice(0, 300) }); }
    // Phase 6: the Accountability Index is recomputed from the records now published and kept as a dated, versioned
    // edition; once the first edition had the owner's OK it is published by itself (decision P). Never undoes the approval.
    try {
      const ix = await monthlyIndex(db, { runId });
      Object.assign(outcome, { index_edition: ix.edition_id, index_published: ix.published });
    } catch (e) { Object.assign(outcome, { index_error: String((e as Error).message).slice(0, 300) }); }
  }
  await db.query(`UPDATE mu_dataset_approvals SET outcome = $3::jsonb WHERE run_id = $1 AND dataset = $2`, [runId, dataset, JSON.stringify(outcome)]);
  return outcome;
}

/**
 * The owner decides SINGLE items of one finished run (migration 264; the workspace's Approvals tab, one item or a
 * selection). approve: the item's own approval is recorded first, so the monthly gate lets it through, then it goes
 * through the database's normal publication path as the owner's approval (observatory submit + publish with the server
 * checklist; Governance confirm; Law & Standards: released for Verify, where each proposal is still decided). reject: the
 * reason is required; the item is rejected through the database's own function. An item the checklist refuses stays in
 * review and is listed with the reason. Items of another run, or already decided, are refused one by one.
 */
export async function decideItems(db: Db, runId: number, dataset: string, ids: string[], decision: 'approve' | 'reject', staff: Staff, note: string | null) {
  if (staff.role !== 'super_admin') throw new ApprovalError('owner_only', 403, 'Only the owner (a Super Administrator) approves the items of a monthly update.');
  if (!(GATED_DATASETS as readonly string[]).includes(dataset)) throw new ApprovalError('not_gated', 400, 'This database publishes nothing a run brings in by itself.');
  if (decision === 'reject' && !(note && note.trim().length >= 3)) throw new ApprovalError('reason_required', 400, 'Write the reason for the rejection (it is kept with the record).');
  const w = await windowOf(db, runId);
  if (!w) throw new ApprovalError('not_found', 404, 'No such update.');
  if (!TERMINAL_RUN.includes(w.status)) throw new ApprovalError('run_open', 409, 'The update is still running: decide when it has finished.');
  const waiting = new Set(await runItems(db, runId, dataset));
  const held = new Set((await db.query<{ id: string }>(`SELECT subject_id AS id FROM pub_holds WHERE state = 'held'`)).rows.map((r) => r.id));
  const out = { published: [] as string[], rejected: [] as string[], released: [] as string[], refused: [] as { id: string; reason: string }[] };
  const why = `Monthly update #${runId}: ${decision === 'approve' ? 'approved' : 'rejected'} by ${staff.name} (item by item)${note ? `: ${note}` : '.'}`;
  for (const id of [...new Set(ids)].slice(0, 500)) {
    if (!waiting.has(id)) { out.refused.push({ id, reason: 'not waiting in this update (already decided, or brought in by another update)' }); continue; }
    if (held.has(id)) { out.refused.push({ id, reason: 'held by a source check: decide it with the held records' }); continue; }
    await db.query(`INSERT INTO mu_item_approvals (run_id, dataset, item_id, decision, staff_id, staff_name, staff_role, note) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (run_id, dataset, item_id) DO NOTHING`,
      [runId, dataset, id, decision === 'approve' ? 'approved' : 'rejected', staff.id, staff.name, staff.role, note]);
    try {
      if (dataset === 'law-and-standards') {
        if (decision === 'approve') out.released.push(id); else { await rejectProposal(db, id, staff.name, note!, 'rejected'); out.rejected.push(id); }
        continue;
      }
      if (RELEASE_ONLY.has(dataset)) {
        if (decision === 'approve') out.released.push(id); else out.refused.push({ id, reason: 'reject it in the Provision Matrix review (with its reason)' });
        continue;
      }
      if (dataset === 'governance-implementation') {
        await decideObservation(db, Number(id), { decision: decision === 'approve' ? 'confirm' : 'reject', note: decision === 'approve' ? why : note! }, { name: staff.name, staffId: staff.id, role: staff.role });
        (decision === 'approve' ? out.published : out.rejected).push(id);
        continue;
      }
      const d = observatory(dataset)!;
      const actor = { name: staff.name, kind: 'person' as const, staffId: staff.id };
      if (decision === 'reject') { await moveRecord(db, d, id, 'rejected', actor, note); out.rejected.push(id); continue; }
      const st = (await db.query<{ state: string }>(`SELECT state FROM obs_records WHERE id = $1`, [id])).rows[0]?.state;
      if (st === 'candidate') await submitRecord(db, d, id, actor, why);
      await publishRecord(db, d, id, actor, { acknowledge: true, note: why });
      out.published.push(id);
    } catch (e) {
      // The decision stays recorded (the gate lets an approved item through later); the record waits with the reason.
      const extra = e instanceof ObservatoryError ? (e.extra.open as string[] | undefined)?.join('; ') : null;
      out.refused.push({ id, reason: (extra || (e as Error).message).slice(0, 300) });
    }
  }
  return out;
}
