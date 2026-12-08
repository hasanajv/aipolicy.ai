// Demo backend for Settings → Automation: Monthly cycle and Schedules & modes (aipolicy 2.0 Phase 4; docs/AUTOMATION.md).
// SAMPLE DATA ONLY: invented figures (every response carries `demo: true` and the pages say so); nothing is live and
// nothing is saved beyond this browser tab. Shapes follow api/src/admin/automation-schedules.ts.
import { newName } from './grouping.js';
const now = () => new Date().toISOString();
const period = () => now().slice(0, 7);
const AGENTS = { collection_extraction: 6, verification_classification: 3, intelligence_analysis: 2, monthly_newsletter: 1, knowledge_engine: 0.5 };
const SHARE_OF = { collection_extraction: 'monthlyCycle', verification_classification: 'monthlyCycle', intelligence_analysis: 'monthlyCycle', monthly_newsletter: 'newsletter', knowledge_engine: 'manual' };
const SHARES = { dailyNews: 20, monthlyCycle: 14, newsletter: 1, manual: 3 };
const RUNS = { manual: 0, monthly: 1, biweekly: 2, weekly: 4, daily: 30 };
const runs = (f, d) => (f === 'custom' ? Math.ceil(30 / Math.max(1, d || 30)) : RUNS[f]);
const label = (f, d) => (f === 'monthly' ? 'Monthly (inside the monthly cycle)' : f === 'custom' ? `Every ${d} days` : f[0].toUpperCase() + f.slice(1));
const NO_AI = { aiUsd: 0, externalUsd: 0, infraUsd: 0, basis: 'Collects without AI between cycles; free and public sources only; fixed-price server.' };

const t = (type, id, name, o = {}) => ({ type, id, label: name, mode: o.mode ?? 'B', frequency: o.frequency ?? 'monthly', customDays: null, locked: o.locked ?? null, share: o.share ?? null,
  perRun: o.perRun ?? NO_AI, lastRunAt: null, nextDueAt: null, updatedBy: null, updatedAt: null, enabled: o.enabled, tasks: o.tasks });
const state = {
  targets: [
    ...[['law-and-standards', 'Law & Standards'], ['algorithm-register', 'Global Algorithm Register'], ['incident-map', 'AI Incident Map'], ['enforcement', 'Enforcement & Litigation Tracker'],
      ['impact-assessments', 'AI Impact Assessment Registry'], ['evaluations', 'AI System Evaluation & Audit Database'], ['standards-implementation', 'Standards Implementation Tracker'],
      ['accountability', 'AI Accountability & Remedy Database'], ['governance-implementation', 'AI Governance Implementation Database'], ['ai-models', 'AI Models'], ['research-publications', 'Research Publications']]
      .map(([id, n]) => t('database', id, newName(id, n))),
    ...[['frontier-ai-observatory', 'Frontier AI & Model Intelligence Observatory'], ['ai-safety-observatory', 'AI Safety & Alignment Observatory'], ['ai-risk-observatory', 'AI Risk Intelligence Observatory'],
      ['ai-geopolitics-observatory', 'AI Geopolitics & Strategic Intelligence Observatory'], ['ai-socioeconomic-observatory', 'AI Socioeconomic Impact Observatory'], ['ai-research-observatory', 'AI Research Intelligence Observatory']]
      .map(([id, n]) => t('observatory', id, newName(id, n))),
    ...Object.entries(AGENTS).map(([id, usd]) => t('agent', id, id.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()), { share: SHARE_OF[id], enabled: id !== 'intelligence_analysis',
      perRun: { aiUsd: usd, externalUsd: 0, infraUsd: 0, basis: `Planning figure (US$${usd.toFixed(2)} a cycle). Projection, not a measurement.` } })),
    ...['hub-schedule', 'hub-recheck', 'hub-oecd', 'hub-discovery', 'law-monitor', 'collect-sources', 'source-discovery', 'enforcement-collect', 'impact-assessments-collect', 'evaluations-collect', 'standards-collect']
      .map((id) => t('job', id, id)),
    t('workflow', 'daily-news', 'Daily AI news (mode A)', { mode: 'A', frequency: 'daily', locked: 'Mode A: set on the News pages.' }),
    t('workflow', 'monthly-cycle', 'Monthly full update (mode B)', { locked: 'Set by the monthly cycle settings.' }),
    t('workflow', 'newsletter', 'aipolicy Monthly draft', { locked: 'Drafted inside the monthly cycle; the owner publishes it (never sent automatically).' }),
    t('workflow', 'analysis-refresh', 'Analysis engine refresh (no AI)'),
  ],
  changes: [], nextChange: 1,
  settings: { enabled: false, day: 1, hour: 2, minute: 0, rebuildHookUrl: '' },
};
for (const x of state.targets) { x.runsPerMonth = runs(x.frequency); x.frequencyLabel = label(x.frequency); }

const STAGES = [['initiation', 1, 'Initiation: budget, AI provider, data sources, incomplete jobs, database status, pending approvals, capacity'], ['collection', 2, 'Collection (a monthly update run)'],
  ['processing', 3, 'Processing (AI extraction only with the window open)', true], ['verification', 4, 'Verification (low confidence goes to review)', true], ['integration', 5, 'Integration: the owner\'s approval gate'],
  ['knowledge-sync', 6, 'Knowledge Engine'], ['search-sync', 6, 'Search index'], ['analysis', 7, 'Analysis engine (recomputed only where the inputs changed)'], ['newsletter', 8, 'aipolicy Monthly: the draft', true],
  ['report', 9, 'Admin report'], ['shutdown', 10, 'Shutdown: close the AI window, release the reservation'], ['site-rebuild', 10, 'Static site rebuild hook']];
const SUMMARY = { initiation: 'AI stages not run: AI is paused; they wait for the owner\'s "switch AI on". Nothing is spent. (sample)', collection: '18 steps of monthly update #12: 17 finished, 1 failed. (sample)',
  processing: '9 steps: all finished; AI extraction waits for the AI switch. (sample)', verification: '5 steps: all finished. (sample)', integration: '3 databases with items not yet decided; the independent judges decide (41 items). (sample)',
  'knowledge-sync': 'Knowledge graph: 1,204 current edges; 3 new cross-database duplicate candidates for review. (sample)', 'search-sync': 'Search index reconciled. (sample)',
  analysis: 'Analysis refreshed: 2 outputs recomputed, 9 unchanged. (sample)', newsletter: 'The draft waits until the owner has decided every database of the run. (sample)',
  report: 'Report written: 96 sources tried (7 failed), AI cost US$0.00. (sample)', shutdown: 'AI window closed; US$0.00 released; final AI cost US$0.00. (sample)', 'site-rebuild': 'No rebuild hook is configured: no call made.' };
const lastStart = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1, 2)).toISOString();
const sampleCycle = { id: 1, kind: 'monthly', period: period(), trigger: 'manual', status: 'partial', scope: {}, current_stage: null, ai_state: 'not_opened', ai_opened_at: null, ai_closed_at: null,
  ai_postponed: false, ai_postponed_reason: 'AI is paused: the AI stages wait for the owner\'s "switch AI on". Nothing is spent.', estimate_usd: 9, hold_entry_id: null, hold_usd: null, checks: {}, mu_run_id: 12,
  report: { sample: true, ai: { costs: { totalUsd: 0, byStage: [] } }, non_ai_costs: { usd: 0 } }, next_cycle_at: null, requested_by: 'Sample Admin', started_at: lastStart, finished_at: lastStart, error: null };
const sampleStages = STAGES.map(([key, stage, l, ai], i) => ({ cycle_id: 1, key, seq: i + 1, stage, label: l, ai: !!ai, status: key === 'site-rebuild' ? 'skipped' : key === 'collection' ? 'succeeded' : 'succeeded',
  started_at: lastStart, finished_at: lastStart, result: { summary: SUMMARY[key] }, cost_usd: 0, error: null }));

function estimate(x, f, d) {
  const cur = x.runsPerMonth, next = runs(f, d), add = next - cur, p = x.perRun;
  const share = x.share ?? 'monthlyCycle';
  const planned = state.targets.filter((a) => a.type === 'agent' && a.share === share).reduce((s, a) => s + (a.id === x.id ? next : a.runsPerMonth) * a.perRun.aiUsd, 0);
  const extra = Math.max(0, add) * p.aiUsd;
  const remaining = SHARES[share];
  const reasons = [];
  if (planned > SHARES[share]) reasons.push(`The planned monthly AI cost of the ${share} share would be US$${planned.toFixed(2)}, above its US$${SHARES[share].toFixed(2)}.`);
  if (extra > remaining) reasons.push(`The additional cost (US$${extra.toFixed(2)}) does not fit what remains this month (US$${remaining.toFixed(2)}).`);
  return { currentFrequency: x.frequency, currentCustomDays: x.customDays, proposedFrequency: f, proposedCustomDays: f === 'custom' ? d : null, currentRunsPerMonth: cur, proposedRunsPerMonth: next, additionalRuns: add,
    perRun: p, additional: { aiUsd: extra, externalUsd: 0, infraUsd: 0, totalUsd: extra }, share, shareLimitUsd: SHARES[share], plannedShareUsd: planned, projectedMonthlyUsd: planned,
    remainingBudgetUsd: remaining, operationalRemainingUsd: 38, increase: next > cur || extra > 0, permitted: !reasons.length, reasons, note: 'Projection, not a measurement (sample data).' };
}
const budget = () => ({ period: period(), operational: { capUsd: 40, safetyMarginUsd: 2, effectiveCapUsd: 38, spentUsd: 0, reservedUsd: 0, remainingUsd: 38, pct: 0, level: 'normal' },
  shares: Object.entries(SHARES).map(([key, limitUsd]) => ({ key, limitUsd, spentUsd: 0, reservedUsd: 0, remainingUsd: limitUsd })) });

export function automationDemo({ method, seg, q, body, me, can, ok, bad, log }) {
  if (seg[0] !== 'automation' || !['modes', 'schedules', 'cycle'].includes(seg[1])) return null;
  if (!can('automation')) return bad(403, 'not_allowed');
  const boss = me.accountRole === 'super_admin';
  const edit = ['super_admin', 'admin'].includes(me.accountRole);
  if (seg[1] === 'modes') return ok({ demo: true, jobs: [['news-daily', 'A'], ['news', 'A'], ['monthly-cycle', 'B'], ['monthly-update', 'B'], ['law-monitor', 'B'], ['hub', 'B'], ['retention', 'housekeeping'], ['system-health', 'housekeeping']]
    .map(([name, mode]) => ({ name, label: name, schedule: '(sample)', mode })), tasks: [['news.write', 'A', true], ['intel.extract', 'B', true], ['intel.verify', 'B', true], ['weekly.write', 'B', true], ['ask_aipolicy', 'C', false], ['experiments.arm2', 'manual', false]]
    .map(([task, mode, enabled]) => ({ task, label: task, mode, enabled })), rule: 'Mode-B AI tasks run only while a monthly cycle has its AI window open (sample data).' });
  if (seg[1] === 'schedules') {
    if (method === 'GET' && !seg[2]) {
      const type = q.type || null;
      return ok({ demo: true, targets: state.targets.filter((x) => (type ? x.type === type : true)), frequencies: ['manual', 'monthly', 'biweekly', 'weekly', 'daily', 'custom'],
        types: ['database', 'observatory', 'source', 'agent', 'job', 'workflow'], budget: budget(), pending: state.changes.filter((c) => c.status === 'awaiting_confirmation'),
        confirmPhrase: 'confirm cost increase', canConfirm: boss, note: 'Sample data: every cost figure is a projection, not a measurement.' });
    }
    if (method === 'GET' && seg[2] === 'changes') return ok({ demo: true, changes: [...state.changes].reverse() });
    if (!edit) return bad(403, 'not_allowed');
    const find = () => state.targets.find((x) => x.type === body?.targetType && x.id === body?.targetId);
    if (method === 'POST' && seg[2] === 'estimate') { const x = find(); return x ? ok({ target: x, estimate: estimate(x, body.frequency, body.customDays) }) : bad(404, 'not_found'); }
    if (method === 'POST' && seg[2] === 'changes' && !seg[3]) {
      const x = find();
      if (!x) return bad(404, 'not_found');
      if (x.locked) return bad(409, 'locked', { message: x.locked });
      if (!body.reason || body.reason.trim().length < 3) return bad(400, 'invalid', { message: 'A reason is required.' });
      if (x.frequency === body.frequency) return bad(409, 'unchanged', { message: 'This is already the frequency.' });
      const e = estimate(x, body.frequency, body.customDays);
      const status = !e.increase ? 'applied' : e.permitted ? 'awaiting_confirmation' : 'refused';
      const ch = { id: state.nextChange++, target_type: x.type, target_id: x.id, target_label: x.label, current_frequency: x.frequency, proposed_frequency: body.frequency, proposed_custom_days: body.customDays ?? null,
        increase: e.increase, estimate: e, permitted: e.permitted, status, reason: body.reason, proposed_by: me.name, proposed_at: now(), decided_by: null, decided_at: null, decision_note: null };
      state.changes.push(ch);
      if (status === 'applied') Object.assign(x, { frequency: body.frequency, customDays: body.customDays ?? null, runsPerMonth: runs(body.frequency, body.customDays), frequencyLabel: label(body.frequency, body.customDays) });
      log(status === 'applied' ? 'changed a schedule (lower frequency, applied)' : status === 'refused' ? 'proposed a schedule change (refused: over budget)' : 'proposed a schedule change (cost increase: awaiting a Super Administrator)', body.reason);
      if (status === 'refused') return bad(409, 'refused', { message: e.reasons.join(' '), estimate: e });
      return ok({ change: ch });
    }
    const ch = state.changes.find((c) => String(c.id) === seg[3]);
    if (!ch) return bad(404, 'not_found');
    if (ch.status !== 'awaiting_confirmation') return bad(409, 'not_awaiting', { message: `This change is ${ch.status}.` });
    if (seg[4] === 'confirm') {
      if (!boss) return bad(403, 'not_allowed', { message: 'Only a Super Administrator can confirm a change that increases frequency or cost.' });
      if (body?.confirm !== 'confirm cost increase') return bad(400, 'confirmation_required', { message: 'Type exactly "confirm cost increase" to confirm.' });
      const x = state.targets.find((y) => y.type === ch.target_type && y.id === ch.target_id);
      Object.assign(x, { frequency: ch.proposed_frequency, customDays: ch.proposed_custom_days, runsPerMonth: runs(ch.proposed_frequency, ch.proposed_custom_days), frequencyLabel: label(ch.proposed_frequency, ch.proposed_custom_days) });
      Object.assign(ch, { status: 'confirmed', decided_by: me.name, decided_at: now(), decision_note: body.note || 'Confirmed with the cost estimate shown' });
      log('confirmed a schedule cost increase', ch.target_label);
      return ok({ change: ch });
    }
    if (seg[4] === 'cancel') { Object.assign(ch, { status: 'cancelled', decided_by: me.name, decided_at: now() }); log('cancelled a proposed schedule change', ch.target_label); return ok({ change: ch }); }
    return bad(404, 'not_found');
  }
  // cycle
  if (method === 'GET' && !seg[2]) return ok({ demo: true, settings: state.settings, nextCycleAt: state.settings.enabled ? new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 1, state.settings.day, state.settings.hour)).toISOString() : null,
    estimate: { usd: 9, parts: [{ agent: 'collection_extraction', usd: 6 }, { agent: 'verification_classification', usd: 3 }] }, running: null, cycles: [sampleCycle], confirmPhrase: 'confirm cost increase', canConfirm: boss,
    note: 'Sample data. AI runs only inside a cycle and only after the owner has said "switch AI on".' });
  if (method === 'GET' && /^\d+$/.test(seg[2] ?? '')) return seg[2] === '1' ? ok({ demo: true, cycle: sampleCycle, stages: sampleStages, costs: [] }) : bad(404, 'not_found');
  if (!edit) return bad(403, 'not_allowed');
  if (method === 'PUT' && seg[2] === 'settings') {
    if (!body?.reason) return bad(400, 'invalid', { message: 'A reason is required.' });
    if (!state.settings.enabled && body.enabled) {
      if (!boss) return bad(403, 'not_allowed', { message: 'Only a Super Administrator can turn the monthly schedule on.' });
      if (body.confirm !== 'confirm cost increase') return bad(400, 'confirmation_required', { message: 'Type exactly "confirm cost increase".' });
    }
    Object.assign(state.settings, { enabled: !!body.enabled, day: body.day, hour: body.hour, minute: body.minute ?? 0, rebuildHookUrl: body.rebuildHookUrl ?? state.settings.rebuildHookUrl });
    log('changed the monthly cycle settings', body.reason);
    return ok({ settings: state.settings });
  }
  if (method === 'POST' && seg[2] === 'start') return bad(409, 'demo', { message: 'The demo build does not start cycles (sample data only).' });
  if (method === 'POST' && seg[3] === 'cancel') return bad(409, 'not_running');
  return bad(404, 'not_found');
}
