// The go-live threshold of the office lookup (Monday prompt of 7 Dec 2026, Phase 9 A.5; docs/OFFICE-LOOKUP.md §7):
//   * at least 10 countries have BOTH indexed offices (a live register system) AND checked Where to turn routes
//     (published routes: published only after the independent check passed, or by a person);
//   * every automatic merge of two differently written names has been checked, and fewer than 2% of the checked ones
//     were wrong (checked_different / unclear).
// When both hold, `npm run office-lookup:live` writes the site's switch file site/src/content/office-lookup-live.json
// (the countries and the office index the website searches in the reader's browser) and sets ofl_state.live; the public
// API answers. Below the threshold the file is empty, so the feature "officeLookup" stays off (onWhenData) and nothing
// is shown. Read-only on the records.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Db } from '../../db.js';
import { officeIndex } from './read.js';
import { countryLabel } from './build.js';

export const THRESHOLD = { countries: 10, mergeErrorRate: 0.02 } as const;
export const SITE_FILE = fileURLToPath(new URL('../../../../site/src/content/office-lookup-live.json', import.meta.url));
export const SITE_NOTE = 'Written by `npm run office-lookup:live` (api/src/algorithms/office-lookup/live.ts): the office index of "Look up a public office", listed only once 10 countries have both indexed offices and checked Where to turn routes and every automatic name merge has been checked (under 2% wrong); empty before. features.json "officeLookup" is on exactly while `countries` has an entry (onWhenData). Do not edit by hand.';

export interface OfficeLiveStatus { met: boolean; countries: { code: string; name: string; offices: number; routes: number }[]; offices_countries: number; route_countries: number;
  merges: { automatic: number; unchecked: number; checked: number; wrong: number; error_rate: number | null; ok: boolean }; threshold: typeof THRESHOLD }

export async function liveStatus(db: Pick<Db, 'query'>): Promise<OfficeLiveStatus> {
  const offices = (await db.query<{ j: string; n: number }>(`SELECT jurisdiction AS j, count(*)::int AS n FROM ofl_bodies WHERE gone_at IS NULL AND systems > 0 GROUP BY 1`)).rows;
  const routes = new Map((await db.query<{ j: string; n: number }>(`SELECT o.country AS j, count(*)::int AS n FROM obs_records o JOIN wtt_routes x ON x.id = o.id
      WHERE o.dataset = 'where-to-turn' AND o.state = 'published' AND o.country IS NOT NULL GROUP BY 1`)).rows.map((r) => [r.j, Number(r.n)]));
  const both = offices.filter((r) => (routes.get(r.j) ?? 0) > 0).map((r) => ({ code: r.j, name: countryLabel(r.j), offices: Number(r.n), routes: routes.get(r.j)! }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const m = (await db.query<{ automatic: number; unchecked: number; checked: number; wrong: number }>(`SELECT count(*)::int AS automatic,
      count(*) FILTER (WHERE status = 'unchecked')::int AS unchecked, count(*) FILTER (WHERE status <> 'unchecked')::int AS checked,
      count(*) FILTER (WHERE status IN ('checked_different','unclear'))::int AS wrong FROM ofl_merges WHERE kind = 'auto_same_norm'`)).rows[0]!;
  const rate = m.checked ? m.wrong / m.checked : null;
  const mergesOk = m.unchecked === 0 && (rate === null || rate < THRESHOLD.mergeErrorRate);
  return { met: both.length >= THRESHOLD.countries && mergesOk, countries: both, offices_countries: offices.length, route_countries: routes.size,
    merges: { ...m, error_rate: rate, ok: mergesOk }, threshold: THRESHOLD };
}

/** Applies the threshold: the state row and the site's switch file (or empties both). */
export async function applyLive(db: Db, o: { file?: string | null; dryRun?: boolean } = {}) {
  const s = await liveStatus(db);
  if (!o.dryRun) {
    await db.query(`UPDATE ofl_state SET live = $1, status = $2::jsonb, updated_at = now() WHERE id = 1`, [s.met, JSON.stringify({ ...s, countries: s.countries.map((c) => c.code) })]);
    if (o.file !== null) {
      const live = new Set(s.countries.map((c) => c.code));
      const offices = s.met ? (await officeIndex(db)).filter((x) => live.has(x.jurisdiction)) : [];
      fs.writeFileSync(o.file ?? SITE_FILE, `${JSON.stringify({ _note: SITE_NOTE, data_date: s.met ? new Date().toISOString().slice(0, 10) : null, countries: s.met ? s.countries : [], offices }, null, 1)}\n`);
    }
  }
  return s;
}

/** Is the public part on? (the API answers 404 before) */
export async function isLive(db: Pick<Db, 'query'>): Promise<boolean> {
  return !!(await db.query<{ live: boolean }>(`SELECT live FROM ofl_state WHERE id = 1`)).rows[0]?.live;
}
