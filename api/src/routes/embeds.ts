// Public: charts others can embed (Monday prompt of 7 Dec 2026, Phase 9 B; docs/CHART-EMBEDS.md).
//
//   GET  /v1/embeds/:id               the chart's data, title, what it counts, data date and credit line, or
//                                     { published: false } when it is no longer published ("always latest")
//        ?edition=YYYY-MM             "fixed at this edition": the months up to that edition (kind b series only)
//   GET  /v1/embeds/:id.svg           a plain image of the same (fallback without JavaScript, and the SVG download)
//   GET  /v1/embeds/page/:id          the embed page itself (aipolicy.ai/embed/<id>/ is a 200 rewrite to it): plain HTML,
//                                     no script, no cookie; the ONLY response of the API that other sites may frame
//                                     (app.ts removes X-Frame-Options for it; its CSP says frame-ancestors *). Each load is
//                                     counted per chart, embedding site's domain (from the Referer, host only) and month.
// No cookie is read or set; nothing about the reader is stored.
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import { CHART_ID, IN_CHART_ID, countLoad, creditLine, embedChart as seriesEmbed, embedSvg, hostOf } from '../modules/embeds/index.js';
import { inNumbersEmbed } from './numbers.js';   // Phase 8 A7: "In numbers" charts (always latest)
import { EMBED_PAGE_CSP, backLink, dateText, embedPage } from '../modules/embeds/page.js';
import { compareEmbedHtml, liveFromDb } from '../modules/debates/index.js';

/** Over time (ot.*) or In numbers (in.*). */
const embedChart = (db: any, id: string, edition: string | null) => (IN_CHART_ID.test(id) ? inNumbersEmbed(db, id, edition) : seriesEmbed(db, id, edition));
const known = (id: string) => CHART_ID.test(id) || IN_CHART_ID.test(id);
const monthName = (p: string) => { const [y, m] = p.split('-').map(Number); return new Date(Date.UTC(y!, m! - 1, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }); };

export function embedRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono();
  const burst = new Map<string, { minute: number; n: number }>();
  const page = async (c: any) => {
    const id = String(c.req.param('id') ?? '');
    const back = backLink(c.req.query('back'));
    if (id === 'compare-proposals') {   // Phase 10 C: the "Compare proposals" table (always the current version)
      const has = (await db.query<{ t: string | null }>(`SELECT to_regclass('p10_items')::text AS t`)).rows[0]?.t != null;
      const live = has ? await liveFromDb(db) : null;
      if (live?.compare.length) await countLoad(db, id, hostOf(c.req.header('referer') ?? ''));
      const html = compareEmbedHtml(live ?? ({ compare: [] } as any), back === 'https://aipolicy.ai/' ? 'https://aipolicy.ai/intelligence-hub/law-and-standards/compare-proposals/' : back);
      return new Response(html, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': EMBED_PAGE_CSP, 'Cache-Control': 'public, max-age=600', 'Referrer-Policy': 'no-referrer' } });
    }
    const e = known(id) ? await embedChart(db, id, c.req.query('edition') ?? null) : { published: false as const, id, reason: 'unknown_chart' as const };
    const r = 'error' in e ? { published: false as const, id, reason: 'not_published' as const } : e;
    // count the load of a published chart: chart, the embedding site's domain only, month (a burst is not counted; kept in memory only)
    const minute = Math.floor(Date.now() / 60_000), b = burst.get(id);
    if (r.published && !(b && b.minute === minute && b.n >= 600)) {
      burst.set(id, b && b.minute === minute ? { minute, n: b.n + 1 } : { minute, n: 1 });
      if (burst.size > 5000) burst.clear();
      await countLoad(db, id, hostOf(c.req.header('referer') ?? ''));
    }
    const html = embedPage(r, { credit: r.published ? creditLine(r.dataset, r.form === 'bars' ? dateText(r.data_date) : monthName(r.data_date)) : undefined, back });
    return new Response(html, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': EMBED_PAGE_CSP,
      'Cache-Control': r.published && r.mode === 'fixed' ? 'public, max-age=86400' : 'public, max-age=600', 'Referrer-Policy': 'no-referrer' } });
  };
  app.get('/page/:id', page);
  app.get('/page/:id/', page);
  app.get('/:id', async (c) => {
    const raw = c.req.param('id');
    const svg = raw.endsWith('.svg');
    const id = svg ? raw.slice(0, -4) : raw;
    if (!known(id)) return c.json({ published: false, id, reason: 'unknown_chart' }, 404);
    const e = await embedChart(db, id, c.req.query('edition') ?? null);
    if ('error' in e) return c.json(e, 400);
    // a fixed edition never changes; "always latest" is re-read at most every 10 minutes
    c.header('Cache-Control', e.published && e.mode === 'fixed' ? 'public, max-age=86400' : 'public, max-age=600');
    if (!e.published) return svg ? c.body(null, 404) : c.json(e);
    const credit = creditLine(e.dataset, e.form === 'bars' ? dateText(e.data_date) : monthName(e.data_date));
    if (svg) return new Response(embedSvg(e, credit), { headers: { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': c.res.headers.get('Cache-Control') ?? 'public, max-age=600', 'Cross-Origin-Resource-Policy': 'cross-origin' } });
    return c.json({ ...e, credit });
  });
  return app;
}
