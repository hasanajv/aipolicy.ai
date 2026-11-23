// M8.4 — the two middlewares of the public API (docs/API.md §4–§5), put in front of /v1/* and /v2/* by app.ts after the
// client key is known:
//   apiKeys()  optional API keys (modules/api/keys.ts). No header: nothing changes. A valid key: the per-key ceiling, then
//              the route limits counted per key (ratelimit.ts setLimitFactor). Anything else: 401 invalid_api_key.
//   usage()    counts the request after it was answered (route pattern, method, key, status class; modules/api/usage.ts)
//              and adds the Deprecation/Sunset headers of a deprecated operation (modules/api/deprecations.ts).
import type { Context, MiddlewareHandler } from 'hono';
import { routePath } from 'hono/route';
import type { Deps, Env } from '../../app.js';
import { hit, setLimitFactor } from '../../ratelimit.js';
import { API_KEY_HEADER, findActiveKey, touchKey } from './keys.js';
import { UsageRecorder, countedRoute } from './usage.js';
import { deprecationOf } from './deprecations.js';

const KEY_PREFIX = 'apikey:';

export function apiKeys(deps: Pick<Deps, 'db' | 'cfg'>): MiddlewareHandler<Env> {
  return async (c, next) => {
    // The key form of a client key is given only below, never taken from a forwarded address.
    if (c.get('clientKey')?.startsWith(KEY_PREFIX)) c.set('clientKey', 'invalid-forwarded-address');
    const raw = c.req.header(API_KEY_HEADER);
    if (raw === undefined || c.req.method === 'OPTIONS') return next();
    const key = await findActiveKey(deps.db, raw.trim());
    if (!key) return c.json({ error: 'invalid_api_key' }, 401);
    if (!(await hit(deps.db, deps.cfg.hashSecret, 'api-key', key.id, key.requests_per_minute, 1))) {
      c.header('Retry-After', '60');
      return c.json({ error: 'rate_limited', limit: 'api_key' }, 429);
    }
    const ck = `${KEY_PREFIX}${key.id}`;
    setLimitFactor(ck, key.route_limit_multiplier);
    c.set('clientKey', ck);
    c.set('apiKeyId', key.id);
    try { await touchKey(deps.db, key); } catch { /* last_used_at is a convenience */ }
    await next();
  };
}

export function usage(recorder: UsageRecorder): MiddlewareHandler<Env> {
  return async (c, next) => {
    await next();
    let route: string | undefined;
    try { route = routePath(c as Context, -1); } catch { route = undefined; }
    recorder.record(c.req.method, countedRoute(route), c.get('apiKeyId') ?? null, c.res.status);
    // Deprecated operations say so on every answer (modules/api/deprecations.ts).
    const dep = route ? deprecationOf(c.req.method, route) : undefined;
    if (dep) {
      try {
        c.res.headers.set('Deprecation', `@${Math.floor(new Date(dep.announced).getTime() / 1000)}`);
        c.res.headers.set('Sunset', new Date(dep.sunset).toUTCString());
        if (dep.replacement) c.res.headers.append('Link', `<${dep.replacement}>; rel="successor-version"`);
      } catch { /* immutable headers */ }
    }
  };
}
