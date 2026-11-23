// Reader accounts: sign-in by WhatsApp code, with a fake provider (nothing is sent). The request to Meta itself is
// checked against a recorded shape in the last block; it has not been tried against Meta's servers.
import { describe, it, expect } from 'vitest';
import { setup, ticketFor } from './helpers.js';
import { normalisePhone } from '../src/account/phone.js';
import crypto from 'node:crypto';
import { createWhatsApp, metaSender, resolveWhatsApp, whatsAppState, WhatsAppError, type WhatsAppSender } from '../src/account/whatsapp.js';
import { setSetting, setSecret, listSettings } from '../src/modules/config/store.js';
import { sendReaderAlerts } from '../src/account/alerts.js';
import { loadConfig } from '../src/config.js';

const PHONE = '+41791234567';
const linkToken = (text: string) => /\/account\/\?token=([A-Za-z0-9_-]+)/.exec(text)![1]!;
async function ready(overrides: Record<string, string> = {}) {
  const codes: { to: string; code: string }[] = [];
  let fail: WhatsAppError | null = null;
  const whatsapp: WhatsAppSender = async (to, code) => { if (fail) throw fail; codes.push({ to, code }); };
  const ctx = await setup(overrides, { whatsapp });
  const post = (path: string, body?: unknown, headers: Record<string, string> = {}) => ctx.callAnon('POST', `/v1/account${path}`, body, headers);
  /** Asks for a code and signs in with it. */
  const signIn = async (phone = PHONE) => {
    expect((await post('/whatsapp/start', { phone })).status).toBe(202);
    const res = await post('/whatsapp/verify', { phone, code: codes.at(-1)!.code });
    expect(res.status).toBe(200);
    const { token } = await res.json() as { token: string };
    const auth = { authorization: `Bearer ${token}` };
    return { token, auth, as: (method: string, path: string, body?: unknown) => ctx.callAnon(method, `/v1/account${path}`, body, auth) };
  };
  const emailSignIn = async (email: string) => {
    await post('/login', { email });
    const { token } = await (await post('/session', { token: linkToken(ctx.sent.at(-1)!.text) })).json() as { token: string };
    const auth = { authorization: `Bearer ${token}` };
    return { token, auth, as: (method: string, path: string, body?: unknown) => ctx.callAnon(method, `/v1/account${path}`, body, auth) };
  };
  const wrong = (code: string) => (code === '000000' ? '000001' : '000000');
  return { ...ctx, codes, post, signIn, emailSignIn, wrong, failWith: (e: WhatsAppError | null) => { fail = e; } };
}

describe('mobile numbers', () => {
  it('accepts international numbers in the usual spellings and gives E.164', () => {
    for (const s of ['+41 79 123 45 67', '0041 79 123 45 67', '+41 (0)79 123-45-67', ' +41.79.123.45.67 ', '+41791234567']) expect(normalisePhone(s), s).toBe(PHONE);
    expect(normalisePhone('+1 (415) 555-2671')).toBe('+14155552671');
    expect(normalisePhone('+383 44 123 456')).toBe('+38344123456');
  });
  it('refuses national numbers, unknown country codes and anything that is not a number', () => {
    for (const s of ['079 123 45 67', '41791234567', '+0791234567', '+999 123 456 78', '+41 79', '+41791234567890123', '+41 79 12E 45 67', 'reader@example.org', '', '+', `+41${'1'.repeat(60)}`]) expect(normalisePhone(s), s).toBeNull();
  });
});

describe('reader accounts: sign-in by WhatsApp code', () => {
  it('says which ways of signing in work, and answers 503 when WhatsApp is not switched on', async () => {
    const on = await ready();
    expect(await (await on.callAnon('GET', '/v1/account/methods')).json()).toEqual({ email: true, whatsapp: true });
    const off = await setup();   // nothing configured
    expect(await (await off.callAnon('GET', '/v1/account/methods')).json()).toEqual({ email: true, whatsapp: false });
    for (const [path, body] of [['/whatsapp/start', { phone: PHONE }], ['/whatsapp/verify', { phone: PHONE, code: '123456' }]] as const) {
      const res = await off.callAnon('POST', `/v1/account${path}`, body);
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({ error: 'whatsapp_not_configured' });
    }
    expect((await off.db.query('SELECT 1 FROM reader_phone_codes')).rows).toHaveLength(0);
    // Production without an e-mail service: e-mail sign-in is reported as not working either.
    const prod = await setup({ NODE_ENV: 'production' });
    expect(await (await prod.callAnon('GET', '/v1/account/methods')).json()).toEqual({ email: false, whatsapp: false });
    const mailed = await setup({ NODE_ENV: 'production', SMTP_URL: 'smtp://user:pass@mail.example:587' });
    expect((await (await mailed.callAnon('GET', '/v1/account/methods')).json() as any).email).toBe(true);
  });

  it('sends a six-digit code, signs in with it once, and creates the account only then', async () => {
    const ctx = await ready();
    const start = await ctx.post('/whatsapp/start', { phone: '0041 79 123 45 67' });
    expect(start.status).toBe(202);
    expect(await start.json()).toEqual({ status: 'code_sent', expiresInMinutes: 10 });
    expect(ctx.codes).toHaveLength(1);
    expect(ctx.codes[0]!.to).toBe(PHONE);
    expect(ctx.codes[0]!.code).toMatch(/^\d{6}$/);
    expect((await ctx.db.query('SELECT 1 FROM reader_users')).rows).toHaveLength(0);   // no account until the code is typed
    // The database holds neither the number nor the code in the clear.
    const dump = () => ctx.db.query(`SELECT phone_hash, code_hash FROM reader_phone_codes`).then(async (c) => JSON.stringify([c.rows, (await ctx.db.query(`SELECT id, phone_hash, encode(phone_enc, 'escape') AS p FROM reader_users`)).rows]));
    expect(await dump()).not.toContain(ctx.codes[0]!.code);
    expect(await dump()).not.toContain('41791234567');

    const res = await ctx.post('/whatsapp/verify', { phone: '+41 79 123 45 67', code: ctx.codes[0]!.code });
    expect(res.status).toBe(200);
    const body = await res.json() as { token: string; expiresInDays: number };
    expect(body.expiresInDays).toBe(60);
    const auth = { authorization: `Bearer ${body.token}` };
    expect(await (await ctx.callAnon('GET', '/v1/account/me', undefined, auth)).json()).toMatchObject({ email: null, phone: PHONE, alert_frequency: 'off' });
    expect(await dump()).not.toContain('41791234567');
    // The same Bearer session as an e-mail sign-in: saved items, downloads.
    expect((await ctx.callAnon('GET', '/v1/account/saved', undefined, auth)).status).toBe(200);
    expect((await ctx.callAnon('GET', '/v1/intel/export.csv', undefined, auth)).status).toBe(200);
    // The code worked once.
    const again = await ctx.post('/whatsapp/verify', { phone: PHONE, code: ctx.codes[0]!.code });
    expect(again.status).toBe(401);
    expect(await again.json()).toEqual({ error: 'code_expired' });
    // Signing in again finds the same account.
    await ctx.signIn();
    expect((await ctx.db.query('SELECT 1 FROM reader_users')).rows).toHaveLength(1);
    expect((await ctx.db.query('SELECT 1 FROM reader_sessions')).rows).toHaveLength(2);
  });

  it('refuses a wrong code, counts the tries and stops after five, even for the right code', async () => {
    const ctx = await ready();
    await ctx.post('/whatsapp/start', { phone: PHONE });
    const code = ctx.codes[0]!.code;
    for (let i = 1; i <= 4; i++) {
      const res = await ctx.post('/whatsapp/verify', { phone: PHONE, code: ctx.wrong(code) });
      expect(res.status, `try ${i}`).toBe(401);
      expect(await res.json()).toEqual({ error: 'wrong_code' });
    }
    const fifth = await ctx.post('/whatsapp/verify', { phone: PHONE, code: ctx.wrong(code) });
    expect(fifth.status).toBe(429);
    expect(await fifth.json()).toEqual({ error: 'too_many_attempts' });
    const right = await ctx.post('/whatsapp/verify', { phone: PHONE, code });
    expect(right.status).toBe(429);
    expect(await right.json()).toEqual({ error: 'too_many_attempts' });
    expect((await ctx.db.query('SELECT 1 FROM reader_users')).rows).toHaveLength(0);
    // A new code starts afresh, and the old one is gone.
    await ctx.post('/whatsapp/start', { phone: PHONE });
    expect((await ctx.db.query('SELECT 1 FROM reader_phone_codes')).rows).toHaveLength(1);
    expect((await ctx.post('/whatsapp/verify', { phone: PHONE, code: ctx.codes[1]!.code })).status).toBe(200);
  });

  it('accepts the right code on the fifth try', async () => {
    const ctx = await ready();
    await ctx.post('/whatsapp/start', { phone: PHONE });
    const code = ctx.codes[0]!.code;
    for (let i = 0; i < 4; i++) await ctx.post('/whatsapp/verify', { phone: PHONE, code: ctx.wrong(code) });
    expect((await ctx.post('/whatsapp/verify', { phone: PHONE, code })).status).toBe(200);
  });

  it('refuses a code after ten minutes, a code for another number, and malformed input', async () => {
    const ctx = await ready();
    await ctx.post('/whatsapp/start', { phone: PHONE });
    const code = ctx.codes[0]!.code;
    expect((await ctx.db.query<{ m: number }>(`SELECT round(extract(epoch FROM expires_at - created_at) / 60)::int AS m FROM reader_phone_codes`)).rows[0]!.m).toBe(10);
    expect(await (await ctx.post('/whatsapp/verify', { phone: '+41791234568', code })).json()).toEqual({ error: 'code_expired' });   // no code was asked for that number
    await ctx.db.query(`UPDATE reader_phone_codes SET expires_at = now() - interval '1 second'`);
    const late = await ctx.post('/whatsapp/verify', { phone: PHONE, code });
    expect(late.status).toBe(401);
    expect(await late.json()).toEqual({ error: 'code_expired' });
    for (const body of [{ phone: PHONE, code: '12345' }, { phone: PHONE, code: '1234567' }, { phone: PHONE, code: 'abcdef' }, { phone: PHONE }, { code: '123456' }, { phone: PHONE, code: '123456', extra: 1 }])
      expect((await ctx.post('/whatsapp/verify', body)).status).toBe(400);
    for (const phone of ['079 123 45 67', 'not a number', '+999 12345678']) {
      const res = await ctx.post('/whatsapp/start', { phone });
      expect(res.status, phone).toBe(400);
      expect(await res.json()).toEqual({ error: 'invalid_phone' });
    }
    expect(ctx.codes).toHaveLength(1);
  });

  it('answers the same for a number with and without an account, and when the per-number limit is reached', async () => {
    const ctx = await ready({ TRUST_PROXY: '1' });
    await ctx.signIn();   // PHONE now has an account
    const from = (n: number) => ({ 'x-forwarded-for': `203.0.113.${n}` });
    const known = await ctx.post('/whatsapp/start', { phone: PHONE }, from(1));
    const unknown = await ctx.post('/whatsapp/start', { phone: '+4915112345678' }, from(2));
    expect([known.status, unknown.status]).toEqual([202, 202]);
    expect(await known.text()).toBe(await unknown.text());
    // Per number: three codes in 15 minutes, whoever asks. The fourth is silently not sent.
    const sentBefore = ctx.codes.filter((c) => c.to === PHONE).length;
    expect(sentBefore).toBe(2);
    const third = await ctx.post('/whatsapp/start', { phone: PHONE }, from(3));
    const fourth = await ctx.post('/whatsapp/start', { phone: PHONE }, from(4));
    expect([third.status, fourth.status]).toEqual([202, 202]);
    expect(await fourth.text()).toBe(await third.text());
    expect(ctx.codes.filter((c) => c.to === PHONE)).toHaveLength(3);
    // Per client: five requests an hour.
    for (let i = 0; i < 5; i++) expect((await ctx.post('/whatsapp/start', { phone: `+49151123456${10 + i}` }, from(9))).status).toBe(202);
    const sixth = await ctx.post('/whatsapp/start', { phone: '+4915112345699' }, from(9));
    expect(sixth.status).toBe(429);
    expect(await sixth.json()).toEqual({ error: 'rate_limited' });
    // The limiter stores no number.
    expect(JSON.stringify((await ctx.db.query('SELECT * FROM rate_limits')).rows)).not.toMatch(/4179|4915/);
  });

  it('tells apart only what Meta reports about the number, and keeps no code when sending failed', async () => {
    const ctx = await ready();
    ctx.failWith(new WhatsAppError('recipient', 131026));
    const notWa = await ctx.post('/whatsapp/start', { phone: PHONE });
    expect(notWa.status).toBe(422);
    expect(await notWa.json()).toEqual({ error: 'not_whatsapp' });
    ctx.failWith(new WhatsAppError('unavailable'));
    const down = await ctx.post('/whatsapp/start', { phone: PHONE });
    expect(down.status).toBe(502);
    expect(await down.json()).toEqual({ error: 'send_failed' });
    expect((await ctx.db.query('SELECT 1 FROM reader_phone_codes')).rows).toHaveLength(0);
  });

  it('adds a WhatsApp number to an e-mail account and an e-mail address to a WhatsApp account; removes one while the other remains', async () => {
    const ctx = await ready();
    // --- e-mail account adds a number
    const e = await ctx.emailSignIn('reader@example.org');
    expect((await e.as('DELETE', '/email')).status).toBe(409);   // the only way in
    expect((await ctx.post('/phone/start', { phone: PHONE })).status).toBe(401);   // needs the session
    expect((await e.as('POST', '/phone/start', { phone: PHONE })).status).toBe(202);
    const linkCode = ctx.codes.at(-1)!.code;
    // A code for adding a number does not sign anyone in, and a sign-in code does not add a number.
    expect((await ctx.post('/whatsapp/verify', { phone: PHONE, code: linkCode })).status).toBe(401);
    expect((await e.as('POST', '/phone/verify', { phone: PHONE, code: ctx.wrong(linkCode) })).status).toBe(401);
    const added = await e.as('POST', '/phone/verify', { phone: PHONE, code: linkCode });
    expect(added.status).toBe(200);
    expect(await added.json()).toEqual({ status: 'phone_added', phone: PHONE });
    expect(await (await e.as('GET', '/me')).json()).toMatchObject({ email: 'reader@example.org', phone: PHONE });
    // Signing in by WhatsApp now opens the same account.
    const w = await ctx.signIn();
    expect(await (await w.as('GET', '/me')).json()).toMatchObject({ email: 'reader@example.org', phone: PHONE });
    expect((await ctx.db.query('SELECT 1 FROM reader_users')).rows).toHaveLength(1);
    // Either can be removed while the other remains; the last one cannot.
    expect(await (await w.as('DELETE', '/email')).json()).toEqual({ status: 'email_removed' });
    expect(await (await w.as('GET', '/me')).json()).toMatchObject({ email: null, phone: PHONE, alert_frequency: 'off' });
    const last = await w.as('DELETE', '/phone');
    expect(last.status).toBe(409);
    expect(await last.json()).toEqual({ error: 'last_method' });

    // --- WhatsApp account adds an address: the link works only where the account is signed in
    expect((await w.as('POST', '/email', { email: 'not-an-address' })).status).toBe(400);
    expect((await w.as('POST', '/email', { email: 'New@Example.org' })).status).toBe(202);
    const mail = ctx.sent.at(-1)!;
    expect(mail.to).toBe('new@example.org');
    expect(mail.subject).toBe('Add this e-mail address to your aipolicy account');
    const token = linkToken(mail.text);
    const stranger = await ctx.post('/session', { token });
    expect(stranger.status).toBe(401);
    expect(await stranger.json()).toEqual({ error: 'sign_in_first' });
    const other = await ctx.emailSignIn('someone-else@example.org');
    expect((await other.as('POST', '/session', { token })).status).toBe(401);
    const ok = await w.as('POST', '/session', { token });   // …and it was not used up by the refused tries
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ status: 'email_added' });
    expect(await (await w.as('GET', '/me')).json()).toMatchObject({ email: 'new@example.org', phone: PHONE });
    expect((await w.as('POST', '/session', { token })).status).toBe(401);   // single use
    // Now the address signs in to the same account, and the number can go.
    const viaMail = await ctx.emailSignIn('new@example.org');
    expect(await (await viaMail.as('GET', '/me')).json()).toMatchObject({ phone: PHONE });
    expect(await (await viaMail.as('DELETE', '/phone')).json()).toEqual({ status: 'phone_removed' });
    expect(await (await viaMail.as('GET', '/me')).json()).toMatchObject({ email: 'new@example.org', phone: null });
    // The freed number can open a new, separate account.
    const fresh = await ctx.signIn();
    expect(await (await fresh.as('GET', '/me')).json()).toMatchObject({ email: null, phone: PHONE });
  });

  it('does not let one account take the number or the address of another', async () => {
    const ctx = await ready();
    await ctx.signIn();                                           // account A: PHONE
    const b = await ctx.emailSignIn('b@example.org');             // account B
    await b.as('POST', '/phone/start', { phone: PHONE });
    const res = await b.as('POST', '/phone/verify', { phone: PHONE, code: ctx.codes.at(-1)!.code });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'in_use' });
    const a = await ctx.signIn();
    expect((await a.as('POST', '/email', { email: 'b@example.org' })).status).toBe(202);   // the same answer as for a free address
    const taken = await a.as('POST', '/session', { token: linkToken(ctx.sent.at(-1)!.text) });
    expect(taken.status).toBe(409);
    expect(await taken.json()).toEqual({ error: 'in_use' });
    expect(await (await a.as('GET', '/me')).json()).toMatchObject({ email: null });
  });

  it('keeps e-mail updates off for an account without an address, and deleting the account removes the number', async () => {
    const ctx = await ready();
    const w = await ctx.signIn();
    await w.as('POST', '/follows', { kind: 'country', ref: 'DE' });
    const on = await w.as('POST', '/me', { alert_frequency: 'weekly' });
    expect(on.status).toBe(409);
    expect(await on.json()).toEqual({ error: 'email_needed' });
    expect((await w.as('POST', '/me', { alert_frequency: 'off' })).status).toBe(200);
    // Even if the setting were on, the update job has no address to write to and skips the account without failing.
    await ctx.db.query(`UPDATE reader_users SET alert_frequency = 'daily', alert_checked_at = now() - interval '3 days'`);
    const before = ctx.sent.length;
    await sendReaderAlerts(ctx.db, async (m) => { ctx.sent.push(m); }, ctx.cfg);
    expect(ctx.sent).toHaveLength(before);

    expect(await ticketFor(ctx, '/v1/intel/export.csv')).toContain('ticket=');
    await ctx.post('/whatsapp/start', { phone: PHONE });   // an outstanding code
    expect((await w.as('DELETE', '/me')).status).toBe(200);
    for (const t of ['reader_users WHERE phone_hash IS NOT NULL', 'reader_phone_codes', 'reader_sessions WHERE user_id NOT IN (SELECT id FROM reader_users)'])
      expect((await ctx.db.query(`SELECT 1 FROM ${t}`)).rows, t).toHaveLength(0);
  });

  it('the e-mail link flow is unchanged', async () => {
    const ctx = await ready();
    const e = await ctx.emailSignIn('reader@example.org');
    expect(await (await e.as('GET', '/me')).json()).toMatchObject({ email: 'reader@example.org', phone: null, alert_frequency: 'weekly' });
  });
});

describe('WhatsApp Business Cloud API adapter', () => {
  const meta = { accessToken: 'TEST-TOKEN', phoneNumberId: '106540352242922', templateName: 'aipolicy_sign_in_code', templateLang: 'en', apiVersion: 'v21.0' };
  it('is on only with all three values, and the development console codes never in production', () => {
    const base = { NODE_ENV: 'production', DATABASE_URL: 'pglite://memory', HASH_SECRET: Buffer.alloc(32, 1).toString('base64'), REPORT_ENCRYPTION_KEYS: `1:${Buffer.alloc(32, 2).toString('base64')}`, CAPTCHA_PROVIDER: 'none' };
    const wa = (env: Record<string, string>) => { const cfg = loadConfig({ ...base, ...env }); return createWhatsApp(cfg.whatsapp, cfg.env); };
    expect(wa({})).toBeNull();
    expect(wa({ WHATSAPP_ACCESS_TOKEN: 't', WHATSAPP_PHONE_NUMBER_ID: '1' })).toBeNull();
    expect(wa({ WHATSAPP_ACCESS_TOKEN: 't', WHATSAPP_PHONE_NUMBER_ID: '1', WHATSAPP_TEMPLATE_NAME: 'n' })).toBeTypeOf('function');
    expect(wa({ WHATSAPP_DEV_CODES: '1' })).toBeNull();                                  // production
    expect(wa({ NODE_ENV: 'development', WHATSAPP_DEV_CODES: '1' })).toBeTypeOf('function');
    expect(wa({ NODE_ENV: 'development' })).toBeNull();
  });
  it('sends the authentication template with the code as body and button parameter', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const send = metaSender(meta, (async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response(JSON.stringify({ messaging_product: 'whatsapp', contacts: [{ input: '41791234567', wa_id: '41791234567' }], messages: [{ id: 'wamid.X' }] }), { status: 200 }); }) as unknown as typeof fetch);
    await send(PHONE, '482913');
    expect(calls[0]!.url).toBe('https://graph.facebook.com/v21.0/106540352242922/messages');
    expect(calls[0]!.init.method).toBe('POST');
    expect(calls[0]!.init.headers).toMatchObject({ Authorization: 'Bearer TEST-TOKEN', 'Content-Type': 'application/json' });
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({
      messaging_product: 'whatsapp', recipient_type: 'individual', to: '41791234567', type: 'template',
      template: { name: 'aipolicy_sign_in_code', language: { code: 'en' }, components: [
        { type: 'body', parameters: [{ type: 'text', text: '482913' }] },
        { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: '482913' }] }] },
    });
  });
  it('maps Meta errors without logging the number, the code or the token', async () => {
    const logged: string[] = [];
    const orig = process.stderr.write.bind(process.stderr);   // structured JSON lines on stderr (core/log.ts)
    (process.stderr as any).write = (chunk: unknown) => { logged.push(String(chunk)); return true; };
    try {
      const answer = (status: number, body: unknown) => metaSender(meta, (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch);
      await expect(answer(400, { error: { message: `(#131026) Message undeliverable to 41791234567`, type: 'OAuthException', code: 131026 } })(PHONE, '482913')).rejects.toMatchObject({ kind: 'recipient', code: 131026 });
      await expect(answer(401, { error: { message: 'Error validating access token TEST-TOKEN', code: 190 } })(PHONE, '482913')).rejects.toMatchObject({ kind: 'unavailable', code: 190 });
      await expect(answer(500, 'oops')(PHONE, '482913')).rejects.toMatchObject({ kind: 'unavailable' });
      await expect(metaSender(meta, (async () => { throw new Error('network'); }) as unknown as typeof fetch)(PHONE, '482913')).rejects.toMatchObject({ kind: 'unavailable' });
    } finally { (process.stderr as any).write = orig; }
    expect(logged.length).toBeGreaterThan(0);
    expect(logged.join('\n')).not.toMatch(/41791234567|482913|TEST-TOKEN/);
  });
});

// Owner decision of 18 Nov 2026 (night, item 3): the adapter is ready and switched off; the owner switches it on in the
// configuration centre (docs/WHATSAPP-SETUP.md). The token is read through resolveSecret; the environment always wins.
describe('WhatsApp sign-in: switched off, set up in the configuration centre', () => {
  const owner = { id: null, name: 'Owner (test)' };
  const TOKEN = 'STORED-TOKEN-' + 'x'.repeat(24);
  const fakeMeta = () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const f = (async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response('{"messages":[{"id":"wamid.Y"}]}', { status: 200 }); }) as unknown as typeof fetch;
    return { calls, f };
  };
  it('stays off with everything filled in until the switch is on; then uses the stored token', async () => {
    const ctx = await setup({ CONFIG_SECRETS_KEY: `1:${crypto.randomBytes(32).toString('base64')}` });
    expect(await whatsAppState(ctx.db, ctx.cfg)).toEqual({ enabled: false, present: { accessToken: false, phoneNumberId: false, templateName: false, templateLang: true }, ready: false });
    await setSetting(ctx.db, 'signin.whatsapp_phone_number_id', '106540352242922', owner);
    await setSetting(ctx.db, 'signin.whatsapp_template_name', 'aipolicy_sign_in_code', owner);
    await setSecret(ctx.db, ctx.cfg, 'whatsapp_access_token', TOKEN, owner);
    // Complete, but not switched on: nothing is offered and nothing can be sent.
    expect(await resolveWhatsApp(ctx.db, ctx.cfg)).toBeNull();
    expect(await (await ctx.callAnon('GET', '/v1/account/methods')).json()).toEqual({ email: true, whatsapp: false });
    expect((await ctx.callAnon('POST', '/v1/account/whatsapp/start', { phone: PHONE })).status).toBe(503);
    expect((await whatsAppState(ctx.db, ctx.cfg)).present).toEqual({ accessToken: true, phoneNumberId: true, templateName: true, templateLang: true });
    // Switched on: offered at once (no restart), and the request to Meta carries the stored token.
    await setSetting(ctx.db, 'signin.whatsapp_enabled', true, owner);
    expect(await (await ctx.callAnon('GET', '/v1/account/methods')).json()).toEqual({ email: true, whatsapp: true });
    expect((await whatsAppState(ctx.db, ctx.cfg)).ready).toBe(true);
    const m = fakeMeta();
    await (await resolveWhatsApp(ctx.db, ctx.cfg, m.f))!(PHONE, '482913');
    expect(m.calls[0]!.url).toBe('https://graph.facebook.com/v21.0/106540352242922/messages');
    expect(m.calls[0]!.init.headers).toMatchObject({ Authorization: `Bearer ${TOKEN}` });
    expect(JSON.parse(String(m.calls[0]!.init.body)).template).toMatchObject({ name: 'aipolicy_sign_in_code', language: { code: 'en' } });
    // The state given to the admin panel never holds a value.
    expect(JSON.stringify(await whatsAppState(ctx.db, ctx.cfg))).not.toMatch(/STORED-TOKEN|106540352242922|aipolicy_sign_in_code/);
    // Switched off again: gone at once.
    await setSetting(ctx.db, 'signin.whatsapp_enabled', false, owner);
    expect(await resolveWhatsApp(ctx.db, ctx.cfg)).toBeNull();
  });
  it('lets the environment win for every value, and WHATSAPP_ENABLED=1 switches it on', async () => {
    const ctx = await setup({ CONFIG_SECRETS_KEY: `1:${crypto.randomBytes(32).toString('base64')}`, WHATSAPP_ACCESS_TOKEN: 'ENV-TOKEN-' + 'y'.repeat(20), WHATSAPP_PHONE_NUMBER_ID: '999990000011111', WHATSAPP_TEMPLATE_NAME: 'env_template' });
    // Environment values alone no longer switch it on: the switch is needed.
    expect(await resolveWhatsApp(ctx.db, ctx.cfg)).toBeNull();
    await setSecret(ctx.db, ctx.cfg, 'whatsapp_access_token', TOKEN, owner);
    await setSetting(ctx.db, 'signin.whatsapp_phone_number_id', '106540352242922', owner);
    await setSetting(ctx.db, 'signin.whatsapp_template_language', 'de', owner);
    await setSetting(ctx.db, 'signin.whatsapp_enabled', true, owner);
    const m = fakeMeta();
    await (await resolveWhatsApp(ctx.db, ctx.cfg, m.f))!(PHONE, '111222');
    expect(m.calls[0]!.url).toContain('/999990000011111/messages');
    expect(m.calls[0]!.init.headers).toMatchObject({ Authorization: `Bearer ENV-TOKEN-${'y'.repeat(20)}` });
    expect(JSON.parse(String(m.calls[0]!.init.body)).template).toMatchObject({ name: 'env_template', language: { code: 'de' } });
    const listed = await listSettings(ctx.db, { WHATSAPP_PHONE_NUMBER_ID: '999990000011111' });
    expect(listed.find((x) => x.key === 'signin.whatsapp_phone_number_id')).toMatchObject({ envOverride: true, pattern: '^\\d{5,30}$' });
    const env = await setup({ WHATSAPP_ENABLED: '1', WHATSAPP_ACCESS_TOKEN: 'ENV-TOKEN-' + 'z'.repeat(20), WHATSAPP_PHONE_NUMBER_ID: '999990000011111', WHATSAPP_TEMPLATE_NAME: 'env_template' });
    expect(await (await env.callAnon('GET', '/v1/account/methods')).json()).toEqual({ email: true, whatsapp: true });
  });
  it('checks the values typed into the panel; only a Super Administrator may change them', async () => {
    const ctx = await setup();
    await expect(setSetting(ctx.db, 'signin.whatsapp_phone_number_id', '+41 79 123', owner)).rejects.toMatchObject({ code: 'invalid' });
    await expect(setSetting(ctx.db, 'signin.whatsapp_template_name', 'Sign-in Code', owner)).rejects.toMatchObject({ code: 'invalid' });
    await expect(setSetting(ctx.db, 'signin.whatsapp_template_language', 'english', owner)).rejects.toMatchObject({ code: 'invalid' });
    await expect(setSetting(ctx.db, 'signin.whatsapp_enabled', 'yes', owner)).rejects.toMatchObject({ code: 'invalid' });
    expect((await setSetting(ctx.db, 'signin.whatsapp_template_language', ' en_US ', owner)).value).toBe('en_US');
    for (const key of ['signin.whatsapp_enabled', 'signin.whatsapp_phone_number_id', 'signin.whatsapp_template_name', 'signin.whatsapp_template_language'])
      expect((await listSettings(ctx.db)).find((x) => x.key === key)!.editBy).toBe('super_admin');
  });
});
