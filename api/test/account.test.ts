import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { hashSecret } from '../src/crypto.js';
import { sendReaderAlerts } from '../src/account/alerts.js';
import { JOBS } from '../src/worker.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const linkToken = (text: string) => /\/account\/\?token=([A-Za-z0-9_-]+)/.exec(text)![1]!;
const offToken = (text: string) => /alerts_off=([A-Za-z0-9._-]+)/.exec(text)![1]!;

/** Request a link, open it, and return a caller that sends the session token. */
async function signIn(ctx: Ctx, email = 'reader@example.org') {
  expect((await ctx.call('POST', '/v1/account/login', { email })).status).toBe(202);
  const res = await ctx.call('POST', '/v1/account/session', { token: linkToken(ctx.sent.at(-1)!.text) });
  expect(res.status).toBe(200);
  const { token } = await res.json() as { token: string };
  const as = (method: string, path: string, body?: unknown) => ctx.call(method, `/v1/account${path}`, body, { authorization: `Bearer ${token}` });
  return { token, as };
}

describe('reader accounts: sign-in by e-mail link', () => {
  it('answers the same for a known and an unknown address, and stores no plain address or token', async () => {
    const ctx = await setup();
    await signIn(ctx, 'known@example.org');
    const known = await ctx.call('POST', '/v1/account/login', { email: 'Known@Example.org' });
    const unknown = await ctx.call('POST', '/v1/account/login', { email: 'nobody@example.org' });
    expect(known.status).toBe(202);
    expect(unknown.status).toBe(202);
    expect(await known.text()).toBe(await unknown.text());
    expect(ctx.sent.at(-1)!.to).toBe('nobody@example.org');
    expect(ctx.sent.at(-1)!.text).toContain('https://aipolicy.ai/account/?token=');
    // No account until the link is opened.
    expect((await ctx.db.query('SELECT 1 FROM reader_users')).rows).toHaveLength(1);
    // The database holds neither the address nor the link's token in the clear.
    const token = linkToken(ctx.sent.at(-1)!.text);
    const dump = JSON.stringify([
      (await ctx.db.query(`SELECT id, email_hash, encode(email_enc, 'escape') AS e FROM reader_users`)).rows,
      (await ctx.db.query(`SELECT token_hash, email_hash, encode(email_enc, 'escape') AS e FROM reader_login_tokens`)).rows,
      (await ctx.db.query('SELECT token_hash FROM reader_sessions')).rows,
    ]);
    expect(dump).not.toContain('example.org');
    expect(dump).not.toContain(token);
  });

  it('rejects malformed input and unknown fields', async () => {
    const ctx = await setup();
    expect((await ctx.call('POST', '/v1/account/login', { email: 'not-an-address' })).status).toBe(400);
    expect((await ctx.call('POST', '/v1/account/login', { email: 'a@example.org', password: 'x' })).status).toBe(400);
    expect((await ctx.call('POST', '/v1/account/session', { token: 'short' })).status).toBe(400);
    expect(ctx.sent).toHaveLength(0);
  });

  it('limits links per address without changing the answer, and per client', async () => {
    const ctx = await setup();
    for (let i = 0; i < 4; i++) expect((await ctx.call('POST', '/v1/account/login', { email: 'a@example.org' })).status).toBe(202);
    expect(ctx.sent).toHaveLength(3);   // the fourth is silently not sent
    await ctx.call('POST', '/v1/account/login', { email: 'b@example.org' });
    expect((await ctx.call('POST', '/v1/account/login', { email: 'c@example.org' })).status).toBe(429);   // sixth from one client in an hour
  });

  it('a link works once, and not after 15 minutes', async () => {
    const ctx = await setup();
    await ctx.call('POST', '/v1/account/login', { email: 'a@example.org' });
    const token = linkToken(ctx.sent[0]!.text);
    expect((await ctx.call('POST', '/v1/account/session', { token })).status).toBe(200);
    expect((await ctx.call('POST', '/v1/account/session', { token })).status).toBe(401);
    expect((await ctx.call('POST', '/v1/account/session', { token: 'x'.repeat(43) })).status).toBe(401);

    await ctx.call('POST', '/v1/account/login', { email: 'a@example.org' });
    const late = linkToken(ctx.sent[1]!.text);
    await ctx.db.query(`UPDATE reader_login_tokens SET expires_at = now() - interval '1 minute'`);
    expect((await ctx.call('POST', '/v1/account/session', { token: late })).status).toBe(401);
    expect((await ctx.db.query('SELECT 1 FROM reader_users')).rows).toHaveLength(1);   // the same address is one account
  });

  it('needs a valid session for every account route; signing out and expiry end it', async () => {
    const ctx = await setup();
    for (const [m, p] of [['GET', '/me'], ['PUT', '/me'], ['DELETE', '/me'], ['POST', '/logout'], ['GET', '/saved'], ['PUT', '/saved'], ['DELETE', '/saved/news/x'], ['GET', '/follows'], ['PUT', '/follows'], ['DELETE', '/follows/country/EU']] as const) {
      expect((await ctx.call(m, `/v1/account${p}`, m === 'PUT' ? {} : undefined)).status, `${m} ${p}`).toBe(401);
      expect((await ctx.call(m, `/v1/account${p}`, m === 'PUT' ? {} : undefined, { authorization: `Bearer ${'x'.repeat(43)}` })).status).toBe(401);
    }
    const { as } = await signIn(ctx);
    const me = await (await as('GET', '/me')).json() as any;
    expect(me).toMatchObject({ email: 'reader@example.org', alert_frequency: 'weekly' });
    expect((await as('PUT', '/me', { alert_frequency: 'hourly' })).status).toBe(400);
    expect((await as('PUT', '/me', { alert_frequency: 'daily', plan: 'pro' })).status).toBe(400);
    expect((await as('PUT', '/me', { alert_frequency: 'daily' })).status).toBe(200);
    expect((await (await as('GET', '/me')).json() as any).alert_frequency).toBe('daily');

    const second = await signIn(ctx);
    await ctx.db.query(`UPDATE reader_sessions SET expires_at = now() - interval '1 minute' WHERE token_hash <> (SELECT token_hash FROM reader_sessions ORDER BY created_at LIMIT 1)`);
    expect((await second.as('GET', '/me')).status).toBe(401);   // expired
    expect((await as('POST', '/logout')).status).toBe(200);
    expect((await as('GET', '/me')).status).toBe(401);
  });

  it('lets the browser send the Authorization header from the site', async () => {
    const ctx = await setup();
    const res = await ctx.app.request('/v1/account/me', { method: 'OPTIONS', headers: { origin: 'https://aipolicy.ai', 'access-control-request-method': 'GET', 'access-control-request-headers': 'authorization' } });
    expect(res.headers.get('access-control-allow-headers')).toContain('Authorization');
    expect(res.headers.get('access-control-allow-credentials')).toBeNull();
  });

  it('a reader session never authenticates against the admin panel', async () => {
    const ctx = await setup();
    const { token } = await signIn(ctx);
    const H = { 'content-type': 'application/json', 'x-admin-request': '1' };
    const cookieName = await (async () => {
      await ctx.db.query(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ('s@x.org','S','admin',$1,false)`, [await hashSecret('correct horse battery')]);
      const res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: H, body: JSON.stringify({ email: 's@x.org', password: 'correct horse battery' }) });
      return (res.headers.get('set-cookie') ?? '').split('=')[0]!;
    })();
    expect(cookieName.length).toBeGreaterThan(0);
    for (const path of ['/admin/api/auth/me', '/admin/api/dashboard', '/admin/api/subscribers']) {
      expect((await ctx.app.request(path, { headers: { ...H, authorization: `Bearer ${token}` } })).status).toBe(401);
      expect((await ctx.app.request(path, { headers: { ...H, cookie: `${cookieName}=${token}` } })).status).toBe(401);
    }
    // …and a reader's address is not a staff login.
    expect((await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: H, body: JSON.stringify({ email: 'reader@example.org', password: token }) })).status).toBe(401);
  });
});

describe('reader accounts: saved items and follows', () => {
  it('saves, lists and removes items; validates kind, ref and path', async () => {
    const ctx = await setup();
    const { as } = await signIn(ctx);
    const item = { kind: 'news', ref: 'ai-act-guidance', title: 'Commission consults on AI Act guidance', path: '/news/ai-act-guidance/' };
    expect((await as('PUT', '/saved', item)).status).toBe(200);
    expect((await as('POST', '/saved', { ...item, title: 'Updated title' })).status).toBe(200);   // same item: no duplicate
    expect((await as('PUT', '/saved', { kind: 'record', ref: '0b0e4c1e-0000-4000-8000-000000000001', title: 'A record', path: '/intelligence-hub/record/?id=0b0e4c1e-0000-4000-8000-000000000001' })).status).toBe(200);
    const list = (await (await as('GET', '/saved')).json() as any).items;
    expect(list).toHaveLength(2);
    expect(list.find((x: any) => x.kind === 'news').title).toBe('Updated title');

    for (const bad of [{ ...item, kind: 'report' }, { ...item, ref: '../x' }, { ...item, path: 'https://evil.example/' }, { ...item, path: '//evil.example/' }, { ...item, path: 'javascript:alert(1)' }, { ...item, title: '' }, { ...item, extra: 1 }]) {
      expect((await as('PUT', '/saved', bad)).status).toBe(400);
    }
    expect((await as('DELETE', '/saved/report/x')).status).toBe(400);
    expect((await as('DELETE', '/saved/news/ai-act-guidance')).status).toBe(200);
    expect((await (await as('GET', '/saved')).json() as any).items).toHaveLength(1);

    // Another reader sees nothing of it.
    const other = await signIn(ctx, 'other@example.org');
    expect((await (await other.as('GET', '/saved')).json() as any).items).toHaveLength(0);
  });

  it('follows only countries and topics that exist', async () => {
    const ctx = await setup();
    const { as } = await signIn(ctx);
    const options = await (await ctx.call('GET', '/v1/account/options')).json() as any;
    expect(options.countries.some((c: any) => c.code === 'EU')).toBe(true);
    expect(options.topics.map((t: any) => t.ref)).toEqual(expect.arrayContaining(['policy', 'safety', 'generative_ai']));

    expect((await as('PUT', '/follows', { kind: 'country', ref: 'EU' })).status).toBe(200);
    expect((await as('PUT', '/follows', { kind: 'country', ref: 'EU' })).status).toBe(200);   // no duplicate
    expect((await as('PUT', '/follows', { kind: 'topic', ref: 'policy' })).status).toBe(200);          // a news section
    expect((await as('PUT', '/follows', { kind: 'topic', ref: 'generative_ai' })).status).toBe(200);   // a Hub theme
    expect((await as('PUT', '/follows', { kind: 'country', ref: 'ZZ' })).status).toBe(400);
    expect((await as('PUT', '/follows', { kind: 'topic', ref: 'astrology' })).status).toBe(400);
    expect((await as('PUT', '/follows', { kind: 'country', ref: 'policy' })).status).toBe(400);
    expect((await as('PUT', '/follows', { kind: 'sector', ref: 'EU' })).status).toBe(400);
    const follows = (await (await as('GET', '/follows')).json() as any).follows;
    expect(follows.map((f: any) => `${f.kind}:${f.ref}`).sort()).toEqual(['country:EU', 'topic:generative_ai', 'topic:policy']);
    expect(follows.find((f: any) => f.ref === 'EU').name).toBe('European Union');
    expect((await as('DELETE', '/follows/topic/policy')).status).toBe(200);
    expect((await (await as('GET', '/follows')).json() as any).follows).toHaveLength(2);
  });

  it('deleting the account erases everything at once', async () => {
    const ctx = await setup();
    const { as } = await signIn(ctx);
    const keep = await signIn(ctx, 'stays@example.org');
    await keep.as('PUT', '/follows', { kind: 'country', ref: 'EU' });
    await as('PUT', '/saved', { kind: 'news', ref: 'a', title: 'A', path: '/news/a/' });
    await as('PUT', '/follows', { kind: 'country', ref: 'EU' });
    await ctx.db.query(`INSERT INTO reader_alert_log (user_id, items) SELECT id, 2 FROM reader_users`);
    await ctx.call('POST', '/v1/account/login', { email: 'reader@example.org' });   // a link still outstanding

    expect((await as('DELETE', '/me')).status).toBe(200);
    expect((await as('GET', '/me')).status).toBe(401);
    const count = async (t: string) => (await ctx.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${t}`)).rows[0]!.n;
    expect(await count('reader_users')).toBe(1);
    expect(await count('reader_sessions')).toBe(1);
    expect(await count('reader_saved')).toBe(0);
    expect(await count('reader_follows')).toBe(1);
    expect(await count('reader_alert_log')).toBe(1);
    expect(await count('reader_login_tokens')).toBe(0);
    expect((await keep.as('GET', '/me')).status).toBe(200);
  });
});

describe('reader accounts: e-mail updates', () => {
  const ago = (h: number) => new Date(Date.now() - h * 3600e3).toISOString();
  async function seed(ctx: Ctx) {
    const db = ctx.db;
    await db.query(`INSERT INTO news_stories (status, slug, headline, category, jurisdictions, published_at) VALUES
      ('published','eu-story','EU story published','technology','{EU}',$1),
      ('published','safety-story','Safety story published','safety','{US}',$1),
      ('published','other-story','Unfollowed story','business','{JP}',$1),
      ('published','old-story','Old EU story','policy','{EU}',$2),
      ('awaiting_verification','draft-story','DRAFT EU story','policy','{EU}',$1),
      ('scheduled','scheduled-story','SCHEDULED EU story','safety','{EU}',$1),
      ('rejected','rejected-story','REJECTED EU story','safety','{EU}',$1)`, [ago(2), ago(24 * 30)]);
    const rec = (await db.query<{ id: string }>(`INSERT INTO intel_records (kind, subtype, country, title, state, themes, published_at) VALUES
      ('legal','law','EU','EU record published','published','{}',$1) RETURNING id`, [ago(2)])).rows[0]!.id;
    await db.query(`INSERT INTO intel_records (kind, subtype, country, title, state, themes, published_at, deleted_at) VALUES
      ('legal','law','BR','Theme record published','published','{generative_ai}',$1,NULL),
      ('legal','law','EU','UNVERIFIED EU record','awaiting_verification','{generative_ai}',$1,NULL),
      ('legal','law','EU','DELETED EU record','published','{generative_ai}',$1,now()),
      ('legal','law','JP','Unfollowed record','published','{}',$1,NULL)`, [ago(2)]);
    await db.query(`INSERT INTO intel_developments (headline, country, category, state, record_id, published_at) VALUES
      ('EU development published','EU','consultation','published',$2,$1),
      ('EU development without record','EU','consultation','published',NULL,$1),
      ('PENDING EU development','EU','consultation','awaiting_verification',NULL,$1),
      ('Unfollowed development','JP','consultation','published',NULL,$1)`, [ago(2), rec]);
    return rec;
  }
  const backdate = (ctx: Ctx, days: number) => ctx.db.query(`UPDATE reader_users SET alert_checked_at = now() - $1 * interval '1 day'`, [days]);

  it('sends one digest with only published items for followed refs, once', async () => {
    const ctx = await setup();
    const { as } = await signIn(ctx);
    await as('PUT', '/follows', { kind: 'country', ref: 'EU' });
    await as('PUT', '/follows', { kind: 'topic', ref: 'safety' });
    await as('PUT', '/follows', { kind: 'topic', ref: 'generative_ai' });
    const rec = await seed(ctx);
    ctx.sent.length = 0;

    expect(await sendReaderAlerts(ctx.db, async (m) => { ctx.sent.push(m); }, ctx.cfg)).toMatchObject({ due: 0, sent: 0 });   // weekly: not due yet
    await backdate(ctx, 8);
    expect(await sendReaderAlerts(ctx.db, async (m) => { ctx.sent.push(m); }, ctx.cfg)).toMatchObject({ due: 1, sent: 1 });
    expect(ctx.sent).toHaveLength(1);
    const { to, text, subject } = ctx.sent[0]!;
    expect(to).toBe('reader@example.org');
    expect(subject).toContain('5 new items');
    for (const s of ['EU story published', 'https://aipolicy.ai/news/eu-story/', 'Safety story published', 'EU record published', `https://aipolicy.ai/intelligence-hub/record/?id=${rec}`,
      'Theme record published', 'EU development published', 'https://aipolicy.ai/account/', 'alerts_off=']) expect(text).toContain(s);
    // a development without a published record is not public (final audit, 26 Nov 2026), so it is not in the digest
    for (const s of ['DRAFT', 'SCHEDULED', 'REJECTED', 'UNVERIFIED', 'DELETED', 'PENDING', 'Unfollowed', 'Old EU story', 'without record']) expect(text).not.toContain(s);
    expect((await ctx.db.query('SELECT items FROM reader_alert_log')).rows).toEqual([{ items: 5 }]);

    // Not sent again: not straight away, and not at the next due date when nothing new was published.
    await sendReaderAlerts(ctx.db, async (m) => { ctx.sent.push(m); }, ctx.cfg);
    await ctx.db.query(`UPDATE reader_users SET alert_checked_at = alert_checked_at - interval '8 days'`);
    await ctx.db.exec(`UPDATE news_stories SET published_at = published_at - interval '8 days'; UPDATE intel_records SET published_at = published_at - interval '8 days'; UPDATE intel_developments SET published_at = published_at - interval '8 days'`);
    expect(await sendReaderAlerts(ctx.db, async (m) => { ctx.sent.push(m); }, ctx.cfg)).toMatchObject({ due: 1, sent: 0 });
    expect(ctx.sent).toHaveLength(1);
    expect((await ctx.db.query('SELECT 1 FROM reader_alert_log')).rows).toHaveLength(1);
  });

  it('respects the chosen frequency, "off", and the stop link in the e-mail', async () => {
    const ctx = await setup();
    const daily = await signIn(ctx, 'daily@example.org');
    const off = await signIn(ctx, 'off@example.org');
    const weekly = await signIn(ctx, 'weekly@example.org');
    const nothing = await signIn(ctx, 'nofollows@example.org');
    for (const r of [daily, off, weekly]) await r.as('PUT', '/follows', { kind: 'country', ref: 'EU' });
    await daily.as('PUT', '/me', { alert_frequency: 'daily' });
    await off.as('PUT', '/me', { alert_frequency: 'off' });
    expect((await nothing.as('GET', '/me')).status).toBe(200);
    await seed(ctx);
    await backdate(ctx, 2);
    ctx.sent.length = 0;
    const mail = async (m: any) => { ctx.sent.push(m); };

    expect(await sendReaderAlerts(ctx.db, mail, ctx.cfg)).toMatchObject({ due: 1, sent: 1 });
    expect(ctx.sent.map((m) => m.to)).toEqual(['daily@example.org']);
    expect(ctx.sent[0]!.headers!['List-Unsubscribe']).toContain('/v1/account/alerts-off?token=');

    // A forged or altered stop link changes nothing; the real one switches updates off without signing in.
    const token = offToken(ctx.sent[0]!.text);
    expect((await ctx.call('POST', '/v1/account/alerts-off', { token: token.slice(0, -2) + 'xx' })).status).toBe(200);
    expect((await (await daily.as('GET', '/me')).json() as any).alert_frequency).toBe('daily');
    expect((await ctx.call('POST', '/v1/account/alerts-off', { token })).status).toBe(200);
    expect((await (await daily.as('GET', '/me')).json() as any).alert_frequency).toBe('off');
    expect((await (await weekly.as('GET', '/me')).json() as any).alert_frequency).toBe('weekly');
  });

  it('is registered as a worker job', () => {
    expect(JOBS['reader-alerts']).toBeDefined();
  });
});
