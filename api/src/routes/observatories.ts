// Public API of the six observatories (owner decision of 1 Dec 2026: observatories are monitoring PRODUCTS, not views of
// the databases; docs/OBSERVATORIES.md §0, §9). An observatory follows what is changing in its field with its own sources
// and its own trackers; it never re-lists database records (the "Related in our databases" box gives counts and links).
// Read-only; PUBLISHED items only (a person approved and published each one: obs_published_by_a_person); no AI.
//
//   GET /v1/observatories                               the six: key, name, stage, tagline, trackers with counts, latest activity,
//                                                       placement in the 4 observatories (Phase 1); plus `observatories` (the 4)
//   GET /v1/observatories/{key}                         one: texts, what it follows, trackers (definitions), charts, briefing
//                                                       status, counts; DRAFT wording
//   GET /v1/observatories/{key}/feed?month=YYYY-MM      What's new: its developments and tracker items of the month, the most
//                                                       recent ones, items per month
//   GET /v1/observatories/{key}/trackers/{tracker}      a tracker's items: its filters, q, sort, page, pageSize ≤ 100, facets
//                                                       (profiles: one per entity with its items; calendar: soonest first)
//   GET /v1/observatories/{key}/trackers/{tracker}/compare?ids=…   up to 4 items side by side, as stated
//   GET /v1/observatories/{key}/trackers/{tracker}/data?format=json|csv|datapackage   open data of a table tracker (CSV header first; licence and method in Link, JSON and datapackage)
//   (a 'link' tracker answers counts and facets only: its items are a database's records, opened there with the same filter)
//   GET /v1/observatories/{key}/summary                 findings at a glance: headline figures, each with its written rule
//   GET /v1/observatories/{key}/indicators              the charts' series, computed by written rules
//   GET /v1/observatories/{key}/briefing                the monthly briefing's status (AI is off: not written)
//   GET /v1/observatories/{key}/method                  sources (collected or read by a person), rules, review, evidence classes
//   GET /v1/observatories/{key}/related                 related databases: links and their published-record counts only
// key = frontier-ai, ai-safety, ai-risk, ai-geopolitics, ai-socioeconomic, ai-research. An observatory whose ds_datasets row is
// not 'in_development' answers 404 (the rollback switch).
import { Hono } from 'hono';
import type { Deps, Env } from '../app.js';
import { INTEL_OBSERVATORIES, intelObservatory } from '../modules/observatories/definitions.js';
import { product } from '../modules/observatories/trackers/registry.js';
import { feed, headlines, indicators, openDataCsv, openDataPackage, trackerCompare, trackerLinkSummary, trackerOpenData, trackerProfiles, trackerRows, TrackerError } from '../modules/observatories/trackers/query.js';
import { observatoryMethod, observatoryRelated, briefingStatus } from '../modules/observatories/trackers/method.js';
import { dsRow, indexItem, liveCounts, overview, type Live } from '../modules/observatories/trackers/overview.js';
import { observatoryOfSlug, publicGrouping, researchPlaceOf } from '../modules/datasets/grouping.js';

/** Phase 1 (7 Dec 2026): where an old observatory is shown in the 4-observatory grouping (modules/datasets/grouping.ts). */
export function placementOf(slug: string) {
  const r = researchPlaceOf(slug);
  if (r) return { kind: 'research' as const, key: r.key, name: r.name, page: r.page, part: null };
  const o = observatoryOfSlug(slug);
  if (!o) return null;
  const part = o.parts.find((p) => (p.slugs ?? []).includes(slug) || (p.draws ?? []).some((d) => d.slug === slug));
  return { kind: 'observatory' as const, key: o.key, name: o.name, page: o.page, part: part?.id ?? null };
}
/**
 * How long GET /v1/observatories reuses the six observatories' counts (ms). The answer already says
 * `Cache-Control: public, max-age=300`; only the counts are reused, the texts and the rollback switch are read every time.
 */
export const OBSERVATORY_COUNTS_TTL_MS = 60_000;

export function observatoriesRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();
  let counts: { at: number; p: Promise<Map<string, Live>> } | null = null;
  const allCounts = () => {
    if (counts && Date.now() - counts.at < OBSERVATORY_COUNTS_TTL_MS) return counts.p;
    const entry = { at: Date.now(), p: Promise.all(INTEL_OBSERVATORIES.map(async (o) => [o.slug, await liveCounts(db, o)] as const)).then((xs) => new Map<string, Live>(xs)) };
    entry.p.catch(() => { if (counts === entry) counts = null; });
    counts = entry;
    return entry.p;
  };
  const cache = (c: any, s = 300) => c.header('Cache-Control', `public, max-age=${s}`);
  const fail = (c: any, e: unknown) => {
    if (e instanceof TrackerError) return c.json({ error: 'invalid', field: e.field, message: e.message }, 400);
    throw e;
  };
  const one = async (c: any) => {
    const o = intelObservatory(c.req.param('key'));
    const ds = o && await dsRow(db, o);
    if (!o || !ds || ds.status !== 'in_development') return null;
    return { o, ds, p: product(o.slug)! };
  };
  const notFound = (c: any) => c.json({ error: 'not_found' }, 404);

  app.get('/', async (c) => {
    const [rows, live6] = await Promise.all([Promise.all(INTEL_OBSERVATORIES.map((o) => dsRow(db, o))), allCounts()]);
    const items = [];
    for (const [i, o] of INTEL_OBSERVATORIES.entries()) {
      const ds = rows[i];
      if (!ds || ds.status !== 'in_development') continue;
      items.push({ ...indexItem(o, ds, live6.get(o.slug)!), placement: placementOf(o.slug) });
    }
    cache(c);
    // `observatories`: the four observatories of the Phase 1 grouping (approved names), each with the old keys it shows.
    return c.json({ items, observatories: publicGrouping().observatories, research: publicGrouping().research, wording: 'draft', note: 'DRAFT wording. An observatory follows what is changing in its field with its own sources and trackers; the databases are separate archives. Only items a person has reviewed and published are counted.' });
  });

  app.get('/:key', async (c) => {
    const x = await one(c);
    if (!x) return notFound(c);
    const r = await overview(db, x.o, x.ds, await liveCounts(db, x.o));
    cache(c);
    return c.json(r);
  });

  app.get('/:key/feed', async (c) => {
    const x = await one(c);
    if (!x) return notFound(c);
    try { const r = await feed(db, x.o.slug, { month: c.req.query('month') }); cache(c, 120); return c.json(r); } catch (e) { return fail(c, e); }
  });

  app.get('/:key/trackers/:tracker', async (c) => {
    const x = await one(c);
    if (!x) return notFound(c);
    const t = x.p.trackers.find((y) => y.key === c.req.param('tracker'));
    if (!t) return notFound(c);
    try { const r = t.view === 'profiles' ? await trackerProfiles(db, t, c.req.query()) : t.view === 'link' ? await trackerLinkSummary(db, t, c.req.query()) : await trackerRows(db, t, c.req.query()); cache(c, 120); return c.json(r); } catch (e) { return fail(c, e); }
  });

  // Open data of a table tracker (JSON or CSV, with licence and method); a linked view's items belong to their database.
  app.get('/:key/trackers/:tracker/data', async (c) => {
    const x = await one(c);
    if (!x) return notFound(c);
    const t = x.p.trackers.find((y) => y.key === c.req.param('tracker'));
    if (!t || t.view !== 'table') return notFound(c);
    let d: Awaited<ReturnType<typeof trackerOpenData>>;
    // The filters of the list (q and the tracker's own) narrow the file, so a download is what the reader sees (2 Dec 2026).
    try { d = await trackerOpenData(db, t, 'public', c.req.query()); } catch (e) { return fail(c, e); }
    const licence = x.ds.licence ? { id: x.ds.licence as string, name: (x.ds.licence_name ?? null) as string | null, url: (x.ds.licence_url ?? null) as string | null } : null;
    const base = `/v1/observatories/${x.o.slug}/trackers/${t.key}/data`;
    const method = `/v1/observatories/${x.o.slug}/method`;
    const citation = (x.ds.citation ?? null) as string | null;
    // licence and method in the Link header of every format (RFC 8288: rel="license", rel="describedby")
    c.header('Link', [licence?.url ? `<${licence.url}>; rel="license"` : null, `<${method}>; rel="describedby"`, `<${base}?format=datapackage>; rel="describedby"; type="application/json"`].filter(Boolean).join(', '));
    cache(c, 300);
    const format = c.req.query('format') ?? 'json';
    if (format === 'csv') {
      c.header('Content-Type', 'text/csv; charset=utf-8; header=present');
      c.header('Content-Disposition', `attachment; filename="aipolicy-${x.o.slug}-${t.key}.csv"`);
      return c.body(openDataCsv(d));
    }
    if (format === 'datapackage') return c.json(openDataPackage(d, { slug: x.o.slug, csvPath: `${base}?format=csv`, methodPath: method, licence, citation }));
    if (format !== 'json') return c.json({ error: 'bad_request', message: 'format is json, csv or datapackage' }, 400);
    return c.json({ ...d, licence, method, citation, datapackage: `${base}?format=datapackage`, wording: 'draft' });
  });

  app.get('/:key/trackers/:tracker/compare', async (c) => {
    const x = await one(c);
    if (!x) return notFound(c);
    const t = x.p.trackers.find((y) => y.key === c.req.param('tracker'));
    if (!t || !t.compare) return notFound(c);
    try { const r = await trackerCompare(db, t, c.req.query('ids')); cache(c, 120); return c.json(r); } catch (e) { return fail(c, e); }
  });

  app.get('/:key/summary', async (c) => {
    const x = await one(c);
    if (!x) return notFound(c);
    try { const r = await headlines(db, x.o.slug); cache(c, 120); return c.json(r); } catch (e) { return fail(c, e); }
  });

  app.get('/:key/indicators', async (c) => {
    const x = await one(c);
    if (!x) return notFound(c);
    try { const r = await indicators(db, x.o.slug); cache(c); return c.json(r); } catch (e) { return fail(c, e); }
  });

  app.get('/:key/briefing', async (c) => {
    const x = await one(c);
    if (!x) return notFound(c);
    cache(c);
    return c.json({ observatory: x.o.slug, ...(await briefingStatus(db, x.o)) });
  });

  app.get('/:key/method', async (c) => {
    const x = await one(c);
    if (!x) return notFound(c);
    cache(c);
    return c.json(await observatoryMethod(db, x.o, x.ds));
  });

  app.get('/:key/related', async (c) => {
    const x = await one(c);
    if (!x) return notFound(c);
    cache(c);
    return c.json(await observatoryRelated(db, x.o.slug));
  });
  return app;
}
