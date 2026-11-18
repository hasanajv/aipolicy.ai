// Downloads for the register's monthly refresh: polite and plain.
//   - an identifying User-Agent; robots.txt honoured for every address (agent "aipolicy-research", else "*");
//   - one request per host at a time with a pause between them; a time limit and a size limit;
//   - only public http(s) addresses, checked on every redirect;
//   - a refusal (401, 403, 429, a CAPTCHA page) is an error that is recorded: nothing is retried around it, no login,
//     no browser automation.
import type { Fetcher } from '../news/ingest.js';
import { publicHttpUrl, safeFetch, parseRobots, robotsAllows, readCapped } from '../news/web.js';
import type { AdapterContext } from './adapters/types.js';
import { networkFailure, type NetworkTracker } from '../net-health.js';

const REGISTER_UA = 'aipolicy-research/1.0 (public-sector algorithm register)';
const AGENT = 'aipolicy-research';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** `network`: counts the hosts reached and those not reachable at all, for the run's circuit breaker (net-health.ts). */
export function createContext(o: { fetcher?: Fetcher; now?: Date; gapMs?: number; log?: (m: string) => void; timeoutMs?: number; network?: NetworkTracker } = {}): AdapterContext {
  const fetcher: Fetcher = o.fetcher ?? ((url, init) => fetch(url, init));
  const tracked = async (url: string, init: RequestInit) => {
    try { const res = await safeFetch(url, fetcher, init); o.network?.reachedUrl(url); return res; }
    catch (e) { const k = networkFailure(e); if (k) o.network?.failedUrl(url, k); throw e; }
  };
  const gap = o.gapMs ?? Number(process.env.REGISTER_HOST_GAP_MS ?? process.env.CRAWL_HOST_GAP_MS ?? 1500);
  const lastHit = new Map<string, number>();
  const robots = new Map<string, { allow: boolean; path: string }[]>();
  const delay = new Map<string, number>();   // Crawl-delay from robots.txt, in ms (capped at 30 s)
  const headers = (accept: string) => ({ 'User-Agent': REGISTER_UA, Accept: accept });
  const pause = async (host: string) => {
    const wait = (lastHit.get(host) ?? 0) + Math.max(gap, gap ? delay.get(host) ?? 0 : 0) - Date.now();
    if (wait > 0) await sleep(wait);
    lastHit.set(host, Date.now());
  };
  async function allowed(u: URL): Promise<boolean> {
    let rules = robots.get(u.origin);
    if (!rules) {
      await pause(u.host);
      try {
        const res = await tracked(`${u.origin}/robots.txt`, { headers: headers('text/plain'), signal: AbortSignal.timeout(20_000) });
        if (res.status === 401 || res.status === 403) rules = [{ allow: false, path: '/' }];
        else if (res.ok) {
          const txt = (await readCapped(res, 500_000).catch(() => Buffer.alloc(0))).toString('utf8');
          rules = parseRobots(txt, AGENT);
          // Crawl-delay of the group that applies to us (our agent, else "*"); other robots' groups are not ours.
          let cd = 0, agents: string[] = [], lastWasAgent = false, own = -1;
          for (const raw of txt.split(/\r?\n/)) {
            const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(raw.replace(/#.*/, '').trim());
            if (!m) continue;
            const key = m[1]!.toLowerCase(), val = m[2]!.trim().toLowerCase();
            if (key === 'user-agent') { if (!lastWasAgent) agents = []; agents.push(val); lastWasAgent = true; continue; }
            lastWasAgent = false;
            if (key !== 'crawl-delay' || !Number(val)) continue;
            const rank = agents.includes(AGENT) ? 2 : agents.includes('*') ? 1 : 0;
            if (rank > own) { own = rank; cd = rank ? Number(val) : cd; }
          }
          if (cd) delay.set(u.host, Math.min(30, cd) * 1000);
        } else rules = [];
      } catch { rules = []; }   // no robots.txt to read: nothing is disallowed
      robots.set(u.origin, rules);
    }
    return robotsAllows(rules, u.pathname + u.search);
  }
  return {
    now: o.now ?? new Date(),
    log: o.log ?? (() => {}),
    async get(url, opts = {}) {
      const u = publicHttpUrl(url);
      if (!u) throw new Error(`refused: not a public http(s) address (${url})`);
      if (!(await allowed(u))) throw new Error(`robots.txt of ${u.host} does not allow ${u.pathname}`);
      await pause(u.host);
      const res = await tracked(u.toString(), { headers: headers(opts.accept ?? '*/*'), signal: AbortSignal.timeout(o.timeoutMs ?? 120_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status} from ${u.host}${u.pathname}`);
      const max = opts.maxBytes ?? 80 * 1024 * 1024;
      // Read as a stream and stop at the limit: a body without a Content-Length is never held in memory whole.
      const data = await readCapped(res, max).catch((e) => { throw (e as { code?: string }).code === 'TOO_LARGE' ? new Error(`file larger than ${max} bytes at ${u.host}${u.pathname}`) : e; });
      return { status: res.status, data, contentType: res.headers.get('content-type'), url: res.url || u.toString() };
    },
  };
}
