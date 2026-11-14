import { Hono, type Context } from 'hono';
import { cors } from 'hono/cors';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import type { Config } from './config.js';
import type { Db } from './db.js';
import type { Mailer } from './mailer.js';
import type { CaptchaVerifier } from './captcha.js';
import { hit } from './ratelimit.js';
import { reportRoutes } from './routes/reports.js';
import { subscriptionRoutes } from './routes/subscriptions.js';
import { contactRoutes } from './routes/contact.js';
import { reportV2Routes } from './routes/reports-v2.js';
import { researchRoutes } from './routes/research.js';
import { newsRoutes } from './routes/news.js';

export interface Deps { cfg: Config; db: Db; mail: Mailer; captcha: CaptchaVerifier }
export type Env = { Variables: { clientKey: string } };

export function createApp(deps: Deps) {
  const app = new Hono<Env>();

  app.use('*', secureHeaders({ crossOriginResourcePolicy: 'same-site' }));
  app.use('*', async (c, next) => { await next(); if (!c.res.headers.get('Cache-Control')) c.header('Cache-Control', 'no-store'); });
  for (const prefix of ['/v1/*', '/v2/*']) {
    app.use(prefix, cors({
      origin: (origin) => (deps.cfg.siteOrigins.includes(origin) ? origin : null),
      allowMethods: ['GET', 'POST', 'DELETE'],
      allowHeaders: ['Content-Type', 'Idempotency-Key', 'X-Captcha-Token'],
      maxAge: 600,
    }));
    app.use(prefix, bodyLimit({ maxSize: 64 * 1024, onError: (c) => c.json({ error: 'payload_too_large' }, 413) }));

    // Client key for rate limiting. Only ever used inside an HMAC; never stored or logged.
    app.use(prefix, async (c, next) => {
      const fwd = deps.cfg.trustProxy ? c.req.header('x-forwarded-for')?.split(',')[0]?.trim() : undefined;
      const incoming = (c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined)?.incoming;
      c.set('clientKey', fwd || incoming?.socket?.remoteAddress || 'unknown');
      await next();
    });
  }

  app.get('/v1/health', (c) => c.json({ ok: true }));
  app.route('/v1/reports', reportRoutes(deps));
  app.route('/v1/subscriptions', subscriptionRoutes(deps));
  app.route('/v1/contact', contactRoutes(deps));
  app.route('/v2/reports', reportV2Routes(deps));
  app.route('/v1/research', researchRoutes(deps));
  app.route('/v1/news', newsRoutes(deps));

  app.notFound((c) => c.json({ error: 'not_found' }, 404));
  app.onError((err, c) => {
    // Log the error class only — never request bodies, which may contain testimony.
    console.error(`[api] ${c.req.method} ${new URL(c.req.url).pathname}: ${err.name}: ${err.message}`);
    return c.json({ error: 'server_error' }, 500);
  });
  return app;
}

/** Shared guard: rate limit + captcha. Returns a Response to short-circuit, or null to continue. */
export async function guard(c: Context<Env>, deps: Deps, bucket: string, limit: number, windowMinutes: number, captchaToken?: string) {
  if (!(await hit(deps.db, deps.cfg.hashSecret, bucket, c.get('clientKey'), limit, windowMinutes))) {
    return c.json({ error: 'rate_limited' }, 429);
  }
  if (!(await deps.captcha(captchaToken ?? c.req.header('x-captcha-token')))) {
    return c.json({ error: 'captcha_failed' }, 400);
  }
  return null;
}

export async function readJson(c: Context): Promise<unknown> {
  try { return await c.req.json(); } catch { return undefined; }
}
