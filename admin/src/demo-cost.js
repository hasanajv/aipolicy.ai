// Demo backend for Settings → Cost Control Centre. SAMPLE DATA ONLY: invented figures (the page says so: `demo: true`),
// nothing is live and nothing is saved beyond this browser tab. Shapes follow api/src/admin/cost-control.ts.
import { askUsageDemo, setFreeCapDemo } from './pages/ask/demo.js';

const period = () => new Date().toISOString().slice(0, 7);
const TH = { inform: 50, warn: 70, stopNonessential: 85, essentialOnly: 95, hardStop: 100 };
const state = {
  budget: { thresholds: { ...TH }, safetyMarginUsd: 2, shares: { dailyNews: 20, monthlyCycle: 14, newsletter: 1, manual: 3 }, ask: { perUserUsd: 3, revenueSharePct: 30, reservePct: 25 },
    platform: { ceilingUsd: 70, externalDataUsd: 0 }, controls: { operationalOff: false, dailyNewsOff: false, monthlyUpdatePostponedUntil: null, askOff: false, requireManualApproval: false, publicSemanticSearch: false } },
  master: { paused: true, dailyUsd: 1.5, monthlyUsd: 40 },
  limits: { maxInputTokens: 60000, maxOutputTokens: 8000, maxDocumentChars: 200000, maxDocumentsPerRequest: 20, maxRecordsPerBatch: 100, maxConcurrent: 4, maxExecutionMs: 120000, maxRetries: 1,
    askRequestsPerUserPerDay: 40, askRequestsPerUserPerHour: 15, askRequestsPerIpPerHour: 30, askConcurrentPerUser: 2 },
  fixed: [
    { id: 1, period: null, standing: true, category: 'claude_subscription', label: 'Claude subscription (share allocated to aipolicy)', amount_usd: null, note: null, entered_by: 'migration 280 (owner to fill)', entered_at: new Date().toISOString() },
    { id: 2, period: null, standing: true, category: 'hosting', label: 'Hetzner server (API, worker and database)', amount_usd: null, note: null, entered_by: 'migration 280 (owner to fill)', entered_at: new Date().toISOString() },
    { id: 3, period: null, standing: true, category: 'email', label: 'Mailbox info@aipolicy.ai', amount_usd: null, note: null, entered_by: 'migration 280 (owner to fill)', entered_at: new Date().toISOString() },
    { id: 4, period: null, standing: true, category: 'domain', label: 'Domain aipolicy.ai (yearly fee ÷ 12)', amount_usd: null, note: null, entered_by: 'migration 280 (owner to fill)', entered_at: new Date().toISOString() },
    { id: 5, period: null, standing: true, category: 'email', label: 'E-mail sending service', amount_usd: null, note: null, entered_by: 'migration 280 (owner to fill)', entered_at: new Date().toISOString() },
  ],
  nextFixed: 6,
};
const MODELS = [
  ['claude-haiku-5-5', 'anthropic', null, null, false], ['claude-sonnet-5-5', 'anthropic', null, null, false], ['claude-opus-5-5', 'anthropic', null, null, false],
  ['gpt-6-luna', 'openai', 0.1, 0.5, true], ['gpt-5-mini', 'openai', 0.25, 2, false], ['text-embedding-3-small', 'openai', 0.02, 0, false],
].map(([model, provider, i, o, confirmed]) => ({ model, provider, input_usd_per_mtok: i, output_usd_per_mtok: o, cached_usd_per_mtok: null, per_image_usd: null, context_limit: null, max_output_tokens: null,
  capabilities: ['text', 'json'], available: confirmed, status: 'active', price_checked_on: confirmed ? '2026-11-18' : null, price_confirmed: confirmed, fallback_model: null, note: confirmed ? null : 'Price to be confirmed from the provider’s current price list.' }));
const TASKS = [['news.assess', 'A', 'daily_news', true], ['news.write', 'A', 'daily_news', true], ['news.verify', 'A', 'daily_news', true], ['news.daily', 'A', 'daily_news', false],
  ['intel.extract', 'B', 'collection_extraction', true], ['intel.verify', 'B', 'verification_classification', true], ['weekly.write', 'B', 'monthly_newsletter', true],
  ['intel.search', 'manual', 'knowledge_engine', false], ['experiments.arm2', 'manual', 'research_intelligence', false], ['ask_aipolicy', 'C', 'research_assistant', false], ['intel.ask', 'C', 'research_assistant', false]]
  .map(([task, mode, agent, enabled]) => ({ task, label: task, area: 'ai', mode, ledger: mode === 'C' ? 'ask' : 'operational', workflow: null, agent, pillar: null, enabled, model: null, openai_model: null, complexity: 'routine',
    essential: mode === 'A' && enabled, essential_authorised: false, approved_until: null }));
const by = (rows) => rows.map(([key, requests, usd]) => ({ key, requests, usd, failed: 0 }));

function view(p) {
  const spent = 6.42, cap = state.master.monthlyUsd;
  const fixedTotal = state.fixed.reduce((t, f) => t + (f.amount_usd ?? 0), 0);
  const notEntered = state.fixed.filter((f) => f.amount_usd == null).map((f) => f.label);
  return {
    demo: true, period: p, live: false, generated_at: new Date().toISOString(),
    status: { operational: { capUsd: cap, safetyMarginUsd: state.budget.safetyMarginUsd, effectiveCapUsd: cap - state.budget.safetyMarginUsd, spentUsd: spent, reservedUsd: 0.12, remainingUsd: cap - state.budget.safetyMarginUsd - spent - 0.12, inFlight: 1, requests: 412, pct: (spent + 0.12) / cap * 100, level: 'normal' },
      ask: { perUserUsd: state.budget.ask.perUserUsd, revenueUsd: 0, reserveUsd: 0, allocationUsd: 0, spentUsd: 0, reservedUsd: 0, remainingUsd: 0, inFlight: 0, requests: 0, pct: 0 },
      shares: Object.entries(state.budget.shares).map(([key, limitUsd]) => { const s = { dailyNews: 4.1, monthlyCycle: 2.2, newsletter: 0.08, manual: 0.04 }[key]; return { key, limitUsd, spentUsd: s, reservedUsd: 0, remainingUsd: Math.max(0, limitUsd - s) }; }) },
    operational: { byWorkflow: by([['daily_news', 300, 4.1], ['monthly_update', 104, 2.2], ['newsletter', 6, 0.08], ['research_lab', 2, 0.04]]), byAgent: by([['daily_news', 300, 4.1], ['collection_extraction', 80, 1.7], ['verification_classification', 24, 0.5], ['monthly_newsletter', 6, 0.08]]),
      byPillar: by([['6', 306, 4.18], ['1', 104, 2.2], ['5', 2, 0.04]]), byProvider: by([['anthropic', 412, 6.42]]), byModel: by([['claude-haiku-5-5', 406, 6.0], ['claude-sonnet-5-5', 6, 0.42]]), byTask: by([['news.write', 120, 2.6], ['news.assess', 160, 1.2], ['intel.extract', 80, 1.7]]),
      dailyNewsUsd: 4.1, monthlyUpdateUsd: 2.2, newsletterUsd: 0.08, runsByTask: [] },
    ask: { perUserUsd: state.budget.ask.perUserUsd, revenueUsd: 0, reserveUsd: 0, allocationUsd: 0, spentUsd: 0, reservedUsd: 0, remainingUsd: 0, payingUsers: 0, users: [], usersAtLimit: 0, unusedAllowancesUsd: 0, costPerRequestUsd: null, contributionMarginUsd: 0, byModel: [], runsByTask: [] },
    platform: { ceilingUsd: state.budget.platform.ceilingUsd, fixed: state.fixed, fixedTotalUsd: fixedTotal, aiOperationalUsd: spent + 0.12, externalDataBudgetUsd: 0, externalDataActualUsd: 0, totalUsd: fixedTotal + spent + 0.12,
      remainingUsd: state.budget.platform.ceilingUsd - fixedTotal - spent - 0.12, overCeiling: false, committedUsd: fixedTotal + cap, askOutsideCeilingUsd: 0, notEntered, complete: !notEntered.length,
      categories: [['claude_subscription', 'Claude subscription (allocated to aipolicy)'], ['hosting', 'Hosting'], ['database', 'Database'], ['email', 'E-mail'], ['domain', 'Domain'], ['external_data', 'External data services'], ['other', 'Other']]
        .map(([key, label]) => ({ key, label, usd: state.fixed.filter((f) => f.category === key).reduce((t, f) => t + (f.amount_usd ?? 0), 0) })),
      note: 'Sample data. AI API spending is taken from the operational ledger; the Claude subscription is entered as a fixed cost; nothing is counted twice.' },
    history: Array.from({ length: 12 }, (_, i) => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 11 + i); return { period: d.toISOString().slice(0, 7), operationalUsd: i === 11 ? spent : 0, askUsd: 0, fixedUsd: 0 }; }),
    forecast: { label: 'Projection, not a measurement', method: 'Spending so far in the month, extended linearly to the end of the month. (Demo: sample figures.)', operationalUsd: 9.6, platformUsd: 9.6, withinCap: true },
    anomalies: [], failures: [{ id: 1, ledger: 'operational', task: 'intel.extract', provider: 'anthropic', model: 'claude-haiku-5-5', error: 'APIError 529 (overloaded)', reserved_usd: 0.03, actual_usd: 0, created_at: new Date().toISOString(), reviewed_by: null, reviewed_at: null }],
    requests: [{ id: 412, ledger: 'operational', task: 'news.write', workflow: 'daily_news', agent: 'daily_news', pillar: '6', provider: 'anthropic', model: 'claude-haiku-5-5', state: 'settled', reserved_usd: 0.021, actual_usd: 0.012, input_tokens: 5200, output_tokens: 900, created_at: new Date().toISOString() }],
    daily: [],
    settings: { budget: state.budget, master: state.master, ownerLimits: { operationalMonthlyUsd: 40, askPerUserUsd: 3, platformCeilingUsd: 70 }, limits: state.limits,
      limitBounds: Object.fromEntries(Object.keys(state.limits).map((k) => [k, [0, 1_000_000]])), models: MODELS, tasks: TASKS,
      agents: [...new Set(TASKS.map((t) => t.agent))].map((agent) => ({ agent, tasks: TASKS.filter((t) => t.agent === agent).map((t) => t.task), enabled: TASKS.some((t) => t.agent === agent && t.enabled) })),
      fixedCategories: [['claude_subscription', 'Claude subscription (allocated to aipolicy)'], ['hosting', 'Hosting'], ['database', 'Database'], ['email', 'E-mail'], ['domain', 'Domain'], ['external_data', 'External data services'], ['other', 'Other']].map(([key, label]) => ({ key, label })),
      providerNotes: ['Demo: these ledgers control what the application sends; provider invoices arrive later and may differ. Set a spending limit in each provider account.'] },
  };
}

export function costControlDemo({ method, seg, q, body, me, can, ok, bad, log }) {
  if (seg[0] !== 'cost-control') return null;
  if (!can('finance')) return bad(403, 'not_allowed');
  const canEdit = ['super_admin', 'admin', 'finance_admin'].includes(me.accountRole);
  if (method === 'GET' && seg[1] === 'ask-usage') return ok(askUsageDemo(q.period || period(), me.accountRole === 'super_admin'));   // Phase 5: Ask aipolicy usage (sample data)
  if (method === 'PUT' && seg[1] === 'ask-usage' && seg[2] === 'free') {   // owner, 2 Dec 2026: the daily cap on free questions (Super Administrators only)
    if (me.accountRole !== 'super_admin') return bad(403, 'super_admin_only');
    if (!Number.isInteger(body?.dailyCap) || body.dailyCap < 0 || !body?.reason) return bad(400, 'invalid');
    log('changed the daily cap on free Ask aipolicy questions', `${body.dailyCap} — ${body.reason}`);
    return ok(setFreeCapDemo(body.dailyCap));
  }
  if (method === 'GET' && !seg[1]) return ok({ ...view(q.period || period()), canEdit });
  if (method === 'GET' && seg[1] === 'export.csv') return { ok: true, status: 200, blob: new Blob(['type,id,ledger,period,note\r\nsample,1,operational,' + period() + ',SAMPLE DATA (demo)\r\n'], { type: 'text/csv' }), name: `aipolicy-costs-${period()}-demo.csv` };
  if (!canEdit) return bad(403, 'not_allowed');
  if (!body?.reason && seg[1] !== 'failures') return bad(400, 'invalid');
  if (method === 'PUT' && seg[1] === 'controls') { const { reason, ...c } = body; Object.assign(state.budget.controls, c); log('changed the global AI cost controls', reason); return ok({ controls: state.budget.controls }); }
  if (method === 'PUT' && seg[1] === 'budget') {
    if (body.operationalMonthlyUsd > 40 || body.ask?.perUserUsd > 3) return bad(409, 'above_owner_limit');
    if (body.shares && Object.values(body.shares).reduce((t, x) => t + x, 0) > (body.operationalMonthlyUsd ?? state.master.monthlyUsd)) return bad(409, 'shares_above_cap');
    if (body.operationalMonthlyUsd != null) state.master.monthlyUsd = body.operationalMonthlyUsd;
    Object.assign(state.budget, { safetyMarginUsd: body.safetyMarginUsd ?? state.budget.safetyMarginUsd, shares: body.shares ?? state.budget.shares, thresholds: body.thresholds ?? state.budget.thresholds, ask: { ...state.budget.ask, ...(body.ask ?? {}) } });
    log('changed the AI budgets (Cost Control Centre)', body.reason); return ok({ budget: state.budget, master: state.master });
  }
  if (method === 'PUT' && seg[1] === 'limits') { const { reason, ...l } = body; Object.assign(state.limits, l); log('changed the AI token and request limits', reason); return ok({ limits: state.limits }); }
  if (method === 'PUT' && seg[1] === 'fixed-costs') { const f = state.fixed.find((x) => x.id === Number(seg[2])); if (!f) return bad(404, 'not_found'); f.amount_usd = body.amount_usd; log('changed a fixed platform cost', body.reason); return ok({ ok: true }); }
  if (method === 'POST' && seg[1] === 'fixed-costs') { state.fixed.push({ id: state.nextFixed++, period: body.period, standing: body.period == null, category: body.category, label: body.label, amount_usd: body.amount_usd, note: null, entered_by: me.name, entered_at: new Date().toISOString() }); log('entered a fixed platform cost', body.reason); return ok({ id: state.nextFixed - 1 }, 201); }
  if (method === 'PUT' && seg[1] === 'models') { const m = MODELS.find((x) => x.model === seg[2]); if (!m) return bad(404, 'not_found'); Object.assign(m, { input_usd_per_mtok: body.input_usd_per_mtok, output_usd_per_mtok: body.output_usd_per_mtok, available: body.available, price_confirmed: body.input_usd_per_mtok != null, price_checked_on: new Date().toISOString().slice(0, 10) }); log('changed a model in the AI model catalogue', body.reason); return ok(m); }
  if (method === 'PUT' && seg[1] === 'tasks') { const t = TASKS.find((x) => x.task === seg[2]); if (!t) return bad(404, 'not_found'); const { reason, ...p } = body; Object.assign(t, p); log('changed an AI task (Cost Control Centre)', reason); return ok(t); }
  if (method === 'PUT' && seg[1] === 'agents') { for (const t of TASKS) if (t.agent === seg[2]) t.enabled = body.enabled; log('switched an AI agent', body.reason); return ok({ agent: seg[2], enabled: body.enabled }); }
  if (method === 'POST' && seg[1] === 'failures') { log('reviewed a failed AI request', body?.note); return ok({ ok: true }); }
  return bad(404, 'not_found');
}
