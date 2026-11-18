// Fetching for the Intelligence Hub crawler: polite, incremental and safe.
//   - robots.txt is honoured for every request (agent "aipolicy-intelligence-hub", falling back to "*"); cached per origin
//     for a day; its Sitemap: lines are kept for discovery.
//   - one request per host at a time, at least CRAWL_HOST_GAP_MS apart; 20 s timeout; 15 MB cap; identifying User-Agent.
//   - conditional requests (ETag / Last-Modified) so unchanged pages are not downloaded again.
//   - only public http(s) hosts (no SSRF through sources). No logins, paywalls, CAPTCHAs or access controls are bypassed:
//     401/403/429 responses are recorded and the page is left alone.
import crypto from 'node:crypto';
import type { Fetcher } from '../news/ingest.js';
import { publicHttpUrl, safeFetch, parseRobots, robotsAllows, articleText, pageTitle } from '../news/web.js';

export const HUB_UA = 'aipolicy-intelligence-hub/1.0 (+https://aipolicy.ai/intelligence-hub/methodology/)';
const AGENT = 'aipolicy-intelligence-hub';
const MAX_DOC_BYTES = 15 * 1024 * 1024;
export const MAX_TEXT = 400_000;
const GAP = () => Number(process.env.CRAWL_HOST_GAP_MS ?? 1500);
const lastHit = new Map<string, number>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const sha256 = (s: string | Buffer) => crypto.createHash('sha256').update(s).digest('hex');

// ------------------------------------------------------------------ URLs
const TRACKING = /^(utm_|fbclid|gclid|mc_|ref$|ref_|_hs|igshid|spm|cmpid)/i;
/** Canonical form for de-duplication: no fragment, no tracking parameters, no trailing slash, lower-case host, no www. */
export function canonical(raw: string, base?: string): string | null {
  try {
    const u = new URL(raw.trim(), base);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    u.hash = '';
    u.hostname = u.hostname.toLowerCase().replace(/^www\./, '');
    for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k);
    u.searchParams.sort();
    if (u.pathname.length > 1 && u.pathname.endsWith('/')) u.pathname = u.pathname.replace(/\/+$/, '');
    return u.toString().replace(/^http:\/\//, 'https://');
  } catch { return null; }
}
export const domainOf = (url: string) => { try { return new URL(url).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; } };

// ------------------------------------------------------------------ robots.txt
const robots = new Map<string, { at: number; rules: { allow: boolean; path: string }[]; sitemaps: string[]; status: 'allowed' | 'disallowed' | 'error' | 'none' }>();
async function robotsFor(origin: string, fetcher: Fetcher) {
  let e = robots.get(origin);
  if (e && Date.now() - e.at < 86_400_000) return e;
  try {
    await spacing(new URL(origin).host);
    const res = await safeFetch(`${origin}/robots.txt`, fetcher, { headers: { 'User-Agent': HUB_UA, Accept: 'text/plain' }, signal: AbortSignal.timeout(15_000) });
    if (res.status === 401 || res.status === 403) e = { at: Date.now(), rules: [{ allow: false, path: '/' }], sitemaps: [], status: 'disallowed' };
    else if (res.ok) {
      const txt = (await res.text()).slice(0, 500_000);
      const rules = parseRobots(txt, AGENT);
      const sitemaps = [...txt.matchAll(/^\s*sitemap\s*:\s*(\S+)/gim)].map((m) => m[1]!);
      e = { at: Date.now(), rules, sitemaps, status: robotsAllows(rules, '/') ? 'allowed' : 'disallowed' };
    } else e = { at: Date.now(), rules: [], sitemaps: [], status: 'none' };
  } catch { e = { at: Date.now(), rules: [], sitemaps: [], status: 'error' }; }
  robots.set(origin, e);
  return e;
}
export async function robotsCheck(url: string, fetcher: Fetcher) {
  const u = publicHttpUrl(url);
  if (!u) return { allowed: false, status: 'refused' as const, sitemaps: [] as string[] };
  const r = await robotsFor(u.origin, fetcher);
  return { allowed: robotsAllows(r.rules, u.pathname + u.search), status: r.status, sitemaps: r.sitemaps };
}
export const clearRobotsCache = () => robots.clear();

async function spacing(host: string) {
  const wait = (lastHit.get(host) ?? 0) + GAP() - Date.now();
  if (wait > 0) await sleep(wait);
  lastHit.set(host, Date.now());
}

// ------------------------------------------------------------------ fetching
export interface Fetched {
  url: string; finalUrl: string; status: number; notModified: boolean; blocked?: 'robots' | 'refused' | 'access' | 'too_large';
  /** Set with blocked 'refused' when the refusal was a failed DNS lookup (a network failure, not a private address). */
  lookupFailed?: boolean;
  mime: string; bytes: number; body?: Buffer; etag: string | null; lastModified: string | null;
}
export async function fetchDoc(url: string, fetcher: Fetcher, opts: { etag?: string | null; lastModified?: string | null; accept?: string; maxBytes?: number; timeoutMs?: number } = {}): Promise<Fetched> {
  const MAX = opts.maxBytes ?? MAX_DOC_BYTES;
  const base: Fetched = { url, finalUrl: url, status: 0, notModified: false, mime: '', bytes: 0, etag: null, lastModified: null };
  const u = publicHttpUrl(url);
  if (!u) return { ...base, blocked: 'refused' };
  if (!(await robotsCheck(url, fetcher)).allowed) return { ...base, blocked: 'robots' };
  await spacing(u.host);
  const headers: Record<string, string> = { 'User-Agent': HUB_UA, Accept: opts.accept ?? 'text/html,application/xhtml+xml,application/pdf,application/xml;q=0.9,*/*;q=0.5' };
  if (opts.etag) headers['If-None-Match'] = opts.etag;
  if (opts.lastModified) headers['If-Modified-Since'] = opts.lastModified;
  let res: Response;
  // Redirects are followed one step at a time and every step is checked (no request to a private address, ever).
  try { res = await safeFetch(u.toString(), fetcher, { headers, signal: AbortSignal.timeout(opts.timeoutMs ?? 20_000) }); }
  catch (e) { if (/^refused/.test((e as Error).message)) return { ...base, blocked: 'refused', ...((e as { lookup?: boolean }).lookup ? { lookupFailed: true } : {}) }; throw e; }
  const out: Fetched = { ...base, finalUrl: res.url || url, status: res.status, mime: (res.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase(),
    etag: res.headers.get('etag'), lastModified: res.headers.get('last-modified') };
  if (res.status === 304) return { ...out, notModified: true };
  if ([401, 402, 403, 407, 429, 451].includes(res.status)) return { ...out, blocked: 'access' };
  if (!res.ok) return out;
  // A redirect to a different site must pass the same checks.
  if (res.url && res.url !== u.toString() && (!publicHttpUrl(res.url) || !(await robotsCheck(res.url, fetcher)).allowed)) return { ...out, blocked: 'robots' };
  const len = Number(res.headers.get('content-length') ?? 0);
  if (len > MAX) return { ...out, blocked: 'too_large' };
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX) return { ...out, blocked: 'too_large' };
  return { ...out, body: buf, bytes: buf.length };
}

// ------------------------------------------------------------------ text extraction
interface Extracted { title: string; text: string; pages?: number; needsOcr: boolean; kind: 'html' | 'pdf' | 'text' | 'xml' | 'other'; links: { url: string; text: string }[]; published?: string | null; lang?: string | null }
const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
const clean = (s: string) => decode(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

export function isPdf(mime: string, url: string, body?: Buffer) {
  return mime === 'application/pdf' || /\.pdf($|\?)/i.test(url) || (!!body && body.subarray(0, 5).toString() === '%PDF-');
}

/** Visible text of an official page: headings, paragraphs, list items and table cells, in order. */
export function pageText(html: string): string {
  const main = (/<main\b[\s\S]*?<\/main>/i.exec(html)?.[0] ?? /<article\b[\s\S]*?<\/article>/i.exec(html)?.[0] ?? html)
    .replace(/<(script|style|noscript|svg|nav|footer|header|form|template)\b[\s\S]*?<\/\1>/gi, ' ');
  const blocks = [...main.matchAll(/<(h[1-6]|p|li|td|th|dd|dt|blockquote|pre)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map((m) => clean(m[2]!)).filter((t) => t.length > 1);
  const text = blocks.join('\n');
  return (text.length > 200 ? text : articleText(html) || clean(main)).slice(0, MAX_TEXT);
}

const LANG_SEG = /^\/([a-z]{2,3}(?:[-_][a-z]{2})?)(\/|$)/i;
/** The same page in another language ("/en/x" ↔ "/de/x", or a <link rel="alternate" hreflang>): not a separate document. */
function languageAlternates(html: string, base: string): Set<string> {
  const out = new Set<string>();
  for (const m of html.matchAll(/<link\b[^>]*hreflang[^>]*>/gi)) { const h = /href\s*=\s*["']([^"']+)["']/i.exec(m[0])?.[1]; const c = h && canonical(decode(h), base); if (c) out.add(c); }
  return out;
}
export function sameDocumentOtherLanguage(url: string, base: string): boolean {
  try {
    const a = new URL(url), b = new URL(base);
    if (a.hostname.replace(/^www\./, '') !== b.hostname.replace(/^www\./, '')) return false;
    const la = LANG_SEG.exec(a.pathname), lb = LANG_SEG.exec(b.pathname);
    return !!la && !!lb && la[1]!.toLowerCase() !== lb[1]!.toLowerCase() && a.pathname.slice(la[0].length) === b.pathname.slice(lb[0].length);
  } catch { return false; }
}
const BOILERPLATE = /\/(tag|tags|category|author|authors|page|search|login|logout|register|subscribe|newsletter|about|about-us|contact|contacts|privacy|cookies?|legal-notice|imprint|accessibility|sitemap|help|faq|careers|jobs|rss|feed|share|print)(\/|$|\.)/i;
export const isBoilerplate = (url: string) => { try { const u = new URL(url); return BOILERPLATE.test(u.pathname) || /^(mailto|tel):/.test(url); } catch { return true; } };

export function links(html: string, base: string): { url: string; text: string }[] {
  const out: { url: string; text: string }[] = [], seen = new Set<string>();
  const alternates = languageAlternates(html, base);
  const self = canonical(base);
  if (self) seen.add(self);
  const body = html.replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, ' ');
  for (const m of body.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = /\bhref\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(m[1]!)?.slice(2).find((x) => x != null);
    if (!href || href.startsWith('#') || /^(mailto|tel|javascript|data):/i.test(href)) continue;
    const c = canonical(decode(href), base);
    if (!c || seen.has(c) || alternates.has(c) || sameDocumentOtherLanguage(c, base)) continue;
    seen.add(c);
    out.push({ url: c, text: clean(m[2]!).slice(0, 300) || clean(/\btitle\s*=\s*"([^"]*)"/i.exec(m[1]!)?.[1] ?? '') });
  }
  return out;
}

const metaContent = (html: string, re: RegExp) => html.match(re)?.[0].match(/content=["']([^"']+)["']/i)?.[1] ?? null;
function pageDate(html: string): string | null {
  const v = metaContent(html, /<meta[^>]+(?:property|name)=["'](?:article:published_time|dcterms\.date|DC\.date|dc\.date\.issued|citation_publication_date|date)["'][^>]*>/i)
    ?? /<time[^>]+datetime=["']([^"']+)["']/i.exec(html)?.[1] ?? null;
  const m = v && /(\d{4})-(\d{2})-(\d{2})/.exec(v);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}
const htmlLang = (html: string) => (/<html[^>]*\blang=["']?([a-z]{2,3})/i.exec(html)?.[1] ?? null)?.toLowerCase() ?? null;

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
    return { title: pageTitle(s), text: pageText(s), needsOcr: false, kind: 'html', links: links(s, f.finalUrl), published: pageDate(s), lang: htmlLang(s) };
  }
  if (/^text\//.test(f.mime)) return { title: '', text: s.slice(0, MAX_TEXT), needsOcr: false, kind: 'text', links: [] };
  return { title: '', text: '', needsOcr: false, kind: 'other', links: [] };
}

/** Sitemap XML (urlset or sitemapindex) → URLs with last-modified dates. */
export function parseSitemap(xml: string): { url: string; lastmod: string | null; index: boolean }[] {
  const index = /<sitemapindex/i.test(xml);
  return [...xml.matchAll(/<(?:url|sitemap)>([\s\S]*?)<\/(?:url|sitemap)>/gi)].map((m) => ({
    url: decode(/<loc>\s*([\s\S]*?)\s*<\/loc>/i.exec(m[1]!)?.[1] ?? '').trim(),
    lastmod: /<lastmod>\s*([^<]+)<\/lastmod>/i.exec(m[1]!)?.[1]?.trim() ?? null, index,
  })).filter((x) => x.url);
}
