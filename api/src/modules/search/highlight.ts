// Highlighting for the public search (WP2.3; docs/SEARCH.md §9). Pure functions, no database, no AI.
//
// The index matches whole words and word beginnings over folded text (aip_search_fold: lower case, accents and ligatures
// folded). Highlighting follows the same rule on the original text: a word of the text is marked when its folded form
// begins with a folded query word ("sao" marks "São", "transp" marks "Transparency", "acts" never marks "Facts").
// Output is HTML-escaped text in which only <mark>…</mark> is markup, so a client can insert it as HTML safely.

const LIGATURES: Record<string, string> = { 'ß': 'ss', 'ẞ': 'ss', 'æ': 'ae', 'Æ': 'ae', 'œ': 'oe', 'Œ': 'oe', 'þ': 'th', 'Þ': 'th', 'ø': 'o', 'Ø': 'o', 'đ': 'd', 'Đ': 'd',
  'ł': 'l', 'Ł': 'l', 'ı': 'i', 'ð': 'd', 'Ð': 'd', 'ħ': 'h', 'Ħ': 'h', 'ŧ': 't', 'Ŧ': 't' };
/** The JavaScript counterpart of aip_search_fold for one word: ligatures, then accents removed, lower case. */
export function foldWord(s: string): string {
  return s.replace(/[ßẞæÆœŒþÞøØđĐłŁıðÐħĦŧŦ]/g, (c) => LIGATURES[c] ?? c).normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase();
}

const WORD = /[\p{L}\p{N}]+/gu;
/** The folded words of a query, as the index reads them (punctuation is a separator; one-letter words are ignored). */
export function queryWords(q: string, extra: string[] = []): string[] {
  const out = new Set<string>();
  for (const s of [q, ...extra]) for (const m of s.matchAll(WORD)) { const w = foldWord(m[0]); if (w.length > 1) out.add(w); }
  return [...out].slice(0, 30);
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const hits = (word: string, qw: string[]) => { const f = foldWord(word); return qw.some((w) => f.startsWith(w)); };

/** The text, HTML-escaped, with every word that begins with a query word wrapped in <mark>. */
export function markWords(text: string, qw: string[]): string {
  if (!text) return '';
  let out = '', last = 0;
  for (const m of text.matchAll(WORD)) {
    if (!qw.length || !hits(m[0], qw)) continue;
    out += esc(text.slice(last, m.index)) + '<mark>' + esc(m[0]) + '</mark>';
    last = m.index! + m[0].length;
  }
  return out + esc(text.slice(last));
}

const clean = (t: unknown) => String(t ?? '').replace(/[#*_`>]+/g, ' ').replace(/\s+/g, ' ').trim();
/** Index of the first word of the text that matches, or -1. */
function firstHit(text: string, qw: string[]): number {
  for (const m of text.matchAll(WORD)) if (hits(m[0], qw)) return m.index!;
  return -1;
}

/**
 * A plain-text passage of at most `max` characters around the first matching word of the first text that has one
 * (summary before body), cut at word boundaries with "…" where text was left out. Null when no text matches.
 */
export function passage(texts: unknown[], qw: string[], max = 220): string | null {
  if (!qw.length) return null;
  for (const raw of texts) {
    const t = clean(raw);
    const at = t ? firstHit(t, qw) : -1;
    if (at < 0) continue;
    if (t.length <= max) return t;
    let start = Math.max(0, at - Math.floor(max / 4));
    if (start > 0) { const sp = t.indexOf(' ', start); start = sp >= 0 && sp < at ? sp + 1 : start; }
    let end = Math.min(t.length, start + max - 2);
    if (end < t.length) { const sp = t.lastIndexOf(' ', end); if (sp > at) end = sp; }
    return (start > 0 ? '…' : '') + t.slice(start, end).replace(/[\s,;:–-]+$/, '') + (end < t.length ? '…' : '');
  }
  return null;
}

/** Highlighted title and passage of one result. `fallback` is the plain snippet the result already carries. */
export function highlightOf(title: string, texts: unknown[], fallback: string, qw: string[]) {
  return { title: markWords(title ?? '', qw), snippet: markWords(passage(texts, qw) ?? fallback ?? '', qw) };
}
