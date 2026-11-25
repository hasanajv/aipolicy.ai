// Command line of the initial collections of the observatories (jobs/initial-collections-2026-11.ts), for a new server:
//   deploy/first-data.sh step 6  ·  node dist/jobs/initial-collections-cli.js  ·  npm run observatories:publish-initial
// Imports the candidates the independent source check of 24 November 2026 judged, applies its verdicts (publishes what
// passed by the owner's decision of that day, holds the rest) and brings the review list, the coverage matrix, the
// search index and the dataset snapshots in step. Idempotent: a second run changes nothing. No AI, no network.
// A file of its own, so that nothing imports it: the job module is imported by the admin routes, and a command line
// at its end would wait for itself.
import { openDb } from '../open-db.js';
import { migrate } from '../migrate.js';
import { importCandidateSnapshot, publishInitialCollections } from './initial-collections-2026-11.js';
import { syncReview } from '../modules/review/sync.js';
import { syncSearch } from '../modules/search/sync.js';
import { snapshotAll } from './dataset-snapshots.js';
import { runCoverage } from './coverage.js';

const url = process.env.DATABASE_URL;
if (!url) { console.error('DATABASE_URL is required'); process.exit(2); }
const db = await openDb(url);
try {
  await migrate(db);
  const BY = 'initial collections 2026-11-24';
  const imported = await importCandidateSnapshot(db);
  console.log(`Observatories: ${imported.records} candidates in the snapshot (${imported.created} new), ${imported.observations} new Governance observations.`);
  const out = await publishInitialCollections(db);
  for (const o of out.observatories) console.log(`  ${o.dataset.padEnd(26)} ${o.published.length} published now, ${o.already} already decided, ${o.held.length} held for a re-check, ${o.blocked.length} refused by the checklist`);
  console.log(`  ${'governance-implementation'.padEnd(26)} ${out.governance.indicators.approved.length} indicators approved now, ${out.governance.observations.published.length} observations published now, ${out.governance.observations.held.length} held`);
  await syncReview(db, BY);
  await runCoverage(db, BY);
  await syncSearch(db, BY);
  await snapshotAll(db, { registryPublicMin: Number(process.env.REGISTRY_PUBLIC_MIN ?? 50), registryCellMin: Number(process.env.REGISTRY_CELL_MIN ?? 10) }, [], BY);
  console.log('  Review list, coverage, search index and dataset snapshots are in step.');
} finally { await db.close(); }
