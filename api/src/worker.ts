// The automation worker. One process (docker service "worker"); runs alongside the API.
//
//   news       every 30 min   collect news sources → cluster → rank → AI draft → ground → News desk (editors decide)
//   policy     daily 02:15    collect official + per-country discovery sources → extract → verify → Policy desk
//   reverify   Sundays 04:15  re-read each published instrument's official page; changed text → update proposal
//   briefing   Mondays 05:00  draft last week's Weekly Newsletter → admins e-mailed to approve; sent Monday 08:00 UTC once approved
//   send       every minute   send briefings an admin has approved, once their send time arrives
//   retention  daily 03:30    retention schedule (reports, tokens, cached article text, AI logs)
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
import { runIngest, loadSources } from './news/ingest.js';
import { runNewsPipeline, draftsStillNeeded } from './news/pipeline.js';
import { runPolicyPipeline, reverifyInstruments } from './policy/pipeline.js';
import { generateBriefing, sendBriefing, lastWeek } from './briefing/briefing.js';
import { runRetention } from './jobs/retention.js';

export interface WorkerDeps { db: Db; cfg: Config; ai: Ai | null; mail: Mailer; fetcher?: Fetcher }
type Due = (now: Date, last: Date | null) => boolean;

const sameDay = (a: Date, b: Date) => a.toISOString().slice(0, 10) === b.toISOString().slice(0, 10);
const every = (min: number): Due => (now, last) => !last || now.getTime() - last.getTime() >= min * 60_000 - 5_000;
const dailyAt = (h: number, m: number, dow?: number): Due => (now, last) => {
  if (dow !== undefined && now.getUTCDay() !== dow) return false;
  if (now.getUTCHours() * 60 + now.getUTCMinutes() < h * 60 + m) return false;
  return !last || !sameDay(now, last);
};

export const JOBS: Record<string, { label: string; schedule: string; due: Due; minutes: number; run: (d: WorkerDeps) => Promise<unknown> }> = {
  news: {
    label: 'News: collect and draft', schedule: 'Every 30 minutes', due: every(30), minutes: 25,
    run: async ({ db, ai, fetcher }) => {
      const collected = sum(await runIngest(db, loadSources(), fetcher, { purposes: ['news', 'both'] }));
      // At most 5 stories a day: the strongest candidates first, repeats skipped, until today's 5 are drafted.
      const need = await draftsStillNeeded(db);
      return { collected, storiesStillNeeded: need, ...(await runNewsPipeline(db, ai, fetcher, { limit: need * 4, proposals: need })) };
    },
  },
  policy: {
    label: 'Policy database: daily country pass', schedule: 'Daily, 02:15 UTC', due: dailyAt(2, 15), minutes: 180,
    run: async ({ db, ai, fetcher }) => ({ collected: sum(await runIngest(db, loadSources(), fetcher, { purposes: ['policy', 'both'], countrySearches: true })), ...(await runPolicyPipeline(db, ai, fetcher)) }),
  },
  reverify: {
    label: 'Policy database: re-check official pages', schedule: 'Sundays, 04:15 UTC', due: dailyAt(4, 15, 0), minutes: 120,
    run: ({ db, ai, fetcher }) => reverifyInstruments(db, ai, fetcher, { limit: 500 }),
  },
  briefing: {
    label: 'Weekly Newsletter: draft', schedule: 'Mondays, 05:00 UTC', due: dailyAt(5, 0, 1), minutes: 20,
    run: async ({ db, ai, mail, cfg }) => {
      const week = lastWeek();
      const exists = (await db.query(`SELECT 1 FROM briefings WHERE week_start = $1 AND status <> 'cancelled'`, [week.start])).rows.length;
      if (exists) return { skipped: 'a briefing for this week already exists' };
      if (!ai) return { skipped: 'no AI provider configured' };
      const r = await generateBriefing(db, ai, 'Automation', week);
      const admins = (await db.query<{ email: string }>(`SELECT email FROM staff_users WHERE role = 'admin' AND active`)).rows;
      for (const a of admins) await mail({ to: a.email, subject: `Weekly Newsletter for ${week.start} to ${week.end}: please approve`,
        text: `The draft Weekly Briefing for ${week.start} to ${week.end} is ready.\n\n${r.grounding.ok ? 'All automatic checks passed.' : `Automatic checks flagged:\n- ${r.grounding.issues.join('\n- ')}`}\n\nIt goes to subscribers at 08:00 UTC today once you approve it (or straight away if you approve later). Nothing is sent without your approval: ${cfg.publicApiUrl}/admin/#/briefings/${r.id}` });
      return { id: r.id, grounding_ok: r.grounding.ok, notified: admins.length };
    },
  },
  send: {
    label: 'Weekly Newsletter: send approved issues', schedule: 'Every minute (approved issues only; after delivery failures an admin presses Resume)', due: every(1), minutes: 60,
    run: async ({ db, mail, cfg }) => {
      const due = (await db.query<{ id: string }>(`SELECT id FROM briefings WHERE send_after IS NOT NULL AND send_after <= now() AND (status = 'approved' OR (status = 'sending' AND failures = 0))`)).rows;
      for (const b of due) await sendBriefing(db, mail, cfg, b.id);
      return { sent: due.length };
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
const sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);

export async function pausedJobs(db: Db): Promise<string[]> {
  return ((await db.query<{ value: string[] }>(`SELECT value FROM settings WHERE key = 'jobs.paused'`)).rows[0]?.value) ?? [];
}

/** Runs one job under its lock and records the run. Returns null if another worker holds the lock. */
export async function runJob(d: WorkerDeps, job: string) {
  const def = JOBS[job];
  if (!def) throw new Error('unknown_job');
  const lock = await d.db.query(`INSERT INTO job_locks (job, locked_until) VALUES ($1, now() + make_interval(mins => $2))
    ON CONFLICT (job) DO UPDATE SET locked_until = EXCLUDED.locked_until WHERE job_locks.locked_until < now() RETURNING job`, [job, def.minutes]);
  if (!lock.rows.length) return null;
  const { rows } = await d.db.query<{ id: number }>(`INSERT INTO job_runs (job) VALUES ($1) RETURNING id`, [job]);
  try {
    const stats = await def.run(d);
    await d.db.query(`UPDATE job_runs SET finished_at = now(), ok = true, stats = $2::jsonb WHERE id = $1`, [rows[0]!.id, JSON.stringify(stats ?? {})]);
    return { ok: true, stats };
  } catch (e) {
    await d.db.query(`UPDATE job_runs SET finished_at = now(), ok = false, error = $2 WHERE id = $1`, [rows[0]!.id, (e as Error).message.slice(0, 500)]);
    return { ok: false, error: (e as Error).message };
  } finally {
    await d.db.query(`DELETE FROM job_locks WHERE job = $1`, [job]);
  }
}

/** One scheduler tick: start every due, unpaused job. */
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
  const { pgDb } = await import('./db.js');
  const { createMailer } = await import('./mailer.js');
  const { createAi } = await import('./ai/llm.js');
  const { migrate } = await import('./migrate.js');
  const cfg = loadConfig();
  const db = pgDb(cfg.databaseUrl);
  await migrate(db);
  const deps: WorkerDeps = { db, cfg, ai: createAi(cfg.ai, db), mail: createMailer(cfg.mail, cfg.env) };
  if (process.argv[2]) { console.log(await runJob(deps, process.argv[2])); await db.close(); process.exit(0); }   // npm run job -- news
  console.log(`aipolicy worker started; AI providers: ${deps.ai!.status().providers.filter((p) => p.configured).map((p) => p.name).join(', ') || 'none (drafting waits)'}`);
  const loop = async () => { try { await tick(deps); } catch (e) { console.error('[worker] tick:', (e as Error).message); } };
  await loop();
  setInterval(loop, 60_000);
}
