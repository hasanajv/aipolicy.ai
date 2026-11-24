// M8.5 — dataset snapshots in the admin (docs/API.md §6), mounted at /admin/api/datasets/snapshots (area 'datasets':
// read = datasets:view, taking a snapshot = datasets:edit; the existing /datasets row of ROUTE_CAPABILITIES).
//
//   GET  /datasets/snapshots            every snapshot (newest first) and the datasets that can have one
//   POST /datasets/snapshots            { dataset } → takes a snapshot of the published records (or returns the latest
//                                       when nothing changed). Snapshots are permanent; written to the activity log.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { SnapshotError, listSnapshots, takeSnapshot } from '../modules/api/snapshots.js';
import { dictionaryTables, dictionaryVersion } from '../routes/dictionary.js';

/** A snapshot of one dataset, with the current dictionary version (also used by the CLI). */
export async function snapshotNow(deps: Pick<Deps, 'db' | 'cfg'>, dataset: string, by: string) {
  const tables = await dictionaryTables(deps.db, dataset, deps.cfg.registryCellMin);
  return takeSnapshot(deps.db, dataset, { by, dictionaryVersion: tables ? dictionaryVersion(tables) : null,
    counts: { registryPublicMin: deps.cfg.registryPublicMin, registryCellMin: deps.cfg.registryCellMin } });
}

export function snapshotsAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  app.get('/', async (c) => {
    const datasets = (await db.query<{ id: string; name: string }>(`SELECT id, name FROM ds_datasets WHERE public AND status <> 'planned' AND kind <> 'publication' ORDER BY position, id`)).rows;
    return c.json({ datasets, items: await listSnapshots(db) });
  });
  app.post('/', async (c) => {
    const b = z.object({ dataset: z.string().regex(/^[a-z-]{2,60}$/) }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    try {
      const r = await snapshotNow(deps, b.data.dataset, c.get('staff').name);
      if (r.created) await audit(deps, c.get('staff'), 'dataset.snapshot', b.data.dataset, { version: r.snapshot.version, checksum: r.snapshot.checksum });
      return c.json(r, r.created ? 201 : 200);
    } catch (e) {
      if (e instanceof SnapshotError) return c.json({ error: e.code }, e.status);
      throw e;
    }
  });
  return app;
}
