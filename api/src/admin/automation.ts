// AI & automation (admin only): which models are configured, what they cost in tokens, the prompts in use,
// the scheduled jobs (last run, pause, run now) and the health of every source.
import fs from 'node:fs';
import { readAiControl, writeAiControl, aiSpentToday } from '../ai/control.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { JOBS, pausedJobs, runJob } from '../worker.js';
import { loadPrompt } from '../ai/llm.js';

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
    const control = { ...(await readAiControl(db, !!deps.cfg.ai.startPaused, true)), spentTodayUsd: await aiSpentToday(db) };
    return c.json({ ai: deps.ai?.status() ?? { enabled: false, providers: [] }, control, usage, recentErrors, jobs, prompts, sources, countrySearches: searches, queues });
  });

  // The owner's master switch and daily ceiling for all AI spending.
  app.put('/ai-control', async (c) => {
    const body = z.object({ paused: z.boolean(), dailyUsd: z.number().min(0).max(1000).nullable() }).strict().safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const saved = await writeAiControl(db, body.data, c.get('staff').name);
    await audit(deps, c.get('staff'), saved.paused ? 'paused all AI (no AI spending)' : 'switched AI on', `daily limit ${saved.dailyUsd == null ? 'none' : '$' + saved.dailyUsd}`);
    return c.json({ ...saved, spentTodayUsd: await aiSpentToday(db) });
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
    p.catch((e) => console.error(`[automation] ${job}:`, (e as Error).message));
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

  return app;
}
