// Admin: dataset metadata registry (M1.4), read-only. Lists every registered dataset — including the planned
// observatories and the internal publications — with the live figures the public endpoint would show.
// Area 'datasets' (admin, analyst, editor; guard in routes.ts).
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import type { AdminEnv } from './auth.js';
import { datasetRows, liveFacts, publicDataset } from '../modules/publishing/datasets.js';
import { computeVisibility, fieldSpecs, fillCounts } from '../modules/publishing/field-visibility.js';
import '../incidents/public-fields.js';
import '../algorithms/public-fields.js';
import '../intel/public-fields.js';
import '../modules/datasets/governance-implementation/public-fields.js';
import '../modules/datasets/index.js';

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
  // The completeness rule in full (fields kept internally are listed with their counts and the reason they are hidden),
  // with the fill rates of the records waiting for review where nothing is published yet (an indication only).
  app.get('/fields', async (c) => {
    const tables = [];
    const only = c.req.query('dataset');   // one database's tables (its workspace, 25 Nov 2026)
    for (const s of fieldSpecs().filter((x) => !only || x.dataset === only)) {
      const v = await computeVisibility(db, s);
      const cand = v.noData && s.candidates ? await fillCounts(db, s, 'candidates') : null;
      tables.push({ dataset: s.dataset, table: s.table, label: s.label, threshold_percent: Math.round(v.threshold * 100), published: v.published, judged: !v.noData,
        candidates: cand?.n ?? null,
        fields: v.fields.map((f) => ({ ...f, ...(cand ? { candidates: cand.counts.get(f.name) } : {}) })), hidden: [...v.hidden] });
    }
    return c.json({ tables });
  });
  return app;
}
