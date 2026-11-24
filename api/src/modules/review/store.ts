// Reading the unified review tasks (M1.12) for the admin "Review" page: filters, grouping (brief §14.5: dataset,
// priority, authority, verification, age, risk, reviewer, plus automation class) and role scoping. A person sees only
// the tasks of the admin areas their role opens (the caller passes them), and tasks marked admin_only only when they
// are an administrator. M6.2 adds the workspace columns (assignment, deferral, SLA ageing; migration 100): decisions
// themselves are carried out by each module's own route (modules/review/workspace.ts, admin/records.ts).
import type { Db } from '../../db.js';
import { QUEUES } from './sync.js';

export const GROUPS = ['dataset', 'queue', 'priority', 'risk', 'class', 'age', 'reviewer', 'authority', 'verification'] as const;
export type Group = (typeof GROUPS)[number];
export const CLASS_LABELS = { A: 'A · fully automatable', B: 'B · AI-assisted, human-approved', C: 'C · human decision' } as const;
export const DATASET_LABELS: Record<string, string> = { 'law-and-standards': 'Law & Standards', 'incident-map': 'Incident Map', 'algorithm-register': 'Algorithm Register', entities: 'Entities',
  'bias-registry': 'Bias Registry', advisory: 'Advisory', 'research-lab': 'Research Lab', news: 'AI Policy News', weekly: 'aipolicy Monthly', enforcement: 'Enforcement & Litigation', procurement: 'Procurement & Vendors', 'impact-assessments': 'Impact Assessments', evaluations: 'Evaluations', 'standards-implementation': 'Standards Implementation', accountability: 'Accountability & Remedy' };
export const KIND_LABELS: Record<string, string> = { new_record: 'New record', update: 'Update', editorial_review: 'Editorial review', held: 'Held for decision', candidate: 'Candidate',
  duplicate: 'Possible duplicate', source_trust: 'Source to trust or dismiss', triage: 'Triage', approval: 'Approval', independence: 'Independence review',
  source_change: 'Source changed', source_unavailable: 'Source unavailable' };
const AGE = `CASE WHEN t.opened_at IS NULL THEN 'unknown' WHEN t.opened_at > now() - interval '1 day' THEN 'today' WHEN t.opened_at > now() - interval '7 days' THEN 'this week'
  WHEN t.opened_at > now() - interval '30 days' THEN 'this month' ELSE 'older' END`;
const AUTH = `(SELECT v.value FROM ev_verification v WHERE v.current AND v.subject_type = t.subject_type AND v.subject_id = t.subject_id AND v.dimension = 'source_authority')`;
const VERIF = `(SELECT v.value FROM ev_verification v WHERE v.current AND v.subject_type = t.subject_type AND v.subject_id = t.subject_id AND v.dimension = 'claim_support')`;
const GROUP_SQL: Record<Group, string> = {
  dataset: 't.dataset', queue: 't.queue', priority: 't.priority::text', risk: 't.risk', class: 't.automation_class', age: AGE, reviewer: `coalesce(t.ws_assignee_name, t.assignee, 'unassigned')`,
  authority: `coalesce(${AUTH}, 'not derived')`, verification: `coalesce(${VERIF}, 'not derived')`,
};
/** Review time per priority band, in days (configuration centre: review.sla_days_*). */
export interface Sla { urgent: number; normal: number; low: number }
export const DEFAULT_SLA: Sla = { urgent: 3, normal: 14, low: 60 };
export interface Viewer { areas: string[]; admin: boolean; id?: string; sla?: Sla }
export interface TaskQuery { dataset?: string; queue?: string; class?: string; risk?: string; state?: string; reviewer?: string; age?: string; q?: string; group?: string; page?: string;
  /** M6.2 workspace filters: mine (assigned to the viewer), unassigned, overdue (past the SLA, not deferred), deferred (deferral running). */
  workspace?: string }

/** When a task's review time ends (SQL); the arguments are the placeholders of the urgent, normal and low days. */
export const slaDueSql = (u: string, n: string, l: string) =>
  `(coalesce(t.opened_at, t.first_seen_at) + interval '1 day' * (CASE WHEN t.priority <= 2 THEN ${u}::int WHEN t.priority <= 5 THEN ${n}::int ELSE ${l}::int END))`;
const DEFERRED = `(t.deferred_until IS NOT NULL AND t.deferred_until > now())`;
const PAGE = 50;

function scope(v: Viewer, q: TaskQuery, params: unknown[]) {
  const p = (x: unknown) => { params.push(x); return `$${params.length}`; };
  const w = [`t.area = ANY(${p(v.areas)}::text[])`];
  if (!v.admin) w.push('NOT t.admin_only');
  w.push(q.state === 'resolved' ? `t.state = 'resolved'` : q.state && q.state !== 'all' ? `t.state = ${p(q.state)}` : q.state === 'all' ? 'true' : `t.state <> 'resolved'`);
  if (q.dataset) w.push(`t.dataset = ${p(q.dataset)}`);
  if (q.queue) w.push(`t.queue = ${p(q.queue)}`);
  if (q.class && /^[ABC]$/.test(q.class)) w.push(`t.automation_class = ${p(q.class)}`);
  if (q.risk) w.push(`t.risk = ${p(q.risk)}`);
  if (q.reviewer) w.push(q.reviewer === 'unassigned' ? 't.assignee IS NULL AND t.ws_assignee_name IS NULL' : `coalesce(t.ws_assignee_name, t.assignee) = ${p(q.reviewer)}`);
  if (q.workspace === 'mine') w.push(v.id ? `t.ws_assignee_id = ${p(v.id)}::uuid` : 'false');
  else if (q.workspace === 'unassigned') w.push('t.ws_assignee_id IS NULL AND t.assignee IS NULL');
  else if (q.workspace === 'deferred') w.push(DEFERRED);
  else if (q.workspace === 'overdue') {
    const sla = v.sla ?? DEFAULT_SLA;
    w.push(`NOT ${DEFERRED} AND t.state <> 'resolved' AND now() > ${slaDueSql(p(sla.urgent), p(sla.normal), p(sla.low))}`);
  }
  if (q.age) w.push(`${AGE} = ${p(q.age)}`);
  if (q.q?.trim()) w.push(`t.title ILIKE ${p(`%${q.q.trim().replace(/[%_\\]/g, (m) => '\\' + m)}%`)}`);
  return w.join(' AND ');
}
const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : d ?? null);

export async function listTasks(db: Db, v: Viewer, q: TaskQuery) {
  const params: unknown[] = [];
  const where = scope(v, q, params);
  const group: Group = (GROUPS as readonly string[]).includes(q.group ?? '') ? (q.group as Group) : 'dataset';
  const page = Math.max(1, Math.min(1000, Number(q.page) || 1));
  const total = Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM rev_tasks t WHERE ${where}`, params)).rows[0]!.n);
  const groups = (await db.query<any>(`SELECT ${GROUP_SQL[group]} AS key, count(*)::int AS tasks, coalesce(sum(t.item_count), 0)::int AS items, min(t.priority)::int AS top_priority
    FROM rev_tasks t WHERE ${where} GROUP BY 1 ORDER BY min(t.priority), 3 DESC, 1`, params)).rows;
  const sla = v.sla ?? DEFAULT_SLA;
  const ip = [...params, sla.urgent, sla.normal, sla.low];
  const due = slaDueSql(`$${params.length + 1}`, `$${params.length + 2}`, `$${params.length + 3}`);
  const items = (await db.query<any>(`SELECT t.id::int AS id, t.queue, t.dataset, t.subject_type, t.subject_id, t.kind, t.title, t.item_count, t.automation_class, t.priority, t.risk, t.reasons, t.state, t.native_state,
      t.assignee, t.link, t.opened_at, t.synced_at, ${AGE} AS age, ${AUTH} AS authority, ${VERIF} AS verification, t.area,
      t.ws_assignee_id::text AS ws_assignee_id, t.ws_assignee_name, t.ws_assigned_by, t.ws_assigned_at, t.deferred_until, t.defer_reason, t.deferred_by,
      ${due} AS sla_due_at, (t.state <> 'resolved' AND NOT ${DEFERRED} AND now() > ${due}) AS overdue, ${DEFERRED} AS deferred
    FROM rev_tasks t WHERE ${where} ORDER BY t.priority, t.opened_at NULLS LAST, t.id LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`, ip)).rows;
  // The filter options a person may use: only the queues of their own areas.
  const visible = QUEUES.filter((x) => v.areas.includes(x.area) && (v.admin || x.queue !== 'advisory_independence'));
  const last = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'review.last_sync'`)).rows[0]?.value ?? null;
  return {
    group, groups, total, page, pageSize: PAGE,
    items: items.map((t) => ({ ...t, opened_at: iso(t.opened_at), synced_at: iso(t.synced_at), ws_assigned_at: iso(t.ws_assigned_at), deferred_until: iso(t.deferred_until), sla_due_at: iso(t.sla_due_at) })),
    sla,
    options: { queues: visible.map((x) => ({ id: x.queue, label: x.label, dataset: x.dataset })), datasets: [...new Set(visible.filter((x) => !x.perRow).map((x) => x.dataset))].map((d) => ({ id: d, label: DATASET_LABELS[d] ?? d })),
      groups: GROUPS, classes: CLASS_LABELS, kinds: KIND_LABELS, datasetLabels: DATASET_LABELS },
    last_sync: last?.at ?? null,
  };
}

/** Open task counts per dataset for the viewer (for the menu badge and the home page). */
export async function taskCounts(db: Db, v: Viewer) {
  const params: unknown[] = [];
  const where = scope(v, {}, params);
  return (await db.query<any>(`SELECT t.dataset, count(*)::int AS tasks, coalesce(sum(t.item_count), 0)::int AS items, count(*) FILTER (WHERE t.risk = 'high')::int AS high
    FROM rev_tasks t WHERE ${where} GROUP BY 1 ORDER BY 1`, params)).rows;
}

/** Per queue, for the viewer: open tasks, items, high risk, most urgent priority, oldest, overdue, assigned to them (Home, M6.1). */
export async function queueSummary(db: Db, v: Viewer) {
  const params: unknown[] = [];
  const where = scope(v, {}, params);
  const sla = v.sla ?? DEFAULT_SLA;
  const n = params.length;
  const due = slaDueSql(`$${n + 1}`, `$${n + 2}`, `$${n + 3}`);
  const rows = (await db.query<any>(`SELECT t.queue, min(t.dataset) AS dataset, count(*)::int AS tasks, coalesce(sum(t.item_count), 0)::int AS items, count(*) FILTER (WHERE t.risk = 'high')::int AS high,
      min(t.priority)::int AS top_priority, min(t.opened_at) AS oldest, count(*) FILTER (WHERE NOT ${DEFERRED} AND now() > ${due})::int AS overdue,
      count(*) FILTER (WHERE t.ws_assignee_id = $${n + 4}::uuid)::int AS mine, count(*) FILTER (WHERE ${DEFERRED})::int AS deferred
    FROM rev_tasks t WHERE ${where} GROUP BY t.queue ORDER BY min(t.priority), 3 DESC`, [...params, sla.urgent, sla.normal, sla.low, v.id ?? null])).rows;
  const labels = new Map(QUEUES.map((q) => [q.queue, q.label]));
  return rows.map((r) => ({ ...r, label: labels.get(r.queue) ?? r.queue, oldest: iso(r.oldest) }));
}
