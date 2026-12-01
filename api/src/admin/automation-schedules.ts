// Settings → Automation: operating modes, schedules with cost-checked approval, and the monthly cycle
// (aipolicy 2.0 Phase 4, WP4.1/WP4.2; docs/AUTOMATION.md §4). Mounted under /admin/api/automation (area "automation":
// read = automation:view, write = automation:edit). Confirming a cost increase — and turning the monthly schedule on —
// needs a Super Administrator (automation:confirm_cost_increase) and the typed phrase "confirm cost increase".
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { can } from './permissions.js';
import { JOBS, jobMode } from '../worker.js';
import { readAiTasks } from '../ai/tasks.js';
import { ledgerStatus, periodOf } from '../ai/budget.js';
import { FREQUENCIES, TARGET_TYPES, CONFIRM_PHRASE, type TargetType } from '../modules/automation/targets.js';
import { listTargets, getTarget, estimateChange, proposeChange, confirmChange, cancelChange, listChanges, cycleEstimate, ScheduleError } from '../modules/automation/schedules.js';
import { readCycleSettings, writeCycleSettings, nextCycleAt, cleanHook } from '../modules/automation/settings.js';
import { startCycle, cancelCycle, getCycle, stagesOf, listCycles, runningCycle } from '../jobs/monthly-update-cycle.js';

const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());
const shapeCycle = (c: any) => c && ({ ...c, ai_opened_at: iso(c.ai_opened_at), ai_closed_at: iso(c.ai_closed_at), next_cycle_at: iso(c.next_cycle_at), started_at: iso(c.started_at), finished_at: iso(c.finished_at) });
const shapeStage = (s: any) => ({ ...s, started_at: iso(s.started_at), finished_at: iso(s.finished_at) });
const reason = z.string().trim().min(3).max(1000);
const freqBody = { targetType: z.enum(TARGET_TYPES), targetId: z.string().min(1).max(200), frequency: z.enum(FREQUENCIES), customDays: z.number().int().min(1).max(366).nullable().optional() };

export function automationSchedulesAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const body = async <T extends z.ZodTypeAny>(c: any, s: T) => s.safeParse(await c.req.json().catch(() => null));
  const fail = (c: any, e: unknown) => {
    if (e instanceof ScheduleError) return c.json({ error: e.code, message: e.message, estimate: e.estimate ?? null }, e.code === 'not_found' ? 404 : e.code === 'invalid' ? 400 : 409);
    throw e;
  };

  // ---------------------------------------------------------------- modes
  app.get('/modes', async (c) => {
    const tasks = await readAiTasks(db, true);
    return c.json({
      jobs: Object.entries(JOBS).map(([name, j]) => ({ name, label: j.label, schedule: j.schedule, mode: jobMode(name) })),
      tasks: tasks.map((t) => ({ task: t.task, label: t.label, mode: t.mode, enabled: t.enabled, agent: t.agent, workflow: t.workflow })),
      rule: 'Mode-B AI tasks run only while a monthly cycle has its AI window open; the AI gateway refuses them otherwise. AI stays paused until the owner says "switch AI on".',
    });
  });

  // ---------------------------------------------------------------- schedules
  app.get('/schedules', async (c) => {
    const t = c.req.query('type');
    const type = t && (TARGET_TYPES as readonly string[]).includes(t) ? t as TargetType : null;
    const status = await ledgerStatus(db);
    return c.json({ targets: await listTargets(db, type, { q: c.req.query('q') ?? undefined }), frequencies: FREQUENCIES, types: TARGET_TYPES,
      budget: { period: status.period, operational: status.operational, shares: status.shares },
      pending: await listChanges(db, { status: 'awaiting_confirmation' }), confirmPhrase: CONFIRM_PHRASE,
      canConfirm: can(c.get('staff').accountRole, 'automation:confirm_cost_increase'),
      note: 'Every cost figure is a projection, not a measurement. "Monthly" means: inside the monthly cycle.' });
  });

  app.post('/schedules/estimate', async (c) => {
    const b = await body(c, z.object(freqBody).strict());
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const t = await getTarget(db, b.data.targetType, b.data.targetId);
    if (!t) return c.json({ error: 'not_found' }, 404);
    return c.json({ target: t, estimate: await estimateChange(db, t, b.data.frequency, b.data.customDays ?? null) });
  });

  app.get('/schedules/changes', async (c) => c.json({ changes: await listChanges(db, { status: c.req.query('status') ?? null, limit: 200 }) }));

  app.post('/schedules/changes', async (c) => {
    const b = await body(c, z.object({ ...freqBody, reason }).strict());
    if (!b.success) return c.json({ error: 'invalid', message: 'A target, a frequency and a reason (at least 3 characters) are required.' }, 400);
    const s = c.get('staff');
    try {
      const ch = await proposeChange(db, { type: b.data.targetType, id: b.data.targetId, frequency: b.data.frequency, customDays: b.data.customDays ?? null, reason: b.data.reason, by: s.name, byId: s.id });
      await audit(deps, s, ch.status === 'applied' ? 'changed a schedule (lower frequency, applied)' : 'proposed a schedule change (cost increase: awaiting a Super Administrator)',
        `${ch.target_type}:${ch.target_id}`, { from: ch.current_frequency, to: ch.proposed_frequency, change: ch.id, reason: b.data.reason });
      return c.json({ change: ch, message: ch.status === 'applied' ? 'Applied.' : 'Proposed. A Super Administrator must confirm it with the cost estimate shown.' }, ch.status === 'applied' ? 200 : 202);
    } catch (e) {
      if (e instanceof ScheduleError && e.code === 'refused') await audit(deps, s, 'proposed a schedule change (refused: over budget)', `${b.data.targetType}:${b.data.targetId}`, { to: b.data.frequency, reasons: e.message });
      return fail(c, e);
    }
  });

  app.post('/schedules/changes/:id/confirm', async (c) => {
    const s = c.get('staff');
    if (!can(s.accountRole, 'automation:confirm_cost_increase')) {
      await audit(deps, s, 'tried to confirm a schedule cost increase (refused: Super Administrator only)', `change ${c.req.param('id')}`);
      return c.json({ error: 'not_allowed', capability: 'automation:confirm_cost_increase', message: 'Only a Super Administrator can confirm a change that increases frequency or cost.' }, 403);
    }
    const b = await body(c, z.object({ confirm: z.string().max(60), note: z.string().max(1000).optional() }).strict());
    if (!b.success || b.data.confirm !== CONFIRM_PHRASE) return c.json({ error: 'confirmation_required', message: `Type exactly "${CONFIRM_PHRASE}" to confirm.` }, 400);
    const id = Number(c.req.param('id'));
    if (!Number.isInteger(id) || id <= 0) return c.json({ error: 'not_found' }, 404);
    try {
      const ch = await confirmChange(db, id, { by: s.name, byId: s.id, note: b.data.note ?? null });
      await audit(deps, s, 'confirmed a schedule cost increase', `${ch.target_type}:${ch.target_id}`, { change: id, from: ch.current_frequency, to: ch.proposed_frequency, additional_usd: ch.estimate?.additional?.totalUsd });
      return c.json({ change: ch });
    } catch (e) {
      if (e instanceof ScheduleError && e.code === 'refused') await audit(deps, s, 'schedule change refused at confirmation (over budget)', `change ${id}`, { reasons: e.message });
      return fail(c, e);
    }
  });

  app.post('/schedules/changes/:id/cancel', async (c) => {
    const s = c.get('staff');
    const b = await body(c, z.object({ note: z.string().max(1000).optional() }).strict());
    const id = Number(c.req.param('id'));
    try {
      const ch = await cancelChange(db, id, { by: s.name, byId: s.id, note: b.success ? b.data.note ?? null : null });
      await audit(deps, s, 'cancelled a proposed schedule change', `${ch.target_type}:${ch.target_id}`, { change: id });
      return c.json({ change: ch });
    } catch (e) { return fail(c, e); }
  });

  // ---------------------------------------------------------------- the monthly cycle
  app.get('/cycle', async (c) => {
    const s = await readCycleSettings(db);
    const now = new Date();
    const ran = (await db.query(`SELECT 1 FROM mb_cycles WHERE kind = 'monthly' AND period = $1 LIMIT 1`, [periodOf(now)])).rows.length > 0;
    const open = await runningCycle(db);
    return c.json({ settings: s, nextCycleAt: nextCycleAt(s, now, ran)?.toISOString() ?? null, estimate: await cycleEstimate(db),
      running: open ? { cycle: shapeCycle(open), stages: (await stagesOf(db, open.id)).map(shapeStage) } : null,
      cycles: (await listCycles(db, 12)).map(shapeCycle), confirmPhrase: CONFIRM_PHRASE, canConfirm: can(c.get('staff').accountRole, 'automation:confirm_cost_increase'),
      note: 'AI runs only inside a cycle and only after the owner has said "switch AI on". Nothing is published or sent without a person.' });
  });

  app.get('/cycle/:id{[0-9]+}', async (c) => {
    const cy = await getCycle(db, Number(c.req.param('id')));
    if (!cy) return c.json({ error: 'not_found' }, 404);
    const costs = (await db.query<any>(`SELECT cycle_stage AS stage, agent, task, count(*)::int AS requests, sum(coalesce(actual_usd, reserved_usd))::float AS usd FROM ai_ledger_entries
      WHERE cycle_id = $1 AND state <> 'held' AND task <> 'monthly_cycle.hold' GROUP BY 1, 2, 3 ORDER BY 1, 2, 3`, [cy.id])).rows;
    return c.json({ cycle: shapeCycle(cy), stages: (await stagesOf(db, cy.id)).map(shapeStage), costs });
  });

  app.put('/cycle/settings', async (c) => {
    const b = await body(c, z.object({ enabled: z.boolean(), day: z.number().int().min(1).max(28), hour: z.number().int().min(0).max(23), minute: z.number().int().min(0).max(59).optional(),
      rebuildHookUrl: z.string().max(500).optional(), reason, confirm: z.string().max(60).optional() }).strict());
    if (!b.success) return c.json({ error: 'invalid', message: 'Day 1–28, hour 0–23 (UTC) and a reason are required.' }, 400);
    if (b.data.rebuildHookUrl && !cleanHook(b.data.rebuildHookUrl)) return c.json({ error: 'invalid', message: 'The rebuild hook must be an https address without a user name or password (or empty).' }, 400);
    const s = c.get('staff');
    const before = await readCycleSettings(db);
    // Turning the monthly schedule on adds executions: an explicit confirmation by a Super Administrator, with the estimate.
    if (!before.enabled && b.data.enabled) {
      const est = await cycleEstimate(db);
      if (!can(s.accountRole, 'automation:confirm_cost_increase')) {
        await audit(deps, s, 'tried to turn the monthly cycle schedule on (refused: Super Administrator only)');
        return c.json({ error: 'not_allowed', capability: 'automation:confirm_cost_increase', message: 'Only a Super Administrator can turn the monthly schedule on.', estimate: est }, 403);
      }
      if (b.data.confirm !== CONFIRM_PHRASE) return c.json({ error: 'confirmation_required', message: `Turning the schedule on runs one cycle a month (AI estimate US$${est.usd.toFixed(2)} a cycle, only once AI is switched on). Type exactly "${CONFIRM_PHRASE}".`, estimate: est }, 400);
    }
    const next = await writeCycleSettings(db, { enabled: b.data.enabled, day: b.data.day, hour: b.data.hour, minute: b.data.minute ?? before.minute, rebuildHookUrl: b.data.rebuildHookUrl ?? before.rebuildHookUrl }, s.name);
    await audit(deps, s, 'changed the monthly cycle settings', 'automation.cycle', { before: { ...before, rebuildHookUrl: before.rebuildHookUrl ? '(set)' : '' }, after: { ...next, rebuildHookUrl: next.rebuildHookUrl ? '(set)' : '' }, reason: b.data.reason });
    return c.json({ settings: next });
  });

  app.post('/cycle/start', async (c) => {
    const b = await body(c, z.object({ reason }).strict());
    if (!b.success) return c.json({ error: 'invalid', message: 'A reason is required.' }, 400);
    const s = c.get('staff');
    const r = await startCycle(db, { cfg: deps.cfg, ai: deps.ai ?? null, mail: deps.mail }, { trigger: 'manual', by: s.name, byId: s.id });
    if (r.created) await audit(deps, s, 'started a monthly cycle', `cycle ${r.cycle!.id}`, { reason: b.data.reason });
    return c.json({ created: r.created, cycle: shapeCycle(r.cycle), message: r.created ? 'Started; the worker carries it out (AI only if switched on and within budget).' : `Cycle #${r.cycle?.id} is already running.` }, r.created ? 201 : 409);
  });

  app.post('/cycle/:id{[0-9]+}/cancel', async (c) => {
    const b = await body(c, z.object({ reason }).strict());
    if (!b.success) return c.json({ error: 'invalid', message: 'A reason is required.' }, 400);
    const s = c.get('staff');
    const cy = await cancelCycle(db, Number(c.req.param('id')), s.name);
    if (!cy) return c.json({ error: 'not_running' }, 409);
    await audit(deps, s, 'cancelled a monthly cycle', `cycle ${cy.id}`, { reason: b.data.reason });
    return c.json({ cycle: shapeCycle(cy) });
  });

  return app;
}
