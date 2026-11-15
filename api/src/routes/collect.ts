// POST /v1/collect — one page view from the website or the app. No cookies; nothing is stored on the device.
// Body (sent as text/plain to avoid a preflight): { path, ref, app }.
import crypto from 'node:crypto';
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps, Env } from '../app.js';
import { hit } from '../ratelimit.js';

const body = z.object({ path: z.string().max(300), ref: z.string().max(500).optional(), app: z.boolean().optional() });
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|monitor|curl|wget|python|axios|node-fetch/i;
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const monday = (d: Date) => { const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return ymd(x); };

export function collectRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();
  const salt = async (period: string) => {
    const s = (await db.query<{ salt: string }>(`INSERT INTO analytics_salts (period, salt) VALUES ($1, $2) ON CONFLICT (period) DO UPDATE SET period = EXCLUDED.period RETURNING salt`,
      [period, crypto.randomBytes(24).toString('base64url')])).rows[0]!.salt;
    return s;
  };
  app.post('/', async (c) => {
    const ua = c.req.header('user-agent') ?? '';
    if (!ua || BOT.test(ua)) return c.body(null, 204);
    if (!(await hit(db, deps.cfg.hashSecret, 'collect', c.get('clientKey'), 120, 10))) return c.body(null, 204);
    let parsed;
    try { parsed = body.safeParse(JSON.parse(await c.req.text())); } catch { return c.body(null, 204); }
    if (!parsed.success) return c.body(null, 204);
    const d = parsed.data;
    let path = d.path.split('#')[0]!;
    const storyId = path.startsWith('/newsroom/story/') ? new URLSearchParams(path.split('?')[1] ?? '').get('id') : null;
    path = path.split('?')[0]!.slice(0, 200) || '/';
    let ref: string | null = null;
    try { const h = d.ref ? new URL(d.ref).hostname : null; ref = h && !deps.cfg.siteOrigins.some((o) => o.includes(h)) ? h.replace(/^www\./, '') : null; } catch { /* not a URL */ }
    const device = /ipad|tablet/i.test(ua) ? 'tablet' : /mobi|android|iphone/i.test(ua) ? 'mobile' : 'desktop';
    const platform = d.app ? 'app' : 'web';
    const now = new Date();
    await db.query(`INSERT INTO page_views (path, story_id, referrer, platform, device) VALUES ($1,$2,$3,$4,$5)`,
      [path, storyId && /^[0-9a-f-]{36}$/i.test(storyId) ? storyId : null, ref, platform, device]);
    const who = `${c.get('clientKey')}|${ua}`;
    const [day, week] = [ymd(now), monday(now)];
    const hd = crypto.createHash('sha256').update(`${await salt('d:' + day)}|${who}`).digest('base64url').slice(0, 22);
    const hw = crypto.createHash('sha256').update(`${await salt('w:' + week)}|${who}`).digest('base64url').slice(0, 22);
    await db.query(`INSERT INTO visitors_daily (day, hash, platform) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [day, hd, platform]);
    await db.query(`INSERT INTO visitors_weekly (week, hash, platform) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [week, hw, platform]);
    return c.body(null, 204);
  });
  return app;
}
