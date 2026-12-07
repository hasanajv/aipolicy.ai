// Computes a draft edition of the aipolicy AI Accountability Index from the published records (no publication).
//   npm run accountability-index:compute [-- --json]
// Prints the counts (and, with --json, the coverage per jurisdiction and pillar). The owner publishes in Research → Index.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const { computeEdition } = await import('../modules/accountability-index/edition.js');
  const { adminView } = await import('../admin/accountability-index.js');
  const url = process.env.DATABASE_URL;
  if (!url) { console.error('DATABASE_URL is required'); process.exit(2); }
  const db = await openDb(url);
  await migrate(db);
  const e = await computeEdition(db, { by: 'accountability-index:compute' });
  const v = adminView(e);
  console.log(JSON.stringify(process.argv.includes('--json') ? v : { id: v.id, edition: v.edition, version: v.version, summary: v.summary, changes: v.changes.length, sources_not_used: v.sources_not_used.length }, null, 1));
  await db.close();
}
