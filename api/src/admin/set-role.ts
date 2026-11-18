// CLI: npm run admin:role -- you@example.org super_admin
// Gives an EXISTING staff account a role (super_admin, admin, analyst, editor, researcher, advisor, reviewer: the seven
// roles of admin/permissions.ts, M6.6) and signs it out everywhere,
// so the new rights apply from the next sign-in. This is how the owner's account becomes the Super Administrator: the
// panel lets only a super admin grant that role, so the first one is promoted here, on the server.
// Recorded in the activity log as "command line".
import { loadConfig } from '../config.js';
import { openDb } from '../open-db.js';
import { migrate } from '../migrate.js';
import { ROLES } from './auth.js';

const [email, role] = process.argv.slice(2);
if (!email || !role || !(ROLES as readonly string[]).includes(role)) {
  console.error(`Usage: npm run admin:role -- you@example.org <${ROLES.join('|')}>`);
  process.exit(1);
}
const cfg = loadConfig();
const db = await openDb(cfg.databaseUrl);
await migrate(db);
const addr = email.toLowerCase();
const before = (await db.query<{ id: string; role: string; active: boolean }>('SELECT id, role, active FROM staff_users WHERE email = $1', [addr])).rows[0];
if (!before) { console.error(`No staff account with the address ${addr}. Create it first: npm run admin:create -- ${addr} "Name"`); await db.close(); process.exit(1); }
if (['super_admin', 'admin'].includes(before.role) && !['super_admin', 'admin'].includes(role)) {
  const others = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM staff_users WHERE role IN ('admin','super_admin') AND active AND id <> $1`, [before.id])).rows[0]!.n;
  if (!others) { console.error('This is the last active admin: the panel always needs one. Nothing changed.'); await db.close(); process.exit(1); }
}
if (before.role === 'super_admin' && role !== 'super_admin' && before.active) {
  const others = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM staff_users WHERE role = 'super_admin' AND active AND id <> $1`, [before.id])).rows[0]!.n;
  if (!others) { console.error('This is the last active Super Administrator: only a Super Administrator assigns roles. Nothing changed.'); await db.close(); process.exit(1); }
}
await db.query('UPDATE staff_users SET role = $2 WHERE id = $1', [before.id, role]);
const ended = (await db.query('DELETE FROM staff_sessions WHERE user_id = $1 RETURNING id', [before.id])).rows.length;
await db.query(`INSERT INTO admin_audit (actor_name, action, target, detail) VALUES ('command line', $1, $2, $3::jsonb)`,
  [`changed the role of a team member to ${role}`, addr, JSON.stringify({ previousRole: before.role, role, sessionsEnded: ended })]);
console.log(`\n${addr}: ${before.role} → ${role}. Signed out of ${ended} session(s); the new role applies at the next sign-in.${before.active ? '' : '\nNote: this account is deactivated.'}\n`);
await db.close();
