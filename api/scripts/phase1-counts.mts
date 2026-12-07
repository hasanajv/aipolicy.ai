// Phase 1 record counts, before and after the regrouping into 8 databases and 4 observatories (docs/PHASE1-PLAN.md §5).
//
//   DATABASE_URL=pglite://<COPY of the preview database folder> npx tsx scripts/phase1-counts.mts [--compare <before.txt>]
//
// Run it on a COPY of the preview database, never the original folder (it applies pending migrations first, as
// docs/COVERAGE.md does). Read-only otherwise: it only counts.
//
// 1. Per old dataset id: the rows of its own table(s), split into published-reviewed (a person reviewed the record:
//    human_review = individually_reviewed, or a confirmed Governance value), published-awaiting-review (published, no
//    individual review recorded) and every other state as stored (candidate, in_review, rejected, ...).
// 2. When src/modules/datasets/grouping.ts exists (after the regrouping): the same rows mapped to the new 8 + 4 grouping,
//    with the observatory views counted separately (views over records, never added to totals) and the geopolitics
//    records that fit neither observatory 1 nor 2 listed by id (written to <out>.hidden-geopolitics.json).
// 3. Asserts that the rows per table are the same in both tables (nothing lost, nothing counted twice), and with
//    --compare, that the per-table totals equal those of the earlier run (the JSON line at the end of its output).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../src/open-db.js';
import { migrate } from '../src/migrate.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const url = process.env.DATABASE_URL;
if (!url || url === 'pglite://memory') { console.error('phase1-counts: set DATABASE_URL to a COPY of the preview database (pglite://<folder>)'); process.exit(2); }
const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };

interface Row { dataset: string; table: string; total: number; reviewed: number | null; awaiting: number; other: Record<string, number> }

const db = await openDb(url);
const out: string[] = [];
const say = (s = '') => { out.push(s); console.log(s); };
try {
  await migrate(db);
  const has = async (t: string) => (await db.query(`SELECT to_regclass($1) AS t`, [t])).rows[0]?.t != null;
  const q = async (sql: string, p: unknown[] = []) => (await db.query<any>(sql, p)).rows;
  const REVIEWED = (type: string, id: string) => `EXISTS (SELECT 1 FROM ev_verification v WHERE v.current AND v.subject_type = ${type} AND v.subject_id = ${id}
      AND v.dimension = 'human_review' AND v.value = 'individually_reviewed')`;
  const rows: Row[] = [];
  /** state = the stored state; pub = is it public; rev = reviewed (SQL), or null when the table has no review record. */
  const count = async (dataset: string, table: string, from: string, state: string, pub: string, rev: string | null, where = 'true') => {
    if (!(await has(table))) return;
    const r = await q(`SELECT CASE WHEN ${pub} THEN CASE WHEN ${rev ?? 'false'} THEN '~reviewed' ELSE '~awaiting' END ELSE ${state} END AS k, count(*)::int AS n
      FROM ${from} WHERE ${where} GROUP BY 1`);
    const m = new Map<string, number>(r.map((x) => [String(x.k), Number(x.n)]));
    const other: Record<string, number> = {};
    for (const [k, n] of m) if (!k.startsWith('~')) other[k] = n;
    rows.push({ dataset, table, total: [...m.values()].reduce((a, b) => a + b, 0), reviewed: rev ? m.get('~reviewed') ?? 0 : null, awaiting: m.get('~awaiting') ?? 0, other });
  };

  await count('law-and-standards', 'intel_records', 'intel_records r', `r.state || CASE WHEN r.deleted_at IS NOT NULL THEN ' (deleted)' WHEN r.merged_into IS NOT NULL THEN ' (merged)' ELSE '' END`,
    `r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL`, REVIEWED(`'intel_records'`, 'r.id::text'));
  await count('law-provisions', 'lpm_cells', 'lpm_cells r', 'r.state', `r.state = 'published'`, null);
  await count('state-duties', 'sd_duties', 'sd_duties r', 'r.state', `r.state = 'published'`, null);
  await count('state-duties', 'sd_delivery', 'sd_delivery r', 'r.state', `r.state = 'published'`, null);
  await count('governance-implementation', 'gov_observations', 'gov_observations r', 'r.review_state', `r.review_state = 'confirmed'`, 'true');
  await count('algorithm-register', 'algo_systems', 'algo_systems r', `CASE WHEN r.withdrawn_at IS NOT NULL THEN 'withdrawn' ELSE 'hidden' END`,
    `r.hidden_at IS NULL AND r.withdrawn_at IS NULL`, REVIEWED(`'algo_systems'`, 'r.id::text'));
  await count('incident-map', 'im_cases', 'im_cases r', 'r.state', `r.state = 'published'`, REVIEWED(`'im_cases'`, 'r.id::text'));
  await count('bias-registry', 'reports', 'reports r', 'r.status', `r.status = 'published'`, null);
  for (const d of (await q(`SELECT DISTINCT dataset FROM obs_records ORDER BY 1`)).map((x) => String(x.dataset)))
    await count(d, 'obs_records', 'obs_records r', 'r.state', `r.state = 'published'`, REVIEWED('r.record_type', 'r.id::text'), `r.dataset = '${d.replace(/'/g, "''")}'`);

  const fmtOther = (o: Record<string, number>) => Object.entries(o).sort().map(([k, n]) => `${k} ${n}`).join(', ') || '-';
  say(`# Phase 1 record counts (${new Date().toISOString()})`);
  say(`Database: ${url.startsWith('pglite') ? 'PGlite copy of the preview database' : 'PostgreSQL'}; migrations applied first.`);
  say('');
  say('## Per old dataset (rows of its own table)');
  say('dataset | table | total | published reviewed | published awaiting review | other states');
  for (const r of rows) say(`${r.dataset} | ${r.table} | ${r.total} | ${r.reviewed ?? 'n/a'} | ${r.awaiting} | ${fmtOther(r.other)}`);
  const perTable: Record<string, number> = {};
  for (const r of rows) perTable[r.table] = (perTable[r.table] ?? 0) + r.total;
  const grand = Object.values(perTable).reduce((a, b) => a + b, 0);
  say(`Total rows: ${grand} (${Object.entries(perTable).map(([t, n]) => `${t} ${n}`).join(', ')})`);

  // ---------------------------------------------------------------- the new grouping (after the regrouping only)
  let grouping: any = null;
  try { grouping = await import('../src/modules/datasets/grouping.js'); } catch { /* before the regrouping */ }
  let ok = true;
  if (grouping) {
    const { DATABASES, OBSERVATORIES, RESEARCH_PLACES, placeOf, HIDDEN_GEOPOLITICS_DRAWS = [] } = grouping;
    say('');
    say('## The new grouping (same rows)');
    say('place | name | made from | total | published reviewed | published awaiting review | not published');
    const bucket = new Map<string, { total: number; reviewed: number; awaiting: number; other: number; from: Set<string> }>();
    const add = (key: string, r: Row) => {
      const b = bucket.get(key) ?? { total: 0, reviewed: 0, awaiting: 0, other: 0, from: new Set<string>() };
      b.total += r.total; b.reviewed += r.reviewed ?? 0; b.awaiting += r.awaiting; b.other += Object.values(r.other).reduce((a, c) => a + c, 0); b.from.add(r.dataset);
      bucket.set(key, b);
    };
    // observatory-developments are filed by their old observatory column; split them the same way
    const devs = (await has('obd_developments')) ? await q(`SELECT o.state, coalesce(d.observatory, '(none)') AS observatory, count(*)::int AS n, sum(CASE WHEN o.state = 'published' AND (SELECT count(*) FROM ev_verification v WHERE v.current AND v.subject_type = o.record_type AND v.subject_id = o.id AND v.dimension = 'human_review' AND v.value = 'individually_reviewed')::int > 0 THEN 1 ELSE 0 END)::int AS rev FROM obs_records o
        LEFT JOIN obd_developments d ON d.id = o.id WHERE o.dataset = 'observatory-developments' GROUP BY 1, 2`) : [];
    const sm = (await has('ogm_measures')) ? await q(`SELECT o.state, coalesce(m.track, '(none)') AS track, count(*)::int AS n, sum(CASE WHEN o.state = 'published' AND (SELECT count(*) FROM ev_verification v WHERE v.current AND v.subject_type = o.record_type AND v.subject_id = o.id AND v.dimension = 'human_review' AND v.value = 'individually_reviewed')::int > 0 THEN 1 ELSE 0 END)::int AS rev FROM obs_records o
        LEFT JOIN ogm_measures m ON m.id = o.id WHERE o.dataset = 'strategic-measures' GROUP BY 1, 2`) : [];
    const split = (dataset: string, parts: any[], keyOf: (p: any) => string) => {
      for (const p of parts) add(keyOf(p), { dataset: `${dataset}:${p.observatory ?? p.track}`, table: 'obs_records', total: p.n, reviewed: p.rev ?? 0, awaiting: p.state === 'published' ? p.n - (p.rev ?? 0) : 0, other: p.state === 'published' ? {} : { [p.state]: p.n } });
    };
    const perTableAfter: Record<string, number> = {};
    for (const r of rows) {
      perTableAfter[r.table] = (perTableAfter[r.table] ?? 0) + r.total;
      if (r.dataset === 'observatory-developments' && devs.length) { split(r.dataset, devs, (p) => placeOf(r.dataset, { observatory: p.observatory })); continue; }
      if (r.dataset === 'strategic-measures' && sm.length) { split(r.dataset, sm, (p) => placeOf(r.dataset, { track: p.track })); continue; }
      add(placeOf(r.dataset, {}), r);
    }
    const label = (key: string) => DATABASES.find((d: any) => d.key === key)?.name ?? OBSERVATORIES.find((o: any) => o.key === key)?.name ?? RESEARCH_PLACES.find((p: any) => p.key === key)?.name ?? key;
    const order = [...DATABASES.map((d: any) => d.key), ...OBSERVATORIES.map((o: any) => o.key), ...RESEARCH_PLACES.map((p: any) => p.key)];
    for (const k of [...order, ...[...bucket.keys()].filter((k) => !order.includes(k)).sort()]) {
      const b = bucket.get(k); if (!b) { say(`${k} | ${label(k)} | - | 0 | 0 | 0 | 0`); continue; }
      say(`${k} | ${label(k)} | ${[...b.from].join(', ')} | ${b.total} | ${b.reviewed} | ${b.awaiting} | ${b.other}`);
    }
    const after = [...bucket.values()].reduce((a, b) => a + b.total, 0);
    say(`Total rows: ${after} (before the mapping: ${grand}) ${after === grand ? 'EQUAL' : 'DIFFERENT'}`);
    ok &&= after === grand;
    for (const t of Object.keys(perTable)) ok &&= perTable[t] === perTableAfter[t];

    // observatory views (records drawn by the written rules; views, not added to totals)
    say('');
    say('## Observatory views (records drawn; not added to totals)');
    const { drawSql } = await import('../src/modules/observatories/draws.js');
    for (const o of OBSERVATORIES) for (const part of o.parts) for (const d of part.draws ?? []) {
      try {
        const n = Number((await q(`SELECT count(DISTINCT record_key)::int AS n FROM (${drawSql(d.slug, d.draw)}) x WHERE x.is_public`))[0]?.n ?? 0);
        say(`${o.key} / ${part.id} / ${d.slug}:${d.draw} | ${n} public records`);
      } catch (e) { say(`${o.key} / ${part.id} / ${d.slug}:${d.draw} | not counted (${(e as Error).message.slice(0, 80)})`); }
    }
    // geopolitics records that fit neither observatory 1 nor 2: stored, not shown, listed for the owner's decision
    const hidden: Record<string, string[]> = {};
    // draws still hidden (none since the owner's decision of 7 Dec 2026: the agreements are counted above under policy-pipeline)
    for (const d of HIDDEN_GEOPOLITICS_DRAWS) {
      try { hidden[d.draw] = (await q(`SELECT DISTINCT record_key FROM (${drawSql(d.slug, d.draw)}) x ORDER BY 1`)).map((x) => String(x.record_key)); } catch { /* draw not available */ }
    }
    if (sm.length) hidden['strategic-measures:investment'] = (await q(`SELECT o.id FROM obs_records o JOIN ogm_measures m ON m.id = o.id WHERE o.dataset = 'strategic-measures' AND m.track = 'investment' ORDER BY 1`)).map((x) => String(x.id));
    if (devs.length) hidden['observatory-developments:ai-geopolitics'] = (await q(`SELECT o.id FROM obs_records o JOIN obd_developments d ON d.id = o.id WHERE o.dataset = 'observatory-developments' AND d.observatory = 'ai-geopolitics' ORDER BY 1`)).map((x) => String(x.id));
    say('');
    say(`## Geopolitics records shown in neither observatory 1 nor 2 (stored; for the owner's decision): ${Object.entries(hidden).map(([k, v]) => `${k} ${v.length}`).join(', ') || 'none'}`);
    const o = arg('--out');
    if (o) fs.writeFileSync(`${o}.hidden-geopolitics.json`, JSON.stringify(hidden, null, 1) + '\n');
  }

  const cmp = arg('--compare');
  if (cmp) {
    const line = fs.readFileSync(path.resolve(cmp), 'utf8').split('\n').find((l) => l.startsWith('JSON: '));
    const before = line ? JSON.parse(line.slice(6)).per_table as Record<string, number> : null;
    say('');
    if (!before) { say(`Compare: no JSON line in ${cmp}`); ok = false; }
    else for (const t of new Set([...Object.keys(before), ...Object.keys(perTable)])) {
      const same = before[t] === perTable[t]; ok &&= same;
      say(`Compare ${t}: before ${before[t] ?? 0}, now ${perTable[t] ?? 0} ${same ? 'EQUAL' : 'DIFFERENT'}`);
    }
  }
  say('');
  say(`JSON: ${JSON.stringify({ per_table: perTable, rows: rows.map(({ dataset, table, total, reviewed, awaiting, other }) => ({ dataset, table, total, reviewed, awaiting, other })) })}`);
  const o = arg('--out');
  if (o) fs.writeFileSync(path.resolve(o), out.join('\n') + '\n');
  if (!ok) { console.error('phase1-counts: totals differ'); process.exitCode = 1; }
} finally { await db.close(); }
void here;
