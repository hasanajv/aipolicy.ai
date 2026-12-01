// GET /v1/datasets — dataset metadata (M1.4): one entry per public dataset with description, coverage, update policy,
// version, licence, citation, limitations, methodology link and record counts read live from the dataset's tables.
//   /            all public datasets
//   /:id         one public dataset; 404 for a planned or internal one
//   /:id/fields  which of its fields the public sees (the completeness rule, modules/publishing/field-visibility.ts)
// Planned observatories are registered (admin: /admin/api/datasets) but never listed here (ds_datasets CHECK).
import { Hono } from 'hono';
import type { Deps, Env } from '../app.js';
import { datasetRows, liveFacts, publicDataset, type DatasetRow } from '../modules/publishing/datasets.js';
import { targetStatus } from '../modules/targets/status.js';
import { monthlySettings, nextScheduled } from '../intel/monthly.js';
import { computeVisibility, fieldSpecs, publicSummary } from '../modules/publishing/field-visibility.js';
// The specs of the completeness rule register themselves when imported (the observatories' with their definitions).
import '../incidents/public-fields.js';
import '../algorithms/public-fields.js';
import '../intel/public-fields.js';
import '../modules/datasets/governance-implementation/public-fields.js';
import '../modules/datasets/index.js';

/** The monthly datasets share the Intelligence Hub's monthly run (day and hour in settings 'intel.monthly'). */
const MONTHLY_RUN = new Set(['incident-map', 'law-and-standards', 'algorithm-register']);

export function datasetRoutes(deps: Deps) {
  const { db, cfg } = deps;
  const app = new Hono<Env>();
  const opts = { registryPublicMin: cfg.registryPublicMin, registryCellMin: cfg.registryCellMin };
  const statusOf = async () => new Map((await targetStatus(db).catch(() => [])).map((t) => [t.target_id, t]));
  const shape = async (d: DatasetRow, next: string | null, st: Awaited<ReturnType<typeof statusOf>>) =>
    publicDataset(d, await liveFacts(db, d, opts), opts, { next_update: MONTHLY_RUN.has(d.id) ? next : null, status: st.get(d.id) ?? null });
  const nextRun = async () => { const n = nextScheduled(new Date(), await monthlySettings(db)); return n ? n.toISOString() : null; };

  app.get('/', async (c) => {
    const next = await nextRun();
    const items = [];
    const st = await statusOf();
    for (const d of await datasetRows(db, { publicOnly: true })) items.push(await shape(d, next, st));
    c.header('Cache-Control', 'public, max-age=300');
    return c.json({ items, total: items.length });
  });

  // The completeness rule (owner, 24 Nov 2026): per table, each field with its class, its fill rate among the published
  // records (within its subset for a subset field) and whether the public sees it. Values are never returned.
  app.get('/:id/fields', async (c) => {
    const id = c.req.param('id');
    if (!/^[a-z0-9-]{1,60}$/.test(id)) return c.json({ error: 'not_found' }, 404);
    const d = (await datasetRows(db, { publicOnly: true })).find((x) => x.id === id);
    if (!d) return c.json({ error: 'not_found' }, 404);
    const tables = [];
    for (const s of fieldSpecs().filter((x) => x.dataset === id)) tables.push(publicSummary(await computeVisibility(db, s)));
    c.header('Cache-Control', 'public, max-age=300');
    return c.json({ dataset: id, tables });
  });

  app.get('/:id', async (c) => {
    const id = c.req.param('id');
    if (!/^[a-z0-9-]{1,60}$/.test(id)) return c.json({ error: 'not_found' }, 404);
    const d = (await datasetRows(db, { publicOnly: true })).find((x) => x.id === id);
    if (!d) return c.json({ error: 'not_found' }, 404);
    c.header('Cache-Control', 'public, max-age=300');
    return c.json(await shape(d, await nextRun(), await statusOf()));
  });

  return app;
}
