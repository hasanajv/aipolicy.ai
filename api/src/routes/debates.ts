// Public: follow the big debates (Monday prompt of 7 Dec 2026, Phase 10 B-E; docs/DEBATES.md; migration 383).
//   GET /v1/debates/bills                    bills step by step (published, current versions)
//   GET /v1/debates/bills/:slug              one bill, with its dated stage history
//   GET /v1/debates/compare                  Compare proposals: rows (ordered by date), the fixed questions, cells with quote and link
//   GET /v1/debates/compare.csv              the same as CSV ("not yet researched" is never written as "Not addressed")
//   GET /v1/debates/key-texts                Key texts explained
//   GET /v1/debates/pages                    Where the debates stand: only once at least 4 complete pages passed the balance check
// Published items only, each labelled "Not yet reviewed by a person" until the owner accepts it (decision P). No AI.
import { Hono } from 'hono';
import type { Deps, Env } from '../app.js';
import { compareCsv, itemHistory, liveFromDb } from '../modules/debates/index.js';

export function debatesRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();
  const has = async () => (await db.query<{ t: string | null }>(`SELECT to_regclass('p10_items')::text AS t`)).rows[0]?.t != null;
  const live = async () => (await has()) ? liveFromDb(db) : null;
  app.use('*', async (c, next) => { await next(); if (c.res.status === 200) c.header('Cache-Control', 'public, max-age=600'); });
  app.get('/bills', async (c) => { const l = await live(); return c.json({ stages: l?.stages ?? [], items: l?.bills ?? [] }); });
  app.get('/bills/:slug', async (c) => {
    const l = await live();
    const b = l?.bills.find((x: any) => x.slug === c.req.param('slug'));
    if (!b) return c.json({ error: 'not_found' }, 404);
    const hist = (await itemHistory(db, b.key)).filter((h: any) => ['created', 'stage_changed', 'deadline_moved', 'reviewed'].includes(h.change))
      .map((h: any) => ({ change: h.change, from: h.from_value, to: h.to_value, date: h.change_date, url: h.source_url, recorded_at: h.recorded_at }));
    return c.json({ ...b, history: hist });
  });
  app.get('/compare', async (c) => { const l = await live(); return c.json({ columns: l?.columns ?? [], values: l?.cell_values ?? [], rows: l?.compare ?? [] }); });
  app.get('/compare.csv', async (c) => {
    const l = await live();
    // no published row yet: the header line only (never an error, never old data)
    return new Response(l ? compareCsv(l) : compareCsv({ compare: [] } as any), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="aipolicy-compare-proposals.csv"', 'Cache-Control': 'public, max-age=600' } });
  });
  app.get('/key-texts', async (c) => { const l = await live(); return c.json({ items: l?.keyTexts ?? [] }); });
  app.get('/pages', async (c) => { const l = await live(); return c.json({ items: l?.debates ?? [], status: l?.debatesStatus ?? null }); });
  return app;
}
