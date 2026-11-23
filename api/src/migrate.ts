import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from './db.js';
import { seedCountries } from './countries.js';
import { seedIntel } from './intel/taxonomy.js';
import { grantRuntimeRole, runtimeRoleFromEnv } from './db-roles.js';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../migrations');

// The API and the worker both migrate at start-up. One transaction holding a database-wide lock makes the second
// wait until the first has finished (and then find nothing left to do); a failed migration leaves no half-applied state.
const MIGRATION_LOCK = 774201;
/**
 * Applies the pending migrations. With MIGRATION_DATABASE_URL set (a separate least-privilege runtime role, db-roles.ts),
 * they run through THAT connection, as the owner of the tables, whatever connection `db` is (the API, the worker and
 * every command-line tool keep calling migrate(db) with their runtime connection), and the runtime role's grants are
 * brought up to date in the same transaction. Without it (one role; tests, PGlite, older servers) they run on `db`.
 */
export async function migrate(db: Db, env: NodeJS.ProcessEnv = process.env): Promise<string[]> {
  const runtimeRole = runtimeRoleFromEnv(env);
  if (!runtimeRole) return migrateOn(db, null);
  const { openDb } = await import('./open-db.js');
  const owner = await openDb(env.MIGRATION_DATABASE_URL!.trim());
  try { return await migrateOn(owner, runtimeRole); } finally { await owner.close(); }
}

async function migrateOn(db: Db, runtimeRole: string | null): Promise<string[]> {
  const applied = await db.transaction(async (tx) => {
    await tx.query('SELECT pg_advisory_xact_lock($1)', [MIGRATION_LOCK]);
    await tx.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    const done = new Set((await tx.query<{ version: string }>('SELECT version FROM schema_migrations')).rows.map((r) => r.version));
    const files: string[] = [];
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
      if (done.has(file)) continue;
      await tx.exec(fs.readFileSync(path.join(dir, file), 'utf8'));
      await tx.query('INSERT INTO schema_migrations (version) VALUES ($1)', [file]);
      files.push(file);
    }
    await seedCountries(tx); // reference data, idempotent
    await seedIntel(tx);
    await lockPublicApi(tx);
    if (runtimeRole) await grantRuntimeRole(tx, runtimeRole);   // after lockPublicApi: its RLS switch needs the runtime role's policy
    return files;
  });
  return applied;
}

/** M8.3 (/v1/ready): migration files in the folder that the database has not applied yet (names only, never shown publicly). */
export async function pendingMigrations(db: Db): Promise<string[]> {
  const done = new Set((await db.query<{ version: string }>('SELECT version FROM schema_migrations')).rows.map((r) => r.version));
  return fs.readdirSync(dir).filter((f) => f.endsWith('.sql') && !done.has(f)).sort();
}

/**
 * Supabase (and similar hosts) publish every table in the public schema through an automatic web API for their
 * built-in "anon" and "authenticated" roles. aipolicy never uses that API: all access goes through this server.
 * So on such databases every table gets row-level security with no policies, and those roles lose all rights
 * (now and for tables created later). The owner of the tables is unaffected; a separate runtime role (db-roles.ts)
 * gets its own policy right after.
 * Elsewhere (plain PostgreSQL, PGlite) the roles do not exist and nothing happens. Runs after every migration.
 */
export async function lockPublicApi(db: Db): Promise<number> {
  const roles = (await db.query<{ rolname: string }>(`SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated')`)).rows.map((r) => r.rolname);
  if (!roles.length) return 0;
  const who = roles.map((r) => `"${r}"`).join(', ');
  const tables = (await db.query<{ t: string }>(`SELECT c.relname AS t FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity AND pg_get_userbyid(c.relowner) = current_user`)).rows;
  for (const { t } of tables) await db.exec(`ALTER TABLE public."${t.replace(/"/g, '""')}" ENABLE ROW LEVEL SECURITY`);
  await db.exec(`REVOKE ALL ON ALL TABLES IN SCHEMA public FROM ${who};
    REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM ${who};
    REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM ${who};
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM ${who};
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM ${who};
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM ${who};`);
  return tables.length;
}

// CLI: npm run migrate
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { loadConfig } = await import('./config.js');
  const { openDb } = await import('./open-db.js');
  const db = await openDb(loadConfig().databaseUrl);
  const applied = await migrate(db);
  console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Database is up to date.');
  await db.close();
}
