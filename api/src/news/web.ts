// Fetching from the open web for the newsroom, politely and safely. Since M4.3 the network rules live in core/http.ts
// (one client for every collector: SSRF guard with DNS pinning, fail-closed DNS, robots.txt, per-host gaps and
// concurrency, streamed size limits, time-outs); this file keeps the newsroom's own interface on top of it:
//   - robots.txt is honoured for every page we read (feeds, listing pages, articles); cached per host for a day.
//   - one request per host at a time, at least HOST_GAP_MS apart; 15 s timeout; 5 MB cap; identifying User-Agent.
//   - only http(s) to public hosts: localhost, private and link-local addresses are refused (no SSRF through sources).
import type { Fetcher } from '../core/http.js';
import { createHttpClient, userAgentFor, HttpError, type RobotsCache } from '../core/http.js';
import { decodeEntities as decode, cleanText as clean } from '../core/html.js';

export { privateIp, publicHttpUrl, setHostResolver, readCapped, safeFetch, parseRobots, robotsAllows } from '../core/http.js';
export { articleText, pageTitle } from '../core/html.js';

export const UA = userAgentFor('news');
const MAX_BYTES = 5 * 1024 * 1024;
const HOST_GAP_MS = () => Number(process.env.CRAWL_HOST_GAP_MS ?? 1500);
const robotsCache: RobotsCache = new Map();

/** The newsroom's client for one fetcher. GDELT asks for no more than one request every five seconds. */
const clientFor = (fetcher: Fetcher) => createHttpClient({ purpose: 'news', userAgent: UA, fetcher, gapMs: HOST_GAP_MS(), robotsCache, maxBytes: MAX_BYTES, timeoutMs: 15_000,
  robotsOnRedirect: false, gapFor: (host, gap) => (host.endsWith('gdeltproject.org') ? Math.max(gap, gap ? 5500 : 0) : gap) });

/** A response as the newsroom's callers read it. */
export interface PoliteResponse { ok: boolean; status: number; url: string; headers: Headers }

/** GET with politeness. Returns the response and its body as text (capped), or throws. robots.txt is the caller's check. */
export async function politeGet(url: string, fetcher: Fetcher, accept: string, extra: Record<string, string> = {}): Promise<{ res: PoliteResponse; body: string; tooLarge: boolean }> {
  try {
    const r = await clientFor(fetcher).request(url, { accept, headers: extra, robots: false, bodyOnError: true });
    return { res: { ok: r.ok, status: r.status, url: r.finalUrl, headers: r.headers }, body: r.status === 304 ? '' : r.body.toString('utf8'), tooLarge: false };
  } catch (e) {
    if (e instanceof HttpError && e.kind === 'too_large') return { res: { ok: true, status: e.status ?? 200, url, headers: new Headers() }, body: '', tooLarge: true };
    if (e instanceof HttpError && e.cause) throw e.cause;   // callers read the original message and code
    throw e;
  }
}

/** robots.txt (agent "aipolicy-newsroom", else "*"): 401/403 on robots.txt itself means nothing may be read. */
export async function robotsAllowed(url: string, fetcher: Fetcher): Promise<boolean> {
  return (await clientFor(fetcher).robots(url)).allowed;
}

// ------------------------------------------------------------------ HTML helpers (newsroom-specific)
const attr = (tag: string, name: string) => new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag)?.slice(2).find((x) => x != null) ?? null;

/** Feed autodiscovery: <link rel="alternate" type="application/rss+xml|atom+xml" href="…"> on a page. */
export function findFeeds(html: string, base: string): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    if (!/rel\s*=\s*["']?[^"'>]*alternate/i.test(tag)) continue;
    if (!/type\s*=\s*["']?application\/(rss|atom)\+xml/i.test(tag)) continue;
    const href = attr(tag, 'href');
    if (!href) continue;
    try { out.push(new URL(decode(href), base).toString()); } catch { /* skip */ }
  }
  return [...new Set(out)];
}

/** Reads a news listing page: links on the same site whose text looks like a headline. Navigation is ignored. */
export function parseListing(html: string, base: string): { title: string; url: string }[] {
  const baseUrl = new URL(base);
  const body = html.replace(/<(script|style|noscript|svg|nav|footer|header|form)\b[\s\S]*?<\/\1>/gi, ' ');
  const seen = new Set<string>(), out: { title: string; url: string }[] = [];
  for (const m of body.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = attr(m[1]!, 'href');
    if (!href || href.startsWith('#') || /^(mailto|tel|javascript):/i.test(href)) continue;
    let u: URL;
    try { u = new URL(decode(href), baseUrl); } catch { continue; }
    if (u.hostname.replace(/^www\./, '') !== baseUrl.hostname.replace(/^www\./, '')) continue;
    const segs = u.pathname.split('/').filter(Boolean);
    if (segs.length < 2 && !/\d{4}/.test(u.pathname)) continue;               // article URLs are deeper than section pages
    if (/\/(tag|tags|topic|topics|category|author|authors|page|search|login|subscribe|about|contact|privacy|cookies?)(\/|$)/i.test(u.pathname)) continue;
    const title = clean(m[2]!);
    if (title.length < 25 || title.length > 220 || /^(read more|more|continue reading|learn more|see all)/i.test(title)) continue;
    u.hash = '';
    const key = u.toString();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ title, url: key });
    if (out.length >= 40) break;
  }
  return out;
}

/** The article's own text: JSON-LD articleBody if present, else the page's paragraphs. Capped at 12,000 characters. */
/** The page's own preview image (og:image / twitter:image), resolved against the page address. */
export function ogImage(html: string, pageUrl: string): string | null {
  const m = html.match(/<meta[^>]+(?:property|name)=["'](?:og:image(?::secure_url)?|twitter:image)["'][^>]*>/i);
  const c = m?.[0].match(/content=["']([^"']+)["']/i)?.[1];
  if (!c) return null;
  try { const u = new URL(c.replace(/&amp;/g, '&'), pageUrl); return u.protocol === 'https:' ? u.toString() : null; } catch { return null; }
}

/** The date a page gives for itself: article metadata, JSON-LD datePublished, or a <time datetime>. Null if none. */
export function pageDate(html: string): Date | null {
  const cands: string[] = [];
  for (const re of [/<meta[^>]+(?:property|name|itemprop)=["'](?:article:published_time|og:published_time|datePublished|date|dc\.date|dcterms\.date|DC\.date\.issued|pubdate|publish-date|sailthru\.date)["'][^>]*>/gi]) {
    for (const m of html.matchAll(re)) { const c = m[0].match(/content=["']([^"']+)["']/i)?.[1]; if (c) cands.push(c); }
  }
  for (const m of html.matchAll(/"datePublished"\s*:\s*"([^"]+)"/g)) cands.push(m[1]!);
  const t = html.match(/<time[^>]+datetime=["']([^"']+)["']/i)?.[1];
  if (t) cands.push(t);
  for (const c of cands) { const d = new Date(c.trim()); if (!Number.isNaN(d.getTime()) && d.getFullYear() > 1995 && d.getTime() < Date.now() + 864e5) return d; }
  return null;
}

