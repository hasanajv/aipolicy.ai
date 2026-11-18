// AI Incident Map: one test per finding of the backend audit of 18 November 2026 (H1, H2, M1, M4–M7, L1–L12), and
// the three mutations that survived the existing suite. Each test fails on the code as it was before the fix.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { testResolver } from './setup.js';
import { hashSecret } from '../src/crypto.js';
import { publicId, httpUrl } from '../src/incidents/validate.js';
import { buildSnapshot } from '../src/incidents/build-snapshot.js';
import { importSnapshot } from '../src/incidents/import.js';
import { publishCase, loadCase, checklist } from '../src/incidents/store.js';
import { runMonthly, incidentsJob, incidentsDue, politeClient, queueRun, INCIDENTS_JOB } from '../src/incidents/monthly.js';
import { INCIDENT_ADMIN_ROUTES } from '../src/admin/incidents.js';
import { MONTHLY_DEFAULTS } from '../src/intel/monthly.js';
import { storageRoot } from '../src/intel/archive.js';
import { withJobLock } from '../src/job-lock.js';
import { privateIp, publicHttpUrl, safeFetch, setHostResolver } from '../src/news/web.js';
import { runJob } from '../src/worker.js';

const W = { 'x-admin-request': '1' };
type Ctx = Awaited<ReturnType<typeof setup>>;
const src = (n: number, over: Record<string, unknown> = {}) => ({ url: `https://court.example/doc-${n}`, title: `Document ${n}`, publisher: 'Example Court', type: 'court_ruling', date: '2021-03-01', language: 'en',
  retrieved_at: '2026-11-17T10:00:00Z', http_status: 200, supports: 'Establishes the ruling.', ...over });
const kase = (key: string, over: Record<string, unknown> = {}) => ({
  key, title: `Case ${key}`, case_name: null, summary: 'A public body used an automated system to select people for checks. A court found that the selection was unlawful and ordered the body to stop using it in that form.',
  what_the_system_did: 'It scored claimants for risk and selected files for manual checks.', country: 'NL', other_countries: [], place: null, lat: null, lon: null, date_start: '2014', date_key: '2021-03-01',
  sector: 'social_benefits', system_name: 'RiskScore', system_type: 'risk_scoring_or_fraud_detection', ai_involved: 'rule_based_automation', deployer: 'Example Benefits Office', deployer_type: 'public_body', developer: null,
  harm_types: ['discrimination'], affected_groups: ['benefit claimants'], protected_grounds: ['nationality_or_migration_status'], people_affected: 'about 26,000 families', legal_status: 'final_court_ruling',
  status_as_of: '2021-03-01', outcome: 'System stopped.', sanction_amount: null, sanction_currency: null, subject_position: null, evidence_grade: 'A',
  timeline: [{ date: '2014', event: 'The system is introduced.', source: 0 }, { date: '2021-03-01', event: 'The court rules.', source: 0 }], sources: [src(1), src(2, { type: 'press', publisher: 'Example Daily' })],
  related: [], collector_confidence: 'high', review_note: null, ...over });
const CASES = [
  kase('nl-established-a'),
  kase('us-pending-b', { country: 'US', place: 'Detroit, Michigan', lat: 42.33, lon: -83.05, legal_status: 'pending_litigation', status_as_of: '2026-09-10', date_key: '2024-02-10', date_start: '2023-01',
    subject_position: 'The department denies the allegations, according to its court filing.', sources: [src(3), src(4)], timeline: [{ date: '2024-02-10', event: 'The complaint is filed.', source: 0 }] }),
  kase('gb-review-c', { country: 'GB', lat: 51.5, lon: -0.12, place: 'London', sources: [src(5), src(6)] }),
  kase('au-settled-e', { country: 'AU', legal_status: 'settlement_no_admission', subject_position: null, date_key: '2020-11', status_as_of: '2026-10', sources: [src(8)] }),   // no position: checklist open
];
function snapshot(cases: unknown[] = CASES) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'im-audit-research-'));
  fs.writeFileSync(path.join(root, 'SPEC.md'), '# spec');
  fs.mkdirSync(path.join(root, 'europe'));
  fs.writeFileSync(path.join(root, 'europe', 'cases.jsonl'), cases.map((c) => JSON.stringify(c)).join('\n') + '\n');
  return buildSnapshot(root, '2026-11', fs.mkdtempSync(path.join(os.tmpdir(), 'im-audit-snap-')));
}
async function staff(ctx: Ctx, role: string) {
  const email = `${role}@x.org`;
  await ctx.db.query(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,$4,false) ON CONFLICT DO NOTHING`, [email, `The ${role}`, role, await hashSecret('correct horse battery')]);
  const res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email, password: 'correct horse battery' }) });
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
  return (method: string, p: string, body?: unknown) => ctx.app.request('/admin/api/incidents' + p, { method, headers: { 'content-type': 'application/json', cookie, ...W }, body: body === undefined ? undefined : JSON.stringify(body) });
}
const pub = async (ctx: Ctx, p: string) => { const r = await ctx.call('GET', '/v1/incidents' + p); return { status: r.status, res: r, body: (r.headers.get('content-type') ?? '').includes('json') ? await r.json() as any : null }; };
const ID = (key: string) => publicId(key);
const A = ID('nl-established-a'), B = ID('us-pending-b'), C = ID('gb-review-c'), E = ID('au-settled-e');
/** Imported; A and B published by a person (both pass the checklist), E published anyway by an admin, C in review. */
async function ready(extra: Parameters<typeof setup>[1] = {}) {
  const ctx = await setup({}, extra);
  await importSnapshot(ctx.db, { dir: snapshot().out });
  for (const id of [A, B]) await publishCase(ctx.db, id, { by: 'Tester' });
  await publishCase(ctx.db, E, { by: 'Boss', anyway: true, canOverride: true });
  return ctx;
}
const historyOf = async (ctx: Ctx, id: string) => (await ctx.db.query<any>(`SELECT action, actor, note FROM im_history WHERE case_id = $1 ORDER BY id`, [id])).rows;
const ok200 = async () => new Response('ok', { status: 200 });

describe('audit H1: the preview flags cannot publish on a production server; a mass publication can be undone', () => {
  it('refuses --publish-preview and --publish-established when NODE_ENV=production, unless explicitly allowed', async () => {
    const ctx = await setup();
    const dir = snapshot().out;
    const prod = { NODE_ENV: 'production' } as NodeJS.ProcessEnv;
    await expect(importSnapshot(ctx.db, { dir, publish: 'preview', env: prod })).rejects.toThrow(/refused on a production server/);
    await expect(importSnapshot(ctx.db, { dir, publish: 'established', env: prod })).rejects.toThrow(/refused on a production server/);
    await expect(importSnapshot(ctx.db, { dir, publishEstablished: true, env: prod })).rejects.toThrow(/refused on a production server/);
    expect((await ctx.db.query(`SELECT 1 FROM im_cases`)).rows).toHaveLength(0);          // refused before anything was written
    // The default import is what production runs: everything arrives in review.
    const plain = await importSnapshot(ctx.db, { dir, env: prod });
    expect(plain).toMatchObject({ added: 4, added_published: 0 });
    expect((await pub(ctx, '/cases')).body.total).toBe(0);
    // An operator who knows what the database is may allow it for one command.
    const allowed = await importSnapshot(ctx.db, { dir, publish: 'preview', env: { NODE_ENV: 'production', INCIDENTS_ALLOW_PREVIEW_PUBLISH: '1' } as NodeJS.ProcessEnv });
    expect(allowed.published_existing).toBeGreaterThan(0);
    // Outside production (preview, demo, tests) the flags work as before.
    const other = await setup();
    expect((await importSnapshot(other.db, { dir, publish: 'preview', env: { NODE_ENV: 'development' } as NodeJS.ProcessEnv })).added_published).toBeGreaterThan(0);
  });

  it('bulk "unpublish": admin only, with a reason, with a dry run, logged', async () => {
    const ctx = await setup();
    await importSnapshot(ctx.db, { dir: snapshot().out, publish: 'preview' });
    const published = (await ctx.db.query<{ id: string }>(`SELECT id FROM im_cases WHERE state = 'published' ORDER BY id`)).rows.map((r) => r.id);
    expect(published.length).toBe(3);                                                   // the mistake: three unreviewed cases are public
    const analyst = await staff(ctx, 'analyst'), admin = await staff(ctx, 'admin');
    const ids = [...published, E];                                                      // E was held back by the checklist: not published
    expect((await analyst('POST', '/cases/bulk', { ids, action: 'unpublish', reason: 'Published by mistake by the import.' })).status).toBe(403);
    expect((await analyst('POST', '/cases/bulk', { ids, action: 'unpublish', dry: true })).status).toBe(403);
    expect((await admin('POST', '/cases/bulk', { ids, action: 'unpublish' })).status).toBe(400);            // a reason is required
    const dry = await (await admin('POST', '/cases/bulk', { ids, action: 'unpublish', dry: true })).json() as any;
    expect(dry).toMatchObject({ dry: true, action: 'unpublish', done: 3, skipped: 1 });
    expect(dry.results.find((r: any) => r.id === E)).toMatchObject({ ok: false, error: 'wrong_state' });
    expect((await pub(ctx, '/cases')).body.total).toBe(3);                              // a dry run changes nothing
    const done = await (await admin('POST', '/cases/bulk', { ids, action: 'unpublish', reason: 'Published by mistake by the import.' })).json() as any;
    expect(done).toMatchObject({ dry: false, done: 3, skipped: 1 });
    expect((await pub(ctx, '/cases')).body.total).toBe(0);
    expect((await pub(ctx, `/cases/${published[0]}`)).status).toBe(404);
    expect((await historyOf(ctx, published[0]!)).at(-1)).toMatchObject({ action: 'unpublished', actor: 'The admin', note: 'Published by mistake by the import.' });
    const log = (await ctx.db.query<any>(`SELECT action, detail FROM admin_audit WHERE action LIKE 'unpublished 3 cases%'`)).rows[0];
    expect(log.detail).toMatchObject({ ids: published, reason: 'Published by mistake by the import.' });
    expect((await (await analyst('GET', '')).json() as any).can).toMatchObject({ bulk_unpublish: false });
    expect((await (await admin('GET', '/cases')).json() as any).can).toMatchObject({ bulk_unpublish: true });
  });
});

describe('audit H2: a published case cannot be edited into a state the checklist would not have let through', () => {
  it('answers 409 with the items that would open, and changes nothing', async () => {
    const ctx = await ready();
    const analyst = await staff(ctx, 'analyst');
    const before = await loadCase(ctx.db, A);
    // the sources emptied
    const r1 = await analyst('PUT', `/cases/${A}`, { sources: [] });
    expect(r1.status).toBe(409);
    const j1 = await r1.json() as any;
    expect(j1).toMatchObject({ error: 'checklist_would_open', canOverride: false });
    expect(j1.open.join(' | ')).toMatch(/has no source/);
    expect(j1.open_items.map((x: any) => x.id)).toEqual(expect.arrayContaining(['source', 'status_source']));
    // the summary emptied
    const r2 = await analyst('PUT', `/cases/${A}`, { fields: { summary: '' } });
    expect(r2.status).toBe(409);
    expect((await r2.json() as any).open_items.map((x: any) => x.id)).toEqual(expect.arrayContaining(['required', 'summary']));
    // the organisation's position removed from a matter that is not established
    const r3 = await analyst('PUT', `/cases/${B}`, { fields: { subject_position: null } });
    expect(r3.status).toBe(409);
    expect((await r3.json() as any).open.join(' ')).toMatch(/position is missing/);
    // the legal status moved from established to pending without a position (the status action)
    const r4 = await analyst('POST', `/cases/${A}/status`, { legal_status: 'pending_litigation', status_as_of: '2026-11', source_url: 'https://court.example/doc-1', subject_position: null });
    expect(r4.status).toBe(409);
    expect((await r4.json() as any).open_items.map((x: any) => x.id)).toContain('subject_position');
    // "anyway" is not for an analyst
    expect((await analyst('PUT', `/cases/${A}`, { sources: [], anyway: true })).status).toBe(409);
    // nothing changed: not the case, not its trail, not the public page, not the public list of changes
    expect(await loadCase(ctx.db, A)).toEqual(before);
    expect((await historyOf(ctx, A)).map((h) => h.action)).not.toContain('edited');
    const seen = (await pub(ctx, `/cases/${A}`)).body;
    expect(seen).toMatchObject({ legal_status: 'final_court_ruling', summary: before!.summary });
    expect(seen.sources).toHaveLength(2);
    expect((await pub(ctx, `/cases/${B}`)).body.subject_position).toMatch(/denies/);
    expect((await pub(ctx, '/changes?type=updated')).body.total).toBe(0);
  });

  it('lets an admin save anyway (logged), and leaves every other edit alone', async () => {
    const ctx = await ready();
    const analyst = await staff(ctx, 'analyst'), admin = await staff(ctx, 'admin');
    // an edit that opens nothing goes through as before
    expect((await analyst('PUT', `/cases/${A}`, { fields: { outcome: 'System stopped in 2020.' } })).status).toBe(200);
    // a case in review is not public: any edit is allowed there
    expect((await analyst('PUT', `/cases/${C}`, { sources: [], fields: { summary: '' } })).status).toBe(200);
    // E was published anyway with "position missing" already open: an edit that opens nothing new is not stopped by the old item
    expect((await analyst('PUT', `/cases/${E}`, { fields: { outcome: 'Settled.' } })).status).toBe(200);
    // the admin's override
    const forced = await admin('PUT', `/cases/${B}`, { fields: { subject_position: null }, anyway: true });
    expect(forced.status).toBe(200);
    expect((await forced.json() as any).open.join(' ')).toMatch(/position is missing/);
    const last = (await historyOf(ctx, B)).at(-1)!;
    expect(last).toMatchObject({ action: 'edited_anyway', actor: 'The admin' });
    expect(last.note).toMatch(/Saved although the checklist of this published case now has open items: .*position is missing/);
    const log = (await ctx.db.query<any>(`SELECT action, target, detail FROM admin_audit WHERE action LIKE '%although its checklist now has open items'`)).rows[0];
    expect(log).toMatchObject({ target: B });
    expect(log.detail.open.join(' ')).toMatch(/position is missing/);
    // and through the status action
    const st = await admin('POST', `/cases/${A}/status`, { legal_status: 'pending_litigation', status_as_of: '2026-11', source_url: 'https://court.example/doc-1', anyway: true });
    expect(st.status).toBe(200);
    expect((await historyOf(ctx, A)).at(-1)!.note).toMatch(/Saved although/);
    // the panel is told who may override
    expect((await (await analyst('GET', `/cases/${A}`)).json() as any).can.save_anyway).toBe(false);
    expect((await (await admin('GET', `/cases/${A}`)).json() as any).can.save_anyway).toBe(true);
  });

  it('applying a snapshot difference to a published case is judged the same way', async () => {
    const ctx = await ready();
    const analyst = await staff(ctx, 'analyst'), admin = await staff(ctx, 'admin');
    await importSnapshot(ctx.db, { dir: snapshot(CASES.map((c) => (c.key === 'us-pending-b' ? { ...c, subject_position: null } : c))).out });
    expect((await loadCase(ctx.db, B))!.import_pending.fields.map((f: any) => f.field)).toEqual(['subject_position']);
    const r = await analyst('POST', `/cases/${B}/import-pending`, { action: 'apply' });
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ error: 'checklist_would_open' });
    expect((await pub(ctx, `/cases/${B}`)).body.subject_position).toMatch(/denies/);
    expect((await admin('POST', `/cases/${B}/import-pending`, { action: 'apply', anyway: true })).status).toBe(200);
  });
});

describe('audit M1: only public addresses are ever fetched or saved as a feed', () => {
  it('treats every non-global address as private, in every spelling', () => {
    for (const ip of ['127.0.0.1', '10.0.0.5', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '192.0.0.192', '192.0.2.1', '198.18.0.1', '198.19.255.255', '198.51.100.7', '203.0.113.9', '224.0.0.1', '255.255.255.255',
      '::1', '::', '::ffff:169.254.169.254', '::ffff:a9fe:a9fe', '::ffff:7f00:1', '::ffff:10.0.0.1', '64:ff9b::7f00:1', '64:ff9b::a9fe:a9fe', '64:ff9b:1::1', '2002:7f00:1::', '2002:a9fe:a9fe::1', 'fd00::1', 'fc00::1', 'fe80::1', 'fec0::1', 'ff02::1',
      '2001:db8::1', '[::ffff:7f00:1]', 'not-an-address'])
      expect(privateIp(ip), ip).toBe(true);
    for (const ip of ['93.184.216.34', '8.8.8.8', '172.32.0.1', '100.128.0.1', '198.20.0.1', '::ffff:8.8.8.8', '::ffff:808:808', '64:ff9b::808:808', '2606:4700:4700::1111', '2a00:1450:4001:81b::200e']) expect(privateIp(ip), ip).toBe(false);
  });

  it('refuses such addresses before any request, and fails closed when a name cannot be resolved', async () => {
    for (const u of ['http://localhost/x', 'http://127.0.0.1:8787/admin', 'http://169.254.169.254/latest/meta-data/', 'http://[::ffff:169.254.169.254]/', 'http://[::ffff:7f00:1]/', 'http://2130706433/', 'http://0x7f.1/', 'http://10.0.0.5/',
      'http://[fd00::1]/', 'http://[fe80::1]/', 'http://[::1]:5432/', 'file:///etc/passwd', 'gopher://x/', 'http://metadata.google.internal/', 'http://192.0.0.192/', 'http://198.18.0.1/', 'http://[64:ff9b::7f00:1]/', 'http://app.localhost/'])
      expect(publicHttpUrl(u), u).toBeNull();
    expect(publicHttpUrl('https://example.org/feed')?.hostname).toBe('example.org');
    expect(publicHttpUrl('https://[2606:4700:4700::1111]/')).not.toBeNull();
    const seen: string[] = [];
    const fetcher = async (u: string) => { seen.push(u); return new Response('ok'); };
    // a public name that resolves to a private address (test/setup.ts: *.private-test → 10.1.2.3)
    await expect(safeFetch('https://intranet.private-test/x', fetcher)).rejects.toThrow(/not a public/);
    // a redirect to the metadata address, in the IPv4-mapped spelling
    await expect(safeFetch('https://example.org/a', async (u) => { seen.push(u); return new Response('', { status: 302, headers: { location: 'http://[::ffff:169.254.169.254]/latest/' } }); })).rejects.toThrow(/not a public/);
    expect(seen).toEqual(['https://example.org/a']);
    // the lookup fails: refused (it used to be let through "because the request will fail anyway")
    seen.length = 0;
    setHostResolver(async () => { throw Object.assign(new Error('getaddrinfo EAI_AGAIN'), { code: 'EAI_AGAIN' }); });
    try { await expect(safeFetch('https://example.org/x', fetcher)).rejects.toThrow(/could not be resolved/); }
    finally { setHostResolver(testResolver); }
    expect(seen).toEqual([]);
    expect((await safeFetch('https://example.org/x', fetcher)).status).toBe(200);
  });

  it('does not save a feed that points at this machine or a private network', async () => {
    const ctx = await ready();
    const analyst = await staff(ctx, 'analyst');
    for (const url of ['http://localhost/x', 'http://169.254.169.254/latest/meta-data', 'http://[::ffff:169.254.169.254]/', 'http://10.0.0.5/feed', 'http://[::ffff:7f00:1]/rss', 'http://user:pw@feeds.example/rss']) {
      const r = await analyst('POST', '/feeds', { name: `Feed ${url}`, url, kind: 'rss' });
      expect(r.status, url).toBe(400);
    }
    expect((await ctx.db.query(`SELECT 1 FROM im_feeds WHERE url ~ 'localhost|169\\.254|10\\.0\\.0|ffff|user:pw'`)).rows).toHaveLength(0);
    const good = await analyst('POST', '/feeds', { name: 'A public feed', url: 'https://authority.example/rss', kind: 'rss' });
    expect(good.status).toBe(201);
    const { id } = await good.json() as any;
    expect((await analyst('PUT', `/feeds/${id}`, { url: 'http://127.0.0.1:8787/admin' })).status).toBe(400);
    expect((await ctx.db.query<any>(`SELECT url FROM im_feeds WHERE id = $1`, [id])).rows[0].url).toBe('https://authority.example/rss');
    expect((await analyst('PUT', `/feeds/${id}`, { enabled: false })).status).toBe(200);
  });
});

describe('audit M4: one run at a time, even when it takes longer than the lock', () => {
  it('a second worker that gets the lock does not take up a run that is still being worked on', async () => {
    const ctx = await ready();
    await ctx.db.query(`UPDATE im_feeds SET enabled = false`);
    await ctx.db.query(`INSERT INTO im_feeds (id, name, url, kind, position) VALUES ('slow', 'Slow feed', 'https://slow.example/rss', 'rss', 1)`);
    let active = 0, maxActive = 0, feedFetches = 0, release: () => void = () => {};
    const gate = new Promise<void>((res) => { release = res; });
    const fetcher = async (u: string) => { if (!u.includes('slow.example/rss')) return new Response('', { status: 404 }); feedFetches++; active++; maxActive = Math.max(maxActive, active); await gate; active--; return new Response('<rss><channel></channel></rss>'); };
    const d = { db: ctx.db, cfg: ctx.cfg, ai: null, mail: async () => {}, fetcher, now: () => new Date('2026-12-01T00:05:00Z') };
    const first = runJob(d, INCIDENTS_JOB);
    for (let i = 0; i < 100 && !feedFetches; i++) await new Promise((r) => setTimeout(r, 20));
    expect(feedFetches).toBe(1);                                                          // run 1 is inside its first feed
    expect(await runJob(d, INCIDENTS_JOB)).toBeNull();                                    // the lock is held
    await ctx.db.query(`UPDATE job_locks SET locked_until = now() - interval '1 second' WHERE job = $1`, [INCIDENTS_JOB]);   // the lock runs out under the run
    const second = await runJob(d, INCIDENTS_JOB);                                        // another worker gets the lock …
    expect(second).toMatchObject({ ok: true, stats: { queued: null, ran: null } });       // … and leaves the young run alone
    expect((await ctx.db.query<any>(`SELECT status, stats->>'attempts' AS attempts FROM im_runs`)).rows).toEqual([{ status: 'running', attempts: '1' }]);
    release();
    expect(await first).toMatchObject({ ok: true });
    expect(maxActive).toBe(1);
    expect(feedFetches).toBe(1);
    expect((await ctx.db.query<any>(`SELECT stats->>'attempts' AS attempts FROM im_runs`)).rows).toEqual([{ attempts: '1' }]);
    // A run that really was abandoned (older than the lock) is still taken up again.
    await ctx.db.query(`UPDATE im_runs SET status = 'running', started_at = now() - interval '91 minutes'`);
    expect((await incidentsJob(ctx.db, { fetcher, now: () => new Date('2026-12-10T00:00:00Z'), gapMs: 0 })).ran).toMatchObject({ attempts: 2 });
  });

  it('the lock of a long run is kept alive, and released when the run ends', async () => {
    const ctx = await setup();
    const until = async () => new Date((await ctx.db.query<any>(`SELECT locked_until FROM job_locks WHERE job = 'long-job'`)).rows[0].locked_until).getTime();
    const r = await withJobLock(ctx.db, 'long-job', 1, async () => {
      const a = await until();
      await new Promise((res) => setTimeout(res, 400));
      const b = await until();
      expect((await withJobLock(ctx.db, 'long-job', 1, async () => 'second')).busy).toBe(true);
      return b - a;
    }, { heartbeat: true, everyMs: 60 });
    expect(r.busy).toBe(false);
    expect((r as { value: number }).value).toBeGreaterThan(100);                           // pushed forward while the run worked
    expect((await ctx.db.query(`SELECT 1 FROM job_locks WHERE job = 'long-job'`)).rows).toHaveLength(0);
    // without the heartbeat nothing moves (every other job keeps its fixed lock)
    const fixed = await withJobLock(ctx.db, 'short-job', 1, async () => {
      const at = async () => new Date((await ctx.db.query<any>(`SELECT locked_until FROM job_locks WHERE job = 'short-job'`)).rows[0].locked_until).getTime();
      const a = await at(); await new Promise((res) => setTimeout(res, 150)); return (await at()) - a;
    });
    expect((fixed as { value: number }).value).toBe(0);
  });
});

describe('audit M5: a case made by hand can pass "a source that opens"', () => {
  const filled = { summary: 'A public body used an automated system to select people for checks. A court found that the selection was unlawful and ordered the body to stop using it in that form.', what_the_system_did: 'It scored claimants.',
    date_start: '2020', date_key: '2021', sector: 'social_benefits', system_type: 'risk_scoring_or_fraud_detection', ai_involved: 'rule_based_automation', deployer: 'Example Office', deployer_type: 'public_body', harm_types: ['discrimination'],
    evidence_grade: 'A' };

  it('"Check links now" opens the sources of one case, safely, and the checklist follows', async () => {
    const calls: string[] = [];
    const ctx = await ready({ newsFetcher: async (u: string, init?: RequestInit) => { calls.push(`${init?.method ?? 'GET'} ${u}`); return new URL(u).pathname === '/robots.txt' ? new Response('', { status: 404 }) : new Response('ok', { status: u.includes('gone') ? 404 : 200 }); } });
    const analyst = await staff(ctx, 'analyst');
    const { id } = await (await analyst('POST', '/cases', { title: 'A case made by hand for the audit', country: 'CH' })).json() as any;
    expect((await analyst('PUT', `/cases/${id}`, { fields: filled, sources: [{ url: 'https://court.example/ruling', title: 'Ruling', type: 'court_ruling' }, { url: 'https://court.example/gone' }, { url: 'https://intranet.private-test/doc' }] })).status).toBe(200);
    expect((await analyst('POST', `/cases/${id}/status`, { legal_status: 'final_court_ruling', status_as_of: '2021', source_url: 'https://court.example/ruling' })).status).toBe(200);
    expect((await analyst('POST', `/cases/${id}/reopen`, {})).status).toBe(200);
    let c = await (await analyst('GET', `/cases/${id}`)).json() as any;
    expect(c.checklist.filter((x: any) => !x.ok).map((x: any) => x.id)).toEqual(['source']);     // nobody has seen a source open
    expect((await analyst('POST', `/cases/${id}/publish`, {})).status).toBe(409);
    const r = await analyst('POST', `/cases/${id}/check-links`, {});
    expect(r.status).toBe(200);
    const j = await r.json() as any;
    expect(j).toMatchObject({ checked: 3, ok: 1, broken: 1, unknown: 1, checklist_open: 0 });
    expect(j.results.map((x: any) => [x.url, x.ok])).toEqual([['https://court.example/ruling', true], ['https://court.example/gone', false], ['https://intranet.private-test/doc', null]]);
    expect(calls.some((x) => x.includes('private-test'))).toBe(false);                     // never requested: it resolves to a private address
    expect(j.sources[0]).toMatchObject({ ok: true, http_status: 200, reachable: true });
    expect((await historyOf(ctx, id)).at(-1)).toMatchObject({ action: 'link_check', actor: 'The analyst' });
    expect((await analyst('POST', `/cases/${id}/publish`, {})).status).toBe(200);
    c = await (await analyst('GET', `/cases/${id}`)).json() as any;
    expect(c.state).toBe('published');
    expect((await analyst('POST', '/cases/IM-000000/check-links', {})).status).toBe(404);
    expect(INCIDENT_ADMIN_ROUTES.some(([m, p]) => m === 'POST' && p.endsWith('/check-links'))).toBe(true);   // covered by the 401/403 matrix of the main suite
  });

  it('the monthly check also opens never-checked sources of cases in review (and only those)', async () => {
    const ctx = await ready();
    const analyst = await staff(ctx, 'analyst');
    const { id } = await (await analyst('POST', '/cases', { title: 'Another case made by hand', country: 'CH' })).json() as any;
    await analyst('PUT', `/cases/${id}`, { fields: filled, sources: [{ url: 'https://court.example/new-ruling' }] });
    const calls: string[] = [];
    const r = await runMonthly(ctx.db, { fetcher: async (u: string, init: RequestInit) => { calls.push(`${init.method ?? 'GET'} ${u}`); return new URL(u).pathname === '/robots.txt' ? new Response('', { status: 404 }) : new Response('ok'); }, gapMs: 0 }, { steps: ['links'] });
    expect(calls).toContain('HEAD https://court.example/new-ruling');
    expect(calls.some((x) => x.includes('/doc-5') || x.includes('/doc-6'))).toBe(false);    // C is in review but its sources were seen by the collector: not opened again
    expect(r.totals.links_checked).toBe(6);                                                // five addresses of the three published cases, and the new one
    const c = await loadCase(ctx.db, id);
    expect(c!.sources[0]).toMatchObject({ ok: true, http_status: 200 });
    expect(checklist(c).find((x) => x.id === 'source')!.ok).toBe(true);
  });
});

describe('audit M6 and M7: a failed scheduled run is tried again; "Run now" twice queues one run', () => {
  const quiet = { fetcher: async () => new Response('', { status: 404 }), gapMs: 0 };
  it('re-queues the failed scheduled run once a day while the catch-up window is open', async () => {
    const ctx = await ready();
    await ctx.db.query(`UPDATE im_feeds SET enabled = false`);
    await ctx.db.query(`INSERT INTO im_runs (period, trigger, status, requested_by, finished_at) VALUES ('2026-12', 'scheduled', 'failed', 'scheduler', '2026-12-01T00:10:00Z')`);
    const at = (iso: string) => ({ ...quiet, storageDir: fs.mkdtempSync(path.join(os.tmpdir(), 'im-audit-store-')), now: () => new Date(iso) });
    expect(await incidentsJob(ctx.db, at('2026-12-01T06:00:00Z'))).toEqual({ queued: null, ran: null });      // the same day: not again
    const next = await incidentsJob(ctx.db, at('2026-12-02T00:01:00Z'));                                       // the next day, window open
    expect(next).toMatchObject({ queued: null, retried: 1, ran: { id: 1, trigger: 'scheduled', status: 'completed' } });
    expect((await ctx.db.query(`SELECT 1 FROM im_runs`)).rows).toHaveLength(1);                                // the same run, not a second one
    await ctx.db.query(`UPDATE im_runs SET status = 'failed'`);
    expect((await incidentsJob(ctx.db, at('2026-12-02T09:00:00Z'))).ran).toBeNull();                           // once a day
    expect((await incidentsJob(ctx.db, at('2026-12-03T00:01:00Z'))).ran).toMatchObject({ id: 1, retries: 2 });
    await ctx.db.query(`UPDATE im_runs SET status = 'failed'`);
    expect(await incidentsJob(ctx.db, at('2026-12-04T00:01:00Z'))).toEqual({ queued: null, ran: null });       // the window is closed
  });

  it('allows one waiting or running run only, also when two people press "Run now" at once', async () => {
    const ctx = await ready();
    const analyst = await staff(ctx, 'analyst');
    const rs = await Promise.all([1, 2, 3, 4].map(() => analyst('POST', '/run', {})));
    expect(rs.map((r) => r.status).sort()).toEqual([200, 200, 200, 201]);
    expect((await ctx.db.query(`SELECT 1 FROM im_runs WHERE status IN ('queued','running')`)).rows).toHaveLength(1);
    // the database itself refuses a second open run (migration 037), whatever the application does
    await expect(ctx.db.query(`INSERT INTO im_runs (period, trigger, requested_by) VALUES ('2026-11', 'manual', 'x')`)).rejects.toThrow(/im_runs_open_idx|unique/i);
    // the scheduler finds the manual run open: it is carried out first, the scheduled run is queued at the next tick
    const tick1 = await incidentsJob(ctx.db, { ...quiet, now: () => new Date('2026-12-01T00:01:00Z') });
    expect(tick1).toMatchObject({ queued: null, ran: { trigger: 'manual' } });
    const tick2 = await incidentsJob(ctx.db, { ...quiet, now: () => new Date('2026-12-01T00:02:00Z') });
    expect(tick2).toMatchObject({ queued: expect.any(Number), ran: { trigger: 'scheduled' } });
    expect((await queueRun(ctx.db, { by: 'x', trigger: 'manual' })).created).toBe(true);
    expect((await queueRun(ctx.db, { by: 'y', trigger: 'manual' })).created).toBe(false);
  });
});

describe('audit L1–L12', () => {
  it('L1, L2, L5, L6: bad input is answered with 400, never 500', async () => {
    const ctx = await ready();
    const analyst = await staff(ctx, 'analyst');
    expect((await pub(ctx, '/cases?q=%00ab')).status).toBe(400);
    expect((await pub(ctx, '/cases/IM-%00')).status).toBe(400);
    expect((await analyst('GET', '/cases?q=%00')).status).toBe(400);
    expect((await analyst('PUT', '/feeds/%00', { enabled: false })).status).toBe(400);
    expect((await ctx.call('GET', '/v1/algorithms/systems?body=%00')).status).toBe(400);
    expect((await analyst('PUT', `/cases/${C}`, { fields: { place: 'Lon\u0000don' } })).status).toBe(400);       // a NUL inside a JSON value
    expect((await analyst('PUT', `/cases/${C}`, { fields: 'x' })).status).toBe(400);
    expect((await analyst('PUT', `/cases/${C}`, { fields: null })).status).toBe(400);
    expect((await analyst('PUT', `/cases/${C}`, [])).status).toBe(400);
    // L5: the key is fixed once the case exists
    const moved = await analyst('PUT', `/cases/${C}`, { fields: { key: 'changed-key-by-analyst' } });
    expect(moved.status).toBe(400);
    expect(await moved.json()).toMatchObject({ error: 'key_immutable' });
    expect((await analyst('PUT', `/cases/${C}`, { fields: { key: 'gb-review-c', place: 'Greater London' } })).status).toBe(200);
    expect((await ctx.db.query<any>(`SELECT key, place FROM im_cases WHERE id = $1`, [C])).rows[0]).toEqual({ key: 'gb-review-c', place: 'Greater London' });
    expect((await importSnapshot(ctx.db, { dir: snapshot().out })).added).toBe(0);                             // no duplicate at the next import
    // L6: no user name or password in a published address
    expect(httpUrl('http://user:pw@evil.example/')).toBeNull();
    expect(httpUrl('https://user@evil.example/')).toBeNull();
    expect(httpUrl('https://ok.example/a?b=c')).toBe('https://ok.example/a?b=c');
    expect((await analyst('PUT', `/cases/${C}`, { sources: [{ url: 'http://user:pw@evil.example/' }] })).status).toBe(400);
    expect((await analyst('PUT', `/cases/${C}`, { fields: { related: [{ kind: 'other', url: 'http://user:pw@evil.example/', note: 'n' }] } })).status).toBe(400);
    expect((await analyst('POST', `/cases/${C}/status`, { legal_status: 'reported_only', status_as_of: '2024', source_url: 'http://user:pw@evil.example/' })).status).toBe(400);
  });

  it('L4, L7, L12: a body is cut off at the size limit; a server error is not a dead link; robots.txt 401/403 means no', async () => {
    let produced = 0;
    const big = () => new Response(new ReadableStream({ pull(c) { if (produced > 60e6) return c.close(); produced += 1e6; c.enqueue(new Uint8Array(1e6)); } }));
    const robots404 = (u: string) => new URL(u).pathname === '/robots.txt';
    const reader = politeClient({ fetcher: async (u: string) => (robots404(u) ? new Response('', { status: 404 }) : big()), gapMs: 0 });
    await expect(reader.text('https://example.org/big')).rejects.toThrow(/larger than 6 MB/);
    expect(produced).toBeLessThan(12e6);                                                    // it stopped reading; it used to buffer all 60 MB first
    // L7
    const hits: Record<string, number> = {};
    const flaky = politeClient({ gapMs: 0, fetcher: async (u: string, init: RequestInit) => {
      if (robots404(u)) return new Response('', { status: 404 });
      const n = (hits[u] = (hits[u] ?? 0) + (init.method === 'HEAD' ? 1 : 0));
      if (u.endsWith('/down')) return new Response('', { status: 503 });
      if (u.endsWith('/hiccup')) return new Response('', { status: n === 1 ? 502 : 200 });
      if (u.endsWith('/slow')) throw Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' });
      return new Response('', { status: u.endsWith('/gone') ? 410 : 200 });
    } });
    expect(await flaky.check('https://example.org/down')).toMatchObject({ ok: null, status: 503, note: expect.stringMatching(/server answered with an error/) });
    expect(hits['https://example.org/down']).toBe(2);                                       // tried a second time before giving up
    expect(await flaky.check('https://example.org/hiccup')).toMatchObject({ ok: true, status: 200 });
    expect(await flaky.check('https://example.org/slow')).toMatchObject({ ok: null, note: 'no answer in time' });
    expect(await flaky.check('https://example.org/gone')).toMatchObject({ ok: false, status: 410 });
    // QA F2: a failed lookup is not proof that the host is gone (the name service may be down): could not be judged.
    expect(await flaky.check('https://nobody.nxdomain-test/x')).toMatchObject({ ok: null, network: 'lookup', note: expect.stringMatching(/could not be looked up/) });
    // L12
    const asked: string[] = [];
    const closed = politeClient({ gapMs: 0, fetcher: async (u: string) => { asked.push(u); return robots404(u) ? new Response('Forbidden', { status: 403 }) : new Response('ok'); } });
    expect(await closed.check('https://walled.example/doc')).toMatchObject({ ok: null, note: expect.stringMatching(/robots\.txt/) });
    await expect(closed.text('https://walled.example/rss')).rejects.toThrow(/robots\.txt/);
    expect(asked).toEqual(['https://walled.example/robots.txt']);
  });

  it('L8: a schedule late in the month keeps its whole catch-up window across the month end', () => {
    const s = { ...MONTHLY_DEFAULTS, day: 28 };
    expect(incidentsDue(new Date('2026-11-27T23:59:00Z'), s)).toBeNull();
    expect(incidentsDue(new Date('2026-11-28T00:00:00Z'), s)).toBe('2026-11');
    expect(incidentsDue(new Date('2026-11-30T23:00:00Z'), s)).toBe('2026-11');
    expect(incidentsDue(new Date('2026-12-01T00:00:00Z'), s)).toBeNull();                   // 28 + 3 days ends with the month here
    const long = { ...s, catchupDays: 5 };
    expect(incidentsDue(new Date('2026-12-01T00:30:00Z'), long)).toBe('2026-11');           // it used to be null: the window was cut at the month end
    expect(incidentsDue(new Date('2026-12-02T23:59:00Z'), long)).toBe('2026-11');
    expect(incidentsDue(new Date('2026-12-03T00:00:00Z'), long)).toBeNull();
    expect(incidentsDue(new Date('2027-03-02T12:00:00Z'), { ...s, catchupDays: 3 })).toBe('2027-02');   // February: the 28th plus three days
    expect(incidentsDue(new Date('2026-12-01T00:00:30Z'), MONTHLY_DEFAULTS)).toBe('2026-12');
  });

  it('L9, L11: every public route is rate-limited; dates are validated; the timeline is capped; one case is never served from a cache', async () => {
    const ctx = await ready();
    for (const p of ['/timeline?from=2024-13', '/timeline?to=2024-02-32', '/timeline?from=24', '/changes?month=2026-13', '/changes?month=2026-00']) expect((await pub(ctx, p)).status, p).toBe(400);
    expect((await pub(ctx, '/timeline?from=2020&to=2024-12')).status).toBe(200);
    for (const p of ['/dashboard', '/map', '/timeline', '/changes', `/cases/${A}`]) expect((await pub(ctx, p)).status, p).toBe(200);
    expect((await ctx.db.query<any>(`SELECT hits FROM rate_limits WHERE bucket = 'im-read'`)).rows[0].hits).toBeGreaterThanOrEqual(6);
    await ctx.db.query(`UPDATE rate_limits SET hits = 900 WHERE bucket = 'im-read'`);
    for (const p of ['/dashboard', '/map', '/timeline?events=all', '/changes', `/cases/${A}`, '/meta']) expect((await pub(ctx, p)).status, p).toBe(429);
    await ctx.db.query(`DELETE FROM rate_limits`);
    // the cap
    await ctx.db.query(`INSERT INTO im_timeline (case_id, position, date, event) SELECT $1, 10 + g, '2022', 'Event ' || g FROM generate_series(1, 5005) g`, [A]);
    const all = (await pub(ctx, '/timeline?events=all')).body;
    expect(all.items).toHaveLength(5000);
    expect(all).toMatchObject({ truncated: true, events: 'all' });
    expect((await pub(ctx, '/timeline')).body.truncated).toBeUndefined();
    // caching
    expect((await pub(ctx, `/cases/${A}`)).res.headers.get('cache-control')).toBe('no-cache');
    expect((await pub(ctx, '/cases')).res.headers.get('cache-control')).toBe('public, max-age=60');
    expect((await pub(ctx, '/dashboard')).res.headers.get('cache-control')).toBe('public, max-age=60');
    expect((await pub(ctx, '/meta')).res.headers.get('cache-control')).toBe('public, max-age=300');
  });

  it('L10, L12: tests never write into the real storage folder; the database refuses a source that is not a web address', async () => {
    const ctx = await ready();
    expect(path.resolve(storageRoot()).startsWith(path.resolve('storage') + path.sep)).toBe(false);
    expect(path.resolve(storageRoot())).not.toBe(path.resolve('storage'));
    await expect(ctx.db.query(`INSERT INTO im_sources (case_id, position, url) VALUES ($1, 9, 'javascript:alert(1)')`, [A])).rejects.toThrow(/im_sources_url_http|check constraint/i);
    await ctx.db.query(`INSERT INTO im_sources (case_id, position, url) VALUES ($1, 9, 'HTTPS://court.example/x')`, [A]);
  });
});

describe('audit: the three mutations that survived', () => {
  it('/map has no point for a case that is not published', async () => {
    const ctx = await ready();                                                              // B (Detroit) is published, C (London) is in review; both have coordinates
    const analyst = await staff(ctx, 'analyst');
    expect((await pub(ctx, '/map')).body.points.map((p: any) => p.id)).toEqual([B]);
    expect(JSON.stringify((await pub(ctx, '/map')).body)).not.toContain(C);
    expect((await analyst('POST', `/cases/${B}/unpublish`, { reason: 'Under review again.' })).status).toBe(200);
    expect((await pub(ctx, '/map')).body.points).toEqual([]);
    expect((await pub(ctx, '/map')).body.countries.map((c: any) => c.code).sort()).toEqual(['AU', 'NL']);
    await publishCase(ctx.db, C, { by: 'Tester' });
    expect((await pub(ctx, '/map')).body.points.map((p: any) => p.id)).toEqual([C]);
  });

  it('the monthly archive JSON carries no source or timeline of a case that is not published', async () => {
    const ctx = await ready();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'im-audit-archive-'));
    await moveCaseOut(ctx, B);
    const r = await runMonthly(ctx.db, { fetcher: ok200, storageDir: dir, gapMs: 0, now: () => new Date('2026-11-17T12:00:00Z') }, { steps: ['snapshot'] });
    expect(r.totals.files).toBe(3);
    const file = path.join(dir, 'incident-map', '2026-11', 'aipolicy-ai-incident-map-2026-11-17.json');
    const text = fs.readFileSync(file, 'utf8');
    const json = JSON.parse(text);
    expect(json.cases.map((c: any) => c.id).sort()).toEqual([A, E].sort());
    for (const hidden of [B, C, 'doc-3', 'doc-4', 'doc-5', 'doc-6', 'The complaint is filed']) expect(text, hidden).not.toContain(hidden);
    expect(json.cases.find((c: any) => c.id === A).sources.map((s: any) => s.url)).toEqual(['https://court.example/doc-1', 'https://court.example/doc-2']);
  });

  it('only an admin removes a public correction', async () => {
    const ctx = await ready();
    const analyst = await staff(ctx, 'analyst'), admin = await staff(ctx, 'admin');
    expect((await analyst('POST', `/cases/${A}/corrections`, { note: 'The year of the ruling was corrected from 2020 to 2021.' })).status).toBe(201);
    const cid = (await ctx.db.query<any>(`SELECT id::int AS id FROM im_corrections WHERE case_id = $1`, [A])).rows[0].id;
    expect((await analyst('DELETE', `/cases/${A}/corrections/${cid}`)).status).toBe(403);
    expect((await pub(ctx, `/cases/${A}`)).body.corrections).toHaveLength(1);              // still public
    expect((await admin('DELETE', `/cases/${B}/corrections/${cid}`)).status).toBe(404);     // not through another case
    expect((await admin('DELETE', `/cases/${A}/corrections/${cid}`)).status).toBe(200);
    expect((await pub(ctx, `/cases/${A}`)).body.corrections).toEqual([]);
    expect((await historyOf(ctx, A)).at(-1)).toMatchObject({ action: 'correction_removed', actor: 'The admin' });
  });
});
async function moveCaseOut(ctx: Ctx, id: string) {
  const { moveCase } = await import('../src/incidents/store.js');
  await moveCase(ctx.db, id, 'unpublished', { by: 'Tester', reason: 'Taken down for the test.' });
}

describe('browser audit: search, sorting, paging, the list of changes, grade C', () => {
  const MORE = [
    ...CASES,
    kase('br-metro-f', { country: 'BR', place: 'São Paulo', title: 'Face detection on the metro of São Paulo', deployer: 'Companhia do Metropolitano de São Paulo', sources: [src(11)] }),
    kase('dk-benefits-g', { country: 'DK', title: 'Fraud scoring of benefit claimants', deployer: 'Udbetaling Danmark', place: 'København', sources: [src(12)] }),
    kase('de-schufa-h', { country: 'DE', title: 'Automated credit scoring', deployer: 'Auskunftei Köln', sources: [src(13)] }),
    kase('gb-grade-c-i', { country: 'GB', title: 'Exam grading by an algorithm', evidence_grade: 'C', legal_status: 'final_court_ruling', sources: [src(14, { type: 'press' })] }),            // grade C, but not "reported only"
    kase('gb-grade-c-j', { country: 'GB', title: 'Welfare checks by an algorithm', evidence_grade: 'C', legal_status: 'reported_only', subject_position: 'No public statement found in the sources consulted', sources: [src(15, { type: 'press' })] }),
  ];
  const F = ID('br-metro-f'), G = ID('dk-benefits-g'), H = ID('de-schufa-h');

  it('search ignores accents; the country sort follows the country name; a page beyond the last one is the last page', async () => {
    const ctx = await setup();
    await importSnapshot(ctx.db, { dir: snapshot(MORE).out });
    for (const id of [A, F, G, H]) await publishCase(ctx.db, id, { by: 'Tester' });
    const ids = async (p: string) => (await pub(ctx, p)).body.items.map((i: any) => i.id);
    expect(await ids('/cases?q=sao%20paulo')).toEqual([F]);
    expect(await ids(`/cases?q=${encodeURIComponent('São Paulo')}`)).toEqual([F]);
    expect(await ids('/cases?q=SAO%20PAULO%20metro')).toEqual([F]);
    expect(await ids('/cases?q=kobenhavn')).toEqual([G]);                                   // the place
    expect(await ids('/cases?q=koln')).toEqual([H]);                                        // the deployer
    expect((await pub(ctx, '/export.csv?q=sao%20paulo')).res.headers.get('x-total-count')).toBe('1');
    const analyst = await staff(ctx, 'analyst');
    expect((await (await analyst('GET', '/cases?q=sao%20paulo')).json() as any).total).toBe(1);
    // Denmark (DK) before Germany (DE) by name; by code it was the other way round
    const names = async (p: string) => (await pub(ctx, p)).body.items.map((i: any) => i.country_name);
    expect(await names('/cases?sort=country')).toEqual(['Brazil', 'Denmark', 'Germany', 'Netherlands']);
    expect(await names('/cases?sort=country&dir=desc')).toEqual(['Netherlands', 'Germany', 'Denmark', 'Brazil']);
    const far = (await pub(ctx, '/cases?page=99999&pageSize=3')).body;
    expect(far).toMatchObject({ total: 4, page: 2, pages: 2 });
    expect(far.items).toHaveLength(1);
    expect((await pub(ctx, '/cases?q=nothingmatchesthis&page=9')).body).toMatchObject({ total: 0, page: 1, items: [] });
    expect((await pub(ctx, '/changes?page=400')).body).toMatchObject({ page: 1, total: 4 });
  });

  it('what the import published is the baseline; what a person publishes later is "added"; every filter counts the same lines', async () => {
    const ctx = await setup();
    await importSnapshot(ctx.db, { dir: snapshot(MORE).out, publish: 'preview' });
    const baseline = (await ctx.db.query(`SELECT 1 FROM im_cases WHERE state = 'published'`)).rows.length;
    expect(baseline).toBeGreaterThan(4);
    let ch = (await pub(ctx, '/changes')).body;
    expect(ch).toMatchObject({ total: 0, items: [], months: [], baseline: { cases: baseline, included: false } });
    expect((await pub(ctx, '/dashboard')).body.latest_changes).toEqual([]);
    // a person publishes one more, corrects one, unpublishes one
    const admin = await staff(ctx, 'admin');
    expect((await admin('POST', `/cases/${E}/publish`, { anyway: true })).status).toBe(200);
    expect((await admin('POST', `/cases/${A}/corrections`, { note: 'The year of the ruling was corrected.' })).status).toBe(201);
    expect((await admin('POST', `/cases/${C}/unpublish`, { reason: 'Under review again.' })).status).toBe(200);
    ch = (await pub(ctx, '/changes')).body;
    expect(ch.items.map((i: any) => [i.id, i.change])).toEqual([[A, 'corrected'], [E, 'added']]);     // the withdrawal is of a case that is no longer public
    expect(ch.total).toBe(2);
    expect(ch.months).toHaveLength(1);
    expect(ch.months[0]).toMatchObject({ added: 1, corrected: 1, updated: 0, withdrawn: 0 });
    for (const type of ['added', 'corrected', 'updated', 'status_changed', 'withdrawn']) {
      const t = (await pub(ctx, `/changes?type=${type}`)).body;
      expect(t.total, type).toBe(ch.months[0][type]);                                       // the type filter and the month counts agree
      expect(t.items).toHaveLength(t.total);
      expect(t.months).toEqual(ch.months);
    }
    expect((await pub(ctx, '/dashboard')).body.latest_changes.map((i: any) => i.change)).toEqual(['corrected', 'added']);
    // on request the baseline is listed too, marked
    const all = (await pub(ctx, '/changes?baseline=include')).body;
    expect(all.total).toBe(2 + baseline - 1);                                               // C is no longer public
    expect(all.items.filter((i: any) => i.baseline).length).toBe(baseline - 1);
    expect((await pub(ctx, '/changes?baseline=include&type=added')).body.total).toBe(all.months[0].added);
    expect((await pub(ctx, '/changes?baseline=maybe')).status).toBe(400);
    // the case's own page still says when it entered the map
    expect((await pub(ctx, `/cases/${A}`)).body.history.at(-1)).toMatchObject({ change: 'added', baseline: true });
  });

  // Changed by the owner's decision of 18 November 2026: the public definition of grade C now says "The legal status shown is as those
  // sources report it", so the combination is a warning in the checklist and no longer keeps a case out of the preview.
  it('the preview flags publish a grade C case whatever its status, when it passes the blocking points', async () => {
    const ctx = await setup();
    await importSnapshot(ctx.db, { dir: snapshot(MORE).out, publish: 'preview' });
    const state = async (key: string) => (await ctx.db.query<any>(`SELECT state FROM im_cases WHERE key = $1`, [key])).rows[0].state;
    expect(await state('gb-grade-c-i')).toBe('published');                                  // grade C with "final court ruling": shown as the sources report it
    expect(await state('gb-grade-c-j')).toBe('published');                                  // grade C labelled "reported only"
    expect(await state('nl-established-a')).toBe('published');
    const grades = (await pub(ctx, '/cases?grade=C')).body.items;
    expect(grades.map((i: any) => i.legal_status).sort()).toEqual(['final_court_ruling', 'reported_only']);
    expect((await pub(ctx, `/cases/${ID('gb-grade-c-i')}`)).body.definitions.evidence_grade).toBe('Press or NGO reporting only (at least two independent outlets, or one in-depth investigation). The legal status shown is as those sources report it.');
    expect((await importSnapshot(ctx.db, { dir: snapshot(MORE).out, publish: 'preview' })).published_existing).toBe(0);   // and a second run does not change its mind
  });
});

describe('QA F2: a network or DNS outage does not mark sources broken', () => {
  const robots404 = (u: string) => new URL(u).pathname === '/robots.txt';
  /** Gives each source of a published case its own host, so the run sees several hosts. */
  async function spread(ctx: Ctx) {
    const rows = (await ctx.db.query<any>(`SELECT s.id::int AS id FROM im_sources s JOIN im_cases c ON c.id = s.case_id WHERE c.state = 'published' ORDER BY s.id`)).rows;
    for (const [i, r] of rows.entries()) await ctx.db.query(`UPDATE im_sources SET url = $2, ok = true, http_status = 200, last_checked = '2026-10-01T00:00:00Z', check_note = NULL WHERE id = $1`, [r.id, `https://host${i}.example/doc`]);
    return rows.length;
  }
  it('every lookup fails: nothing is written, the run fails with "network:", previous statuses are kept', async () => {
    const ctx = await ready();
    const n = await spread(ctx);
    expect(n).toBeGreaterThanOrEqual(4);
    const before = (await ctx.db.query<any>(`SELECT id, ok, last_checked FROM im_sources ORDER BY id`)).rows;
    const historyBefore = (await ctx.db.query<any>(`SELECT count(*)::int AS n FROM im_history`)).rows[0].n;
    setHostResolver(async (h) => { throw Object.assign(new Error(`getaddrinfo ENOTFOUND ${h}`), { code: 'ENOTFOUND' }); });
    try {
      await queueRun(ctx.db, { by: 'test', trigger: 'manual' });
      const { executeNextRun } = await import('../src/incidents/monthly.js');
      let res: any = null;
      const run = await executeNextRun(ctx.db, { fetcher: ok200, gapMs: 0, storageDir: fs.mkdtempSync(path.join(os.tmpdir(), 'im-f2-')) }, { onResult: (r) => { res = r; } });
      expect(run!.status).toBe('failed');
      expect(run!.error).toMatch(/^network: /);
      expect(res.network_error).toMatch(/^network: /);
      expect(res.totals.links_broken).toBe(0);
      expect(res.totals.cases_dead_primary_source).toBe(0);
    } finally { setHostResolver(testResolver); }
    expect((await ctx.db.query<any>(`SELECT id, ok, last_checked FROM im_sources ORDER BY id`)).rows).toEqual(before);
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM im_history`)).rows[0].n).toBe(historyBefore);
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM im_cases WHERE dead_primary_source`)).rows[0].n).toBe(0);
  });
  it('connections refused on most hosts: the breaker trips as well; a single unreachable host is only "could not be judged"', async () => {
    const ctx = await ready();
    await spread(ctx);
    const refused = async (u: string) => { if (new URL(u).hostname !== 'host0.example') throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }); return robots404(u) ? new Response('', { status: 404 }) : new Response('ok'); };
    const r = await runMonthly(ctx.db, { fetcher: refused, gapMs: 0 }, { steps: ['links', 'status'] });
    expect(r.status).toBe('failed');
    expect(r.network_error).toMatch(/could not be reached/);
    expect(r.log.some((l) => /status: not run/.test(l.message))).toBe(true);
    // One host down among many that answer: its sources keep their status, the others are written, nothing is flagged.
    const one = async (u: string) => { if (new URL(u).hostname === 'host1.example') throw Object.assign(new Error('getaddrinfo EAI_AGAIN'), { code: 'EAI_AGAIN' }); return robots404(u) ? new Response('', { status: 404 }) : new Response('ok'); };
    const r2 = await runMonthly(ctx.db, { fetcher: one, gapMs: 0 }, { steps: ['links'] });
    expect(r2.status).toBe('completed');
    expect(r2.totals.links_broken).toBe(0);
    const s1 = (await ctx.db.query<any>(`SELECT ok, last_checked FROM im_sources WHERE url = 'https://host1.example/doc'`)).rows[0];
    expect(s1.ok).toBe(true);                                                              // kept, not overwritten
    expect(new Date(s1.last_checked).toISOString()).toBe('2026-10-01T00:00:00.000Z');
    const s0 = (await ctx.db.query<any>(`SELECT last_checked FROM im_sources WHERE url = 'https://host0.example/doc'`)).rows[0];
    expect(new Date(s0.last_checked).toISOString()).not.toBe('2026-10-01T00:00:00.000Z');
  });
});
