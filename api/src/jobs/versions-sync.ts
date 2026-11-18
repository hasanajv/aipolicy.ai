// Worker job "versions-sync" and CLI `npm run versions:sync` (M1.11): writes version 1 of every record that has none
// (the backfill), records changes made by a write path without a version hook as "unattributed", and reconciles
// (modules/publishing/versions.ts). No network, no AI.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { syncVersions } from '../modules/publishing/versions.js';
import '../modules/datasets/index.js';   // the observatories (M3.0) register their record types

export const runVersionsSync = (db: Db, by = 'versions-sync') => syncVersions(db, by);

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const url = process.env.DATABASE_URL;
  if (!url) { console.error('DATABASE_URL is required'); process.exit(2); }
  const db = await openDb(url);
  await migrate(db);
  console.log(JSON.stringify(await runVersionsSync(db, 'cli'), null, 1));
  await db.close();
}
