// Downloads for the register's monthly refresh: polite and plain. Since M4.3 a thin wrapper over the shared client
// (core/http.ts), which provides every rule below:
//   - an identifying User-Agent; robots.txt honoured for every address (agent "aipolicy-research", else "*"), with its
//     Crawl-delay; robots.txt answering 401/403 means nothing may be read;
//   - one request per host at a time with a pause between them; a time limit and a size limit (streamed);
//   - only public http(s) addresses, checked on every redirect, connection pinned to the checked address;
//   - a refusal (401, 403, 429, a CAPTCHA page) is an error that is recorded: nothing is retried around it, no login,
//     no browser automation.
import type { Fetcher } from '../core/http.js';
import { createHttpClient, userAgentFor, HttpError, type HttpClient } from '../core/http.js';
import type { AdapterContext } from './adapters/types.js';
import type { NetworkTracker } from '../net-health.js';

const REGISTER_UA = userAgentFor('register');

/** `network`: counts the hosts reached and those not reachable at all, for the run's circuit breaker (net-health.ts). */
export function createContext(o: { fetcher?: Fetcher; now?: Date; gapMs?: number; log?: (m: string) => void; timeoutMs?: number; network?: NetworkTracker } = {}): AdapterContext {
  const gap = o.gapMs ?? Number(process.env.REGISTER_HOST_GAP_MS ?? process.env.CRAWL_HOST_GAP_MS ?? 1500);
  // One client per run: its robots.txt cache lives as long as the run (a new run reads robots.txt again).
  const client = createHttpClient({ purpose: 'register', userAgent: REGISTER_UA, fetcher: o.fetcher, gapMs: gap, honourCrawlDelay: true, network: o.network,
    robotsTimeoutMs: 20_000, robotsOnRedirect: false });
  return contextFromClient(client, { now: o.now, log: o.log, timeoutMs: o.timeoutMs });
}

/** An adapter context over any shared client (the register connector passes the collector's client). */
export function contextFromClient(client: HttpClient, o: { now?: Date; log?: (m: string) => void; timeoutMs?: number } = {}): AdapterContext {
  return {
    now: o.now ?? new Date(),
    log: o.log ?? (() => {}),
    async get(url, opts = {}) {
      const max = opts.maxBytes ?? 80 * 1024 * 1024;
      try {
        const r = await client.request(url, { accept: opts.accept ?? '*/*', maxBytes: max, timeoutMs: o.timeoutMs ?? 120_000 });
        if (!r.ok) throw new Error(`HTTP ${r.status} from ${new URL(r.url).host}${new URL(r.url).pathname}`);
        return { status: r.status, data: r.body, contentType: r.contentType, url: r.finalUrl, result: r };
      } catch (e) {
        if (!(e instanceof HttpError)) throw e;
        const u = (() => { try { return new URL(url); } catch { return null; } })();
        if (e.kind === 'refused' && !e.cause) throw new Error(`refused: not a public http(s) address (${url})`);
        if (e.kind === 'robots') throw new Error(`robots.txt of ${u?.host} does not allow ${u?.pathname}`);
        if (e.kind === 'too_large') throw new Error(`file larger than ${max} bytes at ${u?.host}${u?.pathname}`);
        throw e.cause ?? e;   // network failures and refusals keep their original error
      }
    },
  };
}
