// A global request budget for the whole server, across ALL clients (OPERATIONS.md §5.4, "Rate limits").
//
// The per-client limits (ratelimit.ts) stop one address from hammering a form or a list. They cannot stop a flood from
// many addresses at once: then every request is "the first" of its client and the database is exhausted. This limit
// counts every request together, in the process's memory (no database write per request, so the limiter itself costs
// nothing under load):
//
//   * a rate: a token bucket of RATE_LIMIT_GLOBAL_RPS requests per second on average, with bursts up to
//     RATE_LIMIT_GLOBAL_BURST (a page of the site fires a few requests at once);
//   * a concurrency cap: at most RATE_LIMIT_GLOBAL_CONCURRENCY requests in progress at the same time (the database pool
//     has 5–10 connections; beyond a few dozen waiting requests every answer only gets slower).
//
// Over either limit the answer is 429 {"error":"rate_limited"} with Retry-After: 1, at once, without touching the
// database. The admin panel (/admin) has its own, separate budget (RATE_LIMIT_ADMIN_RPS / _BURST), so a flood of the
// public API cannot lock the staff out while they deal with it. /v1/health and /v1/ready are never limited (the Docker
// health check and the uptime monitor must see the truth, not a 429).
//
// Defaults are protective for one API process on a small server (the load test of 23 Nov 2026 served ~150 requests/s
// with real data after migrations 165 and 180): 200 per second, bursts of 400, 32 in progress (beyond that a request
// only waits for one of the 5–10 database connections); admin 30 per second, bursts of 120. 0 switches a limit off. Under NODE_ENV=test the limits are off unless set explicitly (the suite makes thousands of calls a second).
// The budget is per process: with several API processes behind one proxy, divide the numbers.
//
// API keys (M8.4, modules/api/middleware.ts): a request that carries an X-API-Key header does not draw on the anonymous
// budget. Once the key is validated (apiKeys(), after this middleware) it draws on a separate ceiling shared by all keys
// (RATE_LIMIT_KEYED_RPS / _BURST, default 200 / 400), on top of the key's own requests-per-minute ceiling and its
// route-limit multiplier, which are unchanged. Anonymous traffic is limited exactly as without keys. The concurrency
// cap counts every public request, keyed or not, so requests with made-up keys (each costs one indexed lookup and is
// answered 401) cannot pile up either.
export interface GlobalLimitConfig { rps: number; burst: number; concurrency: number; adminRps: number; adminBurst: number; keyedRps: number; keyedBurst: number }

const num = (v: string | undefined, def: number) => {
  if (v === undefined || v.trim() === '') return def;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new Error('RATE_LIMIT_GLOBAL_* / RATE_LIMIT_ADMIN_* must be numbers ≥ 0 (0 = off)');
  return n;
};

export function globalLimitConfig(env: NodeJS.ProcessEnv = process.env, mode: 'development' | 'test' | 'production' = 'production'): GlobalLimitConfig {
  const off = mode === 'test';
  return {
    rps: num(env.RATE_LIMIT_GLOBAL_RPS, off ? 0 : 200),
    burst: num(env.RATE_LIMIT_GLOBAL_BURST, off ? 0 : 400),
    concurrency: num(env.RATE_LIMIT_GLOBAL_CONCURRENCY, off ? 0 : 32),
    adminRps: num(env.RATE_LIMIT_ADMIN_RPS, off ? 0 : 30),
    adminBurst: num(env.RATE_LIMIT_ADMIN_BURST, off ? 0 : 120),
    keyedRps: num(env.RATE_LIMIT_KEYED_RPS, off ? 0 : 200),
    keyedBurst: num(env.RATE_LIMIT_KEYED_BURST, off ? 0 : 400),
  };
}

/** A token bucket: `take()` is true while the average stays at or below `rps` with at most `burst` at once. */
export function tokenBucket(rps: number, burst: number, now: () => number = () => performance.now()) {
  const cap = Math.max(burst, rps, 1);
  let tokens = cap, at = now();
  return {
    take(): boolean {
      if (rps <= 0) return true;
      const t = now();
      tokens = Math.min(cap, tokens + ((t - at) / 1000) * rps);
      at = t;
      if (tokens < 1) return false;
      tokens -= 1;
      return true;
    },
  };
}

export const EXEMPT_PATHS = new Set(['/v1/health', '/v1/ready']);

/** Hono-style middleware factory (kept free of Hono types so core stays dependency-light). */
export const API_KEY_HEADER_LC = 'x-api-key';
export function globalLimiter(cfg: GlobalLimitConfig, now?: () => number) {
  const pub = tokenBucket(cfg.rps, cfg.burst, now), adm = tokenBucket(cfg.adminRps, cfg.adminBurst, now), keyed = tokenBucket(cfg.keyedRps ?? 0, cfg.keyedBurst ?? 0, now);
  let inFlight = 0;
  const stats = { limited: 0 };
  const refuse = () => {
    stats.limited++;
    return new Response(JSON.stringify({ error: 'rate_limited' }), { status: 429, headers: { 'Content-Type': 'application/json', 'Retry-After': '1', 'Cache-Control': 'no-store' } });
  };
  type C = { req: { path: string; header?: (name: string) => string | undefined }; res: Response; get?: (k: 'apiKeyId') => string | undefined };
  /** First, before anything touches the database: exemptions, admin budget, concurrency cap, anonymous budget. */
  const middleware = async (c: C, next: () => Promise<void>): Promise<Response | void> => {
    const p = c.req.path;
    if (EXEMPT_PATHS.has(p)) return next();
    if (p === '/admin' || p.startsWith('/admin/')) { if (!adm.take()) return refuse(); return next(); }
    if (cfg.concurrency > 0 && inFlight >= cfg.concurrency) return refuse();
    const withKey = c.req.header?.(API_KEY_HEADER_LC) !== undefined;
    if (!withKey && !pub.take()) return refuse();
    inFlight++;
    try { await next(); } finally { inFlight--; }
  };
  /** After apiKeys(): a validated key draws on the keyed ceiling. Without a key: nothing (already counted above). */
  const keyedMiddleware = async (c: C, next: () => Promise<void>): Promise<Response | void> => {
    if (c.get?.('apiKeyId') && !keyed.take()) return refuse();
    return next();
  };
  return { middleware, keyedMiddleware, stats, inFlight: () => inFlight };
}
