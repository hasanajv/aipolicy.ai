// Accountability Index: a new edition after the imports of 8 Dec 2026 (core countries round 2, frontier models, the dec19b
// panel), through the normal index publication path, recorded under owner decision 19 with the delegated account and note
// of scripts/dec19-apply-2026-12-08.mts. Coordinator request of 8 Dec 2026: the published 2026-12 v2 edition still showed
// enforcement titles that named private individuals before their correction (EN-2CCD9AFF, EN-4986C513, EN-590C2E7B,
// EN-601259E2, EN-730D02DF, EN-79B20D75, EN-A279A683, EN-B9C506D7, EN-CDB22D29).
//
//   npx tsx scripts/index-edition-dec19b-2026-12-08.mts --db <DATABASE_URL> [--dry] [--report <file.json>]
//
//   1. Cached analysis results (an_computations): recomputed from the current records (analysis/engine.ts refreshAnalysis,
//      force); a cached row that still holds a title these records had before their correction is then deleted (a cache,
//      never a record: the next request recomputes it).
//   2. computeEdition (accountability-index/edition.ts) from the published records, then publishEdition by the delegated
//      account (role super_admin: "Only the owner publishes an edition by hand"), named with the decision-19 note. The
//      previous published edition of the month is superseded (kept, as every edition is).
//   3. The report compares each unit's score with the previous published edition and with v2.
import fs from 'node:fs';
import type { Db } from '../src/db.js';
import { openDb } from '../src/open-db.js';
import { audit } from '../src/admin/auth.js';
import { computeEdition, publishEdition } from '../src/modules/accountability-index/edition.js';
import { refreshAnalysis } from '../src/modules/analysis/engine.js';

const NOTE = 'approved by Claude under owner decision 19 (owner: approvals by the owner start with the January 2027 update)';
const DELEGATE = { email: 'owner-decision-19@aipolicy.invalid', name: 'Claude (AI model): December 2026 monthly approval delegated by the owner (decision 19)' };
const IDS = ['EN-2CCD9AFF', 'EN-4986C513', 'EN-590C2E7B', 'EN-601259E2', 'EN-730D02DF', 'EN-79B20D75', 'EN-A279A683', 'EN-B9C506D7', 'EN-CDB22D29'];

/** Titles the records had before their correction, as the earlier editions stored them (never printed: they name people). */
async function oldTitles(db: Db) {
  const cur = Object.fromEntries((await db.query<{ id: string; title: string }>(`SELECT id, title FROM obs_records WHERE id = ANY($1)`, [IDS])).rows.map((r) => [r.id, r.title]));
  const old = new Set<string>();
  for (const e of (await db.query<{ t: string }>(`SELECT data::text AS t FROM aai_editions`)).rows)
    for (const id of IDS) for (const m of e.t.matchAll(new RegExp(`\\{[^{}]*"${id}"[^{}]*\\}`, 'g'))) {
      const tm = m[0].match(/"title":\s*"((?:[^"\\]|\\.)*)"/);
      if (tm && tm[1] !== cur[id]) old.add(JSON.parse(`"${tm[1]}"`));
    }
  return [...old];
}
async function staleComputations(db: Db, old: string[]) {
  const rows = (await db.query<{ id: string; output: string; t: string }>(`SELECT id::text AS id, output, concat(result::text, coverage::text, config::text) AS t FROM an_computations`)).rows;
  const keys = old.map((t) => JSON.stringify(t).slice(1, -1).slice(0, 60));
  return rows.filter((r) => keys.some((k) => r.t.includes(k))).map((r) => ({ id: r.id, output: r.output }));
}
const scores = (data: any) => Object.fromEntries((data?.units ?? []).map((u: any) => [u.code, { name: u.name, scored: !!u.scored, score: u.score ?? null, rank: u.rank ?? null }]));
function compare(a: Record<string, any>, b: Record<string, any>) {
  const out: { unit: string; name: string; from: number | null; to: number | null; scored_from: boolean; scored_to: boolean }[] = [];
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[k], y = b[k];
    if (!x || !y || x.score !== y.score || x.scored !== y.scored) out.push({ unit: k, name: (y ?? x).name, from: x?.score ?? null, to: y?.score ?? null, scored_from: !!x?.scored, scored_to: !!y?.scored });
  }
  return out;
}

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const url = arg('--db') ?? process.env.DATABASE_URL;
if (!url) { console.error('Give --db.'); process.exit(2); }
const dry = process.argv.includes('--dry');
const db = await openDb(url);
try {
  const old = await oldTitles(db);
  const before = await staleComputations(db, old);
  const prev = (await db.query<any>(`SELECT id::int AS id, version, data FROM aai_editions WHERE status = 'published' ORDER BY id DESC LIMIT 1`)).rows[0];
  const v2 = (await db.query<any>(`SELECT id::int AS id, version, data FROM aai_editions WHERE edition = '2026-12-01' AND version = 2`)).rows[0];
  const report: any = { date: '2026-12-08', dry, old_titles_found: old.length, stale_computations_before: before, previous_published: prev ? { id: prev.id, version: prev.version } : null };
  if (!dry) {
    const staff = (await db.query<{ id: string; role: string }>(`SELECT id, role FROM staff_users WHERE email = $1`, [DELEGATE.email])).rows[0];
    if (!staff || staff.role !== 'super_admin') throw new Error('the delegated account (dec19-apply) is missing or not super_admin');
    const ref = await refreshAnalysis(db, { by: `${DELEGATE.name}: ${NOTE}`, mode: 'manual', force: true });
    const stale = await staleComputations(db, old);
    if (stale.length) await db.query(`DELETE FROM an_computations WHERE id = ANY($1::bigint[])`, [stale.map((s) => s.id)]);
    report.analysis = { run: ref.run_id, recomputed: Object.entries(ref.outputs).filter(([, v]) => v.recomputed).map(([k]) => k), stale_deleted: stale, stale_after: await staleComputations(db, old) };
    const e = await computeEdition(db, { by: `${DELEGATE.name}: ${NOTE}` });
    const pub = await publishEdition(db, e.id, { name: `${DELEGATE.name}: ${NOTE}`, role: staff.role });
    await audit({ db }, { id: staff.id, name: DELEGATE.name }, 'accountability_index.edition_published', String(e.id), { edition: e.edition, version: e.version, note: NOTE, reason: 'corrected enforcement titles (private individuals never named) and the records imported on 8 Dec 2026' });
    const now = (await db.query<any>(`SELECT data::text AS t FROM aai_editions WHERE id = $1`, [e.id])).rows[0].t;
    report.edition = { id: e.id, edition: String(e.edition).slice(0, 10), version: e.version, status: pub.status, published_by: pub.published_by, old_titles_in_it: old.filter((t) => now.includes(JSON.stringify(t).slice(1, -1).slice(0, 60))).length, summary: e.summary };
    report.score_changes_vs_previous = compare(scores(prev?.data), scores(e.data));
    report.score_changes_vs_v2 = compare(scores(v2?.data), scores(e.data));
  }
  console.log(JSON.stringify({ ...report, edition: report.edition && { ...report.edition, summary: undefined } }, null, 1).slice(0, 6000));
  if (arg('--report')) fs.writeFileSync(arg('--report')!, JSON.stringify(report, null, 1) + '\n');
} finally { await db.close?.(); }
