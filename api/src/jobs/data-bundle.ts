// The data baseline: everything the previews show, carried to a fresh, empty server in one step (Monday prompt of
// 7 Dec 2026, Phase 5 step 3a; docs/HOW-MONTHLY-UPDATES-WORK.md, deploy/first-data.sh).
//
//   npm run data:bundle -- export <dir>      write every data table of DATABASE_URL into <dir> (one gzipped JSON-lines file
//                                            per table + manifest.json with row counts and SHA-256 of each file)
//   npm run data:bundle -- load <dir>        load <dir> into a freshly MIGRATED database (MIGRATION_DATABASE_URL, else
//                                            DATABASE_URL); safe to run again: a second run changes nothing
//   npm run data:bundle -- counts <dir>      compare the row count of every bundled table with the database: a table of
//                                            dataset · bundle · database · same?; exit code 1 on any difference
//
// What a baseline holds: the rows of every table, as they are, with their states (published, awaiting review, held,
// in review, dropped), versions, snapshots, history, time-series points, links, review tasks and the correction trail.
// What it never holds (the server's own, personal or secret; listed in the manifest with the reason): staff accounts
// (only the system account "aipolicy first release — AI-checked", which has no password and cannot sign in, because the
// first-release approvals name it), sessions, recovery codes, API keys, the configuration centre's stored secrets,
// rate-limit and usage counters, migration bookkeeping (the server's own migrations write it), and the crawl and job
// queues (the server's worker plans its own). Nothing is fetched from the web, no AI is called, nothing is e-mailed.
//
// How the load works: one transaction. The database's own triggers (version writers, append-only guards, foreign-key
// checks) are paused for this transaction only (session_replication_role = replica; the database owner of the standard
// server is allowed this), because the rows already carry what those triggers would write: history rows are loaded as
// they are, not written a second time. A table that is still empty gets its rows; a table that the migrations seeded
// (settings, countries, vocabularies) is brought to the baseline's values row by row (same key → the baseline's values;
// nothing is deleted). Then every foreign key is checked (no row may point at a missing row; otherwise the whole load is
// undone), the id counters are moved past the loaded ids, and the counts are compared with the manifest.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { openDb } from '../open-db.js';

export const BUNDLE_FORMAT = 'aipolicy-data-baseline/1';

/** Tables never carried, with the reason (the manifest lists them). */
export const EXCLUDED: Record<string, string> = {
  staff_sessions: 'sign-in sessions (personal, the server\'s own)',
  staff_recovery_codes: 'two-step recovery codes (secret)',
  api_keys: 'API keys (secret)',
  cfg_values: 'configuration centre values, may hold encrypted secrets (set on each server)',
  cfg_history: 'history of the configuration centre values (as above)',
  rate_limits: 'rate-limit counters of the preview server',
  api_usage_daily: 'usage counters of the preview server',
  schema_migrations: 'migration bookkeeping (each server\'s own migrations write it)',
  schema_migration_events: 'migration bookkeeping (as above)',
  job_runs: 'run history of the preview server\'s jobs',
  intel_jobs: 'crawl queue of the preview server (the new server\'s worker plans its own; nothing is fetched by a load)',
};
/** Tables carried only in part (the rest is personal or the server's own). */
export const PARTIAL: Record<string, { where: string; why: string }> = {
  staff_users: { where: `account_kind = 'ai_check'`, why: 'only the system account named by the first-release approvals (no password, cannot sign in); people\'s accounts are created on each server' },
};

type Col = { name: string; type: string };
type TableInfo = { name: string; cols: Col[]; pk: string[] };
type ManifestTable = { table: string; file: string; rows: number; sha256: string; columns: string[]; where?: string };
export type Manifest = {
  format: string; created_at: string; source: string; migrations: { count: number; last: string };
  tables: ManifestTable[]; excluded: { table: string; why: string }[]; partial: { table: string; where: string; why: string }[];
};

const q = (id: string) => `"${id.replace(/"/g, '""')}"`;
/** A table name as stored in the manifest ("obs_records", or "archive.obs_records_backup_355") → quoted SQL name. */
const qt = (name: string) => name.split('.').map(q).join('.');
/** The schemas carried: the platform's tables and the archive of earlier migrations' backups (migration 356). */
const SCHEMAS = ['public', 'archive'];

async function tables(db: Db): Promise<TableInfo[]> {
  const names = (await db.query<{ t: string }>(`SELECT CASE WHEN n.nspname = 'public' THEN c.relname ELSE n.nspname || '.' || c.relname END AS t
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = ANY($1::text[]) AND c.relkind IN ('r','p') AND NOT c.relispartition ORDER BY n.nspname <> 'public', 1`, [SCHEMAS])).rows.map((r) => r.t);
  const out: TableInfo[] = [];
  for (const name of names) {
    const cols = (await db.query<Col>(`SELECT a.attname AS name, format_type(a.atttypid, a.atttypmod) AS type FROM pg_attribute a
      WHERE a.attrelid = $1::regclass AND a.attnum > 0 AND NOT a.attisdropped AND a.attgenerated = '' ORDER BY a.attnum`, [qt(name)])).rows;
    const pk = (await db.query<{ c: string }>(`SELECT a.attname AS c FROM pg_index i JOIN LATERAL unnest(i.indkey) WITH ORDINALITY k(attnum, ord) ON true
      JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k.attnum WHERE i.indrelid = $1::regclass AND i.indisprimary ORDER BY k.ord`, [qt(name)])).rows.map((r) => r.c);
    out.push({ name, cols, pk });
  }
  return out;
}

async function migrationsOf(db: Db) {
  const r = (await db.query<{ n: number; last: string | null }>(`SELECT count(*)::int AS n, max(version)::text AS last FROM schema_migrations`)).rows[0]!;
  return { count: r.n, last: r.last ?? '' };
}

const sha = (buf: Buffer) => crypto.createHash('sha256').update(buf).digest('hex');

export async function exportBundle(db: Db, dir: string, source = 'preview database'): Promise<Manifest> {
  fs.mkdirSync(dir, { recursive: true });
  const list: ManifestTable[] = [];
  for (const t of await tables(db)) {
    if (EXCLUDED[t.name]) continue;
    const where = PARTIAL[t.name]?.where;
    const n = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${qt(t.name)}${where ? ` WHERE ${where}` : ''}`)).rows[0]!.n;
    if (!n) continue;
    const order = t.pk.length ? t.pk.map(q).join(', ') : 'ctid';
    const cols = t.cols.map((c) => q(c.name)).join(', ');
    const lines: string[] = [];
    for (let off = 0; off < n; off += 5000) {
      const rows = (await db.query<{ j: string }>(`SELECT row_to_json(x)::text AS j FROM (SELECT ${cols} FROM ${qt(t.name)}${where ? ` WHERE ${where}` : ''}
        ORDER BY ${order} LIMIT 5000 OFFSET ${off}) x`)).rows;
      for (const r of rows) lines.push(r.j);
    }
    const gz = zlib.gzipSync(Buffer.from(lines.join('\n') + '\n', 'utf8'), { level: 9 });
    const file = `${t.name}.jsonl.gz`;
    fs.writeFileSync(path.join(dir, file), gz);
    list.push({ table: t.name, file, rows: lines.length, sha256: sha(gz), columns: t.cols.map((c) => c.name), ...(where ? { where } : {}) });
  }
  const manifest: Manifest = {
    format: BUNDLE_FORMAT, created_at: new Date().toISOString(), source, migrations: await migrationsOf(db), tables: list,
    excluded: Object.entries(EXCLUDED).map(([table, why]) => ({ table, why })),
    partial: Object.entries(PARTIAL).map(([table, p]) => ({ table, ...p })),
  };
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 1) + '\n');
  return manifest;
}

export function readManifest(dir: string): Manifest {
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')) as Manifest;
  if (m.format !== BUNDLE_FORMAT) throw new Error(`${dir}: not a data baseline (format ${m.format})`);
  return m;
}

/** The rows as their JSON text, never parsed in JavaScript: numbers keep their exact digits (10.00 stays 10.00, large
 *  integers stay exact) and the database reads each value back with its own type. */
function readRows(dir: string, t: ManifestTable): string[] {
  const buf = fs.readFileSync(path.join(dir, t.file));
  if (sha(buf) !== t.sha256) throw new Error(`${t.file}: the file does not match its SHA-256 in manifest.json (changed or damaged)`);
  const text = zlib.gunzipSync(buf).toString('utf8');
  const rows = text.split('\n').filter(Boolean);
  if (rows.length !== t.rows) throw new Error(`${t.file}: ${rows.length} rows, the manifest says ${t.rows}`);
  return rows;
}

export type LoadReport = { tables: { table: string; before: number; after: number; bundle: number; mode: 'insert' | 'merge' }[]; changed: number };

/** Record tables that are empty in a database no data has been loaded into (the migrations seed none of them). */
const CORE = ['obs_records', 'intel_records', 'algo_systems', 'lpm_cells', 'im_cases'];

/**
 * Loads a baseline into a database that holds no records yet (only what the migrations seed). Refuses a database whose
 * migrations are behind the baseline's. Idempotent: in a database that already holds exactly the baseline's rows it
 * changes nothing; a database with other records is refused (new records arrive through the monthly import instead).
 */
export async function loadBundle(db: Db, dir: string, log: (s: string) => void = () => {}): Promise<LoadReport> {
  const m = readManifest(dir);
  const mig = await migrationsOf(db);
  if (mig.last < m.migrations.last) throw new Error(`the database is at migration ${mig.last || 'none'}, the baseline needs ${m.migrations.last}: run the migrations first (the server applies them at start)`);
  const info = new Map((await tables(db)).map((t) => [t.name, t]));
  for (const t of m.tables) {
    const ti = info.get(t.table);
    if (!ti) throw new Error(`table ${t.table} of the baseline does not exist in this database`);
    const have = new Set(ti.cols.map((c) => c.name));
    const missing = t.columns.filter((c) => !have.has(c));
    if (missing.length) throw new Error(`${t.table}: columns ${missing.join(', ')} of the baseline do not exist in this database`);
  }
  const report: LoadReport = { tables: [], changed: 0 };
  let core = 0;
  for (const c of CORE) core += (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${qt(c)}`)).rows[0]!.n;
  if (core > 0) {
    const diff = (await compareCounts(db, dir)).filter((c) => !c.same);
    if (!diff.length) { log('  The database already holds this baseline (every table has its rows): nothing to do.'); return report; }
    throw new Error(`this database already holds records, and not exactly this baseline's (${diff.length} tables differ, e.g. ${diff.slice(0, 3).map((d) => `${d.table}: ${d.database} here, ${d.bundle} in the baseline`).join('; ')}). A baseline is loaded only into a new, empty database; new records arrive through bash deploy/monthly-import.sh`);
  }
  await db.transaction(async (tx) => {
    // Pause triggers (version writers, append-only guards, foreign-key checks) for this transaction only: the rows carry
    // their own history. Every foreign key is checked below.
    await tx.exec(`SET LOCAL session_replication_role = replica`);
    for (const t of m.tables) {
      const list = t.columns.map(q).join(', ');
      const before = (await tx.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${qt(t.table)}`)).rows[0]!.n;
      // What the migrations seeded (settings, vocabularies, countries) is replaced by the baseline's rows, so ids and
      // values are the previews'. Never a person's account: for a partly carried table only the carried kind is replaced.
      if (before) await tx.exec(`DELETE FROM ${qt(t.table)}${t.where ? ` WHERE ${t.where}` : ''}`);
      const rows = readRows(dir, t);
      for (let i = 0; i < rows.length; i += 1000) {
        await tx.query(`INSERT INTO ${qt(t.table)} (${list}) OVERRIDING SYSTEM VALUE
          SELECT ${list} FROM json_populate_recordset(NULL::${qt(t.table)}, $1::json)`, [`[${rows.slice(i, i + 1000).join(',')}]`]);
      }
      const after = (await tx.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${qt(t.table)}${t.where ? ` WHERE ${t.where}` : ''}`)).rows[0]!.n;
      report.tables.push({ table: t.table, before, after, bundle: t.rows, mode: before ? 'merge' : 'insert' });
      report.changed += rows.length;
      log(`  ${t.table}: ${rows.length} row(s)${before ? ` (replacing ${before} seeded by the migrations)` : ''}`);
    }
    // Every foreign key must hold (the triggers that check them were paused for the load); otherwise nothing is kept.
    const fks = (await tx.query<{ t: string; r: string; c: string[]; rc: string[]; name: string }>(`SELECT conrelid::regclass::text AS t, confrelid::regclass::text AS r, conname AS name,
      ARRAY(SELECT attname FROM unnest(conkey) WITH ORDINALITY k(n, o) JOIN pg_attribute ON attrelid = conrelid AND attnum = k.n ORDER BY o)::text[] AS c,
      ARRAY(SELECT attname FROM unnest(confkey) WITH ORDINALITY k(n, o) JOIN pg_attribute ON attrelid = confrelid AND attnum = k.n ORDER BY o)::text[] AS rc
      FROM pg_constraint WHERE contype = 'f' AND connamespace IN (SELECT oid FROM pg_namespace WHERE nspname = ANY($1::text[]))`, [SCHEMAS])).rows;
    const loaded = new Set(m.tables.map((t) => t.table));
    const bare = (s: string) => s.replace(/"/g, '');
    const bad: string[] = [];
    for (const f of fks) {
      const t = bare(f.t); const r = bare(f.r);
      if (!loaded.has(t) && !loaded.has(r)) continue;
      const notNull = f.c.map((c) => `x.${q(c)} IS NOT NULL`).join(' AND ');
      const join = f.c.map((c, i) => `y.${q(f.rc[i]!)} = x.${q(c)}`).join(' AND ');
      const n = (await tx.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${qt(t)} x WHERE ${notNull} AND NOT EXISTS (SELECT 1 FROM ${qt(r)} y WHERE ${join})`)).rows[0]!.n;
      if (n) bad.push(`${t}.${f.c.join(',')} → ${r}: ${n} row(s) point at a missing row (${f.name})`);
    }
    if (bad.length) throw new Error(`the load was undone: foreign keys do not hold\n  ${bad.join('\n  ')}`);
    // Move every id counter past the loaded ids.
    const seqs = (await tx.query<{ s: string; t: string; c: string }>(`SELECT s.oid::regclass::text AS s, d.refobjid::regclass::text AS t, a.attname AS c
      FROM pg_class s JOIN pg_depend d ON d.objid = s.oid AND d.deptype IN ('a','i') JOIN pg_attribute a ON a.attrelid = d.refobjid AND a.attnum = d.refobjsubid
      WHERE s.relkind = 'S' AND s.relnamespace IN (SELECT oid FROM pg_namespace WHERE nspname = ANY($1::text[]))`, [SCHEMAS])).rows;
    for (const s of seqs) {
      if (!loaded.has(bare(s.t))) continue;
      await tx.query(`SELECT setval($1::regclass, GREATEST((SELECT coalesce(max(${q(s.c)}), 0) FROM ${s.t}), 1))`, [s.s]);
    }
  });
  return report;
}

export type CountRow = { table: string; bundle: number; database: number; same: boolean };
export async function compareCounts(db: Db, dir: string): Promise<CountRow[]> {
  const m = readManifest(dir);
  const out: CountRow[] = [];
  for (const t of m.tables) {
    const n = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${qt(t.table)}${t.where ? ` WHERE ${t.where}` : ''}`)).rows[0]!.n;
    out.push({ table: t.table, bundle: t.rows, database: n, same: n === t.rows });
  }
  return out;
}

async function main() {
  const [cmd, dir] = process.argv.slice(2);
  if (!cmd || !dir || !['export', 'load', 'counts'].includes(cmd)) {
    console.error('usage: data-bundle export|load|counts <dir>'); process.exit(2);
  }
  const url = (cmd === 'load' ? process.env.MIGRATION_DATABASE_URL : '') || process.env.DATABASE_URL;
  if (!url) { console.error('DATABASE_URL is not set'); process.exit(2); }
  const db = await openDb(url);
  try {
    if (cmd === 'export') {
      const m = await exportBundle(db, dir, process.env.BUNDLE_SOURCE || 'preview database');
      console.log(`Baseline written to ${dir}: ${m.tables.length} tables, ${m.tables.reduce((s, t) => s + t.rows, 0)} rows (migrations: ${m.migrations.count}, last ${m.migrations.last}).`);
    } else if (cmd === 'load') {
      const r = await loadBundle(db, dir, (s) => console.log(s));
      console.log(r.changed ? `Baseline loaded: ${r.changed} rows in ${r.tables.length} tables.` : 'Baseline already loaded: nothing changed.');
      const diff = (await compareCounts(db, dir)).filter((c) => !c.same);
      if (diff.length) { for (const d of diff) console.log(`  ! ${d.table}: baseline ${d.bundle}, database ${d.database}`); process.exitCode = 1; }
    } else {
      const rows = await compareCounts(db, dir);
      const w = Math.max(...rows.map((r) => r.table.length), 7);
      console.log(`${'table'.padEnd(w)}  ${'baseline'.padStart(9)}  ${'database'.padStart(9)}  same`);
      for (const r of rows) console.log(`${r.table.padEnd(w)}  ${String(r.bundle).padStart(9)}  ${String(r.database).padStart(9)}  ${r.same ? 'yes' : 'NO'}`);
      const bad = rows.filter((r) => !r.same).length;
      console.log(`${rows.length} tables, ${rows.reduce((s, r) => s + r.bundle, 0)} rows in the baseline; ${bad ? `${bad} differ` : 'all the same'}.`);
      if (bad) process.exitCode = 1;
    }
  } finally { await db.close(); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(`✗ ${(e as Error).message}`); process.exit(1); });
}
