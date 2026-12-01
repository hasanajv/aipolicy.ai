// The quote check of the curated trackers (AI Risk Intelligence and AI Socioeconomic Impact observatories;
// docs/OBSERVATORIES.md §29). A curated entry carries the address of its official source and the source's own words; the
// monthly collector fetches the source again and proposes (or keeps proposing) the entry only while those words are still
// there. The comparison is deliberately mechanical — no AI, no paraphrase: the page or PDF text is extracted by the
// platform's own document extraction, and the quote must appear either exactly (whitespace collapsed, typographic quotes
// and dashes unified, ligatures decomposed) or, for PDF line-break hyphenation, letter for letter once spaces and
// punctuation are removed. The quote shown to the public is always the text as recorded, never the normalised form.
import type { HttpClient, HttpResult } from '../../core/http.js';
import { extractDocument } from '../documents/extract.js';

/** Whitespace collapsed, typographic quotes and dashes unified, compatibility characters (ligatures) decomposed. */
export function quoteNorm(s: string): string {
  return s.normalize('NFKC').replace(/­/g, '').replace(/[‘’ʼ′]/g, "'").replace(/[“”″]/g, '"')
    .replace(/[‐‑‒–—−]/g, '-').replace(/\s+/g, ' ').trim();
}
/** Letters and digits only, lower case: survives PDF line-break hyphenation and column breaks inside a word. */
export const quoteLetters = (s: string): string => quoteNorm(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** How a quote was found in a text: 'exact' (normalised), 'letters' (letters and digits only), or null (not found). */
export function quoteFound(text: string, quote: string): 'exact' | 'letters' | null {
  const q = quoteNorm(quote);
  if (!q) return null;
  if (quoteNorm(text).includes(q)) return 'exact';
  const l = quoteLetters(quote);
  return l.length >= 12 && quoteLetters(text).includes(l) ? 'letters' : null;
}

export interface FetchedText { ok: boolean; status: number; text: string; retrieval: HttpResult | null; error: string | null }
/** One source address → its text, through the collector's HTTP client (robots.txt, politeness, SSRF rules). */
export async function sourceText(http: HttpClient, url: string): Promise<FetchedText> {
  try {
    const r = await http.request(url, { accept: 'text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.5', maxBytes: 40_000_000, timeoutMs: 90_000 });
    if (!r.ok) return { ok: false, status: r.status, text: '', retrieval: r, error: `HTTP ${r.status}` };
    const d = await extractDocument(r.body, r.mime, r.finalUrl, { contentType: r.contentType });
    return { ok: d.status === 'ok', status: r.status, text: d.text ?? '', retrieval: r, error: d.status === 'ok' ? null : `text extraction: ${d.status}` };
  } catch (e) {
    return { ok: false, status: 0, text: '', retrieval: null, error: (e as Error).message.slice(0, 200) };
  }
}
