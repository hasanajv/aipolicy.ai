// Reconciliation of Research & Analysis against the databases' own lists (owner's main ask, 1 Dec 2026).
//
// For each jurisdiction, every row of "Compare jurisdictions" that names its database list (definitions.ts COMPARE_ROWS
// `api`) is checked: the comparison's count must equal the `total` of that public list endpoint with the same filter
// (institutions: the number of items). For the trend series, every year's bar (all jurisdictions, and per jurisdiction)
// must equal the list endpoint with that year (TREND_SERIES `api`). Run it against a server on a COPY of the data:
//
//   npx tsx scripts/analysis-reconcile.mts http://localhost:8833 [EU,US,GB,CN,DE,FR,NL,CA,JP,BR,IN]
//
// Prints every check and a summary; exit code 1 if any number differs. Read-only (GET requests only).
import { COMPARE_ROWS, TREND_SERIES } from '../src/modules/analysis/definitions.js';

const base = (process.argv[2] ?? 'http://localhost:8833').replace(/\/$/, '');
const codes = (process.argv[3] ?? 'EU,US,GB,CN,DE,FR,NL,CA,JP,BR,IN').split(',');
const get = async (path: string) => {
  for (let k = 0; k < 4; k++) {
    const r = await fetch(base + path);
    if (r.status === 429) { await new Promise((ok) => setTimeout(ok, 15_000)); continue; }
    if (!r.ok) throw new Error(`${r.status} ${path}`);
    return r.json() as Promise<any>;
  }
  throw new Error(`rate limited: ${path}`);
};
const totalOf = (d: any) => (typeof d.total === 'number' ? d.total : Array.isArray(d.items) ? d.items.length : NaN);
const listPath = (api: string) => `${api}${api.includes('?') ? '&' : '?'}pageSize=1&facets=0`;

let checks = 0;
const bad: string[] = [];
const check = (what: string, ours: number, theirs: number) => {
  checks++;
  const ok = ours === theirs;
  if (!ok) bad.push(`${what}: comparison ${ours}, database list ${theirs}`);
  console.log(`${ok ? 'ok  ' : 'DIFF'} ${what}: ${ours}${ok ? '' : ` ≠ ${theirs}`}`);
};

for (const code of codes) {
  const d = await get(`/v1/analysis/comparison?j=${code}`);
  const j = d.jurisdictions[0];
  for (const row of COMPARE_ROWS) {
    if (!row.api) continue;
    const cell = j.cells[row.id];
    if (!cell) continue;   // law_via_eu for a non-member
    const theirs = totalOf(await get(listPath(row.api.replace(/\{code\}/g, code))));
    check(`${code} ${row.id}`, cell.n, theirs);
    // The records shown under a count are some of the records counted, never more.
    if (cell.items.length > cell.n) bad.push(`${code} ${row.id}: ${cell.items.length} records shown for a count of ${cell.n}`);
  }
}

// Trend series: every year (all jurisdictions) and, for three jurisdictions, every year of theirs.
const year = new Date().getUTCFullYear();
for (const sel of ['', ...codes.slice(0, 3)]) {
  const t = await get(`/v1/analysis/trends${sel ? `?j=${sel}` : ''}`);
  for (const [id, s] of Object.entries<any>(t.series)) {
    const api = TREND_SERIES[id]?.api;
    if (!api) continue;
    for (const p of s.points) {
      if (p.year > year) continue;
      const path = api.replace(/\{year\}/g, String(p.year)) + (sel ? `&country=${sel}` : '');
      check(`trends ${sel || 'all'} ${id} ${p.year}`, p.n, totalOf(await get(listPath(path))));
    }
  }
}

console.log(`\n${checks} checks, ${bad.length} difference(s).`);
for (const b of bad) console.log(' - ' + b);
process.exit(bad.length ? 1 : 0);
