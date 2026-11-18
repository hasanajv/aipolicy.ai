// M1.3 — staff sign-in hardening: mandatory two-step sign-in, recovery codes, sessions and revocation, the Super
// Administrator role, and the separate key for two-step secrets (STAFF_TOTP_KEYS).
import crypto from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { hashSecret, encrypt, decrypt } from '../src/crypto.js';
import { loadConfig } from '../src/config.js';
import { toBuffer } from '../src/db.js';
import { totpAt } from '../src/admin/totp.js';
import { deviceSummary } from '../src/admin/device.js';
import { rekeyAllTotp, AREAS, areasFor } from '../src/admin/auth.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const W = { 'x-admin-request': '1' };
const PW = 'correct horse battery';
const FIREFOX = 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0';
const SAFARI_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const key32 = () => crypto.randomBytes(32).toString('base64');
const required = (extra: Record<string, string> = {}) => setup({ STAFF_TWO_STEP_REQUIRED: '1', ...extra });

async function person(ctx: Ctx, email: string, role = 'admin', mustChange = false) {
  return (await ctx.db.query<{ id: string }>('INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,$4,$5) RETURNING id',
    [email, email.split('@')[0], role, await hashSecret(PW), mustChange])).rows[0]!.id;
}
const cookieOf = (res: Response) => (res.headers.get('set-cookie') ?? '').split(';')[0]!;
const caller = (ctx: Ctx, cookie: string, ua = FIREFOX) => (method: string, path: string, body?: unknown) => ctx.app.request('/admin/api' + path, {
  method, headers: { 'content-type': 'application/json', 'user-agent': ua, cookie, ...W }, body: body === undefined ? undefined : JSON.stringify(body) });
const anon = (ctx: Ctx, ua = FIREFOX) => caller(ctx, '', ua);
const now = (secret: string, d = 0) => totpAt(secret, Math.floor(Date.now() / 30_000) + d);

async function login(ctx: Ctx, email: string, ua = FIREFOX) {
  const res = await anon(ctx, ua)('POST', '/auth/login', { email, password: PW });
  return { res, body: await res.json() as any, call: caller(ctx, cookieOf(res), ua), cookie: cookieOf(res) };
}
/** Signs in through password + enrolment; returns the caller, the secret and the recovery codes. */
async function enrolled(ctx: Ctx, email: string, ua = FIREFOX) {
  const l = await login(ctx, email, ua);
  const { secret } = await (await l.call('POST', '/auth/two-step/setup')).json() as { secret: string };
  const en = await (await l.call('POST', '/auth/two-step/enable', { code: now(secret) })).json() as { recoveryCodes: string[] };
  return { call: l.call, secret, codes: en.recoveryCodes };
}
/** A full sign-in of an enrolled account. A code step can be used only once, so the test forgets the last used step
 *  first (several sign-ins happen within one 30-second step here). */
async function signIn(ctx: Ctx, email: string, secret: string, ua = FIREFOX) {
  const l = await login(ctx, email, ua);
  expect(l.body.next).toBe('code');
  await ctx.db.query('UPDATE staff_users SET totp_last_step = NULL WHERE email = $1', [email]);
  const res = await l.call('POST', '/auth/login/code', { code: now(secret) });
  expect(res.status).toBe(200);
  return caller(ctx, cookieOf(res), ua);
}
const actions = async (ctx: Ctx) => (await ctx.db.query<{ action: string }>('SELECT action FROM admin_audit ORDER BY seq')).rows.map((r) => r.action);

describe('M1.3 mandatory two-step sign-in', () => {
  it('the config makes it mandatory everywhere except where the test suite switches it off', () => {
    const base = { DATABASE_URL: 'pglite://memory', HASH_SECRET: key32(), REPORT_ENCRYPTION_KEYS: `1:${key32()}` };
    expect(loadConfig({ ...base, NODE_ENV: 'production', STAFF_TWO_STEP_REQUIRED: '0' }).staffTwoStepRequired).toBe(true);
    expect(loadConfig({ ...base, NODE_ENV: 'development', STAFF_TWO_STEP_REQUIRED: '0' }).staffTwoStepRequired).toBe(true);
    expect(loadConfig({ ...base }).staffTwoStepRequired).toBe(true);
    expect(loadConfig({ ...base, NODE_ENV: 'test', STAFF_TWO_STEP_REQUIRED: '1' }).staffTwoStepRequired).toBe(true);
  });

  it('an account without an authenticator is forced through enrolment at its next sign-in, with no way to skip', async () => {
    const ctx = await required();
    await person(ctx, 'old@x.org');   // an existing account from before M1.3: no two-step sign-in
    const l = await login(ctx, 'old@x.org');
    expect(l.body.next).toBe('enrol');
    expect(l.body.me).toMatchObject({ mustEnrol: true, twoStep: false, twoStepRequired: true });
    // Nothing outside the own account answers until enrolment is finished.
    for (const p of ['/dashboard', '/team', '/activity', '/reports', '/automation']) {
      const r = await l.call('GET', p);
      expect(r.status).toBe(403);
      expect((await r.json() as any).error).toBe('two_step_required');
    }
    expect((await l.call('GET', '/auth/me')).status).toBe(200);
    // It cannot be switched off.
    expect((await (await l.call('POST', '/auth/two-step/disable', { password: PW })).json() as any).error).toBe('two_step_required');
    // Enrolment: a wrong code is refused, the right one turns it on and returns ten recovery codes.
    const { secret } = await (await l.call('POST', '/auth/two-step/setup')).json() as { secret: string };
    expect((await l.call('POST', '/auth/two-step/enable', { code: now(secret) === '000000' ? '111111' : '000000' })).status).toBe(400);
    const en = await l.call('POST', '/auth/two-step/enable', { code: now(secret) });
    expect(en.status).toBe(200);
    const { recoveryCodes } = await en.json() as { recoveryCodes: string[] };
    expect(recoveryCodes).toHaveLength(10);
    expect(new Set(recoveryCodes).size).toBe(10);
    for (const c of recoveryCodes) expect(c).toMatch(/^[a-z2-9]{5}-[a-z2-9]{5}$/);
    expect((await l.call('GET', '/dashboard')).status).toBe(200);
    expect((await (await l.call('GET', '/auth/me')).json() as any)).toMatchObject({ twoStep: true, mustEnrol: false, recoveryCodesLeft: 10 });
    // Still no way to switch it off; a second set-up is refused.
    expect((await l.call('POST', '/auth/two-step/disable', { password: PW })).status).toBe(400);
    expect((await l.call('POST', '/auth/two-step/setup')).status).toBe(400);
    // From now on every sign-in asks for a code.
    expect((await login(ctx, 'old@x.org')).body.next).toBe('code');
    expect(await actions(ctx)).toContain('signed in with password (two-step enrolment required)');
    expect(await actions(ctx)).toContain('turned on two-step sign-in');
  });

  it('a new account changes its temporary password first, then enrols; enrolment ends other password-only sessions', async () => {
    const ctx = await required();
    await person(ctx, 'new@x.org', 'editor', true);
    const a = await login(ctx, 'new@x.org');
    expect(a.body.next).toBe('done');
    expect(a.body.me).toMatchObject({ mustChangePassword: true, mustEnrol: true });
    expect((await a.call('POST', '/auth/two-step/setup')).status).toBe(403);   // password first
    expect((await a.call('POST', '/auth/password', { current: PW, next: 'a much better passphrase' })).status).toBe(200);
    // Someone else who knows the (new) password signs in on another device before enrolment ...
    const other = await anon(ctx, SAFARI_IOS)('POST', '/auth/login', { email: 'new@x.org', password: 'a much better passphrase' });
    const intruder = caller(ctx, cookieOf(other), SAFARI_IOS);
    expect((await intruder('GET', '/auth/me')).status).toBe(200);
    // ... that session must not gain full access when the owner of the account enrols.
    const { secret } = await (await a.call('POST', '/auth/two-step/setup')).json() as { secret: string };
    expect((await a.call('POST', '/auth/two-step/enable', { code: now(secret) })).status).toBe(200);
    expect((await intruder('GET', '/dashboard')).status).toBe(401);
    expect((await a.call('GET', '/dashboard')).status).toBe(200);
  });
});

describe('M1.3 recovery codes', () => {
  it('are stored hashed, sign in once each, count towards the lock, and can be regenerated', async () => {
    const ctx = await required();
    const id = await person(ctx, 'rc@x.org');
    const { codes, call } = await enrolled(ctx, 'rc@x.org');
    const stored = (await ctx.db.query<{ code_hash: string }>('SELECT code_hash FROM staff_recovery_codes WHERE user_id = $1', [id])).rows;
    expect(stored).toHaveLength(10);
    const dump = JSON.stringify((await ctx.db.query('SELECT * FROM staff_recovery_codes')).rows);
    for (const c of codes) { expect(dump).not.toContain(c); expect(dump).not.toContain(c.replace('-', '')); }

    // Sign in with a recovery code (spacing and case do not matter) — once.
    const l1 = await login(ctx, 'rc@x.org');
    const r1 = await l1.call('POST', '/auth/login/recovery', { code: ` ${codes[3]!.toUpperCase()} ` });
    expect(r1.status).toBe(200);
    expect((await r1.json() as any).me.recoveryCodesLeft).toBe(9);
    expect((await caller(ctx, cookieOf(r1))('GET', '/dashboard')).status).toBe(200);
    const l2 = await login(ctx, 'rc@x.org');
    expect((await l2.call('POST', '/auth/login/recovery', { code: codes[3] })).status).toBe(401);
    // Only in the code step: without a pending sign-in it is refused.
    expect((await anon(ctx)('POST', '/auth/login/recovery', { code: codes[4] })).status).toBe(401);

    // Regenerating needs the password and invalidates every old code.
    expect((await call('POST', '/auth/recovery-codes', { password: 'wrong password here' })).status).toBe(400);
    const fresh = (await (await call('POST', '/auth/recovery-codes', { password: PW })).json() as { recoveryCodes: string[] }).recoveryCodes;
    expect(fresh).toHaveLength(10);
    const l3 = await login(ctx, 'rc@x.org');
    expect((await l3.call('POST', '/auth/login/recovery', { code: codes[5] })).status).toBe(401);
    const l4 = await login(ctx, 'rc@x.org');
    expect((await l4.call('POST', '/auth/login/recovery', { code: fresh[0] })).status).toBe(200);

    // Wrong recovery codes count towards the same five-try lock as wrong codes.
    await ctx.db.query('UPDATE staff_users SET failed_codes = 0 WHERE id = $1', [id]);
    const l5 = await login(ctx, 'rc@x.org');
    for (let i = 0; i < 4; i++) expect((await l5.call('POST', '/auth/login/recovery', { code: 'aaaaa-bbbbb' })).status).toBe(401);
    expect((await l5.call('POST', '/auth/login/recovery', { code: 'aaaaa-bbbbb' })).status).toBe(423);
    const log = await actions(ctx);
    expect(log).toContain('signed in with a recovery code');
    expect(log).toContain('created new recovery codes');
    expect(log).toContain('failed sign-in (wrong recovery code)');
    expect(log).toContain('account locked after 5 wrong codes');
  });
});

describe('M1.3 sessions', () => {
  it('lists own sessions with a device summary and no IP address; ending one works on the next request', async () => {
    const ctx = await required();
    await person(ctx, 's@x.org');
    const { secret, call: laptop } = await enrolled(ctx, 's@x.org');
    const phone = await signIn(ctx, 's@x.org', secret, SAFARI_IOS);
    const third = await signIn(ctx, 's@x.org', secret, FIREFOX);
    const list = (await (await laptop('GET', '/auth/sessions')).json() as any).items;
    expect(list).toHaveLength(3);
    expect(list.map((s: any) => s.device).sort()).toEqual(['Firefox on Linux', 'Firefox on Linux', 'Safari on iOS']);
    expect(list.filter((s: any) => s.current)).toHaveLength(1);
    expect(Object.keys(list[0]).sort()).toEqual(['createdAt', 'current', 'device', 'expiresAt', 'id', 'lastSeenAt', 'signedInWith', 'waitingForCode']);
    const cols = (await ctx.db.query<{ column_name: string }>(`SELECT column_name FROM information_schema.columns WHERE table_name = 'staff_sessions'`)).rows.map((r) => r.column_name);
    expect(cols.some((c) => /ip|addr|agent/.test(c))).toBe(false);

    const phoneSession = list.find((s: any) => s.device === 'Safari on iOS');
    expect((await laptop('POST', `/auth/sessions/${phoneSession.id}/revoke`)).status).toBe(200);
    expect((await phone('GET', '/dashboard')).status).toBe(401);
    expect((await laptop('GET', '/dashboard')).status).toBe(200);
    // Another person's session id cannot be ended from here.
    await person(ctx, 't@x.org');
    const t = await enrolled(ctx, 't@x.org');
    const tid = (await (await t.call('GET', '/auth/sessions')).json() as any).items[0].id;
    expect((await laptop('POST', `/auth/sessions/${tid}/revoke`)).status).toBe(404);
    expect((await t.call('GET', '/dashboard')).status).toBe(200);
    // Sign out all other devices.
    expect((await (await laptop('POST', '/auth/sessions/revoke-others')).json() as any).ended).toBe(1);
    expect((await third('GET', '/dashboard')).status).toBe(401);
    expect((await laptop('GET', '/dashboard')).status).toBe(200);
    // Signing out is recorded.
    expect((await laptop('POST', '/auth/logout')).status).toBe(200);
    expect((await laptop('GET', '/dashboard')).status).toBe(401);
    expect(await actions(ctx)).toEqual(expect.arrayContaining(['signed out one own session', 'signed out all other own sessions', 'signed out']));
  });

  it('password change, role change, deactivation, password reset and two-step reset sign the person out', async () => {
    const ctx = await required();
    // A Super Administrator: since M6.6 only they change roles (the role change below).
    await person(ctx, 'boss@x.org', 'super_admin');
    const boss = (await enrolled(ctx, 'boss@x.org')).call;
    const id = await person(ctx, 'ed@x.org', 'editor');
    const ed = await enrolled(ctx, 'ed@x.org');
    let edSecond = await signIn(ctx, 'ed@x.org', ed.secret);
    // Own password change: every OTHER session ends.
    expect((await (await ed.call('POST', '/auth/password', { current: PW, next: 'another long passphrase' })).json() as any).sessionsEnded).toBe(1);
    expect((await edSecond('GET', '/dashboard')).status).toBe(401);
    expect((await ed.call('GET', '/dashboard')).status).toBe(200);
    await ctx.db.query('UPDATE staff_users SET password_hash = $2 WHERE id = $1', [id, await hashSecret(PW)]);
    // An admin sees and ends another person's sessions.
    edSecond = await signIn(ctx, 'ed@x.org', ed.secret);
    const theirs = (await (await boss('GET', `/team/${id}/sessions`)).json() as any).items;
    expect(theirs).toHaveLength(2);
    expect(theirs[0]).not.toHaveProperty('current');
    expect((await (await boss('POST', `/team/${id}/sessions/revoke`)).json() as any).ended).toBe(2);
    expect((await ed.call('GET', '/dashboard')).status).toBe(401);
    expect((await edSecond('GET', '/dashboard')).status).toBe(401);
    // Role change: signed out.
    let again = await signIn(ctx, 'ed@x.org', ed.secret);
    expect((await (await boss('POST', `/team/${id}`, { role: 'analyst' })).json() as any).sessionsEnded).toBe(1);
    expect((await again('GET', '/dashboard')).status).toBe(401);
    // A name change alone does not.
    again = await signIn(ctx, 'ed@x.org', ed.secret);
    expect((await (await boss('POST', `/team/${id}`, { name: 'Edith E.' })).json() as any).sessionsEnded).toBe(0);
    expect((await again('GET', '/dashboard')).status).toBe(200);
    // Two-step reset: signed out, and the next sign-in goes through enrolment again.
    expect((await boss('POST', `/team/${id}/reset-two-step`)).status).toBe(200);
    expect((await again('GET', '/dashboard')).status).toBe(401);
    expect((await ctx.db.query('SELECT 1 FROM staff_recovery_codes WHERE user_id = $1', [id])).rows).toHaveLength(0);
    const l = await login(ctx, 'ed@x.org');
    expect(l.body.next).toBe('enrol');
    // Deactivation: signed out and cannot sign in.
    expect((await boss('POST', `/team/${id}`, { active: false })).status).toBe(200);
    expect((await l.call('GET', '/auth/me')).status).toBe(401);
    expect((await login(ctx, 'ed@x.org')).res.status).toBe(401);
    // Password reset of another account ends its sessions too.
    expect((await boss('POST', `/team/${id}`, { active: true })).status).toBe(200);
    const back = await login(ctx, 'ed@x.org');
    expect((await back.call('GET', '/auth/me')).status).toBe(200);
    expect((await boss('POST', `/team/${id}/reset-password`)).status).toBe(200);
    expect((await back.call('GET', '/auth/me')).status).toBe(401);
    // An admin cannot use the team route on their own sessions (that is My account).
    const bossId = (await (await boss('GET', '/auth/me')).json() as any).id;
    expect((await boss('POST', `/team/${bossId}/sessions/revoke`)).status).toBe(400);
  });
});

describe('M1.3 Super Administrator', () => {
  it('has every admin power plus the security area; only a super admin grants the role or manages super admins', async () => {
    const ctx = await required();
    const ownerId = await person(ctx, 'owner@x.org', 'super_admin');
    const owner = (await enrolled(ctx, 'owner@x.org')).call;
    const adminId = await person(ctx, 'adm@x.org', 'admin');
    const adm = (await enrolled(ctx, 'adm@x.org')).call;
    const meOwner = await (await owner('GET', '/auth/me')).json() as any;
    expect(meOwner).toMatchObject({ role: 'admin', accountRole: 'super_admin', superAdmin: true });
    expect(meOwner.areas).toEqual(expect.arrayContaining(['security', 'team', 'activity', 'automation', 'reports', 'advisory']));
    expect(areasFor('admin')).not.toContain('security');
    for (const a of Object.keys(AREAS) as (keyof typeof AREAS)[]) if ((AREAS[a] as readonly string[]).includes('admin')) expect(AREAS[a]).toContain('super_admin');
    // Admin-only checks inside modules keep working for a super admin (effective role 'admin').
    expect((await owner('GET', '/automation')).status).toBe(200);
    expect((await owner('GET', '/team')).status).toBe(200);
    // Security area: super admins only.
    expect((await adm('GET', '/security/sessions')).status).toBe(403);
    expect((await adm('POST', '/security/sessions/revoke-all')).status).toBe(403);
    const all = (await (await owner('GET', '/security/sessions')).json() as any).items;
    expect(all.map((s: any) => s.email).sort()).toEqual(['adm@x.org', 'owner@x.org']);
    // An admin cannot grant the role, create a super admin, or touch a super admin's account.
    const edId = await person(ctx, 'e2@x.org', 'editor');
    expect((await adm('POST', `/team/${edId}`, { role: 'super_admin' })).status).toBe(403);
    expect((await adm('POST', '/team', { email: 'x@x.org', name: 'Somebody', role: 'super_admin' })).status).toBe(403);
    for (const [m, p, b] of [['POST', `/team/${ownerId}`, { role: 'admin' }], ['POST', `/team/${ownerId}`, { active: false }], ['POST', `/team/${ownerId}/reset-password`, undefined],
      ['POST', `/team/${ownerId}/reset-two-step`, undefined], ['GET', `/team/${ownerId}/sessions`, undefined], ['POST', `/team/${ownerId}/sessions/revoke`, undefined]] as const) {
      const r = await adm(m, p, b);
      expect(r.status, `${m} ${p}`).toBe(403);
      expect((await r.json() as any).error).toBe('super_admin_only');
    }
    expect((await owner('GET', '/auth/me')).status).toBe(200);
    // A super admin can grant it (and the person is signed out to pick up the new rights).
    expect((await owner('POST', `/team/${adminId}`, { role: 'super_admin' })).status).toBe(200);
    expect((await adm('GET', '/dashboard')).status).toBe(401);
    expect((await ctx.db.query<{ role: string }>('SELECT role FROM staff_users WHERE id = $1', [adminId])).rows[0]!.role).toBe('super_admin');
    // Nobody changes their own role or access here.
    expect((await owner('POST', `/team/${ownerId}`, { role: 'admin' })).status).toBe(400);
    expect((await (await owner('POST', `/team/${ownerId}`, { active: false })).json() as any).error).toBe('not_on_yourself');
    // Sign everyone else out.
    const ed = (await enrolled(ctx, 'e2@x.org')).call;
    expect((await owner('POST', '/security/sessions/revoke-all')).status).toBe(200);
    expect((await ed('GET', '/auth/me')).status).toBe(401);
    expect((await owner('GET', '/auth/me')).status).toBe(200);
    expect(await actions(ctx)).toEqual(expect.arrayContaining(['changed the role of a team member to super_admin', 'signed every other staff session out']));
    // A super admin can be assigned reports like an admin.
    expect(((await (await owner('GET', '/assignees')).json() as any).items as any[]).map((x) => x.id)).toContain(ownerId);
    // Super admins count as admins for "never leave the panel without an admin": with the owner left, the other one may go.
    expect((await owner('POST', `/team/${adminId}`, { role: 'editor' })).status).toBe(200);
  });
});

describe('M1.3 STAFF_TOTP_KEYS', () => {
  it('refuses a staff key that reuses a report key', () => {
    const k = key32();
    expect(() => loadConfig({ NODE_ENV: 'test', DATABASE_URL: 'x', HASH_SECRET: key32(), REPORT_ENCRYPTION_KEYS: `1:${k}`, STAFF_TOTP_KEYS: `1:${k}` })).toThrow(/must not reuse/);
  });

  it('new secrets use the staff key; old ones are re-encrypted at the next sign-in or by the command', async () => {
    const staffKey = key32();
    const ctx = await required({ STAFF_TOTP_KEYS: `1:${staffKey}` });
    const id = await person(ctx, 'k@x.org');
    const { secret } = await enrolled(ctx, 'k@x.org');
    const row = async (uid: string) => (await ctx.db.query<{ totp_secret_enc: unknown; totp_key: string }>('SELECT totp_secret_enc, totp_key FROM staff_users WHERE id = $1', [uid])).rows[0]!;
    let r = await row(id);
    expect(r.totp_key).toBe('staff');
    expect(decrypt(ctx.cfg.staffTotpKeys!, toBuffer(r.totp_secret_enc)!, `staff|${id}|totp`)).toBe(secret);
    expect(() => decrypt(ctx.cfg.reportKeys, toBuffer(r.totp_secret_enc)!, `staff|${id}|totp`)).toThrow();

    // An account enrolled before M1.3: its secret is under the report key ('report').
    const oldId = await person(ctx, 'legacy@x.org');
    const oldSecret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
    await ctx.db.query(`UPDATE staff_users SET totp_enabled = true, totp_secret_enc = $2, totp_key = 'report' WHERE id = $1`, [oldId, encrypt(ctx.cfg.reportKeys, oldSecret, `staff|${oldId}|totp`)]);
    await signIn(ctx, 'legacy@x.org', oldSecret);   // first use: re-encrypted
    r = await row(oldId);
    expect(r.totp_key).toBe('staff');
    expect(decrypt(ctx.cfg.staffTotpKeys!, toBuffer(r.totp_secret_enc)!, `staff|${oldId}|totp`)).toBe(oldSecret);
    await signIn(ctx, 'legacy@x.org', oldSecret);   // and still works

    // The command does all at once (here: a third legacy account), and a second run has nothing to do.
    const third = await person(ctx, 'third@x.org');
    await ctx.db.query(`UPDATE staff_users SET totp_enabled = true, totp_secret_enc = $2, totp_key = 'report' WHERE id = $1`, [third, encrypt(ctx.cfg.reportKeys, oldSecret, `staff|${third}|totp`)]);
    expect(await rekeyAllTotp(ctx.db, ctx.cfg)).toEqual({ secrets: 3, rekeyed: 1 });
    expect(await rekeyAllTotp(ctx.db, ctx.cfg)).toEqual({ secrets: 3, rekeyed: 0 });
    expect((await row(third)).totp_key).toBe('staff');
    // A new staff key version: re-encrypted again (rotation).
    const rotated = { ...ctx.cfg, staffTotpKeys: new Map([...ctx.cfg.staffTotpKeys!, [2, crypto.randomBytes(32)]]) };
    expect(await rekeyAllTotp(ctx.db, rotated)).toEqual({ secrets: 3, rekeyed: 3 });
    expect(toBuffer((await row(third)).totp_secret_enc)![0]).toBe(2);
  });

  it('without STAFF_TOTP_KEYS the report keys are still used (backward compatible)', async () => {
    const ctx = await required();
    const id = await person(ctx, 'nk@x.org');
    const { secret } = await enrolled(ctx, 'nk@x.org');
    const r = (await ctx.db.query<{ totp_secret_enc: unknown; totp_key: string }>('SELECT totp_secret_enc, totp_key FROM staff_users WHERE id = $1', [id])).rows[0]!;
    expect(r.totp_key).toBe('report');
    expect(decrypt(ctx.cfg.reportKeys, toBuffer(r.totp_secret_enc)!, `staff|${id}|totp`)).toBe(secret);
    await expect(rekeyAllTotp(ctx.db, ctx.cfg)).rejects.toThrow(/not set/);
  });
});

describe('M1.3 sign-in events in the activity log', () => {
  it('records failed sign-ins (without the typed address of unknown accounts) and sign-outs', async () => {
    const ctx = await required();
    await person(ctx, 'f@x.org');
    expect((await anon(ctx)('POST', '/auth/login', { email: 'f@x.org', password: 'not the password' })).status).toBe(401);
    expect((await anon(ctx)('POST', '/auth/login', { email: 'nobody.private@example.org', password: 'whatever it is' })).status).toBe(401);
    const { secret } = await enrolled(ctx, 'f@x.org');
    const l = await login(ctx, 'f@x.org');
    const used = Number((await ctx.db.query<{ s: string }>(`SELECT totp_last_step::text AS s FROM staff_users WHERE email = 'f@x.org'`)).rows[0]!.s);
    expect((await l.call('POST', '/auth/login/code', { code: totpAt(secret, used) })).status).toBe(401);   // already used at enrolment
    const rows = (await ctx.db.query<{ action: string; target: string | null }>('SELECT action, target FROM admin_audit ORDER BY seq')).rows;
    expect(rows).toEqual(expect.arrayContaining([
      { action: 'failed sign-in (wrong password)', target: 'f@x.org' },
      { action: 'failed sign-in (unknown or inactive account)', target: null },
      { action: 'failed sign-in (wrong two-step code)', target: 'f@x.org' },
    ]));
    expect(JSON.stringify((await ctx.db.query('SELECT * FROM admin_audit')).rows)).not.toContain('nobody.private');
  });

  it('device summaries are coarse', () => {
    expect(deviceSummary(FIREFOX)).toBe('Firefox on Linux');
    expect(deviceSummary(SAFARI_IOS)).toBe('Safari on iOS');
    expect(deviceSummary('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0')).toBe('Edge on Windows');
    expect(deviceSummary('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36')).toBe('Chrome on macOS');
    expect(deviceSummary('')).toBe('Unknown device');
    expect(deviceSummary('curl/8.0')).toBe('Other browser');
  });
});
