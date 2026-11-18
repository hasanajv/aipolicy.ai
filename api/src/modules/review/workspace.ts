// M6.2 — the review workspace's decisions (brief §14.5; docs/ADMIN-CONTROL-CENTRE.md §2; migration 100).
//
// One vocabulary for every queue: approve, reject, request changes — each with a written reason — plus assign, defer
// and their undo. The rules:
//   * A decision on a record is ALWAYS carried out by the dataset's own admin route (the table below names it): its
//     checks, its rights (route capability and the module's own guards), its versions and its activity-log line apply
//     exactly as when the person clicks the button in the dataset's screen. Nothing here writes a dataset table.
//   * A queue whose decision needs the full record on screen (a checklist, a version-bound approval, a four-eyes
//     approval, sealed Registry or Advisory data, a merge choosing which record survives) has no entry here: its task
//     opens the native screen, as before. Approval of such work is never possible from a list.
//   * Batches (brief: "batch only for genuinely low-risk changes") cover only actions marked `bulk` — dismissals that
//     publish nothing and change no public record — plus assign/defer, never a high-risk task, and at most
//     `publication.batch_max_low_risk` tasks (configuration centre).
//   * Assignment and deferral are the workspace's own (rev_tasks.ws_*, deferred_*; review-sync never overwrites them).
//     A person can be assigned only a task whose area their role opens. Every decision, assignment and deferral is a row
//     in rev_decisions (append-only) and a line in the activity log.
import type { Db } from '../../db.js';

export type Decision = 'approve' | 'reject' | 'request_changes';
export const DECISION_LABEL: Record<Decision, string> = { approve: 'Approve', reject: 'Reject', request_changes: 'Request changes' };

export interface TaskRef { id: number; queue: string; legacy_table: string; legacy_id: string; subject_id: string | null; risk: string; automation_class: string; area: string; admin_only: boolean; state: string; title: string }

export interface NativeAction {
  /** The button's words in the workspace (what the native route really does). */
  label: string;
  /** The dataset's own admin route (below /admin/api) and its body; the reason is passed where the route keeps one. */
  path: (t: TaskRef) => string;
  body: (t: TaskRef, reason: string) => unknown;
  /** Allowed in a batch (low-risk: publishes nothing, changes no public record). */
  bulk?: boolean;
  /** The native route allows administrators only (checked inside the module). */
  adminOnly?: boolean;
  /** Plain words: what happens. */
  effect: string;
}

const enc = encodeURIComponent;
/** The decisions available from the workspace, per queue. Queues not listed: decided in their own screen only. */
export const NATIVE_DECISIONS: Record<string, Partial<Record<Decision, NativeAction>>> = {
  hub_proposal: {
    approve: { label: 'Approve and publish', path: (t) => `/intel/proposals/${enc(t.legacy_id)}/approve`, body: (_t, r) => ({ note: r }),
      effect: 'Verifies the proposal and publishes the record through the Verify screen\'s own step (versions, source checks; a contradicted source check needs the reason).' },
    reject: { label: 'Reject', path: (t) => `/intel/proposals/${enc(t.legacy_id)}/reject`, body: (_t, r) => ({ note: r }), effect: 'Rejects the proposal; the record is not changed.' },
    request_changes: { label: 'Send back for research', path: (t) => `/intel/proposals/${enc(t.legacy_id)}/research`, body: (_t, r) => ({ note: r }),
      effect: 'Marks the proposal "needs research" with the reason; it stays in the queue as needing evidence.' },
  },
  hub_source: {
    approve: { label: 'Add as a source', path: (t) => `/intel/suggestions/${enc(t.legacy_id)}`, body: () => ({ action: 'add' }), effect: 'Adds the suggested site to the Intelligence Hub sources and queues its first crawl.' },
    reject: { label: 'Dismiss', path: (t) => `/intel/suggestions/${enc(t.legacy_id)}`, body: () => ({ action: 'dismiss' }), bulk: true, effect: 'Dismisses the suggestion; nothing is collected.' },
  },
  source_suggestion: {
    approve: { label: 'Accept (registered, switched off)', path: (t) => `/sources/suggestions/${enc(t.legacy_id)}/accept`, body: (_t, r) => ({ note: r.slice(0, 500) }), adminOnly: true,
      effect: 'Registers the source switched off and untrusted; an administrator switches it on in the registry.' },
    reject: { label: 'Reject', path: (t) => `/sources/suggestions/${enc(t.legacy_id)}/reject`, body: (_t, r) => ({ note: r.slice(0, 500) }), adminOnly: true, bulk: true,
      effect: 'Rejects the suggestion with the reason; nothing is collected.' },
  },
  incident_candidate: {
    reject: { label: 'Dismiss', path: () => '/incidents/candidates/decide', body: (t) => ({ ids: [Number(t.legacy_id)], action: 'dismiss' }), bulk: true,
      effect: 'Dismisses the intake candidate (it can be restored in the Incident Map intake list). No case is created or changed.' },
  },
  incident_review_due: {
    approve: { label: 'Mark reviewed', path: (t) => `/incidents/cases/${enc(t.legacy_id)}/reviewed`, body: (_t, r) => ({ note: r.slice(0, 1500) }),
      effect: 'Records the periodic review of the published case (reviewer, date, note) and sets its next review date.' },
  },
};

/** What the workspace offers for one task (and in a batch), for the viewer. */
export function actionsFor(t: Pick<TaskRef, 'queue' | 'risk' | 'state'>, mayRun: (a: NativeAction, d: Decision) => boolean) {
  const def = NATIVE_DECISIONS[t.queue] ?? {};
  const open = t.state !== 'resolved';
  return (Object.keys(def) as Decision[]).filter((d) => open && mayRun(def[d]!, d)).map((d) => ({ decision: d, label: def[d]!.label, effect: def[d]!.effect, bulk: !!def[d]!.bulk && t.risk !== 'high' }));
}

/** Whether a batch may contain this decision for this task. */
export const bulkAllowed = (t: Pick<TaskRef, 'queue' | 'risk'>, d: Decision) => !!NATIVE_DECISIONS[t.queue]?.[d]?.bulk && t.risk !== 'high';

export async function loadTasks(db: Db, ids: number[]): Promise<TaskRef[]> {
  return (await db.query<TaskRef>(`SELECT id::int AS id, queue, legacy_table, legacy_id, subject_id, risk, automation_class, area, admin_only, state, title FROM rev_tasks WHERE id = ANY($1::bigint[])`, [ids])).rows;
}

export interface DecisionRow {
  task: TaskRef; decision: string; reason: string | null; actor: { id: string | null; name: string }; batch?: string | null;
  native_route?: string | null; native_status?: number | null; outcome: 'done' | 'refused' | 'failed'; detail?: Record<string, unknown>;
}
export async function recordDecision(db: Db, r: DecisionRow) {
  await db.query(`INSERT INTO rev_decisions (task_id, queue, legacy_table, legacy_id, decision, reason, actor_id, actor_name, batch_id, native_route, native_status, outcome, detail)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb)`,
  [r.task.id, r.task.queue, r.task.legacy_table, r.task.legacy_id, r.decision, r.reason, r.actor.id, r.actor.name, r.batch ?? null, r.native_route ?? null, r.native_status ?? null, r.outcome, JSON.stringify(r.detail ?? {})]);
}

/** Assign tasks to one person (or nobody). The caller has checked that the person may open each task's area. */
export async function assignTasks(db: Db, ids: number[], to: { id: string; name: string } | null, by: string) {
  return (await db.query<{ id: number }>(`UPDATE rev_tasks SET ws_assignee_id = $2, ws_assignee_name = $3, ws_assigned_by = $4, ws_assigned_at = now()
    WHERE id = ANY($1::bigint[]) AND state <> 'resolved' RETURNING id::int AS id`, [ids, to?.id ?? null, to?.name ?? null, by])).rows.map((r) => r.id);
}

/** Defer tasks until a date (null: end the deferral). The SLA clock does not count a task as overdue while deferred. */
export async function deferTasks(db: Db, ids: number[], until: Date | null, reason: string | null, by: string) {
  return (await db.query<{ id: number }>(`UPDATE rev_tasks SET deferred_until = $2, defer_reason = $3, deferred_by = $4
    WHERE id = ANY($1::bigint[]) AND state <> 'resolved' RETURNING id::int AS id`, [ids, until, until ? reason : null, until ? by : null])).rows.map((r) => r.id);
}

/** A task's workspace history: decisions, assignments, deferrals (newest first). */
export async function taskHistory(db: Db, taskId: number) {
  return (await db.query<any>(`SELECT id::int AS id, decision, reason, actor_name, batch_id, native_route, native_status, outcome, detail, at FROM rev_decisions WHERE task_id = $1 ORDER BY at DESC, id DESC LIMIT 100`, [taskId]))
    .rows.map((r) => ({ ...r, at: r.at instanceof Date ? r.at.toISOString() : r.at }));
}
