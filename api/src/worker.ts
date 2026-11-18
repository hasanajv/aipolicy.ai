// The automation worker. One process (docker service "worker"); runs alongside the API.
//
//   news       every 10 min   AIPolicy News: queue due source crawls and a cycle, then work the news queue (crawl →
//                             normalise → dedupe → filter → assess → select → write → check → verification queue)
//   news-publish  every minute   publish scheduled articles that are due
//   news-daily    daily 19:40   the Daily Briefing from the day's published articles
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
//   weekly     every minute   AIPolicy Weekly: the weekly preparation (configured day and time), requests from the admin
//                             panel, and sending editions an admin approved once their time comes (never without approval)
//   invite     every minute   e-mail invitations to newsletter subscribers for studies launched with that option
//   reader-alerts every hour  reader accounts: the daily or weekly e-mail update for followed countries and topics (published items only)
//   pulse      every other Monday 06:00  Registry pulse: headline figures for the report page and the app (aggregates only)
//   retention  daily 03:30    retention schedule (reports, tokens, cached article text, AI logs)
//   audit-anchor  daily 01:50  activity log (M1.13): verify the hash chain against the database and earlier anchors, then
//                                write the latest seq, hash and count to HUB_STORAGE_DIR/audit-anchors/; a broken chain fails the run
//   sources-sync  every hour    central source registry: load the JSON seeds (once managed in the database), mirror the connector
//                                tables into src_sources, reconcile the counts (jobs/sources-sync.ts). No network, no AI
//   entities-sync daily 02:40  canonical entities (M1.7): seed and keep ent_* in step with the dataset tables, duplicate-review
//                                items, reconcile the counts (jobs/entities-sync.ts). Never merges an uncertain match. No network, no AI
//   evidence-sync daily 02:55  documents, passages and claims (M1.8) from the existing evidence tables, reconcile the counts
//                                (jobs/evidence-sync.ts). The existing tables stay authoritative. No network, no AI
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
import { makeDailyBriefing } from './news/daily.js';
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
import { anchorChain, saveVerification } from './modules/audit/chain.js';
import { storageRoot } from './intel/archive.js';

export interface WorkerDeps { db: Db; cfg: Config; ai: Ai | null; mail: Mailer; fetcher?: Fetcher;
  /** A clock for the jobs that read the time themselves (the monthly run): tests inject one; the worker uses the real time. */
  now?: () => Date;
  /** Set when a job is started by hand from the command line (npm run job -- <name>). */
  manual?: boolean }
type Due = (now: Date, last: Date | null) => boolean;

const sameDay = (a: Date, b: Date) => a.toISOString().slice(0, 10) === b.toISOString().slice(0, 10);
const every = (min: number): Due => (now, last) => !last || now.getTime() - last.getTime() >= min * 60_000 - 5_000;
const dailyAt = (h: number, m: number, dow?: number): Due => (now, last) => {
  if (dow !== undefined && now.getUTCDay() !== dow) return false;
  if (now.getUTCHours() * 60 + now.getUTCMinutes() < h * 60 + m) return false;
  return !last || !sameDay(now, last);
};

export const JOBS: Record<string, { label: string; schedule: string; due: Due; minutes: number; /** Keep the lock alive while the run works (a run that can take longer than `minutes`). */ heartbeat?: boolean; run: (d: WorkerDeps) => Promise<unknown> }> = {
  news: {
    label: 'AIPolicy News: crawl, assess, select and write', schedule: 'Every 10 minutes (each source at its own frequency; a cycle at most every 20 minutes)', due: every(10), minutes: 12,
    run: async ({ db, ai, fetcher }) => {
      await syncSources(db, loadSources());
      const scheduled = await scheduleNews(db);
      return { ...scheduled, ...(await runQueue(db, ai, fetcher, { minutes: 9, types: [...NEWS_JOBS] })) };
    },
  },
  'news-publish': {
    label: 'AIPolicy News: publish scheduled articles', schedule: 'Every minute', due: every(1), minutes: 2,
    run: ({ db }) => publishDue(db),
  },
  'news-daily': {
    label: 'AIPolicy News: Daily Briefing', schedule: 'Daily, 19:40 UTC (from the day’s published articles)', due: dailyAt(19, 40), minutes: 5,
    run: async ({ db, ai }) => (ai ? makeDailyBriefing(db, ai) : { skipped: 'no AI provider' }),
  },
  'news-discover': {
    label: 'AIPolicy News: suggest new sources', schedule: 'Daily, 04:20 UTC', due: dailyAt(4, 20), minutes: 5,
    run: async ({ db }) => ({ queued: !!(await enqueue(db, { type: 'news_discover', priority: 7 })) }),
  },
  hub: {
    label: 'Intelligence Hub: crawl and process', schedule: 'Every 5 minutes (works the job queue for up to 4 minutes)', due: every(5), minutes: 6,
    run: ({ db, ai, fetcher }) => runQueue(db, ai, fetcher, { minutes: 4, types: ['crawl_source', 'process_document', 'discover', 'discover_sources', 'import_external', 'recheck', 'embed', 'coverage', 'briefing'] }),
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
    due: (now, last) => now.getUTCHours() * 60 + now.getUTCMinutes() >= 285 && (!last || now.getTime() - last.getTime() >= 28 * 864e5),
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
    run: ({ db, ai, now, manual }) => monthlyJob(db, { ai, now }, { force: manual }),
  },
  [REGISTER_JOB]: {
    label: 'Intelligence Hub: Global Algorithm Register monthly refresh', schedule: 'Every minute (queues the refresh once on the Hub\'s monthly day and hour, default day 1 at 00:00 UTC, and carries out refreshes asked for in the admin panel; no AI)', due: every(1), minutes: REGISTER_LOCK_MINUTES, heartbeat: true,
    run: ({ db, fetcher, now, manual }) => registerJob(db, { fetcher, now }, { force: manual }),
  },
  [INCIDENTS_JOB]: {
    label: 'Bias Registry: AI Incident Map monthly check', schedule: 'Every minute (queues the check once on the Hub\'s monthly day and hour, default day 1 at 00:00 UTC, and carries out checks asked for in the admin panel; no AI; never publishes)', due: every(1), minutes: INCIDENTS_LOCK_MINUTES, heartbeat: true,
    run: ({ db, cfg, fetcher, now, manual }) => incidentsJob(db, { fetcher, now, aiStartPaused: !!cfg.ai.startPaused }, { force: manual }),
  },
  weekly: {
    label: 'AIPolicy Weekly: prepare, and send approved editions', schedule: 'Every minute (the preparation runs on the configured weekday and time)', due: every(1), minutes: 15,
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
    due: (now, last) => dailyAt(6, 0, 1)(now, last) && (!last || now.getTime() - last.getTime() >= 13 * 864e5),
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
  'audit-anchor': {
    label: 'Activity log: verify the chain and anchor its latest hash', schedule: 'Daily, 01:50 UTC (writes to the archive storage; a broken chain fails the run)', due: dailyAt(1, 50), minutes: 15,
    run: async ({ db }) => {
      const { report, anchor, file } = await anchorChain(db, storageRoot());
      await saveVerification(db, report, 'audit-anchor job');
      if (!report.ok) throw new Error(`activity log chain broken at entry ${report.firstBreak?.seq ?? '?'} (${report.firstBreak?.reason}); anchor written to ${file}`);
      return { entries: report.count, seq: anchor.seq, hash: anchor.hash, file, anchorsChecked: report.anchorsChecked };
    },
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
  for (const [name, def] of Object.entries(JOBS)) {
    if (paused.has(name) || !def.due(now, last.get(name) ?? null)) continue;
    started.push(name);
    void runJob(d, name).catch((e) => console.error(`[worker] ${name}:`, (e as Error).message));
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
  const deps: WorkerDeps = { db, cfg, ai: createAi(cfg.ai, db), mail: createMailer(cfg.mail, cfg.env) };
  if (process.argv[2] && !JOBS[process.argv[2]]) {   // a mistyped or outdated job name: list the real ones instead of a stack trace
    console.error(`Unknown job "${process.argv[2]}". Jobs: ${Object.keys(JOBS).join(', ')}`);
    await db.close(); process.exit(1);
  }
  if (process.argv[2]) { console.log(JSON.stringify(await runJob({ ...deps, manual: true }, process.argv[2]), null, 1)); await db.close(); process.exit(0); }   // npm run job -- news
  console.log(`aipolicy worker started; AI providers: ${deps.ai!.status().providers.filter((p) => p.configured).map((p) => p.name).join(', ') || 'none (drafting waits)'}`);
  const loop = async () => { try { await tick(deps); } catch (e) { console.error('[worker] tick:', (e as Error).message); } };
  await loop();
  setInterval(loop, 60_000);
}
