// The go-live threshold of Where to turn (Monday prompt of 7 Dec 2026, Phase 2 A; docs/WHERE-TO-TURN.md §6).
// Since 8 Dec 2026 (owner decisions 8 and 14, docs/prompts/OWNER-DECISIONS-2026-12-08.md) the database is shown once it
// meets the owner's bar for every database: at least 50 checked published routes, from at least 10 independent sources
// (distinct official hosts of the complaint page or the authority's website), covering at least 5 jurisdictions. The
// earlier target of the Monday prompt (20 jurisdictions with at least 2 checked routes each) is kept as the coverage target
// and reported as `coverage_target`; it no longer hides the pages. A jurisdiction is the route's sub-national unit where it
// has one, else its country (EU level counts as one). A checked route is a PUBLISHED route (published only after the
// independent check passed, or by a person).
//
//   npm run where-to-turn:live [-- <site content file>] [--dry-run]
//
// When the threshold is reached: ds_datasets.public = true (GET /v1/datasets lists it; search indexes it) and the site's
// switch file site/src/content/where-to-turn-live.json lists the jurisdictions with published routes — features.json
// "whereToTurn" is on exactly while that list has an entry (onWhenData), so the pages appear with the next build. Below the
// threshold both stay off, so an empty or thin database is never shown. Read-only on the records.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';

/** The owner's bar for showing a database (decision 14 of 8 Dec 2026). */
export const THRESHOLD = { records: 50, sources: 10, jurisdictions: 5 } as const;
/** The Monday prompt's coverage target (reported, no longer a switch): 20 jurisdictions with at least 2 checked routes each. */
export const COVERAGE_TARGET = { jurisdictions: 20, routesEach: 2 } as const;
export const SITE_FILE = fileURLToPath(new URL('../../../site/src/content/where-to-turn-live.json', import.meta.url));
export const SITE_NOTE = 'Written by api/src/jobs/where-to-turn-live.ts from the database: the jurisdictions of Where to turn with published routes, listed only once the database meets the owner\'s bar (decision 14 of 8 Dec 2026: at least 50 checked published routes from at least 10 independent sources in at least 5 jurisdictions); empty before. features.json "whereToTurn" is on exactly while this list has an entry (onWhenData). Do not edit by hand.';

export interface LiveStatus { met: boolean; qualifying: { jurisdiction: string; routes: number }[]; jurisdictions_with_routes: number; published: number; sources: number; threshold: typeof THRESHOLD;
  coverage_target: typeof COVERAGE_TARGET & { met: boolean; jurisdictions_with_enough_routes: number } }

export async function liveStatus(db: Pick<Db, 'query'>): Promise<LiveStatus> {
  const rows = (await db.query<{ j: string; n: number }>(`SELECT coalesce(nullif(btrim(x.subnational_unit), ''), o.country) AS j, count(*)::int AS n
      FROM obs_records o JOIN wtt_routes x ON x.id = o.id WHERE o.dataset = 'where-to-turn' AND o.state = 'published' GROUP BY 1 ORDER BY 1`)).rows;
  const sources = Number((await db.query<{ n: number }>(`SELECT count(DISTINCT lower(regexp_replace(coalesce(nullif(btrim(x.complaint_page_url), ''), x.authority_website), '^https?://(www\\.)?([^/:?#]+).*$', '\\2')))::int AS n
      FROM obs_records o JOIN wtt_routes x ON x.id = o.id WHERE o.dataset = 'where-to-turn' AND o.state = 'published' AND coalesce(nullif(btrim(x.complaint_page_url), ''), x.authority_website) IS NOT NULL`)).rows[0]?.n ?? 0);
  const published = rows.reduce((a, r) => a + Number(r.n), 0);
  const met = published >= THRESHOLD.records && sources >= THRESHOLD.sources && rows.length >= THRESHOLD.jurisdictions;
  const enough = rows.filter((r) => Number(r.n) >= COVERAGE_TARGET.routesEach).length;
  return { met, qualifying: rows.map((r) => ({ jurisdiction: r.j, routes: Number(r.n) })), jurisdictions_with_routes: rows.length, published, sources, threshold: THRESHOLD,
    coverage_target: { ...COVERAGE_TARGET, met: enough >= COVERAGE_TARGET.jurisdictions, jurisdictions_with_enough_routes: enough } };
}

/** Applies the threshold: lists the database and writes the site's switch file (or empties both). */
export async function applyLive(db: Pick<Db, 'query'>, o: { file?: string | null; dryRun?: boolean } = {}) {
  const s = await liveStatus(db);
  if (!o.dryRun) {
    await db.query(`UPDATE ds_datasets SET public = $1, updated_by = 'where-to-turn-live', updated_at = now() WHERE id = 'where-to-turn' AND status = 'in_development' AND public <> $1`, [s.met]);
    if (o.file !== null) fs.writeFileSync(o.file ?? SITE_FILE, `${JSON.stringify({ _note: SITE_NOTE, jurisdictions: s.met ? s.qualifying : [] }, null, 1)}\n`);
  }
  return s;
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
