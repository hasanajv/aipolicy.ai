// npm run lab:import-study -- <file.json> [--by "Name"] [--update-draft]
// Creates the study in the file as a DRAFT if its slug does not exist yet. Never launches or deletes. An existing
// study is never overwritten, except with --update-draft: then a study that is STILL A DRAFT WITH NO RESPONSES is
// replaced by the file (texts, design, translations; launch checklist reset). Anything else is refused unchanged.
import path from 'node:path';
import { loadConfig } from '../config.js';
import { openDb } from '../open-db.js';
import { migrate } from '../migrate.js';
import { importStudy } from './study-file.js';

const args = process.argv.slice(2);
const byAt = args.indexOf('--by');
const by = byAt >= 0 ? (args[byAt + 1] ?? '').trim() : 'command line';
const updateDraft = args.includes('--update-draft');
const file = args.find((a, i) => !a.startsWith('--') && (byAt < 0 || i !== byAt + 1));
if (!file || !by) { console.error('Usage: npm run lab:import-study -- data/studies/<study>.json [--by "Your Name"] [--update-draft]'); process.exit(1); }
const cfg = loadConfig();
const db = await openDb(cfg.databaseUrl);
await migrate(db);
try {
  const r = await importStudy(db, path.resolve(file), { by, updateDraft });
  const langs = (l: { code: string; complete: boolean; missing: number }[]) => l.map((x) => `${x.code}${x.complete ? '' : ` (incomplete: ${x.missing} missing)`}`).join(', ');
  if (r.status === 'created') console.log(`\nCreated as a DRAFT: “${r.title}” (${r.slug}). Not launched.\nLanguages: ${langs(r.languages)}\nOpen it in the admin panel: Research → Experiments.\n`);
  else if (r.status === 'updated') console.log(`\nDraft REPLACED from the file: “${r.title}” (${r.slug}). Still a draft, not launched.\nLanguages: ${langs(r.languages)}\n`);
  else if (r.status === 'refused') { console.error(`\nNot replaced: “${r.title}” (${r.slug}), status ${r.studyStatus}: ${r.reason}. Nothing was changed.\n`); process.exitCode = 1; }
  else if (r.status === 'exists') console.log(`\nAlready exists: “${r.title}” (${r.slug}), status ${r.studyStatus}. Nothing was changed.${r.studyStatus === 'draft' ? ' To replace this draft with the file: add --update-draft.' : ''}\n`);
} catch (e) { console.error(String((e as Error).message)); process.exitCode = 1; }
await db.close();
