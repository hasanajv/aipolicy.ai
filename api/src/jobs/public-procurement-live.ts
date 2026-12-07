// The go-live threshold of the Public AI Procurement Database (Monday prompt of 7 Dec 2026, Phase 2 C; docs/PROCUREMENT.md §8):
// ONE JURISDICTION COMPLETE FOR THE PERIOD 2024–2026, WITH CHECKED RECORDS AND THE SEARCH RULES PUBLISHED.
//
// A jurisdiction (EU, US, UK) qualifies when ALL of these hold:
//   1. complete: for every portal its search rules name (PORTALS below) and for both notice kinds (award, tender) there is a
//      search run recorded as complete (ppr_search_coverage.complete) under one rules version, from 1 Jan 2024 (or earlier)
//      to the end of 2026 or the day of the search, whichever is earlier;
//   2. checked records: at least one published record of that jurisdiction, and no record of it without a result of the
//      independent check (check_status NULL);
//   3. search rules published: that rules version is in ppr_search_rules AND the methodology page publishes it
//      (site/src/content/public-procurement.json, methodology.searchRules[].version).
//
//   npm run public-procurement:live [-- <site content file>] [--dry-run]
//
// When met: ds_datasets.public = true and site/src/content/public-procurement-live.json lists the jurisdiction(s); the site
// feature "publicProcurement" (onWhenData) is on exactly while that list has an entry. Below the threshold both stay off.
// Read-only on the records.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';

export const PERIOD = { from: '2024-01-01', to: '2026-12-31' } as const;
export const PORTALS: Record<string, string[]> = { EU: ['ted'], US: ['sam_gov', 'usaspending'], UK: ['contracts_finder', 'find_a_tender'] };
export const KINDS = ['award', 'tender'] as const;
export const SITE_FILE = fileURLToPath(new URL('../../../site/src/content/public-procurement-live.json', import.meta.url));
export const CONTENT_FILE = fileURLToPath(new URL('../../../site/src/content/public-procurement.json', import.meta.url));
export const SITE_NOTE = 'Written by api/src/jobs/public-procurement-live.ts from the database: the jurisdictions of the Public AI Procurement Database that are complete for 2024-2026 with checked records and published search rules (the go-live threshold); empty before. features.json "publicProcurement" is on exactly while this list has an entry (onWhenData). Do not edit by hand.';

export interface JurisdictionStatus {
  jurisdiction: string; complete: boolean; missing_runs: string[]; rules_version: string | null; rules_published: boolean;
  published: number; unchecked: number; met: boolean;
}
export interface LiveStatus { met: boolean; qualifying: string[]; jurisdictions: JurisdictionStatus[]; published: number; period: typeof PERIOD }

/** The rules versions the methodology page publishes (site content). Missing file: none. */
export function publishedRuleVersions(file = CONTENT_FILE): string[] {
  try { return ((JSON.parse(fs.readFileSync(file, 'utf8')).methodology?.searchRules ?? []) as { version?: string }[]).map((r) => String(r.version ?? '')).filter(Boolean); } catch { return []; }
}

export async function liveStatus(db: Pick<Db, 'query'>, o: { contentFile?: string } = {}): Promise<LiveStatus> {
  const published = publishedRuleVersions(o.contentFile);
  const runs = (await db.query<{ jurisdiction: string; portal: string; notice_kind: string; rules_version: string }>(`SELECT c.jurisdiction, c.portal, c.notice_kind, c.rules_version
      FROM ppr_search_coverage c JOIN ppr_search_rules r ON r.version = c.rules_version
     WHERE c.complete AND c.period_from <= $1::date AND c.period_to >= least($2::date, c.searched_on)`, [PERIOD.from, PERIOD.to])).rows;
  const recs = (await db.query<{ j: string; published: number; unchecked: number }>(`SELECT x.search_jurisdiction AS j,
      count(*) FILTER (WHERE o.state = 'published')::int AS published,
      count(*) FILTER (WHERE x.check_status IS NULL AND o.state NOT IN ('rejected','archived'))::int AS unchecked
      FROM obs_records o JOIN ppr_contracts x ON x.id = o.id WHERE o.dataset = 'public-procurement' GROUP BY 1`)).rows;
  const out: JurisdictionStatus[] = [];
  for (const [j, portals] of Object.entries(PORTALS)) {
    const mine = runs.filter((r) => r.jurisdiction === j);
    // one rules version must cover every portal × kind
    const versions = [...new Set(mine.map((r) => r.rules_version))];
    let best: { v: string | null; missing: string[] } = { v: null, missing: portals.flatMap((p) => KINDS.map((k) => `${p}/${k}`)) };
    for (const v of versions) {
      const missing = portals.flatMap((p) => KINDS.map((k) => `${p}/${k}`)).filter((pk) => !mine.some((r) => r.rules_version === v && `${r.portal}/${r.notice_kind}` === pk));
      if (missing.length < best.missing.length) best = { v, missing };
    }
    const r = recs.find((x) => x.j === j);
    const complete = best.missing.length === 0;
    const rulesPublished = !!best.v && published.includes(best.v);
    const s = { jurisdiction: j, complete, missing_runs: best.missing, rules_version: best.v, rules_published: rulesPublished, published: Number(r?.published ?? 0), unchecked: Number(r?.unchecked ?? 0), met: false };
    s.met = complete && rulesPublished && s.published > 0 && s.unchecked === 0;
    out.push(s);
  }
  const qualifying = out.filter((s) => s.met).map((s) => s.jurisdiction);
  return { met: qualifying.length >= 1, qualifying, jurisdictions: out, published: out.reduce((a, s) => a + s.published, 0), period: PERIOD };
}

/** Applies the threshold: lists the database and writes the site's switch file (or empties both). */
export async function applyLive(db: Pick<Db, 'query'>, o: { file?: string | null; contentFile?: string; dryRun?: boolean } = {}) {
  const s = await liveStatus(db, { contentFile: o.contentFile });
  if (!o.dryRun) {
    await db.query(`UPDATE ds_datasets SET public = $1, updated_by = 'public-procurement-live', updated_at = now() WHERE id = 'public-procurement' AND status = 'in_development' AND public <> $1`, [s.met]);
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
