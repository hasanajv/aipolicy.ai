// Public: "Look up a public office" (working name "Was an algorithm used on me?"; Monday prompt of 7 Dec 2026, Phase 9 A;
// docs/OFFICE-LOOKUP.md).
//
//   GET /v1/office-lookup/countries        browse: country → level of government → region, with office counts
//   GET /v1/office-lookup/index            the office index (the website searches it IN THE READER'S BROWSER)
//   GET /v1/office-lookup/offices/:id      one office page: published systems, what this does and does not tell you,
//                                          rights and routes from Where to turn, coverage note, live letter templates,
//                                          "How we know this"
// There is no search endpoint: a search is never sent to the server, so it can never be stored. Everything answers 404
// until the go-live threshold is met (`npm run office-lookup:live`, live.ts). No AI; published records only.
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import { isLive } from '../algorithms/office-lookup/live.js';
import { browseCountries, officeDetail, officeIndex } from '../algorithms/office-lookup/read.js';

export function officeLookupRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono();
  app.use('*', async (c, next) => {
    if (!(await isLive(db))) return c.json({ error: 'not_found' }, 404);
    await next();
    if (c.res.status === 200) c.header('Cache-Control', 'public, max-age=600');
  });
  app.get('/countries', async (c) => c.json({ items: await browseCountries(db) }));
  app.get('/index', async (c) => c.json({ items: await officeIndex(db) }));
  app.get('/offices/:id', async (c) => {
    const id = c.req.param('id');
    if (!/^PO-[0-9A-F]{10}$/.test(id)) return c.json({ error: 'not_found' }, 404);
    const d = await officeDetail(db, id);
    return d ? c.json(d) : c.json({ error: 'not_found' }, 404);
  });
  return app;
}
