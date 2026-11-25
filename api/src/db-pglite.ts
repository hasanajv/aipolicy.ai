// Local development and tests: an embedded PostgreSQL (PGlite) so the API runs without a database server.
// DATABASE_URL=pglite://memory  (in-memory)   or   pglite://./.pgdata  (persisted to a folder)
//
// Development and tests ONLY: @electric-sql/pglite is a devDependency on purpose. The server image is built with
// `npm prune --omit=dev` (api/Dockerfile), so it has no PGlite and a server always runs on PostgreSQL.
//
// Transactions are real (BEGIN / COMMIT / ROLLBACK), so a failure inside `transaction()` leaves nothing behind, as it
// does on PostgreSQL. PGlite has one connection; to give the same isolation as a connection pool, work that is not
// part of the open transaction waits until it ends (AsyncLocalStorage tells the two apart). A transaction opened
// inside another becomes a savepoint.
//
// Extensions: pg_trgm and unaccent are loaded from PGlite's contrib bundle, so migrations can create them as on
// PostgreSQL/Supabase. Code must still work when they are absent (see migrations/041_test_foundation.sql).
import { AsyncLocalStorage } from 'node:async_hooks';
import type { PGlite } from '@electric-sql/pglite';
import type { Db } from './db.js';

/** The extension bundles every PGlite instance of the project is opened with. */
export async function pgliteExtensions() {
  const [{ pg_trgm }, { unaccent }] = await Promise.all([
    import('@electric-sql/pglite/contrib/pg_trgm'),
    import('@electric-sql/pglite/contrib/unaccent'),
  ]);
  return { pg_trgm, unaccent };
}

/** Opens a PGlite instance (memory or folder) with the project's extensions. */
export async function openPglite(target?: string): Promise<PGlite> {
  const { PGlite } = await import('@electric-sql/pglite').catch(() => {
    throw new Error('DATABASE_URL=pglite://… needs the development packages (run `npm install` in api/). A server runs on PostgreSQL: set DATABASE_URL=postgres://…');
  });
  return PGlite.create(target, { extensions: await pgliteExtensions() });
}

/** Wraps a PGlite instance in the project's Db interface, with real transactions. */
export function wrapPglite(pg: PGlite): Db {
  const ctx = new AsyncLocalStorage<number>();
  let active: { id: number; done: Promise<void> } | null = null;
  let seq = 0;
  // Outside the open transaction: wait until it has finished. The check and the statement must run in the same tick
  // (no await in between), otherwise a transaction could start in the gap and swallow the statement.
  const outside = () => !!active && ctx.getStore() !== active.id;
  const db: Db = {
    query: async (sql, params) => {
      while (outside()) await active!.done;
      return { rows: (await pg.query(sql, params as unknown[])).rows as never[] };
    },
    exec: async (sql) => {
      while (outside()) await active!.done;
      await pg.exec(sql);
    },
    transaction: async (fn) => {
      if (active && ctx.getStore() === active.id) {
        const sp = `aip_sp_${++seq}`;
        await pg.exec(`SAVEPOINT ${sp}`);
        try {
          const r = await fn(db);
          await pg.exec(`RELEASE SAVEPOINT ${sp}`);
          return r;
        } catch (e) {
          await pg.exec(`ROLLBACK TO SAVEPOINT ${sp}`).catch(() => {});
          throw e;
        }
      }
      while (outside()) await active!.done;
      let release!: () => void;
      const id = ++seq;
      active = { id, done: new Promise<void>((r) => { release = r; }) };   // claimed synchronously after the gate
      try {
        return await ctx.run(id, async () => {
          await pg.exec('BEGIN');   // called in the same tick as the claim above
          try {
            const r = await fn(db);
            await pg.exec('COMMIT');
            return r;
          } catch (e) {
            await pg.exec('ROLLBACK').catch(() => {});
            throw e;
          }
        });
      } finally {
        active = null;
        release();
      }
    },
    close: async () => { await pg.close(); },
  };
  return db;
}

export async function pgliteDb(url: string): Promise<Db> {
  const target = url.replace(/^pglite:\/\//, '');
  return wrapPglite(await openPglite(target === 'memory' ? undefined : target));
}
