// Public: the aipolicy AI Accountability Index (Monday prompt of 7 Dec 2026, Phase 6; docs/ACCOUNTABILITY-INDEX.md).
//
//   GET /v1/accountability-index                 the latest PUBLISHED edition: every jurisdiction with its score or
//                                                "not yet scored" (and what is missing), pillars, paper-vs-practice gap,
//                                                rank range, robustness summary and "what changed and why"
//   GET /v1/accountability-index/unit/:code      one jurisdiction: the six pillars, every indicator with the records behind
//                                                it (linked), and its index time series (published editions only)
//   GET /v1/accountability-index/method          pillars, indicators with their coding rules and sources, weightings
//   GET /v1/accountability-index/editions        the version history (published editions)
//   GET /v1/accountability-index/corrections     accepted challenges and other corrections, dated
//   GET /v1/accountability-index/download.csv|.xlsx   all indicators and scores of the latest published edition
// Nothing is answered (404) before the first edition is published with the owner's OK; the method is always readable.
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import { INDICATORS, PILLARS, METHOD_VERSION, INDEX_NAME, INDEX_QUESTION, THRESHOLD, needed } from '../modules/accountability-index/indicators.js';
import { WEIGHTINGS, AGGREGATIONS } from '../modules/accountability-index/compute.js';
import { latestPublished, listEditions, listCorrections, publicEdition, editionCsv, editionXlsx, SERIES_KEY, PUBLIC_SNAPSHOT } from '../modules/accountability-index/edition.js';

export function accountabilityIndexRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono();
  const cache = (c: any) => c.header('Cache-Control', 'public, max-age=600');
  app.get('/method', async (c) => {
    // "data today" (Phase 6 check, findings 20 and 29): per indicator, the jurisdictions with a value in the latest published edition
    const latest = await latestPublished(db).catch(() => null);
    const cov = latest?.data.indicator_coverage ?? null;
    cache(c);
    return c.json({ index: INDEX_NAME, question: INDEX_QUESTION, method_version: METHOD_VERSION, threshold: THRESHOLD, data_today_edition: latest ? `${latest.edition.slice(0, 7)} v${latest.version}` : null,
      pillars: PILLARS.map((p) => ({ ...p, indicators: INDICATORS.filter((i) => i.pillar === p.id).map((i) => i.id), needed: needed(p.id) })),
      indicators: INDICATORS.map((i) => ({ id: i.id, pillar: i.pillar, name: i.name, question: i.question, rule: i.rule, database: i.database, not_recorded: i.notRecorded, data_today: cov ? (cov[i.id] ?? 0) : null, sources: i.sources.map((s) => ({ label: s.label, kind: s.kind })) })),
      weightings: WEIGHTINGS.map((w) => ({ id: w.id, label: w.label, weights: w.w })), aggregations: AGGREGATIONS });
  });
  app.get('/', async (c) => {
    const e = await latestPublished(db);
    if (!e) return c.json({ error: 'not_published' }, 404);
    cache(c);
    return c.json(publicEdition(e));
  });
  app.get('/editions', async (c) => {
    if (!(await latestPublished(db))) return c.json({ error: 'not_published' }, 404);
    cache(c);
    return c.json({ items: (await listEditions(db, true)).map((e) => ({ edition: e.edition.slice(0, 7), version: e.version, label: e.label, method_version: e.method_version, published_at: e.published_at, status: e.status, summary: e.summary })) });
  });
  app.get('/corrections', async (c) => {
    if (!(await latestPublished(db))) return c.json({ error: 'not_published' }, 404);
    cache(c);
    return c.json({ items: await listCorrections(db) });
  });
  app.get('/unit/:code', async (c) => {
    const code = c.req.param('code').toUpperCase();
    if (!/^([A-Z]{2}|EU|US-[A-Z]{2})$/.test(code)) return c.json({ error: 'invalid' }, 400);
    const e = await latestPublished(db);
    const u = e?.data.units.find((x) => x.code === code);
    if (!e) return c.json({ error: 'not_published' }, 404);
    if (!u) return c.json({ error: 'not_found' }, 404);
    const series = (await db.query<{ measure: string; period: string; value: string }>(`SELECT measure, period::text AS period, value::text AS value FROM ts_points WHERE dataset = $1 AND breakdown = 'jurisdiction' AND breakdown_value = $2 AND ${PUBLIC_SNAPSHOT} ORDER BY measure, period`, [SERIES_KEY, code])).rows;
    cache(c);
    return c.json({ edition: e.edition.slice(0, 7), version: e.version, label: e.label, unit: { ...u, pillars: Object.fromEntries(PILLARS.map((p) => [p.id, { ...u.pillars[p.id], score: u.scored ? u.pillars[p.id].score : null }])) },
      indicators: INDICATORS.map((i) => ({ id: i.id, pillar: i.pillar, name: i.name, rule: i.rule })),
      changes: e.changes.filter((x) => x.unit === code), over_time: series.map((s) => ({ measure: s.measure, period: s.period.slice(0, 7), value: Number(s.value) })),
      over_time_note: 'What our record shows each month: the score of each published edition. A published month is changed only when its edition is withheld or replaced, and this is listed.' });
  });
  app.get('/download.csv', async (c) => {
    const e = await latestPublished(db);
    if (!e) return c.json({ error: 'not_published' }, 404);
    return new Response(editionCsv(e), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="aipolicy-accountability-index-${e.edition.slice(0, 7)}-v${e.version}.csv"`, 'Cache-Control': 'public, max-age=600' } });
  });
  app.get('/download.xlsx', async (c) => {
    const e = await latestPublished(db);
    if (!e) return c.json({ error: 'not_published' }, 404);
    return new Response(new Uint8Array(await editionXlsx(e)), { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="aipolicy-accountability-index-${e.edition.slice(0, 7)}-v${e.version}.xlsx"`, 'Cache-Control': 'public, max-age=600' } });
  });
  return app;
}
