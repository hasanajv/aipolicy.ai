// The public switch of the aipolicy AI Accountability Index (Monday prompt of 7 Dec 2026, Phase 6).
//
//   npm run accountability-index:live [-- <site content file>] [--dry-run]
//
// Writes site/src/content/accountability-index-live.json: the published editions (newest first). features.json
// "accountabilityIndex" is on exactly while that list has an entry (onWhenData), so the pages /research/index/… appear
// with the next build only after the owner has published the first edition (Research → Index, "Publish this month's
// index", with the OK of the ASK). Before that the list is empty and the pages stay hidden. Read-only on the records.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { listEditions } from '../modules/accountability-index/edition.js';

export const SITE_FILE = fileURLToPath(new URL('../../../site/src/content/accountability-index-live.json', import.meta.url));
export const SITE_NOTE = 'Written by api/src/jobs/accountability-index-live.ts from the database: the published editions of the aipolicy AI Accountability Index (newest first); empty until the owner publishes the first edition. features.json "accountabilityIndex" is on exactly while this list has an entry (onWhenData). Do not edit by hand.';

export async function applyLive(db: Pick<Db, 'query'>, o: { file?: string | null; dryRun?: boolean } = {}) {
  const editions = (await listEditions(db, true)).filter((e) => e.status === 'published').map((e) => ({ edition: e.edition.slice(0, 7), version: e.version, published_at: e.published_at }));
  if (!o.dryRun && o.file !== null) fs.writeFileSync(o.file ?? SITE_FILE, `${JSON.stringify({ _note: SITE_NOTE, editions }, null, 1)}\n`);
  return { live: editions.length > 0, editions };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const url = process.env.DATABASE_URL;
  if (!url) { console.error('DATABASE_URL is required'); process.exit(2); }
  const db = await openDb(url);
  await migrate(db);
  const file = process.argv.slice(2).find((a) => !a.startsWith('--'));
  console.log(JSON.stringify(await applyLive(db, { file: file ? path.resolve(file) : undefined, dryRun: process.argv.includes('--dry-run') }), null, 1));
  await db.close();
}
