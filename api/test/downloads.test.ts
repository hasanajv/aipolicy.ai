// Bulk data downloads are free for anyone signed in with a free reader account (owner decision 4 of 8 Dec 2026;
// src/account/downloads.ts readerDownload): a visitor who is not signed in gets 401 sign_in_required, signed-in readers
// are served (recorded, limited per reader), download tickets, the limits, and DOWNLOADS_OPEN=1 (anonymous downloads,
// not recorded, limited per address). The content of the files is tested with each database (intel, algorithms, incidents,
// monthly); those tests also check their Excel files against the gate, with real data behind them.
import { describe, it, expect } from 'vitest';
import { setup, ticketFor } from './helpers.js';
import { ANON_DOWNLOADS_PER_MINUTE, DOWNLOADS, ticketUrl, TICKET_SECONDS } from '../src/account/downloads.js';
import { hashSecret } from '../src/crypto.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const linkToken = (text: string) => /\/account\/\?token=([A-Za-z0-9_-]+)/.exec(text)![1]!;
async function signIn(ctx: Ctx, email: string) {
  await ctx.callAnon('POST', '/v1/account/login', { email });
  const { token } = await (await ctx.callAnon('POST', '/v1/account/session', { token: linkToken(ctx.sent.at(-1)!.text) })).json() as { token: string };
  const id = (await ctx.db.query<{ user_id: string }>('SELECT user_id FROM reader_sessions ORDER BY created_at DESC LIMIT 1')).rows[0]!.user_id;
  return { token, id, auth: { authorization: `Bearer ${token}` } };
}
const GATED = ['/v1/intel/export.csv', '/v1/intel/export.json', '/v1/intel/dataset/download', '/v1/intel/dataset/download?format=csv',
  '/v1/algorithms/export.csv', '/v1/algorithms/dataset', '/v1/incidents/export.csv', '/v1/incidents/dataset',
  '/v1/enforcement/export.csv', '/v1/enforcement/export.xlsx',
  '/v1/impact-assessments/export.csv', '/v1/impact-assessments/export.xlsx',
  '/v1/enforcement/export.json', '/v1/impact-assessments/export.json',
  '/v1/evaluations/export.csv', '/v1/evaluations/export.xlsx', '/v1/evaluations/export.json',
  '/v1/standards-implementation/export.csv', '/v1/standards-implementation/export.xlsx', '/v1/standards-implementation/export.json',
  '/v1/accountability/export.csv', '/v1/accountability/export.xlsx', '/v1/accountability/export.json',   // M3.0 observatories (Enforcement, Impact Assessments, Evaluations, Standards Implementation, Accountability): CSV, Excel, JSON
  '/v1/governance-implementation/codebook.csv', '/v1/governance-implementation/codebook.xlsx', '/v1/governance-implementation/codebook.json',   // Governance Implementation (migration 146):
  '/v1/governance-implementation/observations.csv', '/v1/governance-implementation/observations.xlsx', '/v1/governance-implementation/observations.json',   // the codebook and the confirmed observations
  // Download for R (migration 215) on every dataset, JSON where it was missing, and the Bias Registry's aggregate tables
  '/v1/intel/export.r.zip', '/v1/intel/institutions/export.json', '/v1/algorithms/export.json', '/v1/algorithms/export.r.zip', '/v1/incidents/export.json', '/v1/incidents/export.r.zip',
  ...['enforcement', 'impact-assessments', 'evaluations', 'standards-implementation', 'accountability'].map((d) => `/v1/${d}/export.r.zip`),
  // aipolicy 2.0 Phase 3: the observatories' two record datasets on the scaffold (unlisted until the owner approves; gated all the same)
  ...['ai-models', 'research-publications'].flatMap((d) => ['csv', 'xlsx', 'json', 'r.zip'].map((f) => `/v1/${d}/export.${f}`)),
  '/v1/governance-implementation/codebook.r.zip', '/v1/governance-implementation/observations.r.zip',
  '/v1/registry/aggregates.csv', '/v1/registry/aggregates.xlsx', '/v1/registry/aggregates.json', '/v1/registry/aggregates.r.zip'];
// Every other bulk download of the API (observatory datasets added since, e.g. by the scaffold), so none is left out.
for (const p of Object.keys(DOWNLOADS)) if (!GATED.some((g) => g.split('?')[0] === p)) GATED.push(p);

describe('bulk downloads need a free reader account', () => {
  it('refuses every bulk download to a visitor who is not signed in — with a bad token or ticket too — and records nothing', async () => {
    const ctx = await setup({ TRUST_PROXY: '1' });
    let n = 0;
    const from = () => ({ 'x-forwarded-for': `198.51.100.${n++ % 250}` });
    expect(GATED.map((p) => p.split('?')[0]).filter((p, i, a) => a.indexOf(p) === i).sort()).toEqual(Object.keys(DOWNLOADS).sort());
    for (const p of GATED) {
      for (const headers of [{}, { authorization: 'Bearer ' + 'x'.repeat(43) }, { authorization: 'Basic abc' }] as Record<string, string>[]) {
        const res = await ctx.callAnon('GET', p, undefined, { ...headers, ...from() });
        expect(res.status, p).toBe(401);
        expect(res.headers.get('cache-control'), p).toBe('no-store');
        expect((await res.json() as any).error, p).toBe('sign_in_required');
      }
      expect((await ctx.callAnon('GET', `${p}${p.includes('?') ? '&' : '?'}ticket=nonsense`, undefined, from())).status, p).toBe(401);
    }
    expect((await ctx.db.query('SELECT 1 FROM reader_downloads')).rows).toHaveLength(0);
  });

  it('serves every bulk download to a signed-in reader with a free account (the file, or the honest 404 of a dataset with nothing to download yet)', async () => {
    const ctx = await setup();
    const r = await signIn(ctx, 'free@example.org');
    let reader = r;
    for (const [i, p] of GATED.entries()) {
      if (i && i % 50 === 0) reader = await signIn(ctx, `free${i}@example.org`);   // the per-reader limit (60 a minute) is tested below
      const res = await ctx.callAnon('GET', p, undefined, reader.auth);
      expect([200, 404], p).toContain(res.status);
      expect(await res.text(), p).not.toContain('sign_in_required');
    }
    const csv = await ctx.callAnon('GET', '/v1/intel/export.csv', undefined, r.auth);
    expect(csv.status).toBe(200);
    expect(csv.headers.get('content-type')).toMatch(/text\/csv/);
    expect(csv.headers.get('content-disposition')).toMatch(/attachment/);
    expect((await csv.text()).replace(/^\uFEFF/, '').split(/\r?\n/)[0]).toMatch(/,/);
    // A free account is enough: no subscription is involved.
    expect((await ctx.db.query('SELECT 1 FROM reader_downloads WHERE user_id = $1', [r.id])).rows.length).toBeGreaterThan(0);
  });

  it('with DOWNLOADS_OPEN=1 serves an anonymous visitor (a deployment whose sign-in cannot operate yet), records nothing', async () => {
    const ctx = await setup({ DOWNLOADS_OPEN: '1' });
    const csv = await ctx.callAnon('GET', '/v1/intel/export.csv');
    expect(csv.status).toBe(200);
    expect(csv.headers.get('content-disposition')).toMatch(/attachment/);
    for (const p of ['/v1/intel/export.json', '/v1/algorithms/export.csv', '/v1/incidents/export.csv', '/v1/enforcement/export.csv', '/v1/governance-implementation/codebook.csv'])
      expect((await ctx.callAnon('GET', p)).status, p).toBe(200);
    expect((await ctx.db.query('SELECT 1 FROM reader_downloads')).rows).toHaveLength(0);
  });

  it('leaves the AI Law Provision Matrix CSV public (a page table, not a database download)', async () => {
    const ctx = await setup();
    expect((await ctx.callAnon('GET', '/v1/law-provisions/matrix.csv')).status).toBe(200);
  });

  it('leaves reading public: lists, search, single records and the metadata of the datasets', async () => {
    const ctx = await setup();
    for (const p of ['/v1/intel/records', '/v1/intel/stats', '/v1/intel/dataset', '/v1/algorithms/systems', '/v1/algorithms/meta', '/v1/algorithms/methodology', '/v1/incidents/cases', '/v1/incidents/meta', '/v1/incidents/methodology', '/v1/account/methods'])
      expect((await ctx.callAnon('GET', p)).status, p).toBe(200);
  });

  it('serves a signed-in reader, keeps the file out of shared caches and records the download without an address', async () => {
    const ctx = await setup();
    const r = await signIn(ctx, 'reader@example.org');
    const csv = await ctx.callAnon('GET', '/v1/intel/export.csv?country=DE&q=strategy&page=2', undefined, r.auth);
    expect(csv.status).toBe(200);
    expect(csv.headers.get('content-type')).toMatch(/text\/csv/);
    expect(csv.headers.get('cache-control')).toBe('private, no-store');
    expect((await ctx.callAnon('GET', '/v1/intel/export.json', undefined, r.auth)).status).toBe(200);
    expect((await ctx.callAnon('GET', '/v1/algorithms/export.csv?kind=official_register', undefined, r.auth)).status).toBe(200);
    expect((await ctx.callAnon('GET', '/v1/incidents/export.csv', undefined, r.auth)).status).toBe(200);
    // Nothing to download yet (no snapshot, no monthly run): the gate lets the reader through to the honest 404.
    for (const p of ['/v1/algorithms/dataset', '/v1/incidents/dataset', '/v1/intel/dataset/download']) expect((await ctx.callAnon('GET', p, undefined, r.auth)).status, p).toBe(404);
    // A refused request (bad filter) is not a download.
    expect((await ctx.callAnon('GET', '/v1/algorithms/export.csv?sort=bogus', undefined, r.auth)).status).toBe(400);

    const rows = (await ctx.db.query<any>('SELECT user_id, database, format, filters FROM reader_downloads ORDER BY id')).rows;
    expect(rows).toEqual([
      { user_id: r.id, database: 'intel', format: 'csv', filters: { country: 'DE', q: 'strategy', page: '2' } },
      { user_id: r.id, database: 'intel', format: 'json', filters: {} },
      { user_id: r.id, database: 'algorithms', format: 'csv', filters: { kind: 'official_register' } },
      { user_id: r.id, database: 'incidents', format: 'csv', filters: {} },
    ]);
    const columns = (await ctx.db.query<{ column_name: string }>(`SELECT column_name FROM information_schema.columns WHERE table_name = 'reader_downloads'`)).rows.map((c) => c.column_name).sort();
    expect(columns).toEqual(['database', 'downloaded_at', 'filters', 'format', 'id', 'user_id']);   // no IP address, no user agent

    // Signed out, the session no longer opens a download (sign in again); deleting the account removes its download records.
    const again = await signIn(ctx, 'reader@example.org');
    await ctx.callAnon('POST', '/v1/account/logout', undefined, r.auth);
    expect((await ctx.callAnon('GET', '/v1/intel/export.csv', undefined, r.auth)).status).toBe(401);
    expect((await ctx.db.query('SELECT 1 FROM reader_downloads')).rows).toHaveLength(4);
    expect((await ctx.callAnon('DELETE', '/v1/account/me', undefined, again.auth)).status).toBe(200);
    expect((await ctx.db.query('SELECT 1 FROM reader_downloads')).rows).toHaveLength(0);
  });

  it('issues a ticket only to a signed-in reader and only for a download', async () => {
    const ctx = await setup();
    const r = await signIn(ctx, 'reader@example.org');
    expect((await ctx.callAnon('POST', '/v1/account/download-ticket', { path: '/v1/intel/export.csv' })).status).toBe(401);
    for (const path of ['/v1/intel/records', '/v1/account/me', '/admin/api/intel/records', 'https://evil.example/v1/intel/export.csv', '//evil.example/v1/intel/export.csv', 'v1/intel/export.csv', '/v1/intel/export.csv/../records', ''])
      expect((await ctx.callAnon('POST', '/v1/account/download-ticket', { path }, r.auth)).status, path).toBe(400);
    expect((await ctx.callAnon('POST', '/v1/account/download-ticket', { path: '/v1/intel/export.csv', extra: 1 }, r.auth)).status).toBe(400);

    const res = await ctx.callAnon('POST', '/v1/account/download-ticket', { path: '/v1/intel/export.csv?kind=legal&country=DE' }, r.auth);
    expect(res.status).toBe(200);
    const body = await res.json() as { url: string; expires_in: number };
    expect(body.expires_in).toBe(TICKET_SECONDS);
    expect(body.url).toMatch(/^\/v1\/intel\/export\.csv\?country=DE&kind=legal&ticket=[0-9a-f-]{36}\.\d{10}\.[A-Za-z0-9_-]{43}$/);
    expect(body.url).not.toContain(r.token);
    // The ticket opens the file by a plain request, in any order of the same filters, more than once while it lasts.
    const ticket = new URL(body.url, 'http://x').searchParams.get('ticket')!;
    for (const url of [body.url, `/v1/intel/export.csv?ticket=${ticket}&kind=legal&country=DE`]) {
      const dl = await ctx.callAnon('GET', url);
      expect(dl.status).toBe(200);
      expect(dl.headers.get('content-type')).toMatch(/text\/csv/);
    }
    const rows = (await ctx.db.query<any>('SELECT user_id, database, format, filters FROM reader_downloads')).rows;
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({ user_id: r.id, database: 'intel', format: 'csv', filters: { country: 'DE', kind: 'legal' } });   // the ticket itself is not kept
    expect(JSON.stringify((await ctx.db.query('SELECT * FROM reader_downloads')).rows)).not.toContain(ticket.split('.')[2]);
  });

  it('counts no download for a ticket that is expired, altered, for another file or filter, or of an account that is gone', async () => {
    const ctx = await setup();
    const a = await signIn(ctx, 'a@example.org');
    const b = await signIn(ctx, 'b@example.org');
    const secret = ctx.cfg.hashSecret;
    const good = ticketUrl(secret, a.id, '/v1/intel/export.csv?country=DE')!;
    const ticket = new URL(good, 'http://x').searchParams.get('ticket')!;
    const [id, exp, sig] = ticket.split('.') as [string, string, string];
    expect((await ctx.callAnon('GET', good)).status).toBe(200);

    // A ticket that does not hold opens nothing (401 sign_in_required) and nothing is recorded.
    const count = async () => (await ctx.db.query<{ n: number }>('SELECT count(*)::int AS n FROM reader_downloads')).rows[0]!.n;
    const refused = async (url: string, why: string) => { const before = await count(); const res = await ctx.callAnon('GET', url); expect(res.status, why).toBe(401); expect(await count(), why).toBe(before); };
    await refused(`/v1/intel/export.csv?country=FR&ticket=${ticket}`, 'another filter');
    await refused(`/v1/intel/export.csv?ticket=${ticket}`, 'no filter');
    await refused(`/v1/intel/export.csv?country=DE&kind=legal&ticket=${ticket}`, 'an added filter');
    await refused(`/v1/intel/export.json?country=DE&ticket=${ticket}`, 'another format');
    await refused(`/v1/incidents/export.csv?country=DE&ticket=${ticket}`, 'another database');
    await refused(`/v1/intel/export.csv?country=DE&ticket=${b.id}.${exp}.${sig}`, "another reader's id");
    await refused(`/v1/intel/export.csv?country=DE&ticket=${id}.${Number(exp) + 600}.${sig}`, 'a later expiry');
    await refused(`/v1/intel/export.csv?country=DE&ticket=${id}.${exp}.${sig.slice(0, -1)}${sig.endsWith('A') ? 'B' : 'A'}`, 'an altered signature');
    await refused(`/v1/intel/export.csv?country=DE&ticket=${id}.${exp}`, 'a cut ticket');
    // Signed with another secret.
    await refused(ticketUrl(Buffer.alloc(32, 7), a.id, '/v1/intel/export.csv?country=DE')!, 'another key');
    // Expired: issued just over two minutes ago. It worked while it lasted and does not work afterwards.
    const old = Date.now() - (TICKET_SECONDS + 1) * 1000;
    await refused(ticketUrl(secret, a.id, '/v1/intel/export.csv?country=DE', old)!, 'expired');
    expect((await ctx.callAnon('GET', ticketUrl(secret, a.id, '/v1/intel/export.csv?country=DE', old + 5000)!)).status).toBe(200);
    // A ticket never opens anything but a download.
    expect(ticketUrl(secret, a.id, '/v1/account/me')).toBeNull();
    // The account is deleted: its outstanding ticket dies with it.
    const bTicket = ticketUrl(secret, b.id, '/v1/intel/export.csv')!;
    expect((await ctx.callAnon('GET', bTicket)).status).toBe(200);
    await ctx.callAnon('DELETE', '/v1/account/me', undefined, b.auth);
    await refused(bTicket, 'deleted account');
  });

  it('limits anonymous downloads per address while DOWNLOADS_OPEN=1', async () => {
    const ctx = await setup({ TRUST_PROXY: '1', DOWNLOADS_OPEN: '1' });
    let ok = 0, limited = 0;
    for (let i = 0; i < ANON_DOWNLOADS_PER_MINUTE + 4; i++) {
      const s = (await ctx.callAnon('GET', '/v1/intel/export.json?country=XK', undefined, { 'x-forwarded-for': '203.0.113.7' })).status;
      if (s === 200) ok++; else if (s === 429) limited++;
    }
    expect(ok).toBe(ANON_DOWNLOADS_PER_MINUTE);
    expect(limited).toBe(4);
    expect((await ctx.callAnon('GET', '/v1/intel/export.json', undefined, { 'x-forwarded-for': '203.0.113.8' })).status).toBe(200);   // another address is not affected
    expect((await ctx.db.query('SELECT 1 FROM reader_downloads')).rows).toHaveLength(0);
  });

  it('limits downloads per reader, wherever the requests come from', async () => {
    const ctx = await setup({ TRUST_PROXY: '1' });
    const r = await signIn(ctx, 'reader@example.org');
    const other = await signIn(ctx, 'other@example.org');
    let ok = 0, limited = 0;
    for (let i = 0; i < 64; i++) {
      // A new address every time: the per-address limits of the routes never apply; the per-reader limit does.
      const s = (await ctx.callAnon('GET', '/v1/intel/export.json?country=XK', undefined, { ...r.auth, 'x-forwarded-for': `203.0.113.${i}` })).status;
      if (s === 200) ok++; else if (s === 429) limited++;
    }
    expect(ok).toBe(60);
    expect(limited).toBe(4);
    expect((await ctx.callAnon('GET', '/v1/intel/export.json', undefined, { ...other.auth, 'x-forwarded-for': '203.0.113.200' })).status).toBe(200);   // another reader is not affected
    expect((await ctx.db.query<{ n: number }>('SELECT count(*)::int AS n FROM reader_downloads WHERE user_id = $1', [r.id])).rows[0]!.n).toBe(60);
    expect(await ticketFor(ctx, '/v1/intel/export.csv')).toContain('ticket=');
  });

  it('carries the page to return to in the sign-in link, and only a path on the site', async () => {
    const ctx = await setup();
    expect((await ctx.callAnon('POST', '/v1/account/login', { email: 'r@example.org', next: '/intelligence-hub/regulations/?country=DE&status=in_force' })).status).toBe(202);
    expect(ctx.sent.at(-1)!.text).toMatch(/\/account\/\?token=[A-Za-z0-9_-]+&next=%2Fintelligence-hub%2Fregulations%2F%3Fcountry%3DDE%26status%3Din_force\n/);
    for (const next of ['https://evil.example/', '//evil.example/', 'javascript:alert(1)', '/a b', '/\\evil.example'])
      expect((await ctx.callAnon('POST', '/v1/account/login', { email: 'r@example.org', next })).status, next).toBe(400);
    expect(ctx.sent).toHaveLength(1);
  });

  it('shows staff the 30-day counts by database and format, never who; staff exports stay as they were', async () => {
    const ctx = await setup();
    const a = await signIn(ctx, 'a@example.org'), b = await signIn(ctx, 'b@example.org');
    for (const [r, p] of [[a, '/v1/intel/export.csv'], [a, '/v1/intel/export.csv?country=DE'], [b, '/v1/intel/export.json'], [b, '/v1/incidents/export.csv']] as const)
      expect((await ctx.callAnon('GET', p, undefined, r.auth)).status).toBe(200);
    await ctx.db.query(`INSERT INTO reader_downloads (user_id, database, format, downloaded_at) VALUES ($1, 'algorithms', 'xlsx', now() - interval '31 days')`, [a.id]);   // too old to count
    const W = { 'x-admin-request': '1', 'content-type': 'application/json' };
    expect((await ctx.app.request('/admin/api/automation/databases', { headers: W })).status).toBe(401);
    await ctx.db.query(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ('boss@x.org', 'Boss', 'admin', $1, false)`, [await hashSecret('correct horse battery')]);
    const login = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: W, body: JSON.stringify({ email: 'boss@x.org', password: 'correct horse battery' }) });
    const cookie = (login.headers.get('set-cookie') ?? '').split(';')[0]!;
    const view = await (await ctx.app.request('/admin/api/automation/databases', { headers: { ...W, cookie } })).json() as any;
    expect(view.downloads).toEqual({ days: 30, total: 4, readers: 2, rows: [
      { database: 'incidents', format: 'csv', n: 1, readers: 1 }, { database: 'intel', format: 'csv', n: 2, readers: 1 }, { database: 'intel', format: 'json', n: 1, readers: 1 }] });
    expect(JSON.stringify(view.downloads)).not.toMatch(/example\.org|[0-9a-f]{8}-[0-9a-f]{4}-/);
    // A reader session never opens the admin panel, and the staff cookie is not a reader session for downloads (refused,
    // not counted).
    expect((await ctx.app.request('/admin/api/automation/databases', { headers: { ...W, ...a.auth } })).status).toBe(401);
    expect((await ctx.app.request('/v1/intel/export.csv', { headers: { cookie } })).status).toBe(401);
    expect((await ctx.db.query<{ n: number }>('SELECT count(*)::int AS n FROM reader_downloads')).rows[0]!.n).toBe(5);
  });
});
