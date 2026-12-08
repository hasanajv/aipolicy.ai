// Admin: "In numbers" of every database and observatory (also those hidden until they go live) and the risk profiles
// with their link review queue (Monday prompt of 7 Dec 2026, Phase 8 A and A2; docs/IN-NUMBERS.md).
//
//   GET  /numbers                         every key's block (the same figures as the public pages)
//   GET  /numbers/:key                    one block
//   GET  /risk-profiles                   every risk: links, checked, error rate, steps with records, live or why not
//   GET  /risk-profiles/:risk/links       its links (?step=, ?verdict=unchecked|ok|wrong|unclear), with the rule behind each
//   POST /risk-profiles/:risk/checks      { record_key, verdict: ok|wrong|unclear, note? } a person's verdict (kept forever)
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { NUMBERS } from '../modules/numbers/index.js';
import { LinkCheckError, profiles, profilePublic, recordCheck, STEPS } from '../modules/numbers/risk-profiles.js';
import { numbersFor } from '../routes/numbers.js';
import { seriesPublic } from '../modules/series/index.js';

const Check = z.object({ record_key: z.string().min(3).max(200), verdict: z.enum(['ok', 'wrong', 'unclear']), note: z.string().max(2000).optional().nullable() });

export function numbersAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  app.get('/numbers', async (c) => {
    const items = [];
    // hidden only while the database is not public (ds_datasets.public; Where to turn and the Commitments Tracker are public
    // since 8 Dec 2026), the same rule as the public route GET /v1/numbers/:key
    for (const d of NUMBERS) items.push({ ...(await numbersFor(db, d.key))!, hidden_until_live: !!d.hidden && !(await seriesPublic(db, d.key)) });
    return c.json({ items });
  });
  app.get('/numbers/:key', async (c) => {
    const b = await numbersFor(db, c.req.param('key'));
    return b ? c.json(b) : c.json({ error: 'not_found' }, 404);
  });
  app.get('/risk-profiles', async (c) => {
    const { statuses } = await profiles(db);
    return c.json({ items: statuses, rules: { sample_share: 0.2, max_error: 0.1, min_steps: 2 } });
  });
  app.get('/risk-profiles/:risk', async (c) => {
    const p = await profilePublic(db, c.req.param('risk'));
    return c.json({ public: p });
  });
  app.get('/risk-profiles/:risk/links', async (c) => {
    const risk = c.req.param('risk');
    const step = c.req.query('step'), verdict = c.req.query('verdict');
    if (step && !(STEPS as readonly string[]).includes(step)) return c.json({ error: 'invalid', field: 'step' }, 400);
    const { links, statuses } = await profiles(db, risk).catch(() => ({ links: [], statuses: [] }));
    if (!statuses.length) return c.json({ error: 'not_found' }, 404);
    const items = links.filter((l) => (!step || l.step === step) && (!verdict || (verdict === 'unchecked' ? l.verdict == null : l.verdict === verdict)))
      .sort((a, b) => STEPS.indexOf(a.step) - STEPS.indexOf(b.step) || a.title.localeCompare(b.title));
    return c.json({ status: statuses[0], items: items.slice(0, 500), count: items.length });
  });
  app.post('/risk-profiles/:risk/checks', async (c) => {
    const body = Check.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid', issues: body.error.issues }, 400);
    const staff = c.get('staff');
    try {
      const r = await recordCheck(db, { risk: c.req.param('risk'), ...body.data }, { name: staff.name, kind: 'person', staffId: staff.id });
      await audit(deps, staff, 'risk_profile.link_check', `${c.req.param('risk')}:${body.data.record_key}`, { verdict: body.data.verdict });
      return c.json({ ok: true, ...r });
    } catch (e) {
      if (e instanceof LinkCheckError) return c.json({ error: 'invalid', field: e.field, message: e.message }, 400);
      throw e;
    }
  });
  return app;
}
