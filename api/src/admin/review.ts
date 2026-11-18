// Admin API of the unified review workspace, mounted at /admin/api/review (M1.12 read view, M6.2 decisions;
// docs/REVIEW-TASKS.md, docs/ADMIN-CONTROL-CENTRE.md §2).
//
//   GET  /review                    tasks with filters, grouping, SLA ageing, assignment and the decisions the viewer may take
//   GET  /review/staff              people a task may be assigned to (active, holding the edit right of a visible area)
//   GET  /review/tasks/:id/history  the workspace's decisions, assignments and deferrals of one task
//   POST /review/decide             { ids, decision, reason }  approve / reject / request changes, one task or a batch
//   POST /review/assign             { ids, staff_id | null }   assign (or unassign)
//   POST /review/defer              { ids, until | null, reason }  defer until a date (or end the deferral)
//   POST /review/sync               mirror the queues now
//
// Route capability: reading dashboard:view, every POST dashboard:edit (permissions.ts; the read-only reviewer can do
// none of it). Each person sees and acts only on the tasks of their own areas (administrators also the admin-only
// ones). A decision on a record is forwarded to the dataset's own admin route with the person's own session, so that
// route's capability, its module guards, its checks and its activity-log line apply unchanged (modules/review/workspace.ts).
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import crypto from 'node:crypto';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, areasFor, isAdminRole, type AdminEnv } from './auth.js';
import { can, capabilityFor, type Area, type Capability } from './permissions.js';
import { listTasks, taskCounts, DEFAULT_SLA, type Sla, type Viewer } from '../modules/review/store.js';
import { NATIVE_DECISIONS, DECISION_LABEL, actionsFor, bulkAllowed, loadTasks, recordDecision, assignTasks, deferTasks, taskHistory, type Decision, type NativeAction, type TaskRef } from '../modules/review/workspace.js';
import { getSetting } from '../modules/config/store.js';
import { runReviewSync } from '../jobs/review-sync.js';

/** Calls another admin route of the same panel (the dataset's own decision route). */
export type Forward = (path: string, init: RequestInit) => Response | Promise<Response>;

/** The review times of the configuration centre (review.sla_days_*). */
export async function slaOf(db: Deps['db']): Promise<Sla> {
  try {
    return { urgent: await getSetting<number>(db, 'review.sla_days_urgent'), normal: await getSetting<number>(db, 'review.sla_days_normal'), low: await getSetting<number>(db, 'review.sla_days_low') };
  } catch { return DEFAULT_SLA; }
}
export const batchLimit = async (db: Deps['db']) => { try { return await getSetting<number>(db, 'publication.batch_max_low_risk'); } catch { return 25; } };

type C = Context<AdminEnv>;
export async function viewerOf(c: C, db: Deps['db']): Promise<Viewer> {
  const s = c.get('staff');
  return { areas: areasFor(s.accountRole) as string[], admin: isAdminRole(s.role), id: s.id, sla: await slaOf(db) };
}
/** May this person run this native action (route capability of the native route, and the module's admin-only rule)? */
const mayRun = (accountRole: string) => (a: NativeAction) => {
  const need = capabilityFor('POST', a.path({ id: 0, queue: '', legacy_table: '', legacy_id: '0', subject_id: null, risk: 'normal', automation_class: 'B', area: '', admin_only: false, state: 'open', title: '' }));
  return typeof need === 'string' && need !== 'public' && need !== 'session' && can(accountRole, need as Capability) && (!a.adminOnly || isAdminRole(accountRole));
};
const visibleTo = (v: Viewer) => (t: TaskRef) => v.areas.includes(t.area) && (v.admin || !t.admin_only);

const idsSchema = z.array(z.number().int().positive()).min(1).max(100);
const reason = z.string().trim().min(3).max(2000);

export function reviewAdmin(deps: Deps, forward: Forward) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();

  app.get('/', async (c) => {
    const v = await viewerOf(c, db);
    const list = await listTasks(db, v, c.req.query());
    const run = mayRun(c.get('staff').accountRole);
    const editable = can(c.get('staff').accountRole, 'dashboard:edit');
    return c.json({ ...list, counts: await taskCounts(db, v),
      items: list.items.map((t: any) => ({ ...t, actions: editable ? actionsFor(t, run) : [] })),
      workspace: { can_act: editable, batch_limit: await batchLimit(db), sla: v.sla, decisions: DECISION_LABEL,
        rule: 'Decisions are carried out by each dataset’s own screen logic. Batches: dismissals that publish nothing, assignment and deferral only; never a high-risk task or an approval.' } });
  });

  app.get('/staff', async (c) => {
    const v = await viewerOf(c, db);
    const rows = (await db.query<{ id: string; name: string; role: string }>(`SELECT id::text AS id, name, role FROM staff_users WHERE active ORDER BY name`)).rows;
    return c.json({ items: rows.map((r) => ({ id: r.id, name: r.name, areas: v.areas.filter((a) => can(r.role, `${a}:edit` as Capability)) })).filter((r) => r.areas.length) });
  });

  app.get('/tasks/:id/history', async (c) => {
    const id = Number(c.req.param('id'));
    const [t] = Number.isInteger(id) && id > 0 ? await loadTasks(db, [id]) : [];
    if (!t || !visibleTo(await viewerOf(c, db))(t)) return c.json({ error: 'not_found' }, 404);
    return c.json({ task: { id: t.id, title: t.title, queue: t.queue }, items: await taskHistory(db, t.id) });
  });

  /** The tasks named in a request, all visible to the person; or an error answer. */
  const tasksFor = async (c: C, ids: number[]) => {
    const v = await viewerOf(c, db);
    const tasks = await loadTasks(db, ids);
    if (tasks.length !== new Set(ids).size || !tasks.every(visibleTo(v))) return { error: c.json({ error: 'not_found', message: 'A task is not in your review list.' }, 404) };
    const open = tasks.filter((t) => t.state !== 'resolved');
    if (open.length !== tasks.length) return { error: c.json({ error: 'resolved', message: 'A task was already decided in its own screen. Refresh the list.' }, 409) };
    return { tasks, v };
  };
  const tooMany = async (c: C, n: number) => {
    const limit = await batchLimit(db);
    return n > limit ? c.json({ error: 'batch_too_large', limit, message: `A batch may cover at most ${limit} tasks (Settings → Configuration → Largest batch decision).` }, 400) : null;
  };
  const actor = (c: C) => ({ id: c.get('staff').id, name: c.get('staff').name });
  /** After decisions: bring the mirror in step so decided items leave the list (a failed sync is reported, not fatal). */
  const resync = async () => { try { await runReviewSync(db, 'review workspace'); return true; } catch { return false; } };

  app.post('/decide', async (c) => {
    const b = z.object({ ids: idsSchema, decision: z.enum(['approve', 'reject', 'request_changes']), reason }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', message: 'Choose the tasks and a decision, and write the reason (at least 3 characters).' }, 400);
    const { ids, decision, reason: why } = b.data;
    const found = await tasksFor(c, ids);
    if ('error' in found) return found.error;
    const run = mayRun(c.get('staff').accountRole);
    // One vocabulary, but only where the dataset's own route can carry it out and the person may use that route.
    const missing = found.tasks.filter((t) => { const a = NATIVE_DECISIONS[t.queue]?.[decision as Decision]; return !a || !run(a); });
    if (missing.length) return c.json({ error: 'not_available', message: `“${DECISION_LABEL[decision as Decision]}” is not available here for: ${missing.map((t) => t.title).slice(0, 5).join('; ')}. Open the task to decide it in its own screen.`, tasks: missing.map((t) => t.id) }, 409);
    if (found.tasks.length > 1) {
      const big = await tooMany(c, found.tasks.length); if (big) return big;
      const risky = found.tasks.filter((t) => !bulkAllowed(t, decision as Decision));
      if (risky.length) return c.json({ error: 'not_low_risk', message: 'A batch may only dismiss low-risk items. Decide these one by one: ' + risky.map((t) => t.title).slice(0, 5).join('; '), tasks: risky.map((t) => t.id) }, 409);
    }
    const batch = found.tasks.length > 1 ? crypto.randomUUID() : null;
    const results: { id: number; ok: boolean; status: number; message?: string }[] = [];
    for (const t of found.tasks) {
      const a = NATIVE_DECISIONS[t.queue]![decision as Decision]!;
      const route = a.path(t);
      let status = 0, answer: any = null;
      try {
        const res = await forward(route, { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-request': '1', cookie: c.req.header('cookie') ?? '' }, body: JSON.stringify(a.body(t, why)) });
        status = res.status; answer = await res.json().catch(() => null);
      } catch (e) { status = 500; answer = { error: (e as Error).message.slice(0, 200) }; }
      const outcome = status >= 200 && status < 300 ? 'done' : status >= 500 ? 'failed' : 'refused';
      await recordDecision(db, { task: t, decision, reason: why, actor: actor(c), batch, native_route: route, native_status: status, outcome,
        detail: outcome === 'done' ? {} : { error: answer?.error ?? null, message: typeof answer?.message === 'string' ? answer.message.slice(0, 300) : null } });
      results.push({ id: t.id, ok: outcome === 'done', status, ...(outcome === 'done' ? {} : { message: answer?.message ?? answer?.error ?? 'refused' }) });
    }
    const done = results.filter((r) => r.ok).length;
    await audit(deps, c.get('staff'), `decided review tasks from the review workspace: ${DECISION_LABEL[decision as Decision].toLowerCase()}`, batch ?? String(ids[0]),
      { decision, reason: why, tasks: ids, done, refused: results.length - done, queues: [...new Set(found.tasks.map((t) => t.queue))] });
    const synced = done ? await resync() : true;
    return c.json({ ok: done === results.length, done, results, batch, synced });
  });

  app.post('/assign', async (c) => {
    const b = z.object({ ids: idsSchema, staff_id: z.string().uuid().nullable() }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const found = await tasksFor(c, b.data.ids);
    if ('error' in found) return found.error;
    const big = await tooMany(c, found.tasks.length); if (big) return big;
    let to: { id: string; name: string } | null = null;
    if (b.data.staff_id) {
      const p = (await db.query<{ id: string; name: string; role: string }>(`SELECT id::text AS id, name, role FROM staff_users WHERE id = $1 AND active`, [b.data.staff_id])).rows[0];
      if (!p) return c.json({ error: 'not_found', message: 'No active team member with that id.' }, 404);
      // The person must be able to decide in the task's area (its edit right).
      const cannot = found.tasks.filter((t) => !can(p.role, `${t.area as Area}:edit` as Capability) || (t.admin_only && !isAdminRole(p.role)));
      if (cannot.length) return c.json({ error: 'not_allowed_for_assignee', message: `${p.name} cannot open: ${cannot.map((t) => t.title).slice(0, 5).join('; ')}`, tasks: cannot.map((t) => t.id) }, 409);
      to = { id: p.id, name: p.name };
    }
    const changed = await assignTasks(db, found.tasks.map((t) => t.id), to, c.get('staff').name);
    const batch = found.tasks.length > 1 ? crypto.randomUUID() : null;
    for (const t of found.tasks) await recordDecision(db, { task: t, decision: to ? 'assign' : 'unassign', reason: null, actor: actor(c), batch, outcome: 'done', detail: { to: to?.name ?? null } });
    await audit(deps, c.get('staff'), to ? 'assigned review tasks' : 'removed the assignment of review tasks', batch ?? String(b.data.ids[0]), { tasks: b.data.ids, to: to?.name ?? null });
    return c.json({ ok: true, changed: changed.length, to: to?.name ?? null });
  });

  app.post('/defer', async (c) => {
    const b = z.object({ ids: idsSchema, until: z.string().date().nullable(), reason: reason.optional() }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', message: 'A date (YYYY-MM-DD) and a reason are needed.' }, 400);
    const found = await tasksFor(c, b.data.ids);
    if ('error' in found) return found.error;
    const big = await tooMany(c, found.tasks.length); if (big) return big;
    let until: Date | null = null;
    if (b.data.until) {
      until = new Date(`${b.data.until}T23:59:59Z`);
      const days = (until.getTime() - Date.now()) / 864e5;
      if (days <= 0 || days > 92) return c.json({ error: 'invalid_date', message: 'Defer to a date in the next three months.' }, 400);
      if (!b.data.reason) return c.json({ error: 'reason_required', message: 'Write why the task waits.' }, 400);
    }
    const changed = await deferTasks(db, found.tasks.map((t) => t.id), until, b.data.reason ?? null, c.get('staff').name);
    const batch = found.tasks.length > 1 ? crypto.randomUUID() : null;
    for (const t of found.tasks) await recordDecision(db, { task: t, decision: until ? 'defer' : 'undefer', reason: b.data.reason ?? null, actor: actor(c), batch, outcome: 'done', detail: { until: b.data.until } });
    await audit(deps, c.get('staff'), until ? 'deferred review tasks' : 'ended the deferral of review tasks', batch ?? String(b.data.ids[0]), { tasks: b.data.ids, until: b.data.until, reason: b.data.reason ?? null });
    return c.json({ ok: true, changed: changed.length, until: until?.toISOString() ?? null });
  });

  app.post('/sync', async (c) => {
    const r = await runReviewSync(db, c.get('staff').name);
    await audit(deps, c.get('staff'), 'mirrored the review queues into the review list', null);
    // Only the queues of the person's own areas are reported back.
    const v = await viewerOf(c, db);
    return c.json({ ok: true, open: (await taskCounts(db, v)).reduce((a, x) => a + x.tasks, 0), queues: Object.keys(r.stats).length });
  });
  return app;
}
