// M8.4 / M8.5 — the API's own infrastructure routes (docs/API.md), mounted by app.ts at /v1 before the dataset routes:
//
//   GET /v1/openapi.json                          the OpenAPI 3.1 description (routes/openapi.ts)
//   GET /v1/datasets/:id/snapshots                versioned snapshot metadata of a listed dataset (modules/api/snapshots.ts)
//   GET /v1/datasets/:id/snapshots/:version       the snapshot manifest, byte for byte as hashed
//   GET <dataset API>/dictionary.json             the data dictionary of each listed dataset (routes/dictionary.ts)
//
// Every answer is public and cacheable; nothing here reads an unpublished record. A dataset that is not listed
// (ds_datasets.public = false) or planned answers 404, as its own routes do.
import { Hono } from 'hono';
import type { Deps, Env } from '../app.js';
import { buildOpenApi } from './openapi.js';
import { DICTIONARY_DATASETS, dictionaryTables, dictionaryVersion } from './dictionary.js';
import { listSnapshots, snapshotDataset, snapshotManifest } from '../modules/api/snapshots.js';
import { licenceOf } from '../modules/publishing/datasets.js';

export function publicApiRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();
  let spec: string | null = null;

  app.get('/openapi.json', (c) => {
    spec ??= JSON.stringify(buildOpenApi(deps.cfg.publicApiUrl ?? undefined));
    c.header('Cache-Control', 'public, max-age=3600');
    c.header('Content-Type', 'application/json; charset=utf-8');
    return c.body(spec);
  });

  app.get('/datasets/:id/snapshots', async (c) => {
    const ds = await snapshotDataset(db, c.req.param('id'));
    if (!ds || !ds.public) return c.json({ error: 'not_found' }, 404);   // snapshots of a database not yet listed stay internal
    c.header('Cache-Control', 'public, max-age=300');
    const items = (await listSnapshots(db, ds.id)).map(({ created_by: _by, dataset: _d, ...s }) => ({ ...s, manifest_url: `/v1/datasets/${ds.id}/snapshots/${s.version}` }));
    return c.json({ dataset: ds.id, items });
  });
  app.get('/datasets/:id/snapshots/:version', async (c) => {
    const ds = await snapshotDataset(db, c.req.param('id'));
    const m = ds?.public ? await snapshotManifest(db, ds.id, c.req.param('version')) : null;
    if (!m) return c.json({ error: 'not_found' }, 404);
    c.header('Cache-Control', 'public, max-age=86400, immutable');
    c.header('Content-Type', 'application/json; charset=utf-8');
    c.header('X-Checksum-SHA256', m.checksum.replace(/^sha256:/, ''));
    return c.body(m.manifest);
  });

  for (const d of DICTIONARY_DATASETS) {
    app.get(`${d.api.replace(/^\/v1/, '')}/dictionary.json`, async (c) => {
      const ds = await snapshotDataset(db, d.dataset);
      if (!ds) return c.json({ error: 'not_found' }, 404);
      const tables = (await dictionaryTables(db, d.dataset, deps.cfg.registryCellMin))!;
      c.header('Cache-Control', 'public, max-age=3600');
      return c.json({ dataset: ds.id, name: ds.name, dictionary_version: dictionaryVersion(tables), licence: licenceOf(ds), methodology_url: ds.methodology_url, tables });
    });
  }
  return app;
}
