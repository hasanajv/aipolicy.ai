// One way to open the database for every entry point (API, worker, command-line tools):
// PostgreSQL normally, or the embedded PGlite for local development (DATABASE_URL=pglite://…).
import type { Db } from './db.js';
import { pgDb } from './db.js';

export async function openDb(url: string): Promise<Db> {
  return url.startsWith('pglite') ? (await import('./db-pglite.js')).pgliteDb(url) : pgDb(url);
}
