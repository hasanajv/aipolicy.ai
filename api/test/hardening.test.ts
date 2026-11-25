// M8.3 / M8.9 / M8.10 follow-ups (docs/OPERATIONS.md): the Register's stored sort keys (migration 180), the report-key
// re-encryption command, the global request budget, structured logs in jobs, and the separate runtime database role
// (PostgreSQL only; PGlite has a single user). Both engines unless marked.
import crypto from 'node:crypto';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { setup, staffCaller, validReport, testEngine } from './helpers.js';
import { pgDb, toBuffer } from '../src/db.js';
import { decrypt, encrypt } from '../src/crypto.js';
import { loadConfig } from '../src/config.js';
import { rekeyReports, TARGETS } from '../src/registry/rekey-reports.js';
import { openTotp, sealTotp } from '../src/admin/auth.js';
import { readerPhoneAad } from '../src/account/alerts.js';
import { globalLimitConfig, globalLimiter, tokenBucket } from '../src/core/global-limit.js';
import { roleOfUrl, runtimeRoleFromEnv, grantRuntimeRole, checkRuntimeRole, ensureRuntimeRole, APPEND_ONLY_TABLES } from '../src/db-roles.js';
import { migrate } from '../src/migrate.js';
import { newApiKey } from '../src/modules/api/keys.js';
import { createApp } from '../src/app.js';
import { syncVersions } from '../src/modules/publishing/versions.js';
import { syncSearch } from '../src/modules/search/sync.js';

const key = () => crypto.randomBytes(32).toString('base64');
const lines = (spy: ReturnType<typeof vi.spyOn>): Record<string, any>[] => spy.mock.calls.map((c: unknown[]) => String(c[0])).filter((l: string) => l.startsWith('{')).map((l: string) => JSON.parse(l) as Record<string, any>);

// ---------------------------------------------------------------- 1. Register sort keys (migration 180)
async function register(db: { query: (s: string, p?: unknown[]) => Promise<unknown> }, names: [string, string][]) {
  await db.query(`INSERT INTO algo_snapshots (id, kind, data_as_of) VALUES ('2026-11', 'baseline', now()) ON CONFLICT DO NOTHING`);
  await db.query(`INSERT INTO algo_sources (id, name, ingested) VALUES ('xx', 'Register xx', true) ON CONFLICT DO NOTHING`);
  for (const [i, [name, body]] of names.entries())
    await db.query(`INSERT INTO algo_systems (id, kind, source_id, source_record_id, entry_url, retrieved_at, jurisdiction, level, public_body, name_original, first_seen, last_seen)
      VALUES ($1, 'official_register', 'xx', $2, 'https://register.example/' || $2, now(), 'NL', 'national', $3, $4, '2026-11', '2026-11')`, [`AR-${String(1000000000 + i).toUpperCase()}`, `r${i}`, body, name]);
}

describe('Register stored sort keys', () => {
  it('are written by the database on insert and update, sort as before, and stay out of versions, exports and the detail', async () => {
    const ctx = await setup();
    await register(ctx.db, [['„Zorro“ system', 'Ämt B'], ['(beta) tool', 'amt a'], ['Élan', 'Office C'], ['alpha', '"Office" D']]);
    const keys = (await ctx.pg.query<any>(`SELECT name_original, name_sort, body_sort FROM algo_systems ORDER BY id`)).rows;
    expect(keys.map((k) => k.name_sort)).toEqual(['zorro“ system', 'beta) tool', 'elan', 'alpha']);
    expect(keys.map((k) => k.body_sort)).toEqual(['amt b', 'amt a', 'office c', 'office" d']);
    const order = async (qs: string) => ((await (await ctx.call('GET', `/v1/algorithms/systems?facets=0&${qs}`)).json()) as any).items.map((x: any) => x.name);
    expect(await order('sort=name')).toEqual(['alpha', '(beta) tool', 'Élan', '„Zorro“ system']);
    expect(await order('sort=name&dir=desc')).toEqual(['„Zorro“ system', 'Élan', '(beta) tool', 'alpha']);
    expect(await order('sort=public_body')).toEqual(['(beta) tool', '„Zorro“ system', 'Élan', 'alpha']);
    // The stored value is exactly the expression the route used to compute.
    const same = (await ctx.pg.query<any>(`SELECT count(*)::int AS n FROM algo_systems WHERE name_sort IS DISTINCT FROM aip_fold(regexp_replace(coalesce(name_original, ''), '^[[:punct:][:space:]„“”‘’‚«»‹›–—‐‑‒―¿¡·•…]+', ''))`)).rows[0].n;
    expect(same).toBe(0);
    // Maintained on write.
    await ctx.pg.query(`UPDATE algo_systems SET name_original = '…Ångström' WHERE name_original = 'alpha'`);
    expect((await ctx.pg.query<any>(`SELECT name_sort FROM algo_systems WHERE name_original = '…Ångström'`)).rows[0].name_sort).toBe('angstrom');
    // Not part of a record version, an export or the public detail.
    await syncVersions(ctx.db);
    const snap = (await ctx.pg.query<any>(`SELECT snapshot FROM rec_versions WHERE subject_type = 'algo_systems' LIMIT 1`)).rows[0].snapshot;
    expect(snap).toHaveProperty('name_original');
    expect(snap).not.toHaveProperty('name_sort');
    expect(snap).not.toHaveProperty('body_sort');
    const before = (await ctx.pg.query<any>(`SELECT count(*)::int AS n FROM rec_versions WHERE subject_type = 'algo_systems'`)).rows[0].n;
    await syncVersions(ctx.db);
    expect((await ctx.pg.query<any>(`SELECT count(*)::int AS n FROM rec_versions WHERE subject_type = 'algo_systems'`)).rows[0].n).toBe(before);
    const csv = await (await ctx.call('GET', '/v1/algorithms/export.csv')).text();
    expect(csv).not.toMatch(/name_sort|body_sort|angstrom/);
    const detail = await (await ctx.call('GET', '/v1/algorithms/systems/AR-1000000000')).json();
    expect(detail).not.toHaveProperty('name_sort');
    expect(JSON.stringify(detail)).not.toContain('body_sort');
  });

  it('the name index serves "sort by name" (planner check with sequential scans off)', async () => {
    const ctx = await setup();
    await register(ctx.db, [['b', 'x'], ['a', 'y']]);
    await ctx.pg.query('SET enable_seqscan = off');
    const plan = JSON.stringify((await ctx.pg.query<any>(`EXPLAIN SELECT id FROM algo_systems s WHERE s.hidden_at IS NULL ORDER BY s.name_sort, s.id LIMIT 25`)).rows);
    await ctx.pg.query('SET enable_seqscan = on');
    expect(plan).toContain('algo_systems_name_sort_idx');
  });
});

// ---------------------------------------------------------------- 2. report-key re-encryption
async function seedSealed(ctx: Awaited<ReturnType<typeof setup>>) {
  const res = await ctx.call('POST', '/v2/reports', validReport({ link: 'https://example.org/evidence', additional_notes: 'More notes' }));
  const code = ((await res.json()) as any).referenceId as string;
  await ctx.call('POST', '/v1/reports/messages', { claimCode: code, body: 'A message from the reporter' });
  const id = (await ctx.pg.query<any>(`SELECT id FROM reports WHERE ref = $1`, [code.slice(0, 10)])).rows[0].id;
  const admin = await staffCaller(ctx, 'admin');
  expect((await admin('POST', `/reports/${id}/note`, { text: 'Internal note' })).status).toBe(200);
  expect((await admin('PUT', `/reports/${id}/coding`, { verification: 'plausible', aiRole: 'likely', frameworks: [], tags: [], summary: 'De-identified summary' })).status).toBe(200);
  expect((await admin('POST', `/reports/${id}/messages`, { body: 'Reply from the analyst' })).status).toBe(201);
  const session = await ctx.readerSession();
  const uid = (await ctx.pg.query<any>(`SELECT id FROM reader_users LIMIT 1`)).rows[0].id;
  await ctx.pg.query('UPDATE reader_users SET phone_hash = $2, phone_enc = $3 WHERE id = $1', [uid, 'ph-test', encrypt(ctx.cfg.reportKeys, '+41791234567', readerPhoneAad(uid))]);
  await ctx.call('POST', '/v1/account/login', { email: 'pending.reader@example.org' });   // a sign-in link nobody opened yet
  const sid = (await ctx.pg.query<any>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1, 'Legacy', 'admin', 'x', false) RETURNING id`, [`legacy-${crypto.randomBytes(4).toString('hex')}@staff.test`])).rows[0].id;
  const s = sealTotp({ reportKeys: ctx.cfg.reportKeys }, 'JBSWY3DPEHPK3PXP', sid);
  await ctx.pg.query('UPDATE staff_users SET totp_secret_enc = $2, totp_key = $3 WHERE id = $1', [sid, s.blob, s.key]);
  return { id, code, session, sid, admin };
}
const fingerprint = async (pg: { query: (s: string) => Promise<{ rows: any[] }> }) => {
  const parts: string[] = [];
  for (const [t, c] of [['reports', 'story_enc'], ['reports', 'notes_enc'], ['reports', 'org_enc'], ['reports', 'system_enc'], ['reports', 'link_enc'], ['report_messages', 'body_enc'], ['report_coding', 'summary_enc'],
    ['report_events', 'rationale_enc'], ['reader_users', 'email_enc'], ['reader_users', 'phone_enc'], ['reader_login_tokens', 'email_enc'], ['staff_users', 'totp_secret_enc']])
    for (const r of (await pg.query(`SELECT ${c} AS b FROM ${t} WHERE ${c} IS NOT NULL ORDER BY 1`)).rows) parts.push(`${t}.${c}:${toBuffer(r.b)!.toString('hex')}`);
  return parts.sort().join('|');
};

describe('registry:rekey-reports', () => {
  it('covers every column, dry-run and verify write nothing, a run re-encrypts, a second run changes nothing, the old key can then go', async () => {
    const k1 = key(), k2 = key();
    const ctx = await setup({ REPORT_ENCRYPTION_KEYS: `1:${k1}` });
    const s = await seedSealed(ctx);
    const cfg2 = loadConfig({ NODE_ENV: 'test', DATABASE_URL: 'pglite://memory', HASH_SECRET: ctx.cfg.hashSecret.toString('base64'), REPORT_ENCRYPTION_KEYS: `1:${k1},2:${k2}` });
    const before = await fingerprint(ctx.pg);
    const dry = await rekeyReports(ctx.db, cfg2, 'dry-run');
    expect(await fingerprint(ctx.pg)).toBe(before);
    const counted = Object.fromEntries(dry.columns.map((c) => [c.column, c.values]));
    expect(counted).toMatchObject({ 'reports.story_enc': 1, 'reports.notes_enc': 1, 'reports.org_enc': 1, 'reports.system_enc': 1, 'reports.link_enc': 1, 'report_messages.body_enc': 2,
      'report_coding.summary_enc': 1, 'report_events.rationale_enc': 1, 'reader_users.email_enc': 1, 'reader_users.phone_enc': 1, 'reader_login_tokens.email_enc': 1, 'staff_users.totp_secret_enc (report key)': 1 });
    expect(dry).toMatchObject({ unreadable: 0, stale: dry.values, reencrypted: 0, old_versions_in_use: [1] });
    // Every column the code writes with the report keys is a target (a new one must be added to TARGETS).
    expect(TARGETS.map((t) => t.name.split(' ')[0])).toEqual(expect.arrayContaining(['reports.contact_enc']));
    const run = await rekeyReports(ctx.db, cfg2, 'rekey', { batch: 1 });
    expect(run).toMatchObject({ reencrypted: dry.values, unreadable: 0, old_versions_in_use: [] });
    const after = await fingerprint(ctx.pg);
    expect(after).not.toBe(before);
    expect((await rekeyReports(ctx.db, cfg2, 'rekey')).reencrypted).toBe(0);   // idempotent
    expect(await fingerprint(ctx.pg)).toBe(after);
    // Only the new key: everything still reads, through the app itself.
    const cfgOnly2 = loadConfig({ NODE_ENV: 'test', DATABASE_URL: 'pglite://memory', HASH_SECRET: ctx.cfg.hashSecret.toString('base64'), REPORT_ENCRYPTION_KEYS: `2:${k2}`, SITE_ORIGINS: 'https://aipolicy.ai' });
    expect(await rekeyReports(ctx.db, cfgOnly2, 'verify')).toMatchObject({ unreadable: 0, old_versions_in_use: [] });
    const app = createApp({ cfg: cfgOnly2, db: ctx.db, mail: async () => {}, captcha: async () => true });
    const admin2 = await staffCaller({ db: ctx.db, cfg: cfgOnly2, app }, 'admin');
    const detail: any = await (await admin2('GET', `/reports/${s.id}`)).json();
    expect(detail.text).toMatchObject({ story: validReport().text.story, org: 'Example Employer GmbH', link: 'https://example.org/evidence', notes: 'More notes' });
    expect(JSON.stringify(detail)).toContain('De-identified summary');
    expect(JSON.stringify(detail)).toContain('Internal note');
    const lookup: any = await (await app.request('/v1/reports/lookup', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://aipolicy.ai' }, body: JSON.stringify({ claimCode: s.code }) })).json();
    expect(lookup.messages.map((m: any) => m.body)).toEqual(['A message from the reporter', 'Reply from the analyst']);
    const me: any = await (await app.request('/v1/account/me', { headers: { authorization: `Bearer ${s.session}`, origin: 'https://aipolicy.ai' } })).json();
    expect(me).toMatchObject({ email: 'test-downloads@example.org', phone: '+41791234567' });
    const st = (await ctx.pg.query<any>(`SELECT totp_secret_enc, totp_key FROM staff_users WHERE id = $1`, [s.sid])).rows[0];
    expect(openTotp(cfgOnly2, toBuffer(st.totp_secret_enc)!, st.totp_key, s.sid)).toBe('JBSWY3DPEHPK3PXP');
    // Without the right key, verify reports every value as unreadable and changes nothing.
    const wrong = loadConfig({ NODE_ENV: 'test', DATABASE_URL: 'pglite://memory', HASH_SECRET: ctx.cfg.hashSecret.toString('base64'), REPORT_ENCRYPTION_KEYS: `3:${key()}` });
    const v = await rekeyReports(ctx.db, wrong, 'rekey');
    expect(v).toMatchObject({ unreadable: v.values, reencrypted: 0 });
    expect(await fingerprint(ctx.pg)).toBe(after);
  });

  it('resumes after an interruption, never overwrites a value the app changed meanwhile, and moves legacy two-step secrets to STAFF_TOTP_KEYS', async () => {
    const k1 = key(), k2 = key(), t1 = key();
    const ctx = await setup({ REPORT_ENCRYPTION_KEYS: `1:${k1}` });
    await seedSealed(ctx);
    await seedSealed(ctx);
    const cfg2 = loadConfig({ NODE_ENV: 'test', DATABASE_URL: 'pglite://memory', HASH_SECRET: ctx.cfg.hashSecret.toString('base64'), REPORT_ENCRYPTION_KEYS: `1:${k1},2:${k2}`, STAFF_TOTP_KEYS: `1:${t1}` });
    let n = 0;
    await expect(rekeyReports(ctx.db, cfg2, 'rekey', { batch: 1, onBatch: () => { if (++n === 4) throw new Error('crash'); } })).rejects.toThrow('crash');
    const mid = (await ctx.pg.query<any>(`SELECT get_byte(story_enc, 0) AS v FROM reports ORDER BY id`)).rows.map((r) => r.v);
    expect(mid).toEqual([2, 2]);   // the finished batches stay done
    // The app writes a value between two runs: it is already under the newest key and stays exactly as written.
    const ref = (await ctx.pg.query<any>(`SELECT id, ref FROM reports ORDER BY id LIMIT 1`)).rows[0];
    const fresh = encrypt(cfg2.reportKeys, 'Rewritten by the app', `${ref.ref}|notes`);
    await ctx.pg.query(`UPDATE reports SET notes_enc = $2 WHERE id = $1`, [ref.id, fresh]);
    const r = await rekeyReports(ctx.db, cfg2, 'rekey');
    expect(r).toMatchObject({ unreadable: 0, old_versions_in_use: [] });
    const notes = toBuffer((await ctx.pg.query<any>(`SELECT notes_enc FROM reports WHERE id = $1`, [ref.id])).rows[0].notes_enc)!;
    expect(notes.equals(fresh)).toBe(true);
    expect(decrypt(cfg2.reportKeys, notes, `${ref.ref}|notes`)).toBe('Rewritten by the app');
    const staff = (await ctx.pg.query<any>(`SELECT id, totp_key, totp_secret_enc FROM staff_users WHERE totp_secret_enc IS NOT NULL`)).rows;
    expect(staff.length).toBe(2);
    for (const st of staff) { expect(st.totp_key).toBe('staff'); expect(openTotp(cfg2, toBuffer(st.totp_secret_enc)!, st.totp_key, st.id)).toBe('JBSWY3DPEHPK3PXP'); }
    expect((await rekeyReports(ctx.db, cfg2, 'verify')).columns.find((c) => c.column.startsWith('staff_users'))!.values).toBe(0);
  });
});

// ---------------------------------------------------------------- 3. global request budget
describe('global request budget', () => {
  it('token bucket: bursts, then the average rate', () => {
    let t = 0;
    const b = tokenBucket(2, 4, () => t);
    expect([1, 2, 3, 4, 5].map(() => b.take())).toEqual([true, true, true, true, false]);
    t = 500; expect(b.take()).toBe(true); expect(b.take()).toBe(false);
    t = 10_000; expect([1, 2, 3, 4, 5].map(() => b.take())).toEqual([true, true, true, true, false]);
    expect(tokenBucket(0, 0).take()).toBe(true);   // 0 = off
  });

  it('defaults are on outside tests, off in tests, configurable, validated', () => {
    expect(globalLimitConfig({}, 'production')).toEqual({ rps: 200, burst: 400, concurrency: 32, adminRps: 30, adminBurst: 120, keyedRps: 200, keyedBurst: 400 });
    expect(globalLimitConfig({}, 'test')).toEqual({ rps: 0, burst: 0, concurrency: 0, adminRps: 0, adminBurst: 0, keyedRps: 0, keyedBurst: 0 });
    expect(globalLimitConfig({ RATE_LIMIT_GLOBAL_RPS: '50', RATE_LIMIT_GLOBAL_CONCURRENCY: '0' }, 'production')).toMatchObject({ rps: 50, concurrency: 0 });
    expect(() => globalLimitConfig({ RATE_LIMIT_GLOBAL_RPS: 'lots' })).toThrow();
    expect(() => globalLimitConfig({ RATE_LIMIT_ADMIN_BURST: '-1' })).toThrow();
  });

  it('answers 429 with Retry-After across all clients, never limits health and readiness, keeps a separate admin budget', async () => {
    const ctx = await setup({ RATE_LIMIT_GLOBAL_RPS: '0.001', RATE_LIMIT_GLOBAL_BURST: '3', RATE_LIMIT_ADMIN_RPS: '0.001', RATE_LIMIT_ADMIN_BURST: '2', TRUST_PROXY: '1' });
    const from = (ip: string) => ctx.app.request('/v1/datasets', { headers: { 'x-forwarded-for': ip } });
    const codes = [];
    for (let i = 0; i < 5; i++) codes.push((await from(`10.0.0.${i}`)).status);   // five different clients
    expect(codes).toEqual([200, 200, 200, 429, 429]);
    const r = await from('10.9.9.9');
    expect(r.status).toBe(429);
    expect(r.headers.get('retry-after')).toBe('1');
    expect(r.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(await r.json()).toEqual({ error: 'rate_limited' });
    expect((await ctx.app.request('/v1/health')).status).toBe(200);
    expect([200, 503]).toContain((await ctx.app.request('/v1/ready')).status);
    // The admin panel is not locked out by the public flood (its own budget), and has its own limit.
    const admin = await staffCaller(ctx, 'admin');
    expect((await admin('GET', '/dashboard')).status).toBe(200);
    expect((await admin('GET', '/dashboard')).status).toBe(200);
    expect((await admin('GET', '/dashboard')).status).toBe(429);
  });

  it('API keys: keyed traffic has its own ceiling, anonymous traffic is limited as before, per-key limits unchanged', async () => {
    const ctx = await setup({ RATE_LIMIT_GLOBAL_RPS: '0.001', RATE_LIMIT_GLOBAL_BURST: '2', RATE_LIMIT_KEYED_RPS: '0.001', RATE_LIMIT_KEYED_BURST: '3', TRUST_PROXY: '1' });
    const k = newApiKey();
    await ctx.pg.query(`INSERT INTO api_keys (name, prefix, key_hash, requests_per_minute, created_by_name) VALUES ('test', $1, $2, 2, 'test')`, [k.prefix, k.hash]);
    const anon = (ip: string) => ctx.app.request('/v1/datasets', { headers: { 'x-forwarded-for': ip } });
    const keyed = () => ctx.app.request('/v1/datasets', { headers: { 'x-forwarded-for': '10.1.1.1', 'x-api-key': k.key } });
    expect([(await anon('10.0.0.1')).status, (await anon('10.0.0.2')).status, (await anon('10.0.0.3')).status]).toEqual([200, 200, 429]);
    // The anonymous budget is spent; a valid key still gets through on its own ceiling, up to its per-key minute limit (2).
    const kr = [(await keyed()).status, (await keyed()).status];
    expect(kr).toEqual([200, 200]);
    const third = await keyed();
    expect(third.status).toBe(429);
    expect(await third.json()).toMatchObject({ error: 'rate_limited', limit: 'api_key' });   // the key's own ceiling (M8.4), unchanged
    // A made-up key is refused by the key check, not let through by skipping the anonymous budget.
    expect((await ctx.app.request('/v1/datasets', { headers: { 'x-api-key': `aip_${'A'.repeat(43)}` } })).status).toBe(401);
  });

  it('API keys: all keys together stop at the keyed ceiling', async () => {
    const ctx = await setup({ RATE_LIMIT_KEYED_RPS: '0.001', RATE_LIMIT_KEYED_BURST: '2' });
    const keys = [newApiKey(), newApiKey(), newApiKey()];
    for (const k of keys) await ctx.pg.query(`INSERT INTO api_keys (name, prefix, key_hash, created_by_name) VALUES ('test', $1, $2, 'test')`, [k.prefix, k.hash]);
    const st = [];
    for (const k of keys) st.push((await ctx.app.request('/v1/datasets', { headers: { 'x-api-key': k.key } })).status);
    expect(st).toEqual([200, 200, 429]);
    expect((await ctx.app.request('/v1/datasets')).status).toBe(200);   // anonymous unaffected (its budget is off here)
  });

  it('caps the requests in progress at the same time', async () => {
    const lim = globalLimiter({ rps: 0, burst: 0, concurrency: 2, adminRps: 0, adminBurst: 0, keyedRps: 0, keyedBurst: 0 });
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const c = () => ({ req: { path: '/v1/datasets' }, res: new Response() });
    const slow = () => lim.middleware(c(), () => gate);
    const a = slow(), b = slow();
    const third = await lim.middleware(c(), async () => {});
    expect((third as Response).status).toBe(429);
    expect(await lim.middleware({ req: { path: '/v1/health' }, res: new Response() }, async () => {})).toBeUndefined();
    release(); await a; await b;
    expect(lim.inFlight()).toBe(0);
    expect(await lim.middleware(c(), async () => {})).toBeUndefined();
  });
});

// ---------------------------------------------------------------- 4. structured logs in jobs and background paths
describe('structured logs outside requests', () => {
  afterEach(() => vi.restoreAllMocks());
  it('a failed reader alert, sign-in mail or WhatsApp send is one JSON line without the address, number or code', async () => {
    const ctx = await setup({}, { mail: async (m) => { throw new Error(`550 mailbox <${m.to}> rejected`); } });
    const err = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    await ctx.callAnon('POST', '/v1/account/login', { email: 'private.person@example.com' });
    await ctx.callAnon('POST', '/v1/subscriptions', { email: 'private.person@example.com' });
    const got = lines(err);
    err.mockRestore();
    expect(got.map((l) => l.msg)).toEqual(expect.arrayContaining(['sign-in mail not sent', 'confirmation mail not sent']));
    for (const l of got) { expect(l.level).toBe('error'); expect(typeof l.t).toBe('string'); }
    expect(JSON.stringify(got)).not.toMatch(/private\.person|example\.com|550 mailbox/);
  });
});

// ---------------------------------------------------------------- 5. runtime database role
describe('runtime role settings', () => {
  it('reads the role from the address (Supabase pooler form included) and refuses unsafe combinations', () => {
    expect(roleOfUrl('postgresql://aipolicy_app.abcdefgh:pw@aws-0-eu.pooler.supabase.com:5432/postgres')).toBe('aipolicy_app');   // secret-scan: allow (made-up address)
    expect(roleOfUrl('postgres://app@127.0.0.1/db')).toBe('app');
    expect(roleOfUrl('pglite://memory')).toBeNull();
    expect(runtimeRoleFromEnv({ DATABASE_URL: 'postgres://app@h/db' })).toBeNull();   // one-role mode
    expect(runtimeRoleFromEnv({ MIGRATION_DATABASE_URL: 'postgres://postgres.ref:x@h/db', DATABASE_URL: 'postgres://aipolicy_app.ref:y@h/db' })).toBe('aipolicy_app');
    expect(runtimeRoleFromEnv({ MIGRATION_DATABASE_URL: 'postgres://postgres@h/db', DATABASE_URL: 'postgres://x@h/db', DATABASE_APP_ROLE: 'other_role' })).toBe('other_role');
    expect(() => runtimeRoleFromEnv({ MIGRATION_DATABASE_URL: 'postgres://postgres.ref:x@h/db', DATABASE_URL: 'postgres://postgres.ref:x@h/db' })).toThrow(/same database user/);
    expect(() => runtimeRoleFromEnv({ MIGRATION_DATABASE_URL: 'postgres://postgres@h/db', DATABASE_URL: 'postgres://x@h/db', DATABASE_APP_ROLE: 'Bad-Name;' })).toThrow();
  });
});

describe.skipIf(testEngine !== 'postgres')('runtime database role (PostgreSQL)', () => {
  it('migrations run as the owner; the app runs as a role with DML only, no DDL, append-only tables protected', async () => {
    const ctx = await setup();
    const role = `aip_rt_${crypto.randomBytes(4).toString('hex')}`;
    const ownerUrl = new URL(process.env.TEST_PG_URL!);
    const dbName = (await ctx.pg.query<any>(`SELECT current_database() AS d`)).rows[0].d;
    ownerUrl.pathname = `/${dbName}`;
    const appUrl = new URL(ownerUrl.toString()); appUrl.username = role; appUrl.password = 'runtime-password-for-tests';
    expect(await ensureRuntimeRole(ctx.db, role, 'runtime-password-for-tests')).toBe('created');
    const env = { MIGRATION_DATABASE_URL: ownerUrl.toString(), DATABASE_URL: appUrl.toString() };
    const app = pgDb(appUrl.toString());
    try {
      // migrate(<runtime connection>) applies through the owner connection and grants, as the API and worker do at start.
      expect(await migrate(app, env)).toEqual([]);
      const checks = await checkRuntimeRole(ctx.db, role);
      expect(checks.filter((c) => !c.ok)).toEqual([]);
      const refused = async (sql: string) => { try { await app.exec(sql); return false; } catch (e) { return /permission denied|must be owner|insufficient_privilege|append-only/i.test((e as Error).message); } };
      expect(await refused(`CREATE TABLE rt_probe (x int)`)).toBe(true);
      expect(await refused(`DROP TABLE reports`)).toBe(true);
      expect(await refused(`ALTER TABLE admin_audit DISABLE TRIGGER admin_audit_no_change`)).toBe(true);
      expect(await refused(`TRUNCATE rate_limits`)).toBe(true);
      expect(await refused(`CREATE INDEX rt_probe_idx ON reports (ref)`)).toBe(true);
      expect(await refused(`UPDATE admin_audit SET action = 'x'`)).toBe(true);
      expect(await refused(`DELETE FROM schema_migrations`)).toBe(true);
      expect(await refused(`CREATE OR REPLACE FUNCTION aip_fold(t text) RETURNS text LANGUAGE sql AS $$ SELECT t $$`)).toBe(true);
      for (const t of APPEND_ONLY_TABLES) {
        const exists = (await ctx.pg.query<any>(`SELECT to_regclass($1) IS NOT NULL AS e`, [`public.${t}`])).rows[0].e;
        if (exists) expect(await refused(`DELETE FROM ${t}`)).toBe(true);
      }
      // The application works as that role: public lists, a report, the admin panel, the activity log, jobs that use
      // temporary tables and ANALYZE.
      const cfg = loadConfig({ NODE_ENV: 'test', DATABASE_URL: appUrl.toString(), HASH_SECRET: key(), REPORT_ENCRYPTION_KEYS: `1:${key()}`, SITE_ORIGINS: 'https://aipolicy.ai', PUBLIC_SITE_URL: 'https://aipolicy.ai' });
      const api = createApp({ cfg, db: app, mail: async () => {}, captcha: async () => true });
      const req = (m: string, p: string, body?: unknown) => api.request(p, { method: m, headers: { 'content-type': 'application/json', origin: 'https://aipolicy.ai' }, body: body === undefined ? undefined : JSON.stringify(body) });
      expect((await req('GET', '/v1/health')).status).toBe(200);
      expect((await req('GET', '/v1/datasets')).status).toBe(200);
      expect((await req('GET', '/v1/algorithms/systems')).status).toBe(200);
      expect((await req('POST', '/v2/reports', validReport())).status).toBe(201);
      const admin = await staffCaller({ db: app, cfg, app: api }, 'admin');
      expect((await admin('GET', '/reports')).status).toBe(200);
      await app.query(`INSERT INTO admin_audit (actor_name, action) VALUES ('runtime role test', 'probe')`);
      expect((await ctx.pg.query<any>(`SELECT count(*)::int AS n FROM admin_audit WHERE actor_name = 'runtime role test'`)).rows[0].n).toBe(1);
      await syncVersions(app);
      await syncSearch(app);
      expect((await ctx.pg.query<any>(`SELECT pg_get_userbyid(relowner) AS o FROM pg_class WHERE relname = 'reports'`)).rows[0].o).not.toBe(role);
      // A table a later migration creates is usable by the runtime role after the next migration run (grants refreshed).
      await ctx.db.exec(`CREATE TABLE rt_later (x int)`);
      await grantRuntimeRole(ctx.db, role);
      await app.query(`INSERT INTO rt_later VALUES (1)`);
      expect(await refused(`TRUNCATE rt_later`)).toBe(true);
    } finally {
      await app.close();
      await ctx.db.exec(`DROP TABLE IF EXISTS rt_later; DROP OWNED BY ${role}`).catch(() => {});
      await ctx.db.exec(`DROP ROLE IF EXISTS ${role}`).catch(() => {});
    }
  });
});
