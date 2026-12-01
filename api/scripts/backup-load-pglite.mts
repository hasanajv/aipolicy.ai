// WP7.2 (restore rehearsal helper): load a COPY of a PGlite development database into a real PostgreSQL database, so
// the backup and restore scripts (deploy/backup/) can be rehearsed on realistic data. Development only; never on a server.
//
//   npx tsx scripts/backup-load-pglite.mts <pglite-folder-COPY> <postgres-url>
//
// Both sides are first brought up to the current migrations (the PGlite copy is written to: never point this at a
// folder you want to keep unchanged). Then every table of the public schema is emptied on the target and filled from
// PGlite with COPY (text format), with triggers switched off for the load (session_replication_role = replica, needs a
// superuser), and every serial sequence is moved past its column's maximum. Prints the rows per table and checks that
// the counts on both sides are equal (exit code 1 if not).
import { spawn } from 'node:child_process';
import { openPglite, wrapPglite } from '../src/db-pglite.js';
import { pgDb } from '../src/db.js';
import { migrate } from '../src/migrate.js';

const [srcDir, url] = process.argv.slice(2);
if (!srcDir || !url) { console.error('usage: backup-load-pglite.mts <pglite-folder-copy> <postgres-url>'); process.exit(2); }
const env = { ...process.env, MIGRATION_DATABASE_URL: '' };
const t0 = Date.now();
const lite = await openPglite(srcDir);
const src = wrapPglite(lite);
const dst = pgDb(url);
console.log('migrations applied on the PGlite copy:', (await migrate(src, env)).length);
console.log('migrations applied on the target:', (await migrate(dst, env)).length);

const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
const tables = (await src.query<{ t: string }>(`SELECT c.relname AS t FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind IN ('r','p') AND NOT c.relispartition ORDER BY 1`)).rows.map((r) => r.t);
const have = new Set((await dst.query<{ t: string }>(`SELECT tablename AS t FROM pg_tables WHERE schemaname = 'public'`)).rows.map((r) => r.t));
const missing = tables.filter((t) => !have.has(t));
if (missing.length) { console.error('tables missing on the target:', missing.join(', ')); process.exit(1); }

const psql = (sql: string, input?: Buffer) => new Promise<void>((resolve, reject) => {
  const p = spawn('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-d', url, '-c', sql], {
    env: { ...process.env, PGOPTIONS: '-c session_replication_role=replica' }, stdio: ['pipe', 'inherit', 'inherit'] });
  p.on('error', reject);
  p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`psql exited ${code}: ${sql.slice(0, 80)}`))));
  if (input) p.stdin.end(input); else p.stdin.end();
});

await psql(`TRUNCATE ${[...have].map(q).join(', ')} RESTART IDENTITY CASCADE`);
let rows = 0, bytes = 0, bad = 0;
for (const t of tables) {
  const cols = (await src.query<{ c: string }>(`SELECT a.attname AS c FROM pg_attribute a WHERE a.attrelid = $1::regclass AND a.attnum > 0
    AND NOT a.attisdropped AND a.attgenerated = '' ORDER BY a.attnum`, [`public.${q(t)}`])).rows.map((r) => q(r.c)).join(', ');
  const r = await lite.query(`COPY public.${q(t)} (${cols}) TO '/dev/blob'`);
  const buf = r.blob ? Buffer.from(await r.blob.arrayBuffer()) : Buffer.alloc(0);
  if (buf.length) await psql(`COPY public.${q(t)} (${cols}) FROM STDIN`, buf);
  const a = (await src.query<{ n: string }>(`SELECT count(*)::text AS n FROM public.${q(t)}`)).rows[0]!.n;
  const b = (await dst.query<{ n: string }>(`SELECT count(*)::text AS n FROM public.${q(t)}`)).rows[0]!.n;
  rows += Number(a); bytes += buf.length;
  if (a !== b) { bad++; console.error(`MISMATCH ${t}: PGlite ${a}, PostgreSQL ${b}`); }
}
const seqs = (await dst.query<{ t: string; c: string; s: string }>(`SELECT c.relname AS t, a.attname AS c, pg_get_serial_sequence(format('public.%I', c.relname), a.attname) AS s
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace JOIN pg_attribute a ON a.attrelid = c.oid
  WHERE n.nspname = 'public' AND c.relkind = 'r' AND a.attnum > 0 AND NOT a.attisdropped
    AND pg_get_serial_sequence(format('public.%I', c.relname), a.attname) IS NOT NULL`)).rows;
for (const s of seqs) await dst.query(`SELECT setval($1, GREATEST((SELECT coalesce(max(${q(s.c)})::bigint, 0) FROM public.${q(s.t)}), 1))`, [s.s]);
await dst.exec('ANALYZE');
console.log(`loaded ${tables.length} tables, ${rows} rows, ${(bytes / 1048576).toFixed(1)} MB of COPY data, ${seqs.length} sequences moved, ${((Date.now() - t0) / 1000).toFixed(1)} s; mismatches: ${bad}`);
await dst.close(); await lite.close();
process.exit(bad ? 1 : 0);
