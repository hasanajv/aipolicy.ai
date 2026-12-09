#!/usr/bin/env node
// npm run schema:snapshot [-- --check]
//
// Parity check (technical backbone review of 1 Dec 2026, §3/§4): migrates a NEW database from zero on a real PostgreSQL
// server and compares its schema (pg_dump --schema-only, normalised) with the committed api/schema.sql.
//   without --check  writes api/schema.sql (commit it with the migration that changed it)
//   --check          fails when the schema differs; when no snapshot is committed yet it says so and passes
// Needs TEST_PG_URL (an administrative connection allowed to CREATE DATABASE) and pg_dump on the PATH (or PG_BIN).
// CI: the api-postgres job (postgres:17). The snapshot must be produced with the same major version CI uses (17).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const apiDir = path.resolve(here, '..');
const snapshot = path.join(apiDir, 'schema.sql');
const url = process.env.TEST_PG_URL;
if (!url) { console.error('schema:snapshot: set TEST_PG_URL to an administrative PostgreSQL connection.'); process.exit(2); }
const name = `aip_schema_${process.pid}`;
// maxBuffer: the schema dump is larger than Node's 1 MB default, which ended pg_dump early and failed the check.
const run = (cmd, args, opts = {}) => { const r = spawnSync(cmd, args, { encoding: 'utf8', cwd: apiDir, maxBuffer: 256 * 1024 * 1024, ...opts }); if (r.status !== 0) throw new Error(`${cmd} failed: ${r.stderr || r.stdout}`); return r.stdout; };
// Normalise: drop comments, SET lines, ownership and version-specific noise; keep the order pg_dump gives.
const normalise = (sql) => sql.split('\n').filter((l) => !/^--/.test(l) && !/^SET /.test(l) && !/^SELECT pg_catalog\.set_config/.test(l) && !/OWNER TO /.test(l) && !/^\\(un)?restrict /.test(l))
  .join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
let code = 0;
try {
  run('npx', ['tsx', path.join(here, 'test-pg-template.mts'), url, name]);
  const u = new URL(url); u.pathname = `/${name}`;
  const dump = run(process.env.PG_BIN ? path.join(process.env.PG_BIN, 'pg_dump') : 'pg_dump', ['--schema-only', '--no-owner', '--no-privileges', u.toString()]);
  const now = normalise(dump);
  if (process.argv.includes('--check')) {
    if (!fs.existsSync(snapshot)) console.log('schema:snapshot: no api/schema.sql committed yet — run `npm run schema:snapshot` on PostgreSQL 17 and commit it. Passing.');
    else if (normalise(fs.readFileSync(snapshot, 'utf8')) !== now) {
      fs.writeFileSync(path.join(apiDir, 'schema.actual.sql'), now);
      console.error('schema:snapshot: the schema migrated from zero differs from api/schema.sql (written to api/schema.actual.sql; diff the two).');
      code = 1;
    } else console.log('schema:snapshot: schema matches api/schema.sql.');
  } else { fs.writeFileSync(snapshot, now); console.log(`schema:snapshot: written ${snapshot}`); }
} catch (e) { console.error(e.message); code = 1; }
finally { try { run('npx', ['tsx', path.join(here, 'test-pg-template.mts'), url, name, '--drop']); } catch {} }
process.exit(code);
