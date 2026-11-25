// AI Incident Map: the monthly intake and link check on the shared queue (M4.6), the record-keeping fields and
// periodic review (M2.1, including the link check against REAL local servers, as it will run on the live server), and
// discovery de-duplicated against existing cases with manual-source submission in the admin panel (M2.3).
// The monthly check's own tests (incidents.test.ts, audit-incidents.test.ts) run unchanged on the queue.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { setup } from './helpers.js';
import { testResolver } from './setup.js';
import { hashSecret } from '../src/crypto.js';
import { privateIp, setAddressRule, setHostResolver } from '../src/core/http.js';
import { publicId } from '../src/incidents/validate.js';
import { buildSnapshot } from '../src/incidents/build-snapshot.js';
import { importSnapshot } from '../src/incidents/import.js';
import { publishCase } from '../src/incidents/store.js';
import { runMonthly, incidentsJob, queueRun, adoptRetried } from '../src/incidents/monthly.js';
import { INCIDENT_FEED_TYPE, INCIDENT_LINKS_TYPE } from '../src/incidents/monthly-jobs.js';
import { refreshReviewSchedule } from '../src/incidents/review.js';
import { findDuplicates } from '../src/incidents/dedup.js';
import { retryDead } from '../src/modules/jobs/queue.js';
import { syncReview } from '../src/modules/review/sync.js';
import { runQualityReport } from '../src/jobs/quality-report.js';

process.env.HUB_STORAGE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'im-queue-test-'));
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
  timeline: [{ date: '2021-03-01', event: 'The court rules.', source: 0 }], sources: [src(1), src(2, { type: 'press', publisher: 'Example Daily' })],
  related: [], collector_confidence: 'high', review_note: null, ...over });
const CASES = [
  kase('nl-established-a', { title: 'Court stops the benefits risk scoring of the Example Benefits Office' }),
  kase('us-pending-b', { country: 'US', legal_status: 'pending_litigation', status_as_of: '2026-10-02', date_key: '2026-10-02', deployer: 'Example Police Department', deployer_type: 'police_or_justice',
    subject_position: 'The department denies the allegations, according to its court filing.', sources: [src(3), src(4)] }),
  kase('gb-reported-c', { country: 'GB', legal_status: 'reported_only', evidence_grade: 'C', date_key: '2020-08', status_as_of: '2020-08', subject_position: 'No public statement found in the sources consulted',
    sources: [src(5, { type: 'press' }), src(6, { type: 'press' })], deployer: 'Example Exams Board' }),
  kase('fr-annulled-d', { country: 'FR', legal_status: 'decision_annulled', date_key: '2022-10-20', status_as_of: '2022-10-20', deployer: 'Example Biometrics Inc', deployer_type: 'company', sources: [src(7, { type: 'regulator_decision' })] }),
];
function snapshot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'im-q-research-'));
  fs.writeFileSync(path.join(root, 'SPEC.md'), '# spec');
  fs.mkdirSync(path.join(root, 'europe'));
  fs.writeFileSync(path.join(root, 'europe', 'cases.jsonl'), CASES.map((c) => JSON.stringify(c)).join('\n') + '\n');
  return buildSnapshot(root, '2026-11', fs.mkdtempSync(path.join(os.tmpdir(), 'im-q-snap-')));
}
const ID = (key: string) => publicId(key);
async function ready(extra: Parameters<typeof setup>[1] = {}) {
  const ctx = await setup({}, extra);
  await importSnapshot(ctx.db, { dir: snapshot().out });
  await ctx.db.query(`UPDATE im_feeds SET enabled = false`);
  for (const k of ['nl-established-a', 'us-pending-b', 'gb-reported-c', 'fr-annulled-d']) await publishCase(ctx.db, ID(k), { by: 'Tester', anyway: true, canOverride: true });
  return ctx;
}
async function staff(ctx: Ctx, role: string) {
  const email = `${role}@x.org`;
  await ctx.db.query(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,$4,false) ON CONFLICT DO NOTHING`, [email, `The ${role}`, role, await hashSecret('correct horse battery')]);
  const res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email, password: 'correct horse battery' }) });
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
  return (method: string, p: string, body?: unknown, o: { raw?: Uint8Array; type?: string } = {}) => ctx.app.request('/admin/api/incidents' + p, { method,
    headers: { 'content-type': o.type ?? 'application/json', cookie, ...W }, body: (o.raw as BodyInit | undefined) ?? (body === undefined ? undefined : JSON.stringify(body)) });
}
const q = async (ctx: Ctx, sql: string, p: unknown[] = []) => (await ctx.db.query<any>(sql, p)).rows;
const rss = (items: { title: string; link: string; date?: string }[]) => `<?xml version="1.0"?><rss version="2.0"><channel><title>t</title>${items.map((i) =>
  `<item><title>${i.title}</title><link>${i.link}</link><pubDate>${i.date ?? 'Mon, 09 Nov 2026 10:00:00 GMT'}</pubDate></item>`).join('')}</channel></rss>`;
const NOW = new Date('2026-11-17T12:00:00Z');

describe('Incident Map monthly check on the shared queue (M4.6)', () => {
  it('one job per feed and per host; attempts and the stored feed; candidates only; a server error retried then dead-lettered', async () => {
    const ctx = await ready();
    await ctx.db.query(`INSERT INTO im_feeds (id, name, publisher, url, kind, position) VALUES ('q-rss', 'Feed', 'Authority', 'https://feed.example/rss', 'rss', 1), ('q-down', 'Down', 'Down', 'https://down.example/rss', 'rss', 2)`);
    let down = 0;
    const fetcher = async (u: string) => {
      const url = new URL(u);
      if (url.pathname === '/robots.txt') return new Response('', { status: 404 });
      if (u === 'https://feed.example/rss') return new Response(rss([{ title: 'Regulator fines a company over an algorithm used in hiring', link: 'https://feed.example/n/1' }]), { headers: { 'content-type': 'application/rss+xml' } });
      if (u === 'https://down.example/rss') { down++; return new Response('nope', { status: 503 }); }
      return new Response('ok', { status: url.pathname.endsWith('doc-1') ? 404 : 200 });
    };
    const before = await q(ctx, `SELECT id, state, title FROM im_cases ORDER BY id`);
    const r = await runMonthly(ctx.db, { fetcher, now: () => NOW, gapMs: 0 }, { by: 'test' });
    expect(r.feeds.map((f) => [f.feed_id, f.status, f.new_candidates])).toEqual([['q-rss', 'ok', 1], ['q-down', 'failed', 0]]);
    expect(down).toBe(2);                                                                  // a 503 is tried once more
    const jobs = await q(ctx, `SELECT type, status, attempts, dead_at IS NOT NULL AS dead, idempotency_key FROM intel_jobs WHERE type IN ($1,$2) ORDER BY id`, [INCIDENT_FEED_TYPE, INCIDENT_LINKS_TYPE]);
    expect(jobs.filter((j) => j.type === INCIDENT_FEED_TYPE).map((j) => [j.status, j.attempts, j.dead])).toEqual([['succeeded', 1, false], ['failed', 2, true]]);
    expect(jobs.filter((j) => j.type === INCIDENT_LINKS_TYPE).map((j) => j.idempotency_key)).toEqual([expect.stringMatching(/^incident-links:2026-11:court\.example:adhoc-/)]);   // one host, one job
    expect(r.totals).toMatchObject({ links_checked: 7, links_broken: 1, candidates_new: 1 });
    expect((await q(ctx, `SELECT s.legacy_id, a.ok FROM src_attempts a JOIN src_sources s ON s.id = a.source_id ORDER BY a.id`))).toEqual([{ legacy_id: 'q-rss', ok: true }, { legacy_id: 'q-down', ok: false }, { legacy_id: 'q-down', ok: false }]);
    expect(await q(ctx, `SELECT url, collection_method FROM doc_documents WHERE url LIKE 'https://feed.example%'`)).toEqual([{ url: 'https://feed.example/rss', collection_method: 'connector' }]);
    expect((await q(ctx, `SELECT url, origin, state FROM im_candidates`))).toEqual([{ url: 'https://feed.example/n/1', origin: 'feed', state: 'new' }]);
    expect(await q(ctx, `SELECT id, state, title FROM im_cases ORDER BY id`)).toEqual(before);        // nothing published, edited or unpublished
    // A dead-letter retry after the run: a new check is queued (the job itself has no run to report to).
    await retryDead(ctx.db, { type: INCIDENT_FEED_TYPE }, 'Valon Hasanaj');
    const runId = await adoptRetried(ctx.db);
    expect((await q(ctx, `SELECT trigger, status, requested_by FROM im_runs WHERE id = $1`, [runId]))[0]).toEqual({ trigger: 'manual', status: 'queued', requested_by: 'dead-letter retry (automation centre)' });
  });

  it('a run taken up again does not read its feeds twice (idempotency key per feed, period and run)', async () => {
    const ctx = await ready();
    await ctx.db.query(`INSERT INTO im_feeds (id, name, url, kind, position) VALUES ('q-rss', 'Feed', 'https://feed.example/rss', 'rss', 1)`);
    let reads = 0;
    const fetcher = async (u: string) => { if (u === 'https://feed.example/rss') { reads++; return new Response(rss([{ title: 'An algorithm decided', link: 'https://feed.example/n/9' }])); } return new Response('', { status: new URL(u).pathname === '/robots.txt' ? 404 : 200 }); };
    const run = (await queueRun(ctx.db, { by: 'test', trigger: 'manual' })).run;
    await incidentsJob(ctx.db, { fetcher, gapMs: 0, now: () => new Date('2026-11-20T10:00:00Z') });
    expect(reads).toBe(1);
    await ctx.db.query(`UPDATE im_runs SET status = 'running', started_at = now() - interval '91 minutes' WHERE id = $1`, [run.id]);
    const again = await incidentsJob(ctx.db, { fetcher, gapMs: 0, now: () => new Date('2026-11-20T12:00:00Z') });
    expect(again.ran).toMatchObject({ id: run.id, attempts: 2, candidates_new: 1 });
    expect(reads).toBe(1);
    expect(await q(ctx, `SELECT count(*)::int AS n FROM intel_jobs WHERE type = $1`, [INCIDENT_FEED_TYPE])).toEqual([{ n: 1 }]);
  });
});

describe('Incident Map record-keeping and periodic review (M2.1)', () => {
  it('next review by status group (settings), overdue cases become review tasks and data-quality issues; marking reviewed moves it on', async () => {
    const ctx = await ready();
    await ctx.db.query(`UPDATE im_cases SET first_published_at = '2025-01-10T00:00:00Z'`);
    await refreshReviewSchedule(ctx.db, { now: NOW });
    const due = Object.fromEntries((await q(ctx, `SELECT key, to_char(next_review_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS d, review_overdue FROM im_cases`)).map((r) => [r.key, [r.d, r.review_overdue]]));
    expect(due).toEqual({ 'nl-established-a': ['2026-01-10', true], 'us-pending-b': ['2025-07-10', true], 'gb-reported-c': ['2026-01-10', true], 'fr-annulled-d': ['2027-01-10', false] });
    // Admins change the intervals; analysts may not.
    const admin = await staff(ctx, 'admin'), analyst = await staff(ctx, 'analyst');
    expect((await analyst('PUT', '/settings', { reviewMonths: { established: 36 } })).status).toBe(403);
    const set = await admin('PUT', '/settings', { reviewMonths: { established: 36, reported: 24 } });
    expect(set.status).toBe(200);
    expect((await set.json() as any).settings.reviewMonths).toEqual({ alleged_or_pending: 6, established: 36, reported: 24, not_upheld: 24 });
    await refreshReviewSchedule(ctx.db, { now: NOW });
    expect((await q(ctx, `SELECT key FROM im_cases WHERE review_overdue ORDER BY key`)).map((r) => r.key)).toEqual(['us-pending-b']);
    // The overdue case is a review task and a data-quality issue.
    await syncReview(ctx.db);
    expect(await q(ctx, `SELECT queue, subject_id, kind, automation_class, link FROM rev_tasks WHERE queue = 'incident_review_due' AND state <> 'resolved'`)).toEqual([
      { queue: 'incident_review_due', subject_id: ID('us-pending-b'), kind: 'editorial_review', automation_class: 'A', link: `#/incident-map/case/${ID('us-pending-b')}` }]);
    await runQualityReport(ctx.db);
    expect(await q(ctx, `SELECT subject_id, check_id FROM qa_issues WHERE detail LIKE 'periodic review overdue%'`)).toEqual([{ subject_id: ID('us-pending-b'), check_id: 'outdated' }]);
    // Assign a reviewer (a member of staff with access to the Incident Map) and mark the case reviewed.
    const people = (await (await admin('GET', '/reviewers')).json() as any).items;
    const who = people.find((p: any) => p.name === 'The analyst');
    expect((await admin('PUT', `/cases/${ID('us-pending-b')}/reviewer`, { reviewer_id: who.id })).status).toBe(200);
    const done = await (await analyst('POST', `/cases/${ID('us-pending-b')}/reviewed`, { note: 'Docket checked: still pending.' })).json() as any;
    expect(done).toMatchObject({ ok: true, reviewer: 'The analyst', last_reviewed_by: 'The analyst', review_overdue: false });
    expect(new Date(done.next_review_at).getTime()).toBeGreaterThan(Date.now() + 150 * 864e5);
    expect((await q(ctx, `SELECT action, note FROM im_history WHERE case_id = $1 ORDER BY id DESC LIMIT 1`, [ID('us-pending-b')]))[0]).toEqual({ action: 'reviewed', note: 'Periodic review: Docket checked: still pending.' });
    expect((await (await admin('GET', '/cases?review=overdue')).json() as any).total).toBe(0);
    await syncReview(ctx.db);
    expect(await q(ctx, `SELECT count(*)::int AS n FROM rev_tasks WHERE queue = 'incident_review_due' AND state <> 'resolved'`)).toEqual([{ n: 0 }]);
    // None of it is public.
    const pub = await (await ctx.call('GET', `/v1/incidents/cases/${ID('us-pending-b')}`)).text();
    expect(pub).not.toMatch(/reviewer|next_review|last_reviewed|review_overdue|The analyst/);
  });

  describe('the link check against real local servers (as on the live server)', () => {
    let a: http.Server, b: http.Server, port = 0, portB = 0, closedPort = 0;
    const seen: string[] = [];
    beforeAll(async () => {
      const handler: http.RequestListener = (req, res) => {
        seen.push(`${req.method} ${req.headers.host}${req.url}`);
        if (req.url === '/robots.txt') { res.statusCode = req.headers.host?.startsWith('closed-robots') ? 403 : 404; return res.end(); }
        const code = Number(/^\/(\d{3})/.exec(req.url ?? '')?.[1] ?? 200);
        if (req.url === '/head-refused' && req.method === 'HEAD') { res.statusCode = 405; return res.end(); }
        res.statusCode = req.url === '/head-refused' ? 200 : code; res.end('x');
      };
      a = http.createServer(handler); b = http.createServer(handler);
      await new Promise<void>((r) => a.listen(0, '127.0.0.1', r)); await new Promise<void>((r) => b.listen(0, '127.0.0.1', r));
      port = (a.address() as AddressInfo).port; portB = (b.address() as AddressInfo).port;
      const c = http.createServer(); await new Promise<void>((r) => c.listen(0, '127.0.0.1', r)); closedPort = (c.address() as AddressInfo).port; await new Promise<void>((r) => c.close(() => r()));
    });
    afterAll(() => { a.close(); b.close(); });
    afterEach(() => { setHostResolver(testResolver); setAddressRule(null); });

    it('opens the addresses over the network through the pinned client; 5xx, 401/403 and robots stay "not judged"; a broken link is a 4xx', async () => {
      const ctx = await ready();
      // Names that only this stub resolver knows, all pointing at 127.0.0.1 (no fetcher: the real client and sockets).
      setAddressRule((ip) => ip !== '127.0.0.1' && privateIp(ip));
      setHostResolver(async (h) => (/\.live\.test$/.test(h) ? [{ address: '127.0.0.1', family: 4 }] : testResolver(h)));
      const urls: Record<string, string> = {
        [`https://court.example/doc-1`]: `http://ok.live.test:${port}/200`, [`https://court.example/doc-2`]: `http://ok.live.test:${port}/404`,
        [`https://court.example/doc-3`]: `http://five.live.test:${portB}/503`, [`https://court.example/doc-4`]: `http://five.live.test:${portB}/403`,
        [`https://court.example/doc-5`]: `http://closed-robots.live.test:${port}/200`, [`https://court.example/doc-6`]: `http://ok.live.test:${port}/head-refused`,
        [`https://court.example/doc-7`]: `http://gone.live.test:${closedPort}/x`,
      };
      for (const [from, to] of Object.entries(urls)) await ctx.db.query(`UPDATE im_sources SET url = $2 WHERE url = $1`, [from, to]);
      const r = await runMonthly(ctx.db, { gapMs: 0, now: () => NOW }, { steps: ['links'] });
      expect(r.network_error ?? null).toBeNull();
      const v = Object.fromEntries((await q(ctx, `SELECT url, ok, http_status, check_note, last_checked IS NOT NULL AS checked FROM im_sources`)).map((s) => [new URL(s.url).host.split('.')[0] + new URL(s.url).pathname, s]));
      expect(v['ok/200']).toMatchObject({ ok: true, http_status: 200, checked: true });
      expect(v['ok/404']).toMatchObject({ ok: false, http_status: 404 });
      expect(v['five/503']).toMatchObject({ ok: null, http_status: 503, check_note: expect.stringMatching(/server answered with an error/) });
      expect(v['five/403']).toMatchObject({ ok: null, http_status: 403, check_note: expect.stringMatching(/refuses automatic readers/) });
      expect(v['closed-robots/200']).toMatchObject({ ok: null, check_note: expect.stringMatching(/robots\.txt/) });
      expect(v['ok/head-refused']).toMatchObject({ ok: true, http_status: 200 });               // HEAD refused, GET opens it
      expect(v['gone/x']).toMatchObject({ checked: false });                                    // connection refused: not judged, previous status kept
      expect(seen).toContain(`HEAD ok.live.test:${port}/200`);
      expect(seen.some((s) => s.startsWith('HEAD closed-robots'))).toBe(false);
      // One job per host, and the cases' "last checked" dates follow.
      expect((await q(ctx, `SELECT item FROM im_run_items WHERE kind = 'links' ORDER BY position`)).map((x) => x.item).sort()).toEqual([`closed-robots.live.test:${port}`, `gone.live.test:${closedPort}`, `five.live.test:${portB}`, `ok.live.test:${port}`].sort());
      await refreshReviewSchedule(ctx.db);
      expect((await q(ctx, `SELECT count(*)::int AS n FROM im_cases WHERE last_checked_at IS NOT NULL`))[0].n).toBe(3);   // the fourth case's only source was not reached
    });

    it('every host unreachable: the circuit breaker writes nothing', async () => {
      const ctx = await ready();
      setHostResolver(async (h) => (/\.live\.test$/.test(h) ? [{ address: '127.0.0.1', family: 4 }] : testResolver(h)));
      setAddressRule((ip) => ip !== '127.0.0.1' && privateIp(ip));
      const rows = await q(ctx, `SELECT s.id::int AS id FROM im_sources s ORDER BY s.id`);
      for (const [i, s] of rows.entries()) await ctx.db.query(`UPDATE im_sources SET url = $2, ok = true, last_checked = '2026-10-01T00:00:00Z' WHERE id = $1`, [s.id, `http://h${i}.live.test:${closedPort}/doc`]);
      const before = await q(ctx, `SELECT id, ok, last_checked FROM im_sources ORDER BY id`);
      const r = await runMonthly(ctx.db, { gapMs: 0, now: () => NOW }, { steps: ['links'] });
      expect(r.network_error).toMatch(/^network: /);
      expect(await q(ctx, `SELECT id, ok, last_checked FROM im_sources ORDER BY id`)).toEqual(before);
    });
  });
});

describe('Incident Map discovery: duplicates and manual sources (M2.3)', () => {
  it('the intake drops exact duplicates (address, normalised address) and flags possible ones (title, deployer and date)', async () => {
    const ctx = await ready();
    await ctx.db.query(`INSERT INTO im_feeds (id, name, url, kind, position) VALUES ('q-rss', 'Feed', 'https://feed.example/rss', 'rss', 1)`);
    const feed = rss([
      { title: 'Ruling on automated decision-making in benefits', link: 'https://COURT.example/doc-1/' },                                   // a case's source, other spelling
      { title: 'Court stops the benefits risk scoring of the Example Benefits Office!', link: 'https://feed.example/n/title' },           // the same title as a case
      { title: 'New lawsuit: Example Police Department and its face recognition algorithm', link: 'https://feed.example/n/deployer' },    // the deployer of a case, within the window
      { title: 'Example Exams Board publishes its algorithm audit', link: 'https://feed.example/n/old', date: 'Mon, 09 Nov 2026 10:00:00 GMT' },   // deployer, but the case is from 2020
    ]);
    const fetcher = async (u: string) => (u === 'https://feed.example/rss' ? new Response(feed) : new Response('', { status: new URL(u).pathname === '/robots.txt' ? 404 : 200 }));
    const r = await runMonthly(ctx.db, { fetcher, now: () => NOW, gapMs: 0 }, { steps: ['intake'] });
    expect(r.feeds[0]).toMatchObject({ matched: 4, new_candidates: 3, already_known: 1 });
    const c = Object.fromEntries((await q(ctx, `SELECT url, possible_duplicates FROM im_candidates`)).map((x) => [x.url.split('/').pop(), x.possible_duplicates]));
    expect(c.title).toEqual([expect.objectContaining({ kind: 'title', case_id: ID('nl-established-a') })]);
    expect(c.deployer).toEqual([expect.objectContaining({ kind: 'deployer_date', case_id: ID('us-pending-b') })]);
    expect(c.old).toEqual([]);
    // Promoting a possible duplicate needs a confirmation; the review task says why.
    const analyst = await staff(ctx, 'analyst');
    const cand = (await q(ctx, `SELECT id::int AS id FROM im_candidates WHERE url LIKE '%/title'`))[0].id;
    expect((await analyst('POST', '/cases', { title: 'Another', country: 'NL', candidate_id: cand })).status).toBe(409);
    await syncReview(ctx.db);
    expect((await q(ctx, `SELECT risk, reasons FROM rev_tasks WHERE queue = 'incident_candidate' AND legacy_id = $1`, [String(cand)]))[0]).toMatchObject({ risk: 'high', reasons: expect.arrayContaining(['Possible duplicate of an existing case or candidate']) });
    const made = await analyst('POST', '/cases', { title: 'A different matter', country: 'NL', candidate_id: cand, confirm_not_duplicate: true });
    expect(made.status).toBe(201);
    expect((await q(ctx, `SELECT state FROM im_cases WHERE id = $1`, [(await made.json() as any).id]))[0].state).toBe('candidate');
    expect((await findDuplicates(ctx.db, { url: 'https://court.example/DOC-1' })).exact).toBeNull();   // paths keep their case
    expect((await findDuplicates(ctx.db, { url: 'https://Court.Example/doc-1#p2' })).exact).toMatchObject({ kind: 'url_key', case_id: ID('nl-established-a') });
  });

  it('a person submits an address or uploads a document: stored, a candidate with its source, in the review queue; duplicates refused', async () => {
    const calls: string[] = [];
    const ctx = await ready({ newsFetcher: async (u: string, init?: RequestInit) => { calls.push(`${init?.method ?? 'GET'} ${u}`); return new URL(u).pathname === '/robots.txt' ? new Response('', { status: 404 })
      : new Response('<html><head><title>Ombudsman report on an algorithm</title></head><body><p>The ombudsman examined the algorithm used by the city to rank housing applications.</p></body></html>', { headers: { 'content-type': 'text/html' } }); } });
    const analyst = await staff(ctx, 'analyst'), editor = await staff(ctx, 'editor');
    expect((await editor('POST', '/candidates/submit', { url: 'https://ombuds.example/report' })).status).toBe(403);   // area "reports" only
    expect((await analyst('POST', '/candidates/submit', { url: 'http://127.0.0.1/admin' })).status).toBe(400);
    const res = await analyst('POST', '/candidates/submit', { url: 'https://ombuds.example/report?utm_source=x', note: 'Sent by a researcher.' });
    expect(res.status).toBe(201);
    const sub = await res.json() as any;
    expect(sub).toMatchObject({ url: 'https://ombuds.example/report', title: 'Ombudsman report on an algorithm', storage: 'metadata_only', matched_keywords: ['algorithm'] });
    expect((await q(ctx, `SELECT d.collection_method, v.storage_policy FROM doc_documents d JOIN doc_versions v ON v.document_id = d.id WHERE d.id = $1`, [sub.document_id]))).toEqual([{ collection_method: 'manual', storage_policy: 'metadata_only' }]);
    expect((await q(ctx, `SELECT origin, submitted_by, note, state, document_id::text AS d FROM im_candidates WHERE id = $1`, [sub.id]))[0]).toEqual({ origin: 'manual', submitted_by: 'The analyst', note: 'Sent by a researcher.', state: 'new', d: sub.document_id });
    // The same address again (any spelling): refused, nothing fetched.
    const n = calls.length;
    const again = await analyst('POST', '/candidates/submit', { url: 'https://OMBUDS.example/report/' });
    expect(again.status).toBe(409);
    expect((await again.json() as any).match).toMatchObject({ kind: 'url_key', candidate_id: sub.id });
    expect(calls.length).toBe(n);
    // A case's own source: refused.
    expect((await analyst('POST', '/candidates/submit', { url: 'https://court.example/doc-3' })).status).toBe(409);
    // Keeping a copy only when the submitter confirms the terms permit it.
    const kept = await (await analyst('POST', '/candidates/submit', { url: 'https://ombuds.example/other', keep_copy: true })).json() as any;
    expect(kept.storage).toBe('raw_stored');
    // An uploaded document is kept (restricted), with an internal address; the same file twice is refused.
    const pdfLike = new TextEncoder().encode('Minutes: the council discussed the algorithm of the Example Benefits Office used to select households.');
    const up = await analyst('POST', '/candidates/upload?title=Council%20minutes&name=minutes.txt&published=2021-04-01', undefined, { raw: pdfLike, type: 'text/plain' });
    expect(up.status).toBe(201);
    const u = await up.json() as any;
    expect(u).toMatchObject({ url: expect.stringMatching(/^upload:sha256:[0-9a-f]{64}$/), storage: 'raw_stored', title: 'Council minutes' });
    expect((await q(ctx, `SELECT storage_class, collection_method FROM doc_documents WHERE id = $1`, [u.document_id]))[0]).toEqual({ storage_class: 'restricted', collection_method: 'manual' });
    expect(u.possible_duplicates).toEqual([expect.objectContaining({ kind: 'deployer_date', case_id: ID('nl-established-a') })]);
    expect((await analyst('POST', '/candidates/upload?name=minutes.txt', undefined, { raw: pdfLike, type: 'text/plain' })).status).toBe(409);
    expect((await analyst('POST', '/candidates/upload', undefined, { raw: new Uint8Array([1, 2]), type: 'application/x-msdownload' })).status).toBe(415);
    // In the review queue, never published; a case started from an upload gets no source until an editor adds a public one.
    await syncReview(ctx.db);
    expect((await q(ctx, `SELECT count(*)::int AS n FROM rev_tasks WHERE queue = 'incident_candidate' AND state <> 'resolved'`))[0].n).toBe(3);
    const list = await (await analyst('GET', '/candidates?origin=manual')).json() as any;
    expect(list.total).toBe(3);
    const fromUpload = await analyst('POST', '/cases', { title: 'Council minutes case', country: 'NL', candidate_id: u.id, confirm_not_duplicate: true });
    expect(fromUpload.status).toBe(201);
    const made = (await q(ctx, `SELECT state, status_source_url, (SELECT count(*)::int FROM im_sources s WHERE s.case_id = c.id) AS sources FROM im_cases c WHERE id = $1`, [(await fromUpload.json() as any).id]))[0];
    expect(made).toEqual({ state: 'candidate', status_source_url: null, sources: 0 });
    expect((await ctx.call('GET', '/v1/incidents/cases?q=Council')).status).toBe(200);
    expect(JSON.stringify(await (await ctx.call('GET', '/v1/incidents/cases?pageSize=100')).json())).not.toContain('Council minutes');
  });
});
