// Local development only: an embedded PostgreSQL (PGlite) so the API runs without a database server.
// DATABASE_URL=pglite://memory  (in-memory)   or   pglite://./.pgdata  (persisted to a folder)
import type { Db } from './db.js';

export async function pgliteDb(url: string): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite');
  const target = url.replace(/^pglite:\/\//, '');
  const pg = new PGlite(target === 'memory' ? undefined : target);
  const db: Db = {
    query: async (sql, params) => ({ rows: (await pg.query(sql, params as unknown[])).rows as never[] }),
    exec: async (sql) => { await pg.exec(sql); },
    transaction: async (fn) => fn(db),
    close: async () => { await pg.close(); },
  };
  return db;
}
