// The one HTTP client of the platform (M4.3). Every collector reads the web through this module: the newsroom
// (news/web.ts), the Intelligence Hub crawler and source verification (intel/fetch.ts, intel/verify-fetch.ts), the
// Algorithm Register downloads (algorithms/http.ts), the Incident Map intake and link check (incidents/monthly.ts) and
// the generic connectors (modules/connectors). The older helpers are thin wrappers over it and keep their own
// return shapes, so their callers did not change.
//
// What it guarantees, for every request:
//   * SSRF protection: only http(s) to public hosts. Every address a host name resolves to must be a public unicast
//     address (privateIp(): loopback, private, link-local, CGNAT, documentation, multicast, reserved, and IPv6 forms
//     that wrap an IPv4 address — IPv4-mapped, IPv4-compatible, NAT64 64:ff9b::/96 and 64:ff9b:1::/48, 6to4 — judged by
//     the IPv4 address inside). Checked again on every redirect step; redirects are followed here, at most 5.
//   * Fail-closed DNS: a name that cannot be resolved is refused (the error carries `lookup: true`, so link checks can
//     report "could not be judged" rather than "broken": net-health.ts).
//   * DNS pinning: the name is resolved ONCE per request step, the answer validated, and the connection is made to
//     exactly those validated addresses (an undici Agent whose connect `lookup` returns them), with the original host
//     name kept for the Host header and TLS SNI/certificate check. A second, different DNS answer (DNS rebinding) can
//     therefore never redirect the connection to an internal address after the check.
//   * robots.txt with one policy for every collector: 2xx → its rules (our agent's group, else "*"; longest match wins,
//     Allow wins ties); 401/403 → everything disallowed (the site refuses automated readers); any other status or no
//     answer → nothing disallowed. Cached per agent and origin. Crawl-delay honoured where the caller asks for it.
//   * Politeness: per-host gap between requests and per-host concurrency (default one request at a time; the queue's
//     job_concurrency limits for "host:<name>" keys raise it), shared by every client in the process.
//   * Streamed size limits (a body is never held whole when it is larger than the limit), timeouts, retries for 5xx
//     answers and time-outs/connection failures where the caller asks for them (never for 4xx, 429 or robots refusals),
//     conditional requests (If-None-Match / If-Modified-Since → 304 = not modified).
//   * An identifying User-Agent per purpose, configurable by environment (userAgentFor()).
//   * Network-outage classification of every failure (net-health.ts), and an optional NetworkTracker per run.
// Nothing here logs in, solves a CAPTCHA or goes around a paywall: 401/402/403/407/429/451 are answers, recorded as such.
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { AsyncLocalStorage } from 'node:async_hooks';
import { Agent, fetch as undiciFetch } from 'undici';
import { networkFailure, type NetworkKind, type NetworkTracker } from '../net-health.js';

export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

// ------------------------------------------------------------------ User-Agents (configuration)
export type Purpose = 'news' | 'hub' | 'verify' | 'register' | 'incidents' | 'collector';
const DEFAULT_UA: Record<Purpose, string> = {
  news: 'aipolicy-newsroom/1.0 (+https://aipolicy.ai/newsroom/)',
  hub: 'aipolicy-intelligence-hub/1.0 (+https://aipolicy.ai/intelligence-hub/methodology/)',
  verify: 'aipolicy-research-verifier/1.0 (+https://aipolicy.ai/intelligence-hub/methodology/; source verification, low volume)',
  register: 'aipolicy-research/1.0 (public-sector algorithm register)',
  incidents: 'aipolicy-research/1.0 (AI Incident Map: official feeds and link check; +https://aipolicy.ai)',
  collector: 'aipolicy-research/1.0 (public-source collector; +https://aipolicy.ai)',
};
/** The robots.txt agent token each purpose answers to (the part of its User-Agent before the slash). */
export const ROBOTS_AGENT: Record<Purpose, string> = {
  news: 'aipolicy-newsroom', hub: 'aipolicy-intelligence-hub', verify: 'aipolicy-intelligence-hub', register: 'aipolicy-research', incidents: 'aipolicy-research', collector: 'aipolicy-research',
};
/** The User-Agent of a purpose: HTTP_UA_<PURPOSE> in the environment (e.g. HTTP_UA_NEWS), else the built-in one. */
export function userAgentFor(p: Purpose, env: NodeJS.ProcessEnv = process.env): string {
  const v = env[`HTTP_UA_${p.toUpperCase()}`]?.trim();
  return v && /^[\x20-\x7e]{5,300}$/.test(v) ? v : DEFAULT_UA[p];
}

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

// ------------------------------------------------------------------ resolution, validation and pinning
type HostResolver = (host: string) => Promise<{ address: string; family?: number }[]>;
const dnsResolver: HostResolver = (host) => lookup(host, { all: true });
let resolver: HostResolver = dnsResolver;
/** Tests only: replace the DNS lookup (the test machine has no network). Pass null to restore the real one. */
export function setHostResolver(fn: HostResolver | null) { resolver = fn ?? dnsResolver; }
let refusedAddress: (ip: string) => boolean = privateIp;
/** Tests only: the rule that refuses an address after resolution (a local test server listens on 127.0.0.1). Null restores privateIp. */
export function setAddressRule(fn: ((ip: string) => boolean) | null) { refusedAddress = fn ?? privateIp; }

export interface PinnedAddress { address: string; family: 4 | 6 }
/**
 * The validated addresses of a host, or null when any of them is not public. Fails CLOSED: a name that cannot be
 * resolved throws (the error keeps the resolver's code and carries `lookup: true`, so a caller can tell a failed lookup
 * from a refusal of a private address). A failed lookup is a network-level failure, not proof that the host is gone:
 * getaddrinfo answers ENOTFOUND both for a name that does not exist and, on many systems, when no name server answers
 * at all. Callers that record link health treat it as "could not be judged" (net-health.ts).
 */
export async function resolvePublic(host: string): Promise<PinnedAddress[] | null> {
  const h = host.replace(/^\[|\]$/g, '');
  if (isIP(h)) return privateIp(h) ? null : [{ address: h, family: isIP(h) === 6 ? 6 : 4 }];
  let found: { address: string; family?: number }[];
  try { found = await resolver(h); }
  catch (e) { throw Object.assign(new Error(`refused: the host name ${h} could not be resolved`), { code: (e as { code?: string }).code ?? 'ELOOKUP', lookup: true }); }
  if (!found.length || found.some((a) => refusedAddress(a.address))) return null;
  return found.map((a) => ({ address: a.address, family: (a.family === 6 || isIP(a.address) === 6 ? 6 : 4) as 4 | 6 }));
}

/**
 * The connect-time lookup of a pinned request: whatever the host name, it answers with the addresses validated before
 * the request. Node's net.connect calls it with `{ all: true }` when it tries several addresses (happy eyeballs).
 */
export function pinnedLookup(addrs: PinnedAddress[]) {
  return (_hostname: string, options: { all?: boolean; family?: number } | number | undefined, cb: (...a: any[]) => void) => {
    const o = typeof options === 'object' && options ? options : {};
    const fam = typeof options === 'number' ? options : o.family;
    const list = fam === 4 || fam === 6 ? addrs.filter((a) => a.family === fam) : addrs;
    if (!list.length) { cb(Object.assign(new Error('no validated address of the requested family'), { code: 'ENOTFOUND' })); return; }
    if (o.all) cb(null, list.map((a) => ({ address: a.address, family: a.family })));
    else cb(null, list[0]!.address, list[0]!.family);
  };
}
const agents = new Map<string, Agent>();
/** An undici Agent that connects only to the validated addresses (kept for reuse per host and address set). */
export function pinnedAgent(host: string, addrs: PinnedAddress[]): Agent {
  const key = `${host}|${addrs.map((a) => a.address).sort().join(',')}`;
  let a = agents.get(key);
  if (a) { agents.delete(key); agents.set(key, a); return a; }
  a = new Agent({ connect: { lookup: pinnedLookup(addrs) as never }, keepAliveTimeout: 4_000, keepAliveMaxTimeout: 10_000 });
  agents.set(key, a);
  while (agents.size > 64) { const [k, old] = agents.entries().next().value as [string, Agent]; agents.delete(k); old.close().catch(() => {}); }
  return a;
}
/** The real network: undici's fetch (the same library as Node's built-in fetch), used with a pinned dispatcher. */
export const networkFetch: Fetcher = (url, init) => undiciFetch(url, init as never) as unknown as Promise<Response>;
/** The fetcher to call: Node's global fetch is replaced by undici's own, so the pinned Agent and fetch always match. */
export const realFetcher = (f: Fetcher | undefined | null): Fetcher => (!f || f === globalThis.fetch ? networkFetch : f);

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
/** The first `max` bytes of a body (the rest is not read). For robots.txt, of which only the first 500 KiB count. */
export async function readPrefix(res: Response, max: number): Promise<Buffer> {
  if (!res.body) return Buffer.alloc(0);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); size += value.byteLength;
    if (size >= max) { try { await reader.cancel(); } catch { /* nothing to release */ } break; }
  }
  return Buffer.concat(chunks).subarray(0, max);
}

/**
 * fetch() that follows at most 5 redirects itself, checking every address on the way, and connects to the validated
 * addresses only (DNS pinning; an injected test fetcher receives the pinned dispatcher in `init` and may ignore it).
 * `beforeHop` runs before each redirect step (the client checks robots.txt of the new address there).
 */
export async function safeFetch(url: string, fetcher: Fetcher, init: RequestInit = {}, beforeHop?: (u: URL) => Promise<void>): Promise<Response> {
  const f = realFetcher(fetcher);
  let current = url, prevStatus: number | null = null;
  for (let hop = 0; hop <= 5; hop++) {
    const u = publicHttpUrl(current);
    const addrs = u ? await resolvePublic(u.hostname) : null;
    if (!u || !addrs) throw new Error('refused: not a public http(s) address');
    if (hop > 0 && beforeHop) {
      try { await beforeHop(u); }
      catch (e) { throw e instanceof HttpError ? new HttpError(e.message, e.kind, prevStatus, e.network) : e; }   // keeps the redirect's status
    }
    const res = await f(u.toString(), { ...init, redirect: 'manual', dispatcher: pinnedAgent(u.hostname, addrs) } as RequestInit);
    const next = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
    if (!next) {
      // A test fetcher's Response has no url; the address of the last step is what was read.
      if (!res.url) { try { Object.defineProperty(res, 'url', { value: u.toString() }); } catch { /* read-only: leave it */ } }
      return res;
    }
    try { await res.body?.cancel(); } catch { /* nothing to release */ }
    prevStatus = res.status;
    current = new URL(next, u).toString();
  }
  throw new Error('too many redirects');
}

// ------------------------------------------------------------------ robots.txt
export type RobotsRule = { allow: boolean; path: string };
/** Parses the groups that apply to us (our agent, else "*"). Longest matching rule wins; Allow wins ties. */
export function parseRobots(txt: string, agent = 'aipolicy-newsroom'): RobotsRule[] {
  const groups: { agents: string[]; rules: RobotsRule[] }[] = [];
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

export function robotsAllows(rules: RobotsRule[], pathWithQuery: string) {
  let best: { allow: boolean; len: number } | null = null;
  for (const r of rules) {
    const re = new RegExp('^' + r.path.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
    if (re.test(pathWithQuery) && (!best || r.path.length > best.len || (r.path.length === best.len && r.allow))) best = { allow: r.allow, len: r.path.length };
  }
  return best ? best.allow : true;
}

/** Crawl-delay (seconds) of the group that applies to `agent` (our agent, else "*"); other robots' groups are not ours. 0 = none. */
export function robotsCrawlDelay(txt: string, agent: string): number {
  let cd = 0, agents: string[] = [], lastWasAgent = false, own = -1;
  for (const raw of txt.split(/\r?\n/)) {
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(raw.replace(/#.*/, '').trim());
    if (!m) continue;
    const key = m[1]!.toLowerCase(), val = m[2]!.trim().toLowerCase();
    if (key === 'user-agent') { if (!lastWasAgent) agents = []; agents.push(val); lastWasAgent = true; continue; }
    lastWasAgent = false;
    if (key !== 'crawl-delay' || !Number(val)) continue;
    const rank = agents.includes(agent) ? 2 : agents.includes('*') ? 1 : 0;
    if (rank > own) { own = rank; cd = rank ? Number(val) : cd; }
  }
  return cd;
}

export type RobotsStatus = 'allowed' | 'disallowed' | 'error' | 'none';
export interface RobotsEntry { at: number; rules: RobotsRule[]; sitemaps: string[]; status: RobotsStatus; crawlDelayMs: number }
/** A robots.txt cache. Pass one to several clients to share it (the newsroom and the Hub keep one per process). */
export type RobotsCache = Map<string, RobotsEntry>;
export const ROBOTS_MAX_BYTES = 500_000;

// ------------------------------------------------------------------ per-host politeness (shared by every client)
interface HostState { last: number; running: number; waiters: (() => void)[] }
const hosts = new Map<string, HostState>();
const hostLimits = new Map<string, number>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const stateOf = (host: string) => { let s = hosts.get(host); if (!s) hosts.set(host, (s = { last: 0, running: 0, waiters: [] })); return s; };
/** How many requests to one host may run at once in this process (default 1). */
export function setHostConcurrency(host: string, n: number | null) { if (n && n > 1) hostLimits.set(host.toLowerCase(), Math.min(50, Math.floor(n))); else hostLimits.delete(host.toLowerCase()); }
export const hostConcurrency = (host: string) => hostLimits.get(host.toLowerCase()) ?? 1;
/** Takes the queue's per-host limits (job_concurrency rows "host:<name>") into the client. */
export async function loadHostLimits(db: { query: (sql: string) => Promise<{ rows: any[] }> }) {
  try {
    for (const r of (await db.query(`SELECT key, max_running FROM job_concurrency WHERE key LIKE 'host:%'`)).rows) setHostConcurrency(String(r.key).slice(5), Number(r.max_running));
  } catch { /* table not there (older database): default limits */ }
}
/** Runs fn while holding one of the host's places, after the host's gap since the last request has passed. */
const held = new AsyncLocalStorage<Set<string>>();
async function withHost<T>(hostIn: string, gapMs: number, fn: () => Promise<T>): Promise<T> {
  const host = hostIn.toLowerCase();
  const s = stateOf(host);
  const mine = held.getStore();
  // Inside another request's place (robots.txt of a redirect target): no second place is taken, so two requests can
  // never wait for each other's host; the gap still applies.
  if (mine?.size) { const wait = s.last + gapMs - Date.now(); if (wait > 0) await sleep(wait); s.last = Date.now(); return fn(); }
  while (s.running >= hostConcurrency(host)) await new Promise<void>((r) => s.waiters.push(r));
  s.running++;
  try {
    const wait = s.last + gapMs - Date.now();
    if (wait > 0) await sleep(wait);
    s.last = Date.now();
    return await held.run(new Set([...(mine ?? []), host]), fn);
  } finally {
    s.running--;
    s.waiters.shift()?.();
  }
}

// ------------------------------------------------------------------ errors
export type HttpErrorKind = 'refused' | 'lookup' | 'robots' | 'too_large' | 'timeout' | 'network' | 'http';
/** The queue's error classes (modules/jobs/queue.ts ERROR_CLASSES) a failure maps to. */
export type HttpErrorClass = 'network' | 'http_4xx' | 'http_5xx' | 'robots' | 'validation';
export class HttpError extends Error {
  readonly errorClass: HttpErrorClass;
  constructor(message: string, readonly kind: HttpErrorKind, readonly status: number | null = null, readonly network: NetworkKind | null = null, readonly cause?: unknown) {
    super(message);
    this.name = 'HttpError';
    this.errorClass = kind === 'robots' ? 'robots' : kind === 'refused' || kind === 'too_large' ? 'validation'
      : kind === 'http' ? (status != null && status >= 500 ? 'http_5xx' : 'http_4xx') : 'network';
  }
  /** True for a failure a later attempt may not have: 5xx, time-out, connection failure, failed lookup. */
  get transient() { return this.kind === 'timeout' || this.kind === 'network' || this.kind === 'lookup' || (this.kind === 'http' && this.status != null && this.status >= 500); }
}

// ------------------------------------------------------------------ the client
export interface HttpClientOptions {
  /** Picks the User-Agent and the robots.txt agent. */
  purpose: Purpose;
  userAgent?: string; robotsAgent?: string;
  /** Injected in tests; default the real network (pinned). */
  fetcher?: Fetcher;
  /** Minimum pause between two requests to the same host, in ms (default CRAWL_HOST_GAP_MS or 1500). */
  gapMs?: number;
  /** A per-host gap that differs from gapMs (e.g. GDELT asks for 5 s). */
  gapFor?: (host: string, gapMs: number) => number;
  timeoutMs?: number; maxBytes?: number;
  /** Retries after a 5xx answer, a time-out or a connection failure (default 0). Never after 4xx/429 or robots. */
  retries?: number; retryDelayMs?: number;
  /** Counts reached and unreachable hosts for a run's circuit breaker (net-health.ts). */
  network?: NetworkTracker;
  /** robots.txt cache (default: one per client) and how long an entry is used (default a day). */
  robotsCache?: RobotsCache; robotsTtlMs?: number; robotsTimeoutMs?: number;
  /** Use the site's Crawl-delay (capped at 30 s) as the gap when larger (only when the gap is not 0). */
  honourCrawlDelay?: boolean;
  /** Check robots.txt of every redirect target as well (default true). */
  robotsOnRedirect?: boolean;
}
export interface RequestOptions {
  /** POST only for public search endpoints that take their query as a body (TED, USAspending); never conditional. */
  method?: 'GET' | 'HEAD' | 'POST'; accept?: string; headers?: Record<string, string>;
  /** The request body of a POST (a JSON text; Content-Type application/json unless a header says otherwise). */
  body?: string;
  etag?: string | null; lastModified?: string | null;
  maxBytes?: number; timeoutMs?: number;
  /** Check robots.txt first (default true). */
  robots?: boolean;
  /** Read the body of a non-2xx answer too (default false: it is discarded). */
  bodyOnError?: boolean;
  retries?: number;
}
export interface HttpResult {
  url: string; finalUrl: string; status: number; ok: boolean; notModified: boolean; headers: Headers;
  contentType: string | null; mime: string; etag: string | null; lastModified: string | null;
  body: Buffer; bytes: number; retrievedAt: Date; attempts: number; ms: number;
}
export interface HttpClient {
  readonly purpose: Purpose; readonly userAgent: string; readonly robotsAgent: string; readonly network?: NetworkTracker;
  request(url: string, o?: RequestOptions): Promise<HttpResult>;
  robots(url: string): Promise<{ allowed: boolean; status: RobotsStatus | 'refused'; sitemaps: string[]; crawlDelayMs: number }>;
  /** Sends one request through the client's politeness and SSRF rules and returns the raw Response (body unread). */
  raw(url: string, init: RequestInit): Promise<Response>;
}

const defaultGap = () => Number(process.env.CRAWL_HOST_GAP_MS ?? 1500);
const RETRY_STATUSES = new Set([500, 502, 503, 504]);

/** Classifies a thrown error into an HttpError (keeps an HttpError as it is). */
export function asHttpError(e: unknown): HttpError {
  if (e instanceof HttpError) return e;
  const msg = String((e as Error)?.message ?? e);
  if ((e as { code?: string })?.code === 'TOO_LARGE') return new HttpError(msg, 'too_large', null, null, e);
  if ((e as { lookup?: boolean })?.lookup) return new HttpError(msg, 'lookup', null, 'lookup', e);
  if (/^refused/.test(msg)) return new HttpError(msg, 'refused', null, null, e);
  const k = networkFailure(e);
  if (k === 'timeout') return new HttpError(msg, 'timeout', null, 'timeout', e);
  if (k) return new HttpError(msg, 'network', null, k, e);
  return new HttpError(msg, 'network', null, null, e);
}

export function createHttpClient(o: HttpClientOptions): HttpClient {
  const fetcher = o.fetcher ?? networkFetch;
  const userAgent = o.userAgent ?? userAgentFor(o.purpose);
  const robotsAgent = o.robotsAgent ?? ROBOTS_AGENT[o.purpose];
  const cache: RobotsCache = o.robotsCache ?? new Map();
  const ttl = o.robotsTtlMs ?? 86_400_000;
  const baseGap = () => o.gapMs ?? defaultGap();
  const gapOf = (host: string) => {
    const g = o.gapFor ? o.gapFor(host, baseGap()) : baseGap();
    const cd = o.honourCrawlDelay && g ? [...cache.entries()].find(([k]) => k.endsWith(`//${host}`))?.[1].crawlDelayMs ?? 0 : 0;
    return Math.max(g, cd);
  };
  const tracked = async (url: string, init: RequestInit, beforeHop?: (u: URL) => Promise<void>) => {
    try { const res = await safeFetch(url, fetcher, init, beforeHop); o.network?.reachedUrl(url); return res; }
    catch (e) { const k = e instanceof HttpError ? null : networkFailure(e); if (k) o.network?.failedUrl(url, k); throw e; }
  };

  const pending = new Map<string, Promise<RobotsEntry>>();
  async function robotsEntry(u: URL): Promise<RobotsEntry> {
    const key = `${robotsAgent}|${u.protocol}//${u.host}`;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < ttl) return hit;
    // Several requests to a new host at once read its robots.txt once.
    let p = pending.get(key);
    if (!p) { p = readRobots(u, key).finally(() => pending.delete(key)); pending.set(key, p); }
    return p;
  }
  async function readRobots(u: URL, key: string): Promise<RobotsEntry> {
    let e: RobotsEntry;
    try {
      const res = await withHost(u.host, gapOf(u.host), () => tracked(`${u.origin}/robots.txt`, { headers: { 'User-Agent': userAgent, Accept: 'text/plain' }, signal: AbortSignal.timeout(o.robotsTimeoutMs ?? 15_000) }));
      if (res.status === 401 || res.status === 403) { try { await res.body?.cancel(); } catch { /* nothing */ } e = { at: Date.now(), rules: [{ allow: false, path: '/' }], sitemaps: [], status: 'disallowed', crawlDelayMs: 0 }; }
      else if (res.ok) {
        const txt = (await readPrefix(res, ROBOTS_MAX_BYTES).catch(() => Buffer.alloc(0))).toString('utf8');
        const rules = parseRobots(txt, robotsAgent);
        const sitemaps = [...txt.matchAll(/^\s*sitemap\s*:\s*(\S+)/gim)].map((m) => m[1]!);
        e = { at: Date.now(), rules, sitemaps, status: robotsAllows(rules, '/') ? 'allowed' : 'disallowed', crawlDelayMs: Math.min(30, robotsCrawlDelay(txt, robotsAgent)) * 1000 };
      } else { try { await res.body?.cancel(); } catch { /* nothing */ } e = { at: Date.now(), rules: [], sitemaps: [], status: 'none', crawlDelayMs: 0 }; }
    } catch { e = { at: Date.now(), rules: [], sitemaps: [], status: 'error', crawlDelayMs: 0 }; }   // no robots.txt to read: nothing is disallowed
    cache.set(key, e);
    return e;
  }
  async function robots(url: string) {
    const u = publicHttpUrl(url);
    if (!u) return { allowed: false, status: 'refused' as const, sitemaps: [] as string[], crawlDelayMs: 0 };
    const r = await robotsEntry(u);
    return { allowed: robotsAllows(r.rules, u.pathname + u.search), status: r.status, sitemaps: r.sitemaps, crawlDelayMs: r.crawlDelayMs };
  }
  const robotsGuard = async (u: URL) => {
    if (!(await robots(u.toString())).allowed) throw new HttpError(`robots.txt of ${u.host} does not allow ${u.pathname}`, 'robots');
  };

  async function once(u: URL, r: RequestOptions, started: number): Promise<HttpResult> {
    const headers: Record<string, string> = { 'User-Agent': userAgent, Accept: r.accept ?? '*/*', ...(r.headers ?? {}) };
    const post = r.method === 'POST';
    if (r.etag && !post) headers['If-None-Match'] = r.etag;
    if (r.lastModified && !post) headers['If-Modified-Since'] = r.lastModified;
    if (post && !Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')) headers['Content-Type'] = 'application/json';
    const max = r.maxBytes ?? o.maxBytes ?? 15 * 1024 * 1024;
    return withHost(u.host, gapOf(u.host), async () => {
      let res: Response;
      try { res = await tracked(u.toString(), { method: r.method ?? 'GET', headers, ...(post ? { body: r.body ?? '' } : {}), signal: AbortSignal.timeout(r.timeoutMs ?? o.timeoutMs ?? 20_000) }, r.robots !== false && o.robotsOnRedirect !== false ? robotsGuard : undefined); }
      catch (e) { throw asHttpError(e); }
      const ct = res.headers.get('content-type');
      const base = { url: u.toString(), finalUrl: res.url || u.toString(), status: res.status, ok: res.ok, notModified: res.status === 304, headers: res.headers,
        contentType: ct, mime: (ct ?? '').split(';')[0]!.trim().toLowerCase(), etag: res.headers.get('etag'), lastModified: res.headers.get('last-modified'),
        retrievedAt: new Date(), attempts: 1 };
      let body: Buffer = Buffer.alloc(0);
      if (r.method !== 'HEAD' && res.status !== 304 && (res.ok || r.bodyOnError)) {
        try { body = await readCapped(res, max); }
        catch (e) { throw (e as { code?: string }).code === 'TOO_LARGE' ? new HttpError(`larger than ${max} bytes at ${u.host}${u.pathname}`, 'too_large', res.status) : asHttpError(e); }
      } else { try { await res.body?.cancel(); } catch { /* nothing to release */ } }
      return { ...base, body, bytes: body.length, ms: Date.now() - started };
    });
  }

  return {
    purpose: o.purpose, userAgent, robotsAgent, network: o.network,
    robots,
    async raw(url, init) {
      const u = publicHttpUrl(url);
      if (!u) throw new HttpError('refused: not a public http(s) address', 'refused');
      return withHost(u.host, gapOf(u.host), () => tracked(u.toString(), { ...init, headers: { 'User-Agent': userAgent, ...(init.headers as Record<string, string> | undefined) } }));
    },
    async request(url, r = {}) {
      const started = Date.now();
      const u = publicHttpUrl(url);
      if (!u) throw new HttpError(`refused: not a public http(s) address (${url})`, 'refused');
      if (r.robots !== false) await robotsGuard(u);
      const retries = r.retries ?? o.retries ?? 0;
      for (let attempt = 1; ; attempt++) {
        try {
          const res = await once(u, r, started);
          if (attempt <= retries && RETRY_STATUSES.has(res.status)) { await sleep((o.retryDelayMs ?? 2000) * attempt); continue; }
          return { ...res, attempts: attempt };
        } catch (e) {
          const he = asHttpError(e);
          if (attempt <= retries && he.transient && he.kind !== 'lookup') { await sleep((o.retryDelayMs ?? 2000) * attempt); continue; }
          throw he;
        }
      }
    },
  };
}

/** The HTTP metadata kept with a stored document version. */
export function httpMetadata(r: Pick<HttpResult, 'status' | 'headers' | 'finalUrl' | 'url'>) {
  const keep = ['content-type', 'content-length', 'etag', 'last-modified', 'content-language', 'content-disposition', 'cache-control', 'date', 'expires'];
  const headers: Record<string, string> = {};
  for (const k of keep) { const v = r.headers.get(k); if (v) headers[k] = v.slice(0, 500); }
  return headers;
}
