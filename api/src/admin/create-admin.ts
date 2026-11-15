// Creates (or resets) an admin account from the command line — the way to get the very first login.
//   npm run admin:create -- you@example.org "Your Name"
// Prints a temporary password once. It must be changed at first sign-in.
import crypto from 'node:crypto';
import { loadConfig } from '../config.js';
import { pgDb } from '../db.js';
import { migrate } from '../migrate.js';
import { hashSecret } from '../crypto.js';

const [email, ...nameParts] = process.argv.slice(2);
const name = nameParts.join(' ').trim();
if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !name) {
  console.error('Usage: npm run admin:create -- you@example.org "Your Name"');
  process.exit(1);
}
const a = 'abcdefghjkmnpqrstuvwxyz23456789';
const password = Array.from({ length: 4 }, () => Array.from(crypto.randomBytes(4), (b) => a[b % a.length]).join('')).join('-');
const cfg = loadConfig();
const db = cfg.databaseUrl.startsWith('pglite') ? await (await import('../db-pglite.js')).pgliteDb(cfg.databaseUrl) : pgDb(cfg.databaseUrl);
await migrate(db);
await db.query(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,'admin',$3,true)
  ON CONFLICT (email) DO UPDATE SET role = 'admin', active = true, password_hash = EXCLUDED.password_hash, must_change_password = true,
    failed_logins = 0, locked_until = NULL`, [email.toLowerCase(), name, await hashSecret(password)]);
await db.query(`INSERT INTO admin_audit (actor_name, action, target) VALUES ('command line', 'created or reset an admin account', $1)`, [email.toLowerCase()]);
console.log(`\nAdmin account ready: ${email.toLowerCase()}\nTemporary password: ${password}\nSign in at /admin and choose a new password.\n`);
await db.close();
