import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from './db.js';
import { seedCountries } from './countries.js';
import { seedIntel } from './intel/taxonomy.js';
import { grantRuntimeRole, runtimeRoleFromEnv } from './db-roles.js';
import { seedAndVerifyTargets, seedTargets } from './modules/targets/seed.js';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../migrations');

// ---------------------------------------------------------------- the freeze rule (docs/architecture/MIGRATIONS.md)
// A migration is frozen once merged; a correction is a new file. schema_migrations keeps the sha256 of each applied file
// (normalised: line endings and trailing whitespace at the end do not count). Rows applied before checksums existed are
// BASELINED with the file as it stands the first time this code runs (baseline = true). Then:
//   * a file that differs from its applied checksum stops a production start (NODE_ENV=production or MIGRATIONS_STRICT=1);
//     elsewhere it is a warning, fixed after review with `npm run migrate -- --rebaseline <file>` (typed confirmation and
//     an audit row);
//   * a pending file numbered below the highest applied one is refused (the apply order would differ between a fresh and
//     an upgraded database), unless it is listed in ALLOW_OUT_OF_ORDER (environment, comma-separated) or in
//     migrations/manifest.json "allow_out_of_order".
export const MIGRATIONS_DIR = dir;
export const normaliseMigration = (text: string) => text.replace(/\r\n?/g, '\n').replace(/\s+$/, '') + '\n';
export const migrationChecksum = (text: string) => crypto.createHash('sha256').update(normaliseMigration(text), 'utf8').digest('hex');
export const migrationNumber = (file: string) => { const m = /^(\d+)_/.exec(file); return m ? Number(m[1]) : NaN; };
export const migrationFiles = (folder = dir) => fs.readdirSync(folder).filter((f) => f.endsWith('.sql')).sort();
export class MigrationGuardError extends Error {
  constructor(public readonly code: 'checksum_mismatch' | 'out_of_order', message: string, public readonly files: string[]) { super(message); }
}
function allowedOutOfOrder(env: NodeJS.ProcessEnv): Set<string> {
  const out = new Set((env.ALLOW_OUT_OF_ORDER ?? '').split(',').map((x) => x.trim()).filter(Boolean));
  try { for (const f of (JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')).allow_out_of_order ?? []) as string[]) out.add(f); } catch { /* no manifest */ }
  return out;
}
const strictMode = (env: NodeJS.ProcessEnv) => env.NODE_ENV === 'production' || env.MIGRATIONS_STRICT === '1';
const SCHEMA_MIGRATIONS_DDL = `CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
  ALTER TABLE schema_migrations ADD COLUMN IF NOT EXISTS checksum text;
  ALTER TABLE schema_migrations ADD COLUMN IF NOT EXISTS baseline boolean NOT NULL DEFAULT false;
  ALTER TABLE schema_migrations ADD COLUMN IF NOT EXISTS applied_by_release text;
  CREATE TABLE IF NOT EXISTS schema_migration_events (
    id bigserial PRIMARY KEY, version text NOT NULL, action text NOT NULL CHECK (action IN ('baseline','rebaseline')),
    old_checksum text, new_checksum text NOT NULL, by_name text NOT NULL, reason text, at timestamptz NOT NULL DEFAULT now());`;

/** What the guard found: applied files whose text changed, and pending files below the highest applied number. */
export async function migrationStatus(db: Pick<Db, 'query'>, env: NodeJS.ProcessEnv = process.env) {
  const rows = (await db.query<{ version: string; checksum: string | null }>(`SELECT version, checksum FROM schema_migrations`)).rows;
  const files = migrationFiles();
  const applied = new Map(rows.map((r) => [r.version, r.checksum]));
  const checksumMismatch = files.filter((f) => applied.has(f) && applied.get(f) && applied.get(f) !== migrationChecksum(fs.readFileSync(path.join(dir, f), 'utf8')));
  const maxApplied = Math.max(-1, ...rows.map((r) => migrationNumber(r.version)).filter((n) => !Number.isNaN(n)));
  const allow = allowedOutOfOrder(env);
  const outOfOrder = files.filter((f) => !applied.has(f) && migrationNumber(f) < maxApplied && !allow.has(f));
  return { checksum_mismatch: checksumMismatch, out_of_order: outOfOrder, max_applied: maxApplied < 0 ? null : maxApplied };
}
let warned = false;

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
  if (!runtimeRole) return migrateOn(db, null, env);
  const { openDb } = await import('./open-db.js');
  const owner = await openDb(env.MIGRATION_DATABASE_URL!.trim());
  try { return await migrateOn(owner, runtimeRole, env); } finally { await owner.close(); }
}

async function migrateOn(db: Db, runtimeRole: string | null, env: NodeJS.ProcessEnv): Promise<string[]> {
  const applied = await db.transaction(async (tx) => {
    await tx.query('SELECT pg_advisory_xact_lock($1)', [MIGRATION_LOCK]);
    await tx.exec(SCHEMA_MIGRATIONS_DDL);
    // Baseline: rows applied before checksums existed take the file as it stands now (once, recorded as an event).
    const unbased = (await tx.query<{ version: string }>(`SELECT version FROM schema_migrations WHERE checksum IS NULL`)).rows;
    for (const { version } of unbased) {
      const f = path.join(dir, version);
      if (!fs.existsSync(f)) continue;
      const sum = migrationChecksum(fs.readFileSync(f, 'utf8'));
      await tx.query(`UPDATE schema_migrations SET checksum = $2, baseline = true WHERE version = $1`, [version, sum]);
      await tx.query(`INSERT INTO schema_migration_events (version, action, new_checksum, by_name, reason) VALUES ($1, 'baseline', $2, 'migrate', 'checksum recorded for a migration applied before checksums existed')`, [version, sum]);
    }
    const st = await migrationStatus(tx, env);
    if (st.checksum_mismatch.length) {
      const msg = `Applied migration file(s) changed after they were applied: ${st.checksum_mismatch.join(', ')}. A migration is frozen once applied; put the correction in a new file. `
        + 'After review, `npm run migrate -- --rebaseline <file>` records the new text (docs/architecture/MIGRATIONS.md).';
      if (strictMode(env)) throw new MigrationGuardError('checksum_mismatch', msg, st.checksum_mismatch);
      if (!warned && env.MIGRATIONS_QUIET !== '1') { warned = true; console.warn(`[migrate] WARNING: ${msg}`); }
    }
    if (st.out_of_order.length) {
      throw new MigrationGuardError('out_of_order', `Pending migration file(s) numbered below the highest applied one (${st.max_applied}): ${st.out_of_order.join(', ')}. `
        + 'A fresh database would apply them in another order. Renumber them above the highest number (max+1), or list them in ALLOW_OUT_OF_ORDER after checking the order does not matter.', st.out_of_order);
    }
    const done = new Set((await tx.query<{ version: string }>('SELECT version FROM schema_migrations')).rows.map((r) => r.version));
    const files: string[] = [];
    let targetsSeeded = false;
    const release = env.AIPOLICY_RELEASE ?? env.GIT_SHA ?? null;
    for (const file of migrationFiles()) {
      if (done.has(file)) continue;
      const text = fs.readFileSync(path.join(dir, file), 'utf8');
      await tx.exec(text);
      await tx.query('INSERT INTO schema_migrations (version, checksum, applied_by_release) VALUES ($1, $2, $3)', [file, migrationChecksum(text), release]);
      files.push(file);
      // Later migrations reference aip_targets (foreign keys, triggers): seed it as soon as it exists (again at the end).
      if (!targetsSeeded && (await tx.query<{ t: string | null }>(`SELECT to_regclass('aip_targets')::text AS t`)).rows[0]?.t) { await seedTargets(tx); targetsSeeded = true; }
    }
    await seedCountries(tx); // reference data, idempotent
    await seedIntel(tx);
    await seedAndVerifyTargets(tx, env);   // the Target Registry (modules/targets/registry.ts), verified against ds_datasets
    await lockPublicApi(tx);
    if (runtimeRole) await grantRuntimeRole(tx, runtimeRole);   // after lockPublicApi: its RLS switch needs the runtime role's policy
    return files;
  });
  return applied;
}

/** M8.3 (/v1/ready): migration files in the folder that the database has not applied yet (names only, never shown publicly). */
export async function pendingMigrations(db: Db): Promise<string[]> {
  const done = new Set((await db.query<{ version: string }>('SELECT version FROM schema_migrations')).rows.map((r) => r.version));
  return migrationFiles().filter((f) => !done.has(f));
}

/**
 * Records the current text of an applied migration as its checksum, after a person has reviewed the change. Needs the
 * file name typed again as confirmation; writes a schema_migration_events row and an activity-log (admin_audit) row.
 */
export async function rebaseline(db: Db, file: string, o: { typed: string; by: string; reason?: string | null }) {
  if (o.typed.trim() !== `rebaseline ${file}`) throw new Error(`Confirmation did not match: type exactly "rebaseline ${file}".`);
  const p = path.join(dir, path.basename(file));
  if (!fs.existsSync(p)) throw new Error(`No migration file ${file}.`);
  return db.transaction(async (tx) => {
    await tx.exec(SCHEMA_MIGRATIONS_DDL);
    const cur = (await tx.query<{ checksum: string | null }>(`SELECT checksum FROM schema_migrations WHERE version = $1`, [file])).rows[0];
    if (!cur) throw new Error(`${file} has not been applied to this database: nothing to rebaseline.`);
    const sum = migrationChecksum(fs.readFileSync(p, 'utf8'));
    if (cur.checksum === sum) return { file, changed: false, checksum: sum };
    await tx.query(`UPDATE schema_migrations SET checksum = $2, baseline = true WHERE version = $1`, [file, sum]);
    await tx.query(`INSERT INTO schema_migration_events (version, action, old_checksum, new_checksum, by_name, reason) VALUES ($1, 'rebaseline', $2, $3, $4, $5)`,
      [file, cur.checksum, sum, o.by, o.reason ?? null]);
    const audited = (await tx.query<{ t: string | null }>(`SELECT to_regclass('admin_audit')::text AS t`)).rows[0]?.t;
    if (audited) await tx.query(`INSERT INTO admin_audit (actor_id, actor_name, action, target, detail) VALUES (NULL, $1, 'Migration rebaselined', $2, $3::jsonb)`,
      [o.by, file, JSON.stringify({ old_checksum: cur.checksum, new_checksum: sum, reason: o.reason ?? null })]);
    return { file, changed: true, checksum: sum, old_checksum: cur.checksum };
  });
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
  const i = process.argv.indexOf('--rebaseline');
  if (i > 0) {
    // npm run migrate -- --rebaseline <file> [--reason "…"]: asks for the typed confirmation on the terminal.
    const file = process.argv[i + 1] ?? '';
    const r = process.argv.indexOf('--reason');
    const { createInterface } = await import('node:readline/promises');
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const typed = await rl.question(`This records the CURRENT text of ${file} as applied. Type "rebaseline ${file}" to confirm: `);
    rl.close();
    try { console.log(JSON.stringify(await rebaseline(db, file, { typed, by: process.env.USER ? `cli:${process.env.USER}` : 'cli', reason: r > 0 ? process.argv[r + 1] : null }))); }
    catch (e) { console.error((e as Error).message); process.exitCode = 2; }
    await db.close();
  } else {
    const applied = await migrate(db);
    console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Database is up to date.');
    await db.close();
  }
}
