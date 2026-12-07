// CLI `npm run datasets:snapshot [-- <dataset id> …]` (M8.5; docs/API.md §6): takes a versioned snapshot of each listed
// dataset (all of them without arguments). A dataset whose published records did not change since its latest snapshot
// gets no new version. Read-only on the datasets; writes ds_snapshots only.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { snapshotNow } from '../admin/snapshots.js';
import { SNAPSHOT_BEFORE_LISTING } from '../modules/api/snapshots.js';

export async function snapshotAll(db: Db, cfg: { registryPublicMin: number; registryCellMin: number }, ids: string[] = [], by = 'cli') {
  const all = ids.length ? ids : (await db.query<{ id: string }>(`SELECT id FROM ds_datasets WHERE (public OR (id = ANY($1::text[]) AND status = 'in_development')) AND status <> 'planned' AND kind <> 'publication' ORDER BY position, id`, [SNAPSHOT_BEFORE_LISTING])).rows.map((r) => r.id);
  const out = [];
  for (const id of all) { const r = await snapshotNow({ db, cfg: cfg as never }, id, by); out.push({ dataset: id, version: r.snapshot.version, created: r.created, checksum: r.snapshot.checksum }); }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const url = process.env.DATABASE_URL;
  if (!url) { console.error('DATABASE_URL is required'); process.exit(2); }
  const db = await openDb(url);
  await migrate(db);
  const cfg = { registryPublicMin: Number(process.env.REGISTRY_PUBLIC_MIN ?? 50), registryCellMin: Number(process.env.REGISTRY_CELL_MIN ?? 10) };
  console.log(JSON.stringify(await snapshotAll(db, cfg, process.argv.slice(2)), null, 1));
  await db.close();
}
