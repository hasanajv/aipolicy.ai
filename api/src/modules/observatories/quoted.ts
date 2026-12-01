// Quoted-source checking for the observatories' curated lists (step 2, 1 Dec 2026; docs/OBSERVATORIES.md §25–§26).
// A curated entry names an official page or document and the EXACT words a person copied from it. Every monthly
// collection fetches the page again through the platform's HTTP client (robots.txt honoured, one request per address)
// and an entry becomes a candidate only when its words are still there. No AI; nothing is paraphrased.
//
// The written comparison rule (the same for every curated list): the page's text (HTML: markup removed, entities
// decoded; PDF: its text layer) and the quote are both normalised before comparing —
//   * whitespace collapsed, typographic quotes and apostrophes read as straight ones, dashes read as "-";
//   * a word broken at a line end in a PDF ("Trust- worthy") read as one word;
//   * a superscript exponent that a PDF flattens ("10 26", "1026") read as written with a caret ("10^26").
// Nothing else is tolerated: a changed word means the entry is not found and a person looks.
import type { HttpClient, HttpResult } from '../../core/http.js';
import { extractDocument } from '../documents/extract.js';
import { pageText } from '../datasets/observatory-developments/conferences.js';

/** The comparison form of a text (see the rule above). */
export function quoteForm(s: string): string {
  return s.normalize('NFKC').replace(/[\u200B-\u200D\u2060\uFEFF\u00AD]/g, '')
    .replace(/[‘’‚‛′]/g, "'").replace(/[“”„‟″]/g, '"')
    .replace(/[‐-―−]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/(\w)- (\w)/g, '$1$2')
    .replace(/\b10\s?\^\s?(\d{2})\b/g, '10^$1').replace(/\b10 ?(1\d|2\d)\b(?=\s?(integer|floating|FLOP|operations|computational))/gi, '10^$1')
    .trim().toLowerCase();
}

/** Is the quote on the page (normalised comparison)? */
export const quoteFound = (pageTextForm: string, quote: string) => pageTextForm.includes(quoteForm(quote));

export interface FetchedText { ok: boolean; status: number; url: string; finalUrl: string; mime: string; text: string; form: string; error?: string; retrieval?: HttpResult }

/** Fetch an address and return its text (HTML or PDF) and comparison form. Robots refusals and HTTP errors are reported, never retried around. */
export async function fetchText(http: HttpClient, url: string, o: { maxBytes?: number } = {}): Promise<FetchedText> {
  try {
    const r = await http.request(url, { maxBytes: o.maxBytes ?? 25_000_000, timeoutMs: 60_000 });
    if (!r.ok) return { ok: false, status: r.status, url, finalUrl: r.finalUrl, mime: r.mime, text: '', form: '', error: `HTTP ${r.status}` };
    const pdf = /pdf/.test(r.mime) || r.body.subarray(0, 5).toString() === '%PDF-';
    const text = pdf ? (await extractDocument(r.body, r.mime, url)).text : /json/.test(r.mime) ? jsonText(r.body.toString('utf8')) : pageText(r.body.toString('utf8'));
    return { ok: true, status: r.status, url, finalUrl: r.finalUrl, mime: r.mime, text, form: quoteForm(text), retrieval: r };
  } catch (e) {
    return { ok: false, status: 0, url, finalUrl: url, mime: '', text: '', form: '', error: (e as Error).message.slice(0, 300) };
  }
}

/** The strings of a JSON answer (an official API's own text, e.g. a press release's title and body), markup removed. */
function jsonText(s: string): string {
  try {
    const out: string[] = [];
    const walk = (v: unknown) => { if (typeof v === 'string') out.push(pageText(v)); else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
    walk(JSON.parse(s));
    return out.join(' \n ');
  } catch { return s; }
}

/** Every quote of an entry checked against one fetched page: the missing ones (empty = all found). */
export function missingQuotes(page: FetchedText, quotes: (string | null | undefined)[]): string[] {
  return quotes.filter((q): q is string => !!q && !!q.trim()).filter((q) => !quoteFound(page.form, q));
}
