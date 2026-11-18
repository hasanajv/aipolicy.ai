// Worker job "entities-sync" and CLI `npm run entities:sync` (M1.7): seeds and keeps the canonical entities in step with
// the dataset tables (modules/entities/sync.ts), with reconciliation counts; a mismatch fails the run. No network, no AI.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { syncEntities } from '../modules/entities/sync.js';

export const runEntitiesSync = (db: Db, by = 'entities-sync') => syncEntities(db, by);

// CLI: npm run entities:sync   (DATABASE_URL as for the API; prints the counts)
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const url = process.env.DATABASE_URL;
  if (!url) { console.error('DATABASE_URL is required'); process.exit(2); }
  const db = await openDb(url);
  await migrate(db);
  const r = await runEntitiesSync(db, 'cli');
  console.log(JSON.stringify(r, null, 1));
  await db.close();
}
