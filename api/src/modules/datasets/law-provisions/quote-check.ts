// AI Law Provision Matrix — the quotation check (docs/LAW-PROVISION-MATRIX.md §2). A quotation must occur word for word
// INSIDE the article or section the cell cites, in the official text saved when the law was coded
// (api/data/law-provisions/texts/). Letters and digits are compared; case, spacing and punctuation are ignored, because
// session laws print new text in capitals and PDF or HTML extraction breaks lines.
//
// Each saved text is cut into spans by its own heading pattern (`style`), and the cell's citation is read into span ids.
// A citation that cannot be read, or that names a span the text does not have, fails: it is never skipped.
import fs from 'node:fs';

export type TextStyle = 'eu' | 'kr' | 'jp' | 'cn' | 'us-ca' | 'us-co' | 'us-tx' | 'us-ut';
export const norm = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

const KANJI: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
/** 二十五 → 25, 十 → 10, 百一 → 101 (enough for article numbers). */
export function kanjiNumber(k: string): number {
  let n = 0, cur = 0;
  for (const ch of k) {
    if (ch === '百') { n += (cur || 1) * 100; cur = 0; } else if (ch === '十') { n += (cur || 1) * 10; cur = 0; } else cur = KANJI[ch] ?? 0;
  }
  return n + cur;
}

export interface Span { id: string; text: string }

/** Cuts a saved official text into spans (in order). A span runs from its heading to the next heading. */
export function segment(style: TextStyle, text: string, file = ''): Span[] {
  const out: Span[] = [];
  const push = (id: string, t: string) => { out.push({ id, text: t }); };
  const byLines = (head: (line: string) => string | null | undefined, start = 'front') => {
    let id = start, buf: string[] = [];
    for (const line of text.split('\n')) {
      const h = head(line);
      if (h) { push(id, buf.join('\n')); id = h; buf = []; }
      buf.push(line);
    }
    push(id, buf.join('\n'));
  };
  if (style === 'eu') byLines((l) => { const t = l.trim(); const a = /^Article (\d+[a-z]?)$/.exec(t); if (a) return `art:${a[1]}`; const x = /^ANNEX ([IVX]+)$/.exec(t); return x ? `annex:${x[1]}` : null; });
  else if (style === 'kr') {
    let pre = '';
    byLines((l) => {
      const add = /^\s*부\s*칙\s*<법률 제(\d+)호/.exec(l);
      if (add) { pre = `add${add[1]}`; return pre; }
      const a = /^제(\d+)조(?:의(\d+))?\s*\(/.exec(l);
      if (a) return `${pre ? pre + ':' : ''}art:${a[1]}${a[2] ? '-' + a[2] : ''}`;
      // an addendum without articles is one block; a new chapter heading ends an article
      return /^\s*제\d+장 /.test(l) ? 'chapter' : null;
    });
    // an addendum's whole text is also citable as one span
    for (const p of new Set(out.map((s) => /^add\d+/.exec(s.id)?.[0]).filter(Boolean) as string[])) push(`${p}:all`, out.filter((s) => s.id.startsWith(p)).map((s) => s.text).join('\n'));
  } else if (style === 'jp') {
    let pre = '';
    byLines((l) => {
      const t = l.trim();
      if (/^附\s*則$/.test(t)) { pre = 'sup:'; return 'sup'; }
      const a = /^第([一二三四五六七八九十百]+)条$/.exec(t);
      return a ? `${pre}art:${kanjiNumber(a[1]!)}` : /^第[一二三四五六七八九十]+章/.test(t) ? 'chapter' : null;
    });
  } else if (style === 'cn') byLines((l) => { const a = /^\s*第([一二三四五六七八九十百]+)条/.exec(l); return a ? `art:${kanjiNumber(a[1]!)}` : /^\s*第[一二三四五六七八九十]+章/.test(l) ? 'chapter' : null; });
  else if (style === 'us-ca') {
    if (/law/.test(file)) { push('history', text); return out; }
    // headings sit at the end of a line ("22757.11." / "SEC. 5.") in the bulk-data text
    const re = /(?:^|[^\d.])((?:22757\.1\d|1107(?:\.\d)?|11546\.8)\.)[ \t]*\n|(SEC(?:TION)?\. ?(\d+)\.)/g;
    let last = 0, id = 'front', m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      const at = m[1] ? m.index + m[0].indexOf(m[1]) : m.index;
      push(id, text.slice(last, at)); last = at;
      id = m[1] ? `sec:${m[1].replace(/\.$/, '')}` : `act:${m[3]}`;
    }
    push(id, text.slice(last));
  } else if (style === 'us-co') byLines((l) => { const a = /^\s*(6-1-17\d\d)\. /.exec(l); if (a) return `sec:${a[1]}`; const s = /^\s*SECTION (\d+)\./.exec(l); return s ? `act:${s[1]}` : null; });
  else if (style === 'us-tx') byLines((l) => { const a = /^Sec\. (\d{3,4}\.\d{3,4})\./.exec(l); if (a) return `sec:${a[1]}`; const s = /^SECTION (\d+)\./.exec(l); return s ? `act:${s[1]}` : /^(CHAPTER|SUBCHAPTER) /.test(l) ? 'chapter' : null; });
  else if (style === 'us-ut') {
    byLines((l) => { const a = /^\s*(13-7\d[a-z]?-\d{3}|63I-2-213)[ .]/.exec(l); return a ? `sec:${a[1]}` : /^\s*Part \d/.test(l) ? 'part' : null; });
    push('doc', text);
  }
  return out;
}

/** The span ids a citation names. `order` (the ids of the text, in order) expands ranges such as "Articles 24–26". */
export function citedSpans(style: TextStyle, articles: string, order: string[]): string[] {
  const ids = new Set<string>();
  const range = (a: string, b: string) => { const i = order.indexOf(a), j = order.lastIndexOf(b); if (i >= 0 && j >= i) for (const x of order.slice(i, j + 1)) if (/^(sec|art):/.test(x)) ids.add(x); else if (false) ids.add(x); ids.add(a); ids.add(b); };
  const numbers = (part: string, pre: string) => {
    const s = part.replace(/\([^)]*\)/g, ' ');
    for (const m of s.matchAll(/(\d+(?:-\d+)?[a-z]?)\s*[–—]\s*(\d+(?:-\d+)?[a-z]?)/g)) range(`${pre}art:${m[1]}`, `${pre}art:${m[2]}`);
    for (const m of s.matchAll(/(?<![\d-])(\d+(?:-\d+)?[a-z]?)(?![\d])/g)) ids.add(`${pre}art:${m[1]}`);
  };
  for (const raw of articles.split(';')) {
    const part = raw.trim();
    if (!part) continue;
    if (style === 'eu') { for (const m of part.matchAll(/Annex ([IVX]+)/g)) ids.add(`annex:${m[1]}`); numbers(part.replace(/Annex [IVX]+/g, ' '), ''); }
    else if (style === 'kr') {
      const add = /Addenda \(Act No\. (\d+)\)(.*)$/.exec(part);
      if (add) { const a = /Article (\d+)/.exec(add[2]!); ids.add(a ? `add${add[1]}:art:${a[1]}` : `add${add[1]}:all`); } else numbers(part, '');
    } else if (style === 'jp') numbers(part.replace(/Supplementary Provisions,?/, ''), /Supplementary/.test(part) ? 'sup:' : '');
    else if (style === 'cn') numbers(part, '');
    else {
      if (/history note/i.test(part)) ids.add('history');
      if (/effective-date line/i.test(part)) ids.add('doc');
      const act = /(?:Sec\.|Section) (\d+)(?:\([^)]*\))*(?:, \([^)]*\))* of the Act/.exec(part);
      if (act) ids.add(`act:${act[1]}`);
      const s = part.replace(/\([^)]*\)/g, ' ');
      const tok = /(\d{3,5}(?:\.\d{1,4})+|6-1-\d{4}|13-7\d[a-z]?-\d{3}|63I-2-213|\b1107\b)/g;
      for (const m of s.matchAll(new RegExp(`${tok.source}\\s*[–—]\\s*${tok.source}`, 'g'))) range(`sec:${m[1]}`, `sec:${m[2]}`);
      for (const m of s.matchAll(tok)) ids.add(`sec:${m[1]!.replace(/\.$/, '')}`);
    }
  }
  return [...ids];
}

export interface QuoteProblem { law: string; provision: string; problem: string }
export interface LawTexts { key: string; style: TextStyle; files: string[] }

/** Checks every quoted cell of one law against the saved texts in `dir`. */
export function checkLawQuotes(law: LawTexts, cells: { provision: string; articles?: string | null; quote?: string | null }[], dir: URL | string): QuoteProblem[] {
  const base = typeof dir === 'string' ? dir : dir.pathname;
  const spans = law.files.flatMap((f) => segment(law.style, fs.readFileSync(`${base.replace(/\/$/, '')}/${f}`, 'utf8'), f));
  const order = spans.map((s) => s.id);
  const byId = new Map<string, string>();
  for (const s of spans) byId.set(s.id, (byId.get(s.id) ?? '') + norm(s.text));
  const out: QuoteProblem[] = [];
  for (const c of cells) {
    if (!c.quote) continue;
    const ids = citedSpans(law.style, c.articles ?? '', order);
    const known = ids.filter((i) => byId.has(i));
    if (!ids.length) { out.push({ law: law.key, provision: c.provision, problem: `the citation "${c.articles}" could not be read` }); continue; }
    if (!known.length) { out.push({ law: law.key, provision: c.provision, problem: `none of the cited parts (${ids.join(', ')}) was found in the saved text` }); continue; }
    const q = norm(c.quote);
    if (!known.some((i) => byId.get(i)!.includes(q))) out.push({ law: law.key, provision: c.provision, problem: `the quotation does not occur inside the cited part (${known.join(', ')})` });
  }
  return out;
}
