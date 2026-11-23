import { Hono } from 'hono';
import { z } from 'zod';
import { guard, readJson, type Deps, type Env } from '../app.js';
import { hmac, randomToken } from '../crypto.js';
import { log } from '../core/log.js';

const subscribeSchema = z.object({
  email: z.email().max(254),
  source: z.string().max(60).optional(),   // which page's footer, for attribution
  captchaToken: z.string().max(4096).optional(),
}).strict();
const tokenSchema = z.object({ token: z.string().min(20).max(100) }).strict();

/** Unsubscribe token for an address: derived (not stored), so the newsletter sender can build the
 *  one-click link (RFC 8058 List-Unsubscribe) for every issue without keeping tokens in the database. */
export const unsubscribeToken = (hashSecret: Buffer, email: string) =>
  hmac(hashSecret, `unsub|${hmac(hashSecret, `email|${email.trim().toLowerCase()}`)}`);

export function subscriptionRoutes(deps: Deps) {
  const { db, cfg, mail } = deps;
  const app = new Hono<Env>();
  const emailHash = (email: string) => hmac(cfg.hashSecret, `email|${email.trim().toLowerCase()}`);
  const tokenHash = (t: string) => hmac(cfg.hashSecret, `token|${t}`);

  // POST /v1/subscriptions — always answers 202 with the same body, whatever the address's state,
  // so the endpoint cannot be used to test whether someone is subscribed.
  app.post('/', async (c) => {
    const body = subscribeSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const blocked = await guard(c, deps, 'subscribe', 5, 60, body.data.captchaToken);
    if (blocked) return blocked;

    const email = body.data.email.trim().toLowerCase();
    const h = emailHash(email);
    const suppressed = await db.query('SELECT 1 FROM suppressions WHERE email_hash = $1', [h]);
    const existing = await db.query<{ status: string }>('SELECT status FROM subscriptions WHERE email_hash = $1', [h]);
    if (!suppressed.rows.length && existing.rows[0]?.status !== 'confirmed') {
      const confirm = randomToken();
      const unsub = unsubscribeToken(cfg.hashSecret, email); // the hash lets /unsubscribe find the row
      await db.query(
        `INSERT INTO subscriptions (email, email_hash, confirm_token_hash, unsub_token_hash, source)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (email_hash) DO UPDATE SET confirm_token_hash = EXCLUDED.confirm_token_hash,
           unsub_token_hash = EXCLUDED.unsub_token_hash, created_at = now()`,
        [email, h, tokenHash(confirm), tokenHash(unsub), body.data.source ?? null]);
      const base = cfg.publicSiteUrl.replace(/\/$/, '');
      try {
        await mail({
          to: email,
          subject: 'Confirm your aipolicy Weekly Newsletter subscription',
          text: `Please confirm your subscription to the aipolicy Weekly Newsletter (every Monday):\n${base}/newsletter/confirm/?token=${confirm}\n\nIf you did not ask for this, ignore this e-mail and nothing will happen.`,
        });
      } catch (e) {
        // A mail outage must not turn into a different answer for this address (or a 500), and the provider's error
        // text can contain the address: log the kind of error only. The person can sign up again; it sends a new link.
        log('error', 'confirmation mail not sent', { component: 'subscriptions', error: (e as Error).name });
      }
    }
    return c.json({ status: 'pending_confirmation' }, 202);
  });

  // POST /v1/subscriptions/confirm — double opt-in.
  app.post('/confirm', async (c) => {
    const body = tokenSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const { rows } = await db.query(
      `UPDATE subscriptions SET status = 'confirmed', confirmed_at = now(), confirm_token_hash = NULL
       WHERE confirm_token_hash = $1 RETURNING id`, [tokenHash(body.data.token)]);
    return rows.length ? c.json({ status: 'confirmed' }) : c.json({ error: 'not_found' }, 404);
  });

  // POST /v1/subscriptions/unsubscribe — one-click (RFC 8058). Deletes the address, keeps a suppression hash.
  app.post('/unsubscribe', async (c) => {
    const token = c.req.query('token') ?? (tokenSchema.safeParse(await readJson(c)).data?.token);
    if (!token) return c.json({ error: 'invalid' }, 400);
    const { rows } = await db.query<{ email_hash: string }>(
      'DELETE FROM subscriptions WHERE unsub_token_hash = $1 RETURNING email_hash', [tokenHash(token)]);
    if (rows[0]) await db.query('INSERT INTO suppressions (email_hash) VALUES ($1) ON CONFLICT DO NOTHING', [rows[0].email_hash]);
    return c.json({ status: 'unsubscribed' }); // same answer either way
  });

  // Keep the newsletter, stop invitations to take part in studies (link in every study invitation).
  app.post('/study-invites', async (c) => {
    const token = c.req.query('token') ?? (tokenSchema.safeParse(await readJson(c)).data?.token);
    if (!token) return c.json({ error: 'invalid' }, 400);
    await db.query('UPDATE subscriptions SET study_invites = false WHERE unsub_token_hash = $1', [tokenHash(token)]);
    return c.json({ status: 'study_invites_off' }); // same answer either way
  });

  return app;
}
