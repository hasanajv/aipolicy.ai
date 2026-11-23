// Worker job "relationships" (daily) and CLI `npm run relationships:run` (M5.1, M2.8; docs/INTELLIGENCE.md §9): the
// relationship proposal rules (no AI; proposals only, a person decides) and the canonical Register systems recomputed
// from the confirmed SAME_SYSTEM links (entries are never edited). No network.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { runRelationshipRules } from '../modules/relationships/rules.js';
import { runCanonicalSync } from '../modules/relationships/canonical.js';

export async function runRelationshipsJob(db: Db, by = 'relationships') {
  const rules = await runRelationshipRules(db);
  const systems = await runCanonicalSync(db, by);
  return { rules, systems };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const url = process.env.DATABASE_URL;
  if (!url) { console.error('DATABASE_URL is required'); process.exit(2); }
  const db = await openDb(url);
  await migrate(db);
  console.log(JSON.stringify(await runRelationshipsJob(db, 'cli'), null, 1));
  await db.close();
}
