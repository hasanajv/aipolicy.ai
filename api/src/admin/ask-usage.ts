// Ask aipolicy usage (aipolicy 2.0 Phase 5; docs/RESEARCH-ASSISTANT.md §8; docs/COST-CONTROLS.md §3). Mounted at
// /admin/api/cost-control/ask-usage, inside the Cost Control Centre's guard (finance:view: Super, Platform and Finance
// Administrators). Read-only.
//
//   GET /?period=YYYY-MM   the month's Ask ledger (per-account allowance, paying accounts, revenue, revenue-backed
//                          allocation, spent, reserved), cost against revenue, usage per account under a PSEUDONYM, the
//                          accounts at their limit, requests by day and mode, refusals by reason.
//
// Privacy: no question text is stored anywhere (docs/ACCOUNT-PRIVACY-NOTE.md), so none can be shown; accounts appear only
// as pseudonyms, never by e-mail or id.
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import type { AdminEnv } from './auth.js';
import { askUsage } from '../modules/research-assistant/ask.js';
import { periodOf } from '../ai/budget.js';

export function askUsageAdmin(deps: Deps) {
  const app = new Hono<AdminEnv>();
  app.get('/', async (c) => {
    const p = c.req.query('period');
    const period = p && /^\d{4}-(0[1-9]|1[0-2])$/.test(p) ? p : periodOf();
    return c.json({ live: true, ...(await askUsage(deps.db, deps.cfg.hashSecret, period)) });
  });
  return app;
}
