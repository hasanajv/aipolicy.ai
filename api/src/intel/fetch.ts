// Fetching for the Intelligence Hub crawler: polite, incremental and safe.
//   - robots.txt is honoured for every request (agent "aipolicy-intelligence-hub", falling back to "*"); cached per origin
//     for a day; its Sitemap: lines are kept for discovery.
//   - one request per host at a time, at least CRAWL_HOST_GAP_MS apart; 20 s timeout; 15 MB cap; identifying User-Agent.
//   - conditional requests (ETag / Last-Modified) so unchanged pages are not downloaded again.
//   - only public http(s) hosts (no SSRF through sources). No logins, paywalls, CAPTCHAs or access controls are bypassed:
//     401/403/429 responses are recorded and the page is left alone.
import crypto from 'node:crypto';
import type { Fetcher } from '../core/http.js';
import { createHttpClient, publicHttpUrl, userAgentFor, HttpError, type RobotsCache } from '../core/http.js';
import { pageTitle, pageText, links, isPdf, pageDateIso, htmlLang, MAX_TEXT } from '../core/html.js';

// The page helpers moved to core/html.ts (M4.3); re-exported so the Hub's imports did not change.
export { canonical, domainOf, isPdf, pageText, links, sameDocumentOtherLanguage, isBoilerplate, parseSitemap, MAX_TEXT } from '../core/html.js';

export const HUB_UA = userAgentFor('hub');
const MAX_DOC_BYTES = 15 * 1024 * 1024;
const GAP = () => Number(process.env.CRAWL_HOST_GAP_MS ?? 1500);

export const sha256 = (s: string | Buffer) => crypto.createHash('sha256').update(s).digest('hex');

// ------------------------------------------------------------------ robots.txt and the client (core/http.ts)
const robots: RobotsCache = new Map();
const clientFor = (fetcher: Fetcher) => createHttpClient({ purpose: 'hub', userAgent: HUB_UA, fetcher, gapMs: GAP(), robotsCache: robots, maxBytes: MAX_DOC_BYTES, timeoutMs: 20_000 });
export async function robotsCheck(url: string, fetcher: Fetcher) {
  const r = await clientFor(fetcher).robots(url);
  return { allowed: r.allowed, status: r.status, sitemaps: r.sitemaps };
}
export const clearRobotsCache = () => robots.clear();

// ------------------------------------------------------------------ fetching
export interface Fetched {
  url: string; finalUrl: string; status: number; notModified: boolean; blocked?: 'robots' | 'refused' | 'access' | 'too_large';
  /** Set with blocked 'refused' when the refusal was a failed DNS lookup (a network failure, not a private address). */
  lookupFailed?: boolean;
  mime: string; bytes: number; body?: Buffer; etag: string | null; lastModified: string | null;
}
export async function fetchDoc(url: string, fetcher: Fetcher, opts: { etag?: string | null; lastModified?: string | null; accept?: string; maxBytes?: number; timeoutMs?: number } = {}): Promise<Fetched> {
  const base: Fetched = { url, finalUrl: url, status: 0, notModified: false, mime: '', bytes: 0, etag: null, lastModified: null };
  if (!publicHttpUrl(url)) return { ...base, blocked: 'refused' };
  try {
    // robots.txt of the address and of every redirect step; redirects followed one step at a time, every step checked
    // (no request to a private address, ever); the body streamed and abandoned at the size limit.
    const r = await clientFor(fetcher).request(url, { accept: opts.accept ?? 'text/html,application/xhtml+xml,application/pdf,application/xml;q=0.9,*/*;q=0.5',
      etag: opts.etag, lastModified: opts.lastModified, maxBytes: opts.maxBytes ?? MAX_DOC_BYTES, timeoutMs: opts.timeoutMs ?? 20_000 });
    const out: Fetched = { ...base, finalUrl: r.finalUrl || url, status: r.status, mime: r.mime, etag: r.etag, lastModified: r.lastModified };
    if (r.status === 304) return { ...out, notModified: true };
    if ([401, 402, 403, 407, 429, 451].includes(r.status)) return { ...out, blocked: 'access' };
    if (!r.ok) return out;
    return { ...out, body: r.body, bytes: r.body.length };
  } catch (e) {
    if (e instanceof HttpError) {
      if (e.kind === 'robots') return { ...base, status: e.status ?? 0, blocked: 'robots' };
      if (e.kind === 'too_large') return { ...base, status: e.status ?? 0, blocked: 'too_large' };
      if (e.kind === 'refused') return { ...base, blocked: 'refused' };
      if (e.kind === 'lookup') return { ...base, blocked: 'refused', lookupFailed: true };
      throw e.cause ?? e;   // network failures keep their original error (callers classify them: net-health.ts)
    }
    throw e;
  }
}

// ------------------------------------------------------------------ text extraction
interface Extracted { title: string; text: string; pages?: number; needsOcr: boolean; kind: 'html' | 'pdf' | 'text' | 'xml' | 'other'; links: { url: string; text: string }[]; published?: string | null; lang?: string | null }

export async function extract(f: Fetched): Promise<Extracted> {
  const body = f.body!;
  if (isPdf(f.mime, f.finalUrl, body)) {
    try {
      const { extractText, getDocumentProxy, getMeta } = await import('unpdf');
      const pdf = await getDocumentProxy(new Uint8Array(body));
      const { totalPages, text } = await extractText(pdf, { mergePages: true });
      let title = '';
      try { const meta = await getMeta(pdf); title = String((meta.info as any)?.Title ?? '').trim(); } catch { /* no metadata */ }
      const t = String(text).replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
      // A scanned PDF has pages but almost no text layer: flag it for OCR instead of pretending it is empty.
      const needsOcr = totalPages > 0 && t.length < totalPages * 80;
      return { title: title || t.split('\n').find((l) => l.trim().length > 10)?.trim().slice(0, 300) || '', text: t.slice(0, MAX_TEXT), pages: totalPages, needsOcr, kind: 'pdf', links: [] };
    } catch (e) {
      return { title: '', text: '', needsOcr: true, kind: 'pdf', links: [], published: null };
    }
  }
  const s = body.toString('utf8');
  if (/xml|rss|atom/.test(f.mime) || /^\s*<\?xml/.test(s)) return { title: '', text: '', needsOcr: false, kind: 'xml', links: [] };
  if (/html/.test(f.mime) || /<html|<body|<p\b/i.test(s.slice(0, 5000))) {
    return { title: pageTitle(s), text: pageText(s), needsOcr: false, kind: 'html', links: links(s, f.finalUrl), published: pageDateIso(s), lang: htmlLang(s) };
  }
  if (/^text\//.test(f.mime)) return { title: '', text: s.slice(0, MAX_TEXT), needsOcr: false, kind: 'text', links: [] };
  return { title: '', text: '', needsOcr: false, kind: 'other', links: [] };
}
