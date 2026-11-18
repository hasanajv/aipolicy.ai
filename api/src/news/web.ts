// Fetching from the open web, politely and safely.
//   - robots.txt is honoured for every page we read (feeds, listing pages, articles); cached per host for a day.
//   - one request per host at a time, at least HOST_GAP_MS apart; 15 s timeout; 5 MB cap; identifying User-Agent.
//   - only http(s) to public hosts: localhost, private and link-local addresses are refused (no SSRF through sources).
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import type { Fetcher } from './ingest.js';

export const UA = 'aipolicy-newsroom/1.0 (+https://aipolicy.ai/newsroom/)';
const MAX_BYTES = 5 * 1024 * 1024;
const HOST_GAP_MS = Number(process.env.CRAWL_HOST_GAP_MS ?? 1500);

const lastHit = new Map<string, number>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------ which addresses are public
/** The four bytes of an IPv4 address in dotted form, or null. */
function v4Bytes(ip: string): number[] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (!m) return null;
  const b = m.slice(1).map(Number);
  return b.every((x) => x <= 255) ? b : null;
}
/** The sixteen bytes of an IPv6 address (any textual form, with or without an embedded IPv4 tail), or null. */
function v6Bytes(ip: string): number[] | null {
  let s = ip.replace(/%.*$/, '').toLowerCase();   // a zone id is not part of the address
  const tail = /^(.*:)(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/.exec(s);
  if (tail) { const b = v4Bytes(tail[2]!); if (!b) return null; s = `${tail[1]}${((b[0]! << 8) | b[1]!).toString(16)}:${((b[2]! << 8) | b[3]!).toString(16)}`; }
  const halves = s.split('::');
  if (halves.length > 2) return null;
  const groups = (x: string) => (x ? x.split(':') : []);
  const head = groups(halves[0]!), rest = halves.length === 2 ? groups(halves[1]!) : [];
  const fill = 8 - head.length - rest.length;
  if (halves.length === 1 ? head.length !== 8 : fill < 1) return null;
  const all = [...head, ...Array(halves.length === 2 ? fill : 0).fill('0'), ...rest];
  if (all.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  return all.flatMap((g) => { const n = parseInt(g, 16); return [n >> 8, n & 255]; });
}
/** Not a globally routable unicast IPv4 address (RFC 6890 special-purpose ranges, multicast, reserved). */
function nonGlobalV4([a, b, c]: number[]): boolean {
  return a === 0 || a === 10 || a === 127 || (a === 100 && b! >= 64 && b! <= 127) || (a === 169 && b === 254) || (a === 172 && b! >= 16 && b! <= 31)
    || (a === 192 && b === 0 && c === 0) || (a === 192 && b === 0 && c === 2) || (a === 192 && b === 88 && c === 99) || (a === 192 && b === 168)
    || (a === 198 && (b === 18 || b === 19)) || (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113) || a! >= 224;
}
/**
 * Is this IP address (IPv4 or IPv6, as text) one we must never fetch? Everything that is not a public unicast address:
 * loopback, private, link-local, carrier NAT, documentation and benchmark ranges, multicast, reserved. An IPv6 address
 * that only wraps an IPv4 one (IPv4-mapped ::ffff:a.b.c.d in either spelling, IPv4-compatible, NAT64 64:ff9b::/96 and
 * 64:ff9b:1::/48, 6to4 2002::/16) is judged by the IPv4 address inside it. Unparseable input counts as private.
 */
export function privateIp(ip: string): boolean {
  const raw = ip.replace(/^\[|\]$/g, '');
  const v4 = v4Bytes(raw);
  if (v4) return nonGlobalV4(v4);
  const b = v6Bytes(raw);
  if (!b) return true;
  const zero = (from: number, to: number) => b.slice(from, to).every((x) => x === 0);
  if (zero(0, 10) && b[10] === 0xff && b[11] === 0xff) return nonGlobalV4(b.slice(12));        // ::ffff:0:0/96  IPv4-mapped
  if (zero(0, 12)) return true;                                                                 // ::, ::1 and the old IPv4-compatible form
  if (b[0] === 0 && b[1] === 0x64 && b[2] === 0xff && b[3] === 0x9b) return b[4] === 0 && b[5] === 0 && zero(6, 12) ? nonGlobalV4(b.slice(12)) : true;   // NAT64 (well-known prefix; the local-use one is refused)
  if (b[0] === 0x20 && b[1] === 0x02) return nonGlobalV4(b.slice(2, 6));                        // 6to4
  if ((b[0]! & 0xfe) === 0xfc) return true;                                                     // fc00::/7  unique local
  if (b[0] === 0xfe && (b[1]! & 0xc0) === 0x80) return true;                                    // fe80::/10 link-local
  if (b[0] === 0xfe && (b[1]! & 0xc0) === 0xc0) return true;                                    // fec0::/10 site-local (deprecated)
  if (b[0] === 0xff) return true;                                                               // multicast
  if (b[0] === 0x20 && b[1] === 0x01 && b[2] === 0x0d && b[3] === 0xb8) return true;            // 2001:db8::/32 documentation
  if (b[0] === 0x20 && b[1] === 0x01 && b[2] === 0 && b[3] === 0) return true;                  // 2001::/32 Teredo
  return false;
}

/** An http(s) address on a public host, or null. A host written as an IP address is checked against every non-public range. */
export function publicHttpUrl(raw: string): URL | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    const h = u.hostname.toLowerCase().replace(/\.$/, '');
    if (!h || h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return null;
    const literal = h.replace(/^\[|\]$/g, '');
    if (isIP(literal) && privateIp(literal)) return null;
    return u;
  } catch { return null; }
}

// An address that resolves to this machine or a private network must never be fetched (a feed or page could point
// or redirect there to reach internal services). Checked for every redirect step, and for where the name resolves.
type HostResolver = (host: string) => Promise<{ address: string }[]>;
const dnsResolver: HostResolver = (host) => lookup(host, { all: true });
let resolver: HostResolver = dnsResolver;
/** Tests only: replace the DNS lookup (the test machine has no network). Pass null to restore the real one. */
export function setHostResolver(fn: HostResolver | null) { resolver = fn ?? dnsResolver; }
/**
 * Does the host resolve to public addresses only? Fails CLOSED: a name that cannot be resolved is refused (the error
 * keeps the resolver's code and carries `lookup: true`, so a caller can tell a failed lookup from a refusal of a private
 * address). A failed lookup is a network-level failure, not proof that the host is gone: getaddrinfo answers ENOTFOUND
 * both for a name that does not exist and, on many systems, when no name server answers at all. Callers that record
 * link health treat it as "could not be judged" (net-health.ts).
 */
async function resolvesPublic(host: string): Promise<boolean> {
  const h = host.replace(/^\[|\]$/g, '');
  if (isIP(h)) return !privateIp(h);
  let found: { address: string }[];
  try { found = await resolver(h); }
  catch (e) { throw Object.assign(new Error(`refused: the host name ${h} could not be resolved`), { code: (e as { code?: string }).code ?? 'ELOOKUP', lookup: true }); }
  return found.length > 0 && found.every((a) => !privateIp(a.address));
}

/**
 * The body of a response as bytes, read as a stream and abandoned as soon as it is larger than `max` (a Content-Length
 * that already says so is refused before anything is read). Throws an error whose code is 'TOO_LARGE'.
 */
export async function readCapped(res: Response, max: number): Promise<Buffer> {
  const tooLarge = () => Object.assign(new Error(`larger than ${max} bytes`), { code: 'TOO_LARGE' });
  if (Number(res.headers.get('content-length') ?? 0) > max) { try { await res.body?.cancel(); } catch { /* nothing to release */ } throw tooLarge(); }
  if (!res.body) return Buffer.alloc(0);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) { try { await reader.cancel(); } catch { /* nothing to release */ } throw tooLarge(); }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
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
  if (res.status === 304) return { res, body: '', tooLarge: false };
  try { return { res, body: (await readCapped(res, MAX_BYTES)).toString('utf8'), tooLarge: false }; }
  catch (e) { if ((e as { code?: string }).code === 'TOO_LARGE') return { res, body: '', tooLarge: true }; throw e; }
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
