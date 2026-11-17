// Free reader accounts: sign-in by e-mail link, saved items, followed countries and topics, e-mail updates.
//
//   * No passwords and no payments. A reader asks for a link, opens it, and is signed in.
//   * No cookies: the website (aipolicy.ai), the API (api.aipolicy.ai) and the phone app (https://localhost,
//     capacitor://localhost) are different origins. The session token is returned once and sent back as
//     `Authorization: Bearer …`; only its keyed hash is stored.
//   * Entirely separate from staff accounts (admin/auth.ts): different tables, different token, and the admin
//     panel only ever reads its own cookie. A reader session can never open /admin.
//   * The address is stored encrypted and looked up by a keyed hash. Addresses and tokens are never logged.
import crypto from 'node:crypto';
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { guard, readJson, type Deps, type Env } from '../app.js';
import { decrypt, encrypt, hmac, randomToken } from '../crypto.js';
import { hit } from '../ratelimit.js';
import { alertsOffToken, readerEmail, readerEmailAad } from '../account/alerts.js';

const SAVED_KINDS = ['news', 'record', 'institution', 'research', 'edition'] as const;
const FOLLOW_KINDS = ['country', 'topic'] as const;
const MAX_SAVED = 500;
const MAX_FOLLOWS = 100;

const ref = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/);
// A page on the public site: starts with one slash, never another host ("//…") and no spaces or backslashes.
const sitePath = z.string().max(300).regex(/^\/(?!\/)[^\s\\]*$/);
const loginSchema = z.object({ email: z.email().max(254), captchaToken: z.string().max(4096).optional() }).strict();
const tokenSchema = z.object({ token: z.string().min(20).max(200) }).strict();
const meSchema = z.object({ alert_frequency: z.enum(['daily', 'weekly', 'off']) }).strict();
const savedSchema = z.object({ kind: z.enum(SAVED_KINDS), ref, title: z.string().trim().min(1).max(300), path: sitePath }).strict();
const followSchema = z.object({ kind: z.enum(FOLLOW_KINDS), ref }).strict();
const savedKey = z.object({ kind: z.enum(SAVED_KINDS), ref }).strict();
const followKey = followSchema;

type Reader = { id: string; email_enc: unknown; alert_frequency: string; created_at: string; tokenHash: string };
type AccountEnv = { Variables: Env['Variables'] & { reader: Reader } };

export function accountRoutes(deps: Deps) {
  const { db, cfg, mail } = deps;
  const app = new Hono<AccountEnv>();
  const emailHash = (email: string) => hmac(cfg.hashSecret, `email|${email}`);
  const loginHash = (t: string) => hmac(cfg.hashSecret, `reader-login|${t}`);
  const sessionHash = (t: string) => hmac(cfg.hashSecret, `reader-session|${t}`);
  const loginAad = (h: string) => `reader-login|${h}|email`;
  const limited = (c: Context<AccountEnv>) => c.json({ error: 'rate_limited' }, 429);

  // POST /v1/account/login — always 202 with the same body: the endpoint cannot be used to test whether an address
  // has an account. (Every valid address gets a link; an account is created when a link is first opened.)
  app.post('/login', async (c) => {
    const body = loginSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const blocked = await guard(c as unknown as Context<Env>, deps, 'account-login', 5, 60, body.data.captchaToken);
    if (blocked) return blocked;

    const email = body.data.email.trim().toLowerCase();
    const h = emailHash(email);
    // Per address: at most three links in 15 minutes, whoever asks. Over the limit the answer stays the same.
    if (await hit(db, cfg.hashSecret, 'account-login-email', h, 3, 15)) {
      const closed = (await db.query('SELECT 1 FROM reader_users WHERE email_hash = $1 AND deleted_at IS NOT NULL', [h])).rows.length;
      if (!closed) {
        const token = randomToken();
        await db.query('DELETE FROM reader_login_tokens WHERE email_hash = $1 AND (expires_at < now() OR used_at IS NOT NULL)', [h]);
        await db.query('INSERT INTO reader_login_tokens (token_hash, email_hash, email_enc) VALUES ($1, $2, $3)',
          [loginHash(token), h, encrypt(cfg.reportKeys, email, loginAad(h))]);
        const base = cfg.publicSiteUrl.replace(/\/$/, '');
        try {
          await mail({
            to: email,
            subject: 'Your aipolicy sign-in link',
            text: `Open this link to sign in to your free aipolicy account:\n${base}/account/?token=${token}\n\nThe link works once and expires in 15 minutes.\nIf you did not ask for it, ignore this e-mail: nothing happens and no account is created.`,
          });
        } catch (e) {
          console.error(`[account] sign-in mail failed: ${(e as Error).name}`);   // never the address or the link
        }
      }
    }
    return c.json({ status: 'link_sent' }, 202);
  });

  // POST /v1/account/session — exchanges the link's token (single use, 15 minutes) for a session token (60 days).
  app.post('/session', async (c) => {
    const body = tokenSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    if (!(await hit(db, cfg.hashSecret, 'account-session', c.get('clientKey'), 20, 60))) return limited(c);
    // One statement marks the link used, so two requests with the same link cannot both succeed.
    const t = (await db.query<{ email_hash: string; email_enc: unknown }>(
      `UPDATE reader_login_tokens SET used_at = now() WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
       RETURNING email_hash, email_enc`, [loginHash(body.data.token)])).rows[0];
    if (!t) return c.json({ error: 'invalid_token' }, 401);

    const find = async () => (await db.query<{ id: string; deleted_at: string | null }>('SELECT id, deleted_at FROM reader_users WHERE email_hash = $1', [t.email_hash])).rows[0];
    let user = await find();
    if (!user) {
      const id = crypto.randomUUID();
      const email = decrypt(cfg.reportKeys, Buffer.from(t.email_enc as Uint8Array), loginAad(t.email_hash));
      await db.query('INSERT INTO reader_users (id, email_hash, email_enc) VALUES ($1, $2, $3) ON CONFLICT (email_hash) DO NOTHING',
        [id, t.email_hash, encrypt(cfg.reportKeys, email, readerEmailAad(id))]);
      user = await find();
    }
    if (!user || user.deleted_at) return c.json({ error: 'invalid_token' }, 401);
    // The link proved the address: other outstanding links for it are no longer needed.
    await db.query('DELETE FROM reader_login_tokens WHERE email_hash = $1', [t.email_hash]);
    const session = randomToken();
    await db.query('INSERT INTO reader_sessions (token_hash, user_id) VALUES ($1, $2)', [sessionHash(session), user.id]);
    await db.query('UPDATE reader_users SET last_login_at = now() WHERE id = $1', [user.id]);
    return c.json({ token: session, expiresInDays: 60 });
  });

  // POST /v1/account/alerts-off — the "stop these e-mails" link in every update (also RFC 8058 one-click).
  // Needs no sign-in; the token is derived from the account and only switches updates off.
  app.post('/alerts-off', async (c) => {
    const token = c.req.query('token') ?? (tokenSchema.safeParse(await readJson(c)).data?.token);
    if (!token || token.length > 200) return c.json({ error: 'invalid' }, 400);
    if (!(await hit(db, cfg.hashSecret, 'account-alerts-off', c.get('clientKey'), 30, 60))) return limited(c);
    const id = token.split('.')[0] ?? '';
    if (z.uuid().safeParse(id).success) {
      const want = Buffer.from(alertsOffToken(cfg.hashSecret, id));
      const got = Buffer.from(token);
      if (got.length === want.length && crypto.timingSafeEqual(got, want)) await db.query(`UPDATE reader_users SET alert_frequency = 'off' WHERE id = $1`, [id]);
    }
    return c.json({ status: 'alerts_off' }); // same answer either way
  });

  // GET /v1/account/options — what can be followed: the countries of the Intelligence Hub, its themes, and the
  // AIPolicy News sections. Public reference data.
  const topicRows = () => db.query<{ ref: string; name: string; source: string }>(
    `SELECT slug AS ref, name, 'news' AS source, ord::int AS sort FROM news_categories WHERE active
     UNION ALL SELECT code, name, 'hub', 100 + sort FROM intel_themes ORDER BY sort, name`);
  app.get('/options', async (c) => {
    const countries = (await db.query<{ code: string; name: string }>('SELECT code, name FROM countries ORDER BY name')).rows;
    c.header('Cache-Control', 'public, max-age=3600');
    return c.json({ countries, topics: (await topicRows()).rows.map((t) => ({ ref: t.ref, name: t.name, source: t.source })) });
  });

  // ------------------------------------------------------------------ signed-in routes
  const signedIn = async (c: Context<AccountEnv>, next: () => Promise<void>) => {
    const m = /^Bearer ([A-Za-z0-9_-]{20,200})$/.exec(c.req.header('authorization') ?? '');
    if (!m) return c.json({ error: 'unauthorized' }, 401);
    const h = sessionHash(m[1]!);
    const u = (await db.query<Omit<Reader, 'tokenHash'> & { stale: boolean }>(
      `SELECT u.id, u.email_enc, u.alert_frequency, u.created_at, s.last_seen_at < now() - interval '1 hour' AS stale
         FROM reader_sessions s JOIN reader_users u ON u.id = s.user_id
        WHERE s.token_hash = $1 AND s.expires_at > now() AND u.deleted_at IS NULL`, [h])).rows[0];
    if (!u) return c.json({ error: 'unauthorized' }, 401);
    if (u.stale) await db.query('UPDATE reader_sessions SET last_seen_at = now() WHERE token_hash = $1', [h]);
    c.set('reader', { ...u, tokenHash: h });
    await next();
  };
  for (const p of ['/me', '/logout', '/saved', '/saved/*', '/follows', '/follows/*']) app.use(p, signedIn);

  app.get('/me', (c) => {
    const u = c.get('reader');
    return c.json({ email: readerEmail(cfg, u.id, u.email_enc), alert_frequency: u.alert_frequency, created_at: u.created_at });
  });
  // PUT is the documented method; POST is accepted too because the public CORS policy allows GET, POST and DELETE.
  app.on(['PUT', 'POST'], '/me', async (c) => {
    const body = meSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    // Switching updates on starts from now: nothing published while they were off is sent later.
    await db.query(`UPDATE reader_users SET alert_frequency = $2, alert_checked_at = CASE WHEN alert_frequency = 'off' THEN now() ELSE alert_checked_at END WHERE id = $1`,
      [c.get('reader').id, body.data.alert_frequency]);
    return c.json({ alert_frequency: body.data.alert_frequency });
  });
  app.post('/logout', async (c) => {
    await db.query('DELETE FROM reader_sessions WHERE token_hash = $1', [c.get('reader').tokenHash]);
    return c.json({ status: 'signed_out' });
  });
  // DELETE /v1/account/me — erases the account at once: address, sessions, saved items, follows and the update log
  // (ON DELETE CASCADE), and any sign-in link still outstanding for the address.
  app.delete('/me', async (c) => {
    const { rows } = await db.query<{ email_hash: string }>('DELETE FROM reader_users WHERE id = $1 RETURNING email_hash', [c.get('reader').id]);
    if (rows[0]) await db.query('DELETE FROM reader_login_tokens WHERE email_hash = $1', [rows[0].email_hash]);
    return c.json({ status: 'deleted' });
  });

  // ---- saved items
  app.get('/saved', async (c) => {
    const { rows } = await db.query('SELECT kind, ref, title, path, saved_at FROM reader_saved WHERE user_id = $1 ORDER BY saved_at DESC', [c.get('reader').id]);
    return c.json({ items: rows });
  });
  app.on(['PUT', 'POST'], '/saved', async (c) => {
    const body = savedSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const id = c.get('reader').id;
    const count = (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM reader_saved WHERE user_id = $1', [id])).rows[0]!.n;
    if (count >= MAX_SAVED) return c.json({ error: 'limit_reached' }, 409);
    await db.query(
      `INSERT INTO reader_saved (user_id, kind, ref, title, path) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id, kind, ref) DO UPDATE SET title = EXCLUDED.title, path = EXCLUDED.path`,
      [id, body.data.kind, body.data.ref, body.data.title, body.data.path]);
    return c.json({ status: 'saved' });
  });
  app.delete('/saved/:kind/:ref', async (c) => {
    const key = savedKey.safeParse(c.req.param());
    if (!key.success) return c.json({ error: 'invalid' }, 400);
    await db.query('DELETE FROM reader_saved WHERE user_id = $1 AND kind = $2 AND ref = $3', [c.get('reader').id, key.data.kind, key.data.ref]);
    return c.json({ status: 'removed' });
  });

  // ---- followed countries and topics
  app.get('/follows', async (c) => {
    const { rows } = await db.query(
      `SELECT f.kind, f.ref, coalesce(c.name, n.name, t.name, f.ref) AS name FROM reader_follows f
         LEFT JOIN countries c ON f.kind = 'country' AND c.code = f.ref
         LEFT JOIN news_categories n ON f.kind = 'topic' AND n.slug = f.ref
         LEFT JOIN intel_themes t ON f.kind = 'topic' AND t.code = f.ref
        WHERE f.user_id = $1 ORDER BY f.kind, name`, [c.get('reader').id]);
    return c.json({ follows: rows });
  });
  app.on(['PUT', 'POST'], '/follows', async (c) => {
    const body = followSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const id = c.get('reader').id;
    const known = body.data.kind === 'country'
      ? (await db.query('SELECT 1 FROM countries WHERE code = $1', [body.data.ref])).rows.length > 0
      : (await topicRows()).rows.some((t) => t.ref === body.data.ref);
    if (!known) return c.json({ error: 'unknown_ref' }, 400);
    const count = (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM reader_follows WHERE user_id = $1', [id])).rows[0]!.n;
    if (count >= MAX_FOLLOWS) return c.json({ error: 'limit_reached' }, 409);
    await db.query('INSERT INTO reader_follows (user_id, kind, ref) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [id, body.data.kind, body.data.ref]);
    return c.json({ status: 'following' });
  });
  app.delete('/follows/:kind/:ref', async (c) => {
    const key = followKey.safeParse(c.req.param());
    if (!key.success) return c.json({ error: 'invalid' }, 400);
    await db.query('DELETE FROM reader_follows WHERE user_id = $1 AND kind = $2 AND ref = $3', [c.get('reader').id, key.data.kind, key.data.ref]);
    return c.json({ status: 'removed' });
  });

  return app;
}
