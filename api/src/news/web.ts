// Fetching from the open web, politely and safely.
//   - robots.txt is honoured for every page we read (feeds, listing pages, articles); cached per host for a day.
//   - one request per host at a time, at least HOST_GAP_MS apart; 15 s timeout; 5 MB cap; identifying User-Agent.
//   - only http(s) to public hosts: localhost, private and link-local addresses are refused (no SSRF through sources).
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import type { Fetcher } from './ingest.js';

export const UA = 'aipolicy-newsroom/1.0 (+https://aipolicy.ai/newsroom/)';
export const MAX_BYTES = 5 * 1024 * 1024;
const HOST_GAP_MS = Number(process.env.CRAWL_HOST_GAP_MS ?? 1500);

const lastHit = new Map<string, number>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function publicHttpUrl(raw: string): URL | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    const h = u.hostname.toLowerCase();
    if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') || /^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h) || h === '[::1]' || /^\[?f[cd]/.test(h)) return null;
    return u;
  } catch { return null; }
}

// An address that resolves to this machine or a private network must never be fetched (a feed or page could point
// or redirect there to reach internal services). Checked for every redirect step, and for where the name resolves.
const privateIp = (ip: string) => {
  const v4 = ip.replace(/^::ffff:/i, '');
  if (/^\d+\.\d+\.\d+\.\d+$/.test(v4)) {
    const [a, b] = v4.split('.').map(Number) as [number, number];
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  const h = ip.toLowerCase();
  return h === '::1' || h === '::' || /^f[cd]/.test(h) || /^fe[89ab]/.test(h);
};
async function resolvesPublic(host: string): Promise<boolean> {
  const h = host.replace(/^\[|\]$/g, '');
  if (isIP(h)) return !privateIp(h);
  try { return (await lookup(h, { all: true })).every((a) => !privateIp(a.address)); }
  catch { return true; } // unresolvable: the request itself will fail
}

/** fetch() that follows at most 5 redirects itself, checking every address on the way. */
export async function safeFetch(url: string, fetcher: Fetcher, init: RequestInit = {}): Promise<Response> {
  let current = url;
  for (let hop = 0; hop <= 5; hop++) {
    const u = publicHttpUrl(current);
    if (!u || !(await resolvesPublic(u.hostname))) throw new Error('refused: not a public http(s) address');
    const res = await fetcher(u.toString(), { ...init, redirect: 'manual' });
    const next = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
    if (!next) return res;
    current = new URL(next, u).toString();
  }
  throw new Error('too many redirects');
}

/** GET with politeness. Returns the response and its body as text (capped), or throws. */
export async function politeGet(url: string, fetcher: Fetcher, accept: string, extra: Record<string, string> = {}) {
  const u = publicHttpUrl(url);
  if (!u) throw new Error('refused: not a public http(s) address');
  // GDELT asks for no more than one request every five seconds.
  const gap = u.hostname.endsWith('gdeltproject.org') ? Math.max(HOST_GAP_MS, HOST_GAP_MS ? 5500 : 0) : HOST_GAP_MS;
  const wait = (lastHit.get(u.host) ?? 0) + gap - Date.now();
  if (wait > 0) await sleep(wait);
  lastHit.set(u.host, Date.now());
  const res = await safeFetch(u.toString(), fetcher, { headers: { 'User-Agent': UA, Accept: accept, ...extra }, signal: AbortSignal.timeout(15_000) });
  const len = Number(res.headers.get('content-length') ?? 0);
  if (len > MAX_BYTES) return { res, body: '', tooLarge: true };
  const body = res.status === 304 ? '' : await res.text();
  return { res, body: body.length > MAX_BYTES ? '' : body, tooLarge: body.length > MAX_BYTES };
}

// ------------------------------------------------------------------ robots.txt
const robotsCache = new Map<string, { at: number; rules: { allow: boolean; path: string }[] }>();

/** Parses the groups that apply to us ("aipolicy-newsroom", else "*"). Longest matching rule wins; Allow wins ties. */
export function parseRobots(txt: string, agent = 'aipolicy-newsroom') {
  const groups: { agents: string[]; rules: { allow: boolean; path: string }[] }[] = [];
  let cur: (typeof groups)[number] | null = null, lastWasAgent = false;
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line);
    if (!m) continue;
    const key = m[1]!.toLowerCase(), val = m[2]!.trim();
    if (key === 'user-agent') {
      if (!cur || !lastWasAgent) { cur = { agents: [], rules: [] }; groups.push(cur); }
      cur.agents.push(val.toLowerCase()); lastWasAgent = true;
    } else if ((key === 'allow' || key === 'disallow') && cur) {
      lastWasAgent = false;
      if (val) cur.rules.push({ allow: key === 'allow', path: val });
    } else lastWasAgent = false;
  }
  const mine = groups.filter((g) => g.agents.some((a) => a !== '*' && agent.toLowerCase().includes(a)));
  return (mine.length ? mine : groups.filter((g) => g.agents.includes('*'))).flatMap((g) => g.rules);
}

export function robotsAllows(rules: { allow: boolean; path: string }[], pathWithQuery: string) {
  let best: { allow: boolean; len: number } | null = null;
  for (const r of rules) {
    const re = new RegExp('^' + r.path.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
    if (re.test(pathWithQuery) && (!best || r.path.length > best.len || (r.path.length === best.len && r.allow))) best = { allow: r.allow, len: r.path.length };
  }
  return best ? best.allow : true;
}

export async function robotsAllowed(url: string, fetcher: Fetcher): Promise<boolean> {
  const u = publicHttpUrl(url);
  if (!u) return false;
  const key = u.origin;
  let entry = robotsCache.get(key);
  if (!entry || Date.now() - entry.at > 86_400_000) {
    let rules: { allow: boolean; path: string }[] = [];
    try {
      const { res, body } = await politeGet(`${u.origin}/robots.txt`, fetcher, 'text/plain');
      if (res.status === 401 || res.status === 403) rules = [{ allow: false, path: '/' }];
      else if (res.ok) rules = parseRobots(body);
    } catch { rules = []; }
    entry = { at: Date.now(), rules };
    robotsCache.set(key, entry);
  }
  return robotsAllows(entry.rules, u.pathname + u.search);
}

// ------------------------------------------------------------------ HTML helpers
const attr = (tag: string, name: string) => new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag)?.slice(2).find((x) => x != null) ?? null;
const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
const clean = (s: string) => decode(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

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

export function articleText(html: string): string {
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const walk = (v: any): string | null => {
        if (!v || typeof v !== 'object') return null;
        if (typeof v.articleBody === 'string' && v.articleBody.length > 200) return v.articleBody;
        for (const x of Array.isArray(v) ? v : Object.values(v)) { const r = walk(x); if (r) return r; }
        return null;
      };
      const body = walk(JSON.parse(m[1]!));
      if (body) return clean(body).slice(0, 12_000);
    } catch { /* not JSON */ }
  }
  const main = html.replace(/<(script|style|noscript|svg|nav|footer|header|aside|form|figure)\b[\s\S]*?<\/\1>/gi, ' ');
  const paras = [...main.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map((m) => clean(m[1]!)).filter((p) => p.length > 40);
  return paras.join('\n\n').slice(0, 12_000);
}

/** Text of the page's <title>, for listing items without a better headline. */
export const pageTitle = (html: string) => clean(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '');
