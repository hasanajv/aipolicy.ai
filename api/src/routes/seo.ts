// SEO feed for the website build (docs/SEO-ARCHITECTURE.md §2.4, SEO programme WP-2), mounted at /v1/seo. Read-only.
//
//   GET /manifest            per dataset: the eligible and the built-noindex items (id, key, lastmod, reason codes),
//                            merged → surviving pairs, public-key redirects, news section/region counts, a version hash
//   GET /records/:dataset    the full public payloads of the eligible and built-noindex items, page by page
//                            (?page=, ?pageSize= ≤ 50, ?decision=eligible|noindex)
//
// NEVER MORE THAN THE PUBLIC API SHOWS: a record's payload is not built here. It is the answer of the public detail
// endpoint itself (the same route code, called in-process: /v1/incidents/cases/:id, /v1/intel/records/:id, …), so a
// static page can never carry a field the live API does not give. Only published records reach the manifest
// (modules/seo/eligibility.ts); the Bias Registry's reports are never listed and Register systems are not indexed
// (Phase 1): both answer 404 here.
import { Hono } from 'hono';
import type { Deps, Env } from '../app.js';
import { hit, setLimitFactor } from '../ratelimit.js';
import { buildManifest, type SeoDataset } from '../modules/seo/eligibility.js';
import { OBSERVATORY_DEFS } from '../modules/datasets/index.js';
import { seoContext } from '../seo-context.js';
import { incidentRoutes } from './incidents.js';
import { intelRoutes } from './intel.js';
import { observatoryRoutes } from './observatory.js';
import { governanceRoutes } from './governance.js';
import { algorithmRoutes } from './algorithms.js';
import { newsRoutes } from './news.js';
import { researchRoutes } from './research.js';

/** The client key of in-process calls to the public routes. Never reachable from outside (the inner app is not mounted). */
const INTERNAL_KEY = 'seo:build';
const PAGE_MAX = 50;

/** The public detail endpoint of an item, per dataset. A dataset not listed here has no records feed. */
export const DETAIL_PATH: Record<string, (id: string, key: string) => string> = {
  'incident-map': (id) => `/v1/incidents/cases/${encodeURIComponent(id)}`,
  'law-and-standards': (id) => `/v1/intel/records/${encodeURIComponent(id)}`,
  ...Object.fromEntries(OBSERVATORY_DEFS.map((d) => [d.dataset, (id: string) => `${d.apiPath}/records/${encodeURIComponent(id)}`])),
  'governance-indicators': (id) => `/v1/governance-implementation/indicators/${encodeURIComponent(id)}`,
  'governance-jurisdictions': (id) => `/v1/governance-implementation/jurisdictions/${encodeURIComponent(id)}`,
  'hub-institutions': (id) => `/v1/intel/institutions/${encodeURIComponent(id)}`,
  'hub-sectors': (id) => `/v1/intel/sectors/${encodeURIComponent(id)}`,
  'register-countries': (id) => `/v1/algorithms/countries/${encodeURIComponent(id)}`,
  countries: (_id, key) => `/v1/intel/countries/${encodeURIComponent(key)}`,
  news: (_id, key) => `/v1/news/article/${encodeURIComponent(key)}`,
  research: (_id, key) => `/v1/research/outputs/${encodeURIComponent(key)}`,
};

export function seoRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();
  // The public routes, composed once, exactly as app.ts mounts them (without the app's usage counter and global budget).
  setLimitFactor(INTERNAL_KEY, 1000);
  const pub = new Hono<Env>();
  pub.use('*', async (c, next) => { c.set('clientKey', INTERNAL_KEY); await next(); });
  pub.route('/v1/news', newsRoutes(deps));
  pub.route('/v1/research', researchRoutes(deps));
  pub.route('/v1/intel', intelRoutes(deps));
  pub.route('/v1/algorithms', algorithmRoutes(deps));
  pub.route('/v1/incidents', incidentRoutes(deps));
  for (const d of OBSERVATORY_DEFS) if (d.dataset !== 'public-procurement') pub.route(d.apiPath, observatoryRoutes(deps, d));   // removed 8 Dec 2026 (owner decision 15)
  pub.route('/v1/governance-implementation', governanceRoutes(deps));

  const limited = async (c: any) => !(await hit(db, deps.cfg.hashSecret, 'seo-feed', c.get('clientKey'), 600, 10));
  app.get('/manifest', async (c) => {
    if (await limited(c)) return c.json({ error: 'rate_limited' }, 429);
    c.header('Cache-Control', 'public, max-age=60');
    return c.json(await buildManifest(db, seoContext()));
  });

  app.get('/records/:dataset', async (c) => {
    if (await limited(c)) return c.json({ error: 'rate_limited' }, 429);
    const name = c.req.param('dataset');
    const detail = DETAIL_PATH[name];
    if (!detail) return c.json({ error: 'not_found', note: name === 'bias-registry' ? 'Bias Registry reports are never published as pages.' : undefined }, 404);
    const q = c.req.query();
    if (q.page && !/^\d{1,5}$/.test(q.page)) return c.json({ error: 'invalid', field: 'page' }, 400);
    if (q.pageSize && !/^\d{1,3}$/.test(q.pageSize)) return c.json({ error: 'invalid', field: 'pageSize' }, 400);
    if (q.decision && !['eligible', 'noindex'].includes(q.decision)) return c.json({ error: 'invalid', field: 'decision' }, 400);
    const m = await buildManifest(db, seoContext());
    const ds: SeoDataset | undefined = m.datasets[name];
    if (!ds) return c.json({ error: 'not_found' }, 404);
    const all = [...(q.decision !== 'noindex' ? ds.eligible.map((i) => ({ ...i, decision: 'eligible' as const })) : []),
      ...(q.decision !== 'eligible' ? ds.noindex.map((i) => ({ ...i, decision: 'noindex' as const })) : [])];
    const pageSize = Math.min(PAGE_MAX, Math.max(1, Number(q.pageSize) || 25));
    const pages = Math.max(1, Math.ceil(all.length / pageSize));
    const page = Math.min(pages, Math.max(1, Number(q.page) || 1));
    const items = [];
    for (const it of all.slice((page - 1) * pageSize, page * pageSize)) {
      const res = await pub.request(detail(it.id, it.key));
      // A record that stopped being public between the manifest and this call is left out (status kept for the build log).
      items.push({ id: it.id, key: it.key, decision: it.decision, lastmod: it.lastmod, ...(it.reasons ? { reasons: it.reasons } : {}),
        status: res.status, record: res.status === 200 ? await res.json() : null });
    }
    c.header('Cache-Control', 'public, max-age=60');
    return c.json({ dataset: name, manifest_hash: m.hash, total: all.length, page, pageSize, pages, items });
  });
  return app;
}
