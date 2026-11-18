// M1.1 / M6.6 — inventory of every admin route with its capability, and a role × route sweep.
//
// The admin API is enumerated from the composed application itself (Hono's route table), so a new route is seen
// automatically. Every route must match one row of the CENTRAL route table (ROUTE_CAPABILITIES in
// src/admin/permissions.ts), which states the capability it needs (read for GET/HEAD, write for the rest); a route
// without a row fails the first test (and is refused for everyone at run time). The sweep then proves the guard on the
// running app for all seven roles: signed out → 401 for every route; a role without the route's capability → 403.
// Denied calls have no side effects; allowed write calls are not made (their behaviour is covered by each module's own
// tests). Allowed GET routes without parameters are called once per role and must not answer 403 (a module guard
// stricter than the matrix would show up here).
import crypto from 'node:crypto';
import { describe, it, expect, beforeAll } from 'vitest';
import { setup } from './helpers.js';
import { hmac } from '../src/crypto.js';
import { ROUTE_CAPABILITIES, ROLES, capabilityFor, can, type Role } from '../src/admin/permissions.js';

const ROUTE_ROWS = ROUTE_CAPABILITIES;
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

const guardOf = (path: string) => ROUTE_ROWS.find(([re]) => re.test(path))?.[1];
const kindOf = (method: string, path: string) => capabilityFor(method, path);
const send = (method: string, path: string, cookie?: string) => ctx.app.request('/admin/api' + concrete(path), {
  method, headers: { 'content-type': 'application/json', 'x-admin-request': '1', ...(cookie ? { cookie } : {}) },
  body: method === 'GET' || method === 'HEAD' ? undefined : '{}',
});

describe('admin route inventory', () => {
  it('every admin route has a declared capability (add new routes to ROUTE_CAPABILITIES in src/admin/permissions.ts)', () => {
    const missing = routes.filter((r) => !guardOf(r.path)).map((r) => `${r.method} ${r.path}`);
    expect(missing).toEqual([]);
    expect(routes.length).toBeGreaterThan(300);
  });

  it('every inventory row still matches a route (no stale rows)', () => {
    const unused = ROUTE_ROWS.filter(([re]) => !routes.some((r) => re.test(r.path))).map(([re]) => String(re));
    expect(unused).toEqual([]);
  });

  it('signed out: every route except sign-in answers 401', async () => {
    const open: string[] = [];
    for (const r of routes) {
      if (kindOf(r.method, r.path) === 'public') continue;
      const res = await send(r.method, r.path);
      if (res.status !== 401) open.push(`${r.method} ${r.path} → ${res.status}`);
    }
    expect(open).toEqual([]);
  });

  it('signed in: a role without the route\'s capability gets 403 on every route (seven roles)', async () => {
    // Control: every sweep session is a valid, full session (a 403 below must come from the capability guard).
    for (const role of ROLES) expect((await send('GET', '/dashboard', cookies[role])).status).toBe(200);
    const leaks: string[] = [];
    let checked = 0;
    for (const r of routes) {
      const need = kindOf(r.method, r.path)!;
      if (need === 'public' || need === 'session') continue;
      for (const role of ROLES) {
        if (can(role, need)) continue;
        const res = await send(r.method, r.path, cookies[role]);
        checked++;
        if (res.status !== 403) leaks.push(`${role}: ${r.method} ${r.path} → ${res.status}`);
      }
    }
    expect(leaks).toEqual([]);
    expect(checked).toBeGreaterThan(1000);
  });

  it('the read-only reviewer holds no write capability: every non-GET route answers 403', async () => {
    const open: string[] = [];
    for (const r of routes) {
      const need = kindOf(r.method, r.path)!;
      if (need === 'public' || need === 'session' || r.method === 'GET' || r.method === 'HEAD') continue;
      const res = await send(r.method, r.path, cookies.reviewer);
      if (res.status !== 403) open.push(`${r.method} ${r.path} → ${res.status}`);
    }
    expect(open).toEqual([]);
  });

  it('allowed: a role holding the capability is not refused by a stricter module guard (GET routes without parameters)', async () => {
    // Module checks that are deliberately finer than the matrix (admin-only details inside an area) are listed here.
    const FINER = new Set<string>([]);
    const refused: string[] = [];
    for (const r of routes) {
      if (r.method !== 'GET' || /[:*]/.test(r.path)) continue;
      const need = kindOf(r.method, r.path)!;
      if (need === 'public' || need === 'session') continue;
      for (const role of ROLES) {
        if (!can(role, need) || FINER.has(`${role} ${r.path}`)) continue;
        const res = await send(r.method, r.path, cookies[role]);
        if (res.status === 403) refused.push(`${role}: GET ${r.path}`);
      }
    }
    expect(refused).toEqual([]);
  });

  it('two-step sign-in is mandatory: a session without an authenticator reaches nothing but its own account (M1.3)', async () => {
    const req = await setup({ STAFF_TWO_STEP_REQUIRED: '1' });
    const id = (await req.db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ('nofa@sweep.test','No two-step','super_admin','x',false) RETURNING id`)).rows[0]!.id;
    const token = crypto.randomBytes(24).toString('base64url');
    await req.db.query(`INSERT INTO staff_sessions (token_hash, user_id, stage, expires_at) VALUES ($1,$2,'full', now() + interval '1 hour')`, [hmac(req.cfg.hashSecret, `staff-session|${token}`), id]);
    const open: string[] = [];
    let checked = 0;
    for (const r of routes) {
      const g = kindOf(r.method, r.path)!;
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
