import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll } from 'vitest';
import type { Db } from '../src/db.js';
import { pgDb } from '../src/db.js';
import { openPglite, wrapPglite, pgliteExtensions } from '../src/db-pglite.js';
import { migrate } from '../src/migrate.js';
import { loadConfig } from '../src/config.js';
import { createApp, type Deps } from '../src/app.js';
import type { Mail } from '../src/mailer.js';
import { DOWNLOADS } from '../src/account/downloads.js';
import { instrument } from '../src/instrument.js';

// Nothing a test stores may land in the real api/storage: every test process gets its own storage folder, unless the
// test file (or the caller) has already chosen one.
if (!process.env.HUB_STORAGE_DIR) process.env.HUB_STORAGE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'aipolicy-test-storage-'));

// Two engines (docs/TESTING.md):
//   * default: an in-memory PGlite per setup() call, with real transactions and the pg_trgm/unaccent extensions;
//   * `npm run test:pg`: real PostgreSQL. scripts/test-pg.mjs starts a throw-away server and sets TEST_PG_URL (an
//     administrative connection) and TEST_PG_TEMPLATE (a database already migrated). Every setup() call then gets its
//     own database copied from the template, dropped when the test file ends.
const PG_URL = process.env.TEST_PG_URL;
const PG_TEMPLATE = process.env.TEST_PG_TEMPLATE;
export const testEngine: 'pglite' | 'postgres' = PG_URL ? 'postgres' : 'pglite';
const opened: { db: Db; name?: string }[] = [];
afterAll(async () => {
  const all = opened.splice(0);
  for (const o of all) await o.db.close().catch(() => {});
  if (PG_URL && all.some((o) => o.name)) {
    const admin = pgDb(PG_URL);
    for (const o of all) if (o.name) await admin.query(`DROP DATABASE IF EXISTS "${o.name}"`).catch(() => {});
    await admin.close();
  }
  // 180 s, not the default 30 s: a file with many contexts (incidents, api, seo-eligibility: 30–60 databases) drops them
  // one by one, and on a busy machine that took longer than the default hook time-out — the file was then reported as
  // failed although every test had passed (release verification, 1 Dec 2026).
}, 180_000);

let migrated: Promise<File | Blob> | undefined;

/** A fresh, migrated database for one test context. `pg` keeps the query/exec shape tests use for direct reads. */
async function freshDb(): Promise<{ db: Db; pg: Pick<Db, 'query' | 'exec'> }> {
  if (!PG_URL) {
    // Not kept in `opened`: an unreferenced PGlite instance is garbage-collected with its memory, as before; holding
    // every instance of a large test file until the end of the file exhausts memory.
    // Migrating from zero takes about 7 s (several times that on CI), so a test calling setup() four times ran into
    // the 30 s limit. The first setup() of a test file migrates once and keeps the data folder; every later one starts
    // from that copy (about 2 s). migrate() still runs on the copy, so it is checked like a fresh database.
    const { PGlite } = await import('@electric-sql/pglite');
    migrated ??= (async () => { const pg = await openPglite(); await migrate(wrapPglite(pg)); const dump = await pg.dumpDataDir('none'); await pg.close(); return dump; })();
    const db = wrapPglite(await PGlite.create({ loadDataDir: await migrated, extensions: await pgliteExtensions() }));
    await migrate(db);
    return { db, pg: db };
  }
  const name = `aip_t_${crypto.randomBytes(6).toString('hex')}`;
  const admin = pgDb(PG_URL);
  try {
    // Copying from a template fails while another copy is being made from it; retry briefly.
    for (let i = 0; ; i++) {
      try { await admin.query(PG_TEMPLATE ? `CREATE DATABASE "${name}" TEMPLATE "${PG_TEMPLATE}"` : `CREATE DATABASE "${name}"`); break; }
      catch (e) { if (i > 40 || !/being accessed by other users/.test((e as Error).message)) throw e; await new Promise((r) => setTimeout(r, 100 + Math.random() * 200)); }
    }
  } finally { await admin.close(); }
  const u = new URL(PG_URL);
  u.pathname = `/${name}`;
  const db = pgDb(u.toString());
  opened.push({ db, name });
  await migrate(db);
  return { db, pg: db };
}

export async function setup(overrides: Record<string, string> = {}, extra: Partial<Deps> = {}) {
  const { db, pg } = await freshDb();
  const cfg = loadConfig({
    NODE_ENV: 'test',
    DATABASE_URL: 'pglite://memory',
    HASH_SECRET: crypto.randomBytes(32).toString('base64'),
    REPORT_ENCRYPTION_KEYS: `1:${crypto.randomBytes(32).toString('base64')}`,
    SITE_ORIGINS: 'https://aipolicy.ai',
    PUBLIC_SITE_URL: 'https://aipolicy.ai',
    ...overrides,
  });
  const sent: Mail[] = [];
  const app = createApp({ cfg, db, mail: async (m) => { sent.push(m); }, captcha: async () => true, ...extra });
  const request = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
    app.request(path, {
      method,
      headers: { 'content-type': 'application/json', origin: 'https://aipolicy.ai', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  // Bulk data downloads need a free reader account (src/account/downloads.ts, owner decision 4 of 8 Dec 2026). So that
  // the many tests about the CONTENT of an export are served, call() sends a reader session with requests to those
  // paths, and to those only (the reader is created on first use, through the real sign-in flow). callAnon() never adds
  // anything: the tests of the download gate use it.
  let session: Promise<string> | null = null;
  const readerSession = () => (session ??= (async () => {
    const before = sent.length;
    await request('POST', '/v1/account/login', { email: 'test-downloads@example.org' });
    const token = /token=([A-Za-z0-9_-]+)/.exec(sent[before]!.text)![1]!;
    sent.splice(before, 1);   // tests that count e-mails do not see this one
    return (await (await request('POST', '/v1/account/session', { token })).json() as { token: string }).token;
  })());
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const gated = !!DOWNLOADS[path.split('?')[0]!] && !Object.keys(headers).some((h) => h.toLowerCase() === 'authorization') && !/[?&]ticket=/.test(path);
    return request(method, path, body, gated ? { authorization: `Bearer ${await readerSession()}`, ...headers } : headers);
  };
  return { pg, db, cfg, app, call, callAnon: request, readerSession, sent };
}

/** A two-minute download ticket address for `path` (a bulk download with its query), issued to the test reader. */
export async function ticketFor(ctx: { callAnon: (m: string, p: string, b?: unknown, h?: Record<string, string>) => Response | Promise<Response>; readerSession: () => Promise<string> }, path: string): Promise<string> {
  const res = await ctx.callAnon('POST', '/v1/account/download-ticket', { path }, { authorization: `Bearer ${await ctx.readerSession()}` });
  return (await res.json() as { url: string }).url;
}

/** A valid Report AI bias submission (POST /v2/reports, coded answers). `text` overrides the free-text fields. */
export const validReport = (text: Record<string, string> = {}) => ({
  instrument: instrument.instrument, instrumentVersion: instrument.version,
  answers: {
    sector: 'employment_recruitment', decision_outcome: 'denied', country: 'AT', timing: 'lt_1m', ai_involvement: 'told', confidence: '4',
    role: 'self', age: '45_54', gender: 'female', bias_basis: ['age', 'disability'], severity: '4', evidence: ['correspondence'], desired_outcomes: ['correction'],
  },
  text: { story: 'I applied for 40 roles and was rejected within minutes every time.', org: 'Example Employer GmbH', system: 'CV screener', ...text },
  consents: { research: true, publish: false, share: false, quote: false },
  wantHelp: false,
  meta: { channel: 'web', durationBucketSec: 210, revisits: 1 },
});

/** A signed-in staff caller for /admin/api (the session row is written directly; sign-in itself is tested in admin.test.ts). */
export async function staffCaller(ctx: { db: Db; cfg: ReturnType<typeof loadConfig>; app: ReturnType<typeof createApp> }, role: 'admin' | 'analyst' | 'editor' | 'advisor' | 'super_admin' | 'finance_admin' | 'reviewer' | 'researcher', name = `Test ${role}`) {
  const id = (await ctx.db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,'x',false) RETURNING id`,
    [`${role}-${crypto.randomBytes(4).toString('hex')}@staff.test`, name, role])).rows[0]!.id;
  const token = crypto.randomBytes(24).toString('base64url');
  const { hmac } = await import('../src/crypto.js');
  await ctx.db.query(`INSERT INTO staff_sessions (token_hash, user_id, stage, expires_at) VALUES ($1,$2,'full', now() + interval '1 hour')`, [hmac(ctx.cfg.hashSecret, `staff-session|${token}`), id]);
  return (method: string, path: string, body?: unknown) => ctx.app.request('/admin/api' + path, {
    method, headers: { 'content-type': 'application/json', 'x-admin-request': '1', cookie: `aip_admin=${token}` }, body: body === undefined ? undefined : JSON.stringify(body) });
}

/**
 * Puts the Research Lab gates back to their M7.1 state (all off, approving body free text). Since migration 115 the
 * ethics gate is on and the owner (Super Administrator) signs each study; the tests of other Lab features that launch
 * studies use this, and test/lab-gates.test.ts tests the owner rule itself.
 */
export async function labGatesOff(db: { query: (sql: string) => Promise<unknown> }) {
  await db.query(`UPDATE settings SET value = value || '{"ethicsRequired": false, "ethicsApprover": "anyone"}'::jsonb WHERE key = 'lab.gates'`);
}

/** The answer of a job that reports `{ skipped }` when it has nothing to work on: the test fails if it was skipped. */
export function ran<T extends object>(r: T): Exclude<T, { skipped: string }> {
  const skipped = (r as { skipped?: unknown }).skipped;
  if (typeof skipped === 'string') throw new Error(`the job was skipped: ${skipped}`);
  return r as Exclude<T, { skipped: string }>;
}

/**
 * aipolicy 2.0 Phase 1: makes a reader account a paying Ask aipolicy subscriber (an active subscription including the
 * feature, with a paid payment for the current period) — what Phase 6 (Stripe) will write. `status` and `payment` let a
 * test build the unpaid, expired, cancelled and refunded cases. Returns the subscription id.
 */
export async function entitle(db: Db, accountId: string, o: { status?: string; payment?: 'paid' | 'failed' | 'refunded' | 'pending' | null; amountUsd?: number; expired?: boolean; plan?: string; features?: string[] } = {}) {
  const [from, to] = o.expired ? [`now() - interval '40 days'`, `now() - interval '10 days'`] : [`now() - interval '1 day'`, `now() + interval '29 days'`];
  const sub = (await db.query<{ id: string }>(`INSERT INTO account_subscriptions (account_id, plan, features, status, current_period_start, current_period_end, provider)
    VALUES ($1, $2, $3::text[], $4, ${from}, ${to}, 'test') RETURNING id`, [accountId, o.plan ?? 'professional', o.features ?? ['ask_aipolicy'], o.status ?? 'active'])).rows[0]!.id;
  const pay = o.payment === undefined ? 'paid' : o.payment;
  if (pay) await db.query(`INSERT INTO subscription_payments (subscription_id, account_id, amount_usd, status, period_start, period_end, paid_at, refunded_at)
    VALUES ($1, $2, $3, $4, ${from}, ${to}, CASE WHEN $4 IN ('paid','refunded') THEN now() END, CASE WHEN $4 = 'refunded' THEN now() END)`, [sub, accountId, o.amountUsd ?? 20, pay]);
  return Number(sub);
}

/** A signed-in reader (a new account with its own session), optionally a paying subscriber: { id, token, auth }. */
export async function reader(ctx: { callAnon: (m: string, p: string, b?: unknown, h?: Record<string, string>) => Response | Promise<Response>; sent: Mail[]; db: Db; cfg: ReturnType<typeof loadConfig> }, email = `reader-${crypto.randomBytes(4).toString('hex')}@example.org`, subscribe = true) {
  const before = ctx.sent.length;
  await ctx.callAnon('POST', '/v1/account/login', { email });
  const token = /token=([A-Za-z0-9_-]+)/.exec(ctx.sent[before]!.text)![1]!;
  ctx.sent.splice(before, 1);
  const session = (await (await ctx.callAnon('POST', '/v1/account/session', { token })).json() as { token: string }).token;
  const { findReader } = await import('../src/account/downloads.js');
  const id = (await findReader(ctx, `Bearer ${session}`))!.id;
  if (subscribe) await entitle(ctx.db, id);
  return { id, token: session, auth: { authorization: `Bearer ${session}` } };
}

/**
 * A reviewer codes every report that has no saved coding yet (what PUT /admin/api/reports/:id/coding records). Since
 * migration 371 the public Bias Registry statistics count only reports a reviewer has coded (view registry_public_reports).
 */
export async function codeReports(db: Pick<Db, 'query'>, o: { verification?: 'unverified' | 'plausible' | 'corroborated' | 'verified' | 'not_credible'; by?: string; where?: string } = {}) {
  await db.query(`INSERT INTO report_coding (report_id, verification, updated_by, coded_at, coded_by) SELECT r.id, $1, $2, now(), $2 FROM reports r WHERE ${o.where ?? 'true'}
    ON CONFLICT (report_id) DO UPDATE SET verification = EXCLUDED.verification, updated_by = EXCLUDED.updated_by, updated_at = now(),
      coded_at = coalesce(report_coding.coded_at, now()), coded_by = coalesce(report_coding.coded_by, EXCLUDED.coded_by)`, [o.verification ?? 'unverified', o.by ?? 'Test Reviewer']);
}
