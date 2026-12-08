// The owner's "Run monthly update" (owner, 24 Nov 2026, finishing package item 7; docs/MONTHLY-UPDATE.md).
//
// One admin action (Settings → Monthly update; Super Administrators and Administrators) plans a run: every update step
// of the eleven datasets, in a fixed order (STEPS below). Each step is one job of the shared queue (type
// monthly_update_step, idempotency key monthly-update:<run>:<step>:<check>, one step job at a time per run). The
// worker job "monthly-update" (every minute, under its lock) advances the run and works its step jobs; a restart takes
// the run up where it stood (the plan, each step's state and its sub-jobs are in the database, leases are reclaimed).
//
// Rules every step keeps:
//   * nothing is published: collectors create candidates, change detection creates proposals and suggestions, the
//     rules propose duplicates and relationships — all of it waits in the review queues; the Algorithm Register is
//     COMPARED only (a dry run: its changes would become public with a refresh, so a person applies it);
//   * no AI: AI steps are listed as "waiting for the AI switch" while AI is paused and are never run by a monthly update;
//   * one failing source or step never stops another; a failure is reported with its reason;
//   * a collector's sub-jobs (one per source) are ordinary queue jobs of their own type, tagged with the run, so their
//     retries and dead letter work as everywhere else; the step works them itself and waits for the rest.
//
// CLI: npm run monthly:update -- status | start [--by "name"] | drive [minutes]   (drive works the run in this process)
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import type { Db } from '../db.js';
import type { Config } from '../config.js';
import type { Ai } from '../ai/llm.js';
import type { Mailer } from '../mailer.js';
import type { Fetcher } from '../core/http.js';
import type { Adapter } from '../algorithms/adapters/types.js';
import { log } from '../core/log.js';
import { withJobLock } from '../job-lock.js';
import { defineJob, ensureRegisteredTypes, runClaimed, type RegisteredJob } from '../modules/jobs/registry.js';
import { claimNext, enqueueJob, reclaimExpired } from '../modules/jobs/queue.js';
import { getSetting } from '../modules/config/store.js';
import { readAiControl } from '../ai/control.js';
import { collectable } from '../modules/sources/vocab.js';
import { configurableMethods } from '../modules/connectors/registry.js';
import { routeChanges } from '../modules/changes/detect.js';
import { runDedup } from '../modules/dedup/engine.js';
import { COLLECT_SOURCE } from './collect.js';
import { LAW_LISTING, runChangeDetection } from './change-detect.js';
import { runSourcesSync } from './sources-sync.js';
import { runEvidenceSync } from './evidence-sync.js';
import { runEntitiesSync } from './entities-sync.js';
import { runVerificationSync } from './verification-sync.js';
import { runRelationshipsJob } from './relationships.js';
import { runQualityReport } from './quality-report.js';
import { runCoverage } from './coverage.js';
import { runSearchSync } from './search-sync.js';
import { runVersionsSync } from './versions-sync.js';
import { runReviewSync } from './review-sync.js';
import { runSourceDiscovery } from './source-discovery.js';
import { snapshotAll } from './dataset-snapshots.js';
import { syncWatches, runWatches } from '../intel/change-monitor.js';
import { syncHubSources } from '../intel/sources.js';
import { enqueue as enqueueLegacy } from '../intel/queue.js';
import { runQueue } from '../intel/runner.js';
import { scheduleDiscovery } from '../intel/discovery.js';
import { snapshotCoverage } from '../intel/stats.js';
import { syncStatusBriefs } from '../intel/status-brief.js';
import { runRefresh } from '../algorithms/refresh.js';
import { queueRun as queueIncidentRun, executeNextRun as executeIncidentRun, INCIDENTS_JOB, INCIDENTS_LOCK_MINUTES } from '../incidents/monthly.js';
import { prepareTracker, ENFORCEMENT_COLLECT } from '../modules/datasets/enforcement/index.js';
import { prepareAssessments, ASSESSMENT_COLLECT } from '../modules/datasets/impact-assessments/index.js';
import { prepareEvaluations, EVALUATION_COLLECT } from '../modules/datasets/evaluations/index.js';
import { prepareStandards, STANDARDS_COLLECT } from '../modules/datasets/standards-implementation/index.js';
import { prepareAccountability } from '../modules/datasets/accountability/index.js';
import { prepareGovernance } from '../modules/datasets/governance-implementation/index.js';
import { buildReport, sendNotice, takeBaseline } from './monthly-update-report.js';
import { prepareObservatories, scheduleObservatoryCollection } from './observatories-collect.js';
import { runTextWatch, runTextQueue } from './provision-matrix-text-watch.js';
import { runStateDutiesCheck, STATE_DUTIES_CHECK_UNIT } from './state-duties-check.js';
import { runWaitingVerification } from '../intel/verify.js';
import { verifierFetcher } from '../intel/verify-fetch.js';
import { manualTargets } from '../modules/automation/schedules.js';
import { registerPhase2Sources, PHASE2_DATASETS } from '../modules/sources/phase2.js';
import { countSeries } from '../modules/series/index.js';
import { monthlyIndex } from '../modules/accountability-index/edition.js';
import { monthlyOfficeLookup } from '../algorithms/office-lookup/monthly.js';
import { recheckBills } from '../modules/debates/index.js';
import { RUN_TARGET_IDS, OBSERVATORY_COLLECT_STEP, jobTypesOfStep, targetsOfStep, targetById } from '../modules/targets/registry.js';

export const MU_JOB = 'monthly-update';
export const MU_STEP_TYPE = 'monthly_update_step';
/** The configuration-centre switch (default on): scheduled collectors are held; the monthly update reads the sources. */
export const GATE_KEY = 'automation.collectors_only_via_monthly_update';

export interface MuDeps { db?: Db; cfg: Config; ai?: Ai | null; mail?: Mailer | null; fetcher?: Fetcher; now?: () => Date; storageDir?: string;
  /** How long one step job works before it hands back (and is checked again a minute later). Default 20 minutes. */
  stepBudgetMs?: number;
  /** Tests: the Register adapters (default: the real ones) and the pause between two requests to one host. */
  registerAdapters?: Record<string, Adapter>; gapMs?: number }
const nowOf = (d: Pick<MuDeps, 'now'>) => (d.now ?? (() => new Date()))();

/** Is the switch "Run collectors only through the monthly update" on? (Default on; an unreadable value counts as on.) */
export async function collectorsGated(db: Db): Promise<boolean> {
  try { return (await getSetting<boolean>(db, GATE_KEY)) !== false; } catch { return true; }
}

// ---------------------------------------------------------------- the plan
export type StepKind = 'collect' | 'discover' | 'verify' | 'sync' | 'detect' | 'dedup' | 'relationships' | 'quality' | 'coverage' | 'reconcile' | 'snapshot' | 'report' | 'ai';
export type StepStatus = 'pending' | 'queued' | 'running' | 'waiting' | 'succeeded' | 'failed' | 'skipped' | 'waiting_for_ai' | 'timed_out' | 'cancelled';
export const TERMINAL: StepStatus[] = ['succeeded', 'failed', 'skipped', 'waiting_for_ai', 'timed_out', 'cancelled'];
export interface SourceRow { id: string; name: string; ok: boolean | null; reason?: string | null; items?: number | null; new?: number | null }
export interface StepResult {
  summary: string;
  /** One row per source read (capped); `tally` counts all of them. ok null = still waiting for its job. */
  sources?: SourceRow[]; tally?: { tried: number; ok: number; failed: number; pending: number };
  not_collected?: { id: string; name: string; reason: string }[];
  counts?: Record<string, number>; notes?: string[]; errors?: string[]; raw?: unknown;
}
type Outcome = { done: true; result: StepResult; failed?: boolean; timedOut?: boolean } | { done: false; result: StepResult; recheckMinutes?: number; waitHours?: number };
interface StepCtx {
  db: Db; deps: MuDeps; runId: number; tag: string; who: string; startedAt: Date; state: Record<string, any>;
  /** The run's options (datasets, and since Phase 4 the monthly cycle it belongs to: cycle_id, ai). */
  options: Record<string, any>;
  /** Past the step's waiting deadline: the step must return done (what is still missing is reported). */
  final: boolean; until: number;
  save: () => Promise<void>; cancelled: () => Promise<boolean>;
}
interface StepDef { key: string; phase: number; dataset: string | null; label: string; kind: StepKind; ai?: string; run?: (c: StepCtx) => Promise<Outcome>;
  /** A step that collects for several databases: out of an update's scope only when none of them is in it. */
  datasets?: string[] }
export const PHASES: Record<number, string> = {
  1: 'Collection from the sources', 2: 'Verification re-checks', 3: 'Shared layers (sources, evidence, entities)', 4: 'Document change detection',
  5: 'Verification of published records', 6: 'Deduplication', 7: 'Relationships and derived proposals', 8: 'Data-quality report', 9: 'Coverage',
  10: 'Search, versions and review reconciliations', 11: 'Dataset snapshots', 12: 'Run report',
};

const done = (result: StepResult, failed = false): Outcome => ({ done: true, result, failed });
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const tallyOf = (rows: SourceRow[]) => ({ tried: rows.length, ok: rows.filter((r) => r.ok === true).length, failed: rows.filter((r) => r.ok === false).length, pending: rows.filter((r) => r.ok === null).length });
const sourcesLine = (t: { tried: number; ok: number; failed: number; pending: number }) =>
  `${plural(t.tried, 'source')} tried: ${t.ok} read, ${t.failed} failed${t.pending ? `, ${t.pending} still waiting` : ''}`;
const errText = (e: unknown) => String((e as Error)?.message ?? e).slice(0, 400);

// ---------------------------------------------------------------- sub-jobs of the shared queue, tagged with the run
/** Adds a registered job of another type for this run (its own payload plus the run's tag; key per run and source). */
async function enqueueTagged(c: StepCtx, job: RegisteredJob<any, any>, payload: Record<string, unknown>, key: string, sourceRegistryId?: string | null) {
  await ensureRegisteredTypes(c.db);
  const p = job.payload.parse(payload);
  return enqueueJob(c.db, { type: job.type, payload: { ...p, monthly_update: c.runId }, idempotencyKey: `monthly-update:${c.runId}:${job.type}:${key}`,
    concurrencyKey: job.concurrencyKey?.(p) ?? null, priority: job.priority, requestedBy: c.tag, sourceRegistryId: sourceRegistryId ?? null });
}
/** Works this run's queued sub-jobs of `types` in this process until none is due, the budget is used up or the run is cancelled. */
async function workTagged(c: StepCtx, types: string[]) {
  let n = 0;
  while (Date.now() < c.until) {
    if (await c.cancelled()) break;
    const job = await claimNext(c.db, types, { payload: { monthly_update: c.runId } });
    if (!job) break;
    await runClaimed(c.db, c.deps, job);
    n++;
  }
  return n;
}
interface TaggedJob { id: number; type: string; status: string; error: string | null; stats: any; source_id: string | null; name: string | null; dead: boolean }
async function taggedJobs(db: Db, runId: number, types: string[]): Promise<TaggedJob[]> {
  return (await db.query<TaggedJob>(`SELECT j.id::int AS id, j.type, j.status, j.error, j.stats, j.payload->>'source_id' AS source_id, s.name, j.dead_at IS NOT NULL AS dead
    FROM intel_jobs j LEFT JOIN src_sources s ON s.id = j.payload->>'source_id'
    WHERE j.type = ANY($1::text[]) AND j.payload @> $2::jsonb ORDER BY j.id`, [types, JSON.stringify({ monthly_update: runId })])).rows;
}
/** A collector job's outcome as a source row: read, failed (with the reason) or still waiting (queued, retrying). */
function sourceOf(j: TaggedJob): SourceRow {
  const id = j.source_id ?? `job ${j.id}`, name = j.name ?? id;
  if (j.status === 'succeeded') {
    const s = j.stats ?? {};
    if (s.ok === false) return { id, name, ok: false, reason: `${s.error_class ?? 'failed'}${s.error ? `: ${String(s.error).slice(0, 200)}` : ''}` };
    return { id, name, ok: true, items: s.items ?? s.items_listed ?? null, new: s.created ?? s.new_instruments ?? null };
  }
  if (j.status === 'failed') return { id, name, ok: false, reason: `${j.dead ? 'dead letter after its last attempt' : 'failed'}: ${(j.error ?? '').slice(0, 200)}` };
  if (j.status === 'cancelled') return { id, name, ok: false, reason: 'cancelled' };
  return { id, name, ok: null, reason: j.status === 'queued' ? 'queued (a retry may be waiting)' : j.status };
}
const stillOpen = (jobs: { status: string }[]) => jobs.filter((j) => ['queued', 'running', 'paused'].includes(j.status)).length;

// ---------------------------------------------------------------- the observatory collectors
interface ObsCollector { key: string; dataset: string; label: string; job: RegisteredJob<any, any>; prepare: (db: Db) => Promise<unknown>; prepareLabel: string }
const OBSERVATORIES: ObsCollector[] = [
  { key: 'enforcement-collect', dataset: 'enforcement', label: 'AI Enforcement & Litigation Tracker: link sources, candidates from the Incident Map and Law & Standards, collect every linked source', job: ENFORCEMENT_COLLECT, prepare: prepareTracker, prepareLabel: 'candidates from our own data' },
  { key: 'impact-assessments-collect', dataset: 'impact-assessments', label: 'Global Algorithm Register: AI Impact Assessment Registry: link sources, candidates from the Algorithm Register, collect every linked source', job: ASSESSMENT_COLLECT, prepare: prepareAssessments, prepareLabel: 'candidates from our own data' },
  { key: 'evaluations-collect', dataset: 'evaluations', label: 'AI Evaluation & Audit Database: link sources, candidates from the Algorithm Register, collect every linked source', job: EVALUATION_COLLECT, prepare: prepareEvaluations, prepareLabel: 'candidates from our own data' },
  { key: 'standards-collect', dataset: 'standards-implementation', label: 'Rules in Practice Tracker: Standards Implementation Tracker: link sources, write the catalogue, collect every linked source', job: STANDARDS_COLLECT, prepare: prepareStandards, prepareLabel: 'catalogue and candidates' },
];
// Each tracker step works exactly the job types the Target Registry gives its dataset (checked here and in test/target-registry.test.ts).
for (const o of OBSERVATORIES) {
  const t = targetById(o.dataset);
  if (!t || t.collector.kind !== 'jobs' || t.collector.step !== o.key || t.collector.jobTypes.join() !== o.job.type)
    throw new Error(`monthly-update: step ${o.key} (job ${o.job.type}) does not match the Target Registry entry of ${o.dataset}`);
}
const notCollectedReason = (s: { collect: boolean; enabled: boolean; access: string; auth_secret_name: string | null }) =>
  !s.collect ? 'read by a person (collection is off for this dataset)' : !s.enabled ? 'switched off in the source registry'
    : !collectable(s.access) ? `not collected: ${String(s.access).replace(/_/g, ' ')}` : s.auth_secret_name ? 'needs a login: not collected' : null;

function observatoryStep(o: ObsCollector): StepDef {
  return { key: o.key, phase: 1, dataset: o.dataset, label: o.label, kind: 'collect', run: async (c) => {
    if (!c.state.prepared) {
      try { c.state.prepare = await o.prepare(c.db); } catch (e) { c.state.prepare_error = errText(e); }
      c.state.prepared = true; await c.save();
    }
    if (!c.state.queued) {
      const linked = (await c.db.query<any>(`SELECT s.id, s.name, l.collect, s.enabled, s.access, s.auth_secret_name, s.connector_config FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id
        WHERE l.dataset = $1 ORDER BY s.id`, [o.dataset])).rows;
      const notCollected: StepResult['not_collected'] = [];
      for (const s of linked) {
        const why = notCollectedReason(s);
        if (why) { notCollected.push({ id: s.id, name: s.name, reason: why }); continue; }
        await enqueueTagged(c, o.job, { source_id: s.id }, s.id, s.id);
      }
      Object.assign(c.state, { queued: true, not_collected: notCollected, linked: linked.length }); await c.save();
    }
    await workTagged(c, [o.job.type]);
    const jobs = await taggedJobs(c.db, c.runId, [o.job.type]);
    const sources = jobs.map(sourceOf), t = tallyOf(sources);
    const created = jobs.reduce((n, j) => n + (Number(j.stats?.created) || 0), 0);
    const result: StepResult = { summary: `${sourcesLine(t)}; ${plural(created, 'new candidate')} from the sources; ${plural(c.state.not_collected.length, 'linked source')} not collected automatically.`,
      sources, tally: t, not_collected: c.state.not_collected, counts: { candidates_from_sources: created, linked_sources: c.state.linked }, raw: { prepare: c.state.prepare ?? null },
      errors: c.state.prepare_error ? [`Preparation (${o.prepareLabel}) failed: ${c.state.prepare_error}`] : [] };
    if (stillOpen(jobs) && !c.final) return { done: false, result, recheckMinutes: stillOpen(jobs) === jobs.filter((j) => j.status === 'queued').length ? 5 : 1 };
    return done(result, !!c.state.prepare_error && !t.tried);
  } };
}

// ---------------------------------------------------------------- the observatories' record datasets (Phase 3/4)
// The job types this step works, waits for and counts, and the datasets it collects for: DERIVED from the Target Registry
// (modules/targets/registry.ts). A hand-typed copy omitted ai_risk_collect_source and socioeconomic_collect_source
// (technical backbone review of 1 Dec 2026, P1): their jobs were queued but neither worked, waited for nor counted here.
export const OBS_COLLECT_TYPES: readonly string[] = jobTypesOfStep(OBSERVATORY_COLLECT_STEP);
export const OBS_COLLECT_DATASETS: readonly string[] = targetsOfStep(OBSERVATORY_COLLECT_STEP).map((t) => t.id);
const observatoryDatasetsStep: StepDef = { key: OBSERVATORY_COLLECT_STEP, phase: 1, dataset: null, datasets: [...OBS_COLLECT_DATASETS],
  label: 'The observatories\' trackers (AI Models, Research Publications, Developments): link the sources of the six observatories, collect every collected source (candidates only)', kind: 'collect', run: async (c) => {
    if (!c.state.prepared) {
      try { c.state.prepare = await prepareObservatories(c.db); } catch (e) { c.state.prepare_error = errText(e); }
      c.state.prepared = true; await c.save();
    }
    if (!c.state.queued) {
      const q = await scheduleObservatoryCollection(c.db, { runId: c.runId });
      Object.assign(c.state, { queued: true, sources: q.sources }); await c.save();
    }
    while (Date.now() < c.until && !(await c.cancelled())) {
      const job = await claimNext(c.db, [...OBS_COLLECT_TYPES]);
      if (!job) break;
      await runClaimed(c.db, c.deps, job);
    }
    const jobs = (await c.db.query<TaggedJob>(`SELECT j.id::int AS id, j.type, j.status, j.error, j.stats, j.payload->>'source_id' AS source_id, s.name, j.dead_at IS NOT NULL AS dead
      FROM intel_jobs j LEFT JOIN src_sources s ON s.id = j.payload->>'source_id' WHERE j.type = ANY($1::text[]) AND j.idempotency_key LIKE $2 ORDER BY j.id`, [[...OBS_COLLECT_TYPES], `%:run-${c.runId}`])).rows;
    const sources = jobs.map(sourceOf), t = tallyOf(sources);
    const created = jobs.reduce((n, j) => n + (Number(j.stats?.created) || 0), 0);
    const result: StepResult = { summary: `${sourcesLine(t)}; ${plural(created, 'new candidate')} for review. Nothing is published: every tracker item passes the owner's monthly approval.`,
      sources, tally: t, counts: { candidates_from_sources: created }, raw: { prepare: c.state.prepare ?? null }, errors: c.state.prepare_error ? [`Preparation failed: ${c.state.prepare_error}`] : [] };
    if (stillOpen(jobs) && !c.final) return { done: false, result, recheckMinutes: 5 };
    return done(result, !!c.state.prepare_error && !t.tried);
  } };

// ---------------------------------------------------------------- AI steps (only inside a monthly cycle with its AI window open)
/** Tell the cycle which of its stages is working (AI costs are attributed to it, docs/AUTOMATION.md §3). */
async function cycleStage(c: StepCtx, stage: string) {
  if (c.options?.cycle_id) await c.db.query(`UPDATE mb_cycles SET current_stage = $2 WHERE id = $1 AND status = 'running'`, [c.options.cycle_id, stage]).catch(() => {});
}
const REFUSED = /no AI call was made|runs only while a cycle|AI is paused|not configured/;
/** AI extraction: the Hub's queued document processing, with AI, while the cycle's window is open. */
async function aiExtraction(c: StepCtx): Promise<Outcome> {
  await cycleStage(c, 'processing');
  if (!c.deps.ai) return done({ summary: 'No AI provider is available to the worker: nothing was extracted.' });
  const since = new Date();
  let worked = 0, refused: string | null = null;
  while (Date.now() < c.until && !(await c.cancelled())) {
    const r = await runQueue(c.db, c.deps.ai, c.deps.fetcher ?? fetch, { types: ['process_document', 'embed'], maxJobs: 5, minutes: Math.max(0.05, (c.until - Date.now()) / 60_000) });
    worked += r.jobs;
    // A refusal by the gateway (hold used up, budget, window closed) leaves the job queued for a retry or failed: stop.
    const f = (await c.db.query<{ error: string }>(`SELECT error FROM intel_jobs WHERE type IN ('process_document','embed') AND error IS NOT NULL AND attempts > 0
      AND ((status = 'failed' AND finished_at >= $1) OR status = 'queued') ORDER BY id DESC LIMIT 1`, [since])).rows[0];
    if (f && REFUSED.test(f.error)) { refused = f.error; break; }
    if (!r.jobs) break;
  }
  const n = (await c.db.query<{ proposals: number; failed: number; waiting: number }>(`SELECT (SELECT count(*)::int FROM intel_proposals WHERE created_at >= $1) AS proposals,
      (SELECT count(*)::int FROM intel_jobs WHERE type IN ('process_document','embed') AND status = 'failed' AND finished_at >= $1) AS failed,
      (SELECT count(*)::int FROM intel_jobs WHERE type IN ('process_document','embed') AND status = 'queued') AS waiting`, [since])).rows[0]!;
  return done({ summary: `${plural(worked, 'document job')} worked with AI; ${plural(n.proposals, 'proposal')} for review (low confidence always goes to a person); ${n.failed} failed; ${n.waiting} still waiting${refused ? ' (stopped: the AI gateway refused further requests)' : ''}.`,
    counts: { jobs: worked, proposals: n.proposals, failed: n.failed, waiting: n.waiting }, notes: refused ? [`Stopped: ${refused.slice(0, 300)}`] : [] });
}
/** AI verification: the waiting verification re-checks (Verification centre), while the window is open. */
async function aiVerification(c: StepCtx): Promise<Outcome> {
  await cycleStage(c, 'verification');
  if (!c.deps.ai) return done({ summary: 'No AI provider is available to the worker: no re-check was assessed.' });
  try {
    const r: any = await runWaitingVerification(c.db, c.deps.ai, { minutes: Math.max(0.05, Math.min(20, (c.until - Date.now()) / 60_000)), fetcher: verifierFetcher(c.deps.fetcher ?? fetch), browser: null });
    return done({ summary: r?.waiting === 0 ? 'No verification re-check was waiting.' : 'Verification re-checks assessed; every finding waits in the Verification centre for a person.', raw: r });
  } catch (e) { return done({ summary: `Failed: ${errText(e)}`, errors: [errText(e)] }, true); }
}
async function aiClassification(c: StepCtx): Promise<Outcome> {
  await cycleStage(c, 'processing');
  return done({ summary: 'No AI classification pipeline is wired to the cycle yet: the observatory and analysis summary tasks are switched off (Cost Control Centre). Nothing was run.' });
}

// The state-duties step works exactly the job type the Target Registry gives its target (as for the trackers above).
{
  const t = targetById('state-duties');
  if (!t || t.collector.kind !== 'jobs' || t.collector.step !== 'state-duties-check' || t.collector.jobTypes.join() !== STATE_DUTIES_CHECK_UNIT.type)
    throw new Error('monthly-update: step state-duties-check does not match the Target Registry entry of state-duties');
}

// ---------------------------------------------------------------- the steps, in order
export const STEPS: StepDef[] = [
  // Phase 1: collection
  { key: 'law-monitor', phase: 1, dataset: 'law-and-standards', label: 'Law & Standards: re-read the official addresses of published records and institutions, read the official legislative listings (gazettes, parliaments)', kind: 'collect', run: async (c) => {
    if (!c.state.watches_done) {
      const acc = c.state.watches ?? { checked: 0, first_version: 0, changed: 0, unchanged: 0, unavailable: 0, not_judged: 0 };
      if (!c.state.synced) { c.state.synced = await syncWatches(c.db); }
      for (let i = 0; i < 200 && Date.now() < c.until; i++) {
        if (await c.cancelled()) break;
        const r = await runWatches(c.db, { fetcher: c.deps.fetcher, gapMs: c.deps.gapMs, by: c.tag });
        for (const k of Object.keys(acc)) acc[k] += (r as any)[k] ?? 0;
        if (!r.checked) { c.state.watches_done = true; break; }
      }
      c.state.watches = acc; await c.save();
      if (!c.state.watches_done && !c.final) return { done: false, result: { summary: `${acc.checked} official addresses re-read so far; continuing.` }, recheckMinutes: 1 };
      await routeChanges(c.db);
    }
    if (!c.state.listings_queued) {
      const rows = (await c.db.query<{ id: string }>(`SELECT id FROM src_sources WHERE 'law-and-standards' = ANY(datasets) AND category IN ('gazette','parliament') AND enabled
          AND access IN ('public','free_registration') AND auth_secret_name IS NULL AND collection <> 'none' AND connector <> 'manual' AND coalesce(trusted, true) ORDER BY id`)).rows;
      for (const s of rows) await enqueueTagged(c, LAW_LISTING, { source_id: s.id }, s.id, s.id);
      c.state.listings_queued = true; await c.save();
    }
    await workTagged(c, [LAW_LISTING.type]);
    const jobs = await taggedJobs(c.db, c.runId, [LAW_LISTING.type]);
    const w = c.state.watches;
    const failedAddresses = (await c.db.query<{ url: string; outcome: string }>(`SELECT DISTINCT ON (url_key) url, last_outcome AS outcome FROM chg_watches
      WHERE active AND last_checked_at >= $1 AND (last_outcome LIKE 'not_judged%' OR last_outcome = 'unavailable') ORDER BY url_key LIMIT 200`, [c.startedAt])).rows;
    const sources: SourceRow[] = [...jobs.map(sourceOf), ...failedAddresses.map((a) => ({ id: a.url, name: a.url, ok: false, reason: a.outcome === 'unavailable' ? 'the page answers 404/410: a "source unavailable" task was opened' : a.outcome.replace(/^not_judged: ?/, 'not judged: ') }))];
    const lt = tallyOf(jobs.map(sourceOf));
    const tally = { tried: lt.tried + w.checked, ok: lt.ok + w.checked - w.unavailable - w.not_judged, failed: lt.failed + w.unavailable + w.not_judged, pending: lt.pending };
    const proposals = jobs.reduce((n, j) => n + (Number(j.stats?.proposals) || 0) + (Number(j.stats?.proposals_from_events) || 0), 0);
    const result: StepResult = { summary: `${w.checked} official addresses re-read (${w.changed} changed, ${w.unchanged} unchanged, ${w.first_version} read for the first time, ${w.unavailable} unavailable, ${w.not_judged} not judged); ${plural(lt.tried, 'legislative listing')} read (${lt.ok} read, ${lt.failed} failed); ${plural(proposals, 'proposal')} from the listings.`,
      sources, tally, counts: { addresses_checked: w.checked, addresses_changed: w.changed, listings: lt.tried, listing_proposals: proposals } };
    if (stillOpen(jobs) && !c.final) return { done: false, result, recheckMinutes: 5 };
    return done(result);
  } },
  { key: 'law-crawl', phase: 1, dataset: 'law-and-standards', label: 'Law & Standards: crawl the official sources of every jurisdiction (Hub sources)', kind: 'collect', run: async (c) => {
    if (!c.state.queued) {
      await syncHubSources(c.db);
      const rows = (await c.db.query<{ id: string; priority: number }>(`SELECT id, priority FROM news_sources WHERE hub AND active AND deleted_at IS NULL ORDER BY priority, id`)).rows;
      let queued = 0, open = 0;
      for (const s of rows) { if (await enqueueLegacy(c.db, { type: 'crawl_source', source_id: s.id, priority: s.priority, requested_by: c.tag })) queued++; else open++; }
      Object.assign(c.state, { queued, already_open: open, sources: rows.length }); await c.save();
    }
    // The Hub queue's worker job ("hub") crawls them as well; this step helps while it has time. AI is never used here.
    if (Date.now() < c.until && !(await c.cancelled())) await runQueue(c.db, null, c.deps.fetcher ?? fetch, { types: ['crawl_source'], minutes: Math.max(0.05, (c.until - Date.now()) / 60_000) });
    const jobs = (await c.db.query<any>(`SELECT j.id::int AS id, j.status, j.error, j.stats, j.source_id, s.name, j.dead_at IS NOT NULL AS dead,
        (SELECT l.message FROM intel_job_logs l WHERE l.job_id = j.id AND l.level = 'info' ORDER BY l.id LIMIT 1) AS note
      FROM intel_jobs j LEFT JOIN news_sources s ON s.id = j.source_id WHERE j.type = 'crawl_source' AND j.requested_by = $1 ORDER BY j.id`, [c.tag])).rows as (TaggedJob & { note: string | null })[];
    // The crawler ends a source whose listing page or feed could not be read with nothing listed (not an error of the
    // job): the report counts that as a failed source, with the crawler's own note as the reason.
    const unreadable = /not readable|No feed, API or query configured|Unknown crawl method/;
    const sources = jobs.map((j): SourceRow => {
      const base = sourceOf({ ...j, stats: { ...(j.stats ?? {}), ok: undefined } });
      if (base.ok && !Number(j.stats?.listed) && j.note && unreadable.test(j.note)) return { ...base, ok: false, reason: j.note.replace(/^[^:]*: /, '') };
      return { ...base, items: j.stats?.listed ?? null, new: j.stats?.new ?? null };
    });
    const t = tallyOf(sources);
    const paused = !!((await c.db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'intel.crawler'`)).rows[0]?.value?.paused);
    const result: StepResult = { summary: `${sourcesLine(t)}${c.state.already_open ? ` (${c.state.already_open} already had a crawl waiting, not counted)` : ''}. New or changed documents go to processing and change detection; with AI paused they are versioned and compared by fixed rules.`,
      sources, tally: t, notes: paused ? ['The Hub crawler is paused (Intelligence Hub → Crawler): crawls wait until it is resumed.'] : [] };
    if (stillOpen(jobs) && !c.final) return { done: false, result, recheckMinutes: paused ? 15 : 2, waitHours: 24 };
    return done(result);
  } },
  { key: 'law-oecd', phase: 1, dataset: 'law-and-standards', label: 'Law & Standards: import the OECD.AI and EC-OECD STIP Compass policy indexes (internal reference)', kind: 'collect', run: async (c) => {
    if (!c.state.job) {
      const r = await enqueueJob(c.db, { type: 'import_external', idempotencyKey: `monthly-update:${c.runId}:import_external`, priority: 4, requestedBy: c.tag });
      c.state.job = r.id; await c.save();
    }
    if (Date.now() < c.until) await runQueue(c.db, null, c.deps.fetcher ?? fetch, { types: ['import_external'], maxJobs: 1, minutes: Math.max(0.05, (c.until - Date.now()) / 60_000) });
    const j = (await c.db.query<any>(`SELECT status, error, stats, attempts, dead_at IS NOT NULL AS dead FROM intel_jobs WHERE id = $1`, [c.state.job])).rows[0];
    const ok = j?.status === 'succeeded', open = !j || ['queued', 'running', 'paused'].includes(j.status);
    const src: SourceRow = { id: 'oecd-ai-and-stip', name: 'OECD.AI Policy Navigator and EC-OECD STIP Compass', ok: ok ? true : open ? null : false, reason: ok ? null : open ? 'waiting (retry)' : j?.error ?? 'failed' };
    const result: StepResult = { summary: ok ? 'Policy indexes imported (internal reference only; descriptions stay internal).' : open ? 'Import waiting for its retry.' : `Import failed: ${j?.error ?? 'unknown error'}.`, sources: [src], tally: tallyOf([src]), raw: j?.stats ?? null };
    if (open && !c.final) return { done: false, result, recheckMinutes: 5, waitHours: 6 };
    return done(result);
  } },
  { key: 'register-compare', phase: 1, dataset: 'algorithm-register', label: 'Global Algorithm Register: download every official register again and compare (compare only: nothing is written)', kind: 'collect', run: async (c) => {
    if (!(await c.db.query(`SELECT 1 FROM algo_snapshots LIMIT 1`)).rows.length) return done({ summary: 'The register has not been imported on this server: nothing to compare.', notes: ['npm run register:import-snapshot'] });
    let r;
    try { r = await runRefresh(c.db, { fetcher: c.deps.fetcher, storageDir: c.deps.storageDir, adapters: c.deps.registerAdapters, gapMs: c.deps.gapMs }, { dryRun: true, by: c.tag }); }
    catch (e) { return done({ summary: `The comparison could not run: ${errText(e)}`, errors: [errText(e)] }, true); }
    const names = new Map((await c.db.query<{ id: string; name: string }>(`SELECT id, name FROM algo_sources`)).rows.map((s) => [s.id, s.name]));
    const sources: SourceRow[] = r.sources.map((s) => ({ id: s.source_id, name: names.get(s.source_id) ?? s.source_id, ok: s.status === 'ok', reason: s.error ?? null, items: s.rows, new: s.new }));
    const t = r.totals;
    const proposed = t.new + t.changed + t.withdrawn + t.restored;
    return done({ summary: `${sourcesLine(tallyOf(sources))}. Compared with the register: ${plural(t.new, 'new entry', 'new entries')}, ${t.changed} changed, ${t.withdrawn} withdrawn, ${t.restored} back again. Nothing was written: the register changes only when a person applies the refresh (Settings → Databases: updates → Global Algorithm Register → Run now).`,
      sources, tally: tallyOf(sources), counts: { new_entries: t.new, changed: t.changed, withdrawn: t.withdrawn, restored: t.restored, proposed_changes: proposed },
      notes: r.network_error ? [`Network: ${r.network_error}`] : [], errors: r.network_error ? [r.network_error] : [] }, r.status === 'failed');
  } },
  { key: 'incident-map-check', phase: 1, dataset: 'incident-map', label: 'AI Incident Map: read the official feeds for candidate cases, re-check the source links of published cases, flag old statuses, store a snapshot', kind: 'collect', run: async (c) => {
    if (!c.state.im_run_id) {
      const q = await queueIncidentRun(c.db, { by: c.who, trigger: 'manual', now: nowOf(c.deps) });
      c.state.im_run_id = q.run.id; c.state.adopted = !q.created; await c.save();
    }
    let row = (await c.db.query<any>(`SELECT id::int AS id, status, stats, feeds, error FROM im_runs WHERE id = $1`, [c.state.im_run_id])).rows[0];
    if (row?.status === 'queued') {
      const held = await withJobLock(c.db, INCIDENTS_JOB, INCIDENTS_LOCK_MINUTES, () => executeIncidentRun(c.db, { fetcher: c.deps.fetcher, storageDir: c.deps.storageDir, gapMs: c.deps.gapMs, aiStartPaused: true }), { heartbeat: true });
      if (held.busy) c.state.lock_busy = true;
      row = (await c.db.query<any>(`SELECT id::int AS id, status, stats, feeds, error FROM im_runs WHERE id = $1`, [c.state.im_run_id])).rows[0];
    }
    if (!row) return done({ summary: 'The Incident Map check could not be found.', errors: ['im_runs row missing'] }, true);
    if (['queued', 'running'].includes(row.status) && !c.final) return { done: false, result: { summary: `The Incident Map check (run ${row.id}) is ${row.status}.` }, recheckMinutes: 2, waitHours: 12 };
    const s = row.stats ?? {};
    const sources: SourceRow[] = (row.feeds ?? []).map((f: any) => ({ id: f.feed_id, name: f.name, ok: f.status === 'ok', reason: f.error ?? null, items: f.items ?? null, new: f.new_candidates ?? null }));
    return done({ summary: `${sourcesLine(tallyOf(sources))}; ${plural(Number(s.candidates_new) || 0, 'new candidate')}; ${Number(s.links_checked) || 0} source links checked (${Number(s.links_broken) || 0} broken); ${plural(Number(s.status_review_due) || 0, 'status review')} due. Nothing is published: a person reviews every case.`,
      sources, tally: tallyOf(sources), counts: { candidates_new: Number(s.candidates_new) || 0, links_broken: Number(s.links_broken) || 0, status_review_due: Number(s.status_review_due) || 0 },
      notes: c.state.adopted ? [`A check that was already waiting or running (run ${row.id}) was used.`] : [], errors: row.error ? [row.error] : [] }, row.status === 'failed');
  } },
  ...OBSERVATORIES.map(observatoryStep),
  observatoryDatasetsStep,
  { key: 'accountability-collect', phase: 1, dataset: 'accountability', label: 'AI Remedy Database: link sources, candidates from official institution pages, Law & Standards and the official legal texts, propose related records', kind: 'collect', run: async (c) => {
    let r: any;
    try { r = await prepareAccountability(c.db, { fetcher: c.deps.fetcher, legalTexts: true, now: nowOf(c.deps) }); }
    catch (e) { return done({ summary: `Could not run: ${errText(e)}`, errors: [errText(e)] }, true); }
    const lt = r.legal_texts ?? {};
    const failed = [...(lt.refused ?? []).map((x: any) => ({ id: x.celex, name: `Official legal text ${x.celex}`, ok: false, reason: x.error })), ...(lt.failed ?? []).map((x: any) => ({ id: x.ref, name: `Official legal text ${x.ref}`, ok: false, reason: x.error }))];
    const read = Number(lt.read) || 0;
    const sources: SourceRow[] = [...Array.from({ length: Math.min(read, 50) }, (_, i) => ({ id: `legal-text-${i + 1}`, name: 'Official legal text (EUR-Lex Cellar)', ok: true as boolean | null })), ...failed];
    return done({ summary: `${plural(Number(lt.acts) || 0, 'official act')} considered (${read} read${lt.skipped ? `; ${lt.skipped}` : ''}); candidates from institution pages and Law & Standards; related records proposed.`,
      sources, tally: { tried: read + failed.length, ok: read, failed: failed.length, pending: 0 }, raw: r });
  } },
  // Duties on the state (S3; migration 369; design §3.5): one job per tracked unit that is not done. Candidates for a person
  // only; no AI. The step and its job are filled by package P8 (jobs/state-duties-check.ts).
  { key: 'state-duties-check', phase: 1, dataset: 'state-duties', label: 'Duties on the state: read the declared official places of every tracked unit whose duty is due or passed (leads and "as of" renewals for a person; nothing is published)', kind: 'collect', run: async (c) => {
    const r = await runStateDutiesCheck({ db: c.db, runId: c.runId, fetcher: c.deps.fetcher, now: nowOf(c.deps), final: c.final, until: c.until });
    const result: StepResult = { summary: r.summary, counts: r.counts, notes: r.notes, errors: r.errors, raw: r.raw };
    return r.done || c.final ? done(result) : { done: false, result, recheckMinutes: r.recheckMinutes ?? 5 };
  } },
  // Phase 4 (Monday prompt, 7 Dec 2026): the three new datasets are updated by the monthly RESEARCH RUN
  // (docs/prompts/MONTHLY-RESEARCH.md); this step registers the official pages of their published records for automatic
  // change detection (re-read by "registry-collect" just after) and lists their sources. Nothing is published.
  { key: 'new-dataset-sources', phase: 1, dataset: null, datasets: [...PHASE2_DATASETS], label: 'Where to turn, Commitments Tracker, Public AI Procurement: register the official pages of published records for change detection (re-read in the next step); new records come from the research run with the written search rules', kind: 'collect', run: async (c) => {
    try {
      const r = await registerPhase2Sources(c.db, 'monthly update');
      return done({ summary: `${plural(r.pages, 'official page')} of published records; ${plural(r.added, 'newly registered source')}. New routes, promises and contracts come from the monthly research run (docs/prompts/MONTHLY-RESEARCH.md).`, counts: { pages: r.pages, added: r.added } });
    } catch (e) { return done({ summary: `Failed: ${errText(e)}`, errors: [errText(e)] }, true); }
  } },
  { key: 'registry-collect', phase: 1, dataset: null, label: 'Source registry: collect every source added in the registry through its connector (generic connectors)', kind: 'collect', run: async (c) => {
    if (!c.state.queued) {
      const rows = (await c.db.query<{ id: string }>(`SELECT id FROM src_sources WHERE origin = 'registry' AND enabled AND trusted AND collection = 'automatic'
          AND access IN ('public','free_registration') AND auth_secret_name IS NULL AND connector = ANY($1::text[]) AND NOT (id = ANY($2::text[])) ORDER BY priority, id`,
        [configurableMethods(), await manualTargets(c.db, 'source')])).rows;   // a source set to "manual" (Schedules) is not collected by the cycle
      for (const s of rows) await enqueueTagged(c, COLLECT_SOURCE, { source_id: s.id, actor: c.who.slice(0, 120) }, s.id, s.id);
      c.state.queued = true; await c.save();
    }
    await workTagged(c, [COLLECT_SOURCE.type]);
    const jobs = await taggedJobs(c.db, c.runId, [COLLECT_SOURCE.type]);
    const sources = jobs.map(sourceOf), t = tallyOf(sources);
    const result: StepResult = { summary: `${sourcesLine(t)}. Documents are stored for change detection; no dataset record is written by this step.`, sources, tally: t };
    if (stillOpen(jobs) && !c.final) return { done: false, result, recheckMinutes: 5 };
    return done(result);
  } },
  { key: 'discovery', phase: 1, dataset: null, label: 'Source discovery: suggest new sources (official documents, robots/feeds of official sites, open-data catalogues, each country\'s institutions) for a person to accept', kind: 'discover', run: async (c) => {
    if (!c.state.platform) {
      try { c.state.platform = await runSourceDiscovery(c.db, { fetcher: c.deps.fetcher ?? null, by: c.tag }); } catch (e) { c.state.platform = { error: errText(e) }; }
      c.state.countries_queued = await scheduleDiscovery(c.db, c.tag, 400);
      await c.save();
    }
    if (Date.now() < c.until && !(await c.cancelled())) await runQueue(c.db, null, c.deps.fetcher ?? fetch, { types: ['discover_sources'], minutes: Math.max(0.05, Math.min(10, (c.until - Date.now()) / 60_000)) });
    const jobs = (await c.db.query<any>(`SELECT j.id::int AS id, j.status, j.error, j.stats, j.country AS source_id, coalesce(k.name, j.country) AS name, j.dead_at IS NOT NULL AS dead FROM intel_jobs j LEFT JOIN countries k ON k.code = j.country
      WHERE j.type = 'discover_sources' AND j.requested_by = $1 ORDER BY j.id`, [c.tag])).rows as TaggedJob[];
    const sources = jobs.map((j) => ({ ...sourceOf({ ...j, stats: {} }), id: `country:${j.source_id}`, name: `${j.name}: institutions and press (Wikidata)`, new: j.stats?.suggested ?? null }));
    const suggested = (await c.db.query<{ n: number }>(`SELECT (SELECT count(*) FROM src_suggestions WHERE created_at >= $1) + (SELECT count(*) FROM intel_source_suggestions WHERE created_at >= $1) AS n`, [c.startedAt])).rows[0];
    const p = c.state.platform ?? {};
    const result: StepResult = { summary: `${plural(Number(suggested?.n) || 0, 'new source suggestion')} for review so far; ${plural(jobs.length, 'country', 'countries')} searched for institutions (${tallyOf(sources).ok} done${stillOpen(jobs) ? `, ${stillOpen(jobs)} waiting` : ''}). Nothing found is collected or trusted on its own.`,
      sources, tally: tallyOf(sources), counts: { suggestions: Number(suggested?.n) || 0 }, raw: p, errors: p.error ? [`Discovery rules: ${p.error}`] : [] };
    if (stillOpen(jobs) && !c.final) return { done: false, result, recheckMinutes: 5, waitHours: 24 };
    return done(result);
  } },
  { key: 'ai-extraction', phase: 1, dataset: 'law-and-standards', label: 'AI extraction of new and changed documents into proposed records', kind: 'ai', ai: 'Uses AI: waits for the owner\'s "switch AI on". Without it, new and changed documents are versioned and compared by fixed rules (change detection), not extracted.', run: aiExtraction },
  // Phase 2: verification re-checks
  { key: 'law-recheck', phase: 2, dataset: 'law-and-standards', label: 'Law & Standards: re-read the official page of every published record (a changed text becomes a new document version)', kind: 'verify', run: async (c) => {
    if (!c.state.job) {
      const r = await enqueueJob(c.db, { type: 'recheck', idempotencyKey: `monthly-update:${c.runId}:recheck`, priority: 5, requestedBy: c.tag });
      c.state.job = r.id; await c.save();
    }
    if (Date.now() < c.until) await runQueue(c.db, null, c.deps.fetcher ?? fetch, { types: ['recheck'], maxJobs: 1, minutes: 1 });
    const j = (await c.db.query<any>(`SELECT status, error, stats, finished_at FROM intel_jobs WHERE id = $1`, [c.state.job])).rows[0];
    if (j && ['queued', 'running'].includes(j.status) && !c.final) return { done: false, result: { summary: 'Waiting for the re-check job.' }, recheckMinutes: 2 };
    // The pages are re-read by the Hub queue (worker job "hub"): wait until each has been tried once.
    const pages = (await c.db.query<{ total: number; waiting: number; tried: number }>(`SELECT count(*)::int AS total,
        count(*) FILTER (WHERE status = 'running' OR (status = 'queued' AND attempts = 0))::int AS waiting, count(*) FILTER (WHERE attempts > 0 OR status IN ('succeeded','failed'))::int AS tried
      FROM intel_jobs WHERE type = 'process_document' AND requested_by = 'recheck' AND created_at >= $1`, [c.startedAt])).rows[0]!;
    const result: StepResult = { summary: `${Number(j?.stats?.records) || 0} official pages queued for re-reading; ${pages.tried} re-read${pages.waiting ? `, ${pages.waiting} waiting for the Hub queue` : ''}. A changed page becomes a new version and goes through change detection (next phase); AI extraction waits for the AI switch.`,
      counts: { pages: Number(j?.stats?.records) || 0, re_read: pages.tried, waiting: pages.waiting }, errors: j?.status === 'failed' ? [j.error ?? 'recheck failed'] : [] };
    if (pages.waiting && !c.final) return { done: false, result, recheckMinutes: 5, waitHours: 12 };
    return done(result, j?.status === 'failed');
  } },
  { key: 'ai-verification', phase: 2, dataset: 'law-and-standards', label: 'AI assessment of verification re-checks (Verification centre)', kind: 'ai', ai: 'Uses AI: waits for the owner\'s "switch AI on". Source links and official pages are still re-read without it (above and in the Incident Map check).', run: aiVerification },
  // The AI Law Provision Matrix re-check (owner decision of 1 Dec 2026; review P2b): the database flags cells whose Law &
  // Standards record changed (migration 342). This step reports them, with the threshold values waiting, for a person.
  simple('provision-matrix-recheck', 2, 'AI Law Provision Matrix: cells flagged for re-check since their law changed, and threshold values waiting for review (a person re-reads and decides each)', 'verify', async (db) => {
    const r = (await db.query<{ law_id: string; cells: number; published: number }>(`SELECT law_id, count(*)::int AS cells, count(*) FILTER (WHERE state = 'published')::int AS published
      FROM lpm_cells WHERE recheck GROUP BY law_id ORDER BY law_id`)).rows;
    const t = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM lpm_threshold_values WHERE state = 'candidate'`)).rows[0]!.n;
    const cells = r.reduce((n, x) => n + x.cells, 0);
    return { summary: `${plural(cells, 'cell')} of ${plural(r.length, 'law')} flagged for re-check; ${plural(t, 'threshold value')} waiting for review. Nothing is changed or published here.`,
      counts: { recheck_cells: cells, recheck_laws: r.length, threshold_values_waiting: t }, raw: r };
  }, 'law-provision-matrix'),
  // Changes over time (S2; migration 367; design §2.6): watch the exact text each law was coded on. Signals only; a person
  // decides each re-code task. Filled by package P2 (jobs/provision-matrix-text-watch.ts).
  { key: 'provision-matrix-text-watch', phase: 2, dataset: 'law-text-versions', label: 'AI Law Provision Matrix: compare the official text of every coded law with the saved text, and list changes already enacted and open amendment checks (signals only)', kind: 'verify', run: async (c) => {
    const r = await runTextWatch({ db: c.db, runId: c.runId, fetcher: c.deps.fetcher, now: nowOf(c.deps) });
    return done({ summary: r.summary, counts: r.counts, notes: r.notes, errors: r.errors, raw: r.raw });
  } },
  // Phase 3: shared layers
  simple('sources-sync', 3, 'Source registry: mirror every collector\'s sources and reconcile the counts', 'sync', async (db) => { const r: any = await runSourcesSync(db, 'monthly update'); return { summary: 'Source registry reconciled.', raw: r?.stats ?? r }; }),
  simple('evidence-sync', 3, 'Documents, passages and claims: copy the evidence retrieved into the shared tables', 'sync', async (db) => { const r = await runEvidenceSync(db, 'monthly update'); return { summary: `Evidence reconciled: ${r.totals.documents} documents, ${r.totals.claims} claims.`, raw: r.stats }; }),
  simple('entities-sync', 3, 'Canonical entities: keep entities, names and mentions in step with the datasets (possible duplicates go to review)', 'sync', async (db) => { const r = await runEntitiesSync(db, 'monthly update'); return { summary: `Entities reconciled; ${r.totals.open_review_items} possible entity duplicates open for review.`, raw: r.stats }; }),
  // Phase 4: change detection
  simple('change-detect', 4, 'Change detection: compare new document versions, find the records resting on them, suggest changes for review', 'detect', async (db) => {
    const r = await runChangeDetection(db);
    return { summary: `${r.scan.content_changes} changed documents, ${r.scan.unavailable} unavailable; ${plural(r.scan.suggestions, 'suggestion')} and ${plural(r.routed.proposed, 'proposal')} for review. Nothing is edited.`, counts: { suggestions: r.scan.suggestions, proposals: r.routed.proposed }, raw: r.scan };
  }),
  { key: 'provision-matrix-text-queue', phase: 4, dataset: 'law-text-versions', label: 'AI Law Provision Matrix: changed documents of the coded texts become signals; every law with a new signal gets or keeps one re-code task (a person decides)', kind: 'detect', run: async (c) => {
    const r = await runTextQueue({ db: c.db, runId: c.runId, fetcher: c.deps.fetcher, now: nowOf(c.deps) });
    return done({ summary: r.summary, counts: r.counts, notes: r.notes, errors: r.errors, raw: r.raw });
  } },
  // Phase 5: verification of published records
  simple('verification-sync', 5, 'Verification dimensions: derive the separate checks of every published record', 'verify', async (db) => { const r = await runVerificationSync(db, 'monthly update'); return { summary: 'Verification dimensions derived for every published record.', raw: r.stats }; }),
  simple('legal-status-brief', 5, 'Law & Standards: derive the brief legal status of every record (ambiguous published ones become review tasks)', 'verify', async (db) => { const r = await syncStatusBriefs(db); return { summary: `${r.records} records; ${r.ambiguous} ambiguous (review tasks).`, raw: { created: r.created, updated: r.updated, ambiguous: r.ambiguous } }; }, 'law-and-standards'),
  // Phase 6: deduplication
  simple('dedup', 6, 'Deduplication: possible duplicate records in every dataset and among the entities, with explained scores (nothing is merged)', 'dedup', async (db) => {
    const r = await runDedup(db, { by: 'monthly update' });
    const created = r.datasets.reduce((n, d) => n + d.created, 0), open = r.datasets.reduce((n, d) => n + d.open, 0);
    return { summary: `${plural(created, 'new possible duplicate pair')}; ${open} open for review in all.`, counts: { created, open }, raw: r.datasets.map((d) => ({ dataset: d.dataset, created: d.created, open: d.open })) };
  }),
  // Phase 7: relationships and derived proposals
  simple('relationships', 7, 'Relationships: propose typed relationships by fixed rules (a person confirms each); recompute the canonical Register systems from confirmed links', 'relationships', async (db) => {
    const r: any = await runRelationshipsJob(db, 'monthly update');
    const created = Object.values(r.rules ?? {}).reduce((n: number, x: any) => n + (Number(x?.created) || 0), 0);
    return { summary: `${plural(created, 'new relationship proposal')}; nothing is confirmed automatically.`, counts: { created }, raw: r.rules };
  }),
  simple('governance-derive', 7, 'Rules in Practice Tracker: AI Governance Implementation Database: propose indicator values from the platform\'s published data (a researcher confirms each)', 'relationships', async (db) => {
    const r: any = await prepareGovernance(db, 'monthly update');
    return { summary: 'Codebook kept in step; values proposed from published data (proposals only).', raw: r };
  }, 'governance-implementation'),
  { key: 'ai-classification', phase: 7, dataset: null, label: 'AI classification, summaries and suggestions (AI task registry)', kind: 'ai', ai: 'Uses AI: waits for the owner\'s "switch AI on". Every rule-based step of this run has run without it.', run: aiClassification },
  // Phase 8–11
  simple('quality-report', 8, 'Data-quality report: missing fields, invalid values, outdated records, records without sources (nothing is corrected)', 'quality', async (db) => { const r = await runQualityReport(db, 'monthly update'); return { summary: `${plural(r.stats.issues_listed, 'issue')} listed in the data-quality report.`, counts: { issues: r.stats.issues_listed }, raw: { run_id: r.run_id } }; }),
  simple('coverage', 9, 'Coverage matrix and population report: sources, records and verification per jurisdiction and dataset', 'coverage', async (db) => {
    const r = await runCoverage(db, 'monthly update');
    await snapshotCoverage(db);
    return { summary: `Coverage recomputed (${r.cells} cells); Law & Standards country coverage snapshot stored.`, raw: { run_id: r.run_id, cells: r.cells } };
  }),
  simple('search-sync', 10, 'Search index: keep the public search index in step (public records only)', 'reconcile', async (db) => { const r = await runSearchSync(db, 'monthly update'); return { summary: 'Search index reconciled.', raw: r.stats }; }),
  simple('versions-sync', 10, 'Record versions: version 1 of new records, changes made without a hook', 'reconcile', async (db) => { const r = await runVersionsSync(db, 'monthly update'); return { summary: 'Record versions reconciled.', raw: r.stats }; }),
  simple('review-sync', 10, 'Review list: mirror every review queue into the unified review list (so the report counts what is waiting)', 'reconcile', async (db) => { const r = await runReviewSync(db, 'monthly update'); return { summary: 'Review list reconciled.', raw: r.stats }; }),
  { key: 'snapshots', phase: 11, dataset: null, label: 'Dataset snapshots: a versioned snapshot of each public dataset whose published records changed (published records only)', kind: 'snapshot', run: async (c) => {
    const r = await snapshotAll(c.db, { registryPublicMin: c.deps.cfg.registryPublicMin, registryCellMin: c.deps.cfg.registryCellMin }, [], 'monthly update');
    const made = r.filter((x) => x.created);
    return done({ summary: `${plural(made.length, 'new snapshot')} (${r.length - made.length} datasets unchanged since their last snapshot). A snapshot records what was already public; it publishes nothing.`, counts: { created: made.length }, raw: r });
  } },
  { key: 'time-series', phase: 11, dataset: null, label: 'Monthly series (ts_points): "when it happened" recounted from the dates the sources state, and this month\'s "what our record shows" from the snapshots (published records only)', kind: 'snapshot', run: async (c) => {
    try {
      const r = await countSeries(c.db, { runId: c.runId });
      const a = r.reduce((n, x) => n + x.a, 0), b = r.reduce((n, x) => n + x.b, 0);
      return done({ summary: `${plural(r.filter((x) => !x.skipped).length, 'database and observatory', 'databases and observatories')} counted: ${plural(a, 'point')} of kind (a), ${plural(b, 'point')} of kind (b).`, counts: { a, b }, raw: r });
    } catch (e) { return done({ summary: `Failed: ${errText(e)}`, errors: [errText(e)] }, true); }
  } },
  // Phase 6 (Monday prompt, 7 Dec 2026): the aipolicy AI Accountability Index. A draft edition from the records published
  // now; after the owner approves the databases it is recomputed and (once the first edition had the owner's OK)
  // published by itself (monthly-update-approve.ts). docs/ACCOUNTABILITY-INDEX.md.
  { key: 'accountability-index', phase: 11, dataset: null, label: 'aipolicy AI Accountability Index: compute this month\'s edition from published records (a draft; recomputed and published after the owner\'s approvals)', kind: 'snapshot', run: async (c) => {
    try {
      const r = await monthlyIndex(c.db, { runId: c.runId, publish: false });
      return done({ summary: r.summary, counts: { scored: r.scored, units: r.units, changes: r.changes }, raw: r });
    } catch (e) { return done({ summary: `Failed: ${errText(e)}`, errors: [errText(e)] }, true); }
  } },
  // Phase 9 A (Monday prompt, 7 Dec 2026): the office lookup. Rebuilds the institution index from the register, proposes
  // name variants (never merged by the rules), re-checks official office links, takes a letter template offline when its
  // law changed, writes ts_points. docs/OFFICE-LOOKUP.md §8.
  { key: 'office-lookup', phase: 11, dataset: 'algorithm-register', label: 'Look up a public office: rebuild the institution index from the register, propose name variants, re-check official links, flag letter templates whose law changed, monthly points', kind: 'snapshot', run: async (c) => {
    try {
      const fetcher = async (u: string) => { const r = await fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(20_000), headers: { 'User-Agent': 'aipolicy link check' } }); return { ok: r.ok, status: r.status, text: () => r.text() }; };
      const r = await monthlyOfficeLookup(c.db, { runId: c.runId, fetcher });
      return done({ summary: r.summary, counts: r.counts, raw: r.raw });
    } catch (e) { return done({ summary: `Failed: ${errText(e)}`, errors: [errText(e)] }, true); }
  } },
  // Phase 10 B (Monday prompt, 7 Dec 2026): re-check the stage of every bill not yet finished from its official status file;
  // each stage change is a new version with a dated status-history entry (docs/DEBATES.md §5); then "bills by stage" (b)
  // and "stage dates" (a) are counted. The research run adds new bills, positions and events (docs/prompts/MONTHLY-RESEARCH.md).
  { key: 'bill-stages', phase: 11, dataset: 'law-and-standards', label: 'Bills step by step: re-check the stage of every unfinished bill from its official status file, record stage changes, count bills by stage', kind: 'snapshot', run: async (c) => {
    try {
      const fetcher = async (u: string) => { const r = await fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(20_000), headers: { 'User-Agent': 'aipolicy bill status check' } }); return { ok: r.ok, status: r.status, text: () => r.text() }; };
      const r = await recheckBills(c.db, fetcher, { runId: c.runId });
      const pts = await countSeries(c.db, { runId: c.runId, keys: ['law-and-standards'] });
      const summary = `Bills: ${r.checked} re-checked, ${r.moved.length} moved on (${r.moved.map((m) => `${m.key}: ${m.from} → ${m.to}, ${m.date}`).join('; ') || 'none'}), ${r.finished} finished, ${r.manual.length} without a machine-readable status file (checked by the research run), ${r.failed.length} could not be read.`;
      return done({ summary, counts: { checked: r.checked, moved: r.moved.length, failed: r.failed.length, points: pts.reduce((n, x) => n + x.a + x.b, 0) }, raw: r });
    } catch (e) { return done({ summary: `Failed: ${errText(e)}`, errors: [errText(e)] }, true); }
  } },
  { key: 'report', phase: 12, dataset: null, label: 'Run report: per dataset, what was read, what is new and what waits for review; e-mail notice', kind: 'report', run: async (c) => {
    const report = await buildReport(c.db, c.runId);
    await c.db.query(`UPDATE mu_runs SET report = $2::jsonb WHERE id = $1`, [c.runId, JSON.stringify(report)]);
    const notice = await sendNotice(c.db, c.deps, c.runId, report);
    await c.db.query(`UPDATE mu_runs SET notice = $2::jsonb WHERE id = $1`, [c.runId, JSON.stringify(notice)]);
    return done({ summary: `Report written (${report.status}). ${notice.sent ? 'E-mail notice sent to the person who started the run.' : 'E-mail notice logged (no e-mail service configured).'}` });
  } },
];

function simple(key: string, phase: number, label: string, kind: StepKind, fn: (db: Db) => Promise<StepResult>, dataset: string | null = null): StepDef {
  return { key, phase, dataset, label, kind, run: async (c) => {
    try { return done(await fn(c.db)); } catch (e) { return done({ summary: `Failed: ${errText(e)}`, errors: [errText(e)] }, true); }
  } };
}
const STEP = new Map(STEPS.map((s) => [s.key, s]));

// ---------------------------------------------------------------- runs
export interface RunRow { id: number; status: string; requested_by: string; requested_by_id: string | null; requested_at: string; started_at: string | null; finished_at: string | null;
  cancel_requested_by: string | null; cancel_requested_at: string | null; ai_paused: boolean; options: any; baseline: any; report: any; notice: any; last_tick_at: string | null; error: string | null }
export const RUN_COLS = `id::int AS id, status, requested_by, requested_by_id::text AS requested_by_id, requested_at, started_at, finished_at, cancel_requested_by, cancel_requested_at, ai_paused, options, baseline, report, notice, last_tick_at, error`;
export interface StepRow { run_id: number; key: string; seq: number; phase: number; phase_label: string; dataset: string | null; label: string; kind: StepKind; status: StepStatus; job_id: number | null;
  started_at: string | null; finished_at: string | null; wait_until: string | null; state: any; result: StepResult | Record<string, never>; error: string | null }
const STEP_COLS = `run_id::int AS run_id, key, seq, phase, phase_label, dataset, label, kind, status, job_id::int AS job_id, started_at, finished_at, wait_until, state, result, error`;
export const tagOf = (id: number) => `monthly-update:${id}`;
const OPEN = ['queued', 'running', 'cancelling'];

export const getRun = async (db: Db, id: number) => (await db.query<RunRow>(`SELECT ${RUN_COLS} FROM mu_runs WHERE id = $1`, [id])).rows[0] ?? null;
export const openRun = async (db: Db) => (await db.query<RunRow>(`SELECT ${RUN_COLS} FROM mu_runs WHERE status = ANY($1::text[]) ORDER BY id LIMIT 1`, [OPEN])).rows[0] ?? null;
export const stepsOf = async (db: Db, id: number) => (await db.query<StepRow>(`SELECT ${STEP_COLS} FROM mu_steps WHERE run_id = $1 ORDER BY seq`, [id])).rows;

/** The plan as the admin shows it before a run (and the AI steps that would wait). */
export const plan = () => STEPS.map((s, i) => ({ seq: i + 1, key: s.key, phase: s.phase, phase_label: PHASES[s.phase]!, dataset: s.dataset, label: s.label, kind: s.kind, ai: s.ai ?? null }));

/** The databases an update can be started for on its own (the Bias Registry collects nothing). */
export const RUN_DATASETS = RUN_TARGET_IDS;   // derived from the Target Registry (modules/targets/registry.ts)
/** Steps that collect for every database at once: not run by an update started for some databases only. */
const ALL_DATASET_COLLECTORS = new Set(['registry-collect', 'discovery']);
/** The databases of a run (null: all of them). */
export const scopeOf = (run: Pick<RunRow, 'options'> | null | undefined): string[] | null => (Array.isArray(run?.options?.datasets) ? run!.options.datasets as string[] : null);

/**
 * Starts a monthly update: one open run at a time (unique index). A second start while one is open returns the open
 * run (`created: false`). The plan is written at once, so the admin shows every step from the first second.
 * `datasets` (owner, 25 Nov 2026: "update these datasets whenever I want"): an update for these databases only — the
 * other databases' steps and the steps that collect for every database are skipped with the reason; the shared,
 * rule-based steps (reconciliations, change detection, duplicates, quality, coverage, snapshots, report) still run.
 */
export async function startRun(db: Db, o: { by: string; byId?: string | null; startPaused?: boolean; datasets?: string[] | null;
  /** Phase 4: the monthly cycle this run belongs to. `ai`: the cycle's AI window is open, so the AI steps run (each
   *  except those in `skipAi`, step key → reason, e.g. an agent set to "manual"). `exclude`: databases set to manual. */
  cycle?: { id: number; ai: boolean; skipAi?: Record<string, string>; exclude?: string[] } }): Promise<{ run: RunRow; created: boolean }> {
  const existing = await openRun(db);
  if (existing) return { run: existing, created: false };
  const scope = o.datasets?.length ? [...new Set(o.datasets)].filter((d) => (RUN_DATASETS as readonly string[]).includes(d)) : null;
  if (o.datasets?.length && !scope?.length) throw Object.assign(new Error('no database of this list can be updated'), { code: 'invalid' });
  const aiPaused = (await readAiControl(db, o.startPaused ?? true, true)).paused;
  const cycleAi = !!o.cycle?.ai && !aiPaused;
  const exclude = new Set(o.cycle?.exclude ?? []);
  const baseline = await takeBaseline(db);
  const names = new Map((await db.query<{ id: string; name: string }>(`SELECT id, name FROM ds_datasets`)).rows.map((x) => [x.id, x.name]));
  const scopeLabel = scope?.map((d) => names.get(d) ?? d).join(', ');
  const created = await db.transaction(async (tx) => {
    const r = (await tx.query<{ id: number }>(`INSERT INTO mu_runs (requested_by, requested_by_id, ai_paused, baseline, options) VALUES ($1, $2, $3, $4::jsonb, $5::jsonb) ON CONFLICT DO NOTHING RETURNING id::int AS id`,
      [o.by.slice(0, 200), o.byId ?? null, aiPaused, JSON.stringify(baseline), JSON.stringify({ ...(scope ? { datasets: scope } : {}), ...(o.cycle ? { cycle_id: o.cycle.id, ai: cycleAi, ...(exclude.size ? { exclude: [...exclude] } : {}) } : {}) })])).rows[0];
    if (!r) return null;
    let seq = 0;
    // A retired dataset is not collected: its step is skipped.
    const retired = new Set((await tx.query<{ id: string }>(`SELECT id FROM ds_datasets WHERE status = 'retired'`)).rows.map((x) => x.id));
    for (const s of STEPS) {
      seq++;
      const off = s.kind !== 'ai' && !!s.dataset && retired.has(s.dataset);
      const outOfScope = !!scope && s.kind !== 'ai' && ((!!s.dataset && !scope.includes(s.dataset)) || (!!s.datasets && !s.datasets.some((d) => scope.includes(d))) || ALL_DATASET_COLLECTORS.has(s.key));
      const manual = s.kind !== 'ai' && ((!!s.dataset && exclude.has(s.dataset)) || (!!s.datasets && s.datasets.every((d) => exclude.has(d))));
      const aiSkip = s.kind === 'ai' && cycleAi ? o.cycle?.skipAi?.[s.key] ?? null : null;
      // AI steps run only inside a monthly cycle whose AI window is open (Phase 4); otherwise they wait for the AI switch.
      const status: StepStatus = s.kind === 'ai' ? (cycleAi ? (aiSkip ? 'skipped' : 'pending') : aiPaused ? 'waiting_for_ai' : 'skipped') : off || outOfScope || manual ? 'skipped' : 'pending';
      const result: StepResult | Record<string, never> = s.kind === 'ai' ? (cycleAi ? (aiSkip ? { summary: aiSkip } : {})
        : { summary: aiPaused ? 'Waiting for the AI switch (AI is paused).' : o.cycle ? 'Not run: the monthly cycle\'s AI stages are postponed or unavailable (see the cycle report).' : 'AI is on, but AI steps run only inside the monthly cycle (Settings → Automation → Monthly cycle).', notes: [s.ai!] })
        : off ? { summary: 'Skipped: this database is retired (removed from the public platform); nothing is collected.' }
          : outOfScope ? { summary: `Not part of this update: it was started for ${scopeLabel} only.` }
            : manual ? { summary: 'Skipped: this database is set to "manual" (Settings → Automation → Schedules); it is not collected by the cycle.' } : {};
      await tx.query(`INSERT INTO mu_steps (run_id, key, seq, phase, phase_label, dataset, label, kind, status, result, finished_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb, CASE WHEN $9 = 'pending' THEN NULL ELSE now() END)`,
        [r.id, s.key, seq, s.phase, PHASES[s.phase], s.dataset, s.label, s.kind, status, JSON.stringify(result)]);
    }
    return r.id;
  });
  if (created == null) return { run: (await openRun(db))!, created: false };
  return { run: (await getRun(db, created))!, created: true };
}

/** Cancel: queued work of the run is cancelled at once; a step that is working stops at its next source. */
export async function requestCancel(db: Db, id: number, by: string): Promise<RunRow | null> {
  const r = (await db.query<{ id: number }>(`UPDATE mu_runs SET status = 'cancelling', cancel_requested_by = $2, cancel_requested_at = now() WHERE id = $1 AND status IN ('queued','running') RETURNING id::int AS id`, [id, by.slice(0, 200)])).rows[0];
  if (!r) return null;
  await cancelQueuedWork(db, id);
  return getRun(db, id);
}
async function cancelQueuedWork(db: Db, id: number) {
  await db.query(`UPDATE intel_jobs SET status = 'cancelled', finished_at = now(), locked_until = NULL, claim_token = NULL
    WHERE status IN ('queued','paused') AND (requested_by = $1 OR payload @> $2::jsonb OR (type = $3 AND payload @> $4::jsonb))`,
    [tagOf(id), JSON.stringify({ monthly_update: id }), MU_STEP_TYPE, JSON.stringify({ run_id: id })]);
}

// ---------------------------------------------------------------- the step job
export const MU_STEP = defineJob<z.ZodObject<{ run_id: z.ZodNumber; step: z.ZodString; check: z.ZodNumber }>, MuDeps>({
  type: MU_STEP_TYPE, label: 'Monthly update: one step of a run started by a person (Settings → Monthly update); nothing is published, no AI', queue: 'monthly', dataset: null, area: 'automation', class: 'A',
  payload: z.object({ run_id: z.number().int().positive(), step: z.string().min(1).max(60), check: z.number().int().min(0) }), leaseMinutes: 60, maxAttempts: 3, priority: 3,
  runBy: 'owner', retryBackoffMinutes: 1,
  idempotencyKey: (p) => `monthly-update:${p.run_id}:${p.step}:${p.check}`,
  concurrencyKey: (p) => `monthly-update:${p.run_id}`,
  run: async (ctx, p) => runStep(ctx.db, ctx.deps, p.run_id, p.step),
});

async function runStep(db: Db, deps: MuDeps, runId: number, key: string) {
  const run = await getRun(db, runId);
  const step = (await db.query<StepRow>(`SELECT ${STEP_COLS} FROM mu_steps WHERE run_id = $1 AND key = $2`, [runId, key])).rows[0];
  const def = STEP.get(key);
  if (!run || !step || !def?.run) return { skipped: 'no such step' };
  if (!['queued', 'running'].includes(run.status)) {
    await db.query(`UPDATE mu_steps SET status = 'cancelled', finished_at = now() WHERE run_id = $1 AND key = $2 AND status NOT IN ('succeeded','failed','skipped','waiting_for_ai','timed_out')`, [runId, key]);
    return { cancelled: true };
  }
  const now = nowOf(deps);
  const startedAt = (await db.query<{ at: Date }>(`UPDATE mu_steps SET status = 'running', started_at = coalesce(started_at, now()) WHERE run_id = $1 AND key = $2 RETURNING started_at AS at`, [runId, key])).rows[0]!.at;
  const state = step.state ?? {};
  const final = !!step.wait_until && now.getTime() >= new Date(step.wait_until).getTime();
  const c: StepCtx = { db, deps, runId, tag: tagOf(runId), who: `monthly update #${runId} (${run.requested_by})`, startedAt: new Date(startedAt), state, final, options: run.options ?? {},
    until: Date.now() + (deps.stepBudgetMs ?? 20 * 60_000),
    save: async () => { await db.query(`UPDATE mu_steps SET state = $3::jsonb WHERE run_id = $1 AND key = $2`, [runId, key, JSON.stringify(state)]); },
    cancelled: async () => (await db.query<{ status: string }>(`SELECT status FROM mu_runs WHERE id = $1`, [runId])).rows[0]?.status !== 'running' };
  let out: Outcome;
  try { out = await def.run(c); }
  catch (e) {
    // A thrown step is retried by the queue (3 attempts); its state is kept, so it continues where it was.
    await c.save();
    await db.query(`UPDATE mu_steps SET error = $3 WHERE run_id = $1 AND key = $2`, [runId, key, errText(e)]);
    throw e;
  }
  const cancelled = await c.cancelled();
  if (out.done || cancelled) {
    const status: StepStatus = cancelled && !out.done ? 'cancelled' : final && !out.done ? 'timed_out' : out.done && out.failed ? 'failed' : final && (out.result.tally?.pending ?? 0) > 0 ? 'timed_out' : 'succeeded';
    if (status === 'timed_out') out.result.notes = [...(out.result.notes ?? []), 'Stopped waiting at the step\'s time limit: what was still waiting is listed and finishes in the background.'];
    await db.query(`UPDATE mu_steps SET status = $3, finished_at = now(), state = $4::jsonb, result = $5::jsonb, error = $6 WHERE run_id = $1 AND key = $2`,
      [runId, key, status, JSON.stringify(state), JSON.stringify(out.result), out.result.errors?.length ? out.result.errors.join('; ').slice(0, 1000) : null]);
    return { step: key, status };
  }
  state.checks = (Number(state.checks) || 0);
  state.next_check_at = new Date(now.getTime() + (out.recheckMinutes ?? 5) * 60_000).toISOString();
  await db.query(`UPDATE mu_steps SET status = 'waiting', state = $3::jsonb, result = $4::jsonb, wait_until = coalesce(wait_until, $5::timestamptz) WHERE run_id = $1 AND key = $2`,
    [runId, key, JSON.stringify(state), JSON.stringify(out.result), new Date(now.getTime() + (out.waitHours ?? 12) * 3_600_000).toISOString()]);
  return { step: key, status: 'waiting' };
}

// ---------------------------------------------------------------- the tick
async function enqueueStep(db: Db, s: StepRow, check: number) {
  const j = await MU_STEP.enqueue(db, { run_id: s.run_id, step: s.key, check }, { requestedBy: tagOf(s.run_id) });
  await db.query(`UPDATE mu_steps SET status = 'queued', job_id = $3, state = jsonb_set(state, '{checks}', to_jsonb($4::int)) WHERE run_id = $1 AND key = $2`, [s.run_id, s.key, j.id, check]);
}

/** Moves the run on by what the database says: failed step jobs, waiting steps due for a check, the next step to queue. */
async function advance(db: Db, run: RunRow, now: Date) {
  const steps = await stepsOf(db, run.id);
  for (const s of steps.filter((x) => ['queued', 'running'].includes(x.status) && x.job_id)) {
    const j = (await db.query<{ status: string; error: string | null }>(`SELECT status, error FROM intel_jobs WHERE id = $1`, [s.job_id])).rows[0];
    if (!j || j.status === 'failed') {
      await db.query(`UPDATE mu_steps SET status = 'failed', finished_at = now(), error = $3, result = jsonb_build_object('summary', 'The step failed after its last attempt: ' || $3::text, 'errors', jsonb_build_array($3::text)) WHERE run_id = $1 AND key = $2`,
        [s.run_id, s.key, (j?.error ?? 'its queue job is missing').slice(0, 500)]);
      s.status = 'failed';
    } else if (j.status === 'cancelled') { await db.query(`UPDATE mu_steps SET status = 'cancelled', finished_at = now() WHERE run_id = $1 AND key = $2`, [s.run_id, s.key]); s.status = 'cancelled'; }
    else if (j.status === 'succeeded' && ['queued', 'running'].includes(s.status)) {
      // The job finished but the step row was not moved on (the process stopped between the two writes): check it again.
      await enqueueStep(db, s, (Number(s.state?.checks) || 0) + 1); s.status = 'queued';
    }
  }
  const busy = steps.some((s) => ['queued', 'running'].includes(s.status));
  if (busy) return;
  const due = steps.find((s) => s.status === 'waiting' && (!s.state?.next_check_at || new Date(s.state.next_check_at).getTime() <= now.getTime()));
  if (due) { await enqueueStep(db, due, (Number(due.state?.checks) || 0) + 1); return; }
  const open = steps.filter((s) => !TERMINAL.includes(s.status));
  if (!open.length) return;
  const phase = Math.min(...open.map((s) => s.phase));
  const next = steps.find((s) => s.phase === phase && s.status === 'pending');
  if (next) await enqueueStep(db, next, 0);
}

/** Final status from the steps: failed (the report failed or every collection failed), partial (some failed), completed. */
export function statusFrom(steps: Pick<StepRow, 'kind' | 'status' | 'key'>[]): 'completed' | 'partial' | 'failed' {
  const bad = (s: { status: string }) => ['failed', 'timed_out', 'cancelled'].includes(s.status);
  const collect = steps.filter((s) => s.kind === 'collect');
  if (steps.some((s) => s.key === 'report' && s.status === 'failed') || (collect.length && collect.every(bad))) return 'failed';
  return steps.some((s) => s.key !== 'report' && bad(s)) ? 'partial' : 'completed';
}

async function finishCancelled(db: Db, run: RunRow, deps: MuDeps) {
  const running = (await db.query(`SELECT 1 FROM intel_jobs WHERE type = $1 AND payload @> $2::jsonb AND status = 'running' LIMIT 1`, [MU_STEP_TYPE, JSON.stringify({ run_id: run.id })])).rows.length;
  if (running) return false;
  await cancelQueuedWork(db, run.id);
  await db.query(`UPDATE mu_steps SET status = 'cancelled', finished_at = now(), result = CASE WHEN result = '{}'::jsonb THEN jsonb_build_object('summary', 'Not run: the update was cancelled.') ELSE result END
    WHERE run_id = $1 AND status IN ('pending','queued','running','waiting')`, [run.id]);
  try {
    const report = await buildReport(db, run.id);
    const notice = await sendNotice(db, deps, run.id, report);
    await db.query(`UPDATE mu_runs SET report = $2::jsonb, notice = $3::jsonb WHERE id = $1`, [run.id, JSON.stringify(report), JSON.stringify(notice)]);
  } catch (e) { log('error', 'monthly update: report of a cancelled run not written', { component: 'monthly-update', detail: errText(e) }); }
  await db.query(`UPDATE mu_runs SET status = 'cancelled', finished_at = now(), error = coalesce(error, 'cancelled by ' || coalesce(cancel_requested_by, 'a person')) WHERE id = $1`, [run.id]);
  return true;
}

/**
 * The worker job "monthly-update": advance the open run and work its step jobs for up to `budgetMs`. Safe to call as
 * often as you like; with no open run it does nothing.
 */
export async function tickMonthlyUpdate(db: Db, deps: MuDeps, o: { budgetMs?: number } = {}) {
  let run = await openRun(db);
  if (!run) return { run: null };
  const until = Date.now() + (o.budgetMs ?? 4 * 60_000);
  await db.query(`UPDATE mu_runs SET last_tick_at = now(), status = CASE WHEN status = 'queued' THEN 'running' ELSE status END, started_at = coalesce(started_at, now()) WHERE id = $1`, [run.id]);
  await reclaimExpired(db);
  let worked = 0;
  for (;;) {
    run = (await getRun(db, run.id))!;
    if (run.status === 'cancelling') { await finishCancelled(db, run, deps); break; }
    await advance(db, run, nowOf(deps));
    if (Date.now() >= until) break;
    const job = await claimNext(db, [MU_STEP_TYPE], { payload: { run_id: run.id } });
    if (!job) break;
    await runClaimed(db, deps, job);
    worked++;
  }
  run = (await getRun(db, run.id))!;
  const steps = await stepsOf(db, run.id);
  if (run.status === 'running' && steps.every((s) => TERMINAL.includes(s.status))) {
    const status = run.report?.status ?? statusFrom(steps);
    await db.query(`UPDATE mu_runs SET status = $2, finished_at = now() WHERE id = $1 AND status = 'running'`, [run.id, status]);
    log('info', 'monthly update finished', { component: 'monthly-update', run: run.id, status });
  }
  const count = (st: StepStatus[]) => steps.filter((s) => st.includes(s.status)).length;
  return { run: run.id, worked, done: count(TERMINAL), total: steps.length, waiting: count(['waiting']) };
}

/** Works a run in this process until it is finished (tests, `npm run monthly:update -- drive`). `between` runs after each tick. */
export async function driveMonthlyUpdate(db: Db, deps: MuDeps, o: { minutes?: number; maxTicks?: number; between?: () => Promise<void> } = {}) {
  const stop = Date.now() + (o.minutes ?? 60) * 60_000;
  for (let i = 0; i < (o.maxTicks ?? 10_000) && Date.now() < stop; i++) {
    const r = await tickMonthlyUpdate(db, deps, { budgetMs: 60_000 });
    if (!r.run) return;
    await o.between?.();
    if (!(await openRun(db))) return;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { loadConfig } = await import('../config.js');
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const { createMailer } = await import('../mailer.js');
  const cfg = loadConfig();
  const db = await openDb(cfg.databaseUrl);
  await migrate(db);
  const deps: MuDeps = { cfg, mail: createMailer(cfg.mail, cfg.env) };
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === 'start') {
    const by = process.argv.includes('--by') ? process.argv[process.argv.indexOf('--by') + 1]! : 'command line';
    const r = await startRun(db, { by, startPaused: !!cfg.ai.startPaused });
    console.log(r.created ? `Monthly update #${r.run.id} started; the worker carries it out.` : `Monthly update #${r.run.id} is already ${r.run.status}.`);
  } else if (cmd === 'drive') {
    await driveMonthlyUpdate(db, deps, { minutes: Number(arg ?? 60) });
  }
  const last = (await db.query<RunRow>(`SELECT ${RUN_COLS} FROM mu_runs ORDER BY id DESC LIMIT 1`)).rows[0];
  if (last) {
    const steps = await stepsOf(db, last.id);
    console.log(`Run #${last.id}: ${last.status}, started by ${last.requested_by}`);
    for (const s of steps) console.log(`  ${String(s.seq).padStart(2)} ${s.status.padEnd(15)} ${s.label}${(s.result as StepResult)?.summary ? `\n       ${(s.result as StepResult).summary}` : ''}`);
  } else console.log('No monthly update has been run yet.');
  await db.close();
}
