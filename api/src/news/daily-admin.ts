// Admin: AI Policy News → Daily runs (Mode A; docs/NEWS-DAILY.md). Mounted at /admin/api/news/daily-runs (area "news":
// everyone with the news area reads; changing the window or starting today's window by hand is for administrators,
// because it can spend money from the daily-news share).
//
//   GET  /             the configured window, whether AI is switched off (and why), the Daily Briefing switch (off), and
//                      the last 30 daily runs: date, window, articles produced, why fewer than five, cost
//   PUT  /window       { hour, minute, maxArticles (≤ 5) }      administrators only
//   POST /run          run today's window now, if it has not run today   administrators only (still once a day)
//
// The daily "Top 5 in AI" digest without AI (digest.ts; docs/NEWS-DIGEST.md):
//   GET  /digest?day=            the day's digest (default today) with every item, its points and decision; recent days;
//                                the auto-publish setting
//   POST /digest/build           build today's digest now, if it has not been built today   administrators only (no AI, no cost)
//   POST /digest/:day/approve    "Approve today's five": { rejects: [{ id, reason }] } — the rest is approved and published
//                                (editors and administrators: the news area's edit right)
//   POST /digest/items/:id/reject { reason }   reject (or withdraw) one item
//   PUT  /digest/settings        { autoPublish }   a Super Administrator only (off by default)
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from '../admin/auth.js';
import { dailyRuns, windowSettings, setWindowSettings, windowLabel, aiOffReason, runDailyNewsWindow, DAILY_MAX, SHORTFALL_TEXT } from './window.js';
import { briefingEnabled } from './daily.js';
import { buildDailyDigest, digestFor, recentDigests, approveDigest, rejectDigestItem, digestSettings, setDigestSettings, DigestError, DIGEST_RULE_VERSION, DIGEST_MAX, SKIP_TEXT } from './digest.js';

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
  // ---------------------------------------------------------------- the daily digest (no AI)
  const DAY = /^\d{4}-\d{2}-\d{2}$/;
  const fail = (c: any, e: unknown) => e instanceof DigestError ? c.json({ error: e.code, message: e.message }, e.code === 'not_found' ? 404 : 400) : Promise.reject(e);
  app.get('/digest', async (c) => {
    const q = c.req.query('day');
    const day = q && DAY.test(q) ? q : new Date().toISOString().slice(0, 10);
    return c.json({ day, digest: await digestFor(db, day), recent: await recentDigests(db, 30), settings: await digestSettings(db),
      rule: { version: DIGEST_RULE_VERSION, max: DIGEST_MAX, skipReasons: SKIP_TEXT }, canAutoPublish: c.get('staff').superAdmin === true });
  });
  app.post('/digest/build', async (c) => {
    if (!isAdmin(c)) return c.json({ error: 'forbidden', message: 'Only administrators build the daily digest by hand.' }, 403);
    const r = await buildDailyDigest(db, { by: c.get('staff').name });
    await audit(deps, c.get('staff'), 'built the daily news digest', r.status);
    return c.json(r);
  });
  const approveSchema = z.object({ rejects: z.array(z.object({ id: z.string().uuid(), reason: z.string().trim().min(1).max(500) })).max(DIGEST_MAX).default([]) }).strict();
  app.post('/digest/:day/approve', async (c) => {
    const day = c.req.param('day');
    if (!DAY.test(day)) return c.json({ error: 'invalid' }, 400);
    const b = approveSchema.safeParse((await readJson(c)) ?? {});
    if (!b.success) return c.json({ error: 'invalid', message: 'Every rejected item needs a reason.' }, 400);
    try {
      const r = await approveDigest(db, day, c.get('staff').name, b.data.rejects);
      await audit(deps, c.get('staff'), "approved the day's news digest", day, { approved: r.approved, rejected: b.data.rejects.length });
      return c.json({ ok: true, ...r, digest: await digestFor(db, day) });
    } catch (e) { return fail(c, e); }
  });
  app.post('/digest/items/:id/reject', async (c) => {
    const b = z.object({ reason: z.string().trim().min(1).max(500) }).safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'reason_required', message: 'A rejected item needs a reason.' }, 400);
    try {
      await rejectDigestItem(db, c.req.param('id'), b.data.reason, c.get('staff').name);
      await audit(deps, c.get('staff'), 'rejected a news digest item', b.data.reason);
      return c.json({ ok: true });
    } catch (e) { return fail(c, e); }
  });
  app.put('/digest/settings', async (c) => {
    if (c.get('staff').superAdmin !== true) return c.json({ error: 'super_admin_only', message: 'Only a Super Administrator switches auto-publish of the daily digest.' }, 403);
    const b = z.object({ autoPublish: z.boolean() }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const r = await setDigestSettings(db, b.data.autoPublish, c.get('staff').name);
    await audit(deps, c.get('staff'), b.data.autoPublish ? 'switched ON auto-publish of the daily news digest' : 'switched off auto-publish of the daily news digest', '');
    return c.json({ ok: true, settings: r });
  });
  return app;
}
