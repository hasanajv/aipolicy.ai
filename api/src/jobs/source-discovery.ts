// Worker job "source-discovery" and CLI `npm run sources:discover` (M4.10): the unified, deterministic source discovery
// (modules/discovery/run.ts; docs/SOURCE-REGISTRY.md §10). Suggestions only: nothing is registered, switched on or
// trusted. No AI. `--offline` skips the network steps (robots.txt and home-page probes, open-data catalogue searches).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import type { Fetcher } from '../core/http.js';
import { runDiscovery } from '../modules/discovery/run.js';

export const runSourceDiscovery = (db: Db, o: { fetcher?: Fetcher | null; network?: boolean; by?: string } = {}) => runDiscovery(db, o);

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const url = process.env.DATABASE_URL;
  if (!url) { console.error('DATABASE_URL is required'); process.exit(2); }
  const db = await openDb(url);
  await migrate(db);
  console.log(JSON.stringify(await runSourceDiscovery(db, { network: !process.argv.includes('--offline'), by: 'cli' }), null, 1));
  await db.close();
}
