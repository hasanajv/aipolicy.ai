// Admin sign-in, sessions, roles and the activity log.
//
//   * Password (Argon2id) → 6-digit code from an authenticator app (or a one-time recovery code) → session cookie.
//   * Two-step sign-in is MANDATORY for every staff account (owner decision, 18 Nov 2026; milestone M1.3). An account
//     without it signs in with the password and can then reach only /auth/* until it has enrolled an authenticator
//     (the same gate as a temporary password). There is no way to skip or switch it off; an admin can only reset it,
//     which signs the person out and sends them through enrolment again.
//   * Recovery codes: ten, shown once at enrolment (and on regeneration), stored as keyed hashes, each usable once.
//   * Cookie: HttpOnly, SameSite=Strict, Path=/admin, Secure in production. Only an HMAC of the token is stored.
//   * Sessions end after 12 h, or after 2 h without activity. A pending code step expires after 10 min. Each person sees
//     their sessions (device summary, started, last active; no IP address) and can end one or all others; admins can
//     end another person's sessions. A password change ends every other session; a password reset, role change,
//     deactivation or two-step reset ends all of that person's sessions. Ending a session takes effect on the next request.
//   * Two-step secrets are encrypted with STAFF_TOTP_KEYS (separate from the report keys). Secrets written before M1.3
//     used REPORT_ENCRYPTION_KEYS; they are re-encrypted at the next sign-in, or all at once with npm run admin:rekey-totp.
//   * Five wrong passwords (or codes) lock the account for 15 minutes; sign-in is also rate-limited per client.
//   * Every state-changing request must carry the header X-Admin-Request: 1. Browsers cannot add it to
//     cross-site requests without a CORS preflight, which the admin API never grants.
//   * Roles: the stored role (`accountRole`) may be super_admin, admin, analyst, editor or advisor. A Super
//     Administrator has everything an admin has (`role` is then 'admin', so every existing admin-only check applies
//     unchanged) plus the 'security' area and the right to grant the role and manage other super admins. The full
//     seven-role permission matrix is milestone M6.6.
import crypto from 'node:crypto';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { z } from 'zod';
import type { Deps } from '../app.js';
import type { Config } from '../config.js';
import type { Db } from '../db.js';
import { readJson } from '../app.js';
import { hit } from '../ratelimit.js';
import { hmac, randomToken, hashSecret, verifySecret, dummyVerify, encrypt, decrypt } from '../crypto.js';
import { toBuffer } from '../db.js';
import { newTotpSecret, totpStep, otpauthUrl } from './totp.js';
import { deviceSummary } from './device.js';

/** Stored roles. */
export type Role = 'super_admin' | 'admin' | 'analyst' | 'editor' | 'advisor';
/** The role existing module checks compare with ('admin' for a super admin). */
export type BaseRole = Exclude<Role, 'super_admin'>;
export const ROLES: readonly Role[] = ['super_admin', 'admin', 'analyst', 'editor', 'advisor'];
export interface Staff {
  id: string; email: string; name: string;
  /** Permission level for the existing checks: 'admin' for admins and super admins. */
  role: BaseRole;
  /** The stored role. */
  accountRole: Role;
  superAdmin: boolean;
  totp_enabled: boolean; must_change_password: boolean;
}
export type AdminEnv = { Variables: { clientKey: string; staff: Staff; /** token hash of the caller's own session */ sessionHash: string } };

/** Which roles may open which area (stored roles). Kept in one place so the UI can show the same map. */
export const AREAS = {
  dashboard: ['super_admin', 'admin', 'analyst', 'editor', 'advisor'],
  audience: ['super_admin', 'admin', 'editor'],
  // Registry
  reports: ['super_admin', 'admin', 'analyst'],
  // Research
  experiments: ['super_admin', 'admin', 'analyst'],
  research: ['super_admin', 'admin', 'analyst'],
  firewall: ['super_admin', 'admin', 'analyst'],
  // Intelligence Hub
  hub: ['super_admin', 'admin', 'editor'],
  news: ['super_admin', 'admin', 'editor'],
  // Advisory — kept apart from Registry and Research (methodology: the firewall)
  advisory: ['super_admin', 'admin', 'advisor'],
  // Shared
  enquiries: ['super_admin', 'admin', 'analyst', 'editor', 'advisor'],
  newsletter: ['super_admin', 'admin', 'editor'],
  // Evidence core (Phase 1): dataset metadata and the central source registry. Advisors have no access (firewall).
  // Editing a source is further limited to the roles of the datasets it feeds (modules/sources/permissions.ts).
  datasets: ['super_admin', 'admin', 'analyst', 'editor'],
  // Observatories on the shared scaffold (M3.0: Enforcement & Litigation, then the others). Research staff; advisors have no
  // access (the records name organisations Research examines: the Advisory firewall). Prepare and collect: admins, checked inside.
  observatories: ['super_admin', 'admin', 'analyst', 'editor'],
  sources: ['super_admin', 'admin', 'analyst', 'editor'],
  team: ['super_admin', 'admin'],
  automation: ['super_admin', 'admin'],
  // Automation control centre (M4.2): read-only for analysts and editors (only the jobs of their own areas); controls
  // (run now, pause, retry, schedule, dead letter) are checked again for admins in admin/jobs.ts. Advisors: no access.
  jobs: ['super_admin', 'admin', 'analyst', 'editor'],
  activity: ['super_admin', 'admin'],
  // Super Administrator only (M1.3): every staff session at once, signing everyone out, anchoring the activity log.
  security: ['super_admin'],
} as const satisfies Record<string, readonly Role[]>;
export type Area = keyof typeof AREAS;
export const areasFor = (role: Role) => (Object.keys(AREAS) as Area[]).filter((a) => (AREAS[a] as readonly Role[]).includes(role));
export const isAdminRole = (role: string) => role === 'admin' || role === 'super_admin';

const COOKIE = 'aip_admin';
const SESSION_HOURS = 12, IDLE_MINUTES = 120, CODE_MINUTES = 10;
export const MIN_PASSWORD = 12;
export const RECOVERY_CODES = 10;

const STAFF_COLS = 'u.id, u.email, u.name, u.role, u.totp_enabled, u.must_change_password';
type StaffRow = { id: string; email: string; name: string; role: Role; totp_enabled: boolean; must_change_password: boolean };
export const toStaff = (r: StaffRow): Staff => ({ id: r.id, email: r.email, name: r.name, role: r.role === 'super_admin' ? 'admin' : r.role, accountRole: r.role,
  superAdmin: r.role === 'super_admin', totp_enabled: r.totp_enabled, must_change_password: r.must_change_password });

export async function audit(deps: Pick<Deps, 'db'>, staff: Pick<Staff, 'id' | 'name'> | null, action: string, target?: string | null, detail?: Record<string, unknown>) {
  // The database chains every row (migration 045); nothing here can update or delete one.
  await deps.db.query('INSERT INTO admin_audit (actor_id, actor_name, action, target, detail) VALUES ($1,$2,$3,$4,$5::jsonb)',
    [staff?.id ?? null, staff?.name ?? 'system', action, target ?? null, detail ? JSON.stringify(detail) : null]);
}

const tokenHash = (cfg: Pick<Config, 'hashSecret'>, token: string) => hmac(cfg.hashSecret, `staff-session|${token}`);
const totpAad = (userId: string) => `staff|${userId}|totp`;

// ---------------------------------------------------------------- two-step secrets: their own key (STAFF_TOTP_KEYS)
export type TotpKey = 'report' | 'staff';
const keySet = (cfg: Pick<Config, 'reportKeys' | 'staffTotpKeys'>, kind: TotpKey) => {
  if (kind === 'report') return cfg.reportKeys;
  if (!cfg.staffTotpKeys) throw new Error('A two-step secret is encrypted with STAFF_TOTP_KEYS, which is not set. Restore it from the password manager (docs/LAUNCH-CHECKLIST.md).');
  return cfg.staffTotpKeys;
};
export function sealTotp(cfg: Pick<Config, 'reportKeys' | 'staffTotpKeys'>, secret: string, userId: string): { blob: Buffer; key: TotpKey } {
  const key: TotpKey = cfg.staffTotpKeys ? 'staff' : 'report';
  return { blob: encrypt(keySet(cfg, key), secret, totpAad(userId)), key };
}
export const openTotp = (cfg: Pick<Config, 'reportKeys' | 'staffTotpKeys'>, blob: Buffer, key: TotpKey | null, userId: string) =>
  decrypt(keySet(cfg, key ?? 'report'), blob, totpAad(userId));
/** True when the stored secret should be re-encrypted: STAFF_TOTP_KEYS is set and the secret uses another key or an older version. */
export const needsRekey = (cfg: Pick<Config, 'staffTotpKeys'>, blob: Buffer, key: TotpKey | null) =>
  !!cfg.staffTotpKeys && (key !== 'staff' || blob[0] !== Math.max(...cfg.staffTotpKeys.keys()));

/** Re-encrypts every stored two-step secret with the current STAFF_TOTP_KEYS key (npm run admin:rekey-totp). */
export async function rekeyAllTotp(db: Db, cfg: Pick<Config, 'reportKeys' | 'staffTotpKeys'>) {
  if (!cfg.staffTotpKeys) throw new Error('STAFF_TOTP_KEYS is not set: nothing to re-encrypt to.');
  const { rows } = await db.query<{ id: string; totp_secret_enc: unknown; totp_key: TotpKey | null }>('SELECT id, totp_secret_enc, totp_key FROM staff_users WHERE totp_secret_enc IS NOT NULL');
  let rekeyed = 0;
  for (const r of rows) {
    const blob = toBuffer(r.totp_secret_enc)!;
    if (!needsRekey(cfg, blob, r.totp_key)) continue;
    const sealed = sealTotp(cfg, openTotp(cfg, blob, r.totp_key, r.id), r.id);
    await db.query('UPDATE staff_users SET totp_secret_enc = $2, totp_key = $3 WHERE id = $1', [r.id, sealed.blob, sealed.key]);
    rekeyed++;
  }
  return { secrets: rows.length, rekeyed };
}

// ---------------------------------------------------------------- recovery codes
const RC_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const normaliseRecovery = (code: string) => code.toLowerCase().replace(/[^a-z0-9]/g, '');
const recoveryHash = (cfg: Pick<Config, 'hashSecret'>, userId: string, code: string) => hmac(cfg.hashSecret, `staff-recovery|${userId}|${normaliseRecovery(code)}`);
/** Replaces a person's recovery codes with ten new ones; returns them (the only time they exist in clear). */
export async function newRecoveryCodes(db: Db, cfg: Pick<Config, 'hashSecret'>, userId: string): Promise<string[]> {
  const codes = Array.from({ length: RECOVERY_CODES }, () => {
    const s = Array.from(crypto.randomBytes(10), (b) => RC_ALPHABET[b % RC_ALPHABET.length]).join('');
    return `${s.slice(0, 5)}-${s.slice(5)}`;
  });
  await db.query('DELETE FROM staff_recovery_codes WHERE user_id = $1', [userId]);
  for (const code of codes) await db.query('INSERT INTO staff_recovery_codes (user_id, code_hash) VALUES ($1,$2)', [userId, recoveryHash(cfg, userId, code)]);
  return codes;
}
const recoveryLeft = async (db: Db, userId: string) =>
  (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM staff_recovery_codes WHERE user_id = $1 AND used_at IS NULL', [userId])).rows[0]!.n;

// ---------------------------------------------------------------- sessions
type Via = 'password' | 'code' | 'recovery_code';
async function startSession(c: Context, deps: Deps, userId: string, stage: 'totp' | 'full', via: Via) {
  const token = randomToken();
  const minutes = stage === 'totp' ? CODE_MINUTES : SESSION_HOURS * 60;
  await deps.db.query(`INSERT INTO staff_sessions (token_hash, user_id, stage, expires_at, device, signed_in_with) VALUES ($1,$2,$3, now() + make_interval(mins => $4::int), $5, $6)`,
    [tokenHash(deps.cfg, token), userId, stage, minutes, deviceSummary(c.req.header('user-agent')), via]);
  setCookie(c, COOKIE, token, { httpOnly: true, secure: deps.cfg.env === 'production', sameSite: 'Strict', path: '/admin', maxAge: minutes * 60 });
}

type SessionRow = StaffRow & { stage: 'totp' | 'full'; token_hash: string; session_id: string };
async function sessionFor(c: Context, deps: Deps) {
  const token = getCookie(c, COOKIE);
  if (!token || token.length > 100) return null;
  const { rows } = await deps.db.query<SessionRow>(
    `SELECT ${STAFF_COLS}, s.stage, s.token_hash, s.id AS session_id FROM staff_sessions s JOIN staff_users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now() AND u.active
       AND (s.stage = 'totp' OR s.last_seen_at > now() - make_interval(mins => $2::int))`, [tokenHash(deps.cfg, token), IDLE_MINUTES]);
  return rows[0] ?? null;
}

/** Live sessions of one person, newest activity first. `current`: the token hash of the caller's own session. */
export async function listSessions(db: Db, userId: string, current?: string) {
  const { rows } = await db.query<{ id: string; token_hash: string; stage: string; device: string | null; signed_in_with: string | null; created_at: unknown; last_seen_at: unknown; expires_at: unknown }>(
    `SELECT id, token_hash, stage, device, signed_in_with, created_at, last_seen_at, expires_at FROM staff_sessions
      WHERE user_id = $1 AND expires_at > now() AND (stage = 'totp' OR last_seen_at > now() - make_interval(mins => $2::int))
      ORDER BY last_seen_at DESC`, [userId, IDLE_MINUTES]);
  const iso = (d: unknown) => new Date(d as string).toISOString();
  return rows.map((r) => ({ id: r.id, current: r.token_hash === current, waitingForCode: r.stage === 'totp', device: r.device ?? 'Unknown device', signedInWith: r.signed_in_with,
    createdAt: iso(r.created_at), lastSeenAt: iso(r.last_seen_at), expiresAt: iso(r.expires_at) }));
}
/** Ends every session of a person (optionally except one token hash). Takes effect on their next request. */
export async function revokeSessions(db: Db, userId: string, exceptTokenHash?: string) {
  const { rows } = await db.query('DELETE FROM staff_sessions WHERE user_id = $1 AND token_hash <> $2 RETURNING id', [userId, exceptTokenHash ?? '']);
  return rows.length;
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

/** The token hash of the caller's session (set by requireStaff). */
export const sessionHashOf = (c: Context<AdminEnv>) => c.get('sessionHash');

/** Loads the signed-in staff member (full session only) and refreshes the idle timer. */
export function requireStaff(deps: Deps): MiddlewareHandler<AdminEnv> {
  return async (c, next) => {
    const s = await sessionFor(c, deps);
    if (!s || s.stage !== 'full') return c.json({ error: 'signed_out' }, 401);
    await deps.db.query('UPDATE staff_sessions SET last_seen_at = now() WHERE token_hash = $1', [s.token_hash]);
    const staff = toStaff(s);
    c.set('staff', staff);
    c.set('sessionHash', s.token_hash);
    const accountOnly = c.req.path.startsWith('/admin/api/auth/');
    // Until the temporary password is changed, only the account endpoints work.
    if (staff.must_change_password && !accountOnly) return c.json({ error: 'password_change_required' }, 403);
    // Until an authenticator is enrolled, only the account endpoints work (two-step sign-in is mandatory).
    if (deps.cfg.staffTwoStepRequired && !staff.totp_enabled && !accountOnly) return c.json({ error: 'two_step_required' }, 403);
    await next();
  };
}

export function requireArea(area: Area): MiddlewareHandler<AdminEnv> {
  return async (c, next) => {
    if (!(AREAS[area] as readonly Role[]).includes(c.get('staff').accountRole)) return c.json({ error: 'not_allowed' }, 403);
    await next();
  };
}

const loginSchema = z.object({ email: z.string().trim().toLowerCase().max(254), password: z.string().max(200) }).strict();
const codeSchema = z.object({ code: z.string().max(12) }).strict();
const recoverySchema = z.object({ code: z.string().max(40) }).strict();
const pwSchema = z.object({ current: z.string().max(200), next: z.string().min(MIN_PASSWORD).max(200) }).strict();
const passwordOnly = z.object({ password: z.string().max(200) }).strict();

const me = (s: Staff, cfg: Pick<Config, 'staffTwoStepRequired'>, extra: Record<string, unknown> = {}) => ({
  id: s.id, email: s.email, name: s.name, role: s.role, accountRole: s.accountRole, superAdmin: s.superAdmin,
  twoStep: s.totp_enabled, twoStepRequired: cfg.staffTwoStepRequired, mustEnrol: cfg.staffTwoStepRequired && !s.totp_enabled,
  mustChangePassword: s.must_change_password, areas: areasFor(s.accountRole), ...extra });

export function authRoutes(deps: Deps) {
  const { db, cfg } = deps;
  const app = new Hono<AdminEnv>();
  const lockedOut = (u: { locked_until: string | Date | null }) => !!u.locked_until && new Date(u.locked_until).getTime() > Date.now();

  // Step 1: e-mail + password. Same answer for unknown e-mail and wrong password.
  app.post('/login', async (c) => {
    const body = loginSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    if (!(await hit(db, cfg.hashSecret, 'admin-login', c.get('clientKey'), 20, 15))) return c.json({ error: 'rate_limited' }, 429);
    const { rows } = await db.query<StaffRow & { password_hash: string; active: boolean; locked_until: string | null }>(
      `SELECT ${STAFF_COLS}, u.password_hash, u.active, u.locked_until FROM staff_users u WHERE u.email = $1`, [body.data.email]);
    const u = rows[0];
    if (!u || !u.active) {
      await dummyVerify(body.data.password);
      // The typed address is not recorded: it may be someone's mistyped personal address.
      await audit(deps, null, 'failed sign-in (unknown or inactive account)');
      // Unknown addresses "lock" after the same 5 tries as real accounts, so the answer never reveals who has an account.
      if (!(await hit(db, cfg.hashSecret, 'admin-login-unknown', body.data.email, 4, 15))) return c.json({ error: 'locked', minutes: 15 }, 423);
      return c.json({ error: 'wrong_credentials' }, 401);
    }
    if (lockedOut(u)) { await audit(deps, u, 'failed sign-in (account locked)', u.email); return c.json({ error: 'locked', minutes: 15 }, 423); }
    if (!(await verifySecret(u.password_hash, body.data.password))) {
      const { rows: after } = await db.query<{ failed_logins: number }>(
        'UPDATE staff_users SET failed_logins = failed_logins + 1 WHERE id = $1 RETURNING failed_logins', [u.id]);
      await audit(deps, u, 'failed sign-in (wrong password)', u.email);
      if (after[0]!.failed_logins >= 5) {
        await db.query(`UPDATE staff_users SET failed_logins = 0, locked_until = now() + interval '15 minutes' WHERE id = $1`, [u.id]);
        await audit(deps, u, 'account locked after 5 wrong passwords', u.email);
        return c.json({ error: 'locked', minutes: 15 }, 423);
      }
      return c.json({ error: 'wrong_credentials' }, 401);
    }
    await db.query('UPDATE staff_users SET failed_logins = 0, locked_until = NULL WHERE id = $1', [u.id]);
    const staff = toStaff(u);
    if (u.totp_enabled) { await startSession(c, deps, u.id, 'totp', 'password'); return c.json({ next: 'code' }); }
    // No authenticator yet: a session that can only reach /auth/* until enrolment is finished (requireStaff).
    await db.query('UPDATE staff_users SET last_login_at = now() WHERE id = $1', [u.id]);
    await startSession(c, deps, u.id, 'full', 'password');
    await audit(deps, u, cfg.staffTwoStepRequired ? 'signed in with password (two-step enrolment required)' : 'signed in');
    return c.json({ next: cfg.staffTwoStepRequired && !u.must_change_password ? 'enrol' : 'done', me: me(staff, cfg) });
  });

  /** Shared by the code and recovery-code steps: a wrong answer counts towards the 5-try lock. */
  const wrongSecondStep = async (c: Context, s: SessionRow, what: string) => {
    const { rows: after } = await db.query<{ failed_codes: number }>('UPDATE staff_users SET failed_codes = failed_codes + 1 WHERE id = $1 RETURNING failed_codes', [s.id]);
    await audit(deps, s, `failed sign-in (${what})`, s.email);
    if (after[0]!.failed_codes >= 5) {
      await db.query(`UPDATE staff_users SET failed_codes = 0, locked_until = now() + interval '15 minutes' WHERE id = $1`, [s.id]);
      await db.query('DELETE FROM staff_sessions WHERE token_hash = $1', [s.token_hash]);
      await audit(deps, s, 'account locked after 5 wrong codes', s.email);
      return c.json({ error: 'locked', minutes: 15 }, 423);
    }
    return c.json({ error: 'wrong_code' }, 401);
  };
  const finishSignIn = async (c: Context, s: SessionRow, via: Via, extra: Record<string, unknown> = {}) => {
    await db.query('DELETE FROM staff_sessions WHERE token_hash = $1', [s.token_hash]);
    await db.query('UPDATE staff_users SET last_login_at = now(), failed_codes = 0 WHERE id = $1', [s.id]);
    await startSession(c, deps, s.id, 'full', via);
    const staff = toStaff(s);
    await audit(deps, staff, via === 'recovery_code' ? 'signed in with a recovery code' : 'signed in', null, via === 'recovery_code' ? extra : undefined);
    return c.json({ next: 'done', me: me(staff, cfg, extra) });
  };

  // Step 2: the 6-digit code.
  app.post('/login/code', async (c) => {
    const body = codeSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    if (!(await hit(db, cfg.hashSecret, 'admin-code', c.get('clientKey'), 20, 15))) return c.json({ error: 'rate_limited' }, 429);
    const s = await sessionFor(c, deps);
    if (!s || s.stage !== 'totp') return c.json({ error: 'signed_out' }, 401);
    const { rows } = await db.query<{ totp_secret_enc: unknown; totp_key: TotpKey | null; totp_last_step: string | null; locked_until: string | null }>(
      'SELECT totp_secret_enc, totp_key, totp_last_step, locked_until FROM staff_users WHERE id = $1', [s.id]);
    const enc = toBuffer(rows[0]?.totp_secret_enc);
    if (!enc) return c.json({ error: 'signed_out' }, 401); // two-step was reset meanwhile: sign in again
    if (lockedOut(rows[0]!)) return c.json({ error: 'locked', minutes: 15 }, 423);
    const secret = openTotp(cfg, enc, rows[0]!.totp_key, s.id);
    const step = totpStep(secret, body.data.code);
    // A wrong code, or one already used (seen over a shoulder), counts towards the same 5-try lock as passwords.
    if (step === null || (rows[0]!.totp_last_step != null && step <= Number(rows[0]!.totp_last_step))) return wrongSecondStep(c, s, 'wrong two-step code');
    await db.query('UPDATE staff_users SET totp_last_step = $2 WHERE id = $1', [s.id, step]);
    // First use after STAFF_TOTP_KEYS was set (or after a key rotation): move the secret to the current staff key.
    if (needsRekey(cfg, enc, rows[0]!.totp_key)) {
      const sealed = sealTotp(cfg, secret, s.id);
      await db.query('UPDATE staff_users SET totp_secret_enc = $2, totp_key = $3 WHERE id = $1', [s.id, sealed.blob, sealed.key]);
    }
    return finishSignIn(c, s, 'code');
  });

  // Step 2, without the phone: a one-time recovery code.
  app.post('/login/recovery', async (c) => {
    const body = recoverySchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    if (!(await hit(db, cfg.hashSecret, 'admin-code', c.get('clientKey'), 20, 15))) return c.json({ error: 'rate_limited' }, 429);
    const s = await sessionFor(c, deps);
    if (!s || s.stage !== 'totp') return c.json({ error: 'signed_out' }, 401);
    const locked = (await db.query<{ locked_until: string | null }>('SELECT locked_until FROM staff_users WHERE id = $1', [s.id])).rows[0]!;
    if (lockedOut(locked)) return c.json({ error: 'locked', minutes: 15 }, 423);
    // Single use: the code is marked used in the same statement that finds it, so two requests cannot both use it.
    const used = await db.query('UPDATE staff_recovery_codes SET used_at = now() WHERE user_id = $1 AND code_hash = $2 AND used_at IS NULL RETURNING id',
      [s.id, recoveryHash(cfg, s.id, body.data.code)]);
    if (!used.rows.length) return wrongSecondStep(c, s, 'wrong recovery code');
    return finishSignIn(c, s, 'recovery_code', { recoveryCodesLeft: await recoveryLeft(db, s.id) });
  });

  app.post('/logout', async (c) => {
    const token = getCookie(c, COOKIE);
    if (token) {
      const { rows } = await db.query<{ user_id: string }>('DELETE FROM staff_sessions WHERE token_hash = $1 RETURNING user_id', [tokenHash(cfg, token)]);
      if (rows[0]) {
        const u = (await db.query<{ id: string; name: string }>('SELECT id, name FROM staff_users WHERE id = $1', [rows[0].user_id])).rows[0];
        if (u) await audit(deps, u, 'signed out');
      }
    }
    deleteCookie(c, COOKIE, { path: '/admin' });
    return c.json({ ok: true });
  });

  // Everything below needs a full session (enrolment and password change included).
  for (const p of ['/me', '/password', '/two-step/*', '/recovery-codes', '/sessions', '/sessions/*']) app.use(p, requireStaff(deps));

  app.get('/me', async (c) => {
    const s = c.get('staff');
    return c.json(me(s, cfg, { recoveryCodesLeft: s.totp_enabled ? await recoveryLeft(db, s.id) : 0 }));
  });

  app.post('/password', async (c) => {
    const body = pwSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'weak_password', min: MIN_PASSWORD }, 400);
    const s = c.get('staff');
    const { rows } = await db.query<{ password_hash: string }>('SELECT password_hash FROM staff_users WHERE id = $1', [s.id]);
    if (!(await verifySecret(rows[0]!.password_hash, body.data.current))) return c.json({ error: 'wrong_password' }, 400);
    if (body.data.current === body.data.next) return c.json({ error: 'same_password' }, 400);
    await db.query('UPDATE staff_users SET password_hash = $2, must_change_password = false WHERE id = $1', [s.id, await hashSecret(body.data.next)]);
    // Sign out every other device.
    const ended = await revokeSessions(db, s.id, sessionHashOf(c));
    await audit(deps, s, 'changed own password', null, { sessionsEnded: ended });
    return c.json({ ok: true, sessionsEnded: ended, mustEnrol: cfg.staffTwoStepRequired && !s.totp_enabled });
  });

  // Two-step sign-in: setup returns a secret to scan, enable confirms with a first code and returns the recovery codes.
  app.post('/two-step/setup', async (c) => {
    const s = c.get('staff');
    if (s.must_change_password) return c.json({ error: 'password_change_required' }, 403);
    if (s.totp_enabled) return c.json({ error: 'already_on' }, 400);
    const secret = newTotpSecret();
    const sealed = sealTotp(cfg, secret, s.id);
    await db.query('UPDATE staff_users SET totp_secret_enc = $2, totp_key = $3, totp_last_step = NULL WHERE id = $1', [s.id, sealed.blob, sealed.key]);
    return c.json({ secret, url: otpauthUrl(secret, s.email) });
  });

  app.post('/two-step/enable', async (c) => {
    const body = codeSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const s = c.get('staff');
    if (s.totp_enabled) return c.json({ error: 'already_on' }, 400);
    const { rows } = await db.query<{ totp_secret_enc: unknown; totp_key: TotpKey | null }>('SELECT totp_secret_enc, totp_key FROM staff_users WHERE id = $1', [s.id]);
    const blob = toBuffer(rows[0]?.totp_secret_enc);
    if (!blob) return c.json({ error: 'setup_first' }, 400);
    const step = totpStep(openTotp(cfg, blob, rows[0]!.totp_key, s.id), body.data.code);
    if (step === null) return c.json({ error: 'wrong_code' }, 400);
    // The code that switches two-step sign-in on is used up like any other: it cannot be replayed at the next sign-in.
    await db.query('UPDATE staff_users SET totp_enabled = true, totp_enabled_at = now(), totp_last_step = $2, failed_codes = 0 WHERE id = $1', [s.id, step]);
    const recoveryCodes = await newRecoveryCodes(db, cfg, s.id);
    // This session has now proved the second factor too.
    await db.query(`UPDATE staff_sessions SET signed_in_with = 'code' WHERE token_hash = $1`, [sessionHashOf(c)]);
    // Sessions opened elsewhere with the password alone would otherwise gain full access now: end them.
    const ended = await revokeSessions(db, s.id, sessionHashOf(c));
    await audit(deps, s, 'turned on two-step sign-in', null, { recoveryCodes: RECOVERY_CODES, sessionsEnded: ended });
    return c.json({ ok: true, recoveryCodes });
  });

  app.post('/two-step/disable', async (c) => {
    // Mandatory for every staff account: there is no way to switch it off (an admin can only reset it).
    if (cfg.staffTwoStepRequired) return c.json({ error: 'two_step_required' }, 400);
    const body = passwordOnly.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const s = c.get('staff');
    const { rows } = await db.query<{ password_hash: string }>('SELECT password_hash FROM staff_users WHERE id = $1', [s.id]);
    if (!(await verifySecret(rows[0]!.password_hash, body.data.password))) return c.json({ error: 'wrong_password' }, 400);
    await db.query('UPDATE staff_users SET totp_enabled = false, totp_secret_enc = NULL, totp_key = NULL, totp_last_step = NULL, failed_codes = 0 WHERE id = $1', [s.id]);
    await db.query('DELETE FROM staff_recovery_codes WHERE user_id = $1', [s.id]);
    await audit(deps, s, 'turned off two-step sign-in');
    return c.json({ ok: true });
  });

  // New recovery codes (the old ones stop working). Needs the password.
  app.post('/recovery-codes', async (c) => {
    const body = passwordOnly.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const s = c.get('staff');
    if (!s.totp_enabled) return c.json({ error: 'setup_first' }, 400);
    const { rows } = await db.query<{ password_hash: string }>('SELECT password_hash FROM staff_users WHERE id = $1', [s.id]);
    if (!(await verifySecret(rows[0]!.password_hash, body.data.password))) return c.json({ error: 'wrong_password' }, 400);
    const recoveryCodes = await newRecoveryCodes(db, cfg, s.id);
    await audit(deps, s, 'created new recovery codes', null, { recoveryCodes: RECOVERY_CODES });
    return c.json({ recoveryCodes });
  });

  // Own sessions: list, end one, end all others.
  app.get('/sessions', async (c) => c.json({ items: await listSessions(db, c.get('staff').id, sessionHashOf(c)) }));
  app.post('/sessions/revoke-others', async (c) => {
    const s = c.get('staff');
    const ended = await revokeSessions(db, s.id, sessionHashOf(c));
    await audit(deps, s, 'signed out all other own sessions', null, { sessionsEnded: ended });
    return c.json({ ok: true, ended });
  });
  app.post('/sessions/:id/revoke', async (c) => {
    const id = c.req.param('id');
    if (!/^[0-9a-f-]{36}$/.test(id)) return c.json({ error: 'not_found' }, 404);
    const s = c.get('staff');
    const { rows } = await db.query<{ token_hash: string; device: string | null }>('DELETE FROM staff_sessions WHERE id = $1 AND user_id = $2 RETURNING token_hash, device', [id, s.id]);
    if (!rows[0]) return c.json({ error: 'not_found' }, 404);
    await audit(deps, s, 'signed out one own session', rows[0].device ?? null);
    return c.json({ ok: true, current: rows[0].token_hash === sessionHashOf(c) });
  });

  return app;
}
