// Ask aipolicy usage (aipolicy 2.0 Phase 5; docs/RESEARCH-ASSISTANT.md §8; docs/COST-CONTROLS.md §3). Mounted at
// /admin/api/cost-control/ask-usage, inside the Cost Control Centre's guard (finance:view: Super, Platform and Finance
// Administrators). Read-only.
//
//   GET /?period=YYYY-MM   the month's Ask ledger (per-account allowance, paying accounts, revenue, revenue-backed
//                          allocation, spent, reserved), cost against revenue, usage per account under a PSEUDONYM, the
//                          accounts at their limit, requests by day and mode, refusals by reason.
//
//   PUT /free {dailyCap, reason}   the daily overall cap on free questions (owner, 2 Dec 2026; one free question per
//                          free account): Super Administrators only, with a reason, written to the activity log.
//
// Privacy: no question text is stored anywhere (docs/ACCOUNT-PRIVACY-NOTE.md), so none can be shown; accounts appear only
// as pseudonyms, never by e-mail or id.
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import { z } from 'zod';
import { audit, type AdminEnv } from './auth.js';
import { askUsage } from '../modules/research-assistant/ask.js';
import { freeUsage, readFreeSettings, writeFreeSettings } from '../modules/research-assistant/free.js';
import { periodOf } from '../ai/budget.js';

export function askUsageAdmin(deps: Deps) {
  const app = new Hono<AdminEnv>();
  app.get('/', async (c) => {
    const p = c.req.query('period');
    const period = p && /^\d{4}-(0[1-9]|1[0-2])$/.test(p) ? p : periodOf();
    return c.json({ live: true, ...(await askUsage(deps.db, deps.cfg.hashSecret, period)), free: await freeUsage(deps.db, period), can_edit_free: !!c.get('staff').superAdmin });
  });
  app.put('/free', async (c) => {
    if (!c.get('staff').superAdmin) return c.json({ error: 'super_admin_only' }, 403);
    const b = z.object({ dailyCap: z.number().int().min(0).max(10_000), reason: z.string().trim().min(3).max(500) }).strict().safeParse(await c.req.json().catch(() => null));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const before = await readFreeSettings(deps.db);
    const after = await writeFreeSettings(deps.db, b.data.dailyCap, c.get('staff').name);
    await audit(deps, c.get('staff'), 'changed the daily cap on free Ask aipolicy questions', `${before.dailyCap} → ${after.dailyCap} — ${b.data.reason}`, { before: before.dailyCap, after: after.dailyCap });
    return c.json({ daily_cap: after.dailyCap, updated_by: after.updated_by, updated_at: after.updated_at });
  });
  return app;
}
