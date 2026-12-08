// Demo backend for Settings → AI agents (Agent Management centre) and Update approvals (Update Approval Centre),
// aipolicy 2.0 WP4.4. SAMPLE DATA ONLY: invented agents, runs, costs and waiting items; every answer carries `demo: true`
// and the pages say so. Nothing is live, published or saved beyond this browser tab. Shapes follow
// api/src/admin/agents.ts and api/src/admin/update-approvals.ts. AI is shown as OFF (as it is on the platform): switching
// an agent on is refused here exactly as the API refuses it.
import { newName } from './grouping.js';
const now = () => new Date().toISOString();
const daysAgo = (d) => new Date(Date.now() - d * 86_400_000).toISOString();
const AI = { paused: true, capUsd: 40, spentUsd: 0, reservedUsd: 0, where: '#/cost-control' };
const ROUTING = { routine: 'claude-haiku-5-5', complex: 'claude-sonnet-5-5' };
const MODE_LABEL = { A: 'Mode A: daily news', B: 'Mode B: monthly cycle', C: 'Mode C: Ask aipolicy (paying subscribers)', manual: 'Manual: started by a person' };
const MODELS = [
  { model: 'claude-haiku-5-5', provider: 'anthropic', usable: false, price_confirmed: false, input_usd_per_mtok: null, output_usd_per_mtok: null, note: 'Price to be confirmed (sample).' },
  { model: 'claude-sonnet-5-5', provider: 'anthropic', usable: false, price_confirmed: false, input_usd_per_mtok: null, output_usd_per_mtok: null, note: 'Price to be confirmed (sample).' },
  { model: 'gpt-6-luna', provider: 'openai', usable: true, price_confirmed: true, input_usd_per_mtok: 0.1, output_usd_per_mtok: 0.5, note: null },
];
const SPEC = [
  ['news.assess', 'AIPolicy News: assess an item for the daily selection', 'A', 'daily_news', 'news', '6', true, 'news-assessor', 'Mode A: once a day, in the daily news window', 'Scores collected news items so an editor sees the strongest candidates first.'],
  ['news.write', 'AIPolicy News: draft an article (always to the editor)', 'A', 'daily_news', 'news', '6', true, 'news-writer', 'Mode A: once a day, up to five articles', 'Drafts a news article from its verified sources. Every draft goes to an editor.'],
  ['news.verify', 'AIPolicy News: grounding check of a draft', 'A', 'daily_news', 'news', '6', true, 'news-verifier', 'Mode A: with each draft', 'Checks a draft against its sources before it reaches the editor.'],
  ['news.daily', 'AIPolicy News: daily selection', 'A', 'daily_news', 'news', '6', false, 'news-daily', 'Mode A: daily (switched off)', 'Daily selection (the former Daily Briefing). Switched off.'],
  ['intel.extract', 'Law & Standards: extract a proposal from a document (always reviewed)', 'B', 'collection_extraction', 'hub', '1', true, 'intel-extractor', 'Mode B: within the monthly cycle', 'Extracts a proposal from an official document; always verified by a person.'],
  ['intel.verify', 'Law & Standards: verification against the source', 'B', 'verification_classification', 'hub', '1', true, 'intel-verify', 'Mode B: within the monthly cycle', 'Verifies a record against its official source.'],
  ['weekly.write', 'aipolicy Monthly: draft the edition', 'B', 'monthly_newsletter', 'newsletter', '6', true, 'weekly-editor', 'Mode B: once a month, within the monthly cycle', 'Drafts the aipolicy Monthly edition; the owner publishes it.'],
  ['observatories.ai_risk.summary', 'AI Safety & Risk Observatory: monthly emerging-risk summary (draft for a person)', 'B', 'intelligence_analysis', 'observatories', '2', false, null, 'Mode B: once a month, within the monthly cycle', 'Monthly summary of the observatory\'s published records, with citations. Draft for a person.'],
  ['analysis.summary', 'Analysis engine: monthly evidence summary (draft for a person)', 'B', 'intelligence_analysis', 'analysis', '4', false, null, 'Mode B: once a month, within the monthly cycle', 'Describes the month\'s deterministic analysis outputs with the records they cite.'],
  ['intel.search', 'Law & Standards: search assistance', 'manual', 'knowledge_engine', 'hub', '3', false, null, 'Manual (switched off)', 'Embedding of a search query. Switched off: a free path to AI spend.'],
  ['ask_aipolicy', 'Ask aipolicy (in build): answers from published records with citations', 'C', 'research_assistant', 'assistant', '5', false, 'ask-aipolicy', 'Mode C: on a paying subscriber\'s question', 'Answers a paying subscriber\'s question from published records, with citations.'],
];
const WF = { daily_news: 'daily_news', collection_extraction: 'monthly_update', verification_classification: 'monthly_update', monthly_newsletter: 'newsletter', intelligence_analysis: 'monthly_update', knowledge_engine: 'search', research_assistant: 'ask_aipolicy' };
const SHARE = { daily_news: ['dailyNews', 20], monthly_update: ['monthlyCycle', 14], newsletter: ['newsletter', 1] };
const agents = SPEC.map(([task, label, mode, agent, module, pillar, enabled, prompt, schedule, purpose], i) => {
  const wf = WF[agent];
  const sh = mode === 'C' ? null : SHARE[wf] ?? ['manual', 3];
  return { task, label, purpose, schedule, module, pillar, agent, workflow: wf, mode, mode_label: MODE_LABEL[mode], ledger: mode === 'C' ? 'ask' : 'operational', enabled,
    status: enabled ? 'waiting_for_ai_switch' : 'off', model: { model: ROUTING.routine, source: 'routing', label: `${ROUTING.routine} (routing default for routine tasks)` }, assigned_model: null, complexity: 'routine',
    frequency: { value: mode === 'A' ? 'daily' : mode === 'B' ? 'monthly' : mode === 'C' ? 'on request' : 'manual', custom_days: null, source: 'default', last_run_at: null },
    limits: { max_output_tokens: null, daily_usd: null, monthly_usd: null, max_calls_per_day: null },
    prompt: prompt ? { name: prompt, version: `v${(i % 3) + 1}`, source: i % 2 ? 'admin' : 'file' } : null,
    cost: { monthUsd: 0, share: sh ? { key: sh[0], limitUsd: sh[1], spentUsd: 0 } : null, ledger: mode === 'C' ? 'ask' : 'operational' },
    runs: { runs: 0, ok: 0, failed: 0, usd: 0 }, successRate: null, runs90d: 0, lastRun: null, lastError: null, updated_by: 'migration 268', updated_at: daysAgo(3) };
});
const history = Object.fromEntries(agents.map((a) => [a.task, [{ id: 1, previous: { enabled: true }, next: { enabled: a.enabled }, reason: 'Sample: only daily news and the monthly cycle are on by default.', changed_by: 'migration 268', changed_at: daysAgo(3) }]]));
const estimateOf = (a, model) => {
  const m = MODELS.find((x) => x.model === model);
  const runs = { A: 150, B: 20, C: 0, manual: 5 }[a.mode];
  const per = m?.usable ? Math.round((4000 * m.input_usd_per_mtok + 1500 * m.output_usd_per_mtok) / 1e6 * 1e6) / 1e6 : null;
  return { model, priced: !!m?.usable, perRunUsd: per, runsPerMonth: runs, monthlyUsd: per == null ? null : Math.round(per * runs * 100) / 100,
    basis: { tokens: 'assumption', runs: 'assumption', inputTokens: 4000, outputTokens: 1500 }, share: a.cost.share ? { key: a.cost.share.key, limitUsd: a.cost.share.limitUsd, spentUsd: 0, remainingUsd: a.cost.share.limitUsd } : null,
    operational: { capUsd: 40, spentUsd: 0, remainingUsd: 40 }, withinBudget: per == null ? null : true,
    note: per == null ? `${model} has no confirmed price in the model catalogue (sample): no estimate can be made.` : 'Sample estimate (demo): assumed tokens and runs × the sample catalogue price.' };
};

// ---------------------------------------------------------------- Update Approval Centre sample items
const DB = Object.fromEntries(['enforcement', 'law-and-standards', 'impact-assessments', 'ai-models'].map((id) => [id, newName(id)]));   // names of the 8 + 4 (Phase 1)
let items = [
  ['database', 'enforcement', 'update', 'enf-s1', 'Sample regulator decision on automated credit scoring (sample)', 'candidate', 3, 41, true, true, null],
  ['database', 'enforcement', 'update', 'enf-s2', 'Sample court ruling on an algorithmic welfare check (sample)', 'candidate', 3, 41, true, true, null],
  ['database', 'impact-assessments', 'update', 'ia-s1', 'Sample municipal algorithmic impact assessment (sample)', 'candidate', 3, 41, true, true, null],
  ['database', 'law-and-standards', 'update', '9001', 'Sample national AI act amendment (proposal, sample)', 'pending', 3, 41, false, true, 'A Law & Standards proposal is approved in “Proposals to verify”, one by one, against its official text (rejecting is possible here).'],
  ['cycle', 'enforcement', 'cycle_database', 'enforcement', 'Monthly update #41: 2 item(s) of AI Enforcement & Litigation Tracker not yet decided (sample)', 'not yet decided', 3, 41, true, true, null],
  ['database', 'enforcement', 'review', 'enf-s3', 'Sample enforcement record sent to review by hand (sample)', 'in review', 19, null, true, true, null],
  ['held', 'impact-assessments', 'held', '12', 'Sample record held by the source check (sample)', 'source unreachable (sample)', 22, null, false, true, 'Approve a held record on its own screen, with the corrections the check proposes.'],
  ['database', 'ai-models', 'review', 'aim-s1', 'Sample model release record (sample)', 'candidate', 1, null, true, true, null],
  ['news', null, 'awaiting_verification', 'n-s1', 'Sample news draft waiting for an editor (sample)', 'awaiting verification', 0, null, true, true, null],
  ['newsletter', null, 'edition', 'e-s1', 'aipolicy Monthly — sample draft', 'awaiting approval', 2, 41, false, false, 'An edition is read whole, edited if needed and approved on its own screen; nothing is sent to subscribers until then.'],
  ['knowledge', 'law-and-standards', 'cross_duplicate', '77', 'Sample act (Law & Standards) ↔ Sample act (Algorithm Register)', 'score 0.82 (high)', 6, null, false, true, 'Marking two records as the same subject is decided one by one on the pair\'s screen; “reject” here records “different”.'],
].map(([source, database, kind, id, title, state, age, run, approve, reject, why]) => ({ uid: `${source}:${database ?? ''}:${id}`, source, database, database_label: database ? DB[database] : null, kind, id, title, state,
  created_at: daysAgo(age), age_days: age, run_id: run, link: source === 'cycle' ? `#/monthly-update/${run}` : database ? `#/db/${database}/approvals` : source === 'news' ? '#/aipolicy-news/articles' : source === 'newsletter' ? '#/newsletter/dashboard' : null,
  batch: { approve, reject }, why_not_batch: why, detail: null }));
const batches = [];
const SRC = { database: 'Database approvals', held: 'Held by a check', cycle: 'Monthly update: items per database not yet decided', news: 'aipolicy News articles', newsletter: 'aipolicy Monthly drafts', knowledge: 'Knowledge Engine: possible duplicates across databases', ai_output: 'AI outputs waiting for a person' };

function approvalsView(me) {
  const owner = me.accountRole === 'super_admin';
  const its = items.map((i) => ({ ...i, batch: { approve: i.batch.approve && (owner || (i.kind !== 'update' && i.source !== 'cycle')), reject: i.batch.reject && (owner || (i.kind !== 'update' && i.source !== 'cycle')) } }));
  const cycleKey = (i) => (i.run_id ? `run:${i.run_id}` : { news: 'daily-news', knowledge: 'knowledge-sync', ai_output: 'ai-outputs', newsletter: 'newsletter' }[i.source] ?? 'no-run');
  const cycleLabel = (k) => (k === 'run:41' ? 'Monthly cycle #12 (sample month) — update #41 (completed)' : { 'daily-news': 'Daily news (Mode A)', 'knowledge-sync': 'Knowledge Engine sync', newsletter: 'aipolicy Monthly (not linked to a run)', 'no-run': 'Not from an update (sent to review, held by the source check or a correction)' }[k] ?? k);
  const group = (key, lbl) => [...new Set(its.map(key))].map((k) => { const xs = its.filter((i) => key(i) === k); return { key: k, label: lbl(k), count: xs.length, oldest_days: Math.max(...xs.map((i) => i.age_days)), batchable: xs.filter((i) => i.batch.approve || i.batch.reject).length,
    by_kind: Object.entries(xs.reduce((m, i) => ({ ...m, [i.source]: (m[i.source] ?? 0) + 1 }), {})).map(([source, n]) => ({ source, label: SRC[source], n })), run_id: k.startsWith('run:') ? Number(k.slice(4)) : null, link: k.startsWith('run:') ? `#/monthly-update/${k.slice(4)}` : null }; }).sort((a, b) => b.count - a.count);
  return { demo: true, live: false, generated_at: now(), items: its,
    sources: Object.entries(SRC).map(([key, label]) => ({ key, label, status: 'ok', count: its.filter((i) => i.source === key).length })),
    observatories: [['frontier-ai-observatory', 1], ['ai-research-observatory', 0]].map(([id, n]) => ({ id, label: newName(id), waiting: n, points_to: [newName('ai-models'), newName('research-publications')], link: `#/db/${id}/approvals` })),
    groups: { byCycle: group(cycleKey, cycleLabel), byDatabase: group((i) => i.database ?? `source:${i.source}`, (k) => (k.startsWith('source:') ? SRC[k.slice(7)] : DB[k] ?? k)) },
    totals: { waiting: its.length, batchable: its.filter((i) => i.batch.approve || i.batch.reject).length, oldest_days: Math.max(0, ...its.map((i) => i.age_days)), older_than_14_days: its.filter((i) => i.age_days > 14).length },
    can: { decide: me.accountRole !== 'reviewer' }, batch_max: 100,
    rules: ['Sample data (demo). Research records not yet decided go to the independent judges, who publish or reject each one with a reason (owner decision 17 of 8 Dec 2026); nothing here waits for you. If you decide items yourself, a batch is the same per-item decision, repeated: each item goes through its own database\'s approval route, with its checks and your permissions.',
      'A batch needs a reason; it is recorded with every item and in the activity log.', 'Newsletter editions, correction requests, held records (approval) and Law & Standards proposals (approval) are decided on their own screens.'] };
}

export function agentsDemo({ method, seg, q, body, me, can, ok, bad, log }) {
  if (seg[0] === 'agents') {
    if (!can('automation')) return bad(403, 'not_allowed');
    const manage = me.accountRole === 'super_admin';
    if (method === 'GET' && !seg[1]) return ok({ demo: true, live: false, generated_at: now(), ai: AI, cycle: { open: false, link: '#/automation/cycle' }, schedules_link: '#/automation/schedules', routing: ROUTING, shares: [], agents,
      logical: [...new Set(agents.map((a) => a.agent))].map((g) => ({ agent: g, tasks: agents.filter((a) => a.agent === g).map((a) => a.task), on: agents.filter((a) => a.agent === g && a.enabled).length, monthUsd: 0 })),
      counts: { total: agents.length, on: agents.filter((a) => a.enabled).length, off: agents.filter((a) => !a.enabled).length, failing: 0 }, can: { manage, switch_off: true },
      rules: ['Sample data (demo). AI is switched on only by the owner; while it is off no agent can be switched on.', 'Switching an agent on and changing its model: Super Administrator only, after the cost estimate is shown. Switching off: every Administrator.',
        'Routine tasks use the cheapest Claude model, tasks marked complex the mid model; a model is changed only by a person, never automatically.'] });
    const a = agents.find((x) => x.task === seg[1]);
    if (!a) return bad(404, 'not_found');
    if (method === 'GET' && seg[2] === 'estimate') return ok(estimateOf(a, q.model || a.model.model));
    if (method === 'GET') return ok({ demo: true, agent: a, runs: [], outputs: [], errors: [], history: history[a.task], models: MODELS, estimate: estimateOf(a, a.model.model), can: { manage, switch_off: true, switch_on: false }, ai: { paused: AI.paused },
      daily_runs: a.workflow === 'daily_news' ? [{ day: daysAgo(1).slice(0, 10), status: 'skipped', window_label: '06:30 UTC', target: 5, produced: 0, held: 0, shortfall: ['ai_off'], reason: 'AI is switched off (sample).', ai_calls: 0, cost_usd: 0, budget_usd: null, finished_at: daysAgo(1) }] : null,
      daily_runs_link: a.workflow === 'daily_news' ? '#/aipolicy-news/daily-runs' : null });
    if (method === 'PUT') {
      if (!body?.reason || body.reason.length < 3) return bad(400, 'invalid', { message: 'A reason (at least 3 characters) is required.' });
      const on = body.enabled === true && !a.enabled, model = body.model !== undefined && body.model !== a.assigned_model;
      if ((on || model) && !manage) return bad(403, 'not_allowed', { capability: 'ai:switch_on', message: 'Only a Super Administrator switches an agent on or changes its model.' });
      if (on && AI.paused) return bad(409, 'ai_paused', { message: 'AI is switched off for the whole platform (sample). No agent can be switched on until the owner switches AI on. Nothing was changed.' });
      if (model && body.model && !MODELS.find((m) => m.model === body.model)?.usable) return bad(400, 'unpriced', { message: `${body.model} has no confirmed price (sample).` });
      if (model && !body.confirm) return bad(409, 'confirm_estimate', { estimate: estimateOf(a, body.model), message: 'Read the cost estimate, then confirm the change.' });
      if (body.enabled === false) { a.enabled = false; a.status = 'off'; }
      if (model) { a.assigned_model = body.model; a.model = body.model ? { model: body.model, source: 'assigned', label: `${body.model} (assigned by name)` } : { model: ROUTING.routine, source: 'routing', label: `${ROUTING.routine} (routing default for routine tasks)` }; }
      history[a.task].unshift({ id: history[a.task].length + 1, previous: {}, next: { enabled: a.enabled, model: a.assigned_model }, reason: body.reason, changed_by: me.name, changed_at: now() });
      log('changed an AI agent (Agent Management centre, demo)', a.task);
      return ok({ ok: true, task: a.task, enabled: a.enabled, model: a.assigned_model });
    }
    return bad(404, 'not_found');
  }
  if (seg[0] === 'update-approvals') {
    if (!can('dashboard')) return bad(403, 'not_allowed');
    if (method === 'GET' && !seg[1]) return ok(approvalsView(me));
    if (method === 'GET' && seg[1] === 'batches') return ok({ items: batches });
    if (method === 'POST' && seg[1] === 'batch') {
      if (me.accountRole === 'reviewer') return bad(403, 'not_allowed');
      if (!body?.reason || body.reason.length < 3 || !body.items?.length) return bad(400, 'invalid', { message: 'Choose items, a decision and write the reason.' });
      const view = approvalsView(me);
      const results = body.items.map((x) => {
        const it = view.items.find((i) => i.source === x.source && i.id === x.id);
        const allowed = it && (body.decision === 'approve' ? it.batch.approve : it.batch.reject);
        if (!allowed) return { ...x, outcome: 'not_batchable', message: it?.why_not_batch ?? 'decided on its own screen' };
        items = items.filter((i) => i.uid !== it.uid);
        return { ...x, outcome: 'done', message: null };
      });
      const done = results.filter((r) => r.outcome === 'done').length;
      const b = { id: `demo-${batches.length + 1}`, decision: body.decision, reason: body.reason, decided_by: me.name, items: results.length, done, refused: results.length - done, created_at: now(), results };
      batches.unshift(b);
      log(`${body.decision === 'approve' ? 'approved' : 'rejected'} items in a batch (Update Approval Centre, demo)`, b.id);
      return ok({ ok: done === results.length, batch: b.id, done, refused: results.length - done, results });
    }
    return bad(404, 'not_found');
  }
  return null;
}
