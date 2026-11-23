// M5.7 Search v2: approved synonyms for /v1/search (migration 194; docs/SEARCH.md §8).
//
// Only rows a person approved are applied. With none approved (the state after the migration: the seed is proposed
// only) the search runs exactly as before. A synonym widens a query: a word, or a run of words, that equals an approved
// term also matches the expressions it stands for — "GDPR" finds "General Data Protection Regulation". The expansion
// is built over the folded words (the index's own folding), every expansion word is reduced to letters and digits, and
// a multi-word expression must occur as a phrase.
import type { Db } from '../../db.js';

let cache: { at: number; db: Db; map: Map<string, string[]> } | null = null;
export const clearSynonymCache = () => { cache = null; };

/** term_fold → expressions (folded), approved rows only. A missing table (older database) reads as none. */
export async function approvedSynonyms(db: Db): Promise<Map<string, string[]>> {
  if (cache && cache.db === db && Date.now() - cache.at < 60_000) return cache.map;
  const rows = (await db.query<{ t: string; e: string }>(`SELECT term_fold AS t, expands_fold AS e FROM search_synonyms WHERE state = 'approved' ORDER BY id`).catch(() => ({ rows: [] as { t: string; e: string }[] }))).rows;
  const map = new Map<string, string[]>();
  for (const r of rows) map.set(r.t, [...(map.get(r.t) ?? []), r.e]);
  cache = { at: Date.now(), db, map };
  return map;
}

const clean = (s: string) => s.replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/).filter((w) => w.length > 1);
const conj = (ws: string[], prefix: boolean, op: ' & ' | ' <-> ') => ws.map((w) => (prefix ? `${w}:*` : w)).join(op);

/**
 * The prefix and whole-word tsquery texts for already-folded query words, with approved synonyms expanded.
 * Without a matching synonym the result equals the plain queries (`w1:* & w2:*`, `w1 & w2`).
 */
export function expandQuery(words: string[], syn: Map<string, string[]>): { prefix: string | null; whole: string | null; expanded: string[] } {
  if (!words.length) return { prefix: null, whole: null, expanded: [] };
  const maxLen = Math.max(1, ...[...syn.keys()].map((k) => k.split(' ').length));
  const prefix: string[] = [], whole: string[] = [], expanded: string[] = [];
  for (let i = 0; i < words.length;) {
    let hit = 0;
    for (let n = Math.min(maxLen, words.length - i); n >= 1; n--) if (syn.has(words.slice(i, i + n).join(' '))) { hit = n; break; }
    if (!hit) { prefix.push(`${words[i]}:*`); whole.push(words[i]!); i++; continue; }
    const term = words.slice(i, i + hit), alts = (syn.get(term.join(' ')) ?? []).map(clean).filter((x) => x.length);
    expanded.push(term.join(' '));
    const own = (p: boolean) => (term.length > 1 ? `(${conj(term, p, ' & ')})` : p ? `${term[0]}:*` : term[0]!);
    prefix.push(`(${[own(true), ...alts.map((a) => `(${conj(a, true, ' <-> ')})`)].join(' | ')})`);
    whole.push(`(${[own(false), ...alts.map((a) => `(${conj(a, false, ' <-> ')})`)].join(' | ')})`);
    i += hit;
  }
  return { prefix: prefix.join(' & '), whole: whole.join(' & '), expanded };
}
