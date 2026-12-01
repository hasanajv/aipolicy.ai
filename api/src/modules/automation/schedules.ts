// Schedules and schedule-change approval (aipolicy 2.0 Phase 4, WP4.1; brief Part V 5.3; docs/AUTOMATION.md §2).
//
// Every database, observatory, source, agent, collector job and analytical workflow has a frequency. The default for
// everything that is not daily news is "monthly" = inside the monthly cycle. A change that runs something more often
// (or costs more) is only PROPOSED: the estimate (current and proposed frequency, extra runs, AI / external /
// infrastructure cost, planned month of the share, remaining budget, permitted or not) is stored with it and a Super
// Administrator confirms it. A change that does not fit is refused and recorded; it cannot be confirmed. Lowering a
// frequency is applied at once. Increasing frequency never happens automatically. SQL only (module rule R4).
import type { Db } from '../../db.js';
import { ledgerStatus, readBudget, shareOf, type Shares } from '../../ai/budget.js';
import { FREQUENCIES, TARGET_TYPES, COLLECTOR_JOB_NAMES, COLLECTOR_JOB_LABELS, DATABASE_IDS, OBSERVATORIES, WORKFLOWS, DEFAULT_AGENT_ESTIMATES, DEFAULT_AGENT_ESTIMATE,
  runsPerMonth, intervalDays, frequencyLabel, type Frequency, type TargetType } from './targets.js';

export interface PerRun { aiUsd: number; externalUsd: number; infraUsd: number; basis: string }
export interface Target {
  type: TargetType; id: string; label: string; mode: 'A' | 'B' | 'manual'; frequency: Frequency; customDays: number | null; frequencyLabel: string;
  runsPerMonth: number; locked: string | null; perRun: PerRun; share: keyof Shares | null; lastRunAt: string | null; nextDueAt: string | null;
  updatedBy: string | null; updatedAt: string | null; enabled?: boolean; tasks?: string[];
}
export interface Estimate {
  currentFrequency: Frequency; currentCustomDays: number | null; proposedFrequency: Frequency; proposedCustomDays: number | null;
  currentRunsPerMonth: number; proposedRunsPerMonth: number; additionalRuns: number;
  perRun: PerRun; additional: { aiUsd: number; externalUsd: number; infraUsd: number; totalUsd: number };
  share: keyof Shares; shareLimitUsd: number; plannedShareUsd: number; projectedMonthlyUsd: number; remainingBudgetUsd: number; operationalRemainingUsd: number;
  increase: boolean; permitted: boolean; reasons: string[]; note: string;
}

const round = (x: number) => Math.round(x * 100) / 100;
const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());
const NO_AI: PerRun = { aiUsd: 0, externalUsd: 0, infraUsd: 0, basis: 'Collects without AI between cycles (AI runs only inside a cycle); free and public sources only (connector guard); fixed-price server.' };

interface Stored { target_type: string; target_id: string; frequency: Frequency; custom_days: number | null; last_run_at: unknown; updated_by: string | null; updated_at: unknown }
async function stored(db: Db): Promise<Map<string, Stored>> {
  const rows = (await db.query<Stored>(`SELECT target_type, target_id, frequency, custom_days, last_run_at, updated_by, updated_at FROM auto_schedules`).catch(() => ({ rows: [] as Stored[] }))).rows;
  return new Map(rows.map((r) => [`${r.target_type}:${r.target_id}`, r]));
}

interface AgentRow { agent: string; tasks: string[]; enabled: boolean; workflow: string | null }
/** The agents of mode-B AI tasks (ai_tasks.agent), with their tasks and whether any task is switched on. */
export async function modeBAgents(db: Db): Promise<AgentRow[]> {
  return (await db.query<AgentRow>(`SELECT agent, array_agg(task ORDER BY task) AS tasks, bool_or(enabled) AS enabled, min(workflow) AS workflow
    FROM ai_tasks WHERE mode = 'B' AND agent IS NOT NULL GROUP BY agent ORDER BY agent`).catch(() => ({ rows: [] as AgentRow[] }))).rows;
}

/** An agent's AI cost per cycle: the larger of the recorded average (last three cycles with spend) and the planning figure. */
async function agentPerRun(db: Db, agent: string): Promise<PerRun> {
  const plan = DEFAULT_AGENT_ESTIMATES[agent] ?? DEFAULT_AGENT_ESTIMATE;
  const rec = (await db.query<{ avg: string | null; n: number }>(`SELECT avg(usd)::float AS avg, count(*)::int AS n FROM (
      SELECT cycle_id, sum(coalesce(actual_usd, reserved_usd)) AS usd FROM ai_ledger_entries WHERE agent = $1 AND cycle_id IS NOT NULL AND state <> 'held'
      GROUP BY cycle_id ORDER BY cycle_id DESC LIMIT 3) x`, [agent]).catch(() => ({ rows: [] as any[] }))).rows[0];
  const recorded = Number(rec?.avg ?? 0);
  return recorded > plan
    ? { aiUsd: round(recorded), externalUsd: 0, infraUsd: 0, basis: `Average AI cost of this agent in its last ${rec!.n} cycle(s) (recorded in the ledger).` }
    : { aiUsd: plan, externalUsd: 0, infraUsd: 0, basis: `Planning figure (US$${plan.toFixed(2)} a cycle) until the ledger has recorded higher real costs. Projection, not a measurement.` };
}

function nextDue(f: Frequency, customDays: number | null, last: unknown): string | null {
  const d = intervalDays(f, customDays);
  if (d == null) return null;
  return new Date(last ? new Date(last as string).getTime() + d * 864e5 : Date.now()).toISOString();
}

function build(type: TargetType, id: string, label: string, s: Stored | undefined, o: { mode?: 'A' | 'B'; perRun?: PerRun; share?: keyof Shares | null; locked?: string | null; frequency?: Frequency; extra?: Partial<Target> } = {}): Target {
  const frequency = s?.frequency ?? o.frequency ?? 'monthly';
  const customDays = s?.custom_days ?? null;
  return { type, id, label, mode: frequency === 'manual' ? 'manual' : o.mode ?? 'B', frequency, customDays, frequencyLabel: frequencyLabel(frequency, customDays),
    runsPerMonth: runsPerMonth(frequency, customDays), locked: o.locked ?? null, perRun: o.perRun ?? NO_AI, share: o.share ?? null,
    lastRunAt: iso(s?.last_run_at), nextDueAt: nextDue(frequency, customDays, s?.last_run_at), updatedBy: s?.updated_by ?? null, updatedAt: iso(s?.updated_at), ...(o.extra ?? {}) };
}

/** Every target of a type (or of all types except sources, which are many: ask for type=source). */
export async function listTargets(db: Db, type?: TargetType | null, o: { q?: string; limit?: number } = {}): Promise<Target[]> {
  const st = await stored(db);
  const out: Target[] = [];
  const want = (t: TargetType) => (type ? type === t : t !== 'source');
  if (want('database')) {
    const names = new Map((await db.query<{ id: string; name: string; status: string }>(`SELECT id, name, status FROM ds_datasets`).catch(() => ({ rows: [] as any[] }))).rows.map((r) => [r.id, r]));
    for (const id of DATABASE_IDS) {
      const d = names.get(id);
      out.push(build('database', id, d?.name ?? id, st.get(`database:${id}`), { extra: d?.status === 'retired' ? { locked: 'Retired: removed from the public platform; nothing is collected.' } : {} }));
    }
  }
  if (want('observatory')) for (const o2 of OBSERVATORIES) out.push(build('observatory', o2.id, o2.label, st.get(`observatory:${o2.id}`), { extra: { tasks: o2.datasets } }));
  if (want('agent')) for (const a of await modeBAgents(db)) {
    out.push(build('agent', a.agent, a.agent.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()), st.get(`agent:${a.agent}`),
      { perRun: await agentPerRun(db, a.agent), share: shareOf(a.workflow), extra: { enabled: a.enabled, tasks: a.tasks } }));
  }
  if (want('job')) for (const j of COLLECTOR_JOB_NAMES) out.push(build('job', j, COLLECTOR_JOB_LABELS[j] ?? j, st.get(`job:${j}`)));
  if (want('workflow')) for (const w of WORKFLOWS) out.push(build('workflow', w.id, w.label, w.locked ? undefined : st.get(`workflow:${w.id}`), { mode: w.mode, locked: w.locked, frequency: w.frequency }));
  if (type === 'source') {
    const rows = (await db.query<{ id: string; name: string; enabled: boolean; connector: string; access: string }>(`SELECT id, name, enabled, connector, access FROM src_sources
      WHERE ($1::text IS NULL OR id ILIKE '%' || $1 || '%' OR name ILIKE '%' || $1 || '%') ORDER BY name LIMIT $2`, [o.q?.trim() || null, Math.min(500, o.limit ?? 200)]).catch(() => ({ rows: [] as any[] }))).rows;
    for (const s of rows) out.push(build('source', s.id, s.name, st.get(`source:${s.id}`), { extra: { enabled: s.enabled } }));
  }
  return out;
}

/** One target, or null when it does not exist. */
export async function getTarget(db: Db, type: TargetType, id: string): Promise<Target | null> {
  if (!(TARGET_TYPES as readonly string[]).includes(type)) return null;
  const list = type === 'source' ? (await listTargets(db, 'source', { q: id, limit: 500 })).filter((t) => t.id === id) : await listTargets(db, type);
  return list.find((t) => t.id === id) ?? null;
}

/** What the agents of a share are planned to cost a month (each at its frequency), optionally with one agent changed. */
async function plannedShareUsd(db: Db, share: keyof Shares, change?: { id: string; frequency: Frequency; customDays: number | null }) {
  let total = 0;
  for (const a of await listTargets(db, 'agent')) {
    if (a.share !== share) continue;
    const runs = change && change.id === a.id ? runsPerMonth(change.frequency, change.customDays) : a.runsPerMonth;
    total += runs * a.perRun.aiUsd;
  }
  return round(total);
}

/** The cost estimate of a proposed frequency (nothing is changed). */
export async function estimateChange(db: Db, t: Target, proposed: Frequency, proposedCustomDays: number | null): Promise<Estimate> {
  const cur = t.runsPerMonth, next = runsPerMonth(proposed, proposedCustomDays);
  const additionalRuns = next - cur;
  const p = t.perRun;
  const add = { aiUsd: round(Math.max(0, additionalRuns) * p.aiUsd), externalUsd: round(Math.max(0, additionalRuns) * p.externalUsd), infraUsd: round(Math.max(0, additionalRuns) * p.infraUsd), totalUsd: 0 };
  add.totalUsd = round(add.aiUsd + add.externalUsd + add.infraUsd);
  const share: keyof Shares = t.share ?? 'monthlyCycle';
  const b = await readBudget(db, true);
  const status = await ledgerStatus(db);
  const shareRow = status.shares.find((s) => s.key === share);
  const shareRemaining = round(shareRow?.remainingUsd ?? 0);
  const opRemaining = round(status.operational.remainingUsd);
  const planned = await plannedShareUsd(db, share, t.type === 'agent' ? { id: t.id, frequency: proposed, customDays: proposedCustomDays } : undefined);
  const remaining = round(Math.min(shareRemaining, opRemaining));
  const reasons: string[] = [];
  if (planned > b.shares[share] + 1e-9) reasons.push(`The planned monthly AI cost of the ${share} share would be US$${planned.toFixed(2)}, above its US$${b.shares[share].toFixed(2)} (docs/COST-CONTROLS.md).`);
  if (add.totalUsd > remaining + 1e-9) reasons.push(`The additional cost (US$${add.totalUsd.toFixed(2)}) does not fit what remains this month (US$${remaining.toFixed(2)}).`);
  const increase = next > cur || add.totalUsd > 0;
  return {
    currentFrequency: t.frequency, currentCustomDays: t.customDays, proposedFrequency: proposed, proposedCustomDays: proposed === 'custom' ? proposedCustomDays : null,
    currentRunsPerMonth: cur, proposedRunsPerMonth: next, additionalRuns, perRun: p, additional: add,
    share, shareLimitUsd: b.shares[share], plannedShareUsd: planned, projectedMonthlyUsd: round(planned + (t.type === 'agent' ? 0 : add.totalUsd)),
    remainingBudgetUsd: remaining, operationalRemainingUsd: opRemaining, increase, permitted: !reasons.length, reasons,
    note: 'Projection, not a measurement. Executions a month: daily 30, weekly 4, biweekly 2, monthly 1, manual 0, custom ⌈30 / N⌉.',
  };
}

export class ScheduleError extends Error { constructor(public code: 'not_found' | 'locked' | 'unchanged' | 'invalid' | 'refused' | 'not_awaiting', msg: string, public estimate?: Estimate) { super(msg); } }

const cleanCustom = (f: Frequency, d: unknown) => (f === 'custom' ? Math.max(1, Math.min(366, Math.floor(Number(d) || 0))) || null : null);

async function apply(db: Db, t: Target, f: Frequency, customDays: number | null, by: string) {
  await db.query(`INSERT INTO auto_schedules (target_type, target_id, frequency, custom_days, updated_by, updated_at) VALUES ($1,$2,$3,$4,$5, now())
    ON CONFLICT (target_type, target_id) DO UPDATE SET frequency = EXCLUDED.frequency, custom_days = EXCLUDED.custom_days, updated_by = EXCLUDED.updated_by, updated_at = now()`,
    [t.type, t.id, f, customDays, by]);
}

const CHANGE_COLS = `id::int AS id, target_type, target_id, target_label, current_frequency, current_custom_days, proposed_frequency, proposed_custom_days, increase, estimate, permitted, status, reason,
  proposed_by, proposed_at, decided_by, decided_at, decision_note`;
export const listChanges = async (db: Db, o: { status?: string | null; limit?: number } = {}) =>
  (await db.query<any>(`SELECT ${CHANGE_COLS} FROM auto_schedule_changes WHERE ($1::text IS NULL OR status = $1) ORDER BY id DESC LIMIT $2`, [o.status ?? null, Math.min(500, o.limit ?? 100)])).rows
    .map((r) => ({ ...r, proposed_at: iso(r.proposed_at), decided_at: iso(r.decided_at) }));
const changeById = async (db: Db, id: number) => (await db.query<any>(`SELECT ${CHANGE_COLS} FROM auto_schedule_changes WHERE id = $1`, [id])).rows[0] ?? null;

/**
 * An administrator proposes a frequency. Lower or equal cost → applied now ('applied'). An increase → recorded as
 * 'awaiting_confirmation' (a Super Administrator confirms) or 'refused' when it does not fit (ScheduleError 'refused').
 */
export async function proposeChange(db: Db, i: { type: TargetType; id: string; frequency: Frequency; customDays?: number | null; reason: string; by: string; byId?: string | null }) {
  if (!(FREQUENCIES as readonly string[]).includes(i.frequency)) throw new ScheduleError('invalid', 'unknown frequency');
  const t = await getTarget(db, i.type, i.id);
  if (!t) throw new ScheduleError('not_found', 'no such target');
  if (t.locked) throw new ScheduleError('locked', t.locked);
  const custom = cleanCustom(i.frequency, i.customDays);
  if (i.frequency === 'custom' && !custom) throw new ScheduleError('invalid', 'a custom frequency needs a number of days (1–366)');
  if (t.frequency === i.frequency && (t.customDays ?? null) === custom) throw new ScheduleError('unchanged', 'This is already the frequency.');
  const e = await estimateChange(db, t, i.frequency, custom);
  const status = !e.increase ? 'applied' : e.permitted ? 'awaiting_confirmation' : 'refused';
  const row = await db.transaction(async (tx) => {
    if (status !== 'refused') await tx.query(`UPDATE auto_schedule_changes SET status = 'superseded', decided_at = now(), decided_by = $3, decision_note = 'A newer proposal for the same target'
      WHERE target_type = $1 AND target_id = $2 AND status = 'awaiting_confirmation'`, [t.type, t.id, i.by]);
    const id = (await tx.query<{ id: number }>(`INSERT INTO auto_schedule_changes (target_type, target_id, target_label, current_frequency, current_custom_days, proposed_frequency, proposed_custom_days,
        increase, estimate, permitted, status, reason, proposed_by, proposed_by_id, decided_by, decided_at, decision_note)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12,$13,$14, CASE WHEN $11 IN ('applied','refused') THEN $13 END, CASE WHEN $11 IN ('applied','refused') THEN now() END,
        CASE $11 WHEN 'applied' THEN 'Lower frequency or cost: applied at once' WHEN 'refused' THEN 'Refused: the projected cost does not fit the budget' END) RETURNING id::int AS id`,
      [t.type, t.id, t.label, t.frequency, t.customDays, i.frequency, custom, e.increase, JSON.stringify(e), e.permitted, status, i.reason.trim(), i.by, i.byId ?? null])).rows[0]!.id;
    if (status === 'applied') await apply(tx, t, i.frequency, custom, i.by);
    return id;
  });
  const change = await changeById(db, row);
  if (status === 'refused') throw new ScheduleError('refused', e.reasons.join(' '), e);
  return change;
}

/** A Super Administrator confirms a proposed increase. The estimate is computed again; if it no longer fits: refused. */
export async function confirmChange(db: Db, id: number, i: { by: string; byId?: string | null; note?: string | null }) {
  const c = await changeById(db, id);
  if (!c) throw new ScheduleError('not_found', 'no such change');
  if (c.status !== 'awaiting_confirmation') throw new ScheduleError('not_awaiting', `This change is ${c.status.replace(/_/g, ' ')}.`);
  const t = await getTarget(db, c.target_type, c.target_id);
  if (!t) throw new ScheduleError('not_found', 'the target no longer exists');
  if (t.locked) throw new ScheduleError('locked', t.locked);
  const e = await estimateChange(db, { ...t, frequency: c.current_frequency, customDays: c.current_custom_days, runsPerMonth: runsPerMonth(c.current_frequency, c.current_custom_days) }, c.proposed_frequency, c.proposed_custom_days);
  if (!e.permitted) {
    await db.query(`UPDATE auto_schedule_changes SET status = 'refused', estimate = $2::jsonb, permitted = false, decided_by = $3, decided_by_id = $4, decided_at = now(), decision_note = $5 WHERE id = $1`,
      [id, JSON.stringify(e), i.by, i.byId ?? null, `Refused at confirmation: ${e.reasons.join(' ')}`.slice(0, 1000)]);
    throw new ScheduleError('refused', e.reasons.join(' '), e);
  }
  await db.transaction(async (tx) => {
    await tx.query(`UPDATE auto_schedule_changes SET status = 'confirmed', estimate = $2::jsonb, decided_by = $3, decided_by_id = $4, decided_at = now(), decision_note = $5 WHERE id = $1`,
      [id, JSON.stringify(e), i.by, i.byId ?? null, i.note?.trim() || 'Confirmed with the cost estimate shown']);
    await apply(tx, t, c.proposed_frequency, c.proposed_custom_days, i.by);
  });
  return changeById(db, id);
}

export async function cancelChange(db: Db, id: number, i: { by: string; byId?: string | null; note?: string | null }) {
  const r = (await db.query(`UPDATE auto_schedule_changes SET status = 'cancelled', decided_by = $2, decided_by_id = $3, decided_at = now(), decision_note = $4 WHERE id = $1 AND status = 'awaiting_confirmation' RETURNING id`,
    [id, i.by, i.byId ?? null, i.note?.trim() || 'Cancelled'])).rows.length;
  if (!r) throw new ScheduleError('not_awaiting', 'Only a change awaiting confirmation can be cancelled.');
  return changeById(db, id);
}

/** The frequency of one target (default monthly); used by the worker and the cycle. */
export async function frequencyOf(db: Db, type: TargetType, id: string): Promise<{ frequency: Frequency; customDays: number | null; lastRunAt: Date | null }> {
  const r = (await db.query<Stored>(`SELECT frequency, custom_days, last_run_at FROM auto_schedules WHERE target_type = $1 AND target_id = $2`, [type, id]).catch(() => ({ rows: [] as Stored[] }))).rows[0];
  return { frequency: r?.frequency ?? 'monthly', customDays: r?.custom_days ?? null, lastRunAt: r?.last_run_at ? new Date(r.last_run_at as string) : null };
}
/** Targets of a type set to "manual" (left out of the monthly cycle). */
export async function manualTargets(db: Db, type: TargetType): Promise<string[]> {
  return (await db.query<{ target_id: string }>(`SELECT target_id FROM auto_schedules WHERE target_type = $1 AND frequency = 'manual'`, [type]).catch(() => ({ rows: [] as any[] }))).rows.map((r) => r.target_id);
}
/** Targets run between cycles that are due now (more frequent than monthly; jobs are scheduled by the worker itself). */
export async function dueInterim(db: Db, now = new Date()): Promise<{ type: TargetType; id: string }[]> {
  const rows = (await db.query<Stored>(`SELECT target_type, target_id, frequency, custom_days, last_run_at FROM auto_schedules WHERE frequency IN ('daily','weekly','biweekly','custom') AND target_type <> 'job'`)
    .catch(() => ({ rows: [] as Stored[] }))).rows;
  return rows.filter((r) => {
    const d = intervalDays(r.frequency, r.custom_days)!;
    return !r.last_run_at || now.getTime() - new Date(r.last_run_at as string).getTime() >= d * 864e5 - 5 * 60_000;
  }).map((r) => ({ type: r.target_type as TargetType, id: r.target_id }));
}
export async function markRun(db: Db, type: TargetType, id: string, at = new Date()) {
  await db.query(`INSERT INTO auto_schedules (target_type, target_id, last_run_at, updated_by) VALUES ($1,$2,$3,'scheduler')
    ON CONFLICT (target_type, target_id) DO UPDATE SET last_run_at = EXCLUDED.last_run_at`, [type, id, at.toISOString()]);
}

/** The cycle's AI estimate: the agents of the monthly-cycle share that would run in it (switched on, not manual). */
export async function cycleEstimate(db: Db, agents?: string[] | null) {
  let usd = 0;
  const parts: { agent: string; usd: number }[] = [];
  for (const a of await listTargets(db, 'agent')) {
    if (a.share !== 'monthlyCycle' || !a.enabled || a.frequency === 'manual' || (agents && !agents.includes(a.id))) continue;
    usd += a.perRun.aiUsd; parts.push({ agent: a.id, usd: a.perRun.aiUsd });
  }
  return { usd: round(usd), parts };
}
