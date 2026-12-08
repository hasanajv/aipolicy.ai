// Search and browse of the public office index (Monday prompt of 7 Dec 2026, Phase 9 A.1; docs/OFFICE-LOOKUP.md).
// Runs entirely in the reader's browser over the published index file: the words typed are never sent to a server and
// never stored, not even anonymously. Pure functions, no dependencies (tested in api/test/office-lookup.test.ts).
//
// What a search forgives: accents (Zurich = Zürich, ß = ss), letter case and punctuation, any written form or language
// the register uses, abbreviations (BAZG, OFDF, UDSC), small typos (one letter wrong, missing, extra or swapped in a word
// of 4 letters or more; two in a word of 8 or more) and partial names ("Steueramt", "tax", "Utrecht").
// Results are never ranked by any judgement of the office: by how well the name matches, then alphabetically.

/** Lower case, accents removed, ß → ss, every other character that is not a letter or digit → one space. */
export function fold(s) {
  return String(s ?? '').toLowerCase().replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/œ/g, 'oe').replace(/ł/g, 'l')
    .normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
const words = (s) => fold(s).split(' ').filter(Boolean);

/** Optimal string alignment distance (Levenshtein with adjacent swaps), stopped early above `max`. */
export function editDistance(a, b, max = 2) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev2 = new Array(b.length + 1).fill(0), prev = Array.from({ length: b.length + 1 }, (_, j) => j), cur = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    let rowMin = cur[0];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], prev2[j - 2] + 1);
      if (cur[j] < rowMin) rowMin = cur[j];
    }
    if (rowMin > max) return max + 1;
    for (let j = 0; j <= b.length; j++) { prev2[j] = prev[j]; prev[j] = cur[j]; }
  }
  return prev[b.length];
}
const allowed = (w) => (w.length >= 8 ? 2 : w.length >= 4 ? 1 : 0);

/** How well one query word matches one word of a name: 3 exact, 2 start of the word or inside a compound, 1 typo, 0 none. */
function wordScore(q, w) {
  if (q === w) return 3;
  if (w.startsWith(q) || (q.length >= 4 && w.includes(q))) return 2;
  const k = allowed(q);
  if (k && (editDistance(q, w, k) <= k || (w.length > q.length && editDistance(q, w.slice(0, q.length), k) <= k))) return 1;
  return 0;
}

/** Prepares an index entry once: the folded words of every written form, the abbreviations, the region and type label. */
export function prepare(o) {
  const forms = [o.name, ...(o.names ?? []).map((n) => (typeof n === 'string' ? n : n.name)), o.parent].filter(Boolean);
  return {
    o,
    forms: forms.map((f) => ({ full: fold(f), words: words(f) })),
    abbr: (o.abbreviations ?? []).map(fold),
    extra: words([o.region_name ?? o.region ?? '', o.type_label ?? ''].join(' ')),
    sort: fold(o.name),
  };
}

/** Scores one prepared entry against a query; 0 = no match. Every query word must match something. */
export function scoreEntry(p, query) {
  const qf = fold(query);
  if (!qf) return 0;
  if (p.abbr.includes(qf)) return 100;
  let best = 0;
  for (const f of p.forms) {
    if (f.full === qf) return 90;
    if (f.full.startsWith(qf)) best = Math.max(best, 70);
    else if (qf.length >= 3 && f.full.includes(qf)) best = Math.max(best, 60);
  }
  if (best) return best;
  const qw = qf.split(' ');
  let total = 0;
  for (const q of qw) {
    let s = 0;
    for (const a of p.abbr) if (a === q) s = Math.max(s, 3); else if (allowed(q) && a.length >= 4 && editDistance(q, a, 1) <= 1) s = Math.max(s, 1);
    for (const f of p.forms) for (const w of f.words) { s = Math.max(s, wordScore(q, w)); if (s === 3) break; }
    if (!s) for (const w of p.extra) s = Math.max(s, wordScore(q, w) ? 1 : 0);
    if (!s) return 0;
    total += s;
  }
  return Math.round((10 * total) / qw.length);
}

/** Searches prepared entries; `country` limits to one country the reader chose (no location is ever detected). */
export function search(prepared, query, { country = null, limit = 50 } = {}) {
  const out = [];
  for (const p of prepared) {
    if (country && p.o.jurisdiction !== country) continue;
    const s = scoreEntry(p, query);
    if (s) out.push([s, p]);
  }
  out.sort((a, b) => b[0] - a[0] || (a[1].sort < b[1].sort ? -1 : a[1].sort > b[1].sort ? 1 : 0));
  return out.slice(0, limit).map(([, p]) => p.o);
}

export const LEVEL_ORDER = ['supranational', 'national', 'regional', 'local', 'other_public'];
/** Browse: country → level of government → region → office, each sorted alphabetically (levels in their fixed order). */
export function browse(offices) {
  const byCountry = new Map();
  for (const o of offices) {
    if (!byCountry.has(o.jurisdiction)) byCountry.set(o.jurisdiction, new Map());
    const levels = byCountry.get(o.jurisdiction);
    if (!levels.has(o.level)) levels.set(o.level, new Map());
    const regions = levels.get(o.level);
    const r = o.region_name || o.region || '';
    if (!regions.has(r)) regions.set(r, []);
    regions.get(r).push(o);
  }
  const alpha = (a, b) => fold(a).localeCompare(fold(b));
  return [...byCountry.entries()].map(([country, levels]) => ({
    country, country_name: offices.find((o) => o.jurisdiction === country)?.country_name ?? country,
    levels: [...levels.entries()].sort((a, b) => LEVEL_ORDER.indexOf(a[0]) - LEVEL_ORDER.indexOf(b[0])).map(([level, regions]) => ({
      level,
      regions: [...regions.entries()].sort((a, b) => alpha(a[0], b[0])).map(([region, list]) => ({ region, offices: [...list].sort((a, b) => alpha(a.name, b.name)) })),
    })),
  })).sort((a, b) => alpha(a.country_name, b.country_name));
}
