// Worker job "coverage" and CLI `npm run coverage:compute` (M4.11): the coverage matrix and the per-dataset population
// report from the real tables (modules/coverage/compute.ts; docs/COVERAGE.md). No network, no AI; nothing in the
// datasets is changed.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { computeCoverage } from '../modules/coverage/compute.js';

export const runCoverage = (db: Db, by = 'coverage') => computeCoverage(db, by);

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const url = process.env.DATABASE_URL;
  if (!url) { console.error('DATABASE_URL is required'); process.exit(2); }
  const db = await openDb(url);
  await migrate(db);
  console.log(JSON.stringify(await runCoverage(db, 'cli'), null, 1));
  await db.close();
}
