// npm run provisions:import [-- <release file> ...] — loads a coded release of the AI Law Provision Matrix as
// CANDIDATES (docs/LAW-PROVISION-MATRIX.md §5). Nothing becomes public: a person approves each cell in the admin.
// Idempotent: laws and cells that exist are left as they are (so a patch file changes nothing on a database that
// already holds the cells: those corrections are made by a person in the admin).
//
// Without an argument it loads api/data/law-provisions/release-1.json. An argument is a path to a release file, or the
// name of a file in api/data/law-provisions/ ("release-2.json"). Several files are loaded in the order given.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../config.js';
import { openDb } from '../open-db.js';
import { migrate } from '../migrate.js';
import { importRelease, type Release } from '../modules/datasets/law-provisions/store.js';

const DATA_DIR = fileURLToPath(new URL('../../data/law-provisions/', import.meta.url));
/** The file an argument names: a path as given, or a file name inside api/data/law-provisions/. */
export function releaseFile(arg: string | undefined, dataDir = DATA_DIR): string {
  if (!arg) return path.join(dataDir, 'release-1.json');
  if (fs.existsSync(arg)) return path.resolve(arg);
  const inData = path.join(dataDir, arg);
  if (fs.existsSync(inData)) return inData;
  throw new Error(`release file not found: ${arg} (looked for it as a path and in ${dataDir})`);
}
/** Reads a release file and checks that it has the shape of a release before anything is written. */
export function readRelease(file: string): Release {
  const rel = JSON.parse(fs.readFileSync(file, 'utf8')) as Release;
  if (!rel || typeof rel.release !== 'string' || typeof rel.codebook_version !== 'number' || !Array.isArray(rel.laws)) throw new Error(`${file} is not a release file (release, codebook_version, laws)`);
  return rel;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const files = (args.length ? args : [undefined]).map((a) => releaseFile(a));
  const releases = files.map(readRelease); // every file is read before the database is opened
  const db = await openDb(loadConfig().databaseUrl);
  try {
    await migrate(db);
    for (const [i, rel] of releases.entries()) console.log(JSON.stringify({ file: files[i], release: rel.release, ...(await importRelease(db, rel)) }, null, 1));
  } finally { await db.close(); }
}
