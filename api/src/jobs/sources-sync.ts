// Worker job "sources-sync" and CLI `npm run sources:sync` (M1.5/M1.6): keeps the central source registry in step.
//
//   1. The JSON seed files (news-sources.json, hub-sources.json) are loaded into news_sources by the existing seeder
//      (intel/sources.ts syncHubSources; admin-edited rows are left alone, as before).
//   2. The first time this runs, the seeded rows become "managed in the database": they are marked managed_in_admin,
//      so later edits to the JSON files no longer overwrite them. From then on the files only add sources that are
//      new to them (defaults for a new install). The import is recorded in settings "sources.seeds_imported" with the
//      files' checksums. Edit a seeded source in the admin (Sources), not in the file.
//   3. The registry is synchronised from the connector tables and the code-defined sources (modules/sources/sync.ts),
//      with reconciliation counts; a mismatch fails the run.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { syncHubSources } from '../intel/sources.js';
import { syncRegistry } from '../modules/sources/sync.js';

const apiDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const SEED_FILES = ['news-sources.json', 'hub-sources.json'];

function seedIds(): { ids: string[]; files: Record<string, { sha256: string; sources: number }> } {
  const ids: string[] = [];
  const files: Record<string, { sha256: string; sources: number }> = {};
  for (const f of SEED_FILES) {
    const raw = fs.readFileSync(path.join(apiDir, f));
    const list = (JSON.parse(raw.toString('utf8')).sources ?? []) as { id: string }[];
    ids.push(...list.map((s) => s.id));
    files[f] = { sha256: crypto.createHash('sha256').update(raw).digest('hex'), sources: list.length };
  }
  return { ids, files };
}

export async function runSourcesSync(db: Db, by = 'sources-sync') {
  await syncHubSources(db);
  const done = (await db.query(`SELECT 1 FROM settings WHERE key = 'sources.seeds_imported'`)).rows.length > 0;
  let seeds: { imported_now: boolean; marked?: number } = { imported_now: false };
  if (!done) {
    const { ids, files } = seedIds();
    const marked = (await db.query(`UPDATE news_sources SET managed_in_admin = true WHERE id = ANY($1::text[]) AND NOT managed_in_admin RETURNING id`, [ids])).rows.length;
    await db.query(`INSERT INTO settings (key, value, updated_by) VALUES ('sources.seeds_imported', $1::jsonb, $2) ON CONFLICT (key) DO NOTHING`,
      [JSON.stringify({ at: new Date().toISOString(), files, rows_marked_managed: marked }), by]);
    seeds = { imported_now: true, marked };
  }
  const result = await syncRegistry(db);
  if (seeds.imported_now) {
    await db.query(`INSERT INTO src_changes (source_id, actor, action, note) SELECT registry_id, $1, 'seeds_imported', 'imported once from the JSON seed files; managed in the database from now on'
      FROM news_sources WHERE id = ANY($2::text[]) AND registry_id IS NOT NULL`, [by, seedIds().ids]);
  }
  return { seeds, ...result };
}

// CLI: npm run sources:sync   (DATABASE_URL as for the API; prints the counts)
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const url = process.env.DATABASE_URL;
  if (!url) { console.error('DATABASE_URL is required'); process.exit(2); }
  const db = await openDb(url);
  await migrate(db);
  const r = await runSourcesSync(db, 'cli');
  const byOrigin = (await db.query(`SELECT origin, count(*)::int AS n FROM src_sources GROUP BY 1 ORDER BY 1`)).rows;
  console.log(JSON.stringify({ ...r, by_origin: byOrigin }, null, 1));
  await db.close();
}
