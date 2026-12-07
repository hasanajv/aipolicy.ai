// Public: the monthly series of a database or observatory (Monday prompt of 7 Dec 2026, Phase 4 item 5; migration 380).
//
//   GET /v1/series/:key              the series with at least 3 monthly points (shorter ones are not shown: only show
//                                    what operates), each with its kind — (a) "When it happened" or (b) "What our record
//                                    shows each month" — and the correction notes
//   GET /v1/series/:key.csv          the same as CSV (one line per series and month)
//   GET /v1/series/status-history/:dataset/:id   dated status history of a Commitments promise or a Rules in Practice item
// Counted from published records only. A database hidden until it goes live answers 404.
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import { readSeries, seriesCsv, seriesPublic, statusHistory } from '../modules/series/index.js';

export function seriesRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono();
  const cache = (c: any) => c.header('Cache-Control', 'public, max-age=600');
  app.get('/status-history/:dataset/:id', async (c) => {
    const ds = c.req.param('dataset'), id = c.req.param('id');
    if (!/^[a-z-]{3,40}$/.test(ds) || !/^[A-Za-z0-9:._-]{1,120}$/.test(id)) return c.json({ error: 'invalid' }, 400);
    if (ds === 'commitments-tracker' && !(await seriesPublic(db, 'commitments-tracker'))) return c.json({ error: 'not_found' }, 404);
    const h = await statusHistory(db, ds, id);
    if (!h) return c.json({ error: 'not_found' }, 404);
    cache(c);
    return c.json(h);
  });
  app.get('/:key', async (c) => {
    const raw = c.req.param('key');
    const csv = raw.endsWith('.csv');
    const key = csv ? raw.slice(0, -4) : raw;
    if (!/^[a-z-]{3,40}$/.test(key) || !(await seriesPublic(db, key))) return c.json({ error: 'not_found' }, 404);
    const s = await readSeries(db, key, { publicOnly: true });
    if (!s) return c.json({ error: 'not_found' }, 404);
    cache(c);
    if (csv) return new Response(seriesCsv(s), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="aipolicy-${key}-over-time.csv"`, 'Cache-Control': 'public, max-age=600' } });
    return c.json(s);
  });
  return app;
}
