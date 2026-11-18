// Worker job "search-sync" and CLI `npm run search:sync` (M2.12): brings the public search index (search_documents) in
// step with its sources — entity names (aliases) after entities-sync, and any drift the row triggers could not see —
// with reconciliation (documents = public rows per type). No network, no AI; only published, public records are indexed.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { syncSearch } from '../modules/search/sync.js';
import '../modules/datasets/index.js';   // the observatories (M3.0) register their record types

export const runSearchSync = (db: Db, by = 'search-sync') => syncSearch(db, by);

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const url = process.env.DATABASE_URL;
  if (!url) { console.error('DATABASE_URL is required'); process.exit(2); }
  const db = await openDb(url);
  await migrate(db);
  console.log(JSON.stringify(await runSearchSync(db, 'cli'), null, 1));
  await db.close();
}
