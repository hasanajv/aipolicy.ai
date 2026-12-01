// Cost Control Centre (brief Part VII 7.8; aipolicy 2.0 Phase 1; docs/COST-CONTROLS.md §8). Mounted at
// /admin/api/cost-control; the route table guards it with the `finance` area: reading = finance:view, every change =
// finance:edit (Super Administrators, Administrators — the brief's Platform Administrator — and Finance Administrators).
//
//   GET  /                      the three ledgers (A operational, B Ask aipolicy, C overall platform) for a month, cost by
//                               workflow, agent, pillar, provider, model and account, request costs, history, a simple
//                               forecast (labelled as a projection), anomalies, failures to review, and every setting
//   GET  /export.csv            the month's ledger entries and fixed costs as CSV
//   PUT  /budget                operational cap and daily ceiling, thresholds, safety margin, Ask allowance and revenue
//                               share, platform ceiling, external data budget
//   PUT  /controls              the global switches: all operational AI off, daily news off, monthly update postponed,
//                               Ask aipolicy off, manual approval required
//   PUT  /limits                token and request limits of the gateway
//   PUT  /models/:model         the model catalogue (prices, context limit, capabilities, availability, status)
//   PUT  /tasks/:task           model assignment, switched on/off, essential / authorised, a manual approval window
//   PUT  /agents/:agent         switch every task of one logical agent on or off
//   POST /fixed-costs, DELETE /fixed-costs/:id      fixed monthly costs (ledger C)
//   POST /failures/:id/review   mark a failed AI request as reviewed
//
// Nothing here can switch AI on (that is the owner's pause in AI & automation), raise a cap above the owner's decisions
// (US$40 operational, US$3 per Ask account, US$70 platform), or let a request past the gateway: every control only
// lowers or stops spending, or restores a setting within those bounds. Every change needs a reason and is written to
// the activity log with the values before and after. Live data only; the demo build has its own sample data.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { can } from './permissions.js';
import { readAiControl, writeAiControl, clearAiControlCache } from '../ai/control.js';
import { readAiTasks, writeAiTask, clearAiTaskCache } from '../ai/tasks.js';
import { readCatalogue, upsertModel, usable } from '../ai/catalogue.js';
import { readAiLimits, writeAiLimits, LIMIT_BOUNDS, type AiLimits } from '../ai/limits.js';
import { ledgerStatus, readBudget, writeBudget, periodOf, OWNER_LIMITS, THRESHOLD_KEYS, SHARE_KEYS, type BudgetSettings } from '../ai/budget.js';
import { entitledAccounts } from '../account/entitlements.js';

const PERIOD = /^\d{4}-\d{2}$/;
const reason = z.string().trim().min(3).max(500);
const money2 = (x: number) => Math.round(x * 100) / 100;
const r6 = (x: unknown) => Math.round(Number(x ?? 0) * 1e6) / 1e6;
export const FIXED_CATEGORIES = ['claude_subscription', 'hosting', 'database', 'email', 'domain', 'external_data', 'other'] as const;
export const FIXED_LABEL: Record<(typeof FIXED_CATEGORIES)[number], string> = { claude_subscription: 'Claude subscription (allocated to aipolicy)', hosting: 'Hosting', database: 'Database',
  email: 'E-mail', domain: 'Domain', external_data: 'External data services', other: 'Other' };

/** Provider-side limits and billing delays (brief 6.10): shown with the ledgers so nobody reads the cap as a guarantee. */
export const PROVIDER_NOTES = [
  'These ledgers control what the application sends. They cannot by themselves guarantee the provider invoice: providers bill with a delay, add taxes and currency conversion, may adjust charges later, and requests already running finish after a stop.',
  'Set a hard spending limit or a prepaid balance in each provider account (OpenAI: organisation usage limits / prepaid credits; Anthropic: workspace spend limits / prepaid credits) at or below the operational cap. Until that is confirmed in the provider console, the cap is an application limit, not a guarantee.',
  'The safety margin stops new requests before the nominal cap; reservations of requests that never report back are charged in full.',
  'Compare these figures with the provider invoices every month (docs/COST-CONTROLS.md §9).',
];

export function costControlAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const by = (c: any) => c.get('staff').name as string;

  /** The fixed-cost lines of a month: its own lines, plus the standing lines it does not replace. */
  async function fixedLines(period: string) {
    return (await db.query<any>(`SELECT id::int AS id, period, category, label, amount_usd, note, entered_by, entered_at FROM platform_costs p
        WHERE p.period = $1 OR (p.period IS NULL AND NOT EXISTS (SELECT 1 FROM platform_costs o WHERE o.period = $1 AND o.category = p.category AND o.label = p.label))
        ORDER BY category, label`, [period])).rows
      .map((r) => ({ ...r, standing: r.period == null, amount_usd: r.amount_usd == null ? null : Number(r.amount_usd), entered_at: new Date(r.entered_at).toISOString() })) as
      { id: number; period: string | null; standing: boolean; category: string; label: string; amount_usd: number | null; note: string | null; entered_by: string; entered_at: string }[];
  }

  /** Everything of one month. */
  async function view(period: string) {
    const status = await ledgerStatus(db, period);
    const [y, m] = period.split('-').map(Number) as [number, number];
    const start = new Date(Date.UTC(y, m - 1, 1)), end = new Date(Date.UTC(y, m, 1));
    const between = [start.toISOString(), end.toISOString()];
    const sum = async (ledger: string, col: string) => (await db.query<any>(`SELECT coalesce(${col}, '(none)') AS k, count(*)::int AS requests, coalesce(sum(coalesce(actual_usd, reserved_usd)) FILTER (WHERE state <> 'released'), 0) AS usd,
        count(*) FILTER (WHERE error IS NOT NULL)::int AS failed FROM ai_ledger_entries WHERE ledger = $1 AND period = $2 GROUP BY 1 ORDER BY 3 DESC`, [ledger, period])).rows
      .map((r) => ({ key: r.k, requests: r.requests, usd: r6(r.usd), failed: r.failed }));
    // Spending recorded outside the ledger (before it existed, or a direct log) is shown too, by task.
    const runsByTask = (await db.query<any>(`SELECT task, ledger, count(*)::int AS calls, coalesce(sum(cost_usd), 0) AS usd FROM ai_runs WHERE at >= $1 AND at < $2 GROUP BY 1, 2 ORDER BY 4 DESC`, between)).rows
      .map((r) => ({ task: r.task, ledger: r.ledger, calls: r.calls, usd: r6(r.usd) }));
    const op = { byWorkflow: await sum('operational', 'workflow'), byAgent: await sum('operational', 'agent'), byPillar: await sum('operational', 'pillar'),
      byProvider: await sum('operational', 'provider'), byModel: await sum('operational', 'model'), byTask: await sum('operational', 'task') };
    const wf = (k: string) => op.byWorkflow.find((x) => x.key === k)?.usd ?? 0;

    const askUsers = (await db.query<any>(`SELECT account_id::text AS account, count(*)::int AS requests, coalesce(sum(coalesce(actual_usd, reserved_usd)) FILTER (WHERE state <> 'released'), 0) AS usd
        FROM ai_ledger_entries WHERE ledger = 'ask' AND period = $1 GROUP BY 1 ORDER BY 3 DESC LIMIT 200`, [period])).rows
      .map((r) => ({ account: `reader ${String(r.account).slice(0, 8)}`, requests: r.requests, usd: r6(r.usd), remainingUsd: r6(Math.max(0, status.ask.perUserUsd - r6(r.usd))), atLimit: r6(r.usd) >= status.ask.perUserUsd - 0.005 }));
    const payingUsers = await entitledAccounts(db, 'ask_aipolicy');
    const askRequests = askUsers.reduce((n, u) => n + u.requests, 0);
    const askSpent = status.ask.spentUsd;
    const ask = { ...status.ask, payingUsers, users: askUsers, usersAtLimit: askUsers.filter((u) => u.atLimit).length,
      unusedAllowancesUsd: money2(Math.max(0, payingUsers * status.ask.perUserUsd - askSpent)), costPerRequestUsd: askRequests ? r6(askSpent / askRequests) : null,
      contributionMarginUsd: money2(status.ask.revenueUsd - askSpent), byModel: await sum('ask', 'model') };

    const fixed = await fixedLines(period);
    const fixedTotal = money2(fixed.reduce((t, f) => t + (f.amount_usd ?? 0), 0));
    const externalActual = money2(fixed.filter((f) => f.category === 'external_data').reduce((t, f) => t + (f.amount_usd ?? 0), 0));
    const notEntered = fixed.filter((f) => f.amount_usd == null).map((f) => f.label);
    const b = status.budget;
    // Ledger C. The Claude subscription is a fixed cost (entered once); AI API spending comes only from ledger A, so
    // nothing is counted twice. Ask aipolicy is revenue-funded and shown beside the ceiling, not inside it (brief 6.1).
    const opSpent = status.operational.spentUsd + status.operational.reservedUsd;
    const platformTotal = money2(fixedTotal + opSpent);
    const platform = { ceilingUsd: b.platform.ceilingUsd, fixed, fixedTotalUsd: fixedTotal, aiOperationalUsd: money2(opSpent), externalDataBudgetUsd: b.platform.externalDataUsd, externalDataActualUsd: externalActual,
      totalUsd: platformTotal, remainingUsd: money2(b.platform.ceilingUsd - platformTotal), overCeiling: platformTotal > b.platform.ceilingUsd,
      committedUsd: money2(fixedTotal - externalActual + Math.max(externalActual, b.platform.externalDataUsd) + status.operational.capUsd),
      askOutsideCeilingUsd: money2(askSpent), categories: FIXED_CATEGORIES.map((k) => ({ key: k, label: FIXED_LABEL[k], usd: money2(fixed.filter((f) => f.category === k).reduce((t, f) => t + (f.amount_usd ?? 0), 0)) })),
      notEntered, complete: notEntered.length === 0,
      note: 'AI API spending is taken from the operational ledger; the Claude subscription is entered here as a fixed cost. Nothing is counted twice. Ask aipolicy is funded by subscription revenue and shown separately. Lines without an amount have not been entered yet: the total is then incomplete.' };

    // History: the last 12 months, from the counters and ai_runs (whichever is larger: spend before the ledger existed).
    const history = (await db.query<any>(`WITH months AS (SELECT to_char(d, 'YYYY-MM') AS period FROM generate_series(date_trunc('month', $1::date) - interval '11 months', date_trunc('month', $1::date), interval '1 month') d)
      SELECT m.period,
        greatest(coalesce((SELECT spent_usd FROM ai_budget_counters WHERE ledger = 'operational' AND period = m.period AND scope = 'global'), 0),
                 coalesce((SELECT sum(cost_usd) FROM ai_runs WHERE ledger = 'operational' AND to_char(at AT TIME ZONE 'UTC', 'YYYY-MM') = m.period), 0)) AS operational,
        greatest(coalesce((SELECT spent_usd FROM ai_budget_counters WHERE ledger = 'ask' AND period = m.period AND scope = 'global'), 0),
                 coalesce((SELECT sum(cost_usd) FROM ai_runs WHERE ledger = 'ask' AND to_char(at AT TIME ZONE 'UTC', 'YYYY-MM') = m.period), 0)) AS ask,
        coalesce((SELECT sum(amount_usd) FROM platform_costs p WHERE p.period = m.period OR (p.period IS NULL AND NOT EXISTS (SELECT 1 FROM platform_costs o WHERE o.period = m.period AND o.category = p.category AND o.label = p.label))), 0) AS fixed
      FROM months m ORDER BY m.period`, [`${period}-01`])).rows.map((r) => ({ period: r.period, operationalUsd: r6(r.operational), askUsd: r6(r.ask), fixedUsd: money2(Number(r.fixed)) }));

    // A simple projection for the current month: spending so far × days in the month / days elapsed. Not a measurement.
    const now = new Date();
    const current = period === periodOf(now);
    const days = (end.getTime() - start.getTime()) / 86_400_000;
    const elapsed = current ? Math.max(1, (now.getTime() - start.getTime()) / 86_400_000) : days;
    const projectedOp = current ? money2(status.operational.spentUsd * days / elapsed) : null;
    const forecast = { label: 'Projection, not a measurement', method: 'Spending so far in the month, extended linearly to the end of the month. It ignores the monthly update (one large run) and the daily news ceiling.',
      operationalUsd: projectedOp, platformUsd: projectedOp == null ? null : money2(fixedTotal + projectedOp), withinCap: projectedOp == null ? null : projectedOp <= status.operational.capUsd };

    // Anomalies (simple rules, each explained).
    const anomalies: { kind: string; text: string }[] = [];
    const daily = (await db.query<any>(`SELECT to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day, sum(coalesce(actual_usd, reserved_usd)) FILTER (WHERE state <> 'released') AS usd
        FROM ai_ledger_entries WHERE ledger = 'operational' AND period = $1 GROUP BY 1 ORDER BY 1`, [period])).rows.map((r) => ({ day: r.day, usd: r6(r.usd) }));
    daily.forEach((d, i) => {
      const prev = daily.slice(Math.max(0, i - 7), i);
      const avg = prev.length ? prev.reduce((t, x) => t + x.usd, 0) / prev.length : 0;
      if (prev.length >= 3 && d.usd > 0.5 && d.usd > 3 * avg) anomalies.push({ kind: 'spike', text: `${d.day}: operational AI spending of $${d.usd.toFixed(2)} is more than three times the average of the days before ($${avg.toFixed(2)}).` });
    });
    for (const t of op.byTask) if (t.requests >= 5 && t.failed / t.requests > 0.3) anomalies.push({ kind: 'failures', text: `${t.key}: ${t.failed} of ${t.requests} requests failed this month (failures are never retried on a more expensive model).` });
    const expired = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ai_ledger_entries WHERE period = $1 AND state = 'expired'`, [period])).rows[0]!.n;
    if (expired) anomalies.push({ kind: 'expired', text: `${expired} reservation(s) never reported back and were charged in full (a process stopped during a request).` });
    if (ask.usersAtLimit) anomalies.push({ kind: 'ask_limit', text: `${ask.usersAtLimit} account(s) reached their monthly Ask aipolicy allowance.` });
    if (platform.overCeiling) anomalies.push({ kind: 'ceiling', text: `The platform costs of ${period} ($${platformTotal.toFixed(2)}) exceed the base ceiling of $${b.platform.ceilingUsd.toFixed(2)}.` });
    if (forecast.withinCap === false) anomalies.push({ kind: 'forecast', text: `The projection ($${projectedOp!.toFixed(2)}) is above the operational cap; the ledger will stop requests at the cap.` });

    const failures = (await db.query<any>(`SELECT id::int AS id, ledger, task, provider, model, error, reserved_usd, actual_usd, created_at, reviewed_by, reviewed_at FROM ai_ledger_entries
        WHERE error IS NOT NULL AND period = $1 ORDER BY created_at DESC LIMIT 50`, [period])).rows
      .map((r) => ({ ...r, reserved_usd: r6(r.reserved_usd), actual_usd: r.actual_usd == null ? null : r6(r.actual_usd), created_at: new Date(r.created_at).toISOString(), reviewed_at: r.reviewed_at ? new Date(r.reviewed_at).toISOString() : null }));
    const requests = (await db.query<any>(`SELECT id::int AS id, ledger, task, workflow, agent, pillar, provider, model, state, reserved_usd, actual_usd, input_tokens, output_tokens, created_at FROM ai_ledger_entries
        WHERE period = $1 ORDER BY id DESC LIMIT 50`, [period])).rows
      .map((r) => ({ ...r, reserved_usd: r6(r.reserved_usd), actual_usd: r.actual_usd == null ? null : r6(r.actual_usd), created_at: new Date(r.created_at).toISOString() }));

    return { period, live: true, generated_at: new Date().toISOString(), status: { operational: status.operational, ask: status.ask, shares: status.shares },
      operational: { ...op, dailyNewsUsd: wf('daily_news'), monthlyUpdateUsd: wf('monthly_update'), newsletterUsd: wf('newsletter'), runsByTask: runsByTask.filter((r) => r.ledger === 'operational') },
      ask: { ...ask, runsByTask: runsByTask.filter((r) => r.ledger === 'ask') }, platform, history, forecast, anomalies, failures, requests, daily };
  }

  async function settingsView() {
    const control = await readAiControl(db, !!deps.cfg.ai.startPaused, true);
    const tasks = (await readAiTasks(db, true)).map((t) => ({ task: t.task, label: t.label, area: t.area, mode: t.mode, ledger: t.ledger, workflow: t.workflow, agent: t.agent, pillar: t.pillar, enabled: t.enabled,
      model: t.model, openai_model: t.openai_model, complexity: t.complexity, essential: t.essential, essential_authorised: t.essential_authorised, approved_until: t.approved_until }));
    return { budget: await readBudget(db, true), master: { paused: control.paused, dailyUsd: control.dailyUsd, monthlyUsd: control.monthlyUsd },
      ownerLimits: OWNER_LIMITS, limits: await readAiLimits(db, true), limitBounds: LIMIT_BOUNDS, models: await readCatalogue(db), tasks,
      agents: [...new Set(tasks.map((t) => t.agent).filter(Boolean))].map((a) => ({ agent: a, tasks: tasks.filter((t) => t.agent === a).map((t) => t.task), enabled: tasks.filter((t) => t.agent === a).some((t) => t.enabled) })),
      fixedCategories: FIXED_CATEGORIES.map((k) => ({ key: k, label: FIXED_LABEL[k] })), providerNotes: PROVIDER_NOTES };
  }

  app.get('/', async (c) => {
    const period = c.req.query('period') ?? periodOf();
    if (!PERIOD.test(period)) return c.json({ error: 'invalid', field: 'period' }, 400);
    return c.json({ ...(await view(period)), settings: await settingsView(), canEdit: can(c.get('staff').accountRole, 'finance:edit') });
  });

  app.get('/export.csv', async (c) => {
    const period = c.req.query('period') ?? periodOf();
    if (!PERIOD.test(period)) return c.json({ error: 'invalid', field: 'period' }, 400);
    const cell = (v: unknown) => { const s = v == null ? '' : String(v); return /[",\r\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${s.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"` : s; };
    const rows = (await db.query<any>(`SELECT id, ledger, period, task, workflow, agent, pillar, provider, model, essential, state, reserved_usd, actual_usd, input_tokens, output_tokens, error, created_at, settled_at,
        CASE WHEN account_id IS NULL THEN '' ELSE 'reader ' || left(account_id::text, 8) END AS account FROM ai_ledger_entries WHERE period = $1 ORDER BY id`, [period])).rows;
    const head = ['type', 'id', 'ledger', 'period', 'task', 'workflow', 'agent', 'pillar', 'provider', 'model', 'account', 'essential', 'state', 'reserved_usd', 'actual_usd', 'input_tokens', 'output_tokens', 'error', 'created_at', 'settled_at'];
    const lines = [head.join(',')];
    for (const r of rows) lines.push(['ai_request', r.id, r.ledger, r.period, r.task, r.workflow, r.agent, r.pillar, r.provider, r.model, r.account, r.essential, r.state, r6(r.reserved_usd), r.actual_usd == null ? '' : r6(r.actual_usd),
      r.input_tokens, r.output_tokens, r.error, new Date(r.created_at).toISOString(), r.settled_at ? new Date(r.settled_at).toISOString() : ''].map(cell).join(','));
    for (const f of await fixedLines(period)) lines.push(['fixed_cost', f.id, 'platform', period, f.label, f.category, '', '', '', '', '', '', f.amount_usd == null ? 'not entered' : f.standing ? 'standing' : 'entered',
      f.amount_usd ?? '', f.amount_usd ?? '', '', '', '', f.entered_at, ''].map(cell).join(','));
    await audit(deps, c.get('staff'), 'exported the AI cost ledger (CSV)', period);
    return c.body(lines.join('\r\n') + '\r\n', 200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="aipolicy-costs-${period}.csv"`, 'Cache-Control': 'no-store' });
  });

  // ---------------------------------------------------------------- budgets
  const budgetBody = z.object({
    operationalMonthlyUsd: z.number().min(0).optional(), dailyUsd: z.number().min(0).max(OWNER_LIMITS.operationalMonthlyUsd).nullable().optional(),
    thresholds: z.object(Object.fromEntries(THRESHOLD_KEYS.map((k) => [k, z.number().min(1).max(100)])) as Record<(typeof THRESHOLD_KEYS)[number], z.ZodNumber>).strict().optional(),
    safetyMarginUsd: z.number().min(0).max(OWNER_LIMITS.operationalMonthlyUsd).optional(),
    shares: z.object(Object.fromEntries(SHARE_KEYS.map((k) => [k, z.number().min(0).max(OWNER_LIMITS.operationalMonthlyUsd)])) as Record<(typeof SHARE_KEYS)[number], z.ZodNumber>).strict().optional(),
    ask: z.object({ perUserUsd: z.number().min(0), revenueSharePct: z.number().min(0).max(100), reservePct: z.number().min(0).max(100) }).partial().strict().optional(),
    platform: z.object({ ceilingUsd: z.number().min(0), externalDataUsd: z.number().min(0) }).partial().strict().optional(),
    reason,
  }).strict();
  app.put('/budget', async (c) => {
    const b = budgetBody.safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', issues: b.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) }, 400);
    const d = b.data;
    // The owner's decisions are upper bounds: refused (not silently lowered) when a value is above them.
    const above: string[] = [];
    if (d.operationalMonthlyUsd != null && d.operationalMonthlyUsd > OWNER_LIMITS.operationalMonthlyUsd) above.push(`operational cap above US$${OWNER_LIMITS.operationalMonthlyUsd}`);
    if (d.ask?.perUserUsd != null && d.ask.perUserUsd > OWNER_LIMITS.askPerUserUsd) above.push(`Ask allowance above US$${OWNER_LIMITS.askPerUserUsd} per account`);
    if (d.platform?.ceilingUsd != null && d.platform.ceilingUsd > OWNER_LIMITS.platformCeilingUsd) above.push(`platform ceiling above US$${OWNER_LIMITS.platformCeilingUsd}`);
    if (above.length) return c.json({ error: 'above_owner_limit', message: `Not allowed: ${above.join('; ')}. These are the owner's decisions of 30 Nov 2026; raising them needs the owner's written decision and a code change.` }, 409);
    const before = await readBudget(db, true);
    const control = await readAiControl(db, !!deps.cfg.ai.startPaused, true);
    const next: BudgetSettings = { ...before, thresholds: d.thresholds ?? before.thresholds, safetyMarginUsd: d.safetyMarginUsd ?? before.safetyMarginUsd, shares: d.shares ?? before.shares,
      ask: { ...before.ask, ...(d.ask ?? {}) }, platform: { ...before.platform, ...(d.platform ?? {}) } };
    const cap = d.operationalMonthlyUsd ?? control.monthlyUsd ?? OWNER_LIMITS.operationalMonthlyUsd;
    if (next.safetyMarginUsd >= cap && cap > 0) return c.json({ error: 'invalid', message: 'The safety margin must be smaller than the operational cap.' }, 400);
    // One operational ledger: the area shares (daily news, monthly cycle, newsletter, manual) never sum above its cap.
    const shareSum = SHARE_KEYS.reduce((t, k) => t + next.shares[k], 0);
    if (shareSum > cap + 1e-9) return c.json({ error: 'shares_above_cap', message: `The shares sum to $${shareSum.toFixed(2)}, above the operational cap of $${cap}. Lower a share (or keep the cap).` }, 409);
    // The base ceiling (ledger C): operational cap + this month's fixed costs + the external data budget must fit.
    const fixed = (await fixedLines(periodOf())).filter((f) => f.category !== 'external_data').reduce((t, f) => t + (f.amount_usd ?? 0), 0);
    if (cap + fixed + next.platform.externalDataUsd > next.platform.ceilingUsd + 1e-9)
      return c.json({ error: 'exceeds_platform_ceiling', message: `The operational cap ($${cap}) plus this month's fixed costs ($${fixed.toFixed(2)}) and the external data budget ($${next.platform.externalDataUsd}) would exceed the base ceiling of $${next.platform.ceilingUsd}. Lower one of them.` }, 409);
    let saved: BudgetSettings;
    try { saved = await writeBudget(db, next, by(c)); } catch (e) { return c.json({ error: 'invalid', message: (e as Error).message }, 400); }
    if (d.operationalMonthlyUsd !== undefined || d.dailyUsd !== undefined)
      await writeAiControl(db, { paused: control.paused, dailyUsd: d.dailyUsd !== undefined ? d.dailyUsd : control.dailyUsd, monthlyUsd: d.operationalMonthlyUsd ?? control.monthlyUsd }, by(c));
    clearAiControlCache();
    const after = await readAiControl(db, !!deps.cfg.ai.startPaused, true);
    await audit(deps, c.get('staff'), 'changed the AI budgets (Cost Control Centre)', d.reason, { before: { ...before, monthlyUsd: control.monthlyUsd, dailyUsd: control.dailyUsd }, after: { ...saved, monthlyUsd: after.monthlyUsd, dailyUsd: after.dailyUsd } });
    return c.json({ budget: saved, master: { paused: after.paused, dailyUsd: after.dailyUsd, monthlyUsd: after.monthlyUsd } });
  });

  // ---------------------------------------------------------------- global switches
  app.put('/controls', async (c) => {
    const b = z.object({ operationalOff: z.boolean().optional(), dailyNewsOff: z.boolean().optional(), monthlyUpdatePostponedUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
      askOff: z.boolean().optional(), requireManualApproval: z.boolean().optional(), publicSemanticSearch: z.boolean().optional(), reason }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const { reason: why, ...patch } = b.data;
    const before = await readBudget(db, true);
    const saved = await writeBudget(db, { ...before, controls: { ...before.controls, ...patch } }, by(c));
    const changed = Object.keys(patch).map((k) => `${k}: ${JSON.stringify((before.controls as any)[k])} → ${JSON.stringify((saved.controls as any)[k])}`).join('; ');
    await audit(deps, c.get('staff'), 'changed the global AI cost controls', `${changed} — ${why}`, { before: before.controls, after: saved.controls });
    return c.json({ controls: saved.controls });
  });

  // ---------------------------------------------------------------- limits
  app.put('/limits', async (c) => {
    const shape = Object.fromEntries((Object.keys(LIMIT_BOUNDS) as (keyof AiLimits)[]).map((k) => [k, z.number().int().min(LIMIT_BOUNDS[k][0]).max(LIMIT_BOUNDS[k][1]).optional()]));
    const b = z.object({ ...shape, reason }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', issues: b.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) }, 400);
    const { reason: why, ...patch } = b.data as Partial<AiLimits> & { reason: string };
    const before = await readAiLimits(db, true);
    const saved = await writeAiLimits(db, patch, by(c));
    await audit(deps, c.get('staff'), 'changed the AI token and request limits', `${Object.keys(patch).join(', ')} — ${why}`, { before, after: saved });
    return c.json({ limits: saved });
  });

  // ---------------------------------------------------------------- model catalogue
  app.put('/models/:model', async (c) => {
    const model = c.req.param('model');
    if (!/^[A-Za-z0-9._:-]{2,80}$/.test(model)) return c.json({ error: 'invalid', field: 'model' }, 400);
    const price = z.number().min(0).max(1000).nullable();
    const b = z.object({ provider: z.enum(['openai', 'anthropic']), input_usd_per_mtok: price, output_usd_per_mtok: price, cached_usd_per_mtok: price.optional(), per_image_usd: z.number().min(0).max(100).nullable().optional(),
      context_limit: z.number().int().min(1).max(10_000_000).nullable().optional(), max_output_tokens: z.number().int().min(1).max(1_000_000).nullable().optional(),
      capabilities: z.array(z.enum(['text', 'json', 'reasoning', 'embeddings', 'image', 'vision'])).max(6).optional(), available: z.boolean(), status: z.enum(['active', 'deprecated', 'disabled']),
      price_checked_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(), note: z.string().trim().max(500).nullable().optional(),
      fallback_model: z.string().regex(/^[A-Za-z0-9._:-]{2,80}$/).nullable().optional(), reason }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', issues: b.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) }, 400);
    const { reason: why, ...patch } = b.data;
    if (patch.available && (patch.input_usd_per_mtok == null || patch.output_usd_per_mtok == null)) return c.json({ error: 'unpriced', message: 'A model can be available only with input and output prices (its cost must be countable).' }, 400);
    const cat = await readCatalogue(db);
    const before = cat.find((m) => m.model === model) ?? null;
    if (patch.fallback_model) {
      // A fallback may never be more expensive than the model itself (no automatic escalation, brief 6.5).
      const fb = cat.find((m) => m.model === patch.fallback_model);
      const unitOf = (x: { input_usd_per_mtok: number | null; output_usd_per_mtok: number | null } | undefined) => (x?.input_usd_per_mtok == null || x.output_usd_per_mtok == null ? Infinity : x.input_usd_per_mtok + x.output_usd_per_mtok);
      if (!fb || patch.fallback_model === model) return c.json({ error: 'invalid', message: 'The fallback must be another model of the catalogue.' }, 400);
      if (unitOf(fb) > unitOf(patch)) return c.json({ error: 'escalation', message: `${fb.model} costs more than ${model}: a fallback may only be equal or cheaper (no automatic escalation).` }, 400);
    }
    const saved = await upsertModel(db, model, patch, by(c));
    await audit(deps, c.get('staff'), before ? 'changed a model in the AI model catalogue' : 'added a model to the AI model catalogue', `${model} — ${why}`, { before, after: saved });
    return c.json(saved);
  });

  // ---------------------------------------------------------------- task routing and policy
  app.put('/tasks/:task', async (c) => {
    const task = c.req.param('task');
    const b = z.object({ enabled: z.boolean().optional(), model: z.string().trim().regex(/^[A-Za-z0-9._:-]{2,80}$/).nullable().optional(), complexity: z.enum(['routine', 'complex']).optional(), essential: z.boolean().optional(),
      essential_authorised: z.boolean().optional(), approve_hours: z.number().int().min(0).max(72).optional(), reason }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const cur = (await readAiTasks(db, true)).find((t) => t.task === task);
    if (!cur) return c.json({ error: 'not_found' }, 404);
    const d = b.data;
    if (d.model) {
      const m = (await readCatalogue(db)).find((x) => x.model === d.model);
      if (!m || !usable(m)) return c.json({ error: 'unpriced', message: `${d.model} is not an available model of the catalogue with a confirmed price: enter its price from the provider's current price list first.` }, 400);
    }
    const essential = d.essential ?? cur.essential;
    const authorised = essential && (d.essential_authorised ?? cur.essential_authorised);
    if (d.essential_authorised && !essential) return c.json({ error: 'invalid', message: 'Only an essential task can be authorised to run above the essential-only threshold.' }, 400);
    const patch: Record<string, unknown> = {};
    if (d.enabled !== undefined) patch.enabled = d.enabled;
    if (Object.keys(patch).length) await writeAiTask(db, task, patch, d.reason, by(c));
    // The model assignment (any provider; the only way Opus is ever used) and the complexity (routine → Haiku, complex →
    // Sonnet), with a history row like every task change.
    if (d.model !== undefined || d.complexity !== undefined) {
      await db.query(`UPDATE ai_tasks SET model = CASE WHEN $2::boolean THEN $3 ELSE model END, complexity = coalesce($4, complexity), updated_by = $5, updated_at = now() WHERE task = $1`,
        [task, d.model !== undefined, d.model ?? null, d.complexity ?? null, by(c)]);
      await db.query(`INSERT INTO ai_task_history (task, previous, next, reason, changed_by) VALUES ($1, $2::jsonb, $3::jsonb, $4, $5)`, [task,
        JSON.stringify({ model: cur.model, complexity: cur.complexity }), JSON.stringify({ model: d.model !== undefined ? d.model : cur.model, complexity: d.complexity ?? cur.complexity }), d.reason, by(c)]);
      clearAiTaskCache();
    }
    if (d.essential !== undefined || d.essential_authorised !== undefined || d.approve_hours !== undefined) {
      await db.query(`UPDATE ai_tasks SET essential = $2, essential_authorised = $3, approved_until = CASE WHEN $4::int IS NULL THEN approved_until WHEN $4::int = 0 THEN NULL ELSE now() + make_interval(hours => $4::int) END,
          updated_by = $5, updated_at = now() WHERE task = $1`, [task, essential, authorised, d.approve_hours ?? null, by(c)]);
      await db.query(`INSERT INTO ai_task_history (task, previous, next, reason, changed_by) VALUES ($1, $2::jsonb, $3::jsonb, $4, $5)`, [task,
        JSON.stringify({ essential: cur.essential, essential_authorised: cur.essential_authorised, approved_until: cur.approved_until }),
        JSON.stringify({ essential, essential_authorised: authorised, approve_hours: d.approve_hours ?? null }), d.reason, by(c)]);
      clearAiTaskCache();
    }
    const after = (await readAiTasks(db, true)).find((t) => t.task === task)!;
    await audit(deps, c.get('staff'), 'changed an AI task (Cost Control Centre)', `${task}: ${Object.keys(d).filter((k) => k !== 'reason').join(', ')} — ${d.reason}`, { before: cur, after });
    return c.json(after);
  });

  app.put('/agents/:agent', async (c) => {
    const agent = c.req.param('agent');
    const b = z.object({ enabled: z.boolean(), reason }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const tasks = (await readAiTasks(db, true)).filter((t) => t.agent === agent);
    if (!tasks.length) return c.json({ error: 'not_found' }, 404);
    for (const t of tasks) if (t.enabled !== b.data.enabled) await writeAiTask(db, t.task, { enabled: b.data.enabled }, b.data.reason, by(c));
    await audit(deps, c.get('staff'), `${b.data.enabled ? 'switched on' : 'switched off'} an AI agent`, `${agent} (${tasks.map((t) => t.task).join(', ')}) — ${b.data.reason}`);
    return c.json({ agent, enabled: b.data.enabled, tasks: tasks.map((t) => t.task) });
  });

  // ---------------------------------------------------------------- fixed costs (ledger C)
  // period null = a standing line (every month until changed); a month line with the same category and label replaces
  // it for that month. amount null = not entered yet (never an invented amount).
  app.post('/fixed-costs', async (c) => {
    const b = z.object({ period: z.string().regex(PERIOD).nullable(), category: z.enum(FIXED_CATEGORIES), label: z.string().trim().min(2).max(120), amount_usd: z.number().min(0).max(100_000).nullable(),
      note: z.string().trim().max(500).nullable().optional(), reason }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', issues: b.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) }, 400);
    const d = b.data;
    const r = (await db.query<any>(d.period
      ? `INSERT INTO platform_costs (period, category, label, amount_usd, note, entered_by) VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (period, category, label) DO UPDATE SET amount_usd = EXCLUDED.amount_usd, note = EXCLUDED.note, entered_by = EXCLUDED.entered_by, entered_at = now() RETURNING id::int AS id`
      : `INSERT INTO platform_costs (period, category, label, amount_usd, note, entered_by) VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (category, label) WHERE period IS NULL DO UPDATE SET amount_usd = EXCLUDED.amount_usd, note = EXCLUDED.note, entered_by = EXCLUDED.entered_by, entered_at = now() RETURNING id::int AS id`,
      [d.period, d.category, d.label, d.amount_usd, d.note ?? null, by(c)])).rows[0];
    await audit(deps, c.get('staff'), 'entered a fixed platform cost', `${d.period ?? 'every month'} ${FIXED_LABEL[d.category]} "${d.label}" ${d.amount_usd == null ? 'not entered' : `$${d.amount_usd}`} — ${d.reason}`);
    return c.json({ id: r.id }, 201);
  });
  app.put('/fixed-costs/:id', async (c) => {
    const id = Number(c.req.param('id'));
    const b = z.object({ amount_usd: z.number().min(0).max(100_000).nullable(), note: z.string().trim().max(500).nullable().optional(), reason }).strict().safeParse(await readJson(c));
    if (!Number.isInteger(id) || !b.success) return c.json({ error: 'invalid' }, 400);
    const before = (await db.query<any>(`SELECT period, category, label, amount_usd FROM platform_costs WHERE id = $1`, [id])).rows[0];
    if (!before) return c.json({ error: 'not_found' }, 404);
    await db.query(`UPDATE platform_costs SET amount_usd = $2, note = CASE WHEN $3::boolean THEN $4 ELSE note END, entered_by = $5, entered_at = now() WHERE id = $1`,
      [id, b.data.amount_usd, b.data.note !== undefined, b.data.note ?? null, by(c)]);
    await audit(deps, c.get('staff'), 'changed a fixed platform cost', `${before.period ?? 'every month'} ${before.category} "${before.label}": ${before.amount_usd == null ? 'not entered' : `$${Number(before.amount_usd)}`} → ${b.data.amount_usd == null ? 'not entered' : `$${b.data.amount_usd}`} — ${b.data.reason}`);
    return c.json({ ok: true });
  });
  app.delete('/fixed-costs/:id', async (c) => {
    const id = Number(c.req.param('id'));
    const b = z.object({ reason }).strict().safeParse(await readJson(c));
    if (!Number.isInteger(id) || !b.success) return c.json({ error: 'invalid' }, 400);
    const r = (await db.query<any>(`DELETE FROM platform_costs WHERE id = $1 RETURNING period, category, label, amount_usd`, [id])).rows[0];
    if (!r) return c.json({ error: 'not_found' }, 404);
    await audit(deps, c.get('staff'), 'removed a fixed platform cost', `${r.period} ${r.category} "${r.label}" $${Number(r.amount_usd)} — ${b.data.reason}`);
    return c.json({ ok: true });
  });

  // ---------------------------------------------------------------- failure review
  app.post('/failures/:id/review', async (c) => {
    const id = Number(c.req.param('id'));
    const b = z.object({ note: z.string().trim().min(3).max(500) }).strict().safeParse(await readJson(c));
    if (!Number.isInteger(id) || !b.success) return c.json({ error: 'invalid' }, 400);
    const r = (await db.query(`UPDATE ai_ledger_entries SET reviewed_by = $2, reviewed_at = now() WHERE id = $1 AND error IS NOT NULL AND reviewed_at IS NULL RETURNING id`, [id, by(c)])).rows;
    if (!r.length) return c.json({ error: 'not_open' }, 409);
    await audit(deps, c.get('staff'), 'reviewed a failed AI request', `ledger entry ${id}: ${b.data.note}`);
    return c.json({ ok: true });
  });

  return app;
}
