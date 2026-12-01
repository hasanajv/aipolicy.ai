// npm run verification:import [-- <folder>]   (default: data/verification/2026-12-01)
// Imports the independent verification verdicts of a folder (its manifest.json) into aip_verify_campaigns / aip_verdicts
// (migration 360). Idempotent; nothing is approved or published here.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { importVerdictFolder } from '../modules/verification/store.js';

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { loadConfig } = await import('../config.js');
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const apiDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const folder = path.resolve(process.argv[2] ?? path.join(apiDir, 'data/verification/2026-12-01'));
  const db = await openDb(loadConfig().databaseUrl);
  try {
    await migrate(db);
    console.log(JSON.stringify(await importVerdictFolder(db, folder, { by: 'verification:import', relativeTo: apiDir }), null, 1));
  } finally { await db.close(); }
}
