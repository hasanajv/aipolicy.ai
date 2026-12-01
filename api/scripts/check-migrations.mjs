#!/usr/bin/env node
// npm run check:migrations [-- --write]
//
// The migration freeze rule (docs/architecture/MIGRATIONS.md; technical backbone review of 1 Dec 2026, §3):
//   * every .sql file in api/migrations is listed in api/migrations/manifest.json and the other way round;
//   * file numbers are unique and the order of the manifest is strictly increasing;
//   * the sha256 of every listed file is unchanged (a merged migration is frozen: corrections are new files);
//   * when the main branch is available (git), every file that main does not have is numbered above main's highest.
// `--write` adds the NEW files (not in the manifest yet) with their hash; it never rewrites an existing entry.
// Drafts live in migrations/_draft/ (ignored by the runner and by this check) and get their number at merge (max+1).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../migrations');
const manifestPath = path.join(dir, 'manifest.json');
// Must stay identical to normaliseMigration / migrationChecksum in src/migrate.ts.
const checksum = (text) => crypto.createHash('sha256').update(text.replace(/\r\n?/g, '\n').replace(/\s+$/, '') + '\n', 'utf8').digest('hex');
const num = (f) => { const m = /^(\d+)_[a-z0-9_]+\.sql$/.exec(f); return m ? Number(m[1]) : NaN; };

export function checkMigrations({ write = false, folder = dir, mainManifest = undefined } = {}) {
  const errors = [];
  const files = fs.readdirSync(folder).filter((f) => f.endsWith('.sql')).sort();
  const mp = path.join(folder, 'manifest.json');
  const manifest = fs.existsSync(mp) ? JSON.parse(fs.readFileSync(mp, 'utf8')) : { files: [], allow_out_of_order: [] };
  const listed = new Map(manifest.files.map((e) => [e.file, e]));
  for (const f of files) if (Number.isNaN(num(f))) errors.push(`${f}: name must be NNN_lower_snake.sql`);
  const seen = new Map();
  for (const f of files) { const n = num(f); if (seen.has(n)) errors.push(`duplicate number ${n}: ${seen.get(n)} and ${f}`); seen.set(n, f); }
  let prev = -1;
  for (const e of manifest.files) {
    const n = num(e.file);
    if (!(n > prev)) errors.push(`manifest order: ${e.file} is not above the entry before it`);
    prev = n;
    if (!files.includes(e.file)) errors.push(`${e.file} is in the manifest but not in the folder (a merged migration is never removed)`);
    else if (checksum(fs.readFileSync(path.join(folder, e.file), 'utf8')) !== e.sha256) errors.push(`${e.file} changed after it was merged (sha256 differs from the manifest): put the correction in a new file`);
  }
  const added = files.filter((f) => !listed.has(f));
  const maxListed = Math.max(-1, ...manifest.files.map((e) => num(e.file)));
  for (const f of added) if (!(num(f) > maxListed)) errors.push(`${f}: a new migration must be numbered above the highest merged one (${maxListed}); gaps are never back-filled`);
  if (mainManifest) {
    const mainMax = Math.max(-1, ...mainManifest.files.map((e) => num(e.file)));
    const onMain = new Set(mainManifest.files.map((e) => e.file));
    for (const f of files) if (!onMain.has(f) && !(num(f) > mainMax)) errors.push(`${f}: not on main and not above main's highest number (${mainMax})`);
    for (const e of mainManifest.files) { const mine = listed.get(e.file); if (mine && mine.sha256 !== e.sha256) errors.push(`${e.file}: hash differs from main's manifest`); }
  }
  if (write && added.length && !errors.length) {
    manifest.files.push(...added.map((f) => ({ file: f, sha256: checksum(fs.readFileSync(path.join(folder, f), 'utf8')) })));
    fs.writeFileSync(mp, JSON.stringify(manifest, null, 1) + '\n');
  } else if (added.length) errors.push(...added.map((f) => `${f} is not in migrations/manifest.json (run npm run check:migrations -- --write when it is ready to merge)`));
  return { errors, files: files.length, added: write ? added : [] };
}

function mainManifestFromGit() {
  try { return JSON.parse(execFileSync('git', ['show', 'origin/main:api/migrations/manifest.json'], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); } catch { return undefined; }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = checkMigrations({ write: process.argv.includes('--write'), mainManifest: mainManifestFromGit() });
  if (r.errors.length) { console.error(`check:migrations: ${r.errors.length} problem(s)\n  ${r.errors.join('\n  ')}`); process.exit(1); }
  console.log(`check:migrations: ${r.files} files, manifest consistent${r.added.length ? `; added ${r.added.join(', ')}` : ''}.`);
}
