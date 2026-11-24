// Public aipolicy Monthly (and the Weekly editions before it): the archive of distributed editions (never drafts or approved-but-unsent editions),
// subscriber preferences by link token, and the mail provider's bounce and complaint webhook.
//   GET  /v1/newsletter/editions                list of distributed editions
//   GET  /v1/newsletter/editions/:n             one edition as JSON (for the site's reading page)
//   GET  /v1/newsletter/editions/:n.html        the web edition
//   GET  /v1/newsletter/editions/:n.pdf         the PDF
//   GET|POST /v1/newsletter/preferences?token=  topics and frequency (token from the e-mail's links)
//   POST /v1/newsletter/mail-events             bounces and complaints (shared secret MAIL_WEBHOOK_SECRET)
import crypto from 'node:crypto';
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps, Env } from '../app.js';
import { readJson } from '../app.js';
import { hmac } from '../crypto.js';
import { renderContext, renderWeb } from '../weekly/render.js';
import { mailEvent, publicationName } from '../weekly/editions.js';
import type { Edition } from '../weekly/generate.js';

const day = (d: unknown) => (d == null ? null : (d instanceof Date ? d.toISOString() : String(d)).slice(0, 10));
const TOPICS = ['policy', 'research', 'society', 'watch'];

export function newsletterRoutes(deps: Deps) {
  const { db, cfg } = deps;
  const app = new Hono<Env>();
  const site = cfg.publicSiteUrl.replace(/\/$/, '');
  const distributed = async (n: number) => (await db.query<any>(`SELECT e.*, v.content FROM newsletter_editions e JOIN newsletter_versions v ON v.edition_id = e.id AND v.version = e.approved_version
    WHERE e.number = $1 AND e.status = 'distributed'`, [n])).rows[0];

  app.get('/editions', async (c) => {
    const rows = (await db.query<any>(`SELECT e.number, e.cadence, e.period_start, e.period_end, e.distributed_at, e.categories, e.pages, v.content->>'headline' AS headline, v.content->>'intro' AS intro
      FROM newsletter_editions e JOIN newsletter_versions v ON v.edition_id = e.id AND v.version = e.approved_version WHERE e.status = 'distributed' ORDER BY e.number DESC LIMIT 200`)).rows;
    c.header('Cache-Control', 'public, max-age=600');
    return c.json({ items: rows.map((r) => ({ number: r.number, cadence: r.cadence, publication: publicationName(r.cadence), headline: r.headline, summary: (r.intro ?? '').slice(0, 300), periodStart: day(r.period_start), periodEnd: day(r.period_end), publishedOn: day(r.distributed_at),
      categories: r.categories, pages: r.pages, html: `${cfg.publicApiUrl}/v1/newsletter/editions/${r.number}.html`, pdf: `${cfg.publicApiUrl}/v1/newsletter/editions/${r.number}.pdf`, path: `/newsletter/edition/?n=${r.number}` })) });
  });
  app.get('/editions/:file', async (c) => {
    const m = /^(\d{1,5})(\.html|\.pdf)?$/.exec(c.req.param('file'));
    if (!m) return c.json({ error: 'invalid' }, 400);
    const e = await distributed(Number(m[1]));
    if (!e) return c.json({ error: 'not_found' }, 404);
    if (m[2] === '.pdf') {
      if (!e.pdf) return c.json({ error: 'not_found' }, 404);
      return c.body(Buffer.from(e.pdf), 200, { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="aipolicy-${e.cadence === 'weekly' ? 'weekly' : 'monthly'}-${e.number}.pdf"`, 'Cache-Control': 'public, max-age=86400' });
    }
    const ctx = await renderContext(db, e.id, site, {}, cfg.publicApiUrl);
    if (m[2] === '.html') return c.html(renderWeb(e.content as Edition, ctx), 200, { 'Cache-Control': 'public, max-age=3600', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src https: data:" });
    c.header('Cache-Control', 'public, max-age=600');
    return c.json({ number: e.number, cadence: e.cadence, publication: publicationName(e.cadence), publishedOn: day(e.distributed_at), periodStart: day(e.period_start), periodEnd: day(e.period_end), pages: e.pages, content: e.content,
      sources: Object.fromEntries([...ctx.sources].map(([k, v]) => [k, { title: v.title, url: v.url, platformUrl: v.internal_url }])), pdf: e.pdf ? `${cfg.publicApiUrl}/v1/newsletter/editions/${e.number}.pdf` : null });
  });

  // ---------------------------------------------------------------- preferences (token = the e-mail's unsubscribe token)
  const tokenHash = (t: string) => hmac(cfg.hashSecret, `token|${t}`);
  const byToken = async (t: string | undefined) => (t && t.length >= 20 && t.length <= 100 ? (await db.query<any>(`SELECT id, email_hash, topics, frequency, language FROM subscriptions WHERE unsub_token_hash = $1 AND status = 'confirmed'`, [tokenHash(t)])).rows[0] : null);
  app.get('/preferences', async (c) => {
    const s = await byToken(c.req.query('token'));
    if (!s) return c.json({ error: 'not_found' }, 404);
    return c.json({ topics: s.topics, frequency: s.frequency, language: s.language, available: { topics: TOPICS, frequency: ['monthly'], language: ['en'] } });
  });
  app.post('/preferences', async (c) => {
    const s = await byToken(c.req.query('token'));
    const b = z.object({ topics: z.array(z.enum(TOPICS as [string, ...string[]])).max(4), frequency: z.enum(['monthly']).default('monthly'), language: z.enum(['en']).default('en') }).strict().safeParse(await readJson(c));
    if (!s || !b.success) return c.json({ error: s ? 'invalid' : 'not_found' }, s ? 400 : 404);
    await db.query(`UPDATE subscriptions SET topics = $2, frequency = $3, language = $4 WHERE id = $1`, [s.id, b.data.topics, b.data.frequency, b.data.language]);
    await db.query(`INSERT INTO newsletter_events (email_hash, kind, detail) VALUES ($1,'preferences',$2)`, [s.email_hash, JSON.stringify(b.data)]);
    return c.json({ ok: true });
  });

  // ---------------------------------------------------------------- bounces and complaints
  app.post('/mail-events', async (c) => {
    const secret = process.env.MAIL_WEBHOOK_SECRET;
    const given = c.req.header('x-mail-webhook-secret') ?? '';
    if (!secret || given.length !== secret.length || !crypto.timingSafeEqual(Buffer.from(given), Buffer.from(secret))) return c.json({ error: 'forbidden' }, 403);
    const b = z.object({ events: z.array(z.object({ type: z.enum(['bounce', 'complaint']), email: z.email().max(254), permanent: z.boolean().default(true), detail: z.string().max(200).optional() })).min(1).max(500) }).safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    for (const e of b.data.events) await mailEvent(db, cfg, e.type, e.email, e.permanent, e.detail ?? null);
    return c.json({ ok: true, processed: b.data.events.length });
  });

  return app;
}
