// The go-live threshold of the Commitments Tracker (Monday prompt of 7 Dec 2026, Phase 2 B; docs/COMMITMENTS-TRACKER.md §6):
// "all promises of the 2023 and 2024 commitments recorded and checked". Concretely: for EVERY signatory of the July and
// September 2023 White House voluntary commitments (instrument_key us_voluntary_2023) and of the May 2024 Frontier AI Safety
// Commitments (seoul_frontier_2024, including the organisations added later), and for EVERY numbered item of that
// instrument (8 each: the White House commitments 1–8, the Seoul commitments I–VIII), at least one PUBLISHED promise whose
// independent check PASSED. The signatory lists are the platform's curated instrument list
// (modules/datasets/safety-commitments/instruments.ts, read from the official pages); names are matched through its alias list.
//
//   npm run commitments-tracker:live [-- <site content file>] [--dry-run]
//
// When met: ds_datasets.public = true and site/src/content/commitments-tracker-live.json lists the instruments — features.json
// "commitmentsTracker" is on exactly while that list has an entry (onWhenData). Below the threshold both stay off, so an
// empty or partial tracker is never shown. Read-only on the records.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { INSTRUMENTS, canonicalDeveloper } from '../modules/datasets/safety-commitments/instruments.js';

/** The instruments the threshold covers, with the number of numbered items each has. */
export const THRESHOLD_INSTRUMENTS = [
  { key: 'us_voluntary_2023', label: 'White House voluntary commitments (July and September 2023)', items: 8 },
  { key: 'seoul_frontier_2024', label: 'Frontier AI Safety Commitments (Seoul, May 2024)', items: 8 },
] as const;
export const SITE_FILE = fileURLToPath(new URL('../../../site/src/content/commitments-tracker-live.json', import.meta.url));
export const SITE_NOTE = 'Written by api/src/jobs/commitments-tracker-live.ts from the database: the instruments of the Commitments Tracker, listed only once every promise of the 2023 and 2024 commitments is recorded and checked (the go-live threshold); empty before. features.json "commitmentsTracker" is on exactly while this list has an entry (onWhenData). Do not edit by hand.';

const ROMAN: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10 };
/** "Commitment III", "3", "3. Security testing", "VIII" → 3 / 8; null when the item has no number. */
export function itemNumber(v: unknown): number | null {
  const s = String(v ?? '').trim().toLowerCase().replace(/^(commitment|item|outcome\s*\d+\s*[,:-]?\s*commitment)\s*/, '');
  const n = s.match(/^(\d{1,2})\b/);
  if (n) return Number(n[1]);
  const r = s.match(/^([ivx]{1,4})\b/);
  return r ? ROMAN[r[1]!] ?? null : null;
}
/** The signatories of an instrument key, by canonical name (from the curated instrument list). */
export function signatories(key: string): string[] {
  return [...new Set(INSTRUMENTS.filter((i) => i.code === key).flatMap((i) => i.signatories.map((s) => canonicalDeveloper(s.name))))].sort();
}

export interface LiveStatus {
  met: boolean; expected: number; covered: number; published: number;
  instruments: { key: string; label: string; signatories: number; items: number; expected: number; covered: number; missing: { organisation: string; items: number[] }[] }[];
}

export async function liveStatus(db: Pick<Db, 'query'>): Promise<LiveStatus> {
  const rows = (await db.query<{ org: string; key: string; item: string }>(`SELECT x.organisation_name AS org, x.instrument_key AS key, x.instrument_item AS item
      FROM obs_records o JOIN ctr_promises x ON x.id = o.id WHERE o.dataset = 'commitments-tracker' AND o.state = 'published' AND x.check_status = 'passed'`)).rows;
  const have = new Set(rows.map((r) => `${r.key}|${canonicalDeveloper(String(r.org ?? '')).toLowerCase()}|${itemNumber(r.item)}`));
  const instruments = THRESHOLD_INSTRUMENTS.map((t) => {
    const orgs = signatories(t.key);
    const missing = orgs.map((org) => ({ organisation: org, items: Array.from({ length: t.items }, (_, i) => i + 1).filter((n) => !have.has(`${t.key}|${org.toLowerCase()}|${n}`)) })).filter((m) => m.items.length);
    const expected = orgs.length * t.items;
    return { key: t.key, label: t.label, signatories: orgs.length, items: t.items, expected, covered: expected - missing.reduce((a, m) => a + m.items.length, 0), missing };
  });
  const expected = instruments.reduce((a, i) => a + i.expected, 0), covered = instruments.reduce((a, i) => a + i.covered, 0);
  const published = Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM obs_records WHERE dataset = 'commitments-tracker' AND state = 'published'`)).rows[0]!.n);
  return { met: expected > 0 && covered === expected, expected, covered, published, instruments };
}

/** Applies the threshold: lists the dataset and writes the site's switch file (or empties both). */
export async function applyLive(db: Pick<Db, 'query'>, o: { file?: string | null; dryRun?: boolean } = {}) {
  const s = await liveStatus(db);
  if (!o.dryRun) {
    await db.query(`UPDATE ds_datasets SET public = $1, updated_by = 'commitments-tracker-live', updated_at = now() WHERE id = 'commitments-tracker' AND status = 'in_development' AND public <> $1`, [s.met]);
    if (o.file !== null) fs.writeFileSync(o.file ?? SITE_FILE, `${JSON.stringify({ _note: SITE_NOTE, instruments: s.met ? s.instruments.map((i) => ({ key: i.key, promises: i.expected })) : [] }, null, 1)}\n`);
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
