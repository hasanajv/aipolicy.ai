// Worker job "review-sync" and CLI `npm run review:sync` (M1.12): mirrors every existing review queue into rev_tasks
// (modules/review/sync.ts), with reconciliation (mirrored open items = native open items). No network, no AI; nothing
// is decided here.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { syncReview } from '../modules/review/sync.js';
import '../modules/datasets/index.js';   // the observatories (M3.0) register their record types

export const runReviewSync = (db: Db, by = 'review-sync') => syncReview(db, by);

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const url = process.env.DATABASE_URL;
  if (!url) { console.error('DATABASE_URL is required'); process.exit(2); }
  const db = await openDb(url);
  await migrate(db);
  console.log(JSON.stringify(await runReviewSync(db, 'cli'), null, 1));
  await db.close();
}
