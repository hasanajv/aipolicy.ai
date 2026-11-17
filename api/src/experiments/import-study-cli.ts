// npm run lab:import-study -- <file.json> [--by "Name"]
// Creates the study in the file as a DRAFT if its slug does not exist yet. Never overwrites, launches or deletes.
import path from 'node:path';
import { loadConfig } from '../config.js';
import { openDb } from '../open-db.js';
import { migrate } from '../migrate.js';
import { importStudy } from './study-file.js';

const args = process.argv.slice(2);
const byAt = args.indexOf('--by');
const by = byAt >= 0 ? (args[byAt + 1] ?? '').trim() : 'command line';
const file = args.find((a, i) => !a.startsWith('--') && (byAt < 0 || i !== byAt + 1));
if (!file || !by) { console.error('Usage: npm run lab:import-study -- data/studies/<study>.json [--by "Your Name"]'); process.exit(1); }
const cfg = loadConfig();
const db = await openDb(cfg.databaseUrl);
await migrate(db);
try {
  const r = await importStudy(db, path.resolve(file), { by });
  console.log(r.status === 'created'
    ? `\nCreated as a DRAFT: “${r.title}” (${r.slug}). Not launched.\nLanguages: ${r.languages.map((l) => `${l.code}${l.complete ? '' : ` (incomplete: ${l.missing} missing)`}`).join(', ')}\nOpen it in the admin panel: Research → Experiments.\n`
    : `\nAlready exists: “${r.title}” (${r.slug}), status ${r.studyStatus}. Nothing was changed.\n`);
} catch (e) { console.error(String((e as Error).message)); process.exitCode = 1; }
await db.close();
