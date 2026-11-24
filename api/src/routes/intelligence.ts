// Public API of the intelligence layer (Phase 5, deterministic parts; docs/INTELLIGENCE.md), mounted at /v1/intelligence.
// Read-only; published data only; wording approved by the owner on 24 Nov 2026 (`wording: 'approved'` in every response).
//
//   GET /meta                          what the layer is, its method notes, the databases and their counting rules
//   GET /countries                     jurisdictions in scope by name, each with the databases holding published records for it
//   GET /countries/:code               a country profile (per database: published records, latest records, latest update,
//                                      primary-source coverage; governance indicators approved only; missing coverage)
//   GET /compare?jurisdictions=A,B     2–6 jurisdictions side by side (ordered by name)
//   GET /compare?sectors=a,b[&jurisdiction=X]   2–6 sectors side by side (ordered by name)
//   GET /sectors                       sectors by name, published records per database, and the table of correspondences
//   GET /sectors/:code[?jurisdiction=X]   a sector profile
//   GET /trends[?dataset=&jurisdiction=&sector=]   published records per database and year, with the coverage caveat
//   GET /organisations[?q=&type=&country=&role=&dataset=&page=&pageSize=]   organisations named by published records, by name
//   GET /organisations/:id             an organisation profile (records naming it; links between them confirmed by a person)
//   GET /related/:type/:id             confirmed cross-database links of one public record (both directions)
//
// NEVER a rank, a score, an index, a weighting or a total across databases; lists are ordered by name
// (test/intelligence.test.ts walks every key of every response). Proposed links never appear.
import { Hono } from 'hono';
import type { Deps, Env } from '../app.js';
import { hit } from '../ratelimit.js';
import {
  NOTES, WORDING, ADAPTERS, publicDatasets, provenanceOf, countryProfile, countryList, compareJurisdictions, jurisdiction, MAX_COMPARE,
  sectorList, sectorProfile, compareSectors, sectorOf, SECTORS, trends, organisationList, organisationProfile, ORG_TYPES, relatedRecords, RECORD_TYPES,
} from '../modules/intelligence/index.js';

const list = (v: string | undefined) => (v ?? '').split(',').map((x) => x.trim()).filter(Boolean);

export function intelligenceRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();
  const opts = { registryPublicMin: deps.cfg.registryPublicMin, registryCellMin: deps.cfg.registryCellMin };
  app.use('*', async (c, next) => {
    if (!(await hit(db, deps.cfg.hashSecret, 'intelligence', c.get('clientKey'), 240, 10))) return c.json({ error: 'rate_limited' }, 429);
    await next();
    if (c.res.status === 200) c.header('Cache-Control', 'public, max-age=300');
  });

  app.get('/meta', async (c) => {
    const at = new Date().toISOString();
    const ids = new Set((await publicDatasets(db)).map((d) => d.id));
    return c.json({
      wording: WORDING, notes: NOTES,
      databases: (await publicDatasets(db)).map((d) => {
        const a = ADAPTERS.find((x) => x.id === d.id);
        return { id: d.id, name: d.name, record_unit: d.record_unit, counted: !!a, has_sector: !!a?.sectorExpr, provenance: a ? provenanceOf(a, at) : null,
          note: d.id === 'bias-registry' ? NOTES.bias_registry : d.id === 'governance-implementation' ? NOTES.governance : null };
      }).filter((d) => ids.has(d.id)),
      endpoints: ['/v1/intelligence/countries', '/v1/intelligence/countries/{code}', '/v1/intelligence/compare?jurisdictions={A,B}', '/v1/intelligence/compare?sectors={a,b}',
        '/v1/intelligence/sectors', '/v1/intelligence/sectors/{code}', '/v1/intelligence/trends', '/v1/intelligence/organisations', '/v1/intelligence/organisations/{id}',
        '/v1/intelligence/related/{type}/{id}'],
    });
  });

  app.get('/countries', async (c) => c.json(await countryList(db)));
  app.get('/countries/:code', async (c) => {
    const j = await jurisdiction(db, c.req.param('code'));
    if (!j) return c.json({ error: 'not_found' }, 404);
    return c.json(await countryProfile(db, j, opts));
  });

  app.get('/compare', async (c) => {
    const js = list(c.req.query('jurisdictions')), ss = list(c.req.query('sectors'));
    if (js.length && ss.length) return c.json({ error: 'choose_jurisdictions_or_sectors' }, 400);
    if (js.length) {
      if (js.length < 2 || js.length > MAX_COMPARE) return c.json({ error: 'two_to_six_jurisdictions' }, 400);
      for (const x of js) if (!(await jurisdiction(db, x))) return c.json({ error: 'unknown_jurisdiction', value: x.slice(0, 8) }, 400);
      return c.json(await compareJurisdictions(db, js));
    }
    if (ss.length < 2 || ss.length > MAX_COMPARE) return c.json({ error: 'two_to_six_jurisdictions_or_sectors' }, 400);
    for (const x of ss) if (!sectorOf(x)) return c.json({ error: 'unknown_sector', value: x.slice(0, 40) }, 400);
    const jq = c.req.query('jurisdiction');
    if (jq && !(await jurisdiction(db, jq))) return c.json({ error: 'unknown_jurisdiction' }, 400);
    return c.json(await compareSectors(db, ss, { jurisdiction: jq ?? null }));
  });

  app.get('/sectors', async (c) => c.json(await sectorList(db)));
  app.get('/sectors/:code', async (c) => {
    const s = sectorOf(c.req.param('code'));
    if (!s) return c.json({ error: 'not_found', sectors: SECTORS.map((x) => x.code) }, 404);
    const r = await sectorProfile(db, s, { jurisdiction: c.req.query('jurisdiction') ?? null });
    return r ? c.json(r) : c.json({ error: 'unknown_jurisdiction' }, 400);
  });

  app.get('/trends', async (c) => {
    const r = await trends(db, { dataset: c.req.query('dataset') ?? null, jurisdiction: c.req.query('jurisdiction') ?? null, sector: c.req.query('sector') ?? null });
    return 'error' in r ? c.json(r, 400) : c.json(r);
  });

  app.get('/organisations', async (c) => {
    const type = c.req.query('type');
    if (type && !(ORG_TYPES as readonly string[]).includes(type)) return c.json({ error: 'unknown_type' }, 400);
    const country = c.req.query('country');
    if (country && !/^[A-Za-z]{2,3}$/.test(country)) return c.json({ error: 'unknown_jurisdiction' }, 400);
    const page = Number(c.req.query('page') ?? 1), pageSize = Number(c.req.query('pageSize') ?? 50);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) return c.json({ error: 'bad_page' }, 400);
    return c.json(await organisationList(db, { q: c.req.query('q') ?? null, type: type ?? null, country: country ?? null, role: c.req.query('role')?.slice(0, 40) ?? null,
      dataset: c.req.query('dataset')?.slice(0, 40) ?? null, page, pageSize }));
  });
  app.get('/organisations/:id', async (c) => {
    const r = await organisationProfile(db, c.req.param('id'));
    if (!r) return c.json({ error: 'not_found' }, 404);
    if ('moved_to' in r) return c.json({ error: 'merged', moved_to: r.moved_to, profile: `/v1/intelligence/organisations/${r.moved_to}` }, 404);
    return c.json(r);
  });

  app.get('/related/:type/:id', async (c) => {
    const type = c.req.param('type');
    if (!(RECORD_TYPES as readonly string[]).includes(type)) return c.json({ error: 'unknown_type', types: RECORD_TYPES }, 400);
    const r = await relatedRecords(db, type, c.req.param('id').slice(0, 80));
    if (!r.record) return c.json({ error: 'not_found' }, 404);
    return c.json({ wording: WORDING, note: NOTES.confirmed_links_only, ...r });
  });
  return app;
}
