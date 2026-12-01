// AI Agent Management centre (aipolicy 2.0 Phase 4, WP4.4; brief Part VII 7.5; docs/AGENTS-AND-APPROVALS.md). Mounted at
// /admin/api/agents; the route table guards it with the `automation` area (reading = automation:view, changes =
// automation:edit: Super Administrators and Administrators).
//
//   GET  /                     every AI agent (one row per task of the registry ai_tasks): status, mode, model (assigned
//                              or the routing default), prompt version, cost this month against its share, success rate,
//                              last run and last error; the global AI switch; the logical agents of brief Part V 5.1
//   GET  /:task                one agent: the above plus its recent runs, recent outputs (ai_operations), errors and the
//                              history of every change (ai_task_history)
//   GET  /:task/estimate       ?model=&enabled=1  the cost estimate of a change (per run and per month, against the share
//                              and the operational cap), labelled as an estimate with its basis
//   PUT  /:task                { enabled?, model?, reason, confirm? }
//
// Rules (owner, 30 Nov 2026; brief 5.4, 6.5, 7.5):
//   * Switching an agent ON and changing its MODEL: Super Administrator only (capability ai:switch_on), with the cost
//     estimate shown first (a call without `confirm: true` answers 409 confirm_estimate with the estimate).
//   * Switching an agent on is REFUSED while the global AI switch is off (paused). This page never switches AI on: that
//     is the owner's own "switch AI on" in the Cost Control Centre / AI & automation.
//   * Switching an agent on is refused when its estimated monthly cost exceeds what is left of the operational cap.
//   * A model must be in the catalogue with a confirmed price, available and not disabled (the gateway's own rule).
//     Nothing here picks a model by itself: no automatic escalation.
//   * Switching an agent OFF lowers spending: every Administrator may do it.
//   * Every change needs a reason, writes ai_task_history and the activity log. Live data only; the demo build has its
//     own labelled sample data (admin/src/demo-agents.js).
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { can } from './permissions.js';
import { readAiControl } from '../ai/control.js';
import { readAiTasks, writeAiTask, clearAiTaskCache, type AiTask } from '../ai/tasks.js';
import { readCatalogue, usable, type ModelRow } from '../ai/catalogue.js';
import { ledgerStatus, shareOf, periodOf } from '../ai/budget.js';
import { getPrompt } from '../ai/prompts.js';
import { DEFAULT_ROUTING, type Routing } from '../ai/llm.js';

type Db = Deps['db'];
const r6 = (x: unknown) => Math.round(Number(x ?? 0) * 1e6) / 1e6;
const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());
const likeEscape = (s: string) => s.replace(/[\\%_]/g, (m) => '\\' + m);
/** Runs a month assumed when an agent has no history (an assumption, shown as such). */
export const DEFAULT_RUNS_PER_MONTH: Record<AiTask['mode'], number> = { A: 150, B: 20, C: 0, manual: 5 };
const DEFAULT_TOKENS = { input: 4000, output: 1500 };
export const MODE_LABEL: Record<AiTask['mode'], string> = { A: 'Mode A: daily news', B: 'Mode B: monthly cycle', C: 'Mode C: Ask aipolicy (paying subscribers)', manual: 'Manual: started by a person' };

export async function readRouting(db: Db): Promise<Routing> {
  const r = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'ai.routing'`).catch(() => ({ rows: [] as { value: any }[] }))).rows[0]?.value ?? {};
  return { routine: typeof r.routine === 'string' ? r.routine : DEFAULT_ROUTING.routine, complex: typeof r.complex === 'string' ? r.complex : DEFAULT_ROUTING.complex };
}

/** The model a task would use: assigned by name, else the routing default of the primary provider (the gateway's rule). */
export function effectiveModel(t: AiTask, routing: Routing, order: string[], openaiDefault: string | null) {
  if (t.model) return { model: t.model, source: 'assigned' as const, label: `${t.model} (assigned by name)` };
  if ((order[0] ?? 'anthropic') === 'anthropic') {
    const m = t.complexity === 'complex' ? routing.complex : routing.routine;
    return { model: m, source: 'routing' as const, label: `${m} (routing default for ${t.complexity} tasks)` };
  }
  const m = t.openai_model ?? openaiDefault ?? null;
  return { model: m, source: 'routing' as const, label: m ? `${m} (OpenAI default)` : 'no model configured' };
}

const priceLine = (m: ModelRow | undefined) => (m && usable(m) ? { input: m.input_usd_per_mtok!, output: m.output_usd_per_mtok! } : null);

/** History of one task (its own name and every name below it): runs, success, tokens, cost. */
async function usage(db: Db, task: string) {
  const p = [task, likeEscape(task) + '.%'];
  const r = (await db.query<any>(`SELECT
      count(*) FILTER (WHERE at >= date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')::int AS month_runs,
      count(*) FILTER (WHERE ok AND at >= date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')::int AS month_ok,
      coalesce(sum(cost_usd) FILTER (WHERE at >= date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'), 0) AS month_usd,
      count(*) FILTER (WHERE at >= now() - interval '30 days')::int AS runs_30d,
      count(*) FILTER (WHERE at >= now() - interval '90 days')::int AS runs_90d,
      count(*) FILTER (WHERE ok AND at >= now() - interval '90 days')::int AS ok_90d,
      avg(input_tokens) FILTER (WHERE ok AND at >= now() - interval '90 days') AS avg_in,
      avg(output_tokens) FILTER (WHERE ok AND at >= now() - interval '90 days') AS avg_out,
      max(at) AS last_at
    FROM ai_runs WHERE task = $1 OR task LIKE $2`, p)).rows[0];
  const last = (await db.query<any>(`SELECT at, ok, model, prompt_version, error FROM ai_runs WHERE task = $1 OR task LIKE $2 ORDER BY at DESC, id DESC LIMIT 1`, p)).rows[0];
  const lastErr = (await db.query<any>(`SELECT at, model, error FROM ai_runs WHERE (task = $1 OR task LIKE $2) AND NOT ok ORDER BY at DESC, id DESC LIMIT 1`, p)).rows[0];
  const ledgerErr = (await db.query<any>(`SELECT created_at AS at, model, error FROM ai_ledger_entries WHERE (task = $1 OR task LIKE $2) AND error IS NOT NULL ORDER BY created_at DESC, id DESC LIMIT 1`, p).catch(() => ({ rows: [] as any[] }))).rows[0];
  const err = [lastErr, ledgerErr].filter(Boolean).sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())[0];
  return {
    month: { runs: r.month_runs, ok: r.month_ok, failed: r.month_runs - r.month_ok, usd: r6(r.month_usd) },
    runs30d: r.runs_30d, runs90d: r.runs_90d,
    successRate: r.runs_90d ? Math.round((r.ok_90d / r.runs_90d) * 1000) / 10 : null,
    avgTokens: r.avg_in == null ? null : { input: Math.round(Number(r.avg_in)), output: Math.round(Number(r.avg_out)) },
    lastRun: last ? { at: iso(last.at), ok: last.ok, model: last.model, prompt_version: last.prompt_version } : null,
    lastError: err ? { at: iso(err.at), model: err.model ?? null, error: String(err.error ?? '').slice(0, 300) } : null,
  };
}

export interface Estimate {
  model: string | null; priced: boolean; perRunUsd: number | null; runsPerMonth: number; monthlyUsd: number | null;
  basis: { tokens: 'history' | 'assumption'; runs: 'history' | 'assumption'; inputTokens: number; outputTokens: number };
  share: { key: string; limitUsd: number; spentUsd: number; remainingUsd: number } | null;
  operational: { capUsd: number; spentUsd: number; remainingUsd: number };
  withinBudget: boolean | null; note: string;
}

export function agentsAdmin(deps: Deps) {
  const { db, cfg } = deps;
  const app = new Hono<AdminEnv>();
  const by = (c: any) => c.get('staff').name as string;

  const profiles = async () => new Map((await db.query<any>(`SELECT task, purpose, prompt_name, schedule FROM ai_tasks`).catch(() => ({ rows: [] as any[] }))).rows.map((r) => [r.task, r]));

  async function estimate(t: AiTask, model: string | null): Promise<Estimate> {
    const u = await usage(db, t.task);
    const cat = await readCatalogue(db);
    const price = priceLine(cat.find((m) => m.model === model));
    const tokens = u.avgTokens ?? { input: DEFAULT_TOKENS.input, output: t.max_output_tokens ?? DEFAULT_TOKENS.output };
    const runs = u.runs30d > 0 ? u.runs30d : DEFAULT_RUNS_PER_MONTH[t.mode];
    const perRun = price ? r6((tokens.input * price.input + tokens.output * price.output) / 1e6) : null;
    const monthly = perRun == null ? null : Math.round(perRun * runs * 100) / 100;
    const st = await ledgerStatus(db, periodOf());
    const sk = t.ledger === 'ask' ? null : shareOf(t.workflow);
    const sh = sk ? st.shares.find((s: any) => s.key === sk) : null;
    const opRemaining = Math.max(0, r6(st.operational.capUsd - st.operational.spentUsd - st.operational.reservedUsd));
    const within = monthly == null ? null : t.ledger === 'ask' ? true : monthly <= opRemaining && (!sh || monthly <= sh.remainingUsd);
    return { model, priced: !!price, perRunUsd: perRun, runsPerMonth: runs, monthlyUsd: monthly,
      basis: { tokens: u.avgTokens ? 'history' : 'assumption', runs: u.runs30d > 0 ? 'history' : 'assumption', inputTokens: tokens.input, outputTokens: tokens.output },
      share: sh ? { key: sh.key, limitUsd: sh.limitUsd, spentUsd: r6(sh.spentUsd), remainingUsd: r6(sh.remainingUsd) } : null,
      operational: { capUsd: st.operational.capUsd, spentUsd: r6(st.operational.spentUsd), remainingUsd: opRemaining }, withinBudget: within,
      note: price ? 'An estimate, not a measurement: average tokens of the last 90 days (or an assumption) × the catalogue price × runs of the last 30 days (or an assumption for its mode). The gateway still reserves every request against the ledgers.'
        : `${model ?? 'This model'} has no confirmed price in the model catalogue: the gateway refuses it, so no cost can be estimated. Enter its price from the provider's current price list in the Cost Control Centre first.` };
  }

  async function row(t: AiTask, ctx: { paused: boolean; routing: Routing; prof: Map<string, any>; schedules: Map<string, any>; shares: any[] }) {
    const p = ctx.prof.get(t.task) ?? {};
    const sch = t.agent ? ctx.schedules.get(t.agent) : null;
    const u = await usage(db, t.task);
    const prompt = p.prompt_name ? await getPrompt(db, p.prompt_name).then((x) => ({ name: p.prompt_name, version: x.version, source: x.source })).catch(() => ({ name: p.prompt_name, version: null, source: 'missing' })) : null;
    const sk = t.ledger === 'ask' ? null : shareOf(t.workflow);
    const sh = sk ? ctx.shares.find((s) => s.key === sk) : null;
    return { task: t.task, label: t.label, purpose: p.purpose ?? null, schedule: p.schedule ?? null, module: t.area, pillar: t.pillar, agent: t.agent, workflow: t.workflow,
      mode: t.mode, mode_label: MODE_LABEL[t.mode], ledger: t.ledger, enabled: t.enabled,
      // The schedule of the logical agent (WP4.1, auto_schedules; docs/AUTOMATION.md §2). No row = the default of its mode.
      frequency: sch ? { value: sch.frequency, custom_days: sch.custom_days ?? null, source: 'schedule', last_run_at: iso(sch.last_run_at) }
        : { value: t.mode === 'A' ? 'daily' : t.mode === 'B' ? 'monthly' : t.mode === 'C' ? 'on request' : 'manual', custom_days: null, source: 'default', last_run_at: null },
      status: !t.enabled ? 'off' : ctx.paused ? 'waiting_for_ai_switch' : 'on',
      model: effectiveModel(t, ctx.routing, cfg.ai.order, cfg.ai.openai?.model ?? null), assigned_model: t.model, complexity: t.complexity,
      limits: { max_output_tokens: t.max_output_tokens, daily_usd: t.daily_usd, monthly_usd: t.monthly_usd, max_calls_per_day: t.max_calls_per_day },
      prompt, cost: { monthUsd: u.month.usd, share: sh ? { key: sh.key, limitUsd: sh.limitUsd, spentUsd: r6(sh.spentUsd) } : null, ledger: t.ledger },
      runs: u.month, successRate: u.successRate, runs90d: u.runs90d, lastRun: u.lastRun, lastError: u.lastError, updated_by: t.updated_by, updated_at: t.updated_at };
  }

  async function context() {
    const control = await readAiControl(db, !!cfg.ai.startPaused, true);
    const st = await ledgerStatus(db, periodOf());
    const schedules = new Map<string, any>((await db.query<any>(`SELECT target_id, frequency, custom_days, last_run_at FROM auto_schedules WHERE target_type = 'agent'`).catch(() => ({ rows: [] as any[] }))).rows.map((r) => [r.target_id, r]));
    return { control, st, ctx: { paused: control.paused, routing: await readRouting(db), prof: await profiles(), schedules, shares: st.shares as any[] } };
  }
  /** The open monthly cycle (WP4.2, mb_cycles): Mode-B tasks pass the gateway only while its AI window is open. */
  const openCycle = async () => {
    const r = (await db.query<any>(`SELECT id::int AS id, kind, period, ai_state, current_stage FROM mb_cycles WHERE status = 'running' ORDER BY id DESC LIMIT 1`).catch(() => ({ rows: [] as any[] }))).rows[0];
    return r ? { open: true, id: r.id, kind: r.kind, period: r.period, ai_state: r.ai_state, stage: r.current_stage, link: '#/automation/cycle' } : { open: false, link: '#/automation/cycle' };
  };
  const canManage = (c: any) => can(c.get('staff').accountRole, 'ai:switch_on');
  const canSwitchOff = (c: any) => can(c.get('staff').accountRole, 'automation:edit');

  app.get('/', async (c) => {
    const { control, st, ctx } = await context();
    const tasks = await readAiTasks(db, true);
    const items: Awaited<ReturnType<typeof row>>[] = [];
    for (const t of tasks) items.push(await row(t, ctx));
    const logical = [...new Set(items.map((i) => i.agent ?? '(none)'))].sort().map((a) => {
      const xs = items.filter((i) => (i.agent ?? '(none)') === a);
      return { agent: a, tasks: xs.map((x) => x.task), on: xs.filter((x) => x.enabled).length, monthUsd: r6(xs.reduce((s, x) => s + x.cost.monthUsd, 0)) };
    });
    return c.json({ live: true, generated_at: new Date().toISOString(),
      ai: { paused: control.paused, capUsd: st.operational.capUsd, spentUsd: r6(st.operational.spentUsd), reservedUsd: r6(st.operational.reservedUsd), where: '#/cost-control' },
      cycle: await openCycle(), routing: ctx.routing, shares: st.shares, agents: items, logical, schedules_link: '#/automation/schedules',
      counts: { total: items.length, on: items.filter((i) => i.enabled).length, off: items.filter((i) => !i.enabled).length, failing: items.filter((i) => i.runs.failed > 0).length },
      can: { manage: canManage(c), switch_off: canSwitchOff(c) },
      rules: ['AI is switched on only by the owner (the exact words "switch AI on"); while it is off no agent can be switched on.',
        'Switching an agent on and changing its model: Super Administrator only, after the cost estimate is shown. Switching off: every Administrator.',
        'Routine tasks use the cheapest Claude model, tasks marked complex the mid model; a model is changed only by a person, never automatically.',
        'Every agent other than daily news and the monthly cycle starts switched off. Every change needs a reason and is in the activity log.',
        'Mode B agents run only while a monthly cycle has its AI window open; their frequency is set in Schedules & modes (a more frequent schedule needs the Super Administrator\'s confirmation of its cost).'] });
  });

  const taskOf = async (name: string) => (await readAiTasks(db, true)).find((t) => t.task === name) ?? null;

  app.get('/:task', async (c) => {
    const t = await taskOf(c.req.param('task'));
    if (!t) return c.json({ error: 'not_found' }, 404);
    const { ctx } = await context();
    const like = [t.task, likeEscape(t.task) + '.%'];
    const runs = (await db.query<any>(`SELECT id::int AS id, task, provider, model, ok, error, input_tokens, output_tokens, ms, prompt_version, cost_usd, at FROM ai_runs WHERE task = $1 OR task LIKE $2 ORDER BY at DESC, id DESC LIMIT 25`, like)).rows
      .map((r) => ({ ...r, cost_usd: r.cost_usd == null ? null : r6(r.cost_usd), at: iso(r.at), error: r.error ? String(r.error).slice(0, 300) : null }));
    const outputs = (await db.query<any>(`SELECT id::int AS id, task, dataset, subject_type, subject_id, field, state, prompt_version, model, cost_usd, decided_by, decided_at, created_at FROM ai_operations WHERE task = $1 OR task LIKE $2 ORDER BY created_at DESC, id DESC LIMIT 25`, like)).rows
      .map((r) => ({ ...r, cost_usd: r.cost_usd == null ? null : r6(r.cost_usd), created_at: iso(r.created_at), decided_at: iso(r.decided_at) }));
    const errors = (await db.query<any>(`SELECT id::int AS id, provider, model, error, reserved_usd, actual_usd, created_at, reviewed_by FROM ai_ledger_entries WHERE (task = $1 OR task LIKE $2) AND error IS NOT NULL ORDER BY created_at DESC, id DESC LIMIT 25`, like)).rows
      .map((r) => ({ ...r, reserved_usd: r6(r.reserved_usd), actual_usd: r.actual_usd == null ? null : r6(r.actual_usd), created_at: iso(r.created_at) }));
    const history = (await db.query<any>(`SELECT id::int AS id, previous, next, reason, changed_by, changed_at FROM ai_task_history WHERE task = $1 ORDER BY changed_at DESC, id DESC LIMIT 50`, [t.task])).rows
      .map((r) => ({ ...r, changed_at: iso(r.changed_at) }));
    const models = (await readCatalogue(db)).map((m) => ({ model: m.model, provider: m.provider, usable: usable(m), price_confirmed: m.price_confirmed, input_usd_per_mtok: m.input_usd_per_mtok, output_usd_per_mtok: m.output_usd_per_mtok, note: m.note }));
    // The daily news window (WP4.3, migration 298 news_daily_runs; docs/NEWS-DAILY.md): per day the articles produced, the
    // shortfall reason and the cost, for the Mode A news agents.
    const dailyRuns = t.workflow === 'daily_news' || t.task.startsWith('news.')
      ? (await db.query<any>(`SELECT day, status, window_label, target, produced, held, shortfall, reason, ai_calls, cost_usd, budget_usd, finished_at FROM news_daily_runs ORDER BY day DESC LIMIT 14`).catch(() => ({ rows: [] as any[] }))).rows
        .map((d) => ({ ...d, day: d.day instanceof Date ? d.day.toISOString().slice(0, 10) : String(d.day).slice(0, 10), cost_usd: r6(d.cost_usd), budget_usd: d.budget_usd == null ? null : r6(d.budget_usd), finished_at: iso(d.finished_at) }))
      : null;
    const r = await row(t, ctx);
    return c.json({ agent: r, runs, outputs, errors, history, models, daily_runs: dailyRuns, daily_runs_link: dailyRuns ? '#/aipolicy-news/daily-runs' : null, estimate: await estimate(t, r.model.model),
      can: { manage: canManage(c), switch_off: canSwitchOff(c), switch_on: canManage(c) && !ctx.paused }, ai: { paused: ctx.paused } });
  });

  app.get('/:task/estimate', async (c) => {
    const t = await taskOf(c.req.param('task'));
    if (!t) return c.json({ error: 'not_found' }, 404);
    const routing = await readRouting(db);
    const want = c.req.query('model');
    if (want && !/^[A-Za-z0-9._:-]{2,80}$/.test(want)) return c.json({ error: 'invalid', field: 'model' }, 400);
    const model = want || effectiveModel(t, routing, cfg.ai.order, cfg.ai.openai?.model ?? null).model;
    return c.json(await estimate(t, model));
  });

  const body = z.object({ enabled: z.boolean().optional(), model: z.string().trim().regex(/^[A-Za-z0-9._:-]{2,80}$/).nullable().optional(),
    reason: z.string().trim().min(3).max(500), confirm: z.boolean().optional() }).strict();

  app.put('/:task', async (c) => {
    const t = await taskOf(c.req.param('task'));
    if (!t) return c.json({ error: 'not_found' }, 404);
    const b = body.safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', message: 'A reason (at least 3 characters) is required.' }, 400);
    const d = b.data;
    const switchingOn = d.enabled === true && !t.enabled;
    const modelChange = d.model !== undefined && d.model !== t.model;
    if (d.enabled === undefined && d.model === undefined) return c.json({ error: 'invalid', message: 'Nothing to change.' }, 400);
    if ((switchingOn || modelChange) && !canManage(c))
      return c.json({ error: 'not_allowed', capability: 'ai:switch_on', message: 'Only a Super Administrator switches an agent on or changes its model.' }, 403);
    if (d.enabled === false && !canSwitchOff(c)) return c.json({ error: 'not_allowed', capability: 'automation:edit' }, 403);
    const control = await readAiControl(db, !!cfg.ai.startPaused, true);
    if (switchingOn && control.paused)
      return c.json({ error: 'ai_paused', message: 'AI is switched off for the whole platform. No agent can be switched on until the owner switches AI on (Cost Control Centre). Nothing was changed.' }, 409);
    if (modelChange && d.model) {
      const m = (await readCatalogue(db)).find((x) => x.model === d.model);
      if (!m || !usable(m)) return c.json({ error: 'unpriced', message: `${d.model} is not an available model of the catalogue with a confirmed price: enter its price from the provider's current price list first.` }, 400);
    }
    // The estimate of the state after the change, shown before anything is saved.
    const after = { ...t, model: modelChange ? (d.model ?? null) : t.model };
    const est = await estimate(after, effectiveModel(after, await readRouting(db), cfg.ai.order, cfg.ai.openai?.model ?? null).model);
    if (switchingOn || modelChange) {
      if (switchingOn && est.withinBudget === false)
        return c.json({ error: 'over_budget', estimate: est, message: `The estimated monthly cost ($${est.monthlyUsd?.toFixed(2)}) is more than what is left of the operational budget or the agent's share. Nothing was changed.` }, 409);
      if (switchingOn && !est.priced) return c.json({ error: 'unpriced', estimate: est, message: est.note }, 409);
      if (!d.confirm) return c.json({ error: 'confirm_estimate', estimate: est, message: 'Read the cost estimate, then confirm the change.' }, 409);
    }
    if (d.enabled !== undefined && d.enabled !== t.enabled) await writeAiTask(db, t.task, { enabled: d.enabled }, d.reason, by(c));
    if (modelChange) {
      await db.query(`UPDATE ai_tasks SET model = $2, updated_by = $3, updated_at = now() WHERE task = $1`, [t.task, d.model ?? null, by(c)]);
      await db.query(`INSERT INTO ai_task_history (task, previous, next, reason, changed_by) VALUES ($1, $2::jsonb, $3::jsonb, $4, $5)`,
        [t.task, JSON.stringify({ model: t.model }), JSON.stringify({ model: d.model ?? null, estimate_monthly_usd: est.monthlyUsd }), d.reason, by(c)]);
      clearAiTaskCache();
    }
    const now = await taskOf(t.task);
    await audit(deps, c.get('staff'), d.enabled === false ? 'switched off an AI agent (Agent Management centre)' : switchingOn ? 'switched on an AI agent (Agent Management centre)' : 'changed an AI agent (Agent Management centre)',
      `${t.task} — ${d.reason}`, { before: { enabled: t.enabled, model: t.model }, after: { enabled: now?.enabled, model: now?.model }, estimate_monthly_usd: est.monthlyUsd });
    return c.json({ ok: true, task: t.task, enabled: now?.enabled, model: now?.model ?? null, estimate: est });
  });

  return app;
}
