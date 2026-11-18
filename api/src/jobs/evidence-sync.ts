// Worker job "evidence-sync" and CLI `npm run evidence:sync` (M1.8): fills documents, passages and claims from the
// existing evidence tables (modules/evidence/sync.ts), with reconciliation counts; a mismatch fails the run. Reads stored
// texts under the storage root (HUB_STORAGE_DIR) for the quotation check; no network, no AI.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { syncEvidence } from '../modules/evidence/sync.js';

export const runEvidenceSync = (db: Db, by = 'evidence-sync', storageRoot?: string) => syncEvidence(db, by, { storageRoot });

// CLI: npm run evidence:sync   (DATABASE_URL as for the API; prints the counts)
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const url = process.env.DATABASE_URL;
  if (!url) { console.error('DATABASE_URL is required'); process.exit(2); }
  const db = await openDb(url);
  await migrate(db);
  const r = await runEvidenceSync(db, 'cli');
  console.log(JSON.stringify(r, null, 1));
  await db.close();
}
