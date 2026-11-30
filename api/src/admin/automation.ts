// AI & automation (admin only): which models are configured, what they cost in tokens, the prompts in use,
// the scheduled jobs (last run, pause, run now) and the health of every source.
import fs from 'node:fs';
import { readAiControl, writeAiControl, aiSpentToday, aiSpentThisMonth } from '../ai/control.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { can } from './permissions.js';

/** The owner's exact words (30 Nov 2026) that switch AI on; typed by a Super Administrator as confirmation. */
export const AI_SWITCH_ON_PHRASE = 'switch AI on';
import { JOBS, pausedJobs, runJob } from '../worker.js';
import { loadPrompt } from '../ai/llm.js';
import { MONTHLY_JOB, monthlySettings, setMonthlySettings, nextScheduled, startMonthlyRun } from '../intel/monthly.js';
import { REGISTER_JOB, queueRefresh } from '../algorithms/refresh.js';
import { currentSnapshot } from '../algorithms/store.js';
import { INCIDENTS_JOB, queueRun as queueIncidents } from '../incidents/monthly.js';
import { dataAsOf as incidentsAsOf } from '../incidents/store.js';
import { log, redact } from '../core/log.js';

const promptDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../prompts');
const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());

export function automationAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();

  app.get('/', async (c) => {
    const usage = (await db.query<any>(`SELECT task, provider, model, count(*)::int AS calls, count(*) FILTER (WHERE NOT ok)::int AS failed,
        sum(input_tokens)::int AS input_tokens, sum(output_tokens)::int AS output_tokens, round(avg(ms))::int AS avg_ms
      FROM ai_runs WHERE at > now() - interval '30 days' GROUP BY task, provider, model ORDER BY task, provider`)).rows;
    const recentErrors = (await db.query<any>(`SELECT task, provider, model, error, at FROM ai_runs WHERE NOT ok ORDER BY at DESC LIMIT 10`)).rows.map((r) => ({ ...r, at: iso(r.at) }));
    const paused = new Set(await pausedJobs(db));
    const last = (await db.query<any>(`SELECT DISTINCT ON (job) job, started_at, finished_at, ok, stats, error FROM job_runs ORDER BY job, started_at DESC`)).rows;
    const lastOk = (await db.query<any>(`SELECT job, max(finished_at) AS at FROM job_runs WHERE ok GROUP BY job`)).rows;
    const jobs = Object.entries(JOBS).map(([name, j]) => {
      const l = last.find((r) => r.job === name);
      return { name, label: j.label, schedule: j.schedule, paused: paused.has(name),
        last: l ? { started_at: iso(l.started_at), finished_at: iso(l.finished_at), ok: l.ok, stats: l.stats, error: l.error } : null,
        last_ok_at: iso(lastOk.find((r) => r.job === name)?.at) };
    });
    const prompts = fs.readdirSync(promptDir).filter((f) => f.endsWith('.md')).map((f) => {
      const p = loadPrompt(f.replace(/\.md$/, ''));
      return { name: p.name, version: p.version, words: p.text.split(/\s+/).length, text: p.text };
    });
    const sources = (await db.query<any>(`SELECT id, name, homepage, kind, category, region, country, tier, purpose, active, discover, feed_url, last_fetched_at, last_status, last_error,
        (SELECT count(*)::int FROM news_items i WHERE i.source_id = s.id AND i.fetched_at > now() - interval '7 days') AS items_7d
      FROM news_sources s WHERE id NOT LIKE 'policy-search-%' ORDER BY region NULLS LAST, tier, name`)).rows.map((s) => ({ ...s, last_fetched_at: iso(s.last_fetched_at),
        health: !s.active ? 'off' : !s.last_fetched_at ? 'unverified' : s.last_error ? 'failing' : 'ok' }));
    const searches = (await db.query<{ n: number; ok: number }>(`SELECT count(*)::int AS n, count(*) FILTER (WHERE last_error IS NULL AND last_fetched_at IS NOT NULL)::int AS ok FROM news_sources WHERE id LIKE 'policy-search-%'`)).rows[0];
    const queues = (await db.query<any>(`SELECT
        (SELECT count(*)::int FROM news_stories WHERE status = 'awaiting_verification') AS stories_waiting,
        (SELECT count(*)::int FROM news_stories WHERE status IN ('selected','awaiting_generation')) AS stories_undrafted,
        (SELECT count(*)::int FROM intel_proposals WHERE status = 'pending') AS policy_waiting,
        (SELECT count(*)::int FROM newsletter_editions WHERE status IN ('awaiting_approval','blocked')) AS editions_waiting`)).rows[0];
    const control = { ...(await readAiControl(db, !!deps.cfg.ai.startPaused, true)), spentTodayUsd: await aiSpentToday(db), spentMonthUsd: await aiSpentThisMonth(db),
      askPerDayDefault: Number(process.env.INTEL_ASK_DAILY_MAX ?? 300) };
    return c.json({ ai: deps.ai?.status() ?? { enabled: false, providers: [] }, control, usage, recentErrors, jobs, prompts, sources, countrySearches: searches, queues });
  });

  // The owner's master switch and daily ceiling for all AI spending.
  app.put('/ai-control', async (c) => {
    const body = z.object({ paused: z.boolean(), dailyUsd: z.number().min(0).max(1000).nullable(), monthlyUsd: z.number().min(0).max(40).nullable().optional(),   // the owner's operational cap (US$40) is the most
      askPerDay: z.number().int().min(0).max(100000).nullable().optional(), confirm: z.string().max(40).optional() }).strict().safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const before = await readAiControl(db, !!deps.cfg.ai.startPaused, true);
    // "AI stays off until the owner says 'switch AI on'" (owner, 30 Nov 2026): only a Super Administrator may unpause,
    // with that exact phrase typed as confirmation; the attempt by anyone else is refused (and logged). Pausing stays open
    // to every Administrator.
    if (before.paused && !body.data.paused) {
      const staff = c.get('staff');
      if (!can(staff.accountRole, 'ai:switch_on')) {
        await audit(deps, staff, 'tried to switch AI on (refused: Super Administrator only)');
        return c.json({ error: 'not_allowed', capability: 'ai:switch_on', message: 'Only a Super Administrator can switch AI on.' }, 403);
      }
      if (body.data.confirm !== AI_SWITCH_ON_PHRASE) return c.json({ error: 'confirmation_required', message: `Type exactly "${AI_SWITCH_ON_PHRASE}" to switch AI on.` }, 400);
    }
    delete (body.data as { confirm?: string }).confirm;
    const saved = await writeAiControl(db, body.data, c.get('staff').name);
    const usd = (v: number | null) => (v == null ? 'none' : '$' + v);
    await audit(deps, c.get('staff'), saved.paused === before.paused ? 'changed the AI limits' : saved.paused ? 'paused all AI (no AI spending)' : `switched AI on (typed "${AI_SWITCH_ON_PHRASE}")`,
      `daily limit ${usd(saved.dailyUsd)}, monthly limit ${usd(saved.monthlyUsd)}, Ask questions per day ${saved.askPerDay ?? 'server default'}`);
    return c.json({ ...saved, spentTodayUsd: await aiSpentToday(db), spentMonthUsd: await aiSpentThisMonth(db) });
  });

  app.put('/jobs/:job', async (c) => {
    const job = c.req.param('job');
    if (!JOBS[job]) return c.json({ error: 'not_found' }, 404);
    const body = z.object({ paused: z.boolean() }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const set = new Set(await pausedJobs(db));
    if (body.data.paused) set.add(job); else set.delete(job);
    await db.query(`INSERT INTO settings (key, value, updated_by) VALUES ('jobs.paused', $1::jsonb, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`, [JSON.stringify([...set]), c.get('staff').name]);
    await audit(deps, c.get('staff'), body.data.paused ? 'paused an automated job' : 'resumed an automated job', JOBS[job]!.label);
    return c.json({ ok: true });
  });

  app.post('/jobs/:job/run', async (c) => {
    const job = c.req.param('job');
    if (!JOBS[job]) return c.json({ error: 'not_found' }, 404);
    await audit(deps, c.get('staff'), 'started an automated job by hand', JOBS[job]!.label);
    const p = runJob({ db, cfg: deps.cfg, ai: deps.ai ?? null, mail: deps.mail, fetcher: deps.newsFetcher }, job);
    if (c.req.query('wait') === '1') return c.json({ result: await p });
    p.catch((e) => log('error', 'job failed', { component: 'automation', job, error: (e as Error).name, detail: redact((e as Error).message, 200) }));
    return c.json({ started: true }, 202);
  });

  app.put('/sources/:id', async (c) => {
    const body = z.object({ active: z.boolean() }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const { rows } = await db.query<{ name: string }>(`UPDATE news_sources SET active = $2, managed_in_admin = true WHERE id = $1 RETURNING name`, [c.req.param('id'), body.data.active]);
    if (!rows[0]) return c.json({ error: 'not_found' }, 404);
    await audit(deps, c.get('staff'), body.data.active ? 'switched a source on' : 'switched a source off', rows[0].name);
    return c.json({ ok: true });
  });

  // ---------------------------------------------------------------- Databases — updates
  // The three public databases side by side: what each is, data as of, last run, next scheduled run, how it is updated,
  // and "Run now" (always queued for the worker, never run in the web request). One shared schedule: settings "intel.monthly".
  const dbView = async () => {
    const settings = await monthlySettings(db);
    const next = iso(nextScheduled(new Date(), settings));
    const paused = new Set(await pausedJobs(db));
    const tick = async (job: string) => iso((await db.query<any>(`SELECT max(started_at) AS at FROM job_runs WHERE job = $1`, [job])).rows[0]?.at);
    const hubRun = (await db.query<any>(`SELECT id::text AS id, period, status, requested_by, created_at, started_at, finished_at, error FROM intel_verification_runs WHERE kind = 'monthly' ORDER BY created_at DESC LIMIT 1`)).rows[0];
    const hubOpen = (await db.query<any>(`SELECT 1 FROM intel_verification_runs WHERE kind = 'monthly' AND status IN ('queued','running','paused') LIMIT 1`)).rows.length > 0;
    const hub = (await db.query<any>(`SELECT (SELECT count(*)::int FROM intel_records WHERE state = 'published' AND deleted_at IS NULL) AS published, (SELECT count(*)::int FROM intel_proposals WHERE status = 'pending') AS waiting,
      (SELECT max(updated_at) FROM intel_records WHERE state = 'published' AND deleted_at IS NULL) AS as_of`)).rows[0];
    const arSnap = await currentSnapshot(db);
    const arRun = (await db.query<any>(`SELECT id::int AS id, period, trigger, status, requested_by, requested_at, started_at, finished_at, stats, error FROM algo_runs ORDER BY id DESC LIMIT 1`)).rows[0];
    const ar = (await db.query<any>(`SELECT count(*) FILTER (WHERE withdrawn_at IS NULL AND hidden_at IS NULL)::int AS systems, count(*) FILTER (WHERE hidden_at IS NOT NULL)::int AS hidden FROM algo_systems`)).rows[0];
    const imRun = (await db.query<any>(`SELECT id::int AS id, period, trigger, status, requested_by, requested_at, started_at, finished_at, stats, error FROM im_runs ORDER BY id DESC LIMIT 1`)).rows[0];
    const im = (await db.query<any>(`SELECT count(*) FILTER (WHERE state = 'published')::int AS published, count(*) FILTER (WHERE state = 'in_review')::int AS in_review, (SELECT count(*)::int FROM im_candidates WHERE state = 'new') AS candidates FROM im_cases`)).rows[0];
    const run = (r: any, at = 'requested_at') => (r ? { id: r.id, period: r.period, status: r.status, trigger: r.trigger ?? null, requested_by: r.requested_by, requested_at: iso(r[at]), started_at: iso(r.started_at), finished_at: iso(r.finished_at),
      error: r.error ?? null, stats: r.stats ?? {} } : null);
    // Bulk downloads by signed-in readers (reader_downloads, account/downloads.ts): counts only, never who.
    const dl = (await db.query<{ database: string; format: string; n: number; readers: number }>(
      `SELECT database, format, count(*)::int AS n, count(DISTINCT user_id)::int AS readers FROM reader_downloads WHERE downloaded_at > now() - interval '30 days' GROUP BY 1, 2 ORDER BY 1, 2`)).rows;
    const downloads = { days: 30, total: dl.reduce((t, r) => t + r.n, 0), readers: (await db.query<{ n: number }>(`SELECT count(DISTINCT user_id)::int AS n FROM reader_downloads WHERE downloaded_at > now() - interval '30 days'`)).rows[0]!.n, rows: dl };
    return { schedule: { enabled: settings.enabled, day: settings.day, hour_utc: settings.hour, next_scheduled: next, note: 'One schedule for the three databases. It is carried out by the worker service; if the worker is not running, nothing starts.' },
      downloads,
      databases: [
        { key: 'hub', name: 'Global AI Law & Standards Database', arm: 'Intelligence Hub', job: MONTHLY_JOB, href: '#/hub/monthly',
          what: 'Laws, regulations, strategies and institutions on AI, country by country.', mode: 'candidates', mode_label: 'Candidates for review',
          mode_text: 'The monthly run re-checks the official sources of every jurisdiction and proposes changes. An editor verifies each one before it is public. It uses AI only when AI is switched on.',
          data_as_of: iso(hub.as_of), figures: [{ label: 'published records', n: hub.published }, { label: 'waiting for verification', n: hub.waiting }], last_run: run(hubRun, 'created_at'), running: hubOpen, next_scheduled: next,
          worker_last_tick: await tick(MONTHLY_JOB), job_paused: paused.has(MONTHLY_JOB) },
        { key: 'register', name: 'Global Algorithm Register', arm: 'Intelligence Hub', job: REGISTER_JOB, href: '#/hub/register',
          what: 'Algorithmic and AI systems that public bodies have declared in official registers and inventories.', mode: 'automatic', mode_label: 'Automatic refresh',
          mode_text: 'Official registers are downloaded again and compared. New, changed and withdrawn entries become public with the refresh; an entry can be hidden by hand. No AI.',
          data_as_of: iso(arSnap?.data_as_of), figures: [{ label: 'systems', n: ar.systems }, { label: 'hidden by an admin', n: ar.hidden }], last_run: run(arRun), running: !!arRun && ['queued', 'running'].includes(arRun.status), next_scheduled: next,
          worker_last_tick: await tick(REGISTER_JOB), job_paused: paused.has(REGISTER_JOB), imported: !!arSnap },
        { key: 'incidents', name: 'AI Incident Map', arm: 'Bias Registry', job: INCIDENTS_JOB, href: '#/incident-map',
          what: 'Documented cases in which an automated or AI system harmed people, from court rulings, regulator decisions, inquiries and press reports.', mode: 'candidates', mode_label: 'Candidates for review',
          mode_text: 'The monthly check reads official feeds for candidate cases, tests source links and flags old statuses. It never publishes: a person reviews and publishes every case. No AI.',
          data_as_of: await incidentsAsOf(db), figures: [{ label: 'published cases', n: im.published }, { label: 'in review', n: im.in_review }, { label: 'candidates waiting', n: im.candidates }], last_run: run(imRun),
          running: !!imRun && ['queued', 'running'].includes(imRun.status), next_scheduled: next, worker_last_tick: await tick(INCIDENTS_JOB), job_paused: paused.has(INCIDENTS_JOB) },
      ] };
  };
  app.get('/databases', async (c) => c.json(await dbView()));
  app.put('/databases/schedule', async (c) => {
    const b = z.object({ enabled: z.boolean().optional(), day: z.number().int().min(1).max(28).optional(), hour: z.number().int().min(0).max(23).optional() }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const s = await setMonthlySettings(db, b.data, c.get('staff').name);
    await audit(deps, c.get('staff'), 'changed the monthly schedule of the three databases', `day ${s.day}, ${String(s.hour).padStart(2, '0')}:00 UTC, ${s.enabled ? 'enabled' : 'disabled'}`);
    return c.json({ ok: true, ...(await dbView()) });
  });
  app.post('/databases/:key/run', async (c) => {
    const key = c.req.param('key'), s = c.get('staff');
    let created = false, message = '';
    if (key === 'incidents') { created = (await queueIncidents(db, { by: s.name, trigger: 'manual' })).created; message = created ? 'The monthly check is queued.' : 'A check is already waiting or running.'; }
    else if (key === 'register') {
      if (!(await currentSnapshot(db))) return c.json({ error: 'not_imported', message: 'The register has not been imported on this server yet.' }, 409);
      created = (await queueRefresh(db, { by: s.name, trigger: 'manual' })).created; message = created ? 'The refresh is queued.' : 'A refresh is already waiting or running.';
    } else if (key === 'hub') {
      try { created = (await startMonthlyRun(db, { ai: deps.ai ?? null, fetcher: deps.newsFetcher }, { by: s.name })).created; message = created ? 'The monthly run is started; the worker advances it.' : 'This month\'s run already exists. Open the Monthly run page to see or re-run it.'; }
      catch (e) { return c.json({ error: (e as any).code ?? 'failed', message: (e as Error).message }, 409); }
    } else return c.json({ error: 'not_found' }, 404);
    if (created) await audit(deps, s, 'started a database update by hand (Databases — updates)', key);
    return c.json({ created, message, ...(await dbView()) }, created ? 201 : 200);
  });

  return app;
}
