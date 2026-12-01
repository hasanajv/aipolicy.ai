// Admin: AI Policy News → Daily runs (Mode A; docs/NEWS-DAILY.md). Mounted at /admin/api/news/daily-runs (area "news":
// everyone with the news area reads; changing the window or starting today's window by hand is for administrators,
// because it can spend money from the daily-news share).
//
//   GET  /             the configured window, whether AI is switched off (and why), the Daily Briefing switch (off), and
//                      the last 30 daily runs: date, window, articles produced, why fewer than five, cost
//   PUT  /window       { hour, minute, maxArticles (≤ 5) }      administrators only
//   POST /run          run today's window now, if it has not run today   administrators only (still once a day)
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from '../admin/auth.js';
import { dailyRuns, windowSettings, setWindowSettings, windowLabel, aiOffReason, runDailyNewsWindow, DAILY_MAX, SHORTFALL_TEXT } from './window.js';
import { briefingEnabled } from './daily.js';

export function newsDailyAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const isAdmin = (c: any) => ['admin', 'super_admin'].includes(c.get('staff').role);
  const startPaused = deps.cfg.ai?.startPaused ?? true;

  app.get('/', async (c) => {
    const w = await windowSettings(db);
    const runs = await dailyRuns(db, Math.min(90, Math.max(1, Number(c.req.query('limit')) || 30)));
    const today = new Date().toISOString().slice(0, 10);
    return c.json({ window: { ...w, label: windowLabel(w), dailyMax: DAILY_MAX }, aiOff: await aiOffReason(db, deps.ai ?? null, startPaused), briefing: { enabled: await briefingEnabled(db) },
      reasons: SHORTFALL_TEXT, today: runs.find((r) => r.day === today) ?? null, runs,
      totals: { days: runs.length, produced: runs.reduce((a, r) => a + r.produced, 0), costUsd: Math.round(runs.reduce((a, r) => a + r.cost_usd, 0) * 1e6) / 1e6 } });
  });

  const windowSchema = z.object({ hour: z.number().int().min(0).max(23), minute: z.number().int().min(0).max(59), maxArticles: z.number().int().min(0).max(DAILY_MAX) }).partial().strict();
  app.put('/window', async (c) => {
    if (!isAdmin(c)) return c.json({ error: 'forbidden', message: 'Only administrators change the daily window.' }, 403);
    const b = windowSchema.safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', issues: b.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) }, 400);
    const next = await setWindowSettings(db, b.data, c.get('staff').name);
    await audit(deps, c.get('staff'), 'changed the daily news window', windowLabel(next), next as unknown as Record<string, unknown>);
    return c.json({ ok: true, window: { ...next, label: windowLabel(next) } });
  });

  app.post('/run', async (c) => {
    if (!isAdmin(c)) return c.json({ error: 'forbidden', message: 'Only administrators start the daily window by hand.' }, 403);
    const r = await runDailyNewsWindow(db, deps.ai ?? null, { fetcher: deps.newsFetcher ?? fetch, manual: true, by: c.get('staff').name, startPaused });
    await audit(deps, c.get('staff'), 'started the daily news window', r.status);
    return c.json(r);
  });
  return app;
}
