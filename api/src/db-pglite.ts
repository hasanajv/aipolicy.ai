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
//
// One owner per folder (technical backbone review of 1 Dec 2026, §2.7): PGlite is a single-process database, and two
// processes on one folder (`npm run dev` plus a command-line tool, two agents on one copy) corrupt it. Opening a folder
// therefore takes an exclusive lock file `<dir>/.aipolicy.lock`, created with 'wx' (fails if it exists) and holding the
// pid, host and start time. A lock whose process is alive is refused; a lock left by a dead process on this host is
// recovered; the lock is released on close and when the process exits. Copy a folder only while it is unlocked.
import { AsyncLocalStorage } from 'node:async_hooks';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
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

export const LOCK_FILE = '.aipolicy.lock';
export interface LockInfo { pid: number; host: string; started_at: string; argv?: string }
export class PgliteLockedError extends Error {
  readonly code = 'pglite_locked';
  constructor(public readonly dir: string, public readonly holder: LockInfo | null) {
    super(`The PGlite folder ${dir} is in use by another process (${holder ? `pid ${holder.pid} on ${holder.host}, since ${holder.started_at}` : 'unreadable lock file'}). `
      + 'PGlite allows one process per folder: stop that process, or work on a copy made while the folder is unlocked.');
  }
}
const held = new Set<string>();   // lock files held by this process (released on exit)
let exitHook = false;
const pidAlive = (pid: number) => {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === 'EPERM'; }
};
const readLock = (file: string): LockInfo | null => { try { return JSON.parse(fs.readFileSync(file, 'utf8')) as LockInfo; } catch { return null; } };

/**
 * Takes the folder's lock: creates `<dir>/.aipolicy.lock` with 'wx'. Refuses while the holder is alive (or on another
 * host, which cannot be checked); recovers a lock whose process on this host has died. Returns the release function.
 */
export function acquireFolderLock(dir: string): () => void {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(path.resolve(dir), LOCK_FILE);
  const me: LockInfo = { pid: process.pid, host: os.hostname(), started_at: new Date().toISOString(), argv: process.argv.slice(1, 3).join(' ').slice(0, 200) };
  for (let attempt = 0; ; attempt++) {
    try {
      const fd = fs.openSync(file, 'wx', 0o644);
      try { fs.writeFileSync(fd, JSON.stringify(me)); } finally { fs.closeSync(fd); }
      break;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST' || attempt > 2) throw e;
      const holder = readLock(file);
      // An unreadable lock may be one being written this instant: look again before treating it as stale.
      const stale = holder ? holder.host === me.host && !pidAlive(holder.pid) : attempt > 0 && (Date.now() - fs.statSync(file).mtimeMs > 5_000);
      if (!stale) throw new PgliteLockedError(dir, holder);
      const aside = `${file}.stale-${process.pid}-${Date.now()}`;
      try { fs.renameSync(file, aside); fs.unlinkSync(aside); } catch { /* another process recovered it first: try again */ }
    }
  }
  held.add(file);
  if (!exitHook) {
    exitHook = true;
    process.once('exit', () => { for (const f of held) { try { if (readLock(f)?.pid === process.pid) fs.unlinkSync(f); } catch { /* gone */ } } });
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    held.delete(file);
    try { if (readLock(file)?.pid === process.pid) fs.unlinkSync(file); } catch { /* already gone */ }
  };
}

/** Opens a PGlite instance (memory or folder) with the project's extensions. A folder is locked to this process. */
export async function openPglite(target?: string): Promise<PGlite> {
  const { PGlite } = await import('@electric-sql/pglite').catch(() => {
    throw new Error('DATABASE_URL=pglite://… needs the development packages (run `npm install` in api/). A server runs on PostgreSQL: set DATABASE_URL=postgres://…');
  });
  const folder = target && !target.startsWith('memory://') && !target.startsWith('idb://') ? target : null;
  const release = folder ? acquireFolderLock(folder) : () => {};
  let pg: PGlite;
  try { pg = await PGlite.create(target, { extensions: await pgliteExtensions() }); } catch (e) { release(); throw e; }
  const close = pg.close.bind(pg);
  (pg as { close: () => Promise<void> }).close = async () => { try { await close(); } finally { release(); } };
  return pg;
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
