// The automation worker. One process (docker service "worker"); runs alongside the API.
//
//   news       every 10 min   AIPolicy News: queue due source crawls and a cycle, then work the news queue (crawl →
//                             normalise → dedupe → filter → assess → select → write → check → verification queue)
//   news-publish  every minute   publish scheduled articles that are due
//   news-daily    every 10 min  Mode A: the daily AI news window (news/window.ts; once a UTC day at the time set in news.window)
//   news-discover daily 04:20   suggest new sources from domains that keep reporting assessed stories
//   hub           every 5 min    Intelligence Hub job queue: crawl sources, process documents (AI extraction → verification queue), embeddings
//   hub-schedule  every 30 min   queue crawls for sources that are due (each at its own frequency) and bring in AI-policy news
//   hub-recheck   Sundays 04:15  re-read the official page of every published record; changed text → new version → update proposal
//   hub-verify    every 5 min    verification rechecks started in the admin panel that are too large for the web request
//   hub-coverage  daily 02:15    country coverage snapshot
//   hub-monthly   every minute   the monthly monitoring run: started once on the configured day and hour (settings "intel.monthly",
//                                default day 1, 00:00 UTC, for the previous month), then advanced step by step (intel/monthly.ts)
//   register-monthly every minute  the Global Algorithm Register (the Hub's second database): on the Hub's monthly day and hour
//                                (settings "intel.monthly") the official sources are downloaded again and compared; also carries out
//                                a refresh asked for in the admin panel. No AI. Its own lock and run record: it cannot fail the
//                                Hub's monthly run, and the Hub's run cannot fail it (algorithms/refresh.ts)
//   incidents-monthly every minute  the AI Incident Map (a database of the Bias Registry): on the Hub's monthly day and hour (settings
//                                "intel.monthly") it reads official feeds for candidate cases, re-checks the source links of published
//                                cases, flags pending cases whose status is old and stores a snapshot. No AI. It never publishes
//                                anything. Its own lock and run record: its failure touches no other job (incidents/monthly.ts)
//   weekly     every minute   aipolicy Monthly (formerly the Weekly; job name kept): the draft after each finished monthly
//                             update run (and, if set, on a day of the month), requests from the admin panel, and sending
//                             editions an admin approved once their time comes (never without approval)
//   invite     every minute   e-mail invitations to newsletter subscribers for studies launched with that option
//   reader-alerts every hour  reader accounts: the daily or weekly e-mail update for followed countries and topics (published items only)
//   pulse      every other Monday 06:00  Registry pulse: headline figures for the report page and the app (aggregates only)
//   retention  daily 03:30    retention schedule (reports, tokens, cached article text, AI logs)
//   commerce-sweep daily 03:50  commerce (Phase 6, docs/COMMERCE.md §4): the expiry sweep (subscriptions past their period,
//                                licences past their end date) and the retry of Stripe cancellations left pending by an
//                                account deletion. Daily maintenance: no AI; Stripe only when payments are set up
//   audit-anchor  daily 01:50  activity log (M1.13): verify the hash chain against the database and earlier anchors, then
//                                write the latest seq, hash and count to HUB_STORAGE_DIR/audit-anchors/; a broken chain fails the run
//   sources-sync  every hour    central source registry: load the JSON seeds (once managed in the database), mirror the connector
//                                tables into src_sources, reconcile the counts (jobs/sources-sync.ts). No network, no AI
//   entities-sync daily 02:40  canonical entities (M1.7): seed and keep ent_* in step with the dataset tables, duplicate-review
//                                items, reconcile the counts (jobs/entities-sync.ts). Never merges an uncertain match. No network, no AI
//   queue      every minute   the shared job queue (M4.1): job types registered in code (modules/jobs/registry.ts), e.g. "Run
//                                now" from the automation centre; leases with heartbeat, retries, dead letter, per-source limits
//   evidence-sync daily 02:55  documents, passages and claims (M1.8) from the existing evidence tables, reconcile the counts
//                                (jobs/evidence-sync.ts). The existing tables stay authoritative. No network, no AI
//   verification-sync daily 03:10  record-level verification dimensions of every published record (M1.9; jobs/verification-sync.ts)
//   versions-sync daily 03:20  record versions: version 1 of new records, unattributed changes, reconcile (M1.11)
//   review-sync   every 10 min   mirror every review queue into rev_tasks, reconcile the counts (M1.12)
//   quality-report daily 03:40  data quality report of the four public datasets (M1.14). All four: no network, no AI
//   source-discovery daily 04:35  unified source discovery (M4.10): legacy suggestion streams, addresses in official
//                                documents, robots/feeds/publication pages of official sites, free CKAN/Socrata catalogues →
//                                suggestions for a person (never registered, enabled or trusted automatically). No AI
//   relationships daily 04:45     typed relationships (M5.1): proposals by fixed rules (a person confirms each); canonical
//                                 Register systems (M2.8) recomputed from confirmed SAME_SYSTEM links (entries never edited)
//   dedup         daily 04:40     deduplication engine (M4.9): queues "dedup_run" on the shared queue — duplicate pairs with explained
//                                scores in every dataset and among the canonical entities, for review (nothing merged). No network, no AI
//   coverage      daily 04:50     coverage matrix and per-dataset population report from the real tables (M4.11). No network, no AI
//   search-sync   daily 03:00  public search index (M2.12): entity names after entities-sync, drift; reconcile (jobs/search-sync.ts)
//   change-detect daily 03:25  change detection (M4.8): new document versions → diff → affected records → suggestions/proposals for review
//   law-monitor   every 6 h    Law & Standards change monitoring (M2.7): watched official sources, legislative listings → proposals (no AI)
//   enforcement-collect  daily 05:10  Enforcement & Litigation Tracker: queue its linked sources (candidates only; M3.3)
//   impact-assessments-collect  daily 05:55  AI Impact Assessment Registry: queue its collected sources that are due (weekly each; candidates only; M3.11)
//   evaluations-collect  daily 06:05  AI System Evaluation & Audit Observatory: queue its collected sources that are due (weekly each; candidates only; M3.15)
//   standards-collect  daily 06:15  Standards Implementation Tracker: queue its collected sources that are due (monthly each; candidates only; M3.19)
//   seo-rebuild  every 15 min  website rebuild after publication: the deploy hook at most every 6 h, only if the SEO manifest changed (D3)
//   indexnow     every 30 min  IndexNow: added, changed and removed addresses of the live sitemaps (D6; off without INDEXNOW_KEY)
//   monthly-cycle every minute   Mode B (aipolicy 2.0 Phase 4; jobs/monthly-update-cycle.ts, docs/AUTOMATION.md): starts the monthly
//                                cycle on the day and hour of settings "automation.cycle" (OFF by default), starts interim runs of
//                                targets a Super Administrator scheduled more often than monthly, and advances the running cycle
//                                (stages 1–10; the AI window is open only inside a cycle, the AI gateway refuses mode-B tasks otherwise)
//   monthly-update every minute  the owner's "Run monthly update" (Settings → Monthly update; jobs/monthly-update.ts): advances a run a
//                                person started and works its steps (every collector, change detection, verification, dedup,
//                                relationships, quality, coverage, reconciliations, snapshots, report). Nothing to do without a run
//
// aipolicy 2.0 Phase 4 (docs/AUTOMATION.md): every job has a mode (JOB_MODE: A daily news, B monthly cycle, manual,
// housekeeping). The collectors (COLLECTOR_JOBS) are stages of the monthly cycle; with the switch below on (the default) a
// collector runs on its own only at a frequency set in Settings → Automation → Schedules and confirmed by a Super
// Administrator (never more often by itself). The Hub queue job works AI document processing only while a cycle has its
// AI window open.
//
// Configuration-centre switch "Run collectors only through the monthly update" (automation.collectors_only_via_monthly_update,
// default ON, owner 24 Nov 2026): the jobs in COLLECTOR_JOBS do not start on their schedule, and hub-monthly, register-monthly
// and incidents-monthly start no scheduled run (they still carry out runs a person asked for). Everything else keeps its
// schedule: retention, system health, the activity-log anchor, the syncs, dedup, quality, coverage, News and the newsletter (aipolicy Monthly). A job
// started by hand (Run now, npm run job) is never held.
//
// Each job takes a database lock, so two workers never run the same job. A job can be paused in the admin panel
// (AI & automation). Nothing is ever published or sent without a person's approval.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from './db.js';
import type { Config } from './config.js';
import type { Ai } from './ai/llm.js';
import type { Mailer } from './mailer.js';
import type { Fetcher } from './news/ingest.js';
import { loadSources, syncSources } from './news/ingest.js';
import { scheduleNews, NEWS_JOBS } from './news/jobs.js';
import { publishDue } from './news/publish.js';
import { runDailyNewsWindow } from './news/window.js';
import { withJobLock } from './job-lock.js';
import { runQueue, scheduleTick } from './intel/runner.js';
import { enqueue } from './intel/queue.js';
import { snapshotCoverage } from './intel/stats.js';
import { scheduleDiscovery } from './intel/discovery.js';
import { monthlyJob } from './intel/monthly.js';
import { registerJob, REGISTER_JOB, REGISTER_LOCK_MINUTES } from './algorithms/refresh.js';
import { incidentsJob, INCIDENTS_JOB, INCIDENTS_LOCK_MINUTES } from './incidents/monthly.js';
import { runWaitingVerification } from './intel/verify.js';
import { openBrowser, verifierFetcher } from './intel/verify-fetch.js';
import { weeklyTick } from './weekly/run.js';
import { runRetention } from './jobs/retention.js';
import { publishPulse } from './registry/pulse.js';
import { sendInvitations } from './experiments/invitations.js';
import { sendReaderAlerts } from './account/alerts.js';
import { runSourcesSync } from './jobs/sources-sync.js';
import { runEntitiesSync } from './jobs/entities-sync.js';
import { runEvidenceSync } from './jobs/evidence-sync.js';
import { runVerificationSync } from './jobs/verification-sync.js';
import { runVersionsSync } from './jobs/versions-sync.js';
import { runReviewSync } from './jobs/review-sync.js';
import { runQualityReport } from './jobs/quality-report.js';
import { runSourceDiscovery } from './jobs/source-discovery.js';
import { runCoverage } from './jobs/coverage.js';
import { scheduleDedup } from './jobs/dedup.js';
import { runRelationshipsJob } from './jobs/relationships.js';
import { runSearchSync } from './jobs/search-sync.js';
import { scheduleDueCollections } from './jobs/collect.js';
import { runChangeDetection, runLawMonitor } from './jobs/change-detect.js';
import { runSystemHealth } from './jobs/system-health.js';
import { scheduleTrackerCollection } from './modules/datasets/enforcement/index.js';
import { scheduleAssessmentCollection } from './modules/datasets/impact-assessments/index.js';
import { scheduleEvaluationCollection } from './modules/datasets/evaluations/index.js';
import { scheduleStandardsCollection } from './modules/datasets/standards-implementation/index.js';
import './modules/datasets/index.js';
import { anchorChain, saveVerification } from './modules/audit/chain.js';
import { storageRoot } from './intel/archive.js';
import { z } from 'zod';
import { PermanentJobError } from './modules/jobs/queue.js';
import { defineJob, runRegisteredQueue, registeredJobs, ensureRegisteredTypes } from './modules/jobs/registry.js';
import { syncCatalog, type CatalogEntry } from './modules/jobs/automation.js';
import { monthlySettings, nextScheduled } from './intel/monthly.js';
import { weeklySettings } from './weekly/settings.js';
import { log, redact } from './core/log.js';
import { tickMonthlyUpdate, collectorsGated } from './jobs/monthly-update.js';
import { maybeRebuildSite } from './modules/publishing/rebuild.js';
import { manifestHash } from './modules/seo/eligibility.js';
import { notifyIndexNow } from './modules/seo/indexnow.js';
import { seoContext } from './seo-context.js';
import { tickCycle } from './jobs/monthly-update-cycle.js';
import { CYCLE_JOB } from './modules/automation/settings.js';
import { COLLECTOR_JOB_NAMES, intervalDays } from './modules/automation/targets.js';
import { frequencyOf } from './modules/automation/schedules.js';
import { openWindow } from './modules/automation/window.js';
import { sweep } from './commerce/lifecycle.js';
import { retryDeletionCancellations } from './commerce/deletion.js';
import { commerceConfigFromEnv } from './commerce/stripe.js';

export interface WorkerDeps { db: Db; cfg: Config; ai: Ai | null; mail: Mailer; fetcher?: Fetcher;
  /** A clock for the jobs that read the time themselves (the monthly run): tests inject one; the worker uses the real time. */
  now?: () => Date;
  /** Set when a job is started by hand from the command line (npm run job -- <name>). */
  manual?: boolean;
  /** Set by the scheduler while "Run collectors only through the monthly update" is on: the monthly trio starts no scheduled run. */
  collectorsGated?: boolean }
/** Is the job due? `next` (when known from the code) says when it will next be due, for the automation centre. */
type Due = ((now: Date, last: Date | null) => boolean) & { next?: (now: Date, last: Date | null) => Date };

const sameDay = (a: Date, b: Date) => a.toISOString().slice(0, 10) === b.toISOString().slice(0, 10);
const atUtc = (d: Date, h: number, m: number) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, m));
const every = (min: number): Due => Object.assign((now: Date, last: Date | null) => !last || now.getTime() - last.getTime() >= min * 60_000 - 5_000,
  { next: (now: Date, last: Date | null) => (!last ? now : new Date(Math.max(now.getTime(), last.getTime() + min * 60_000))) });
const dailyAt = (h: number, m: number, dow?: number, minGapDays = 0): Due => Object.assign((now: Date, last: Date | null) => {
  if (dow !== undefined && now.getUTCDay() !== dow) return false;
  if (now.getUTCHours() * 60 + now.getUTCMinutes() < h * 60 + m) return false;
  return !last || (!sameDay(now, last) && now.getTime() - last.getTime() >= minGapDays * 864e5);
}, { next: (now: Date, last: Date | null) => {
  for (let d = 0; d < 400; d++) {
    const t = atUtc(new Date(now.getTime() + d * 864e5), h, m);
    if (dow !== undefined && t.getUTCDay() !== dow) continue;
    if (last && (sameDay(t, last) || t.getTime() - last.getTime() < minGapDays * 864e5)) continue;
    return t.getTime() < now.getTime() ? now : t;
  }
  return atUtc(now, h, m);
} });

export const JOBS: Record<string, { label: string; schedule: string; due: Due; minutes: number; /** Keep the lock alive while the run works (a run that can take longer than `minutes`). */ heartbeat?: boolean; run: (d: WorkerDeps) => Promise<unknown> }> = {
  news: {
    label: 'aipolicy News: crawl, rules and clustering (no AI outside the daily window)', schedule: 'Every 10 minutes (each source at its own frequency; a cycle at most every 20 minutes)', due: every(10), minutes: 12,
    run: async ({ db, ai, fetcher }) => {
      await syncSources(db, loadSources());
      const scheduled = await scheduleNews(db);
      return { ...scheduled, ...(await runQueue(db, ai, fetcher, { minutes: 9, types: [...NEWS_JOBS] })) };
    },
  },
  'news-publish': {
    label: 'aipolicy News: publish scheduled articles', schedule: 'Every minute', due: every(1), minutes: 2,
    run: ({ db }) => publishDue(db),
  },
  // Mode A (WP4.3, docs/NEWS-DAILY.md §5): the only daily AI job. The window reads its own time from news.window.
  'news-daily': {
    label: 'aipolicy News: the daily AI window (Mode A: up to five articles, one window a day)',
    schedule: 'Checked every 10 minutes; runs once a UTC day at the configured time (default 05:41 UTC; Newsroom → Daily runs)',
    due: every(10), minutes: 30, heartbeat: true,
    run: ({ db, ai, fetcher, cfg }) => runDailyNewsWindow(db, ai, { fetcher, startPaused: cfg.ai.startPaused ?? true }),
  },
  'news-discover': {
    label: 'aipolicy News: suggest new sources', schedule: 'Daily, 04:20 UTC', due: dailyAt(4, 20), minutes: 5,
    run: async ({ db }) => ({ queued: !!(await enqueue(db, { type: 'news_discover', priority: 7 })) }),
  },
  hub: {
    label: 'Intelligence Hub: crawl and process (AI document processing only inside the monthly cycle)', schedule: 'Every 5 minutes (works the job queue for up to 4 minutes)', due: every(5), minutes: 6,
    // Phase 4: document processing and embeddings use mode-B AI tasks: they are worked only while a monthly cycle has its
    // AI window open (otherwise they wait in the queue instead of failing on the gateway's refusal). Briefings are manual.
    run: async ({ db, ai, fetcher }) => runQueue(db, ai, fetcher, { minutes: 4, types: ['crawl_source', 'discover', 'discover_sources', 'import_external', 'recheck', 'coverage', 'briefing',
      ...((await openWindow(db)) ? ['process_document', 'embed'] as const : [])] }),
  },
  'hub-schedule': {
    label: 'Intelligence Hub: schedule source crawls', schedule: 'Every 30 minutes (each source at its own frequency)', due: every(30), minutes: 5,
    run: ({ db }) => scheduleTick(db),
  },
  'hub-recheck': {
    label: 'Intelligence Hub: re-check official pages', schedule: 'Sundays, 04:15 UTC', due: dailyAt(4, 15, 0), minutes: 30,
    run: async ({ db }) => ({ queued: await enqueue(db, { type: 'recheck', priority: 6 }) }),
  },
  'hub-verify': {
    label: 'Intelligence Hub: verification rechecks started in the admin panel', schedule: 'Every 5 minutes (works the oldest waiting recheck for up to 4 minutes; nothing to do most of the time)', due: every(5), minutes: 6,
    run: async ({ db, ai, cfg, fetcher }) => {
      // The browser is only for pages that need one, and never in tests.
      const browser = cfg.env === 'test' || process.env.HUB_VERIFY_BROWSER === '0' ? null : await openBrowser().catch(() => null);
      try { return await runWaitingVerification(db, ai, { minutes: 4, fetcher: verifierFetcher(fetcher ?? fetch), browser: browser?.fetch ?? null }); }
      finally { await browser?.close(); }
    },
  },
  'hub-oecd': {
    label: 'Intelligence Hub: import OECD.AI and the EC-OECD STIP Compass AI policies', schedule: 'Monthly (first run after 04:45 UTC, 28 days apart)', minutes: 20,
    due: Object.assign((now: Date, last: Date | null) => now.getUTCHours() * 60 + now.getUTCMinutes() >= 285 && (!last || now.getTime() - last.getTime() >= 28 * 864e5),
      { next: (now: Date, last: Date | null) => { const t = new Date(Math.max(now.getTime(), last ? last.getTime() + 28 * 864e5 : 0)); return t.getUTCHours() * 60 + t.getUTCMinutes() >= 285 ? t : atUtc(t, 4, 45); } }),
    run: async ({ db }) => ({ queued: await enqueue(db, { type: 'import_external', priority: 4 }) }),
  },
  'hub-discovery': {
    label: 'Intelligence Hub: discover each country\'s sources', schedule: 'Daily, 03:05 UTC (each country once a month: parliament, government, ministries, regulators, press, AI organisations)', due: dailyAt(3, 5), minutes: 10,
    run: async ({ db }) => ({ queued: await scheduleDiscovery(db, 'scheduler', 40) }),
  },
  'hub-coverage': {
    label: 'Intelligence Hub: daily coverage snapshot', schedule: 'Daily, 02:15 UTC', due: dailyAt(2, 15), minutes: 15,
    run: ({ db }) => snapshotCoverage(db),
  },
  'hub-monthly': {
    label: 'Intelligence Hub: monthly monitoring run', schedule: 'Every minute (starts the run for the previous month once, on the configured day and hour, default day 1 at 00:00 UTC; then advances it)', due: every(1), minutes: 15,
    run: ({ db, ai, now, manual, collectorsGated: held }) => monthlyJob(db, { ai, now }, { force: manual, schedule: !held }),
  },
  [REGISTER_JOB]: {
    label: 'Intelligence Hub: Global Algorithm Register monthly refresh', schedule: 'Every minute (queues the refresh once on the Hub\'s monthly day and hour, default day 1 at 00:00 UTC, and carries out refreshes asked for in the admin panel; no AI)', due: every(1), minutes: REGISTER_LOCK_MINUTES, heartbeat: true,
    run: ({ db, fetcher, now, manual, collectorsGated: held }) => registerJob(db, { fetcher, now }, { force: manual, schedule: !held }),
  },
  [INCIDENTS_JOB]: {
    label: 'Bias Registry: AI Incident Map monthly check', schedule: 'Every minute (queues the check once on the Hub\'s monthly day and hour, default day 1 at 00:00 UTC, and carries out checks asked for in the admin panel; no AI; never publishes)', due: every(1), minutes: INCIDENTS_LOCK_MINUTES, heartbeat: true,
    run: ({ db, cfg, fetcher, now, manual, collectorsGated: held }) => incidentsJob(db, { fetcher, now, aiStartPaused: !!cfg.ai.startPaused }, { force: manual, schedule: !held }),
  },
  weekly: {
    label: 'aipolicy Monthly: draft after each monthly update, and send approved editions', schedule: 'Every minute (a draft after each finished monthly update; sending only after approval)', due: every(1), minutes: 15,
    run: ({ db, ai, mail, cfg }) => weeklyTick(db, ai, mail, cfg),
  },
  invite: {
    label: 'Study invitations: send e-mails', schedule: 'Every minute (only when a study was launched with e-mail)', due: every(1), minutes: 10,
    run: async ({ db, mail, cfg }) => sendInvitations(db, mail, cfg),
  },
  'reader-alerts': {
    label: 'Reader accounts: e-mail updates for followed countries and topics', schedule: 'Every hour (each reader daily or weekly, as they chose; published material only)', due: every(60), minutes: 20,
    run: ({ db, mail, cfg }) => sendReaderAlerts(db, mail, cfg),
  },
  pulse: {
    label: 'Registry pulse: fortnightly figures', schedule: 'Every other Monday, 06:00 UTC', minutes: 10,
    due: dailyAt(6, 0, 1, 13),
    run: async ({ db, cfg }) => { const p = await publishPulse(db, cfg); return { live: p.live, total: 'total' in p ? p.total : 0 }; },
  },
  'sources-sync': {
    label: 'Source registry: keep the central list of sources in step', schedule: 'Every hour (no network, no AI)', due: every(60), minutes: 10,
    run: ({ db }) => runSourcesSync(db),
  },
  'entities-sync': {
    label: 'Canonical entities: keep entities, names and mentions in step with the datasets', schedule: 'Daily, 02:40 UTC (no network, no AI)', due: dailyAt(2, 40), minutes: 30,
    run: async ({ db }) => { const r = await runEntitiesSync(db); return { ...r.stats, open_review_items: r.totals.open_review_items }; },
  },
  'evidence-sync': {
    label: 'Documents, passages and claims: copy the existing evidence into the shared tables', schedule: 'Daily, 02:55 UTC (no network, no AI)', due: dailyAt(2, 55), minutes: 30,
    run: async ({ db }) => { const r = await runEvidenceSync(db); return { ...r.stats, claims: r.totals.claims, documents: r.totals.documents }; },
  },
  // Phase 1 shared record layer (M1.9, M1.11, M1.12, M1.14): derivations and mirrors; no network, no AI, nothing decided.
  'verification-sync': {
    label: 'Verification dimensions: derive the separate checks of every published record', schedule: 'Daily, 03:10 UTC, after evidence-sync (no network, no AI)', due: dailyAt(3, 10), minutes: 30,
    run: async ({ db }) => (await runVerificationSync(db)).stats,
  },
  'versions-sync': {
    label: 'Record versions: version 1 of new records, changes made without a hook', schedule: 'Daily, 03:20 UTC (no network, no AI)', due: dailyAt(3, 20), minutes: 30,
    run: async ({ db }) => (await runVersionsSync(db)).stats,
  },
  'legal-status-brief': {
    label: 'Law & Standards: derive the brief legal status of every record (ambiguous published ones become review tasks)', schedule: 'Daily, 04:32 UTC (no network, no AI; native statuses unchanged)', due: dailyAt(4, 32), minutes: 5,
    run: async ({ db }) => { const { syncStatusBriefs } = await import('./intel/status-brief.js'); const r = await syncStatusBriefs(db); return { records: r.records, created: r.created, updated: r.updated, ambiguous: r.ambiguous }; },
  },
  'review-sync': {
    label: 'Review tasks: mirror every review queue into the unified review list', schedule: 'Every 10 minutes (no network, no AI; decisions stay in each module)', due: every(10), minutes: 5,
    run: async ({ db }) => (await runReviewSync(db)).stats,
  },
  'search-sync': {
    label: 'Search index: keep the public search index in step (entity names, drift)', schedule: 'Daily, 03:00 UTC, after entities-sync (no network, no AI; public records only)', due: dailyAt(3, 0), minutes: 20,
    run: async ({ db }) => (await runSearchSync(db)).stats,
  },
  'source-discovery': {
    label: 'Source discovery: suggest new sources for review (deterministic rules; nothing is trusted automatically)', schedule: 'Daily, 04:35 UTC (robots.txt, feeds and publication pages of official sites; free open-data catalogues weekly; no AI)', due: dailyAt(4, 35), minutes: 30,
    run: ({ db, fetcher }) => runSourceDiscovery(db, { fetcher: fetcher ?? null }),
  },
  dedup: {
    label: 'Deduplication engine: queue the daily run (duplicate pairs with explained scores in every dataset and among the entities; a person decides)', schedule: 'Daily, 04:40 UTC, before the coverage matrix (runs on the shared queue; no network, no AI; nothing is merged)', due: dailyAt(4, 40), minutes: 5,
    run: ({ db }) => scheduleDedup(db),
  },
  relationships: {
    label: 'Relationships: propose typed relationships by fixed rules (a person confirms each) and recompute the canonical Register systems from confirmed links', schedule: 'Daily, 04:45 UTC, after the entities and the deduplication engine (no network, no AI; nothing is confirmed automatically)', due: dailyAt(4, 45), minutes: 15,
    run: ({ db }) => runRelationshipsJob(db),
  },
  coverage: {
    label: 'Coverage matrix and population report: sources, records and verification per jurisdiction and dataset', schedule: 'Daily, 04:50 UTC, after the data quality report (no network, no AI)', due: dailyAt(4, 50), minutes: 20,
    run: async ({ db }) => { const r = await runCoverage(db); return { run_id: r.run_id, cells: r.cells, ms: r.ms }; },
  },
  'quality-report': {
    label: 'Data quality report: missing fields, invalid values, outdated records, records without sources', schedule: 'Daily, 03:40 UTC (no network, no AI; nothing is corrected)', due: dailyAt(3, 40), minutes: 20,
    run: async ({ db }) => { const r = await runQualityReport(db); return { run_id: r.run_id, issues: r.stats.issues_listed }; },
  },
  'audit-anchor': {
    label: 'Activity log: verify the chain and anchor its latest hash', schedule: 'Daily, 01:50 UTC (writes to the archive storage; a broken chain fails the run)', due: dailyAt(1, 50), minutes: 15,
    run: async ({ db }) => {
      const { report, anchor, file } = await anchorChain(db, storageRoot());
      await saveVerification(db, report, 'audit-anchor job');
      if (!report.ok) throw new Error(`activity log chain broken at entry ${report.firstBreak?.seq ?? '?'} (${report.firstBreak?.reason}); anchor written to ${file}`);
      return { entries: report.count, seq: anchor.seq, hash: anchor.hash, file, anchorsChecked: report.anchorsChecked };
    },
  },
  'collect-sources': {
    label: 'Source registry: queue the sources added in the registry whose collection is due (generic connectors)', schedule: 'Every 30 minutes (each source at its own frequency; free public sources only; no AI)', due: every(30), minutes: 5,
    run: ({ db }) => scheduleDueCollections(db),
  },
  // M4.8 / M2.7 change detection: suggestions and proposals only; nothing is overwritten; no AI.
  'change-detect': {
    label: 'Change detection: compare new document versions, find the affected records, suggest field changes for review', schedule: 'Daily, 03:25 UTC, after evidence-sync (no network, no AI; nothing is edited)', due: dailyAt(3, 25), minutes: 30,
    run: async ({ db }) => { const r = await runChangeDetection(db); return { ...r.scan, crawler_documents: r.crawler_documents, proposals: r.routed.proposed }; },
  },
  'law-monitor': {
    label: 'Law & Standards: watch the official sources of published records and institutions, read official legislative listings (legal changes become proposals)', schedule: 'Every 6 hours (each address weekly, each listing weekly; free public sources only; no AI)', due: every(360), minutes: 30,
    run: async ({ db, fetcher }) => { const r = await runLawMonitor(db, { fetcher }); return { ...r.checked, watches: r.watches.active, listings_queued: r.listings?.queued ?? 0, proposals: r.routed.proposed }; },
  },
  'enforcement-collect': {
    label: 'Enforcement & Litigation Tracker: queue the collection of its linked sources (candidates in review only)', schedule: 'Daily, 05:10 UTC (free public sources only; no AI; nothing is published)', due: dailyAt(5, 10), minutes: 5,
    run: ({ db }) => scheduleTrackerCollection(db),
  },
  'impact-assessments-collect': {
    label: 'AI Impact Assessment Registry: queue the collection of its sources that are due (candidates in review only)', schedule: 'Daily, 05:55 UTC (each source weekly; free public sources only; no AI; nothing is published)', due: dailyAt(5, 55), minutes: 5,
    run: ({ db }) => scheduleAssessmentCollection(db),
  },
  'evaluations-collect': {
    label: 'AI System Evaluation & Audit Observatory: queue the collection of its sources that are due (candidates in review only)', schedule: 'Daily, 06:05 UTC (each source weekly; free public sources only; no AI; nothing is published)', due: dailyAt(6, 5), minutes: 5,
    run: ({ db }) => scheduleEvaluationCollection(db),
  },
  'standards-collect': {
    label: 'Standards Implementation Tracker: queue the collection of its sources that are due (candidates in review only)', schedule: 'Daily, 06:15 UTC (each source monthly; free public sources only; no AI; nothing is published)', due: dailyAt(6, 15), minutes: 5,
    run: ({ db }) => scheduleStandardsCollection(db),
  },
  [CYCLE_JOB]: {
    label: 'Monthly cycle (Mode B): start it on its day, start interim runs, advance the running cycle (Settings → Automation → Monthly cycle)', schedule: 'Every minute (starts a cycle only on the configured day and hour, off by default; AI only inside a cycle)', due: every(1), minutes: 30, heartbeat: true,
    run: (d) => tickCycle(d.db, d, { budgetMs: 25 * 60_000 }),
  },
  'monthly-update': {
    label: 'Monthly update: advance a run started by a person (Settings → Monthly update) and work its steps', schedule: 'Every minute (nothing to do unless a person started a monthly update; never starts one by itself)', due: every(1), minutes: 30, heartbeat: true,
    run: (d) => tickMonthlyUpdate(d.db, d, { budgetMs: 25 * 60_000 }),
  },
  // M6.8: health checks and alerts (sys_alerts); e-mails only as the configuration centre's notification settings say.
  'system-health': {
    label: 'System health: run the health checks, open and close alerts, e-mail new alerts as configured', schedule: 'Every 15 minutes (no network, no AI; e-mail only when switched on in Settings → Configuration)', due: every(15), minutes: 5,
    run: ({ db, cfg, mail }) => runSystemHealth(db, cfg, mail ?? null),
  },
  queue: {
    label: 'Shared job queue: run queued jobs (Run now, registered job types)', schedule: 'Every minute (works the queue for up to 4 minutes; several workers may run it at once)', due: every(1), minutes: 5,
    run: (d) => runRegisteredQueue(d.db, d, { minutes: 4 }),
  },
  // SEO (docs/SEO-ARCHITECTURE.md): owner decisions D3 (rebuild after publication, at most every 6 hours, only if
  // something changed) and D6 (IndexNow for added, changed and removed addresses of the live sitemaps). Both are off
  // until their setting exists (SITE_REBUILD_HOOK, INDEXNOW_KEY in deploy/.env).
  'seo-rebuild': {
    label: 'Website rebuild after publication (at most every 6 hours, only if the published set changed)', schedule: 'Checked every 15 minutes; the deploy hook is called at most every 6 hours (needs SITE_REBUILD_HOOK)', due: every(15), minutes: 5,
    run: ({ db }) => maybeRebuildSite(db, { hash: () => manifestHash(db, seoContext()) }),
  },
  indexnow: {
    label: 'IndexNow: announce added, changed and removed addresses of the live sitemaps', schedule: 'Every 30 minutes (needs INDEXNOW_KEY; no data about visitors)', due: every(30), minutes: 5,
    run: ({ db, cfg }) => notifyIndexNow(db, { site: cfg.publicSiteUrl }),
  },
  'commerce-sweep': {
    label: 'Commerce: expiry sweep and pending cancellations of deleted accounts', schedule: 'Daily, 03:50 UTC (no AI)', due: dailyAt(3, 50), minutes: 10,
    run: async ({ db }) => ({ ...(await sweep(db)), deletionCancellations: await retryDeletionCancellations(db, commerceConfigFromEnv()) }),
  },
  retention: {
    label: 'Retention schedule', schedule: 'Daily, 03:30 UTC', due: dailyAt(3, 30), minutes: 30,
    run: async ({ db }) => ({
      ...(await runRetention(db)),
      articleTextsDeleted: (await db.query(`DELETE FROM news_item_texts WHERE fetched_at < now() - interval '30 days' RETURNING item_id`)).rows.length,
      aiRunsDeleted: (await db.query(`DELETE FROM ai_runs WHERE at < now() - interval '13 months' RETURNING id`)).rows.length,
      analyticsSaltsDeleted: (await db.query(`DELETE FROM analytics_salts WHERE (period LIKE 'd:%' AND created_at < now() - interval '1 day') OR created_at < now() - interval '8 days' RETURNING period`)).rows.length,
      visitorCodesDeleted: (await db.query(`DELETE FROM visitors_daily WHERE day < current_date - 400 RETURNING day`)).rows.length
        + (await db.query(`DELETE FROM visitors_weekly WHERE week < current_date - 400 RETURNING week`)).rows.length,
      rejectedPicturesDeleted: (await db.query(`DELETE FROM news_images i USING news_stories s WHERE s.id = i.story_id AND s.status = 'rejected' AND s.updated_at < now() - interval '30 days' RETURNING i.story_id`)).rows.length,
      pageViewsDeleted: (await db.query(`DELETE FROM page_views WHERE at < now() - interval '25 months' RETURNING id`)).rows.length,
      jobRunsDeleted: (await db.query(`DELETE FROM job_runs WHERE started_at < now() - interval '90 days' RETURNING id`)).rows.length,
    }),
  },
};

/**
 * What the automation centre (M4.2) needs to know about each scheduled job besides its schedule: the admin area whose
 * roles may read it, its dataset (ds_datasets id; null = the platform), the run tables its runs are recorded in (the
 * first is its own; job_runs is the worker tick), and the setting that holds its schedule (otherwise the schedule is in
 * this file and read-only in the admin).
 */
type Meta = { area: string; dataset: string | null; runTables?: string[]; scheduleSetting?: 'monthly' | 'newsletter'; class?: 'A' | 'B' | 'C' };
export const JOB_META: Record<string, Meta> = {
  news: { area: 'news', dataset: 'news', class: 'B' }, 'news-publish': { area: 'news', dataset: 'news' }, 'news-daily': { area: 'news', dataset: 'news', class: 'B' },
  'news-discover': { area: 'news', dataset: 'news' },
  hub: { area: 'hub', dataset: 'law-and-standards', class: 'B' }, 'hub-schedule': { area: 'hub', dataset: 'law-and-standards' }, 'hub-recheck': { area: 'hub', dataset: 'law-and-standards' },
  'hub-verify': { area: 'hub', dataset: 'law-and-standards', runTables: ['intel_verification_runs', 'job_runs'], class: 'B' },
  'hub-oecd': { area: 'hub', dataset: 'law-and-standards' }, 'hub-discovery': { area: 'hub', dataset: 'law-and-standards' }, 'hub-coverage': { area: 'hub', dataset: 'law-and-standards' },
  'hub-monthly': { area: 'hub', dataset: 'law-and-standards', runTables: ['intel_verification_runs', 'job_runs'], scheduleSetting: 'monthly', class: 'B' },
  [REGISTER_JOB]: { area: 'hub', dataset: 'algorithm-register', runTables: ['algo_runs', 'job_runs'], scheduleSetting: 'monthly' },
  [INCIDENTS_JOB]: { area: 'reports', dataset: 'incident-map', runTables: ['im_runs', 'job_runs'], scheduleSetting: 'monthly' },
  weekly: { area: 'newsletter', dataset: 'weekly', runTables: ['newsletter_editions', 'job_runs'], scheduleSetting: 'newsletter', class: 'B' },
  invite: { area: 'experiments', dataset: null }, 'reader-alerts': { area: 'automation', dataset: null }, pulse: { area: 'reports', dataset: 'bias-registry' },
  'sources-sync': { area: 'sources', dataset: null }, 'entities-sync': { area: 'sources', dataset: null }, 'evidence-sync': { area: 'sources', dataset: null },
  'audit-anchor': { area: 'automation', dataset: null }, queue: { area: 'automation', dataset: null }, retention: { area: 'automation', dataset: null },
  'verification-sync': { area: 'datasets', dataset: null }, 'versions-sync': { area: 'datasets', dataset: null }, 'review-sync': { area: 'dashboard', dataset: null }, 'legal-status-brief': { area: 'hub', dataset: 'law-and-standards' }, 'quality-report': { area: 'datasets', dataset: null }, 'source-discovery': { area: 'sources', dataset: null }, coverage: { area: 'coverage', dataset: null }, dedup: { area: 'sources', dataset: null }, relationships: { area: 'sources', dataset: null },
  'search-sync': { area: 'datasets', dataset: null }, 'collect-sources': { area: 'sources', dataset: null },
  'enforcement-collect': { area: 'observatories', dataset: 'enforcement' },
  'change-detect': { area: 'sources', dataset: null }, 'law-monitor': { area: 'hub', dataset: 'law-and-standards' },
  'impact-assessments-collect': { area: 'observatories', dataset: 'impact-assessments' },
  'evaluations-collect': { area: 'observatories', dataset: 'evaluations' },
  'standards-collect': { area: 'observatories', dataset: 'standards-implementation' },
  'system-health': { area: 'health', dataset: null },
  'monthly-update': { area: 'automation', dataset: null }, [CYCLE_JOB]: { area: 'automation', dataset: null, class: 'B' },
  'seo-rebuild': { area: 'automation', dataset: null }, indexnow: { area: 'automation', dataset: null },
  'commerce-sweep': { area: 'automation', dataset: null },   // counts only (no customer data), so it sits with the other maintenance jobs
};

/**
 * The scheduled collectors held while "Run collectors only through the monthly update" is on (they read sources). The
 * monthly trio (hub-monthly, register-monthly, incidents-monthly) is not in the list: it keeps running to carry out
 * requested runs and only skips its scheduled start (WorkerDeps.collectorsGated).
 */
export const COLLECTOR_JOBS = new Set<string>(COLLECTOR_JOB_NAMES);

/** The operating mode of every scheduled job (docs/AUTOMATION.md §1): A daily news, B monthly cycle, housekeeping (no AI,
 *  no paid service: reconciliations, retention, health). Manual work (Lab benchmark, briefings) is started on its screen. */
export type JobMode = 'A' | 'B' | 'manual' | 'housekeeping';
export const JOB_MODE: Record<string, JobMode> = {
  news: 'A', 'news-publish': 'A', 'news-daily': 'A', 'news-discover': 'A',
  hub: 'B', 'hub-verify': 'B', 'hub-monthly': 'B', 'register-monthly': 'B', 'incidents-monthly': 'B', weekly: 'B', 'monthly-update': 'B', [CYCLE_JOB]: 'B',
  ...Object.fromEntries(COLLECTOR_JOB_NAMES.map((j) => [j, 'B' as const])),
};
export const jobMode = (name: string): JobMode => JOB_MODE[name] ?? 'housekeeping';

/**
 * A held collector (switch on) runs by itself only at a frequency more often than monthly that a Super Administrator
 * confirmed (Settings → Automation → Schedules); "monthly" means: inside the monthly cycle.
 */
async function scheduledCollectorDue(db: Db, name: string, now: Date, last: Date | null): Promise<boolean> {
  const f = await frequencyOf(db, 'job', name);
  const days = intervalDays(f.frequency, f.customDays);
  return days != null && (!last || now.getTime() - last.getTime() >= days * 864e5 - 5 * 60_000);
}

/** "Run now" from the automation centre: the job is queued and the worker runs it (never in the web request). */
export const WORKER_RUN = defineJob<z.ZodObject<{ job: z.ZodString }>, WorkerDeps>({
  type: 'worker_run', label: 'Run a scheduled job now (automation centre)', queue: 'control', area: 'automation',
  payload: z.object({ job: z.string().max(60) }), leaseMinutes: 30, maxAttempts: 3, priority: 2,
  concurrencyKey: (p) => `worker:${p.job}`,
  run: async (ctx, p) => {
    if (!JOBS[p.job] || p.job === 'queue') throw new PermanentJobError(`not a job that can be run by hand: ${p.job}`);
    const r = await runJob({ ...ctx.deps, manual: true }, p.job);
    if (r === null) throw new Error('busy: this job is running right now; tried again later');   // retried with backoff
    // The job's own failure is recorded in its run (job_runs) and shown there; this queue job did its work.
    await ctx.log(r.ok ? 'info' : 'warn', r.ok ? `${p.job} finished` : `${p.job} failed: ${'error' in r ? r.error : ''}`);
    return { job: p.job, ok: r.ok };
  },
});

/** Queue types run by intel/runner.ts: which admin area reads them and which job adds them to the queue. */
const LEGACY_QUEUED_BY: Record<string, string> = {
  crawl_source: 'hub-schedule, the monthly run or the Crawler page', process_document: 'crawls and rechecks', discover: 'hub-schedule', discover_sources: 'hub-discovery and the monthly run',
  import_external: 'hub-oecd', recheck: 'hub-recheck', embed: 'document processing', coverage: 'the Crawler page', briefing: 'the AI briefings page',
  news_crawl: 'news', news_cycle: 'news', news_write: 'news cycles', news_research: 'news cycles', news_discover: 'news-discover',
};

/** The automation centre's catalogue: every scheduled job, every queue job type and the Lab's AI benchmark. */
export async function jobCatalog(db: Db): Promise<(CatalogEntry & { runnable: boolean; paused?: boolean })[]> {
  await ensureRegisteredTypes(db);
  const registered = new Map(registeredJobs().map((j) => [j.type, j]));
  const workers = Object.entries(JOBS).map(([name, j]) => {
    const m = JOB_META[name] ?? { area: 'automation', dataset: null };
    return { kind: 'worker' as const, name, label: j.label, dataset: m.dataset, area: m.area, schedule: j.schedule, scheduleSource: m.scheduleSetting ? 'setting' as const : 'code' as const,
      runTables: m.runTables ?? ['job_runs'], class: m.class ?? 'A', mode: jobMode(name), runnable: name !== 'queue' };
  });
  const types = (await db.query<{ type: string; dataset: string | null; label: string; class: 'A' | 'B' | 'C'; origin: string }>(`SELECT type, dataset, label, class, origin FROM job_types ORDER BY type`)).rows;
  const queue = types.map((t) => ({ kind: 'queue' as const, name: t.type, label: t.label, dataset: t.dataset,
    area: registered.get(t.type)?.area ?? (t.type.startsWith('news_') ? 'news' : t.origin === 'legacy' ? 'hub' : 'automation'),
    schedule: LEGACY_QUEUED_BY[t.type] ? `Queued by ${LEGACY_QUEUED_BY[t.type]}` : 'Queued by other jobs or by hand', scheduleSource: 'queue' as const,
    runTables: ['intel_jobs'], class: t.class, runnable: ['coverage', 'discover', 'news_discover', 'recheck'].includes(t.type) }));
  const manual = [{ kind: 'manual' as const, name: 'lab-benchmark', label: 'Research Lab: AI benchmark runs', dataset: null, area: 'experiments', schedule: 'Started by hand on a study page (Research Lab)',
    scheduleSource: 'manual' as const, runTables: ['experiment_ai_runs'], class: 'B' as const, runnable: false }];
  return [...workers, ...queue, ...manual];
}
const catalogSynced = new WeakSet<Db>();
/** Writes the catalogue to automation_jobs once per process and database (the view joins it for dataset and area). */
export async function syncJobCatalog(db: Db, force = false) {
  const entries = await jobCatalog(db);
  if (force || !catalogSynced.has(db)) { await syncCatalog(db, entries); catalogSynced.add(db); }
  return entries;
}

/** When a scheduled job is next due (null: paused or no schedule). */
export async function nextRunOf(db: Db, name: string, last: Date | null, now = new Date()): Promise<Date | null> {
  const meta = JOB_META[name];
  if (COLLECTOR_JOBS.has(name) && await collectorsGated(db)) {
    // held: runs inside the monthly cycle, or at a more frequent schedule a Super Administrator confirmed
    const f = await frequencyOf(db, 'job', name);
    const days = intervalDays(f.frequency, f.customDays);
    return days == null ? null : new Date(Math.max(now.getTime(), last ? last.getTime() + days * 864e5 : 0));
  }
  if (meta?.scheduleSetting === 'monthly' && await collectorsGated(db)) return null;   // held: runs through the monthly update
  if (meta?.scheduleSetting === 'monthly') return nextScheduled(now, await monthlySettings(db));
  if (meta?.scheduleSetting === 'newsletter') {
    // aipolicy Monthly: drafted after each monthly update; a calendar preparation only when a day of the month is set.
    const s = (await weeklySettings(db)).schedule;
    if (!s.monthDay) return null;
    const [h, m] = s.prepareAt.split(':').map(Number);
    for (let k = 0; k < 2; k++) { const t = atUtc(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + k, s.monthDay)), h!, m!); if (t.getTime() >= now.getTime()) return t; }
    return null;
  }
  return JOBS[name]?.due.next?.(now, last) ?? null;
}

export async function pausedJobs(db: Db): Promise<string[]> {
  return ((await db.query<{ value: string[] }>(`SELECT value FROM settings WHERE key = 'jobs.paused'`)).rows[0]?.value) ?? [];
}

/** Runs one job under its lock and records the run. Returns null if another worker holds the lock. */
export async function runJob(d: WorkerDeps, job: string) {
  const def = JOBS[job];
  if (!def) throw new Error('unknown_job');
  const held = await withJobLock(d.db, job, def.minutes, async () => {
    const { rows } = await d.db.query<{ id: number }>(`INSERT INTO job_runs (job) VALUES ($1) RETURNING id`, [job]);
    try {
      const stats = await def.run(d);
      await d.db.query(`UPDATE job_runs SET finished_at = now(), ok = true, stats = $2::jsonb WHERE id = $1`, [rows[0]!.id, JSON.stringify(stats ?? {})]);
      return { ok: true, stats };
    } catch (e) {
      await d.db.query(`UPDATE job_runs SET finished_at = now(), ok = false, error = $2 WHERE id = $1`, [rows[0]!.id, (e as Error).message.slice(0, 500)]);
      return { ok: false, error: (e as Error).message };
    }
  }, { heartbeat: !!def.heartbeat });
  return held.busy ? null : held.value;
}

export async function tick(d: WorkerDeps, now = new Date()) {
  const paused = new Set(await pausedJobs(d.db));
  const last = new Map((await d.db.query<{ job: string; at: string }>(`SELECT job, max(started_at) AS at FROM job_runs GROUP BY job`)).rows.map((r) => [r.job, new Date(r.at)]));
  const started: string[] = [];
  const held = await collectorsGated(d.db);
  for (const [name, def] of Object.entries(JOBS)) {
    if (paused.has(name)) continue;
    if (held && COLLECTOR_JOBS.has(name)) { if (!(await scheduledCollectorDue(d.db, name, now, last.get(name) ?? null))) continue; }
    else if (!def.due(now, last.get(name) ?? null)) continue;
    started.push(name);
    void runJob({ ...d, collectorsGated: held }, name).catch((e) => log('error', 'job failed', { job: name, error: (e as Error).name, detail: redact((e as Error).message, 200) }));
  }
  return started;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { loadConfig } = await import('./config.js');
  const { openDb } = await import('./open-db.js');
  const { createMailer } = await import('./mailer.js');
  const { createAi, ensureAiPrices } = await import('./ai/llm.js');
  const { migrate } = await import('./migrate.js');
  const cfg = loadConfig();
  const db = await openDb(cfg.databaseUrl);
  await migrate(db);
  const { ensureAiControl } = await import('./ai/control.js');
  await ensureAiControl(db, !!cfg.ai.startPaused);   // first start: AI paused unless AI_START_PAUSED=0 (QA F3)
  await ensureAiPrices(db);   // list prices of the configured models (18 Nov 2026); an admin's prices are kept
  await syncJobCatalog(db, true);   // job types and the automation centre's catalogue (M4.1/M4.2)
  const deps: WorkerDeps = { db, cfg, ai: createAi(cfg.ai, db), mail: createMailer(cfg.mail, cfg.env) };
  if (process.argv[2] && !JOBS[process.argv[2]]) {   // a mistyped or outdated job name: list the real ones instead of a stack trace
    console.error(`Unknown job "${process.argv[2]}". Jobs: ${Object.keys(JOBS).join(', ')}`);
    await db.close(); process.exit(1);
  }
  if (process.argv[2]) { console.log(JSON.stringify(await runJob({ ...deps, manual: true }, process.argv[2]), null, 1)); await db.close(); process.exit(0); }   // npm run job -- news
  log('info', 'worker started', { ai_providers: deps.ai!.status().providers.filter((p) => p.configured).map((p) => p.name).join(',') || 'none' });
  const loop = async () => { try { await tick(deps); } catch (e) { log('error', 'worker tick failed', { error: (e as Error).name, detail: redact((e as Error).message, 200) }); } };
  await loop();
  setInterval(loop, 60_000);
}
