// GET /v1/sources — the central source registry, public fields only (M1.5).
//   /?q=&dataset=&country=&category=&access=&page=     list (50 per page); access=not_collected lists every source that
//                                                      is registered but not collected (e.g. "not collected: paid access")
//   /:id                                               one source
// Internal fields (notes, owner, terms and robots notes, rate limits, secret names, connector settings, errors) are
// never returned; discovered sources not yet trusted, internal sources and sources of datasets that are not listed publicly
// (planned, or in development but unlisted; ds_datasets.public) are not listed. News and aipolicy Monthly (publications) are.
import { Hono } from 'hono';
import type { Deps, Env } from '../app.js';
import { hit } from '../ratelimit.js';
import { publicSources } from '../modules/sources/registry.js';

export function sourceRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();

  app.get('/', async (c) => {
    if (!(await hit(db, deps.cfg.hashSecret, 'sources', c.get('clientKey'), 120, 10))) return c.json({ error: 'rate_limited' }, 429);
    const q = c.req.query();
    const r = await publicSources(db, { q: q.q, dataset: q.dataset, country: q.country?.toUpperCase(), category: q.category, access: q.access, page: q.page });
    c.header('Cache-Control', 'public, max-age=300');
    return c.json(r);
  });

  app.get('/:id', async (c) => {
    const id = c.req.param('id');
    if (!/^[a-z0-9][a-z0-9._-]{0,120}$/i.test(id)) return c.json({ error: 'not_found' }, 404);
    const one = (await publicSources(db, { id })).items[0];   // the same public filter as the list
    if (!one) return c.json({ error: 'not_found' }, 404);
    c.header('Cache-Control', 'public, max-age=300');
    return c.json(one);
  });

  return app;
}
