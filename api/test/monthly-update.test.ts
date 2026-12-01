// The owner's "Run monthly update" (docs/MONTHLY-UPDATE.md): the whole update run offline with fixtures (no network:
// a fake fetcher), checked to publish nothing; one run at a time; cancel; taken up again after a worker stops; the
// admin routes and roles; the report workbook; and the configuration-centre switch that holds the scheduled collectors
// while maintenance jobs keep running.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { buildSnapshot } from '../src/algorithms/build-snapshot.js';
import { importSnapshot } from '../src/algorithms/import.js';
import { queueRefresh } from '../src/algorithms/refresh.js';
import { queueRun as queueIncidentRun, INCIDENTS_JOB } from '../src/incidents/monthly.js';
import type { Adapter } from '../src/algorithms/adapters/types.js';
import { claimNext } from '../src/modules/jobs/queue.js';
import { ensureRegisteredTypes } from '../src/modules/jobs/registry.js';
import { startRun, driveMonthlyUpdate, tickMonthlyUpdate, requestCancel, stepsOf, getRun, STEPS, MU_STEP_TYPE, GATE_KEY, collectorsGated, type MuDeps } from '../src/jobs/monthly-update.js';
import { publishedCounts, REPORT_TARGET_IDS, REGISTRY_REPORT_TARGETS } from '../src/jobs/monthly-update-report.js';
import { RUN_DATASETS } from '../src/jobs/monthly-update.js';
import { tick, runJob, nextRunOf, COLLECTOR_JOBS, JOBS } from '../src/worker.js';

process.env.HUB_STORAGE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'monthly-update-test-'));
type Ctx = Awaited<ReturnType<typeof setup>>;
const q = async (ctx: Ctx, sql: string, p: unknown[] = []) => (await ctx.db.query<any>(sql, p)).rows;

// ---------------------------------------------------------------- fixtures
const S = 'xx-register';
const row = (o: Record<string, unknown>) => ({
  source_id: S, source_record_id: 'r1', entry_url: 'https://register.example/r1', retrieved_at: '2026-11-17T10:00:00Z', jurisdiction: 'NL', level: 'local', public_body: 'Gemeente Utrecht',
  public_body_type: 'municipality', name_original: 'Parkeercontrole', language: 'nl', description_original: 'Scanauto controleert kentekens.', status: 'in_use', start_date: '2021-03',
  policy_area: 'transport_and_mobility', policy_area_basis: 'source_field', function: 'image_or_video_analysis', function_basis: 'rule', technology: 'computer_vision', technology_basis: 'rule',
  automation_level: 'human_decides_with_support', automation_basis: 'rule', ...o });
const ROWS = [row({}), row({ source_record_id: 'r2', name_original: 'Tweede' }), row({ source_record_id: 'r3', name_original: 'Derde' }), row({ source_record_id: 'r4', name_original: 'Vierde' })];
const strip = ({ source_id: _s, ...r }: Record<string, unknown>) => r;
/** The register's adapter returns one entry more than the register holds: the comparison finds it and writes nothing. */
const ADAPTERS: Record<string, Adapter> = { x: { name: 'fake register', sources: [S], run: async (c) => {
  const g = await c.get('https://register.example/data.json');
  return { rows: { [S]: [...ROWS, row({ source_record_id: 'r5', name_original: 'Nieuw systeem' })].map(strip) }, raw: [{ name: 'data.json', url: g.url, data: g.data, contentType: g.contentType }] };
} } };
const rss = (items: { title: string; link: string }[]) => `<?xml version="1.0"?><rss version="2.0"><channel><title>t</title>${items.map((i) =>
  `<item><title>${i.title}</title><link>${i.link}</link><pubDate>Mon, 09 Nov 2026 10:00:00 GMT</pubDate></item>`).join('')}</channel></rss>`;
const CMA = JSON.stringify({ results: [
  { title: 'Algorithmic pricing: market investigation', link: '/cma-cases/algo-pricing', public_timestamp: '2026-10-01T10:00:00Z' },
  { title: 'BT / TalkTalk merger inquiry', link: '/cma-cases/bt-talktalk', public_timestamp: '2026-10-02T10:00:00Z' },
] });
const calls: string[] = [];
const fetcher = (async (u: string) => {
  calls.push(u);
  const url = new URL(u);
  if (url.pathname === '/robots.txt') return new Response('', { status: 404 });
  if (u.startsWith('https://cma.example/api/search.json')) return new Response(CMA, { headers: { 'content-type': 'application/json' } });
  if (u === 'https://feed.example/rss') return new Response(rss([{ title: 'Regulator fines a company over an algorithm used in hiring', link: 'https://feed.example/n/1' }]), { headers: { 'content-type': 'application/rss+xml' } });
  if (u === 'https://register.example/data.json') return new Response(JSON.stringify({ rows: 5 }), { headers: { 'content-type': 'application/json' } });
  return new Response('not here', { status: 404 });
}) as any;

async function ready(overrides: Record<string, string> = {}, mail?: (m: any) => Promise<void>) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mu-register-'));
  fs.mkdirSync(path.join(root, 'europe'), { recursive: true });
  fs.writeFileSync(path.join(root, 'SPEC.md'), '# spec');
  fs.writeFileSync(path.join(root, 'europe', 'sources.json'), JSON.stringify([{ id: S, name: 'Register (test)', owner: 'Owner', jurisdiction: 'NL', level: 'national', url: 'https://register.example/', data_url: 'https://register.example/data.json',
    format: 'json', licence: 'CC0', first_published: '2023', entries_in_source: 4, entries_ingested: 4, ingested: true, not_ingested_reason: null, retrieved_at: '2026-11-17T10:00:00Z', sha256: 'ab',
    machine_readable: true, automation_feasibility: 'high', fields_available: ['name_original'], field_coverage: { rows: 4 } }]));
  fs.writeFileSync(path.join(root, 'europe', 'entries.jsonl'), ROWS.map((r) => JSON.stringify(r)).join('\n'));
  fs.writeFileSync(path.join(root, 'europe', 'coverage.json'), '[]'); fs.writeFileSync(path.join(root, 'europe', 'failed.json'), '[]');
  const ctx = await setup(overrides, mail ? { mail } : {});
  await importSnapshot(ctx.db, { dir: buildSnapshot(root, '2026-11', fs.mkdtempSync(path.join(os.tmpdir(), 'mu-snap-'))).out });
  await ctx.db.query(`UPDATE algo_sources SET refresh_mode = 'automatic', refresh_enabled = true WHERE id = $1`, [S]);
  // Incident Map: one feed that answers, one that does not.
  await ctx.db.query(`INSERT INTO im_feeds (id, name, publisher, url, kind, position) VALUES ('q-rss', 'Feed', 'Authority', 'https://feed.example/rss', 'rss', 1), ('q-gone', 'Gone feed', 'Authority', 'https://gone.example/rss', 'rss', 2)`);
  // Enforcement: one source that answers (an API, one item matches the keyword rules), one whose page is gone.
  await ctx.db.query(`INSERT INTO src_sources (id, name, country, category, official, authority_tier, authority_basis, origin, added_by, connector, connector_config, collection, access, enabled, datasets, institution) VALUES
    ('test-cma-cases','CMA cases (test)','GB','regulator',true,1,'manual','code','test','api_json',$1::jsonb,'automatic','public',true,'{enforcement}','Competition and Markets Authority'),
    ('test-gone-news','Regulator news (test)','FR','regulator',true,1,'manual','code','test','html_listing',$2::jsonb,'automatic','public',true,'{enforcement}','CNIL')`,
    [JSON.stringify({ url: 'https://cma.example/api/search.json', rowsPath: 'results', mapping: { url: 'link', title: 'title', published: 'public_timestamp', key: 'link' } }),
      JSON.stringify({ url: 'https://gone.example/en/news', linkPattern: '/en/' })]);
  await ctx.db.query(`INSERT INTO obs_dataset_sources (dataset, source_id, collect, added_by) VALUES ('enforcement', 'test-cma-cases', true, 'test'), ('enforcement', 'test-gone-news', true, 'test')`);
  // Hub discovery of each country's institutions was done this month: nothing is due (a real run asks Wikidata for each).
  await ctx.db.query(`UPDATE countries SET discovered_at = now()`);
  return ctx;
}

/** The test's clock and the hands of the other workers: time passes between ticks, retries become due. */
function world(ctx: Ctx) {
  let clock = new Date('2026-12-01T09:00:00Z');
  const deps: MuDeps = { cfg: ctx.cfg, ai: null, mail: async () => {}, fetcher, now: () => clock, gapMs: 0, registerAdapters: ADAPTERS, stepBudgetMs: 30_000 };
  const between = async () => { clock = new Date(clock.getTime() + 30 * 60_000); await ctx.db.query(`UPDATE intel_jobs SET run_after = now() WHERE status = 'queued' AND run_after > now()`); };
  return { deps, between };
}

const publicState = async (ctx: Ctx) => ({
  counts: await publishedCounts(ctx.db),
  register: await q(ctx, `SELECT id, name_original, withdrawn_at, hidden_at FROM algo_systems ORDER BY id`),
  snapshots: await q(ctx, `SELECT id FROM algo_snapshots ORDER BY id`),
  cases: await q(ctx, `SELECT id, state FROM im_cases ORDER BY id`),
  observatories: await q(ctx, `SELECT id FROM obs_records WHERE state <> 'candidate' ORDER BY id`),
  proposals: await q(ctx, `SELECT id FROM intel_proposals WHERE status = 'approved'`),
  relationships: await q(ctx, `SELECT id FROM rel_relationships WHERE status = 'confirmed'`),
  governance: await q(ctx, `SELECT id FROM gov_observations WHERE review_state = 'confirmed'`),
});

describe('Run monthly update', () => {
  it('runs every step of the eleven datasets offline with fixtures, publishes nothing and reports per dataset', async () => {
    const ctx = await ready();
    const { deps, between } = world(ctx);
    const before = await publicState(ctx);
    const admin = await staffCaller(ctx, 'admin', 'Valon Hasanaj');
    const start = await admin('POST', '/monthly-update/start');
    expect(start.status).toBe(201);
    const id = (await start.json() as any).run.id;
    // The plan is there at once; AI steps wait for the AI switch (AI is paused on a new server).
    const planned = await stepsOf(ctx.db, id);
    expect(planned.map((s) => s.key)).toEqual(STEPS.map((s) => s.key));
    expect(planned.filter((s) => s.kind === 'ai').map((s) => s.status)).toEqual(['waiting_for_ai', 'waiting_for_ai', 'waiting_for_ai']);

    await driveMonthlyUpdate(ctx.db, deps, { maxTicks: 200, between });
    const run = (await getRun(ctx.db, id))!;
    expect(['completed', 'partial']).toContain(run.status);
    const steps = await stepsOf(ctx.db, id);
    expect(steps.filter((s) => !['succeeded', 'waiting_for_ai', 'timed_out'].includes(s.status)).map((s) => [s.key, s.status, s.error])).toEqual([]);
    // Every step ran as a job of the shared queue with its idempotency key, one after the other.
    const jobs = await q(ctx, `SELECT idempotency_key, status FROM intel_jobs WHERE type = $1 ORDER BY id`, [MU_STEP_TYPE]);
    expect(jobs.length).toBeGreaterThanOrEqual(STEPS.filter((s) => s.kind !== 'ai').length);
    expect(jobs.every((j) => /^monthly-update:\d+:[a-z-]+:\d+$/.test(j.idempotency_key) && j.status === 'succeeded')).toBe(true);

    // Nothing was published, edited or applied; the public state is exactly as before.
    const after = await publicState(ctx);
    expect(after).toEqual(before);
    // …and the new items wait for review.
    expect(await q(ctx, `SELECT title, state, origin FROM obs_records WHERE dataset = 'enforcement'`)).toEqual([{ title: 'Algorithmic pricing: market investigation', state: 'candidate', origin: 'collector:test-cma-cases' }]);
    expect(await q(ctx, `SELECT url, state FROM im_candidates`)).toEqual([{ url: 'https://feed.example/n/1', state: 'new' }]);
    expect(calls.some((u) => u.startsWith('https://register.example/data.json'))).toBe(true);
    expect(calls.every((u) => !/openai|anthropic/.test(u))).toBe(true);   // no AI provider was called

    // The report: per dataset, in plain English, with links into the review lists.
    const report = run.report;
    expect(report.published_by_this_run).toBe(0);
    // Every target a run works is reported, each once: the ten databases, then every tracker and Provision Matrix target
    // of the Target Registry (derived: a newly registered tracker is in the report from its first run).
    const databases = ['accountability', 'algorithm-register', 'bias-registry', 'enforcement', 'evaluations', 'governance-implementation', 'impact-assessments', 'incident-map', 'law-and-standards', 'standards-implementation'];
    const reported = report.datasets.map((d: any) => d.id);
    expect(new Set(reported).size).toBe(reported.length);
    expect([...reported].sort()).toEqual([...REPORT_TARGET_IDS].sort());
    expect(reported.slice(0, databases.length).sort()).toEqual(databases);
    for (const id of RUN_DATASETS) expect(reported, `run target ${id} is in the report`).toContain(id);
    expect(REGISTRY_REPORT_TARGETS.length).toBeGreaterThanOrEqual(14);
    // the trackers' collector jobs are counted: per tracker, and once each in the totals
    const trackers = report.datasets.filter((d: any) => REGISTRY_REPORT_TARGETS.some((t) => t.id === d.id));
    const dbTried = report.datasets.filter((d: any) => databases.includes(d.id)).reduce((n: number, d: any) => n + d.sources.tried, 0);
    const trackerJobs = Number((await q(ctx, `SELECT count(*)::int AS n FROM intel_jobs WHERE type = ANY($1::text[]) AND (idempotency_key LIKE $2 OR payload @> $3::jsonb)`,
      [[...new Set(REGISTRY_REPORT_TARGETS.flatMap((t) => (t.collector.kind === 'jobs' ? t.collector.jobTypes : [])))], `%:run-${run.id}`, JSON.stringify({ monthly_update: run.id })]))[0].n);
    expect(report.totals.sources_tried).toBe(dbTried + trackerJobs);
    expect(trackers.reduce((n: number, d: any) => n + d.sources.tried, 0)).toBeGreaterThanOrEqual(trackerJobs);
    for (const d of trackers) expect(d).toMatchObject({ published_at_start: d.published_now, summary: expect.any(String) });
    const ds = (k: string) => report.datasets.find((d: any) => d.id === k);
    // The tracker's own linked sources (registered from the Hub's sources during the run) answer 404 here, like the test source.
    const enf = ds('enforcement');
    expect(enf).toMatchObject({ new_candidates: 1, sources: { succeeded: 1, waiting: 0 } });
    expect(enf.sources.tried).toBe(enf.sources.succeeded + enf.sources.failed);
    expect(enf.sources.failures).toEqual(expect.arrayContaining([{ id: 'test-gone-news', name: 'Regulator news (test)', reason: expect.stringMatching(/http_4xx: HTTP 404/) }]));
    expect(enf.sources.not_collected.every((x: any) => x.reason)).toBe(true);
    expect(ds('enforcement').links[0]).toEqual({ label: 'Review list for this dataset', href: '#/review?dataset=enforcement' });
    expect(ds('enforcement').awaiting_review).toBeGreaterThanOrEqual(1);
    const im = ds('incident-map');
    expect(im).toMatchObject({ new_candidates: 1, sources: { succeeded: 1 } });
    expect(im.sources.failures).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'q-gone' })]));
    expect(ds('algorithm-register')).toMatchObject({ new_candidates: 1, published_at_start: 4, published_now: 4 });
    expect(ds('algorithm-register').note).toMatch(/Compared only/);
    expect(ds('law-and-standards').sources.tried).toBeGreaterThan(0);   // the Hub's official sources (crawled, 404 here)
    expect(report.ai.waiting.map((a: any) => a.key)).toEqual(['ai-extraction', 'ai-verification', 'ai-classification']);
    expect(report.text.join(' ')).toMatch(/Nothing was published by this update/);
    expect(run.notice).toMatchObject({ channel: 'log', sent: false });   // no e-mail service in tests: logged

    // The admin shows it and the report downloads as Excel.
    const view = await (await admin('GET', `/monthly-update/runs/${id}`)).json() as any;
    expect(view.progress).toMatchObject({ done: STEPS.length, total: STEPS.length });
    const xlsx = await admin('GET', `/monthly-update/runs/${id}/report.xlsx`);
    expect(xlsx.status).toBe(200);
    expect(xlsx.headers.get('content-type')).toMatch(/spreadsheetml/);
    expect(Buffer.from(await xlsx.arrayBuffer()).subarray(0, 2).toString()).toBe('PK');
    const log = (await q(ctx, `SELECT action FROM admin_audit ORDER BY id`)).map((r) => r.action);
    expect(log).toEqual(expect.arrayContaining(['started the monthly update', 'downloaded the monthly update report']));
  }, 180_000);

  it('allows one run at a time, cancels, and is refused to roles without automation', async () => {
    const ctx = await ready();
    const admin = await staffCaller(ctx, 'admin');
    const analyst = await staffCaller(ctx, 'analyst');
    expect((await analyst('GET', '/monthly-update')).status).toBe(403);
    expect((await analyst('POST', '/monthly-update/start')).status).toBe(403);
    const a = await admin('POST', '/monthly-update/start');
    const b = await admin('POST', '/monthly-update/start');
    expect([a.status, b.status]).toEqual([201, 200]);
    const id = (await a.json() as any).run.id;
    expect((await b.json() as any).run.id).toBe(id);
    expect((await q(ctx, `SELECT count(*)::int AS n FROM mu_runs`))[0].n).toBe(1);
    const page = await (await admin('GET', '/monthly-update')).json() as any;
    expect(page).toMatchObject({ gate: { key: GATE_KEY, on: true }, ai: { paused: true }, open: { id } });
    expect(page.plan.length).toBe(STEPS.length);
    // One tick works a step or two; then the owner cancels.
    const { deps } = world(ctx);
    await tickMonthlyUpdate(ctx.db, { ...deps, stepBudgetMs: 1 }, { budgetMs: 1 });
    expect((await admin('POST', `/monthly-update/runs/${id}/cancel`)).status).toBe(200);
    expect((await admin('POST', `/monthly-update/runs/${id}/cancel`)).status).toBe(409);
    await tickMonthlyUpdate(ctx.db, deps);
    const run = (await getRun(ctx.db, id))!;
    expect(run.status).toBe('cancelled');
    expect(run.report.status).toBe('cancelled');
    expect((await stepsOf(ctx.db, id)).filter((s) => ['pending', 'queued', 'running', 'waiting'].includes(s.status))).toEqual([]);
    expect((await q(ctx, `SELECT count(*)::int AS n FROM intel_jobs WHERE status = 'queued' AND (payload @> $1::jsonb OR payload @> $2::jsonb)`, [JSON.stringify({ monthly_update: id }), JSON.stringify({ run_id: id })]))[0].n).toBe(0);
    // A new run can start once it is closed.
    expect((await admin('POST', '/monthly-update/start')).status).toBe(201);
    expect(await requestCancel(ctx.db, id, 'x')).toBeNull();
  }, 120_000);

  it('is taken up again after the worker stopped in the middle of a step: nothing is done twice', async () => {
    const ctx = await ready();
    const { deps, between } = world(ctx);
    const { run } = await startRun(ctx.db, { by: 'Valon Hasanaj' });
    // The first tick queues the first step; a worker claims its job and dies (its lease runs out).
    await tickMonthlyUpdate(ctx.db, deps, { budgetMs: 0 });
    await ensureRegisteredTypes(ctx.db);
    const lost = await claimNext(ctx.db, [MU_STEP_TYPE], { payload: { run_id: run.id } });
    expect(lost).not.toBeNull();
    await ctx.db.query(`UPDATE intel_jobs SET locked_until = now() - interval '1 minute' WHERE id = $1`, [lost!.id]);
    await driveMonthlyUpdate(ctx.db, deps, { maxTicks: 200, between });
    expect(['completed', 'partial']).toContain((await getRun(ctx.db, run.id))!.status);
    expect((await q(ctx, `SELECT attempts, status FROM intel_jobs WHERE id = $1`, [lost!.id]))[0]).toMatchObject({ attempts: 2, status: 'succeeded' });
    expect((await q(ctx, `SELECT count(*)::int AS n FROM obs_records WHERE dataset = 'enforcement'`))[0].n).toBe(1);
    expect((await q(ctx, `SELECT count(*)::int AS n FROM im_candidates`))[0].n).toBe(1);
  }, 180_000);
});

describe('Run collectors only through the monthly update (configuration centre)', () => {
  const settle = async (ctx: Ctx) => { for (let i = 0; i < 200; i++) { if (!(await q(ctx, `SELECT 1 FROM job_runs WHERE finished_at IS NULL`)).length) return; await new Promise((r) => setTimeout(r, 100)); } };

  it('on by default: scheduled collectors are held, maintenance keeps running, requested database runs are still carried out', async () => {
    const ctx = await ready();
    const d = { db: ctx.db, cfg: ctx.cfg, ai: null, mail: async () => {}, fetcher, now: () => new Date('2026-12-01T00:05:00Z') };
    expect(await collectorsGated(ctx.db)).toBe(true);
    for (const j of COLLECTOR_JOBS) expect(JOBS[j]).toBeDefined();
    // 06:30 UTC: the daily collectors (05:10–06:15) would be due, and so would retention (03:30) and the audit anchor (01:50).
    const started = await tick(d, new Date('2026-12-02T06:30:00Z'));
    await settle(ctx);
    for (const j of COLLECTOR_JOBS) expect(started).not.toContain(j);
    expect(started).toEqual(expect.arrayContaining(['retention', 'audit-anchor', 'system-health', 'dedup', 'coverage', 'quality-report', 'monthly-update', 'hub-monthly', 'register-monthly', INCIDENTS_JOB]));
    expect(await nextRunOf(ctx.db, 'enforcement-collect', null)).toBeNull();
    expect(await nextRunOf(ctx.db, 'register-monthly', null)).toBeNull();
    expect(await nextRunOf(ctx.db, 'retention', null)).not.toBeNull();
    // At the monthly moment the trio starts no scheduled run…
    await runJob({ ...d, collectorsGated: true }, 'hub-monthly');
    await runJob({ ...d, collectorsGated: true }, 'register-monthly');
    await runJob({ ...d, collectorsGated: true }, INCIDENTS_JOB);
    expect(await q(ctx, `SELECT 1 FROM intel_verification_runs WHERE kind = 'monthly'`)).toEqual([]);
    expect(await q(ctx, `SELECT 1 FROM algo_runs WHERE trigger = 'scheduled'`)).toEqual([]);
    expect(await q(ctx, `SELECT 1 FROM im_runs WHERE trigger = 'scheduled'`)).toEqual([]);
    // …but a check a person asked for is carried out.
    const asked = await queueIncidentRun(ctx.db, { by: 'Valon Hasanaj', trigger: 'manual', now: d.now() });
    await runJob({ ...d, collectorsGated: true }, INCIDENTS_JOB);
    expect((await q(ctx, `SELECT status FROM im_runs WHERE id = $1`, [asked.run.id]))[0].status).not.toBe('queued');
    const reg = await queueRefresh(ctx.db, { by: 'Valon Hasanaj', trigger: 'manual', now: d.now() });
    expect(reg.created).toBe(true);
  }, 120_000);

  it('off: every schedule runs as before (an administrator switches it in the configuration centre)', async () => {
    const ctx = await ready();
    const admin = await staffCaller(ctx, 'admin');
    const put = await admin('PUT', `/config/settings/${GATE_KEY}`, { value: false, reason: 'test' });
    expect(put.status).toBe(200);
    expect(await collectorsGated(ctx.db)).toBe(false);
    const d = { db: ctx.db, cfg: ctx.cfg, ai: null, mail: async () => {}, fetcher };
    const started = await tick(d, new Date('2026-12-02T06:30:00Z'));
    await settle(ctx);
    expect(started).toEqual(expect.arrayContaining(['enforcement-collect', 'impact-assessments-collect', 'law-monitor', 'hub-schedule', 'retention']));
    expect(await nextRunOf(ctx.db, 'enforcement-collect', null, new Date('2026-12-02T06:30:00Z'))).not.toBeNull();
  }, 120_000);
});
