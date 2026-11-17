// Admin sign-in, sessions, roles and the activity log.
//
//   * Password (Argon2id) → optional 6-digit code from an authenticator app → session cookie.
//   * Cookie: HttpOnly, SameSite=Strict, Path=/admin, Secure in production. Only an HMAC of the token is stored.
//   * Sessions end after 12 h, or after 2 h without activity. A pending code step expires after 10 min.
//   * Five wrong passwords lock the account for 15 minutes; sign-in is also rate-limited per client.
//   * Every state-changing request must carry the header X-Admin-Request: 1. Browsers cannot add it to
//     cross-site requests without a CORS preflight, which the admin API never grants.
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { hit } from '../ratelimit.js';
import { hmac, randomToken, hashSecret, verifySecret, dummyVerify, encrypt, decrypt } from '../crypto.js';
import { toBuffer } from '../db.js';
import { newTotpSecret, totpStep, otpauthUrl } from './totp.js';

export type Role = 'admin' | 'analyst' | 'editor' | 'advisor';
export interface Staff { id: string; email: string; name: string; role: Role; totp_enabled: boolean; must_change_password: boolean }
export type AdminEnv = { Variables: { clientKey: string; staff: Staff } };

/** Which roles may open which area. Kept in one place so the UI can show the same map. */
export const AREAS = {
  dashboard: ['admin', 'analyst', 'editor', 'advisor'],
  audience: ['admin', 'editor'],
  // Registry
  reports: ['admin', 'analyst'],
  // Research
  experiments: ['admin', 'analyst'],
  research: ['admin', 'analyst'],
  firewall: ['admin', 'analyst'],
  // Intelligence Hub
  hub: ['admin', 'editor'],
  news: ['admin', 'editor'],
  // Advisory — kept apart from Registry and Research (methodology: the firewall)
  advisory: ['admin', 'advisor'],
  // Shared
  enquiries: ['admin', 'analyst', 'editor', 'advisor'],
  newsletter: ['admin', 'editor'],
  team: ['admin'],
  automation: ['admin'],
  activity: ['admin'],
} as const satisfies Record<string, readonly Role[]>;
export type Area = keyof typeof AREAS;
export const areasFor = (role: Role) => (Object.keys(AREAS) as Area[]).filter((a) => (AREAS[a] as readonly Role[]).includes(role));

export const COOKIE = 'aip_admin';
const SESSION_HOURS = 12, IDLE_MINUTES = 120, CODE_MINUTES = 10;
export const MIN_PASSWORD = 12;

const STAFF_COLS = 'u.id, u.email, u.name, u.role, u.totp_enabled, u.must_change_password';

export async function audit(deps: Deps, staff: Pick<Staff, 'id' | 'name'> | null, action: string, target?: string | null, detail?: Record<string, unknown>) {
  await deps.db.query('INSERT INTO admin_audit (actor_id, actor_name, action, target, detail) VALUES ($1,$2,$3,$4,$5::jsonb)',
    [staff?.id ?? null, staff?.name ?? 'system', action, target ?? null, detail ? JSON.stringify(detail) : null]);
}

const tokenHash = (deps: Deps, token: string) => hmac(deps.cfg.hashSecret, `staff-session|${token}`);
const totpAad = (userId: string) => `staff|${userId}|totp`;

async function startSession(c: Context, deps: Deps, userId: string, stage: 'totp' | 'full') {
  const token = randomToken();
  const minutes = stage === 'totp' ? CODE_MINUTES : SESSION_HOURS * 60;
  await deps.db.query(`INSERT INTO staff_sessions (token_hash, user_id, stage, expires_at) VALUES ($1,$2,$3, now() + make_interval(mins => $4::int))`,
    [tokenHash(deps, token), userId, stage, minutes]);
  setCookie(c, COOKIE, token, { httpOnly: true, secure: deps.cfg.env === 'production', sameSite: 'Strict', path: '/admin', maxAge: minutes * 60 });
}

async function sessionFor(c: Context, deps: Deps) {
  const token = getCookie(c, COOKIE);
  if (!token || token.length > 100) return null;
  const { rows } = await deps.db.query<Staff & { stage: 'totp' | 'full'; token_hash: string }>(
    `SELECT ${STAFF_COLS}, s.stage, s.token_hash FROM staff_sessions s JOIN staff_users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now() AND u.active
       AND (s.stage = 'totp' OR s.last_seen_at > now() - make_interval(mins => $2::int))`, [tokenHash(deps, token), IDLE_MINUTES]);
  return rows[0] ?? null;
}

/** Rejects cross-site writes: a custom header plus, when the browser sends one, a same-origin Origin. */
export const csrfGuard: MiddlewareHandler = async (c, next) => {
  if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
    if (c.req.header('x-admin-request') !== '1') return c.json({ error: 'forbidden' }, 403);
    const origin = c.req.header('origin');
    // Compare hosts, not schemes: behind the HTTPS proxy the server itself is reached over plain HTTP.
    let originHost = '';
    try { originHost = origin ? new URL(origin).host : ''; } catch { return c.json({ error: 'forbidden' }, 403); }
    if (origin && originHost !== (c.req.header('host') ?? new URL(c.req.url).host)) return c.json({ error: 'forbidden' }, 403);
  }
  await next();
};

/** Loads the signed-in staff member (full session only) and refreshes the idle timer. */
export function requireStaff(deps: Deps): MiddlewareHandler<AdminEnv> {
  return async (c, next) => {
    const s = await sessionFor(c, deps);
    if (!s || s.stage !== 'full') return c.json({ error: 'signed_out' }, 401);
    await deps.db.query('UPDATE staff_sessions SET last_seen_at = now() WHERE token_hash = $1', [s.token_hash]);
    const { stage: _s, token_hash: _t, ...staff } = s;
    c.set('staff', staff);
    // Until the temporary password is changed, only the account endpoints work.
    if (staff.must_change_password && !c.req.path.startsWith('/admin/api/auth/')) return c.json({ error: 'password_change_required' }, 403);
    await next();
  };
}

export function requireArea(area: Area): MiddlewareHandler<AdminEnv> {
  return async (c, next) => {
    if (!(AREAS[area] as readonly Role[]).includes(c.get('staff').role)) return c.json({ error: 'not_allowed' }, 403);
    await next();
  };
}

const loginSchema = z.object({ email: z.string().trim().toLowerCase().max(254), password: z.string().max(200) }).strict();
const codeSchema = z.object({ code: z.string().max(12) }).strict();
const pwSchema = z.object({ current: z.string().max(200), next: z.string().min(MIN_PASSWORD).max(200) }).strict();

const me = (s: Staff) => ({ id: s.id, email: s.email, name: s.name, role: s.role, twoStep: s.totp_enabled, mustChangePassword: s.must_change_password, areas: areasFor(s.role) });

export function authRoutes(deps: Deps) {
  const { db, cfg } = deps;
  const app = new Hono<AdminEnv>();
  const lockedOut = (u: { locked_until: string | Date | null }) => !!u.locked_until && new Date(u.locked_until).getTime() > Date.now();

  // Step 1: e-mail + password. Same answer for unknown e-mail and wrong password.
  app.post('/login', async (c) => {
    const body = loginSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    if (!(await hit(db, cfg.hashSecret, 'admin-login', c.get('clientKey'), 20, 15))) return c.json({ error: 'rate_limited' }, 429);
    const { rows } = await db.query<Staff & { password_hash: string; active: boolean; locked_until: string | null }>(
      `SELECT ${STAFF_COLS}, u.password_hash, u.active, u.locked_until FROM staff_users u WHERE u.email = $1`, [body.data.email]);
    const u = rows[0];
    if (!u || !u.active) {
      await dummyVerify(body.data.password);
      // Unknown addresses "lock" after the same 5 tries as real accounts, so the answer never reveals who has an account.
      if (!(await hit(db, cfg.hashSecret, 'admin-login-unknown', body.data.email, 4, 15))) return c.json({ error: 'locked', minutes: 15 }, 423);
      return c.json({ error: 'wrong_credentials' }, 401);
    }
    if (lockedOut(u)) return c.json({ error: 'locked', minutes: 15 }, 423);
    if (!(await verifySecret(u.password_hash, body.data.password))) {
      const { rows: after } = await db.query<{ failed_logins: number }>(
        'UPDATE staff_users SET failed_logins = failed_logins + 1 WHERE id = $1 RETURNING failed_logins', [u.id]);
      if (after[0]!.failed_logins >= 5) {
        await db.query(`UPDATE staff_users SET failed_logins = 0, locked_until = now() + interval '15 minutes' WHERE id = $1`, [u.id]);
        await audit(deps, u, 'account locked after 5 wrong passwords', u.email);
        return c.json({ error: 'locked', minutes: 15 }, 423);
      }
      return c.json({ error: 'wrong_credentials' }, 401);
    }
    await db.query('UPDATE staff_users SET failed_logins = 0, locked_until = NULL WHERE id = $1', [u.id]);
    if (u.totp_enabled) { await startSession(c, deps, u.id, 'totp'); return c.json({ next: 'code' }); }
    await db.query('UPDATE staff_users SET last_login_at = now() WHERE id = $1', [u.id]);
    await startSession(c, deps, u.id, 'full');
    await audit(deps, u, 'signed in');
    return c.json({ next: 'done', me: me(u) });
  });

  // Step 2 (only when two-step sign-in is on): the 6-digit code.
  app.post('/login/code', async (c) => {
    const body = codeSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    if (!(await hit(db, cfg.hashSecret, 'admin-code', c.get('clientKey'), 20, 15))) return c.json({ error: 'rate_limited' }, 429);
    const s = await sessionFor(c, deps);
    if (!s || s.stage !== 'totp') return c.json({ error: 'signed_out' }, 401);
    const { rows } = await db.query<{ totp_secret_enc: unknown; totp_last_step: string | null; locked_until: string | null }>(
      'SELECT totp_secret_enc, totp_last_step, locked_until FROM staff_users WHERE id = $1', [s.id]);
    const enc = toBuffer(rows[0]?.totp_secret_enc);
    if (!enc) return c.json({ error: 'signed_out' }, 401); // two-step was reset meanwhile: sign in again
    if (lockedOut(rows[0]!)) return c.json({ error: 'locked', minutes: 15 }, 423);
    const step = totpStep(decrypt(cfg.reportKeys, enc, totpAad(s.id)), body.data.code);
    // A wrong code, or one already used (seen over a shoulder), counts towards the same 5-try lock as passwords.
    if (step === null || (rows[0]!.totp_last_step != null && step <= Number(rows[0]!.totp_last_step))) {
      const { rows: after } = await db.query<{ failed_codes: number }>('UPDATE staff_users SET failed_codes = failed_codes + 1 WHERE id = $1 RETURNING failed_codes', [s.id]);
      if (after[0]!.failed_codes >= 5) {
        await db.query(`UPDATE staff_users SET failed_codes = 0, locked_until = now() + interval '15 minutes' WHERE id = $1`, [s.id]);
        await db.query('DELETE FROM staff_sessions WHERE token_hash = $1', [s.token_hash]);
        await audit(deps, s, 'account locked after 5 wrong codes', s.email);
        return c.json({ error: 'locked', minutes: 15 }, 423);
      }
      return c.json({ error: 'wrong_code' }, 401);
    }
    await db.query('UPDATE staff_users SET failed_codes = 0, totp_last_step = $2 WHERE id = $1', [s.id, step]);
    await db.query('DELETE FROM staff_sessions WHERE token_hash = $1', [s.token_hash]);
    await db.query('UPDATE staff_users SET last_login_at = now() WHERE id = $1', [s.id]);
    await startSession(c, deps, s.id, 'full');
    const { stage: _s, token_hash: _t, ...staff } = s;
    await audit(deps, staff, 'signed in');
    return c.json({ next: 'done', me: me(staff) });
  });

  app.post('/logout', async (c) => {
    const token = getCookie(c, COOKIE);
    if (token) await db.query('DELETE FROM staff_sessions WHERE token_hash = $1', [tokenHash(deps, token)]);
    deleteCookie(c, COOKIE, { path: '/admin' });
    return c.json({ ok: true });
  });

  // Everything below needs a full session.
  app.use('/me', requireStaff(deps));
  app.use('/password', requireStaff(deps));
  app.use('/two-step/*', requireStaff(deps));

  app.get('/me', (c) => c.json(me(c.get('staff'))));

  app.post('/password', async (c) => {
    const body = pwSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'weak_password', min: MIN_PASSWORD }, 400);
    const s = c.get('staff');
    const { rows } = await db.query<{ password_hash: string }>('SELECT password_hash FROM staff_users WHERE id = $1', [s.id]);
    if (!(await verifySecret(rows[0]!.password_hash, body.data.current))) return c.json({ error: 'wrong_password' }, 400);
    if (body.data.current === body.data.next) return c.json({ error: 'same_password' }, 400);
    await db.query('UPDATE staff_users SET password_hash = $2, must_change_password = false WHERE id = $1', [s.id, await hashSecret(body.data.next)]);
    // Sign out every other device.
    await db.query('DELETE FROM staff_sessions WHERE user_id = $1 AND token_hash <> $2', [s.id, tokenHash(deps, getCookie(c, COOKIE)!)]);
    await audit(deps, s, 'changed own password');
    return c.json({ ok: true });
  });

  // Two-step sign-in: setup returns a secret to scan, enable confirms with a first code.
  app.post('/two-step/setup', async (c) => {
    const s = c.get('staff');
    if (s.totp_enabled) return c.json({ error: 'already_on' }, 400);
    const secret = newTotpSecret();
    await db.query('UPDATE staff_users SET totp_secret_enc = $2, totp_last_step = NULL WHERE id = $1', [s.id, encrypt(cfg.reportKeys, secret, totpAad(s.id))]);
    return c.json({ secret, url: otpauthUrl(secret, s.email) });
  });

  app.post('/two-step/enable', async (c) => {
    const body = codeSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const s = c.get('staff');
    const { rows } = await db.query<{ totp_secret_enc: unknown }>('SELECT totp_secret_enc FROM staff_users WHERE id = $1', [s.id]);
    const blob = toBuffer(rows[0]?.totp_secret_enc);
    if (!blob) return c.json({ error: 'setup_first' }, 400);
    const step = totpStep(decrypt(cfg.reportKeys, blob, totpAad(s.id)), body.data.code);
    if (step === null) return c.json({ error: 'wrong_code' }, 400);
    // The code that switches two-step sign-in on is used up like any other: it cannot be replayed at the next sign-in.
    await db.query('UPDATE staff_users SET totp_enabled = true, totp_last_step = $2 WHERE id = $1', [s.id, step]);
    await audit(deps, s, 'turned on two-step sign-in');
    return c.json({ ok: true });
  });

  app.post('/two-step/disable', async (c) => {
    const body = z.object({ password: z.string().max(200) }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const s = c.get('staff');
    const { rows } = await db.query<{ password_hash: string }>('SELECT password_hash FROM staff_users WHERE id = $1', [s.id]);
    if (!(await verifySecret(rows[0]!.password_hash, body.data.password))) return c.json({ error: 'wrong_password' }, 400);
    await db.query('UPDATE staff_users SET totp_enabled = false, totp_secret_enc = NULL, totp_last_step = NULL, failed_codes = 0 WHERE id = $1', [s.id]);
    await audit(deps, s, 'turned off two-step sign-in');
    return c.json({ ok: true });
  });

  return app;
}
