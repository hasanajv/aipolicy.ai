// Phase 10 B-E (Monday prompt of 7 Dec 2026; docs/DEBATES.md): import the checked research and write the site's file.
//
//   npm run debates:import [-- --dry-run]        imports api/data/research-2026-12/phase10/{bills,compare,debates,key-texts}.jsonl
//                                                 (gate from CHECK.md; decision P) into p10_items, then writes the site file
//   npm run debates:live [-- --from-files]       writes site/src/content/debates-live.json from the published records
//                                                 (--from-files: from the checked files, applying decision P exactly as the
//                                                 import does — for a preview build before the import has run)
//
// Not run by the build. Idempotent: a changed item becomes a new version; nothing is deleted; an item the owner unpublished
// stays unpublished. No AI. a0-corrections.jsonl is NOT imported: corrections change existing records by their own route
// (new version, status history "deadline moved", Corrections page) and wait for the owner where approved copy changes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { importItems, liveFromDb, liveFromFiles, loadFiles, RESEARCH_DIR } from '../modules/debates/index.js';

export const SITE_FILE = fileURLToPath(new URL('../../../site/src/content/debates-live.json', import.meta.url));

export const SWITCH_FILE = fileURLToPath(new URL('../../../site/src/content/debates-switch.json', import.meta.url));
/** Writes the site's data file and its small switch index (the site's feature switches read only the index). */
export function writeLive(live: any, file = SITE_FILE) {
  fs.writeFileSync(file, `${JSON.stringify(live, null, 1)}\n`);
  const idx = { _note: 'Written by `npm run debates:live` with debates-live.json: the slugs only, read by the feature switches (features.json onWhenData). An empty list hides its pages.',
    bills: live.bills.map((b: any) => b.slug), compare: live.compare.map((r: any) => r.slug), debates: live.debates.map((d: any) => d.slug) };
  fs.writeFileSync(path.join(path.dirname(file), 'debates-switch.json'), `${JSON.stringify(idx, null, 1)}\n`);
}

export async function runImport(db: Db, o: { dir?: string; dryRun?: boolean; file?: string | null } = {}) {
  const items = loadFiles(o.dir ?? RESEARCH_DIR);
  const counts = await importItems(db, items, { dryRun: o.dryRun });
  let live = null;
  if (!o.dryRun && o.file !== null) { live = await liveFromDb(db); writeLive(live, o.file ?? SITE_FILE); }
  return { items: items.length, held: items.filter((i) => i.state === 'held').map((i) => ({ key: i.key, why: i.held_reason })), counts,
    live: live ? { bills: live.bills.length, compare: live.compare.length, keyTexts: live.keyTexts.length, debates: live.debates.length, debatesStatus: live.debatesStatus } : null };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const mode = process.argv[2] === 'live' ? 'live' : 'import';
  const args = process.argv.slice(3).concat(mode === 'import' ? process.argv.slice(2) : []);
  if (mode === 'live' && args.includes('--from-files')) {
    const live = liveFromFiles();
    writeLive(live);
    console.log(JSON.stringify({ bills: live.bills.length, compare: live.compare.length, keyTexts: live.keyTexts.length, debates: live.debates.length, debatesStatus: live.debatesStatus }, null, 1));
  } else {
    const { openDb } = await import('../open-db.js');
    const { migrate } = await import('../migrate.js');
    const url = process.env.DATABASE_URL;
    if (!url) { console.error('DATABASE_URL is required'); process.exit(2); }
    const db = await openDb(url);
    await migrate(db);
    if (mode === 'live') { const live = await liveFromDb(db); writeLive(live); console.log(JSON.stringify(live.debatesStatus)); }
    else console.log(JSON.stringify(await runImport(db, { dryRun: args.includes('--dry-run') }), null, 1));
    await db.close();
  }
}
