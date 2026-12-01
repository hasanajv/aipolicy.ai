// Free reader accounts: sign-in by e-mail link, saved items, followed countries and topics, e-mail updates.
//
//   * No passwords and no payments. A reader asks for a link by e-mail, opens it, and is signed in; or, where
//     WhatsApp sign-in is switched on (account/whatsapp.ts), asks for a six-digit code by WhatsApp and types it.
//     Both lead into the same account system and the same sessions. An account has an address, a number, or both.
//   * No cookies: the website (aipolicy.ai), the API (api.aipolicy.ai) and the app build (which may have an
//     address of its own) are different origins. The session token is returned once and sent back as
//     `Authorization: Bearer …`; only its keyed hash is stored.
//   * Entirely separate from staff accounts (admin/auth.ts): different tables, different token, and the admin
//     panel only ever reads its own cookie. A reader session can never open /admin.
//   * The address and the number are stored encrypted and looked up by a keyed hash. Addresses, numbers, codes and
//     tokens are never logged.
import crypto from 'node:crypto';
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { guard, readJson, type Deps, type Env } from '../app.js';
import { decrypt, encrypt, hmac, randomToken } from '../crypto.js';
import { hit } from '../ratelimit.js';
import { alertsOffToken, readerEmail, readerEmailAad, readerPhone, readerPhoneAad } from '../account/alerts.js';
import { normalisePhone } from '../account/phone.js';
import { resolveWhatsApp, WhatsAppError, type WhatsAppSender } from '../account/whatsapp.js';
import { findReader, readerSessionHash, ticketUrl, TICKET_SECONDS, type Reader } from '../account/downloads.js';
import { log } from '../core/log.js';
import { cancelOnAccountDeletion } from '../commerce/deletion.js';
import { commerceConfigFromEnv } from '../commerce/stripe.js';

const SAVED_KINDS = ['news', 'record', 'institution', 'research', 'edition'] as const;
const FOLLOW_KINDS = ['country', 'topic'] as const;
const MAX_SAVED = 500;
const MAX_FOLLOWS = 100;

const ref = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/);
// A page on the public site: starts with one slash, never another host ("//…") and no spaces or backslashes.
const sitePath = z.string().max(300).regex(/^\/(?!\/)[^\s\\]*$/);
// `next`: the page to return to after signing in (the page whose download or follow needed the account).
const loginSchema = z.object({ email: z.email().max(254), captchaToken: z.string().max(4096).optional(), next: sitePath.optional() }).strict();
const ticketSchema = z.object({ path: z.string().min(1).max(2000) }).strict();
const emailSchema = z.object({ email: z.email().max(254), next: sitePath.optional() }).strict();
const phoneSchema = z.object({ phone: z.string().min(1).max(40), captchaToken: z.string().max(4096).optional() }).strict();
const codeSchema = z.object({ phone: z.string().min(1).max(40), code: z.string().regex(/^\d{6}$/) }).strict();
const tokenSchema = z.object({ token: z.string().min(20).max(200) }).strict();
const meSchema = z.object({ alert_frequency: z.enum(['daily', 'weekly', 'off']) }).strict();
const savedSchema = z.object({ kind: z.enum(SAVED_KINDS), ref, title: z.string().trim().min(1).max(300), path: sitePath }).strict();
const followSchema = z.object({ kind: z.enum(FOLLOW_KINDS), ref }).strict();
const savedKey = z.object({ kind: z.enum(SAVED_KINDS), ref }).strict();
const followKey = followSchema;

type AccountEnv = { Variables: Env['Variables'] & { reader: Reader } };

export function accountRoutes(deps: Deps) {
  const { db, cfg, mail } = deps;
  const app = new Hono<AccountEnv>();
  const emailHash = (email: string) => hmac(cfg.hashSecret, `email|${email}`);
  const loginHash = (t: string) => hmac(cfg.hashSecret, `reader-login|${t}`);
  const sessionHash = (t: string) => readerSessionHash(cfg.hashSecret, t);
  const loginAad = (h: string) => `reader-login|${h}|email`;
  const phoneHash = (phone: string) => hmac(cfg.hashSecret, `phone|${phone}`);
  const codeHash = (ph: string, code: string) => hmac(cfg.hashSecret, `reader-phone-code|${ph}|${code}`);
  const limited = (c: Context<AccountEnv>) => c.json({ error: 'rate_limited' }, 429);
  // The sender is looked up on each request (switched off until the owner switches it on; docs/WHATSAPP-SETUP.md), so a
  // value stored in the configuration centre applies at once. Tests inject one through deps.whatsapp.
  const getWhatsApp = async (): Promise<WhatsAppSender | null> => (deps.whatsapp !== undefined ? deps.whatsapp : resolveWhatsApp(db, cfg));
  const base = cfg.publicSiteUrl.replace(/\/$/, '');
  const newSession = async (userId: string) => {
    const session = randomToken();
    await db.query('INSERT INTO reader_sessions (token_hash, user_id) VALUES ($1, $2)', [sessionHash(session), userId]);
    await db.query('UPDATE reader_users SET last_login_at = now() WHERE id = $1', [userId]);
    return { token: session, expiresInDays: 60 };
  };

  // GET /v1/account/methods — which ways of signing in work on this server, so the site offers only those.
  // E-mail needs an e-mail service (in development the link is printed to the server's console instead).
  app.get('/methods', async (c) => {
    c.header('Cache-Control', 'public, max-age=60');
    return c.json({ email: Boolean(cfg.mail.smtpUrl) || cfg.env !== 'production', whatsapp: Boolean(await getWhatsApp()) });
  });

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
        try {
          await mail({
            to: email,
            subject: 'Your aipolicy sign-in link',
            text: `Open this link to sign in to your free aipolicy account:\n${base}/account/?token=${token}${body.data.next ? `&next=${encodeURIComponent(body.data.next)}` : ''}\n\nThe link works once and expires in 15 minutes.\nIf you did not ask for it, ignore this e-mail: nothing happens and no account is created.`,
          });
        } catch (e) {
          log('error', 'sign-in mail not sent', { component: 'account', error: (e as Error).name });   // never the address or the link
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
    const lh = loginHash(body.data.token);
    // A link that ADDS an address to an account (POST /email) only works where that account is signed in: opened
    // anywhere else it does nothing and stays usable, so a mistyped address cannot hand the account to a stranger.
    const pending = (await db.query<{ link_user_id: string | null }>('SELECT link_user_id FROM reader_login_tokens WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()', [lh])).rows[0];
    if (pending?.link_user_id && (await findReader(deps, c.req.header('authorization')))?.id !== pending.link_user_id) return c.json({ error: 'sign_in_first' }, 401);
    // One statement marks the link used, so two requests with the same link cannot both succeed.
    const t = (await db.query<{ email_hash: string; email_enc: unknown; link_user_id: string | null }>(
      `UPDATE reader_login_tokens SET used_at = now() WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
       RETURNING email_hash, email_enc, link_user_id`, [lh])).rows[0];
    if (!t) return c.json({ error: 'invalid_token' }, 401);
    const email = () => decrypt(cfg.reportKeys, Buffer.from(t.email_enc as Uint8Array), loginAad(t.email_hash));

    if (t.link_user_id) {
      if (pending?.link_user_id !== t.link_user_id) return c.json({ error: 'invalid_token' }, 401);
      const taken = (await db.query('SELECT 1 FROM reader_users WHERE email_hash = $1 AND id <> $2', [t.email_hash, t.link_user_id])).rows.length;
      if (taken) return c.json({ error: 'in_use' }, 409);
      await db.query('UPDATE reader_users SET email_hash = $2, email_enc = $3, alert_checked_at = now() WHERE id = $1', [t.link_user_id, t.email_hash, encrypt(cfg.reportKeys, email(), readerEmailAad(t.link_user_id))]);
      await db.query('DELETE FROM reader_login_tokens WHERE email_hash = $1', [t.email_hash]);
      return c.json({ status: 'email_added' });
    }

    const find = async () => (await db.query<{ id: string; deleted_at: string | null }>('SELECT id, deleted_at FROM reader_users WHERE email_hash = $1', [t.email_hash])).rows[0];
    let user = await find();
    if (!user) {
      const id = crypto.randomUUID();
      await db.query('INSERT INTO reader_users (id, email_hash, email_enc) VALUES ($1, $2, $3) ON CONFLICT (email_hash) DO NOTHING',
        [id, t.email_hash, encrypt(cfg.reportKeys, email(), readerEmailAad(id))]);
      user = await find();
    }
    if (!user || user.deleted_at) return c.json({ error: 'invalid_token' }, 401);
    // The link proved the address: other outstanding links for it are no longer needed.
    await db.query('DELETE FROM reader_login_tokens WHERE email_hash = $1', [t.email_hash]);
    return c.json(await newSession(user.id));
  });

  // ------------------------------------------------------------------ sign-in by WhatsApp code
  // Sends a six-digit code to the number (or, with linkUser, the code that adds the number to that account).
  // The answer is the same whether or not an account exists for the number, and whether or not the per-number
  // limit was reached: 202. Only two things are told apart, and neither is about our accounts: WhatsApp sign-in
  // is not switched on (503), and Meta says the number cannot receive WhatsApp messages (422).
  const sendCode = async (c: Context<AccountEnv>, rawPhone: string, linkUser: string | null) => {
    const whatsapp = await getWhatsApp();
    if (!whatsapp) return c.json({ error: 'whatsapp_not_configured' }, 503);
    const phone = normalisePhone(rawPhone);
    if (!phone) return c.json({ error: 'invalid_phone' }, 400);
    const ph = phoneHash(phone);
    // Per number: at most three codes in 15 minutes, whoever asks.
    if (await hit(db, cfg.hashSecret, 'account-phone-number', ph, 3, 15)) {
      const closed = (await db.query('SELECT 1 FROM reader_users WHERE phone_hash = $1 AND deleted_at IS NOT NULL', [ph])).rows.length;
      if (!closed) {
        const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
        // A new code replaces the earlier ones for the same purpose.
        await db.query('DELETE FROM reader_phone_codes WHERE phone_hash = $1 AND link_user_id IS NOT DISTINCT FROM $2', [ph, linkUser]);
        await db.query('INSERT INTO reader_phone_codes (phone_hash, code_hash, link_user_id) VALUES ($1, $2, $3)', [ph, codeHash(ph, code), linkUser]);
        try {
          await whatsapp(phone, code);
        } catch (e) {
          await db.query('DELETE FROM reader_phone_codes WHERE phone_hash = $1 AND link_user_id IS NOT DISTINCT FROM $2', [ph, linkUser]);
          const kind = e instanceof WhatsAppError ? e.kind : 'unavailable';
          log('error', 'whatsapp code not sent', { component: 'account', kind });   // never the number or the code
          return kind === 'recipient' ? c.json({ error: 'not_whatsapp' }, 422) : c.json({ error: 'send_failed' }, 502);
        }
      }
    }
    return c.json({ status: 'code_sent', expiresInMinutes: 10 }, 202);
  };
  // Checks a code: 'ok', or the reason it is refused. Counts every try; the sixth and later ones always fail.
  const checkCode = async (ph: string, code: string, linkUser: string | null): Promise<'ok' | 'code_expired' | 'too_many_attempts' | 'wrong_code'> => {
    const row = (await db.query<{ id: string; code_hash: string; attempts: number }>(
      `UPDATE reader_phone_codes SET attempts = attempts + 1
        WHERE id = (SELECT id FROM reader_phone_codes WHERE phone_hash = $1 AND link_user_id IS NOT DISTINCT FROM $2 AND used_at IS NULL AND expires_at > now() ORDER BY created_at DESC, id DESC LIMIT 1)
        RETURNING id, code_hash, attempts`, [ph, linkUser])).rows[0];
    if (!row) return 'code_expired';
    if (row.attempts > 5) return 'too_many_attempts';
    const want = Buffer.from(row.code_hash), got = Buffer.from(codeHash(ph, code));
    if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return row.attempts >= 5 ? 'too_many_attempts' : 'wrong_code';
    // Single use, also when two requests arrive together.
    const used = (await db.query('UPDATE reader_phone_codes SET used_at = now() WHERE id = $1 AND used_at IS NULL RETURNING id', [row.id])).rows.length;
    return used ? 'ok' : 'code_expired';
  };
  const refused = (c: Context<AccountEnv>, why: 'code_expired' | 'too_many_attempts' | 'wrong_code') => c.json({ error: why }, why === 'too_many_attempts' ? 429 : 401);

  // POST /v1/account/whatsapp/start — { phone } in international format.
  app.post('/whatsapp/start', async (c) => {
    const body = phoneSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    if (!(await getWhatsApp())) return c.json({ error: 'whatsapp_not_configured' }, 503);
    const blocked = await guard(c as unknown as Context<Env>, deps, 'account-phone-start', 5, 60, body.data.captchaToken);
    if (blocked) return blocked;
    return sendCode(c, body.data.phone, null);
  });
  // POST /v1/account/whatsapp/verify — { phone, code } → the same session as the e-mail link gives.
  app.post('/whatsapp/verify', async (c) => {
    const body = codeSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    if (!(await getWhatsApp())) return c.json({ error: 'whatsapp_not_configured' }, 503);
    if (!(await hit(db, cfg.hashSecret, 'account-phone-verify', c.get('clientKey'), 30, 60))) return limited(c);
    const phone = normalisePhone(body.data.phone);
    if (!phone) return c.json({ error: 'invalid_phone' }, 400);
    const ph = phoneHash(phone);
    const result = await checkCode(ph, body.data.code, null);
    if (result !== 'ok') return refused(c, result);
    const find = async () => (await db.query<{ id: string; deleted_at: string | null }>('SELECT id, deleted_at FROM reader_users WHERE phone_hash = $1', [ph])).rows[0];
    let user = await find();
    if (!user) {
      const id = crypto.randomUUID();
      // No address: e-mail updates stay off until the reader adds one.
      await db.query(`INSERT INTO reader_users (id, phone_hash, phone_enc, alert_frequency) VALUES ($1, $2, $3, 'off') ON CONFLICT (phone_hash) DO NOTHING`,
        [id, ph, encrypt(cfg.reportKeys, phone, readerPhoneAad(id))]);
      user = await find();
    }
    if (!user || user.deleted_at) return c.json({ error: 'code_expired' }, 401);
    return c.json(await newSession(user.id));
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
    const reader = await findReader(deps, c.req.header('authorization'));
    if (!reader) return c.json({ error: 'unauthorized' }, 401);
    c.set('reader', reader);
    await next();
  };
  for (const p of ['/me', '/logout', '/saved', '/saved/*', '/follows', '/follows/*', '/download-ticket', '/email', '/phone', '/phone/*']) app.use(p, signedIn);

  app.get('/me', (c) => {
    const u = c.get('reader');
    return c.json({ email: u.email_enc ? readerEmail(cfg, u.id, u.email_enc) : null, phone: u.phone_enc ? readerPhone(cfg, u.id, u.phone_enc) : null,
      alert_frequency: u.alert_frequency, created_at: u.created_at });
  });

  // ---- sign-in methods of this account: add the other one, or remove one while the other remains.
  // POST /v1/account/email — { email }: sends a link to that address; opening it ON THE SIGNED-IN DEVICE adds the
  // address (see /session). Always 202, as for /login.
  app.post('/email', async (c) => {
    const body = emailSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const u = c.get('reader');
    if (!(await hit(db, cfg.hashSecret, 'account-email-link', u.id, 5, 60))) return limited(c);
    const email = body.data.email.trim().toLowerCase();
    const h = emailHash(email);
    if (await hit(db, cfg.hashSecret, 'account-login-email', h, 3, 15)) {
      const token = randomToken();
      await db.query('DELETE FROM reader_login_tokens WHERE email_hash = $1 AND (expires_at < now() OR used_at IS NOT NULL OR link_user_id = $2)', [h, u.id]);
      await db.query('INSERT INTO reader_login_tokens (token_hash, email_hash, email_enc, link_user_id) VALUES ($1, $2, $3, $4)',
        [loginHash(token), h, encrypt(cfg.reportKeys, email, loginAad(h)), u.id]);
      try {
        await mail({
          to: email,
          subject: 'Add this e-mail address to your aipolicy account',
          text: `Open this link to add this e-mail address to your free aipolicy account:\n${base}/account/?token=${token}\n\nOpen it on the device where you are signed in. The link works once and expires in 15 minutes.\nIf you did not ask for it, ignore this e-mail: nothing happens.`,
        });
      } catch (e) {
        log('error', 'add-address mail not sent', { component: 'account', error: (e as Error).name });
      }
    }
    return c.json({ status: 'link_sent' }, 202);
  });
  app.delete('/email', async (c) => {
    const u = c.get('reader');
    const { rows } = await db.query<{ old: string }>(
      `UPDATE reader_users u SET email_hash = NULL, email_enc = NULL, alert_frequency = 'off' FROM reader_users o
        WHERE u.id = $1 AND o.id = u.id AND u.phone_hash IS NOT NULL RETURNING o.email_hash AS old`, [u.id]);
    if (!rows.length) return c.json({ error: 'last_method' }, 409);
    if (rows[0]!.old) await db.query('DELETE FROM reader_login_tokens WHERE email_hash = $1', [rows[0]!.old]);
    return c.json({ status: 'email_removed' });
  });
  // POST /v1/account/phone/start { phone } and /phone/verify { phone, code }: add (or change) the WhatsApp number.
  app.post('/phone/start', async (c) => {
    const body = phoneSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    if (!(await getWhatsApp())) return c.json({ error: 'whatsapp_not_configured' }, 503);
    const u = c.get('reader');
    if (!(await hit(db, cfg.hashSecret, 'account-phone-link', u.id, 5, 60))) return limited(c);
    return sendCode(c, body.data.phone, u.id);
  });
  app.post('/phone/verify', async (c) => {
    const body = codeSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    if (!(await getWhatsApp())) return c.json({ error: 'whatsapp_not_configured' }, 503);
    const u = c.get('reader');
    if (!(await hit(db, cfg.hashSecret, 'account-phone-link-verify', u.id, 30, 60))) return limited(c);
    const phone = normalisePhone(body.data.phone);
    if (!phone) return c.json({ error: 'invalid_phone' }, 400);
    const ph = phoneHash(phone);
    const result = await checkCode(ph, body.data.code, u.id);
    if (result !== 'ok') return refused(c, result);
    if ((await db.query('SELECT 1 FROM reader_users WHERE phone_hash = $1 AND id <> $2', [ph, u.id])).rows.length) return c.json({ error: 'in_use' }, 409);
    await db.query('UPDATE reader_users SET phone_hash = $2, phone_enc = $3 WHERE id = $1', [u.id, ph, encrypt(cfg.reportKeys, phone, readerPhoneAad(u.id))]);
    return c.json({ status: 'phone_added', phone });
  });
  app.delete('/phone', async (c) => {
    const u = c.get('reader');
    const { rows } = await db.query<{ old: string }>(
      `UPDATE reader_users u SET phone_hash = NULL, phone_enc = NULL FROM reader_users o
        WHERE u.id = $1 AND o.id = u.id AND u.email_hash IS NOT NULL RETURNING o.phone_hash AS old`, [u.id]);
    if (!rows.length) return c.json({ error: 'last_method' }, 409);
    if (rows[0]!.old) await db.query('DELETE FROM reader_phone_codes WHERE phone_hash = $1', [rows[0]!.old]);
    return c.json({ status: 'phone_removed' });
  });

  // PUT is the documented method; POST is accepted too because the public CORS policy allows GET, POST and DELETE.
  app.on(['PUT', 'POST'], '/me', async (c) => {
    const body = meSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    // E-mail updates need an address: an account opened by WhatsApp alone adds one first.
    if (body.data.alert_frequency !== 'off' && !c.get('reader').email_enc) return c.json({ error: 'email_needed' }, 409);
    // Switching updates on starts from now: nothing published while they were off is sent later.
    await db.query(`UPDATE reader_users SET alert_frequency = $2, alert_checked_at = CASE WHEN alert_frequency = 'off' THEN now() ELSE alert_checked_at END WHERE id = $1`,
      [c.get('reader').id, body.data.alert_frequency]);
    return c.json({ alert_frequency: body.data.alert_frequency });
  });
  app.post('/logout', async (c) => {
    await db.query('DELETE FROM reader_sessions WHERE token_hash = $1', [c.get('reader').tokenHash]);
    return c.json({ status: 'signed_out' });
  });
  // DELETE /v1/account/me — erases the account at once: address, number, sessions, saved items, follows, the update
  // log and the download records (ON DELETE CASCADE), and any sign-in link or code still outstanding for it.
  // Running Stripe subscriptions are set to cancel at the end of the paid period first (commerce/deletion.ts). That step
  // never fails or delays the deletion beyond a short wait: what Stripe does not confirm stays pending and is retried daily.
  app.delete('/me', async (c) => {
    await cancelOnAccountDeletion(db, deps.commerce ?? commerceConfigFromEnv(), c.get('reader').id);
    const { rows } = await db.query<{ email_hash: string | null; phone_hash: string | null }>('DELETE FROM reader_users WHERE id = $1 RETURNING email_hash, phone_hash', [c.get('reader').id]);
    if (rows[0]?.email_hash) await db.query('DELETE FROM reader_login_tokens WHERE email_hash = $1', [rows[0].email_hash]);
    if (rows[0]?.phone_hash) await db.query('DELETE FROM reader_phone_codes WHERE phone_hash = $1', [rows[0].phone_hash]);
    return c.json({ status: 'deleted' });
  });

  // POST /v1/account/download-ticket — { path } names one bulk download with its filters, e.g.
  // "/v1/algorithms/export.csv?country=NL". Answers with the same address plus a ticket that opens exactly that file
  // for two minutes, so the browser can fetch it by a plain link. See account/downloads.ts.
  app.post('/download-ticket', async (c) => {
    const body = ticketSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const id = c.get('reader').id;
    const url = ticketUrl(cfg.hashSecret, id, body.data.path);
    if (!url) return c.json({ error: 'invalid' }, 400);
    if (!(await hit(db, cfg.hashSecret, 'reader-download-ticket', id, 60, 10))) return limited(c);
    return c.json({ url, expires_in: TICKET_SECONDS });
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
