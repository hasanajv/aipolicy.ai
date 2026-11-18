// GET /v1/coverage — the public coverage view (owner decision 18 Nov 2026, night, item 9): per jurisdiction in scope ×
// public database, published records and primary-source coverage only, from the daily coverage run
// (modules/coverage/public.ts). Bias Registry counts follow the Registry's public rule. No internal pipeline figure.
import { Hono } from 'hono';
import type { Deps, Env } from '../app.js';
import { publicCoverage } from '../modules/coverage/public.js';

export function coverageRoutes(deps: Deps) {
  const app = new Hono<Env>();
  app.get('/', async (c) => {
    c.header('Cache-Control', 'public, max-age=600');
    return c.json(await publicCoverage(deps.db, { registryPublicMin: deps.cfg.registryPublicMin, registryCellMin: deps.cfg.registryCellMin }));
  });
  return app;
}
