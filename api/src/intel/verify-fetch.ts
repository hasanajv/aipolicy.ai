// Retrieval for source verification (intel/verify.ts): fetch one source, extract its text, keep the text as evidence.
//
// Two methods, recorded with every check:
//   http     the Hub's polite fetcher (fetch.ts fetchDoc): robots.txt, per-host spacing, redirect and private-address checks.
//   browser  a real Chromium (Playwright), used ONLY when plain HTTP got an anti-robot answer or an empty, script-only
//            shell (HTTP 202 with no body, 403, 406, a page with no text). Never for a 404, never to log in, never past a
//            paywall or a CAPTCHA: when the browser is shown a challenge, a login or a paywall the result is recorded as
//            such and nothing further is tried. robots.txt is honoured for the browser exactly as for HTTP.
//
// What comes back says what actually happened. `contentRetrieved` is true only when readable text was obtained with a
// 2xx answer; an HTTP 200 without text is not content, and an access failure is never content.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import type { Fetcher } from '../core/http.js';
import { publicHttpUrl, safeFetch, parseRobots, robotsAllows, realFetcher, userAgentFor } from '../core/http.js';
import { networkFailure, networkNote, type NetworkKind } from '../net-health.js';
import { fetchDoc, extract, robotsCheck, sha256, isPdf, pageText, domainOf, MAX_TEXT, type Fetched } from './fetch.js';

const VERIFY_AGENT = userAgentFor('verify');
/** A fetcher that identifies itself as the research verifier (fetchDoc otherwise sends the crawler's name). The real
 *  network (no inner fetcher, or Node's fetch) is the shared client's pinned one (core/http.ts). */
export const verifierFetcher = (inner?: Fetcher): Fetcher => { const f = realFetcher(inner); return (url, init) => f(url, { ...init, headers: { ...(init.headers as Record<string, string> | undefined), 'User-Agent': VERIFY_AGENT } }); };

export type Access = 'ok' | 'not_found' | 'blocked_robots' | 'blocked_access' | 'challenge' | 'timeout' | 'too_large' | 'refused' | 'error';
export interface Retrieved {
  url: string; finalUrl: string; method: 'http' | 'browser'; httpStatus: number | null; access: Access; contentRetrieved: boolean;
  mime: string | null; bytes: number | null; sha256: string | null; title: string | null; language: string | null; text: string;
  evidencePath: string | null; note: string | null;
  /** Set when the host could not be reached at all (DNS, connection, time-out): says nothing about the source (QA F2). */
  network?: NetworkKind;
  /** What plain HTTP returned before the browser was tried (kept for the audit trail). */
  httpFirst?: { status: number | null; access: Access; note: string | null };
}
/** The browser method, injectable so tests never start Chromium. Returns the rendered HTML of the main document. */
export type BrowserFetch = (url: string) => Promise<{ status: number | null; finalUrl: string; html: string; title: string; innerText: string; passwordField: boolean }>;

const MIN_TEXT = 200;
const CHALLENGE = /(just a moment\.\.\.|checking your browser|verify(ing)? (that )?you are (a )?human|are you a robot|unusual traffic|cf-chl-|challenge-platform|captcha|access denied|request blocked|attention required|enable javascript and cookies|pardon our interruption|incapsula|perimeterx|datadome|bot detection|security check)/i;
const LOGIN = /(sign in to continue|log in to continue|please (log|sign) in|subscribe to (continue|read)|subscription required|create (a free )?account to (continue|read)|this content is for (subscribers|members))/i;

export const storageRoot = () => path.resolve(process.env.HUB_STORAGE_DIR || fileURLToPath(new URL('../../storage', import.meta.url)));

/** Keep the retrieved text (never the binary) at evidence/<sha256 of the body>.txt under the storage root. */
function storeEvidence(hash: string, text: string, root = storageRoot()): string {
  let rel = path.posix.join('evidence', `${hash}.txt`);
  let file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // The same bytes read by a later engine version can give a different text (better decoding or extraction). The earlier
  // file is what earlier checks were assessed on, so it is kept and the new text gets its own file.
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') !== text) { rel = path.posix.join('evidence', `${hash}-${sha256(text).slice(0, 8)}.txt`); file = path.join(root, rel); }
  if (!fs.existsSync(file)) fs.writeFileSync(file, text, 'utf8');
  return rel;
}
export function readEvidence(rel: string | null | undefined, root = storageRoot()): string | null {
  if (!rel || !/^evidence\/[0-9a-f]{64}(-[0-9a-f]{8})?\.txt$/.test(rel)) return null;
  try { return fs.readFileSync(path.join(root, rel), 'utf8'); } catch { return null; }
}

/** PDF text with poppler's pdftotext, when unpdf found none. The file is passed as an argument; nothing is interpreted. */
async function pdftotext(body: Buffer): Promise<string> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-pdf-'));
  const file = path.join(dir, 'doc.pdf');
  try {
    fs.writeFileSync(file, body);
    return await new Promise<string>((resolve) => execFile('pdftotext', ['-enc', 'UTF-8', '-l', '200', file, '-'], { timeout: 60_000, maxBuffer: 64 * 1024 * 1024 }, (err, out) => resolve(err ? '' : String(out))));
  } catch { return ''; } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

// One request per host at a time (fetchDoc spaces requests; this also stops two subjects racing for the same host).
const chains = new Map<string, Promise<unknown>>();
function perHost<T>(url: string, fn: () => Promise<T>): Promise<T> {
  const h = domainOf(url) || url;
  const next = (chains.get(h) ?? Promise.resolve()).then(fn, fn);
  chains.set(h, next.catch(() => {}));
  return next;
}

/** All visible text of a page (navigation included). Used when the main-content extraction is short, which usually means
 *  the heading and the date sit outside <main> or <article>. */
function visibleText(html: string): string {
  const body = (/<body\b[\s\S]*<\/body>/i.exec(html)?.[0] ?? html).replace(/<(script|style|noscript|svg|template|iframe)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  return body.replace(/<\/(p|div|li|h[1-6]|tr|td|th|section|article|header|footer|br|dd|dt|blockquote)>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/[ \t\r]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, MAX_TEXT);
}
/** The text a check reads: the page title, then the main content (or all visible text when the main content is short). */
function readable(title: string | null, main: string, html: string | null): string {
  let text = main;
  if (html && main.length < 6000) { const all = visibleText(html); if (all.length > main.length + 300) text = all; }
  const t = (title ?? '').trim();
  return (t && !text.slice(0, 400).includes(t) ? `${t}\n\n${text}` : text).slice(0, MAX_TEXT);
}

const blank = (url: string): Retrieved => ({ url, finalUrl: url, method: 'http', httpStatus: null, access: 'error', contentRetrieved: false, mime: null, bytes: null, sha256: null, title: null, language: null, text: '', evidencePath: null, note: null });

async function viaHttp(url: string, fetcher: Fetcher, root: string): Promise<Retrieved & { tryBrowser: boolean }> {
  const out = { ...blank(url), tryBrowser: false };
  let f: Fetched;
  try { f = await fetchDoc(url, fetcher, { timeoutMs: 25_000 }); }
  catch (e) {
    const msg = String((e as Error).name === 'TimeoutError' || /timed? ?out|aborted/i.test((e as Error).message) ? 'timeout' : (e as Error).message).slice(0, 200);
    const network = networkFailure(e) ?? (msg === 'timeout' ? 'timeout' : null);
    return { ...out, access: msg === 'timeout' ? 'timeout' : 'error', note: msg === 'timeout' ? 'No answer within 25 seconds' : `Request failed: ${msg}`, ...(network ? { network } : {}) };
  }
  if (f.lookupFailed) return { ...out, access: 'error', note: `Request failed: ${networkNote('lookup')}`, network: 'lookup' };
  out.finalUrl = f.finalUrl || url; out.httpStatus = f.status || null; out.mime = f.mime || null;
  if (f.blocked === 'robots') return { ...out, access: 'blocked_robots', note: 'robots.txt does not allow this address to be fetched (or the site refused to serve its robots.txt, which the Hub treats as a refusal)' };
  if (f.blocked === 'refused') return { ...out, access: 'refused', note: 'Not a public http(s) address' };
  if (f.blocked === 'too_large') return { ...out, access: 'too_large', note: 'Larger than the 15 MB limit' };
  if (f.status === 404 || f.status === 410) return { ...out, access: 'not_found', note: `HTTP ${f.status}` };
  // Anti-robot answers: the browser may try once. 401/402/407/451 are logins, paywalls and legal blocks: left alone.
  if (f.status === 403 || f.status === 406) return { ...out, access: 'blocked_access', note: `HTTP ${f.status} to a plain request`, tryBrowser: true };
  if (f.blocked === 'access') return { ...out, access: 'blocked_access', note: `HTTP ${f.status}` };
  if (f.status < 200 || f.status > 299) return { ...out, access: 'error', note: `HTTP ${f.status}` };
  const body = f.body ?? Buffer.alloc(0);
  out.bytes = body.length;
  if (!body.length) return { ...out, access: 'blocked_access', note: `HTTP ${f.status} with an empty body`, tryBrowser: true };
  out.sha256 = sha256(body);
  // A page that declares another character set (windows-1254, windows-1251, …) is decoded with it; the hash stays that of the bytes received.
  const declared = /<meta[^>]+charset\s*=\s*["']?\s*([\w-]+)/i.exec(body.subarray(0, 4096).toString('latin1'))?.[1]?.toLowerCase();
  let decoded = f;
  if (declared && !/^utf-?8$/.test(declared) && !isPdf(f.mime, f.finalUrl, body)) { try { decoded = { ...f, body: Buffer.from(new TextDecoder(declared).decode(body), 'utf8') }; } catch { /* unknown label: read as UTF-8 */ } }
  const x = await extract(decoded);
  let text = x.text;
  if (isPdf(f.mime, f.finalUrl, body)) {
    if (text.trim().length < MIN_TEXT) text = (await pdftotext(body)).replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, MAX_TEXT);
    if (text.trim().length < MIN_TEXT) return { ...out, access: 'ok', title: x.title || null, note: 'PDF retrieved but no text could be extracted (scanned document; needs OCR)' };
  }
  out.title = x.title || null; out.language = x.lang ?? null;
  text = readable(out.title, text, x.kind === 'html' ? decoded.body!.toString('utf8') : null);
  if (f.status === 202 || text.trim().length < MIN_TEXT) {
    const raw = body.toString('utf8').slice(0, 200_000);
    const challenge = CHALLENGE.test(raw);
    return { ...out, access: challenge ? 'challenge' : 'ok', note: challenge ? 'An anti-robot page was returned instead of the document' : `HTTP ${f.status} but no readable text (${text.trim().length} characters): an empty or script-only page`, tryBrowser: x.kind === 'html' || x.kind === 'other' || f.status === 202 };
  }
  if (CHALLENGE.test(text.slice(0, 1500)) && text.length < 3000) return { ...out, access: 'challenge', note: 'An anti-robot page was returned instead of the document', tryBrowser: true };
  return { ...out, access: 'ok', contentRetrieved: true, text, evidencePath: storeEvidence(out.sha256, text, root) };
}

// Some sites answer every plain request with an anti-robot page, robots.txt included. The Hub's fetcher reads that as a
// refusal. That says nothing about what the site's robots.txt allows, so in that one case the browser is asked for
// robots.txt itself: if the browser can read it, its rules are applied; if the browser is refused too, the site stays blocked.
// Nothing is bypassed: the rules that are followed are the site's own.
const browserRobots = new Map<string, { at: number; rules: { allow: boolean; path: string }[] | null }>();
async function robotsThroughBrowser(u: URL, fetcher: Fetcher, browser: BrowserFetch): Promise<boolean> {
  let e = browserRobots.get(u.origin);
  if (!e || Date.now() - e.at > 86_400_000) {
    e = { at: Date.now(), rules: null };
    try {
      // Only when the plain request for robots.txt was itself refused (401/403); a robots.txt that was read and says no stays no.
      const plain = await safeFetch(`${u.origin}/robots.txt`, fetcher, { headers: { 'User-Agent': VERIFY_AGENT, Accept: 'text/plain' }, signal: AbortSignal.timeout(15_000) });
      if (plain.status === 401 || plain.status === 403) {
        const r = await browser(`${u.origin}/robots.txt`);
        const txt = r.innerText || '';
        if (r.status != null && r.status >= 200 && r.status < 300 && !CHALLENGE.test(`${r.title}\n${txt.slice(0, 1500)}`) && !/<html[\s\S]*<(p|div|h1)\b/i.test(txt)) e.rules = parseRobots(txt.slice(0, 500_000), 'aipolicy-intelligence-hub');
        else if (r.status === 404) e.rules = [];
      }
    } catch { /* stays blocked */ }
    browserRobots.set(u.origin, e);
  }
  return !!e.rules && robotsAllows(e.rules, u.pathname + u.search);
}

async function viaBrowser(url: string, fetcher: Fetcher, browser: BrowserFetch, root: string, robotsRead = false): Promise<Retrieved> {
  const out: Retrieved = { ...blank(url), method: 'browser' };
  if (!robotsRead && !(await robotsCheck(url, fetcher)).allowed) return { ...out, access: 'blocked_robots', note: 'robots.txt does not allow this address to be fetched (or the site refused to serve its robots.txt, which the Hub treats as a refusal)' };
  let r: Awaited<ReturnType<BrowserFetch>>;
  try { r = await browser(url); }
  catch (e) {
    const msg = (e as Error).message.split('\n')[0]!.slice(0, 200);
    return { ...out, access: /timeout/i.test(msg) ? 'timeout' : 'error', note: `Browser: ${msg}` };
  }
  out.finalUrl = r.finalUrl || url; out.httpStatus = r.status; out.mime = 'text/html'; out.title = r.title || null;
  if (!publicHttpUrl(out.finalUrl)) return { ...out, access: 'refused', note: 'The page redirected to a non-public address' };
  if (out.finalUrl !== url && !(robotsRead && new URL(out.finalUrl).origin === new URL(url).origin ? await robotsThroughBrowser(new URL(out.finalUrl), fetcher, browser) : (await robotsCheck(out.finalUrl, fetcher)).allowed)) return { ...out, access: 'blocked_robots', note: 'robots.txt of the redirect target does not allow it' };
  if (r.status === 404 || r.status === 410) return { ...out, access: 'not_found', note: `HTTP ${r.status} in the browser` };
  let text = pageText(r.html);
  if (text.trim().length < MIN_TEXT) text = r.innerText.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, MAX_TEXT);
  else text = readable(r.title, text, r.html);
  const head = `${r.title}\n${text.slice(0, 1500)}`;
  // A challenge, a login or a paywall is where this stops. Nothing is solved, filled in or clicked.
  if (CHALLENGE.test(head) && text.length < 3000) return { ...out, access: 'challenge', note: 'The browser was shown an anti-robot challenge; not attempted' };
  if ((r.passwordField || LOGIN.test(head)) && text.length < 3000) return { ...out, access: 'blocked_access', note: 'The browser was shown a login or paywall; not attempted' };
  if (r.status == null || r.status < 200 || r.status > 299) return { ...out, access: r.status === 401 || r.status === 403 || r.status === 429 ? 'blocked_access' : 'error', note: `HTTP ${r.status ?? 'no status'} in the browser` };
  if (text.trim().length < MIN_TEXT) return { ...out, access: 'ok', note: `The rendered page has no readable text (${text.trim().length} characters)` };
  out.bytes = Buffer.byteLength(r.html); out.sha256 = sha256(r.html);
  out.language = /<html[^>]*\blang=["']?([a-z]{2,3})/i.exec(r.html)?.[1]?.toLowerCase() ?? null;
  return { ...out, access: 'ok', contentRetrieved: true, text, evidencePath: storeEvidence(out.sha256, text, root) };
}

/** Retrieve one source: HTTP first; the browser only for the cases listed at the top of this file. Never throws. */
export async function retrieve(url: string, fetcher: Fetcher, opts: { browser?: BrowserFetch | null; storageDir?: string } = {}): Promise<Retrieved> {
  const root = opts.storageDir ?? storageRoot();
  return perHost(url, async () => {
    try {
      const { tryBrowser, ...h } = await viaHttp(url, fetcher, root);
      const u = publicHttpUrl(url);
      if (h.access === 'blocked_robots' && opts.browser && u && h.httpStatus == null && await robotsThroughBrowser(u, fetcher, opts.browser)) {
        const b = await viaBrowser(url, fetcher, opts.browser, root, true);
        return { ...b, httpFirst: { status: null, access: h.access, note: h.note }, note: [b.note, 'robots.txt was refused to a plain request and was read through the browser; it allows this address'].filter(Boolean).join('; ') };
      }
      if (!tryBrowser || !opts.browser) return h;
      const b = await viaBrowser(url, fetcher, opts.browser, root);
      return { ...b, httpFirst: { status: h.httpStatus, access: h.access, note: h.note }, note: [b.note, `plain HTTP first: ${h.note}`].filter(Boolean).join('; ') };
    } catch (e) { return { ...blank(url), note: `Unexpected failure: ${(e as Error).message.slice(0, 200)}` }; }
  });
}

/** The real browser: one Chromium for the whole run, a fresh context per page. Null when Playwright cannot be found.
 *  Playwright is resolved with require() so that a system-wide install on NODE_PATH works (as in weekly/render.ts). */
export async function openBrowser(): Promise<{ fetch: BrowserFetch; close: () => Promise<void> } | null> {
  let chromium: any;
  const req = createRequire(import.meta.url);
  for (const m of ['playwright', 'playwright-core']) { try { ({ chromium } = req(m)); break; } catch { /* next */ } }
  if (!chromium) return null;
  let browser: any;
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  try { browser = await chromium.launch({ ...(process.env.PDF_CHROMIUM_PATH ? { executablePath: process.env.PDF_CHROMIUM_PATH } : {}), ...(proxy ? { proxy: { server: proxy } } : {}) }); }
  catch { return null; }
  let ua: string | null = null;
  return {
    close: async () => { await browser.close().catch(() => {}); },
    fetch: async (url) => {
      // A real browser's own identification, with the verifier's name appended: we do not pretend to be a person.
      if (!ua) { const p = await browser.newPage(); ua = `${await p.evaluate('navigator.userAgent')} ${VERIFY_AGENT}`.replace('HeadlessChrome', 'Chrome'); await p.close(); }
      const ctx = await browser.newContext({ userAgent: ua, locale: 'en-GB', acceptDownloads: false });
      try {
        const page = await ctx.newPage();
        // Only public addresses; no images, media or fonts (less load on the site, nothing we read).
        await page.route('**/*', (route: any) => {
          const rq = route.request();
          if (!publicHttpUrl(rq.url()) && !/^(data|blob|about):/.test(rq.url())) return route.abort();
          return ['image', 'media', 'font'].includes(rq.resourceType()) ? route.abort() : route.continue();
        });
        let status: number | null = null;
        page.on('response', (res: any) => { try { if (res.request().isNavigationRequest() && res.frame() === page.mainFrame()) status = res.status(); } catch { /* frame gone */ } });
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 });
        // Give a script-rendered page (or an automatic interstitial that needs no interaction) up to 12 seconds to show text.
        for (let i = 0; i < 8; i++) {
          await page.waitForTimeout(1500);
          const len = await page.evaluate('document.body ? document.body.innerText.length : 0').catch(() => 0);
          if (status != null && status >= 200 && status < 300 && status !== 202 && len > 600) break;
        }
        const html: string = await page.content();
        return { status, finalUrl: page.url(), html: html.slice(0, 6_000_000), title: await page.title(), innerText: String(await page.evaluate('document.body ? document.body.innerText : ""').catch(() => '')),
          passwordField: (await page.locator('input[type=password]').count().catch(() => 0)) > 0 };
      } finally { await ctx.close().catch(() => {}); }
    },
  };
}
