// AI Law Provision Matrix — the quotation check (docs/LAW-PROVISION-MATRIX.md §2). A quotation must occur word for word
// INSIDE the article or section the cell cites, in the official text saved when the law was coded
// (api/data/law-provisions/texts/). Letters and digits are compared; case, spacing and punctuation are ignored, because
// session laws print new text in capitals and PDF or HTML extraction breaks lines.
//
// Each saved text is cut into spans by its own heading pattern (`style`), and the cell's citation is read into span ids.
// A citation that cannot be read, or that names a span the text does not have, fails: it is never skipped.
import fs from 'node:fs';

// Release 2 added six styles: California code sections in force with their history notes ('us-ca-code'), the California
// Code of Regulations ('us-ccr'), New York bill text ('us-ny'), Korean presidential decrees ('kr-decree'), Italian acts as
// exported by Normattiva ('it') and Taiwan's Laws & Regulations Database ('tw').
// Release 3 added seven: Illinois public acts ('us-il') and Compiled Statutes pages ('us-ilcs'), New York City local laws
// and rules ('us-nyc'), Washington session laws ('us-wa'), Peruvian laws and supreme decrees ('pe'), Indian rules as
// consolidated by the Ministry ('in') and Salvadoran legislative decrees ('sv').
export type TextStyle = 'eu' | 'kr' | 'jp' | 'cn' | 'us-ca' | 'us-co' | 'us-tx' | 'us-ut' | 'us-ca-code' | 'us-ccr' | 'us-ny' | 'kr-decree' | 'it' | 'tw'
  | 'us-il' | 'us-ilcs' | 'us-nyc' | 'us-wa' | 'pe' | 'in' | 'sv';
const RELEASE_3_STYLES: readonly TextStyle[] = ['us-il', 'us-ilcs', 'us-nyc', 'us-wa', 'pe', 'in', 'sv'];
const ORD_ES: Record<string, number> = { PRIMERA: 1, SEGUNDA: 2, TERCERA: 3, CUARTA: 4, QUINTA: 5, SEXTA: 6, 'ÚNICA': 1 };
const ORD_EN: Record<string, number> = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, sole: 1 };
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
  const byLines = (head: (line: string, next: string) => string | null | undefined, start = 'front') => {
    let id = start, buf: string[] = [];
    const lines = text.split('\n');
    lines.forEach((line, i) => {
      const h = head(line, lines[i + 1] ?? '');
      if (h) { push(id, buf.join('\n')); id = h; buf = []; }
      buf.push(line);
    });
    push(id, buf.join('\n'));
  };
  // release 3: a saved official page (not the instrument) is one block, as is a Compiled Statutes page kept beside a public act
  if (RELEASE_3_STYLES.includes(style) && (/page/.test(file) || (style !== 'us-ilcs' && /ilcs/.test(file)))) { push('doc', text); return out; }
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
  } else if (style === 'us-ca-code') {
    // a code section number alone on a line ("22757.3.1."), its text, then its history note; bill sections as "SEC. 2."
    byLines((l) => { const a = /^(\d{5}(?:\.\d+)*)\.$/.exec(l.trim()); if (a) return `sec:${a[1]}`; const s = /^SEC(?:TION)?\. ?(\d+)\.$/.exec(l.trim()); return s ? `act:${s[1]}` : null; });
  } else if (style === 'us-ccr') {
    // a saved official page (not the regulations) is one block; the title page of the regulations is the span "front"
    if (/page/.test(file)) { push('doc', text); return out; }
    byLines((l) => { const a = /^§ (\d{4})\. /.exec(l); return a ? `sec:${a[1]}` : /^ARTICLE \d+/.test(l) ? 'chapter' : null; });
  } else if (style === 'us-ny') {
    // sections of the consolidated law ("§ 1421.") and of the act itself ("§ 3." / "Section 1.")
    byLines((l) => { const a = /^§ (\d{4})\. /.exec(l); if (a) return `sec:${a[1]}`; const s = /^(?:§|Section) +(\d{1,2})\. /.exec(l); return s ? `act:${s[1]}` : /^ARTICLE /.test(l) ? 'chapter' : null; });
  } else if (style === 'kr-decree') {
    let pre = '';
    byLines((l) => {
      const add = /^\s*부\s*칙\s*<대통령령 제(\d+)호/.exec(l);
      if (add) { pre = `add${add[1]}`; return pre; }
      const a = /^제(\d+)조(?:의(\d+))?\s*\(/.exec(l);
      if (a) return `${pre ? pre + ':' : ''}art:${a[1]}${a[2] ? '-' + a[2] : ''}`;
      return /^\s*제\d+장 /.test(l) ? 'chapter' : /^\[별표|^\[별지/.test(l) ? 'annex' : null;
    });
    for (const p of new Set(out.map((s) => /^add\d+/.exec(s.id)?.[0]).filter(Boolean) as string[])) push(`${p}:all`, out.filter((s) => s.id.startsWith(p)).map((s) => s.text).join('\n'));
  } else if (style === 'it') byLines((l) => { const a = /^Art\. (\d+)\.$/.exec(l.trim()); return a ? `art:${a[1]}` : /^Capo [IVX]+$/.test(l.trim()) ? 'chapter' : null; });
  else if (style === 'tw') byLines((l) => { const a = /^第 (\d+) 條$/.exec(l.trim()); return a ? `art:${a[1]}` : l.trim() === ':::' && out.length > 2 ? 'tail' : null; });
  // Illinois Compiled Statutes pages of one act: "Sec. 15. " (cited as "740 ILCS 14/15")
  else if (style === 'us-ilcs') byLines((l) => { const a = /^Sec\. (\d+)\. /.exec(l); return a ? `sec:${a[1]}` : null; });
  // Illinois public acts: "Section 10. " (sections of the act), "Sec. 2-102. " (sections of an amended act); other reprinted sections are one block each
  else if (style === 'us-il') byLines((l) => { const a = /^Section (\d+)\. /.exec(l); if (a) return `act:${a[1]}`; const s = /^Sec\. (\d+-\d+)\. /.exec(l); if (s) return `sec:${s[1]}`; return /^Sec\. [\d.]+\. /.test(l.trim()) ? 'other' : null; });
  // New York City: "§ 20-871 " (Administrative Code), "§ 5-301 " (Rules of the City), "§ 2. " / "Section 1. " (the local law or notice)
  else if (style === 'us-nyc') byLines((l) => { const a = /^§ (20-87\d|5-30\d)\.? [A-Z]/.exec(l); if (a) return `sec:${a[1]}`; const s = /^(?:§|Section) (\d)\. /.exec(l); return s ? `act:${s[1]}` : null; });
  // Washington session laws: "NEW SECTION. Sec. 3."
  else if (style === 'us-wa') byLines((l) => { const a = /^\s*NEW SECTION\.\s+Sec\. (\d+)\./.exec(l); return a ? `sec:${a[1]}` : null; });
  else if (style === 'pe') {
    // the approving decree comes first ("Artículo 1.- " → ds:1); the regulation or law uses "Artículo 1. " (→ art:1);
    // "REGLAMENTO DE LA LEY" ends the decree; final complementary provisions are dcf:N (ds:dcf:N in the decree)
    let reg = !/DECRETO SUPREMO/.test(text), dcf = false;
    byLines((l, next) => {
      const t = l.trim();
      if (/^REGLAMENTO DE LA LEY/.test(t)) { reg = true; dcf = false; return 'heading'; }
      if (t === 'DISPOSICIÓN COMPLEMENTARIA' && next.trim() === 'DEROGATORIA') { dcf = false; return 'ddr-heading'; }
      if (/^DISPOSICI(ÓN|ONES)$/.test(t) || /^DISPOSICI(ÓN|ONES) COMPLEMENTARIAS? (FINAL|FINALES|DEROGATORIA)$/.test(t)) { dcf = !/DEROGATORIA/.test(t); return dcf ? 'dcf-heading' : 'ddr-heading'; }
      const d = /^Artículo (\d+)\.- /.exec(t); if (d && !reg) return `ds:${d[1]}`;
      // a heading broken by the newspaper column: "Artículo" alone, then "31." on the next line
      const a = /^Artículo (\d+)\. /.exec(t) ?? (t === 'Artículo' ? /^(\d+)\.$/.exec(next.trim()) : null); if (a && reg) { dcf = false; return `art:${a[1]}`; }
      if (/^Artículo único\./.test(t)) return 'art:unico';
      const o = /^(PRIMERA|SEGUNDA|TERCERA|CUARTA|QUINTA|SEXTA|ÚNICA)\. /.exec(t);
      if (o) return dcf ? `${reg ? '' : 'ds:'}dcf:${ORD_ES[o[1]!]}` : `${reg ? '' : 'ds:'}ddr:${ORD_ES[o[1]!]}`;
      return /^(TÍTULO|CAPÍTULO) /.test(t) ? 'chapter' : null;
    });
  }
  // Indian rules as consolidated by the Ministry: "3. (1) Due diligence", "4. Additional due diligence", "[3A. Appeal"
  else if (style === 'in') byLines((l) => { const a = /^\[?(\d{1,2}[A-C]?)\. (?:\(1\) )?[A-Z]/.exec(l); return a ? `rule:${a[1]}` : /^(PART [IVX]+|APPENDIX|SCHEDULE)\b/.test(l.trim()) ? 'chapter' : null; });
  // Salvadoran legislative decrees: "Art. 18.- ", "Art. 8-A.- "
  else if (style === 'sv') byLines((l) => { const a = /^Art\. (\d+(?:-[A-Z])?)\.- /.exec(l); return a ? `art:${a[1]}` : /^CAPÍTULO /.test(l.trim()) ? 'chapter' : /^REFORMAS:/.test(l.trim()) ? 'reforms' : null; });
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
    if (RELEASE_3_STYLES.includes(style)) {
      // an official page saved beside the text ("DCWP page", "MeitY FAQ"); the front matter ("Notice of Adoption, preamble")
      if (/\b(DCWP page|MeitY FAQ|official page)\b/i.test(part)) { ids.add('doc'); continue; }
      if (/certificate|title page|preamble/i.test(part)) { ids.add('front'); continue; }
      const s = part.replace(/\([^)]*\)/g, ' ');
      const rng = (a: string, b: string) => { const i = order.indexOf(a), j = order.lastIndexOf(b); if (i >= 0 && j >= i) for (const x of order.slice(i, j + 1)) if (/^(sec|art|act|rule):/.test(x)) ids.add(x); ids.add(a); ids.add(b); };
      if (style === 'us-ilcs') { for (const m of s.matchAll(/ILCS 14\/(\d+)|(?<![\d/])14\/(\d+)/g)) ids.add(`sec:${m[1] ?? m[2]}`); }
      else if (style === 'us-il') {
        for (const m of s.matchAll(/5\/(\d+-\d+)/g)) ids.add(`sec:${m[1]}`);
        for (const m of s.matchAll(/Sections? (\d+)(?:\s*[–—]\s*(\d+))?/g)) { if (m[2]) rng(`act:${m[1]}`, `act:${m[2]}`); else ids.add(`act:${m[1]}`); }
      } else if (style === 'us-nyc') {
        const act = /Section (\d) of the Local Law/.exec(s); if (act) { ids.add(`act:${act[1]}`); continue; }
        for (const m of s.matchAll(/(20-87\d|5-30\d)\s*[–—]\s*(20-87\d|5-30\d)/g)) rng(`sec:${m[1]}`, `sec:${m[2]}`);
        for (const m of s.matchAll(/(20-87\d|5-30\d)/g)) ids.add(`sec:${m[1]}`);
      } else if (style === 'us-wa') {
        for (const m of s.matchAll(/Secs?\. (\d+)(?:\s*[–—]\s*(\d+))?/g)) { if (m[2]) rng(`sec:${m[1]}`, `sec:${m[2]}`); else ids.add(`sec:${m[1]}`); }
      } else if (style === 'pe') {
        const pre = /Supreme Decree/.test(s) ? 'ds:' : '';
        if (/Preliminary Title/.test(s)) { ids.add('art:unico'); continue; }
        const o = /(First|Second|Third|Fourth|Fifth|Sixth|Sole) Final Complementary Provision/i.exec(s);
        if (o) { ids.add(`${pre}dcf:${ORD_EN[o[1]!.toLowerCase()]}`); continue; }
        const t = s.replace(/Supreme Decree,?|Regulation,?/g, ' ');
        for (const m of t.matchAll(/(\d+)(?:\.\d+)?\s*[–—]\s*(\d+)(?:\.\d+)?/g)) rng(`${pre || 'art:'}${m[1]}`, `${pre || 'art:'}${m[2]}`);
        for (const m of t.matchAll(/(?<![\d.])(\d+)(?:\.\d+)?(?![\d])/g)) ids.add(`${pre || 'art:'}${m[1]}`);
      } else if (style === 'in') { for (const m of s.matchAll(/[Rr]ules? (\d{1,2}[A-C]?)/g)) ids.add(`rule:${m[1]}`); }
      else if (style === 'sv') {
        for (const m of s.matchAll(/(\d+(?:-[A-Z])?)\s*[–—]\s*(\d+(?:-[A-Z])?)/g)) rng(`art:${m[1]}`, `art:${m[2]}`);
        for (const m of s.matchAll(/(?<![\d-])(\d+(?:-[A-Z])?)(?![\d])/g)) ids.add(`art:${m[1]}`);
      }
      continue;
    }
    if (style === 'eu') { for (const m of part.matchAll(/Annex ([IVX]+)/g)) ids.add(`annex:${m[1]}`); numbers(part.replace(/Annex [IVX]+/g, ' '), ''); }
    else if (style === 'kr') {
      const add = /Addenda \(Act No\. (\d+)\)(.*)$/.exec(part);
      if (add) { const a = /Article (\d+)/.exec(add[2]!); ids.add(a ? `add${add[1]}:art:${a[1]}` : `add${add[1]}:all`); } else numbers(part, '');
    } else if (style === 'jp') numbers(part.replace(/Supplementary Provisions,?/, ''), /Supplementary/.test(part) ? 'sup:' : '');
    else if (style === 'cn') numbers(part, '');
    else if (style === 'kr-decree' || style === 'it' || style === 'tw') {
      const add = style === 'kr-decree' ? /Addenda \(Presidential Decree No\. (\d+)\)(.*)$/.exec(part) : null;
      if (add) { const a = /Article (\d+)/.exec(add[2]!); ids.add(a ? `add${add[1]}:art:${a[1]}` : `add${add[1]}:all`); continue; }
      // the header of the official database (entry-into-force or promulgation line) is the span before the first article
      if (/header|promulgation date line/i.test(part)) ids.add('front');
      numbers(part.replace(/header[^,;]*|promulgation date line[^,;]*/gi, ' '), '');
    } else if (style === 'us-ca-code' || style === 'us-ccr' || style === 'us-ny') {
      if (/rulemaking page/i.test(part)) { ids.add('doc'); continue; }
      if (/title page/i.test(part)) { ids.add('front'); continue; }
      const act = /(?:Sec\.|Section) (\d+)(?:\([^)]*\))* of the Act/.exec(part);
      if (act) { ids.add(`act:${act[1]}`); continue; }
      const s = part.replace(/\([^)]*\)/g, ' ').replace(/tit\. 11/g, ' ');
      const tok = style === 'us-ca-code' ? /(\d{5}(?:\.\d+)*)/g : style === 'us-ccr' ? /\b(7\d{3})\b/g : /\b(14\d{2})\b/g;
      for (const m of s.matchAll(new RegExp(`${tok.source}\\s*[–—]\\s*${tok.source}`, 'g'))) range(`sec:${m[1]}`, `sec:${m[2]}`);
      for (const m of s.matchAll(tok)) ids.add(`sec:${m[1]!.replace(/\.$/, '')}`);
    } else {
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
  return checkQuotesInTexts({ key: law.key, style: law.style }, law.files.map((f) => ({ name: f, text: fs.readFileSync(`${base.replace(/\/$/, '')}/${f}`, 'utf8') })), cells);
}

/** The same check over texts already read (S2: the saved texts of a text version, from the resolver
 *  text-versions.ts textFiles, which reads the repository or the evidence storage and checks each file's sha256). */
export function checkQuotesInTexts(law: { key: string; style: TextStyle }, files: { name: string; text: string }[], cells: { provision: string; articles?: string | null; quote?: string | null }[]): QuoteProblem[] {
  const spans = files.flatMap((f) => segment(law.style, f.text, f.name));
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
