// Helper of scripts/test-pg.mjs: creates (or with --drop removes) the migrated template database for a real-PostgreSQL
// test run. Usage: tsx scripts/test-pg-template.mts <admin url> <template name> [--drop]
import { pgDb } from '../src/db.js';
import { migrate } from '../src/migrate.js';

const [url, name, flag] = process.argv.slice(2);
if (!url || !name || !/^[a-z0-9_]+$/.test(name)) { console.error('usage: test-pg-template.mts <admin url> <template> [--drop]'); process.exit(2); }
const admin = pgDb(url);
await admin.query(`DROP DATABASE IF EXISTS "${name}"`);
if (flag !== '--drop') {
  await admin.query(`CREATE DATABASE "${name}"`);
  const u = new URL(url);
  u.pathname = `/${name}`;
  const db = pgDb(u.toString());
  const applied = await migrate(db);
  const ext = (await db.query<{ extname: string }>(`SELECT extname FROM pg_extension WHERE extname <> 'plpgsql' ORDER BY 1`)).rows.map((r) => r.extname);
  console.log(`test:pg: template ${name} migrated (${applied.length} migrations; extensions: ${ext.join(', ') || 'none'})`);
  await db.close();
}
await admin.close();
