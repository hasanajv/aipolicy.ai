// Mode B — the monthly full-update cycle (aipolicy 2.0 Phase 4, WP4.2; brief Part IV stages 1–10; docs/AUTOMATION.md §3).
//
// ONE coordinated, dependency-aware run, at most one at a time (mb_cycles, migration 297):
//   1  initiation      budget, provider availability, data sources, incomplete jobs, database status, pending approvals,
//                      capacity. AI on + provider + budget → the cycle's ONE reservation (the hold) and its AI window opens.
//                      Budget check fails → the AI stages are POSTPONED and the administrators are informed; the rule-based
//                      stages still run. AI paused → the AI stages wait for the owner's "switch AI on" (nothing is spent).
//   2–5 collection, processing, verification, integration: a monthly update run (jobs/monthly-update.ts) with every
//                      collector, the observatories' record datasets, the AI steps (only with the window open) and the
//                      owner's approval gate (modules/publishing/monthly-gate.ts): nothing is published without a person.
//   6  knowledge-sync  then search-sync
//   7  analysis        ANALYSIS_REFRESH for the month (recomputes only what changed)
//   8  newsletter      aipolicy Monthly DRAFTED (never sent automatically; owner rule, migration 265)
//   9  report          what was collected, sources, failures, approvals waiting, AI cost per stage, non-AI cost
//   10 shutdown        the AI window closes, the hold is released, final costs recorded, next cycle computed;
//      site-rebuild    one POST to the configured rebuild hook (empty by default: no call)
//
// The worker job "monthly-cycle" (api/src/worker.ts) calls tickCycle every minute: it starts the scheduled cycle on the
// configured day and hour (settings 'automation.cycle', OFF by default), starts interim runs of targets scheduled more
// often than monthly (confirmed by a Super Administrator), and advances the running cycle. The monthly update run of
// stages 2–5 is advanced by the worker job "monthly-update" as before.
//
// CLI: npm run monthly:cycle -- status | start [--by "name"] | drive [minutes]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { log } from '../core/log.js';
import { readAiControl } from '../ai/control.js';
import { readAiLimits } from '../ai/limits.js';
import { ledgerStatus, periodOf, readBudget } from '../ai/budget.js';
import { BudgetRefused } from '../ai/errors.js';
import { claimNext } from '../modules/jobs/queue.js';
import { runClaimed, ensureRegisteredTypes } from '../modules/jobs/registry.js';
import { reserveHold, releaseHold } from '../modules/automation/window.js';
import { cycleEstimate, dueInterim, listTargets, manualTargets, markRun } from '../modules/automation/schedules.js';
import { AGENT_OF_AI_STEP, AGENT_DATASETS, OBSERVATORIES } from '../modules/automation/targets.js';
import { readCycleSettings, nextCycleAt, startOf, CYCLE_JOB } from '../modules/automation/settings.js';
import { startRun, openRun, getRun, stepsOf, requestCancel, tickMonthlyUpdate, RUN_DATASETS, type MuDeps, type StepRow } from './monthly-update.js';
import { approvalsOf } from './monthly-update-approve.js';
import { runKnowledgeSync } from './knowledge-sync.js';
import { runSearchSync } from './search-sync.js';
import { ANALYSIS_REFRESH } from './analysis-refresh.js';
import { refreshAnalysis } from '../modules/analysis/engine.js';
import { COLLECT_SOURCE } from './collect.js';
import { draftForCycle } from '../weekly/monthly.js';

export { CYCLE_JOB };   // defined in modules/automation/settings.ts (no import cycle with worker.ts)
export type StageStatus = 'pending' | 'running' | 'waiting' | 'succeeded' | 'failed' | 'skipped' | 'postponed' | 'cancelled';
const TERMINAL: StageStatus[] = ['succeeded', 'failed', 'skipped', 'postponed', 'cancelled'];
export const STAGES: { key: string; stage: number; label: string; ai?: boolean }[] = [
  { key: 'initiation', stage: 1, label: 'Initiation: budget, AI provider, data sources, incomplete jobs, database status, pending approvals, capacity' },
  { key: 'collection', stage: 2, label: 'Collection: every collector, the observatories\' record datasets and source discovery (a monthly update run)' },
  { key: 'processing', stage: 3, label: 'Processing: extraction (AI, only with the window open), change detection, entities, duplicates, relationships', ai: true },
  { key: 'verification', stage: 4, label: 'Verification: verification dimensions, legal status, AI-assisted re-checks (window open), data quality; low confidence goes to review', ai: true },
  { key: 'integration', stage: 5, label: 'Integration: the owner\'s approval gate (nothing is published without a person)' },
  { key: 'knowledge-sync', stage: 6, label: 'Knowledge Engine: knowledge graph, vocabulary entities, cross-database duplicate candidates' },
  { key: 'search-sync', stage: 6, label: 'Search index: in step with the published records and the Knowledge Engine' },
  { key: 'analysis', stage: 7, label: 'Analysis engine: signals, indicators, gap tables and comparisons (recomputed only where the inputs changed)' },
  { key: 'newsletter', stage: 8, label: 'aipolicy Monthly: the draft for the owner (never sent automatically)', ai: true },
  { key: 'report', stage: 9, label: 'Admin report: collected, checked, new and updated, waiting for review and approval, costs per stage, failures' },
  { key: 'shutdown', stage: 10, label: 'Shutdown: close the AI window, release the reservation, record the final costs, schedule the next cycle' },
  { key: 'site-rebuild', stage: 10, label: 'Static site rebuild hook (only when a hook address is configured)' },
];

export interface CycleRow { id: number; kind: 'monthly' | 'interim'; period: string; trigger: string; status: string; scope: { datasets?: string[]; agents?: string[] }; current_stage: string | null;
  ai_state: string; ai_opened_at: string | null; ai_closed_at: string | null; ai_postponed: boolean; ai_postponed_reason: string | null; estimate_usd: number | null; hold_entry_id: number | null;
  hold_usd: number | null; checks: any; mu_run_id: number | null; report: any; next_cycle_at: string | null; requested_by: string; started_at: string; finished_at: string | null;
  cancel_requested_by: string | null; error: string | null }
export interface StageRow { cycle_id: number; key: string; seq: number; stage: number; label: string; ai: boolean; status: StageStatus; started_at: string | null; finished_at: string | null; result: any; cost_usd: number | null; error: string | null }
const COLS = `id::int AS id, kind, period, trigger, status, scope, current_stage, ai_state, ai_opened_at, ai_closed_at, ai_postponed, ai_postponed_reason, estimate_usd::float AS estimate_usd,
  hold_entry_id::int AS hold_entry_id, hold_usd::float AS hold_usd, checks, mu_run_id::int AS mu_run_id, report, next_cycle_at, requested_by, started_at, finished_at, cancel_requested_by, error`;
const SCOLS = `cycle_id::int AS cycle_id, key, seq, stage, label, ai, status, started_at, finished_at, result, cost_usd::float AS cost_usd, error`;

export const getCycle = async (db: Db, id: number) => (await db.query<CycleRow>(`SELECT ${COLS} FROM mb_cycles WHERE id = $1`, [id])).rows[0] ?? null;
export const runningCycle = async (db: Db) => (await db.query<CycleRow>(`SELECT ${COLS} FROM mb_cycles WHERE status = 'running' ORDER BY id LIMIT 1`).catch(() => ({ rows: [] as CycleRow[] }))).rows[0] ?? null;
export const stagesOf = async (db: Db, id: number) => (await db.query<StageRow>(`SELECT ${SCOLS} FROM mb_cycle_stages WHERE cycle_id = $1 ORDER BY seq`, [id])).rows;
export const listCycles = async (db: Db, limit = 12) => (await db.query<CycleRow>(`SELECT ${COLS} FROM mb_cycles ORDER BY id DESC LIMIT $1`, [limit])).rows;

const errText = (e: unknown) => String((e as Error)?.message ?? e).slice(0, 500);
const nowOf = (d: Pick<MuDeps, 'now'>) => (d.now ?? (() => new Date()))();
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * Starts a cycle (one running at a time). `created: false` returns the running one. The stages are written at once,
 * so the admin shows the whole plan from the first second.
 */
export async function startCycle(db: Db, deps: MuDeps, o: { trigger: 'schedule' | 'manual'; by: string; byId?: string | null; kind?: 'monthly' | 'interim'; scope?: { datasets?: string[]; agents?: string[] } }) {
  const existing = await runningCycle(db);
  if (existing) return { cycle: existing, created: false };
  const kind = o.kind ?? 'monthly';
  const period = periodOf(nowOf(deps));
  const id = await db.transaction(async (tx) => {
    const r = (await tx.query<{ id: number }>(`INSERT INTO mb_cycles (kind, period, trigger, scope, requested_by, requested_by_id, current_stage) VALUES ($1,$2,$3,$4::jsonb,$5,$6,'initiation')
      ON CONFLICT DO NOTHING RETURNING id::int AS id`, [kind, period, o.trigger, JSON.stringify(o.scope ?? {}), o.by.slice(0, 200), o.byId ?? null])).rows[0];
    if (!r) return null;
    let seq = 0;
    for (const s of STAGES) await tx.query(`INSERT INTO mb_cycle_stages (cycle_id, key, seq, stage, label, ai) VALUES ($1,$2,$3,$4,$5,$6)`, [r.id, s.key, ++seq, s.stage, s.label, !!s.ai]);
    return r.id;
  });
  if (id == null) { const c = await runningCycle(db); return { cycle: c, created: false }; }
  log('info', 'monthly cycle started', { component: 'monthly-cycle', cycle: id, kind, trigger: o.trigger });
  return { cycle: (await getCycle(db, id))!, created: true };
}

/** Cancel: the monthly update run is cancelled; the next tick reports and shuts the cycle down (the hold is released). */
export async function cancelCycle(db: Db, id: number, by: string) {
  const c = (await db.query<{ mu_run_id: number | null }>(`UPDATE mb_cycles SET cancel_requested_by = $2 WHERE id = $1 AND status = 'running' RETURNING mu_run_id::int AS mu_run_id`, [id, by.slice(0, 200)])).rows[0];
  if (!c) return null;
  if (c.mu_run_id) await requestCancel(db, c.mu_run_id, by);
  return getCycle(db, id);
}

// ---------------------------------------------------------------- stage 1
async function initiation(db: Db, deps: MuDeps, c: CycleRow) {
  const cfg = deps.cfg;
  const control = await readAiControl(db, !!cfg.ai?.startPaused, true);
  const providers = deps.ai?.status().providers.filter((p) => p.configured).map((p) => p.name) ?? [];
  const aiAvailable = !!cfg.ai?.enabled && !control.paused && !!deps.ai && providers.length > 0;
  const status = await ledgerStatus(db);
  const b = await readBudget(db, true);
  const est = await cycleEstimate(db, c.kind === 'interim' ? c.scope.agents ?? [] : null);
  const share = status.shares.find((s) => s.key === 'monthlyCycle');
  const n = async (sql: string, p: unknown[] = []) => Number((await db.query<{ n: number }>(sql, p).catch(() => ({ rows: [{ n: 0 }] }))).rows[0]?.n ?? 0);
  const openMu = await openRun(db);
  const checks = {
    budget: { level: status.operational.level, pct: status.operational.pct, operationalRemainingUsd: status.operational.remainingUsd, shareRemainingUsd: share?.remainingUsd ?? 0,
      shareLimitUsd: b.shares.monthlyCycle, newsletterRemainingUsd: status.shares.find((s) => s.key === 'newsletter')?.remainingUsd ?? 0, estimateUsd: est.usd, estimate: est.parts,
      controls: { operationalOff: b.controls.operationalOff, postponedUntil: b.controls.monthlyUpdatePostponedUntil, requireManualApproval: b.controls.requireManualApproval }, ok: null as boolean | null, reason: null as string | null },
    providers: { aiEnabled: !!cfg.ai?.enabled, paused: control.paused, configured: providers, available: aiAvailable },
    sources: { registry_enabled: await n(`SELECT count(*)::int AS n FROM src_sources WHERE enabled AND collection <> 'none' AND access IN ('public','free_registration')`),
      hub_active: await n(`SELECT count(*)::int AS n FROM news_sources WHERE hub AND active AND deleted_at IS NULL`), manual: (await manualTargets(db, 'source')).length },
    incomplete: { open_monthly_update: openMu?.id ?? null, dead_letter: await n(`SELECT count(*)::int AS n FROM intel_jobs WHERE dead_at IS NOT NULL AND discarded_at IS NULL`),
      unfinished_previous_cycles: await n(`SELECT count(*)::int AS n FROM mb_cycles WHERE status = 'running' AND id <> $1`, [c.id]) },
    databases: { retired: (await db.query<{ id: string }>(`SELECT id FROM ds_datasets WHERE status = 'retired'`).catch(() => ({ rows: [] as any[] }))).rows.map((r) => r.id),
      manual: await manualTargets(db, 'database') },
    approvals: { review_open: await n(`SELECT count(*)::int AS n FROM rev_tasks WHERE state IN ('open','in_progress')`),
      monthly_runs_waiting: await n(`SELECT count(*)::int AS n FROM mu_runs r WHERE r.status IN ('completed','partial') AND r.finished_at > now() - interval '60 days'
        AND EXISTS (SELECT 1 FROM mu_steps s WHERE s.run_id = r.id) AND NOT EXISTS (SELECT 1 FROM mu_dataset_approvals a WHERE a.run_id = r.id)`) },
    capacity: { queued_jobs: await n(`SELECT count(*)::int AS n FROM intel_jobs WHERE status = 'queued'`), running_jobs: await n(`SELECT count(*)::int AS n FROM intel_jobs WHERE status = 'running'`) },
  };
  let ai: 'open' | 'off' | 'postponed' | 'none' = 'off';
  let hold: { entryId: number; usd: number } | null = null;
  let reason: string | null = null;
  if (!aiAvailable) {
    reason = !cfg.ai?.enabled ? 'AI is switched off on the server (AI_ENABLED=0).' : control.paused ? 'AI is paused: the AI stages wait for the owner\'s "switch AI on". Nothing is spent.'
      : !providers.length ? 'No AI provider is configured (no API key).' : 'No AI client is available to the worker.';
  } else if (est.usd <= 0) {
    ai = 'none'; reason = 'No mode-B agent of the monthly-cycle share is switched on and scheduled: no AI work in this cycle.';
  } else {
    try {
      hold = await reserveHold(db, { cycleId: c.id, usd: est.usd, limits: await readAiLimits(db) });
      ai = 'open';
      checks.budget.ok = true;
    } catch (e) {
      if (!(e instanceof BudgetRefused)) throw e;
      ai = 'postponed'; reason = `Budget check failed: ${e.message}`;
      checks.budget.ok = false; checks.budget.reason = e.message;
    }
  }
  if (ai !== 'postponed' && checks.budget.ok === null) checks.budget.ok = true;
  await db.query(`UPDATE mb_cycles SET checks = $2::jsonb, estimate_usd = $3, hold_entry_id = $4, hold_usd = $5, ai_postponed = $6, ai_postponed_reason = $7,
      ai_state = CASE WHEN $8 THEN 'open' ELSE ai_state END, ai_opened_at = CASE WHEN $8 THEN now() ELSE ai_opened_at END WHERE id = $1`,
    [c.id, JSON.stringify(checks), est.usd, hold?.entryId ?? null, hold?.usd ?? null, ai === 'postponed', reason, ai === 'open']);
  if (ai === 'postponed') await notifyPostponed(db, deps, c.id, reason!);
  const summary = ai === 'open' ? `AI window open with one reservation of US$${hold!.usd.toFixed(2)} (the cycle's estimate; projection, not a measurement).`
    : ai === 'postponed' ? `AI stages POSTPONED: ${reason} The rule-based stages run; the administrators were informed.` : `AI stages not run: ${reason}`;
  return { status: 'succeeded' as StageStatus, result: { summary: `${summary}${openMu ? ` A monthly update started by a person (#${openMu.id}) is still open: collection waits for it.` : ''}`, counts: { estimate_usd: est.usd }, raw: checks } };
}

/** The budget check failed: an alert for the administrators (System health) and one e-mail to each. */
async function notifyPostponed(db: Db, deps: MuDeps, id: number, reason: string) {
  const title = `Monthly cycle #${id}: AI stages postponed (budget check failed)`;
  await db.query(`INSERT INTO sys_alerts (key, category, severity, title, detail) VALUES ($1, 'budget', 'warning', $2, $3) ON CONFLICT (key) DO UPDATE SET last_seen_at = now(), detail = EXCLUDED.detail`,
    [`budget:cycle:${id}:postponed`, title, `${reason} Settings → Automation → Monthly cycle; Cost Control Centre.`]).catch(() => {});
  if (!deps.mail) return;
  const to = (await db.query<{ email: string }>(`SELECT email FROM staff_users WHERE active AND role IN ('admin','super_admin','finance_admin') ORDER BY email`)).rows.map((r) => r.email);
  for (const addr of to) await deps.mail({ to: addr, subject: `aipolicy: ${title}`, text: [`${title}.`, '', reason, '', 'The rule-based stages of the cycle (collection, verification, Knowledge Engine, search, analysis, report) still run without AI.',
    'Details: the admin panel, Settings → Automation → Monthly cycle, and the Cost Control Centre.'].join('\n') }).catch(() => {});
}

// ---------------------------------------------------------------- stages 2–5 (the monthly update run)
const GROUPS: Record<string, (s: StepRow) => boolean> = {
  collection: (s) => s.kind === 'collect' || s.kind === 'discover',
  processing: (s) => ['ai-extraction', 'ai-classification'].includes(s.key) || ['sync', 'detect', 'dedup', 'relationships'].includes(s.kind),
  verification: (s) => s.key === 'ai-verification' || ['verify', 'quality'].includes(s.kind),
  integration: (s) => ['coverage', 'reconcile', 'snapshot', 'report'].includes(s.kind),
};
async function collection(db: Db, deps: MuDeps, c: CycleRow): Promise<{ status: StageStatus; result: any } | 'waiting'> {
  if (!c.mu_run_id && c.cancel_requested_by) {
    for (const k of ['processing', 'verification', 'integration']) await setStage(db, c.id, k, 'cancelled', { summary: `Not run: the cycle was cancelled by ${c.cancel_requested_by}.` });
    return { status: 'cancelled', result: { summary: `Not run: the cycle was cancelled by ${c.cancel_requested_by}.` } };
  }
  if (!c.mu_run_id) {
    const open = await openRun(db);
    if (open) return 'waiting';   // a person's monthly update is open: wait for it to finish, then run ours
    const manualDb = await manualTargets(db, 'database');
    const skipAi: Record<string, string> = {};
    const agents = await listTargets(db, 'agent');
    for (const [step, agent] of Object.entries(AGENT_OF_AI_STEP)) {
      const a = agents.find((x) => x.id === agent);
      if (c.kind === 'interim' && !(c.scope.agents ?? []).includes(agent)) skipAi[step] = `Not part of this interim cycle (agent ${agent}).`;
      else if (a?.frequency === 'manual') skipAi[step] = `The agent ${agent} is set to "manual" (Settings → Automation → Schedules): not run by the cycle.`;
      else if (a && !a.enabled) skipAi[step] = `Every AI task of the agent ${agent} is switched off (Cost Control Centre): not run.`;
    }
    let datasets: string[] | null = null;
    if (c.kind === 'interim') {
      datasets = [...new Set([...(c.scope.datasets ?? []), ...(c.scope.agents ?? []).flatMap((a) => AGENT_DATASETS[a] ?? [])])].filter((d) => (RUN_DATASETS as readonly string[]).includes(d));
      if (!datasets.length) {
        for (const k of ['collection', 'processing', 'verification', 'integration']) await setStage(db, c.id, k, 'skipped', { summary: 'This interim cycle collects no database.' });
        return { status: 'skipped', result: { summary: 'This interim cycle collects no database.' } };
      }
    }
    const r = await startRun(db, { by: `monthly cycle #${c.id}`, startPaused: !!deps.cfg.ai?.startPaused, datasets, cycle: { id: c.id, ai: c.ai_state === 'open', skipAi, exclude: manualDb } });
    await db.query(`UPDATE mb_cycles SET mu_run_id = $2, current_stage = 'collection' WHERE id = $1`, [c.id, r.run.id]);
    for (const k of ['processing', 'verification', 'integration']) await setStage(db, c.id, k, 'running', { summary: `Inside monthly update #${r.run.id}.` });
    return 'waiting';
  }
  const run = await getRun(db, c.mu_run_id);
  if (run && ['queued', 'running', 'cancelling'].includes(run.status)) return 'waiting';
  const steps = await stepsOf(db, c.mu_run_id);
  const approvals = await approvalsOf(db, c.mu_run_id).catch(() => []);
  let collectionOut: { status: StageStatus; result: any } = { status: 'succeeded', result: {} };
  for (const [k, inGroup] of Object.entries(GROUPS)) {
    const mine = steps.filter(inGroup);
    const bad = mine.filter((s) => ['failed', 'timed_out', 'cancelled'].includes(s.status));
    const aiSteps = mine.filter((s) => s.kind === 'ai');
    const lines = mine.map((s) => `${s.label.split(':')[0]}: ${s.status.replace(/_/g, ' ')}`);
    const waitingApproval = approvals.filter((a) => a.waiting > 0 && !a.decision);
    const summary = k === 'integration'
      ? `${plural(waitingApproval.length, 'database')} with items waiting for the owner's approval (${approvals.reduce((n, a) => n + a.waiting, 0)} items). Nothing is published without a person.`
      : `${plural(mine.length, 'step')} of monthly update #${c.mu_run_id}: ${mine.length - bad.length} finished, ${bad.length} failed or stopped.`;
    const postponed = (k === 'processing' || k === 'verification') && c.ai_postponed;
    const status: StageStatus = run?.status === 'cancelled' ? 'cancelled' : bad.length && bad.length === mine.length && mine.length ? 'failed' : postponed ? 'postponed' : 'succeeded';
    const result = { summary: postponed ? `${summary} AI part postponed: ${c.ai_postponed_reason}` : summary, steps: lines,
      counts: { steps: mine.length, failed: bad.length, ai_steps_run: aiSteps.filter((s) => s.status === 'succeeded').length }, ...(k === 'integration' ? { approvals } : {}) };
    if (k === 'collection') { collectionOut = { status, result }; continue; }
    await setStage(db, c.id, k, status, result);
  }
  return collectionOut;
}

async function setStage(db: Db, id: number, key: string, status: StageStatus, result: any, error: string | null = null) {
  const terminal = TERMINAL.includes(status);
  await db.query(`UPDATE mb_cycle_stages SET status = $3, result = $4::jsonb, error = $5, started_at = coalesce(started_at, clock_timestamp()), finished_at = CASE WHEN $6 THEN clock_timestamp() ELSE finished_at END
    WHERE cycle_id = $1 AND key = $2`, [id, key, status, JSON.stringify(result ?? {}), error, terminal]);
}

// ---------------------------------------------------------------- stages 6–10
async function analysisStage(db: Db, deps: MuDeps, c: CycleRow) {
  await ensureRegisteredTypes(db);
  const q = await ANALYSIS_REFRESH.enqueue(db, { month: c.period }, { idempotencyKey: `analysis:${c.period}:cycle-${c.id}`, requestedBy: `monthly cycle #${c.id}` });
  let r: any = null;
  for (let i = 0; i < 3; i++) {
    const job = await claimNext(db, [ANALYSIS_REFRESH.type]);
    if (!job) break;
    r = await runClaimed(db, deps, job);
    if (job.id === q.id) break;
  }
  const j = q.id ? (await db.query<any>(`SELECT status, stats, error FROM intel_jobs WHERE id = $1`, [q.id])).rows[0] : null;
  if (j?.status === 'succeeded') return { status: 'succeeded' as StageStatus, result: { summary: `Analysis refreshed for ${c.period}: ${j.stats?.recomputed ?? 0} output(s) recomputed, ${j.stats?.unchanged ?? 0} unchanged (inputs did not change).`, raw: j.stats } };
  if (j?.status === 'failed' || r?.ok === false) return { status: 'failed' as StageStatus, result: { summary: `Analysis refresh failed: ${j?.error ?? r?.error ?? 'unknown'}` } };
  return { status: 'succeeded' as StageStatus, result: { summary: `Analysis refresh queued (job ${q.id ?? 'existing'}); the queue worker runs it.` } };
}

async function costsOf(db: Db, id: number) {
  const rows = (await db.query<{ stage: string | null; usd: number; n: number }>(`SELECT cycle_stage AS stage, sum(coalesce(actual_usd, reserved_usd))::float AS usd, count(*)::int AS n
    FROM ai_ledger_entries WHERE cycle_id = $1 AND state <> 'held' AND NOT (state = 'released' AND task = 'monthly_cycle.hold') GROUP BY cycle_stage ORDER BY 1`, [id])).rows;
  const total = rows.reduce((a, r) => a + r.usd, 0);
  return { totalUsd: Math.round(total * 1e6) / 1e6, requests: rows.reduce((a, r) => a + r.n, 0), byStage: rows.map((r) => ({ stage: r.stage ?? 'unattributed', usd: Math.round(r.usd * 1e6) / 1e6, requests: r.n })) };
}

async function reportStage(db: Db, c: CycleRow) {
  const stages = await stagesOf(db, c.id);
  const run = c.mu_run_id ? await getRun(db, c.mu_run_id) : null;
  const steps = c.mu_run_id ? await stepsOf(db, c.mu_run_id) : [];
  const tally = steps.reduce((a, s) => { const t = (s.result as any)?.tally; if (t) { a.tried += t.tried; a.ok += t.ok; a.failed += t.failed; } return a; }, { tried: 0, ok: 0, failed: 0 });
  const failedSources = steps.flatMap((s) => ((s.result as any)?.sources ?? []).filter((x: any) => x.ok === false).map((x: any) => ({ step: s.key, id: x.id, name: x.name, reason: x.reason }))).slice(0, 100);
  const counts = (key: string) => (steps.find((s) => s.key === key)?.result as any)?.counts ?? null;
  const reviewOpen = Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM rev_tasks WHERE state IN ('open','in_progress')`).catch(() => ({ rows: [{ n: 0 }] }))).rows[0]?.n ?? 0);
  const report = {
    cycle: c.id, kind: c.kind, period: c.period, trigger: c.trigger, generated_at: new Date().toISOString(),
    collected: { sources_tried: tally.tried, sources_read: tally.ok, sources_failed: tally.failed, steps: steps.filter((s) => s.kind === 'collect' || s.kind === 'discover').map((s) => ({ key: s.key, dataset: s.dataset, status: s.status, summary: (s.result as any)?.summary ?? null })) },
    failed_source_connections: failedSources,
    records: run?.report ?? null,
    duplicates: counts('dedup'), relationships: counts('relationships'), change_detection: counts('change-detect'),
    awaiting_review: reviewOpen,
    approvals_pending: (stages.find((s) => s.key === 'integration')?.result?.approvals ?? []).filter((a: any) => a.waiting > 0 && !a.decision),
    databases_updated: [...new Set(steps.filter((s) => s.dataset && s.status === 'succeeded').map((s) => s.dataset))],
    observatories_refreshed: (steps.find((s) => s.key === 'observatory-datasets-collect')?.status === 'succeeded') ? OBSERVATORIES.map((o) => o.id) : [],
    knowledge_graph: stages.find((s) => s.key === 'knowledge-sync')?.result ?? null,
    analysis: stages.find((s) => s.key === 'analysis')?.result ?? null,
    newsletter: stages.find((s) => s.key === 'newsletter')?.result ?? null,
    ai: { state: c.ai_state, postponed: c.ai_postponed, reason: c.ai_postponed_reason, estimate_usd: c.estimate_usd, hold_usd: c.hold_usd, costs: await costsOf(db, c.id) },
    non_ai_costs: { usd: 0, note: 'Free and public sources only (the connector guard refuses paid sources); the server is a fixed monthly cost (Cost Control Centre, ledger C).' },
    failed_stages: stages.filter((s) => s.status === 'failed').map((s) => s.key),
    postponed_stages: stages.filter((s) => s.status === 'postponed').map((s) => s.key),
  };
  await db.query(`UPDATE mb_cycles SET report = $2::jsonb WHERE id = $1`, [c.id, JSON.stringify(report)]);
  return { status: 'succeeded' as StageStatus, result: { summary: `Report written: ${tally.tried} sources tried (${tally.failed} failed), ${report.approvals_pending.length} database(s) waiting for approval, ${reviewOpen} review task(s) open, AI cost US$${report.ai.costs.totalUsd.toFixed(2)}.` } };
}

async function shutdown(db: Db, deps: MuDeps, c: CycleRow) {
  await db.query(`UPDATE mb_cycles SET ai_state = CASE WHEN ai_state = 'open' THEN 'closed' ELSE ai_state END, ai_closed_at = CASE WHEN ai_state = 'open' THEN now() ELSE ai_closed_at END WHERE id = $1`, [c.id]);
  const released = await releaseHold(db, c.hold_entry_id);
  const open = Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ai_ledger_entries WHERE cycle_id = $1 AND state IN ('reserved','held')`, [c.id])).rows[0]?.n ?? 0);
  const costs = await costsOf(db, c.id);
  const s = await readCycleSettings(db);
  const next = c.kind === 'monthly' ? nextCycleAt(s, nowOf(deps), true) : null;
  await db.query(`UPDATE mb_cycles SET next_cycle_at = $2, report = coalesce(report, '{}'::jsonb) || jsonb_build_object('final_costs', $3::jsonb, 'released_usd', $4::numeric, 'open_reservations_at_shutdown', $5::int) WHERE id = $1`,
    [c.id, next?.toISOString() ?? null, JSON.stringify(costs), released, open]);
  return { status: 'succeeded' as StageStatus, result: { summary: `AI window closed; US$${released.toFixed(2)} of the reservation released; final AI cost US$${costs.totalUsd.toFixed(2)}${open ? `; ${open} request reservation(s) still open (they expire and are charged in full)` : ''}.${next ? ` Next scheduled cycle: ${next.toISOString().slice(0, 16).replace('T', ' ')} UTC.` : s.enabled ? '' : ' The monthly schedule is off.'}`,
    counts: { released_usd: released, open_reservations: open, final_ai_usd: costs.totalUsd } } };
}

async function siteRebuild(db: Db) {
  const s = await readCycleSettings(db);
  if (!s.rebuildHookUrl) return { status: 'skipped' as StageStatus, result: { summary: 'No rebuild hook is configured (empty by default): no call made.' } };
  try {
    const res = await fetch(s.rebuildHookUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(15_000) });
    return { status: (res.ok ? 'succeeded' : 'failed') as StageStatus, result: { summary: `Rebuild hook answered HTTP ${res.status}.` } };
  } catch (e) { return { status: 'failed' as StageStatus, result: { summary: `Rebuild hook not reached: ${errText(e)}` } }; }
}

// ---------------------------------------------------------------- the tick
export function statusOf(stages: Pick<StageRow, 'key' | 'status'>[], cancelled: boolean): 'completed' | 'partial' | 'failed' | 'cancelled' {
  if (cancelled) return 'cancelled';
  if (stages.some((s) => (s.key === 'initiation' || s.key === 'shutdown') && s.status === 'failed')) return 'failed';
  return stages.some((s) => ['failed', 'postponed', 'cancelled'].includes(s.status)) ? 'partial' : 'completed';
}

/** Advances the running cycle as far as it can go now. Returns what it did. */
async function advance(db: Db, deps: MuDeps, until: number) {
  let c = (await runningCycle(db))!;
  const done: string[] = [];
  for (;;) {
    c = (await getCycle(db, c.id))!;
    const stages = await stagesOf(db, c.id);
    const next = stages.find((s) => !TERMINAL.includes(s.status) && !(['processing', 'verification', 'integration'].includes(s.key) && s.status === 'running'));
    if (!next) break;
    if (c.cancel_requested_by && !['report', 'shutdown', 'site-rebuild', 'collection'].includes(next.key)) {
      await setStage(db, c.id, next.key, 'cancelled', { summary: `Not run: the cycle was cancelled by ${c.cancel_requested_by}.` });
      continue;
    }
    await db.query(`UPDATE mb_cycles SET current_stage = $2, last_tick_at = now() WHERE id = $1`, [c.id, next.key]);
    if (next.status === 'pending') await db.query(`UPDATE mb_cycle_stages SET status = 'running', started_at = clock_timestamp() WHERE cycle_id = $1 AND key = $2`, [c.id, next.key]);
    let out: { status: StageStatus; result: any } | 'waiting';
    try {
      switch (next.key) {
        case 'initiation': out = await initiation(db, deps, c); break;
        case 'collection': out = await collection(db, deps, c); break;
        case 'knowledge-sync': { const r = await runKnowledgeSync(db, `monthly cycle #${c.id}`); out = { status: 'succeeded', result: { summary: `Knowledge graph: ${r.graph.edges_current} current edges; ${r.duplicates?.created ?? 0} new cross-database duplicate candidates for review (nothing merged).`, raw: { graph: r.graph, duplicates: r.duplicates } } }; break; }
        case 'search-sync': { const r: any = await runSearchSync(db, `monthly cycle #${c.id}`); out = { status: 'succeeded', result: { summary: 'Search index reconciled after the Knowledge Engine refresh.', raw: r?.stats ?? r } }; break; }
        case 'analysis': out = await analysisStage(db, deps, c); break;
        case 'newsletter': {
          if (c.kind === 'interim') { out = { status: 'skipped', result: { summary: 'Interim cycle: the newsletter is drafted in the monthly cycle only.' } }; break; }
          const r = await draftForCycle(db, deps.ai ?? null, deps.cfg, c.mu_run_id, `monthly cycle #${c.id}`);
          out = { status: r.status === 'drafted' || r.status === 'waiting_for_approvals' ? 'succeeded' : 'skipped', result: { summary: r.note, newsletter: r } };
          break;
        }
        case 'report': out = await reportStage(db, c); break;
        case 'shutdown': out = await shutdown(db, deps, c); break;
        case 'site-rebuild': out = await siteRebuild(db); break;
        default: out = { status: 'skipped', result: { summary: 'Unknown stage.' } };
      }
    } catch (e) {
      log('error', 'monthly cycle: stage failed', { component: 'monthly-cycle', cycle: c.id, stage: next.key, detail: errText(e) });
      out = { status: 'failed', result: { summary: `Failed: ${errText(e)}`, errors: [errText(e)] } };
    }
    if (out === 'waiting') { await db.query(`UPDATE mb_cycle_stages SET status = 'waiting' WHERE cycle_id = $1 AND key = $2 AND status = 'running'`, [c.id, next.key]); break; }
    const cost = await db.query<{ usd: number }>(`SELECT coalesce(sum(coalesce(actual_usd, reserved_usd)), 0)::float AS usd FROM ai_ledger_entries WHERE cycle_id = $1 AND cycle_stage = $2 AND state <> 'held'`, [c.id, next.key]);
    await setStage(db, c.id, next.key, out.status, out.result, out.status === 'failed' ? String(out.result?.summary ?? '').slice(0, 1000) : null);
    await db.query(`UPDATE mb_cycle_stages SET cost_usd = $3 WHERE cycle_id = $1 AND key = $2`, [c.id, next.key, cost.rows[0]?.usd ?? 0]);
    done.push(next.key);
    if (Date.now() >= until) break;
  }
  const stages = await stagesOf(db, c.id);
  if (stages.every((s) => TERMINAL.includes(s.status))) {
    const status = statusOf(stages, !!c.cancel_requested_by);
    await db.query(`UPDATE mb_cycles SET status = $2, finished_at = now(), current_stage = NULL, ai_state = CASE WHEN ai_state = 'open' THEN 'closed' ELSE ai_state END WHERE id = $1 AND status = 'running'`, [c.id, status]);
    await releaseHold(db, c.hold_entry_id);   // never left behind, whatever happened
    log('info', 'monthly cycle finished', { component: 'monthly-cycle', cycle: c.id, status });
  }
  return { cycle: c.id, stages: done };
}

/** Interim runs of targets scheduled more often than monthly (a Super Administrator confirmed each). */
async function interim(db: Db, deps: MuDeps, now: Date) {
  const due = await dueInterim(db, now);
  if (!due.length) return null;
  const out: Record<string, unknown> = {};
  const datasets = new Set<string>(), agents = new Set<string>();
  for (const t of due) {
    if (t.type === 'database') datasets.add(t.id);
    else if (t.type === 'observatory') for (const d of OBSERVATORIES.find((o) => o.id === t.id)?.datasets ?? []) datasets.add(d);
    else if (t.type === 'agent') agents.add(t.id);
    else if (t.type === 'source') {
      const ok = (await db.query(`SELECT 1 FROM src_sources WHERE id = $1 AND enabled AND collection <> 'none' AND access IN ('public','free_registration') AND auth_secret_name IS NULL`, [t.id])).rows.length;
      if (ok) { await ensureRegisteredTypes(db); await COLLECT_SOURCE.enqueue(db, { source_id: t.id, actor: 'schedule' }, { idempotencyKey: `schedule:${t.id}:${now.toISOString().slice(0, 13)}`, sourceRegistryId: t.id }); }
      out[`source:${t.id}`] = ok ? 'queued' : 'not collectable automatically';
      await markRun(db, 'source', t.id, now);
    } else if (t.type === 'workflow' && t.id === 'analysis-refresh') {
      const r = await refreshAnalysis(db, { by: 'schedule (interim)', mode: 'B', ref: periodOf(now) });
      out['workflow:analysis-refresh'] = { run_id: r.run_id };
      await markRun(db, 'workflow', t.id, now);
    }
  }
  if ((datasets.size || agents.size) && !(await openRun(db))) {
    const r = await startCycle(db, deps, { trigger: 'schedule', kind: 'interim', by: 'schedule (interim)', scope: { datasets: [...datasets], agents: [...agents] } });
    if (r.created) for (const t of due.filter((x) => ['database', 'observatory', 'agent'].includes(x.type))) await markRun(db, t.type, t.id, now);
    out.interim_cycle = r.cycle?.id ?? null;
  }
  return out;
}

/**
 * The worker job "monthly-cycle": start the scheduled cycle when due, start interim runs, advance the running cycle.
 * Safe to call as often as you like. Never switches AI on.
 */
export async function tickCycle(db: Db, deps: MuDeps, o: { budgetMs?: number } = {}) {
  const now = nowOf(deps);
  const until = Date.now() + (o.budgetMs ?? 4 * 60_000);
  let started: number | null = null, interimOut: unknown = null;
  if (!(await runningCycle(db))) {
    const s = await readCycleSettings(db);
    const period = periodOf(now);
    const ran = (await db.query(`SELECT 1 FROM mb_cycles WHERE kind = 'monthly' AND period = $1 LIMIT 1`, [period])).rows.length > 0;
    if (s.enabled && !ran && now.getTime() >= startOf(s, now.getUTCFullYear(), now.getUTCMonth()).getTime() && !(await openRun(db))) {
      const r = await startCycle(db, deps, { trigger: 'schedule', by: 'schedule' });
      if (r.created) started = r.cycle!.id;
    }
    if (!started) interimOut = await interim(db, deps, now);
  }
  if (!(await runningCycle(db))) return { cycle: null, started, interim: interimOut };
  return { ...(await advance(db, deps, until)), started, interim: interimOut };
}

/** Works a cycle (and its monthly update run) in this process until it is finished: tests and the CLI. */
export async function driveCycle(db: Db, deps: MuDeps, o: { maxTicks?: number; minutes?: number; between?: () => Promise<void> } = {}) {
  const stop = Date.now() + (o.minutes ?? 60) * 60_000;
  for (let i = 0; i < (o.maxTicks ?? 10_000) && Date.now() < stop; i++) {
    const c = await runningCycle(db);
    if (!c) return;
    await advance(db, deps, Date.now() + 60_000);
    if (c.mu_run_id || (await getCycle(db, c.id))?.mu_run_id) await tickMonthlyUpdate(db, deps, { budgetMs: 60_000 });
    await o.between?.();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { loadConfig } = await import('../config.js');
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const { createMailer } = await import('../mailer.js');
  const { createAi } = await import('../ai/llm.js');
  const cfg = loadConfig();
  const db = await openDb(cfg.databaseUrl);
  await migrate(db);
  const deps: MuDeps = { cfg, ai: createAi(cfg.ai, db), mail: createMailer(cfg.mail, cfg.env) };
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === 'start') {
    const by = process.argv.includes('--by') ? process.argv[process.argv.indexOf('--by') + 1]! : 'command line';
    const r = await startCycle(db, deps, { trigger: 'manual', by });
    console.log(r.created ? `Monthly cycle #${r.cycle!.id} started; the worker carries it out.` : `Monthly cycle #${r.cycle?.id} is already running.`);
  } else if (cmd === 'drive') await driveCycle(db, deps, { minutes: Number(arg ?? 60) });
  const last = (await listCycles(db, 1))[0];
  if (last) {
    console.log(`Cycle #${last.id} (${last.kind}, ${last.period}): ${last.status}; AI ${last.ai_state}${last.ai_postponed ? ' (postponed)' : ''}`);
    for (const s of await stagesOf(db, last.id)) console.log(`  ${String(s.stage).padStart(2)} ${s.status.padEnd(10)} ${s.label}${s.result?.summary ? `\n        ${s.result.summary}` : ''}`);
  } else console.log('No monthly cycle has run yet.');
  await db.close();
}
