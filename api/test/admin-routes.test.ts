// M1.1 — inventory of every admin route with its guard, and a role sweep.
//
// The admin API is enumerated from the composed application itself (Hono's route table), so a new route is seen
// automatically. Every route must match one row of INVENTORY below, which states the guard it must have; a route
// without a row fails the first test ("new admin route without an auth/role assertion"). The sweep then proves the
// guard on the running app: signed out → 401 for every route; signed in with a role outside the route's area → 403.
// Allowed roles are not called (no side effects); their behaviour is covered by each module's own tests.
import crypto from 'node:crypto';
import { describe, it, expect, beforeAll } from 'vitest';
import { setup } from './helpers.js';
import { hmac } from '../src/crypto.js';
import { AREAS, type Role } from '../src/admin/auth.js';

type Guard = keyof typeof AREAS | 'public' | 'session';
/** Path (below /admin/api) → guard. The first matching row wins. */
const INVENTORY: [RegExp, Guard][] = [
  [/^\/auth\/(login|login\/code|login\/recovery|logout)$/, 'public'],   // signing in (password, code, recovery code) and out
  [/^\/auth\//, 'session'],                             // own account (password, two-step, recovery codes, own sessions): any signed-in staff member
  [/^\/(dashboard|meta)$/, 'dashboard'],
  [/^\/experiments(\/|$)/, 'experiments'],
  [/^\/intel\/law-review(\/|$)/, 'hub'],              // M2.6 primary-source review (editors, admins, super admins; reopen: admins, checked inside)
  [/^\/intel(\/|$)/, 'hub'],                            // Law & Standards, verification, monthly run, Algorithm Register
  [/^\/incidents(\/|$)/, 'reports'],                    // Incident Map: same people as Bias Reports
  [/^\/(reports|reports\.xlsx|inbox|assignees)(\/|$)/, 'reports'],
  [/^\/engagements(\/|$)/, 'advisory'],
  [/^\/firewall(\/|$)/, 'firewall'],
  [/^\/automation(\/|$)/, 'automation'],
  [/^\/jobs(\/|$)/, 'jobs'],                            // M4.2 automation control centre (controls: admins, checked inside)
  [/^\/audience$/, 'audience'],
  [/^\/news(\/|$)/, 'news'],
  [/^\/(newsletter|subscribers|subscribers\.csv)(\/|$)/, 'newsletter'],
  [/^\/research(\/|$)/, 'research'],
  [/^\/enquiries(\/|$)/, 'enquiries'],
  [/^\/team(\/|$)/, 'team'],
  [/^\/activity(\/|$)/, 'activity'],                  // the log and its chain status / verification (M1.13)
  [/^\/security\//, 'security'],                       // Super Administrator only (M1.3): all sessions, sign everyone out, anchor the chain
  [/^\/datasets(\/|$)/, 'datasets'],                    // M1.4 dataset metadata registry
  [/^\/sources(\/|$)/, 'sources'],                      // M1.5/M1.6 central source registry
  [/^\/entities(\/|$)/, 'sources'],                     // M1.7 canonical entities (evidence-core area)
  [/^\/evidence(\/|$)/, 'sources'],                     // M1.8 documents, passages and claims (evidence-core area)
  [/^\/review(\/|$)/, 'dashboard'],                    // M1.12 unified review tasks: any staff member; tasks filtered by the person's areas
  [/^\/observatories(\/|$)/, 'observatories'],        // M3.0 observatory workspaces (prepare/collect: admins, checked inside)
];
const ROLES: Role[] = ['super_admin', 'admin', 'analyst', 'editor', 'advisor'];
const UUID = '00000000-0000-4000-8000-000000000000';

/** A concrete address for a route pattern: `:id` → a uuid, `:x{a|b}` → its first choice, `*` → a segment. */
const concrete = (p: string) => p
  .replace(/:[A-Za-z]+\{([a-z-]+)(\|[^}]*)?\}/g, '$1')
  .replace(/:[A-Za-z]+\{[^}]*\}/g, '1')
  .replace(/:[A-Za-z]+/g, UUID)
  .replace(/\*/g, 'x');

type Ctx = Awaited<ReturnType<typeof setup>>;
let ctx: Ctx;
let routes: { method: string; path: string }[];
const cookies: Partial<Record<Role, string>> = {};

beforeAll(async () => {
  ctx = await setup();
  const seen = new Set<string>();
  routes = [];
  for (const r of (ctx.app as unknown as { routes: { method: string; path: string }[] }).routes) {
    if (r.method === 'ALL' || !r.path.startsWith('/admin/api/')) continue;
    const key = `${r.method} ${r.path}`;
    if (!seen.has(key)) { seen.add(key); routes.push({ method: r.method, path: r.path.slice('/admin/api'.length) }); }
  }
  // One signed-in session per role, written directly (the sign-in flow itself is tested in admin.test.ts).
  for (const role of ROLES) {
    const id = (await ctx.db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,'x',false) RETURNING id`,
      [`${role}@sweep.test`, `Sweep ${role}`, role])).rows[0]!.id;
    const token = crypto.randomBytes(24).toString('base64url');
    await ctx.db.query(`INSERT INTO staff_sessions (token_hash, user_id, stage, expires_at) VALUES ($1,$2,'full', now() + interval '1 hour')`,
      [hmac(ctx.cfg.hashSecret, `staff-session|${token}`), id]);
    cookies[role] = `aip_admin=${token}`;
  }
});

const guardOf = (path: string) => INVENTORY.find(([re]) => re.test(path))?.[1];
const send = (method: string, path: string, cookie?: string) => ctx.app.request('/admin/api' + concrete(path), {
  method, headers: { 'content-type': 'application/json', 'x-admin-request': '1', ...(cookie ? { cookie } : {}) },
  body: method === 'GET' || method === 'HEAD' ? undefined : '{}',
});

describe('admin route inventory', () => {
  it('every admin route has a declared guard (add new routes to INVENTORY with their area)', () => {
    const missing = routes.filter((r) => !guardOf(r.path)).map((r) => `${r.method} ${r.path}`);
    expect(missing).toEqual([]);
    expect(routes.length).toBeGreaterThan(300);
  });

  it('every inventory row still matches a route (no stale rows)', () => {
    const unused = INVENTORY.filter(([re]) => !routes.some((r) => re.test(r.path))).map(([re]) => String(re));
    expect(unused).toEqual([]);
  });

  it('signed out: every route except sign-in answers 401', async () => {
    const open: string[] = [];
    for (const r of routes) {
      if (guardOf(r.path) === 'public') continue;
      const res = await send(r.method, r.path);
      if (res.status !== 401) open.push(`${r.method} ${r.path} → ${res.status}`);
    }
    expect(open).toEqual([]);
  });

  it('signed in: a role outside the route\'s area gets 403 on every route', async () => {
    // Control: every sweep session is a valid, full session (a 403 below must come from the area guard).
    for (const role of ROLES) expect((await send('GET', '/dashboard', cookies[role])).status).toBe(200);
    const leaks: string[] = [];
    let checked = 0;
    for (const r of routes) {
      const g = guardOf(r.path)!;
      if (g === 'public' || g === 'session') continue;
      for (const role of ROLES) {
        if ((AREAS[g] as readonly Role[]).includes(role)) continue;
        const res = await send(r.method, r.path, cookies[role]);
        checked++;
        if (res.status !== 403) leaks.push(`${role}: ${r.method} ${r.path} → ${res.status}`);
      }
    }
    expect(leaks).toEqual([]);
    expect(checked).toBeGreaterThan(500);
  });

  it('two-step sign-in is mandatory: a session without an authenticator reaches nothing but its own account (M1.3)', async () => {
    const req = await setup({ STAFF_TWO_STEP_REQUIRED: '1' });
    const id = (await req.db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ('nofa@sweep.test','No two-step','super_admin','x',false) RETURNING id`)).rows[0]!.id;
    const token = crypto.randomBytes(24).toString('base64url');
    await req.db.query(`INSERT INTO staff_sessions (token_hash, user_id, stage, expires_at) VALUES ($1,$2,'full', now() + interval '1 hour')`, [hmac(req.cfg.hashSecret, `staff-session|${token}`), id]);
    const open: string[] = [];
    let checked = 0;
    for (const r of routes) {
      const g = guardOf(r.path)!;
      if (g === 'public' || g === 'session') continue;
      const res = await req.app.request('/admin/api' + concrete(r.path), { method: r.method, headers: { 'content-type': 'application/json', 'x-admin-request': '1', cookie: `aip_admin=${token}` },
        body: r.method === 'GET' || r.method === 'HEAD' ? undefined : '{}' });
      checked++;
      if (res.status !== 403 || (await res.json() as { error: string }).error !== 'two_step_required') open.push(`${r.method} ${r.path} → ${res.status}`);
    }
    expect(open).toEqual([]);
    expect(checked).toBeGreaterThan(300);
    // Its own account still answers (that is where enrolment happens).
    expect((await req.app.request('/admin/api/auth/me', { headers: { cookie: `aip_admin=${token}` } })).status).toBe(200);
  });
});
