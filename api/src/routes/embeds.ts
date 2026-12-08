// Public: charts others can embed (Monday prompt of 7 Dec 2026, Phase 9 B; docs/CHART-EMBEDS.md).
//
//   GET  /v1/embeds/:id               the chart's data, title, what it counts, data date and credit line, or
//                                     { published: false } when it is no longer published ("always latest")
//        ?edition=YYYY-MM             "fixed at this edition": the months up to that edition (kind b series only)
//   GET  /v1/embeds/:id.svg           a plain image of the same (fallback without JavaScript, and the SVG download)
//   POST /v1/embeds/:id/load          counts one load: chart, embedding site's domain (host only) and month. Nothing else.
// No cookie is read or set; nothing about the reader is stored.
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import { CHART_ID, countLoad, creditLine, embedChart, embedSvg, hostOf } from '../modules/embeds/index.js';

const monthName = (p: string) => { const [y, m] = p.split('-').map(Number); return new Date(Date.UTC(y!, m! - 1, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }); };

export function embedRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono();
  const burst = new Map<string, { minute: number; n: number }>();
  app.get('/:id', async (c) => {
    const raw = c.req.param('id');
    const svg = raw.endsWith('.svg');
    const id = svg ? raw.slice(0, -4) : raw;
    if (!CHART_ID.test(id)) return c.json({ published: false, id, reason: 'unknown_chart' }, 404);
    const e = await embedChart(db, id, c.req.query('edition') ?? null);
    if ('error' in e) return c.json(e, 400);
    // a fixed edition never changes; "always latest" is re-read at most every 10 minutes
    c.header('Cache-Control', e.published && e.mode === 'fixed' ? 'public, max-age=86400' : 'public, max-age=600');
    if (!e.published) return svg ? c.body(null, 404) : c.json(e);
    const credit = creditLine(e.dataset, monthName(e.data_date));
    if (svg) return new Response(embedSvg(e, credit), { headers: { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': c.res.headers.get('Cache-Control') ?? 'public, max-age=600', 'Cross-Origin-Resource-Policy': 'cross-origin' } });
    return c.json({ ...e, credit });
  });
  app.post('/:id/load', async (c) => {
    const id = c.req.param('id');
    if (!CHART_ID.test(id)) return c.json({ error: 'invalid' }, 400);
    // a burst is not counted (at most 600 loads per chart and minute, kept in memory only: no client key is stored)
    const minute = Math.floor(Date.now() / 60_000), b = burst.get(id);
    if (b && b.minute === minute && b.n >= 600) return c.body(null, 204);
    burst.set(id, b && b.minute === minute ? { minute, n: b.n + 1 } : { minute, n: 1 });
    if (burst.size > 5000) burst.clear();
    let body: any = {};
    try { body = await c.req.json(); } catch { /* no body */ }
    await countLoad(db, id, hostOf(body?.site));
    return c.body(null, 204);
  });
  return app;
}
