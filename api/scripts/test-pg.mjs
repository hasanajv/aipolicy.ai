#!/usr/bin/env node
// npm run test:pg [-- vitest arguments]
//
// Runs the test suite against a real PostgreSQL server instead of PGlite (docs/TESTING.md).
//
//   * TEST_PG_URL already set (e.g. postgres://postgres@127.0.0.1:5432/postgres, a role allowed to CREATE DATABASE):
//     that server is used as it is.
//   * Otherwise a throw-away server is created with the local PostgreSQL binaries (PG_BIN, else `pg_config --bindir`,
//     else the newest /usr/lib/postgresql/<n>/bin), on a free port bound to 127.0.0.1, in a temporary folder that is
//     deleted afterwards. When run as root, the server runs as the "postgres" user (PostgreSQL refuses root).
//
// A template database is migrated once; every test context then gets its own copy (test/helpers.ts).
// No existing server, database or folder is touched.
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const apiDir = path.resolve(here, '..');
const vitestArgs = process.argv.slice(2);

function pgBin() {
  if (process.env.PG_BIN) return process.env.PG_BIN;
  try { return execFileSync('pg_config', ['--bindir'], { encoding: 'utf8' }).trim(); } catch {}
  const base = '/usr/lib/postgresql';
  const versions = fs.existsSync(base) ? fs.readdirSync(base).filter((v) => /^\d+$/.test(v)).sort((a, b) => Number(b) - Number(a)) : [];
  for (const v of versions) if (fs.existsSync(path.join(base, v, 'bin', 'initdb'))) return path.join(base, v, 'bin');
  return null;
}

const freePort = () => new Promise((resolve, reject) => {
  const s = net.createServer();
  s.unref();
  s.on('error', reject);
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
});

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: opts.quiet ? 'pipe' : 'inherit', encoding: 'utf8', ...opts });
  if (r.status !== 0) throw new Error(`${path.basename(cmd)} failed (${r.status}): ${r.stderr || ''}`);
  return r;
}

let cleanup = async () => {};
async function startServer() {
  const bin = pgBin();
  if (!bin) {
    console.error('test:pg: no PostgreSQL binaries found. Install PostgreSQL (16 or 17), set PG_BIN, or set TEST_PG_URL to an existing server.');
    process.exit(2);
  }
  const asRoot = process.getuid?.() === 0;
  const dir = fs.mkdtempSync(path.join(process.env.TEST_PG_DIR || os.tmpdir(), 'aipolicy-test-pg-'));
  const data = path.join(dir, 'data');
  const as = (args) => (asRoot ? ['/usr/sbin/runuser', ['-u', 'postgres', '--', ...args]] : [args[0], args.slice(1)]);
  if (asRoot) { fs.chmodSync(dir, 0o755); run('chown', ['postgres', dir]); }
  const port = await freePort();
  const [c1, a1] = as([path.join(bin, 'initdb'), '-D', data, '-A', 'trust', '-U', 'postgres', '--no-sync', '-E', 'UTF8', '--locale=C']);
  run(c1, a1, { quiet: true });
  const opts = `-p ${port} -k ${dir} -c listen_addresses=127.0.0.1 -c max_connections=400 -c fsync=off -c synchronous_commit=off -c full_page_writes=off`;
  const [c2, a2] = as([path.join(bin, 'pg_ctl'), '-D', data, '-o', opts, '-l', path.join(dir, 'server.log'), '-w', 'start']);
  run(c2, a2, { quiet: true });
  cleanup = async () => {
    const [c3, a3] = as([path.join(bin, 'pg_ctl'), '-D', data, '-m', 'fast', '-w', 'stop']);
    spawnSync(c3, a3, { stdio: 'ignore' });
    fs.rmSync(dir, { recursive: true, force: true });
  };
  const version = spawnSync(path.join(bin, 'postgres'), ['--version'], { encoding: 'utf8' }).stdout.trim();
  console.log(`test:pg: started ${version} on 127.0.0.1:${port} (${dir})`);
  return `postgres://postgres@127.0.0.1:${port}/postgres`;
}

let code = 1;
try {
  const url = process.env.TEST_PG_URL || await startServer();
  const template = `aip_template_${process.pid}`;
  run('npx', ['tsx', path.join(here, 'test-pg-template.mts'), url, template], { cwd: apiDir });
  const child = spawn('npx', ['vitest', 'run', ...vitestArgs], {
    cwd: apiDir, stdio: 'inherit',
    env: { ...process.env, TEST_PG_URL: url, TEST_PG_TEMPLATE: template, DATABASE_POOL_MAX: '3' },
  });
  code = await new Promise((resolve) => child.on('exit', (c) => resolve(c ?? 1)));
  if (process.env.TEST_PG_URL) run('npx', ['tsx', path.join(here, 'test-pg-template.mts'), url, template, '--drop'], { cwd: apiDir });
} catch (e) {
  console.error(e.message);
} finally {
  await cleanup();
}
process.exit(code);
