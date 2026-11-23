import { openDb } from './open-db.js';
import { migrate } from './migrate.js';
import { checkRuntimeRole, ensureRuntimeRole, runtimeRoleFromEnv } from './db-roles.js';

// CLI of db-roles.ts (deploy/setup.sh, deploy/update.sh; in the api container: node dist/db-roles-cli.js setup|check;
// locally npm run db:runtime-role -- setup|check). A file of its own: migrate.ts imports db-roles.ts, so the command
// cannot live there (a module that imports itself through migrate.ts would wait for itself).
//   setup  as the owner (MIGRATION_DATABASE_URL): create the runtime role named by DATABASE_APP_ROLE / the user of
//          DATABASE_URL with the password in DATABASE_URL (or reset it), apply the migrations with the grants, then
//          connect as the runtime role to prove it can read and cannot create a table. Prints no address or password.
//   check  read-only: the privilege checks above, and the same connection test.
{
  const cmd = process.argv[2];
  const role = runtimeRoleFromEnv();
  if (!role || !process.env.DATABASE_URL) { console.error('MIGRATION_DATABASE_URL (owner) and DATABASE_URL (runtime role) must both be set.'); process.exit(2); }
  const owner = await openDb(process.env.MIGRATION_DATABASE_URL!);
  let code = 0;
  try {
    if (cmd === 'setup') {
      const pw = decodeURIComponent(new URL(process.env.DATABASE_URL).password);
      console.log(`Runtime role ${role}: ${await ensureRuntimeRole(owner, role, pw)}.`);
      const applied = await migrate(owner);   // MIGRATION_DATABASE_URL is set: migrations run as the owner and end with the grants
      console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Database is up to date; grants refreshed.');
    } else if (cmd !== 'check') { console.error('usage: db-roles-cli.js setup|check'); process.exit(2); }
    const checks = await checkRuntimeRole(owner, role);
    const app = await openDb(process.env.DATABASE_URL);
    try {
      await app.query(`SELECT count(*) FROM schema_migrations`);
      checks.push({ check: 'connects as the runtime role and reads', ok: true });
      let refused = false;
      try { await app.exec(`CREATE TABLE aip_runtime_probe (x int)`); await app.exec(`DROP TABLE aip_runtime_probe`); } catch { refused = true; }
      checks.push({ check: 'a CREATE TABLE as the runtime role is refused', ok: refused });
    } catch (e) { checks.push({ check: 'connects as the runtime role and reads', ok: false, detail: (e as Error).message.replace(/postgres(ql)?:\/\/\S+/g, '[address]').slice(0, 200) }); }
    finally { await app.close(); }
    for (const c of checks) console.log(`${c.ok ? 'ok  ' : 'FAIL'}  ${c.check}${c.detail ? ` (${c.detail})` : ''}`);
    if (checks.some((c) => !c.ok)) code = 1;
  } catch (e) { console.error((e as Error).message.replace(/postgres(ql)?:\/\/\S+/g, '[address]')); code = 1; }
  finally { await owner.close(); }
  process.exit(code);
}
