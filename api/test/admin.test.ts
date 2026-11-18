import { describe, it, expect } from 'vitest';
import ExcelJS from 'exceljs';
import { setup, validReport } from './helpers.js';
import { hashSecret } from '../src/crypto.js';
import { totpAt, base32Decode, base32Encode, verifyTotp } from '../src/admin/totp.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const W = { 'x-admin-request': '1' };

async function staff(ctx: Ctx, email: string, role: 'admin' | 'analyst' | 'editor', password = 'correct horse battery', mustChange = false) {
  await ctx.db.query('INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,$4,$5)',
    [email, email.split('@')[0], role, await hashSecret(password), mustChange]);
}

/** Signs in and returns a caller that sends the session cookie. */
async function signIn(ctx: Ctx, email: string, password = 'correct horse battery', code?: () => string) {
  let res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email, password }) });
  let cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
  const first = await res.json() as { next?: string; error?: string };
  if (first.next === 'code') {
    res = await ctx.app.request('/admin/api/auth/login/code', { method: 'POST', headers: { 'content-type': 'application/json', cookie, ...W }, body: JSON.stringify({ code: code!() }) });
    cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
    expect(res.status).toBe(200);
  } else expect(first.next).toBe('done');
  const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => ctx.app.request('/admin/api' + path, {
    method, headers: { 'content-type': 'application/json', cookie, ...W, ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { call, cookie };
}

describe('admin: sign-in and security', () => {
  it('refuses everything without a session, and writes without the admin header', async () => {
    const ctx = await setup();
    expect((await ctx.app.request('/admin/api/dashboard')).status).toBe(401);
    await staff(ctx, 'a@x.org', 'admin');
    const r = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'a@x.org', password: 'correct horse battery' }) });
    expect(r.status).toBe(403);
    const { call } = await signIn(ctx, 'a@x.org');
    expect((await call('POST', '/reports/x/note', { text: 'hi' }, { 'x-admin-request': '0' })).status).toBe(403);
    expect((await call('POST', '/reports/x/note', { text: 'hi' }, { origin: 'https://evil.example' })).status).toBe(403);
  });

  it('gives the same answer for an unknown e-mail and a wrong password, and locks after five tries', async () => {
    const ctx = await setup();
    await staff(ctx, 'a@x.org', 'admin');
    const login = (email: string, password: string) => ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email, password }) });
    expect(await (await login('nobody@x.org', 'x')).json()).toEqual({ error: 'wrong_credentials' });
    for (let i = 0; i < 4; i++) expect((await login('a@x.org', 'wrong')).status).toBe(401);
    expect((await login('a@x.org', 'wrong')).status).toBe(423);
    expect((await login('a@x.org', 'correct horse battery')).status).toBe(423); // still locked
  });

  it('forces a new password before anything else when the password is temporary', async () => {
    const ctx = await setup();
    await staff(ctx, 'a@x.org', 'admin', 'temp-pass-1234', true);
    const { call } = await signIn(ctx, 'a@x.org', 'temp-pass-1234');
    expect((await call('GET', '/dashboard')).status).toBe(403);
    expect((await call('POST', '/auth/password', { current: 'temp-pass-1234', next: 'short' })).status).toBe(400);
    expect((await call('POST', '/auth/password', { current: 'temp-pass-1234', next: 'a much longer passphrase' })).status).toBe(200);
    expect((await call('GET', '/dashboard')).status).toBe(200);
  });

  it('sign-in works behind the HTTPS proxy (browser Origin https, server reached over http)', async () => {
    const ctx = await setup();
    await staff(ctx, 'a@x.org', 'admin');
    const res = await ctx.app.request('http://api.example.org/admin/api/auth/login', { method: 'POST',
      headers: { 'content-type': 'application/json', ...W, host: 'api.example.org', origin: 'https://api.example.org' }, body: JSON.stringify({ email: 'a@x.org', password: 'correct horse battery' }) });
    expect(res.status).toBe(200);
    const cross = await ctx.app.request('http://api.example.org/admin/api/auth/login', { method: 'POST',
      headers: { 'content-type': 'application/json', ...W, host: 'api.example.org', origin: 'https://evil.example' }, body: JSON.stringify({ email: 'a@x.org', password: 'correct horse battery' }) });
    expect(cross.status).toBe(403);
  });

  it('unknown addresses lock like real accounts (the answer never reveals who has an account)', async () => {
    const ctx = await setup();
    const login = () => ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email: 'ghost@x.org', password: 'wrong password!!' }) });
    for (let i = 0; i < 4; i++) expect((await login()).status).toBe(401);
    expect((await login()).status).toBe(423);
  });

  it('two-step codes: a used code cannot be used again, and 5 wrong codes lock the account', async () => {
    const ctx = await setup();
    await staff(ctx, 'a@x.org', 'admin');
    const { call } = await signIn(ctx, 'a@x.org');
    const { secret } = await (await call('POST', '/auth/two-step/setup')).json() as { secret: string };
    let code = () => totpAt(secret, Math.floor(Date.now() / 30_000));
    expect((await call('POST', '/auth/two-step/enable', { code: code() })).status).toBe(200);
    const stepOf = async (c: string) => {
      const r1 = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email: 'a@x.org', password: 'correct horse battery' }) });
      return ctx.app.request('/admin/api/auth/login/code', { method: 'POST', headers: { 'content-type': 'application/json', cookie: (r1.headers.get('set-cookie') ?? '').split(';')[0]!, ...W }, body: JSON.stringify({ code: c }) });
    };
    expect((await stepOf(code())).status).toBe(401); // the code that switched two-step on is used up too (pre-launch review)
    await ctx.db.query('UPDATE staff_users SET failed_codes = 0');
    const code0 = code; code = () => totpAt(secret, Math.floor(Date.now() / 30_000) + 1);   // the next code (accepted for clock drift)
    void code0;
    await signIn(ctx, 'a@x.org', 'correct horse battery', code); // uses that code
    const step = async (c: string) => {
      const r1 = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email: 'a@x.org', password: 'correct horse battery' }) });
      const half = (r1.headers.get('set-cookie') ?? '').split(';')[0]!;
      return ctx.app.request('/admin/api/auth/login/code', { method: 'POST', headers: { 'content-type': 'application/json', cookie: half, ...W }, body: JSON.stringify({ code: c }) });
    };
    expect((await step(code())).status).toBe(401); // replay of the same code
    const wrong = code() === '000000' ? '111111' : '000000';
    for (let i = 0; i < 3; i++) expect((await step(wrong)).status).toBe(401);
    expect((await step(wrong)).status).toBe(423); // fifth wrong code (the replay counted too)
  });

  it('two-step sign-in: setup, enable with a code, then every sign-in asks for one', async () => {
    const ctx = await setup();
    await staff(ctx, 'a@x.org', 'admin');
    const { call } = await signIn(ctx, 'a@x.org');
    const { secret, url } = await (await call('POST', '/auth/two-step/setup')).json() as { secret: string; url: string };
    expect(url).toContain('otpauth://totp/');
    const code = () => totpAt(secret, Math.floor(Date.now() / 30_000));
    expect((await call('POST', '/auth/two-step/enable', { code: '000000' === code() ? '111111' : '000000' })).status).toBe(400);
    expect((await call('POST', '/auth/two-step/enable', { code: code() })).status).toBe(200);
    // New sign-in: password alone is not enough.
    const step1 = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email: 'a@x.org', password: 'correct horse battery' }) });
    const half = (step1.headers.get('set-cookie') ?? '').split(';')[0]!;
    expect(await step1.json()).toEqual({ next: 'code' });
    expect((await ctx.app.request('/admin/api/dashboard', { headers: { cookie: half } })).status).toBe(401);
    const again = await signIn(ctx, 'a@x.org', 'correct horse battery', () => totpAt(secret, Math.floor(Date.now() / 30_000) + 1));   // a fresh code: the one used to switch it on is spent
    expect((await again.call('GET', '/dashboard')).status).toBe(200);
    // The secret is stored encrypted.
    const row = (await ctx.db.query<{ totp_secret_enc: Uint8Array }>('SELECT totp_secret_enc FROM staff_users')).rows[0]!;
    expect(Buffer.from(row.totp_secret_enc).toString('latin1')).not.toContain(secret);
  });

  it('TOTP matches the RFC 6238 test vector', () => {
    const secret = base32Encode(Buffer.from('12345678901234567890'));
    expect(base32Decode(secret).toString()).toBe('12345678901234567890');
    expect(totpAt(secret, Math.floor(59 / 30))).toBe('287082');
    expect(verifyTotp(secret, '287082', 59_000)).toBe(true);
    expect(verifyTotp(secret, '287083', 59_000)).toBe(false);
  });

  it('limits each area to its roles', async () => {
    const ctx = await setup();
    await staff(ctx, 'e@x.org', 'editor');
    const { call } = await signIn(ctx, 'e@x.org');
    expect((await call('GET', '/reports')).status).toBe(403);
    expect((await call('GET', '/team')).status).toBe(403);
    expect((await call('GET', '/news/sources')).status).toBe(200);
    expect((await call('GET', '/subscribers')).status).toBe(200);
    const me = await (await call('GET', '/auth/me')).json() as { areas: string[] };
    // M6.6: subscribers' addresses are their own area, held by the same roles as the newsletter before.
    expect(me.areas).toEqual(['dashboard', 'audience', 'hub', 'news', 'enquiries', 'newsletter', 'subscribers', 'datasets', 'observatories', 'sources', 'jobs']);
  });
});

describe('admin: reports', () => {
  it('opens a report, logs the access, needs a reason to decline, and messages reach the reporter', async () => {
    const ctx = await setup();
    await staff(ctx, 'an@x.org', 'analyst');
    const { referenceId } = await (await ctx.call('POST', '/v1/reports', validReport())).json() as { referenceId: string };
    await ctx.call('POST', '/v1/reports/messages', { claimCode: referenceId, body: 'Here is more detail.' });
    const { call } = await signIn(ctx, 'an@x.org');

    const dash = await (await call('GET', '/dashboard')).json() as { reports: { new: number }; unreadMessages: number };
    expect(dash.reports.new).toBe(1);
    expect(dash.unreadMessages).toBe(1);

    const list = await (await call('GET', '/reports?status=received')).json() as { items: { id: string; unread: number }[]; total: number };
    expect(list.total).toBe(1);
    const id = list.items[0]!.id;
    const r = await (await call('GET', `/reports/${id}`)).json() as { text: { story: string; org: string }; messages: { from: string }[] };
    expect(r.text.story).toContain('rejected within minutes');
    expect(r.text.org).toBe('Example Employer GmbH');

    // Overview numbers and the Excel file: coded answers, summary and history, never the narrative or the organisation.
    const stats = await (await call('GET', '/reports/stats')).json() as { total: number; byStatus: { k: string; n: number }[] };
    expect(stats.total).toBe(1);
    const xr = await call('GET', '/reports.xlsx');
    expect(xr.headers.get('content-type')).toContain('spreadsheetml');
    const buf = Buffer.from(await xr.arrayBuffer());
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buf as never);
    expect(wb.worksheets.map((w) => w.name)).toEqual(['About', 'Reports', 'Summary', 'Change log']);
    const all = JSON.stringify(wb.worksheets.map((w) => w.getSheetValues()));
    expect(all).toContain('Hiring & HR / Recruitment');
    expect(all).not.toContain('rejected within minutes');
    expect(all).not.toContain('Example Employer GmbH');
    expect(r.messages[0]!.from).toBe('reporter');
    expect((await ctx.db.query(`SELECT 1 FROM admin_audit WHERE action = 'opened report'`)).rows.length).toBe(1);
    expect(((await (await call('GET', '/dashboard')).json()) as { unreadMessages: number }).unreadMessages).toBe(0);

    expect((await call('POST', `/reports/${id}/status`, { to: 'rejected' })).status).toBe(400);
    expect((await call('POST', `/reports/${id}/status`, { to: 'triage' })).status).toBe(200);
    expect((await call('POST', `/reports/${id}/messages`, { body: 'Thank you — could you share the date?' })).status).toBe(201);

    const look = await (await ctx.call('POST', '/v1/reports/lookup', { claimCode: referenceId })).json() as { status: string; messages: { from: string; body: string }[] };
    expect(look.status).toBe('in_review');
    expect(look.messages.at(-1)).toEqual(expect.objectContaining({ from: 'aipolicy', body: 'Thank you — could you share the date?' }));
    const ev = (await ctx.db.query<{ actor: string; to_status: string }>(`SELECT actor, to_status FROM report_events WHERE action = 'status'`)).rows;
    expect(ev).toEqual([{ actor: 'an', to_status: 'triage' }]);
  });

  it('research export from the panel contains no narrative and is logged with the person', async () => {
    const ctx = await setup();
    await staff(ctx, 'an@x.org', 'analyst');
    for (let i = 0; i < 3; i++) await ctx.call('POST', '/v1/reports', validReport());
    const { call } = await signIn(ctx, 'an@x.org');
    expect((await call('POST', '/research/export', { scope: 'internal', k: 5, purpose: 'short' })).status).toBe(400);
    const res = await call('POST', '/research/export', { scope: 'internal', k: 3, purpose: 'Quarterly descriptive statistics' });
    expect(res.status).toBe(200);
    const csv = await res.text();
    expect(csv.split('\r\n').length).toBeGreaterThan(3);
    expect(csv).not.toContain('rejected within minutes');
    expect((await ctx.db.query('SELECT exported_by FROM research_exports')).rows).toEqual([{ exported_by: 'an' }]);
  });
});

describe('admin: team, newsletter, news', () => {
  it('adds a member with a one-time password and never removes the last admin', async () => {
    const ctx = await setup();
    await staff(ctx, 'boss@x.org', 'admin');
    const { call } = await signIn(ctx, 'boss@x.org');
    // M6.6: an Administrator adds people as Read-only reviewers only; a Super Administrator assigns roles.
    expect((await call('POST', '/team', { email: 'New@x.org', name: 'New Person', role: 'editor' })).status).toBe(403);
    const add = await (await call('POST', '/team', { email: 'New@x.org', name: 'New Person', role: 'reviewer' })).json() as { id: string; temporaryPassword: string };
    expect(add.temporaryPassword).toMatch(/^[a-z2-9]{4}(-[a-z2-9]{4}){3}$/);
    expect((await call('POST', '/team', { email: 'new@x.org', name: 'Again', role: 'reviewer' })).status).toBe(409);
    const me = await (await call('GET', '/auth/me')).json() as { id: string };
    expect(((await call('POST', `/team/${me.id}`, { active: false })).status)).toBe(400);
    const second = await signIn(ctx, 'new@x.org', add.temporaryPassword);
    expect((await second.call('GET', '/news/sources')).status).toBe(403); // must change password first
  });

  it('removing a subscriber keeps only a suppression hash', async () => {
    const ctx = await setup();
    await staff(ctx, 'ed@x.org', 'editor');
    await ctx.call('POST', '/v1/subscriptions', { email: 'reader@example.org' });
    const { call } = await signIn(ctx, 'ed@x.org');
    const list = await (await call('GET', '/subscribers')).json() as { items: { id: number; email: string }[] };
    expect(list.items[0]!.email).toBe('reader@example.org');
    expect((await call('DELETE', `/subscribers/${list.items[0]!.id}`)).status).toBe(204);
    expect((await ctx.db.query('SELECT count(*)::int AS n FROM subscriptions')).rows[0]).toEqual({ n: 0 });
    expect((await ctx.db.query('SELECT count(*)::int AS n FROM suppressions')).rows[0]).toEqual({ n: 1 });
  });

  it('adds a news source, tests it without storing anything, hides a headline', async () => {
    const rss = `<?xml version="1.0"?><rss><channel><item><title>Regulator publishes AI guidance</title><link>https://reg.example/ai-guidance</link><pubDate>${new Date().toUTCString()}</pubDate><description>Artificial intelligence guidance.</description></item></channel></rss>`;
    const ctx = await setup({}, { newsFetcher: async () => new Response(rss, { status: 200, headers: { 'content-type': 'application/rss+xml' } }) });
    await staff(ctx, 'ed@x.org', 'editor');
    const { call } = await signIn(ctx, 'ed@x.org');
    expect((await call('POST', '/news/sources', { name: 'Example Regulator', homepage: 'not a url', kind: 'rss', category: 'regulator', tier: 1 })).status).toBe(400);
    const { id } = await (await call('POST', '/news/sources', { name: 'Example Regulator', homepage: 'https://reg.example', kind: 'rss', feed_url: 'https://reg.example/feed.xml', country: 'EU', category: 'regulator', tier: 1 })).json() as { id: string };
    const tested = await (await call('POST', `/news/sources/${id}/test`)).json() as { status: string; new: number };
    expect(tested).toEqual(expect.objectContaining({ status: 'ok', new: 1 }));
    expect((await ctx.db.query('SELECT count(*)::int AS n FROM news_items')).rows[0]).toEqual({ n: 0 });   // a test stores nothing
    await ctx.db.query(`INSERT INTO news_items (id, source_id, title, url, published_at) VALUES ('0123456789abcdef0123456789abcdef', $1, 'Regulator publishes AI guidance', 'https://reg.example/ai-guidance', now())`, [id]);
    const items = await (await call('GET', '/news/items')).json() as { items: { id: string }[] };
    expect((await call('POST', `/news/items/${items.items[0]!.id}`, { hidden: true })).status).toBe(200);
    expect(((await (await ctx.call('GET', '/v1/news')).json()) as { items: unknown[] }).items).toHaveLength(0);
  });
});
