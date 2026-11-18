// CLI: npm run admin:create -- you@example.org "Your Name" [--role super_admin|admin] [--reset-two-step]
// Creates an account, or resets an existing one (new temporary password, unlocked, signed out everywhere).
// Prints a temporary password once. It must be changed at first sign-in, and then an authenticator app must be
// enrolled (two-step sign-in is mandatory for every staff account).
//   --role            the role to give (default admin; an existing super admin stays super admin unless --role says otherwise)
//   --reset-two-step  also removes the enrolled authenticator and the recovery codes (lost phone and no recovery code)
// Nothing here is stored except what the panel stores; the command line is recorded in the activity log.
import crypto from 'node:crypto';
import { loadConfig } from '../config.js';
import { openDb } from '../open-db.js';
import { migrate } from '../migrate.js';
import { hashSecret } from '../crypto.js';

const args = process.argv.slice(2);
const flag = (name: string) => { const i = args.indexOf(name); if (i < 0) return undefined; const v = args[i + 1]; args.splice(i, v && !v.startsWith('--') ? 2 : 1); return v && !v.startsWith('--') ? v : ''; };
const role = flag('--role');
const resetTwoStep = flag('--reset-two-step') !== undefined;
const [email, ...nameParts] = args;
const name = nameParts.join(' ').trim();
if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !name || (role !== undefined && !['super_admin', 'admin'].includes(role))) {
  console.error('Usage: npm run admin:create -- you@example.org "Your Name" [--role super_admin|admin] [--reset-two-step]');
  process.exit(1);
}
const a = 'abcdefghjkmnpqrstuvwxyz23456789';
const password = Array.from({ length: 4 }, () => Array.from(crypto.randomBytes(4), (b) => a[b % a.length]).join('')).join('-');
const cfg = loadConfig();
const db = await openDb(cfg.databaseUrl);
await migrate(db);
const addr = email.toLowerCase();
const { rows } = await db.query<{ id: string; role: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$4,$3,true)
  ON CONFLICT (email) DO UPDATE SET role = CASE WHEN $5::text IS NOT NULL THEN $5::text WHEN staff_users.role = 'super_admin' THEN 'super_admin' ELSE 'admin' END,
    active = true, password_hash = EXCLUDED.password_hash, must_change_password = true, failed_logins = 0, failed_codes = 0, locked_until = NULL
  RETURNING id, role`, [addr, name, await hashSecret(password), role ?? 'admin', role ?? null]);
const id = rows[0]!.id;
await db.query('DELETE FROM staff_sessions WHERE user_id = $1', [id]);
if (resetTwoStep) {
  await db.query('UPDATE staff_users SET totp_enabled = false, totp_secret_enc = NULL, totp_key = NULL, totp_last_step = NULL WHERE id = $1', [id]);
  await db.query('DELETE FROM staff_recovery_codes WHERE user_id = $1', [id]);
}
await db.query(`INSERT INTO admin_audit (actor_name, action, target, detail) VALUES ('command line', 'created or reset an admin account', $1, $2::jsonb)`,
  [addr, JSON.stringify({ role: rows[0]!.role, resetTwoStep })]);
console.log(`\nAccount ready: ${addr} (${rows[0]!.role})\nTemporary password: ${password}\nSign in at /admin, choose a new password, then set up two-step sign-in with an authenticator app.\n`);
await db.close();
