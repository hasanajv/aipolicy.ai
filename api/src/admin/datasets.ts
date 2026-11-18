// Admin: dataset metadata registry (M1.4), read-only. Lists every registered dataset — including the planned
// observatories and the internal publications — with the live figures the public endpoint would show.
// Area 'datasets' (admin, analyst, editor; guard in routes.ts).
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import type { AdminEnv } from './auth.js';
import { datasetRows, liveFacts, publicDataset } from '../modules/publishing/datasets.js';

export function datasetsAdmin(deps: Deps) {
  const { db, cfg } = deps;
  const app = new Hono<AdminEnv>();
  const opts = { registryPublicMin: cfg.registryPublicMin, registryCellMin: cfg.registryCellMin };
  app.get('/', async (c) => {
    const items = [];
    for (const d of await datasetRows(db, { publicOnly: false })) {
      const facts = await liveFacts(db, d, opts);
      items.push({ ...publicDataset(d, facts, opts), public: d.public, version_source: d.version_source, updated_at: new Date(d.updated_at).toISOString(), updated_by: d.updated_by });
    }
    return c.json({ items });
  });
  return app;
}
