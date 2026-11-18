// Worker job "verification-sync" and CLI `npm run verification:sync` (M1.9): derives the record-level verification
// dimensions of every published record (modules/evidence/verification.ts) from the datasets' own labels and the claims
// of ev_claims, with reconciliation counts; a mismatch fails the run. No network, no AI. Runs after evidence-sync.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { syncVerification } from '../modules/evidence/verification.js';

export const runVerificationSync = (db: Db, by = 'verification-sync') => syncVerification(db, by);

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const url = process.env.DATABASE_URL;
  if (!url) { console.error('DATABASE_URL is required'); process.exit(2); }
  const db = await openDb(url);
  await migrate(db);
  console.log(JSON.stringify(await runVerificationSync(db, 'cli'), null, 1));
  await db.close();
}
