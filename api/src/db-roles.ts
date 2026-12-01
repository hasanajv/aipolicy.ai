// A separate, least-privilege database role for the running application (OPERATIONS.md §5.4, security-and-governance.md §3).
//
// Two connections, two roles:
//   MIGRATION_DATABASE_URL  the OWNER of the tables (on Supabase: the "postgres" user). Used only to apply migrations
//                           (migrate.ts) and for the nightly backup. Never used to serve a request.
//   DATABASE_URL            the RUNTIME role (default name "aipolicy_app") the API, the worker and the command-line tools
//                           connect as. It may read and write rows of the application's tables (SELECT, INSERT, UPDATE,
//                           DELETE) and use their sequences and functions. It owns nothing, so it cannot create, alter or
//                           drop a table, an index, a trigger or a function, cannot switch a trigger off, and cannot
//                           TRUNCATE. On the append-only tables (activity log, configuration history, review decisions …)
//                           it may only read and add rows. On schema_migrations it may only read.
// Without MIGRATION_DATABASE_URL everything runs as one role, as before (local development, tests, older servers).
//
// After every migration run the grants are brought up to date in the same transaction (grantRuntimeRole), so a table a
// new migration creates is usable by the runtime role from the first request. Idempotent.
//
// Row-level security: on Supabase every table has RLS switched on with no policy (migrate.ts lockPublicApi), which
// would hide every row from a non-owner. The runtime role therefore gets one policy per table that lets IT (and only it)
// see and write all rows; the "anon" and "authenticated" roles of Supabase's automatic web API still see nothing.
//
// What still works for the runtime role and why: temporary tables (search-sync, evidence-sync; TEMPORARY is a database
// privilege PUBLIC has by default, they vanish with the session), advisory locks, and ANALYZE: on PostgreSQL 17 it is
// granted MAINTAIN; on older servers ANALYZE of a table the role does not own is skipped with a warning, never an error.
//
// PGlite (tests, local development) has a single user: nothing here is called there.
import type { Db } from './db.js';

/** Tables whose rows are never changed or deleted (each also has a refusing trigger): the runtime role gets SELECT, INSERT only. */
export const APPEND_ONLY_TABLES = ['admin_audit', 'cfg_history', 'rev_decisions', 'gov_indicator_approvals', 'rel_decisions', 'algo_canonical_history', 'ds_snapshots', 'ai_task_history', 'search_synonym_history',
  // Commerce history (aipolicy 2.0 Phase 6, docs/COMMERCE.md; each also has the aip_commerce_append_only trigger).
  'subscription_events', 'commerce_product_events', 'commerce_settings_history', 'commerce_deal_events', 'commerce_notes',
  'commerce_licence_events', 'commerce_invoice_events', 'commerce_refunds', 'commerce_revenue_snapshots'];
/** Tables the runtime role may only read. */
export const READ_ONLY_TABLES = ['schema_migrations'];
const ROLE_NAME = /^[a-z_][a-z0-9_]{0,62}$/;
const POLICY = 'aip_runtime_access';

const ident = (s: string) => `"${s.replace(/"/g, '""')}"`;

/** The role name in a connection address: Supabase's pooler spells it "<role>.<project ref>". */
export function roleOfUrl(url: string | undefined): string | null {
  if (!url || url.startsWith('pglite')) return null;
  try {
    const u = decodeURIComponent(new URL(url).username);
    const role = u.includes('.') ? u.slice(0, u.indexOf('.')) : u;
    return role || null;
  } catch { return null; }
}

/** The runtime role a migration run must grant to, or null for one-role mode (no MIGRATION_DATABASE_URL). */
export function runtimeRoleFromEnv(env: NodeJS.ProcessEnv = process.env): string | null {
  if (!env.MIGRATION_DATABASE_URL?.trim()) return null;
  const role = env.DATABASE_APP_ROLE?.trim() || roleOfUrl(env.DATABASE_URL);
  if (!role || !ROLE_NAME.test(role)) throw new Error('DATABASE_APP_ROLE (or the user of DATABASE_URL) must be a plain role name (lower-case letters, digits, _)');
  if (role === roleOfUrl(env.MIGRATION_DATABASE_URL)) throw new Error('DATABASE_URL and MIGRATION_DATABASE_URL use the same database user: the runtime role must be a different, unprivileged role');
  return role;
}

/** Creates the runtime role if it does not exist, or resets its password (and its safe attributes) if it does. Owner only. */
export async function ensureRuntimeRole(owner: Db, role: string, password: string): Promise<'created' | 'updated'> {
  if (!ROLE_NAME.test(role)) throw new Error('bad role name');
  if (password.length < 16) throw new Error('the runtime role password must have at least 16 characters');
  const exists = (await owner.query(`SELECT 1 FROM pg_roles WHERE rolname = $1`, [role])).rows.length > 0;
  const sql = (await owner.query<{ s: string }>(`SELECT format(${exists ? `'ALTER ROLE %I WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD %L'` : `'CREATE ROLE %I WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD %L'`}, $1::text, $2::text) AS s`, [role, password])).rows[0]!.s;
  await owner.exec(sql);
  return exists ? 'updated' : 'created';
}

/**
 * Grants the runtime role exactly what the application needs on every table, sequence and function the current user
 * owns in the public schema, and nothing more. Runs as the owner after the migrations (migrate.ts). Returns counts.
 */
export async function grantRuntimeRole(owner: Db, role: string): Promise<{ tables: number; policies: number }> {
  if (!ROLE_NAME.test(role)) throw new Error('bad role name');
  const me = (await owner.query<{ u: string }>(`SELECT current_user AS u`)).rows[0]!.u;
  if (me === role) throw new Error('the runtime role is the owner: set MIGRATION_DATABASE_URL to the owner and DATABASE_URL to the runtime role');
  if (!(await owner.query(`SELECT 1 FROM pg_roles WHERE rolname = $1`, [role])).rows.length)
    throw new Error(`the runtime role ${role} does not exist: create it once with "node dist/db-roles-cli.js setup" (deploy/setup.sh does this)`);
  const r = ident(role);
  const tables = (await owner.query<{ t: string; kind: string; rls: boolean; pol: boolean }>(`SELECT c.relname AS t, c.relkind::text AS kind, c.relrowsecurity AS rls,
      EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid AND p.polname = $1) AS pol
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm') AND pg_get_userbyid(c.relowner) = current_user ORDER BY 1`, [POLICY])).rows;
  await owner.exec(`GRANT USAGE ON SCHEMA public TO ${r}`);
  const pg17 = Number((await owner.query<{ v: string }>(`SHOW server_version_num`)).rows[0]!.v) >= 170000 ? ', MAINTAIN' : '';
  let policies = 0;
  for (const { t, kind, rls, pol } of tables) {
    const q = `public.${ident(t)}`;
    // Start from nothing on every run, so a privilege granted by hand or by an older version does not linger.
    await owner.exec(`REVOKE ALL ON ${q} FROM ${r}`);
    // Views are read (the automation and health views); a materialised view is read and refreshed.
    const priv = kind === 'v' ? 'SELECT' : kind === 'm' ? `SELECT${pg17}` : READ_ONLY_TABLES.includes(t) ? 'SELECT'
      : APPEND_ONLY_TABLES.includes(t) ? 'SELECT, INSERT' : `SELECT, INSERT, UPDATE, DELETE${pg17}`;
    await owner.exec(`GRANT ${priv} ON ${q} TO ${r}`);
    if (rls && !pol) { await owner.exec(`CREATE POLICY ${POLICY} ON ${q} FOR ALL TO ${r} USING (true) WITH CHECK (true)`); policies++; }
  }
  // The activity log's chain head is moved forward by the insert trigger, which runs with the inserting role's rights.
  if (tables.some((t) => t.t === 'audit_chain_head')) await owner.exec(`GRANT SELECT, UPDATE ON public.audit_chain_head TO ${r}`);
  await owner.exec(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${r}`);
  await owner.exec(`GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO ${r}`);
  // No object may be created in the schema (PostgreSQL before 15 let everyone create in "public").
  if ((await owner.query<{ c: boolean }>(`SELECT has_schema_privilege($1, 'public', 'CREATE') AS c`, [role])).rows[0]!.c) {
    await owner.exec(`REVOKE CREATE ON SCHEMA public FROM ${r}`);
    await owner.exec(`REVOKE CREATE ON SCHEMA public FROM PUBLIC`).catch(() => {});
  }
  return { tables: tables.length, policies };
}

export interface RoleCheck { check: string; ok: boolean; detail?: string }
/** Read-only check of the runtime role (db-roles-cli.js check): what it can and cannot do. Owner connection. */
export async function checkRuntimeRole(owner: Db, role: string): Promise<RoleCheck[]> {
  const out: RoleCheck[] = [];
  const a = (await owner.query<any>(`SELECT rolsuper, rolcreatedb, rolcreaterole, rolreplication, rolbypassrls, rolcanlogin FROM pg_roles WHERE rolname = $1`, [role])).rows[0];
  if (!a) return [{ check: 'role exists', ok: false }];
  out.push({ check: 'role exists and can log in', ok: !!a.rolcanlogin });
  out.push({ check: 'not a superuser, cannot create roles or databases, no replication', ok: !a.rolsuper && !a.rolcreatedb && !a.rolcreaterole && !a.rolreplication });
  const owned = (await owner.query<{ n: number }>(`SELECT count(*)::int AS n FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND pg_get_userbyid(c.relowner) = $1`, [role])).rows[0]!.n;
  out.push({ check: 'owns no table, index, sequence or view', ok: owned === 0, detail: owned ? `${owned} owned` : undefined });
  const c = (await owner.query<{ s: boolean; d: boolean }>(`SELECT has_schema_privilege($1, 'public', 'CREATE') AS s, has_database_privilege($1, current_database(), 'CREATE') AS d`, [role])).rows[0]!;
  out.push({ check: 'cannot create objects in the schema or new schemas', ok: !c.s && !c.d });
  const missing = (await owner.query<{ t: string }>(`SELECT c.relname AS t FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND pg_get_userbyid(c.relowner) = current_user AND NOT has_table_privilege($1, c.oid, 'SELECT') ORDER BY 1`, [role])).rows.map((r) => r.t);
  out.push({ check: 'can read every application table', ok: !missing.length, detail: missing.length ? missing.slice(0, 10).join(', ') : undefined });
  const extra = (await owner.query<{ t: string }>(`SELECT c.relname AS t FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND (has_table_privilege($1, c.oid, 'TRUNCATE') OR has_table_privilege($1, c.oid, 'TRIGGER') OR has_table_privilege($1, c.oid, 'REFERENCES')) ORDER BY 1`, [role])).rows.map((r) => r.t);
  out.push({ check: 'no TRUNCATE, TRIGGER or REFERENCES privilege', ok: !extra.length, detail: extra.length ? extra.slice(0, 10).join(', ') : undefined });
  const appendOnly = (await owner.query<{ t: string }>(`SELECT c.relname AS t FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = ANY($2::text[]) AND (has_table_privilege($1, c.oid, 'UPDATE') OR has_table_privilege($1, c.oid, 'DELETE'))`, [role, [...APPEND_ONLY_TABLES, ...READ_ONLY_TABLES]])).rows.map((r) => r.t);
  out.push({ check: 'cannot change or delete rows of the append-only tables and schema_migrations', ok: !appendOnly.length, detail: appendOnly.length ? appendOnly.join(', ') : undefined });
  return out;
}
