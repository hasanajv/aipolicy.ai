// M4.3: the one HTTP client (core/http.ts). No internet: a local server on 127.0.0.1 and stubbed DNS (test/setup.ts).
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { testResolver } from './setup.js';
import { createHttpClient, HttpError, pinnedLookup, privateIp, resolvePublic, safeFetch, setAddressRule, setHostConcurrency, setHostResolver, userAgentFor } from '../src/core/http.js';
import { NetworkTracker } from '../src/net-health.js';

let server: http.Server, port = 0;
const seen: { host: string | undefined; path: string | undefined; ua: string | undefined }[] = [];
beforeAll(async () => {
  server = http.createServer((req, res) => { seen.push({ host: req.headers.host, path: req.url, ua: req.headers['user-agent'] as string | undefined }); res.setHeader('content-type', 'text/plain'); res.end(req.url === '/robots.txt' ? 'User-agent: *\nAllow: /' : 'pinned ok'); });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  port = (server.address() as AddressInfo).port;
});
afterAll(async () => { await new Promise((r) => server.close(r)); });
afterEach(() => { setHostResolver(testResolver); setAddressRule(null); seen.length = 0; });

// The local test server listens on 127.0.0.1, which the real rule refuses. Only for these tests: 127.0.0.1 counts as public.
const allowLoopback = () => setAddressRule((ip) => ip !== '127.0.0.1' && privateIp(ip));

describe('DNS pinning (core/http.ts)', () => {
  it('connects to the validated address with the original Host header, without a second lookup', async () => {
    allowLoopback();
    let lookups = 0;
    // "pinned.test" exists only in this stub: the system resolver cannot resolve it, so an answer proves the connection
    // went to the address validated before the request.
    setHostResolver(async (h) => { lookups++; if (h === 'pinned.test') return [{ address: '127.0.0.1', family: 4 }]; throw Object.assign(new Error('ENOTFOUND'), { code: 'ENOTFOUND' }); });
    const res = await safeFetch(`http://pinned.test:${port}/doc`, fetch);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('pinned ok');
    expect(lookups).toBe(1);
    expect(seen).toEqual([{ host: `pinned.test:${port}`, path: '/doc', ua: expect.any(String) }]);
  });

  it('a host name that resolves to a private address is refused before any connection (also after a rebinding)', async () => {
    allowLoopback();
    let n = 0;
    // First answer public, every later answer private: the classic rebinding pattern.
    setHostResolver(async () => (n++ === 0 ? [{ address: '127.0.0.1', family: 4 }] : [{ address: '10.0.0.7', family: 4 }]));
    expect((await safeFetch(`http://rebind.test:${port}/a`, fetch)).status).toBe(200);
    await expect(safeFetch(`http://rebind.test:${port}/b`, fetch)).rejects.toThrow(/refused: not a public/);
    expect(seen.map((s) => s.path)).toEqual(['/a']);   // the second request never reached a socket
    // Without the test rule, loopback is refused like any private address; so is a name with one private address among public ones.
    setAddressRule(null);
    setHostResolver(async () => [{ address: '93.184.216.34' }, { address: '127.0.0.1' }]);
    expect(await resolvePublic('mixed.test')).toBeNull();
    await expect(safeFetch(`http://mixed.test:${port}/c`, fetch)).rejects.toThrow(/refused/);
    await expect(safeFetch('https://intranet.private-test/x', fetch)).rejects.toThrow(/refused/);   // test/setup.ts: resolves to 10.1.2.3
    expect(seen).toHaveLength(1);
  });

  it('fails closed when the name cannot be resolved (and says it was a lookup failure)', async () => {
    const e = await safeFetch('https://gone.nxdomain-test/', fetch).catch((x) => x);
    expect(e.message).toMatch(/could not be resolved/);
    expect(e.lookup).toBe(true);
  });

  it('the connect-time lookup only ever answers with the validated addresses', () => {
    const lk = pinnedLookup([{ address: '93.184.216.34', family: 4 }, { address: '2606:4700::1', family: 6 }]);
    const calls: unknown[][] = [];
    lk('evil.example', { all: true }, (...a: unknown[]) => calls.push(a));
    lk('evil.example', { family: 6 }, (...a: unknown[]) => calls.push(a));
    lk('evil.example', 4, (...a: unknown[]) => calls.push(a));
    expect(calls).toEqual([[null, [{ address: '93.184.216.34', family: 4 }, { address: '2606:4700::1', family: 6 }]], [null, '2606:4700::1', 6], [null, '93.184.216.34', 4]]);
  });

  it('the shared client reads a real local server through the pinned connection, robots.txt first', async () => {
    allowLoopback();
    setHostResolver(async () => [{ address: '127.0.0.1', family: 4 }]);
    const c = createHttpClient({ purpose: 'collector', gapMs: 0 });
    const r = await c.request(`http://client.test:${port}/page`);
    expect(r).toMatchObject({ status: 200, ok: true, mime: 'text/plain', bytes: 9 });
    expect(r.body.toString()).toBe('pinned ok');
    expect(seen.map((s) => s.path)).toEqual(['/robots.txt', '/page']);
    expect(seen[1]!.ua).toBe(userAgentFor('collector'));
  });
});

const page = (body = 'x', init: ResponseInit = {}) => new Response(body, { status: 200, ...init });
describe('the client rules', () => {
  it('robots.txt: 401/403 means nothing may be read; 404, 5xx and no answer mean nothing is disallowed', async () => {
    for (const [status, allowed] of [[401, false], [403, false], [404, true], [500, true]] as const) {
      const c = createHttpClient({ purpose: 'collector', gapMs: 0, fetcher: async (u) => (u.endsWith('/robots.txt') ? new Response('', { status }) : page()) });
      expect((await c.robots('https://site.example/a')).allowed).toBe(allowed);
      if (!allowed) await expect(c.request('https://site.example/a')).rejects.toMatchObject({ kind: 'robots', errorClass: 'robots' });
    }
    const down = createHttpClient({ purpose: 'collector', gapMs: 0, fetcher: async (u) => { if (u.endsWith('/robots.txt')) throw Object.assign(new Error('fetch failed'), { cause: { code: 'ECONNRESET' } }); return page(); } });
    expect(await down.robots('https://site.example/a')).toMatchObject({ allowed: true, status: 'error' });
    // our own group first; a redirect to a disallowed address is refused before it is requested
    const hops: string[] = [];
    const c = createHttpClient({ purpose: 'collector', gapMs: 0, fetcher: async (u) => { hops.push(u); return u.endsWith('/robots.txt') ? page('User-agent: aipolicy-research\nDisallow: /private\n\nUser-agent: *\nDisallow: /') : u.endsWith('/go') ? new Response('', { status: 302, headers: { location: '/private/x' } }) : page(); } });
    expect((await c.request('https://r.example/open')).status).toBe(200);
    await expect(c.request('https://r.example/go')).rejects.toMatchObject({ kind: 'robots', status: 302 });
    expect(hops).not.toContain('https://r.example/private/x');
  });

  it('one request per host at a time by default; the queue\'s per-host limit raises it; a gap between requests', async () => {
    let running = 0, max = 0;
    const fetcher = async (u: string) => { if (u.endsWith('/robots.txt')) return new Response('', { status: 404 }); running++; max = Math.max(max, running); await new Promise((r) => setTimeout(r, 30)); running--; return page(); };
    const c = createHttpClient({ purpose: 'collector', gapMs: 0, fetcher });
    await Promise.all([1, 2, 3, 4].map((i) => c.request(`https://one.example/${i}`)));
    expect(max).toBe(1);
    max = 0; setHostConcurrency('two.example', 2);
    await Promise.all([1, 2, 3, 4].map((i) => c.request(`https://two.example/${i}`)));
    expect(max).toBe(2);
    setHostConcurrency('two.example', null);
    const at: number[] = [];
    const gapped = createHttpClient({ purpose: 'collector', gapMs: 60, fetcher: async (u) => { at.push(Date.now()); return u.endsWith('/robots.txt') ? new Response('', { status: 404 }) : page(); } });
    await gapped.request('https://gap.example/1'); await gapped.request('https://gap.example/2');
    expect(at).toHaveLength(3);
    for (let i = 1; i < at.length; i++) expect(at[i]! - at[i - 1]!).toBeGreaterThanOrEqual(55);
  });

  it('retries 5xx answers and time-outs when asked, never 4xx or 429', async () => {
    const answers = [503, 200];
    let calls = 0;
    const c = createHttpClient({ purpose: 'collector', gapMs: 0, retries: 2, retryDelayMs: 1, fetcher: async (u) => (u.endsWith('/robots.txt') ? new Response('', { status: 404 }) : (calls++, new Response('ok', { status: answers.shift() ?? 200 }))) });
    expect(await c.request('https://retry.example/x')).toMatchObject({ status: 200, attempts: 2 });
    for (const status of [404, 429]) {
      calls = 0;
      const d = createHttpClient({ purpose: 'collector', gapMs: 0, retries: 2, retryDelayMs: 1, fetcher: async (u) => (u.endsWith('/robots.txt') ? new Response('', { status: 404 }) : (calls++, new Response('', { status }))) });
      expect(await d.request('https://retry.example/y')).toMatchObject({ status, ok: false, attempts: 1 });
      expect(calls).toBe(1);
    }
    calls = 0;
    const t = createHttpClient({ purpose: 'collector', gapMs: 0, retries: 1, retryDelayMs: 1, fetcher: async (u) => { if (u.endsWith('/robots.txt')) return new Response('', { status: 404 }); calls++; throw Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' }); } });
    await expect(t.request('https://slow.example/')).rejects.toMatchObject({ kind: 'timeout', errorClass: 'network', network: 'timeout' });
    expect(calls).toBe(2);
  });

  it('streams the body and stops at the size limit; conditional requests; network failures are classified and tracked', async () => {
    const big = () => new Response(new ReadableStream({ start(ctl) { for (let i = 0; i < 20; i++) ctl.enqueue(new Uint8Array(1024)); ctl.close(); } }));
    const c = createHttpClient({ purpose: 'collector', gapMs: 0, maxBytes: 4096, fetcher: async (u) => (u.endsWith('/robots.txt') ? new Response('', { status: 404 }) : big()) });
    await expect(c.request('https://big.example/f')).rejects.toMatchObject({ kind: 'too_large', errorClass: 'validation' });
    const sent: Record<string, string>[] = [];
    const k = createHttpClient({ purpose: 'collector', gapMs: 0, fetcher: async (u, init) => { if (u.endsWith('/robots.txt')) return new Response('', { status: 404 }); sent.push(init.headers as Record<string, string>); return new Response(null, { status: 304 }); } });
    expect(await k.request('https://cond.example/feed', { etag: '"v1"', lastModified: 'Tue, 17 Nov 2026 10:00:00 GMT' })).toMatchObject({ status: 304, notModified: true, bytes: 0 });
    expect(sent[0]).toMatchObject({ 'If-None-Match': '"v1"', 'If-Modified-Since': 'Tue, 17 Nov 2026 10:00:00 GMT', 'User-Agent': userAgentFor('collector') });
    const network = new NetworkTracker();
    const n = createHttpClient({ purpose: 'collector', gapMs: 0, network, fetcher: async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }); } });
    const e = await n.request('https://down.example/x').catch((x) => x);
    expect(e).toBeInstanceOf(HttpError);
    expect(e).toMatchObject({ kind: 'network', network: 'connect', errorClass: 'network', transient: true });
    expect(network.summary()).toMatchObject({ failed: 1, reached: 0 });
  });

  it('User-Agent per purpose from the environment, with the built-in one as default', () => {
    expect(userAgentFor('news')).toBe('aipolicy-newsroom/1.0 (+https://aipolicy.ai/newsroom/)');
    expect(userAgentFor('collector', { HTTP_UA_COLLECTOR: 'aipolicy-research/2.0 (+https://aipolicy.ai/contact)' })).toBe('aipolicy-research/2.0 (+https://aipolicy.ai/contact)');
    expect(userAgentFor('collector', { HTTP_UA_COLLECTOR: 'x\u0000' })).toBe(userAgentFor('collector'));   // control characters are not a header value
  });
});
