// The monthly monitoring run, the archive and the workbook export: one run per month, resumable, a failing country
// does not fail the run, the schedule fires once, candidates stay proposals, archived files match their rows, internal
// files have no public address, and the workbook is an export of the database.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { describe, it, expect } from 'vitest';
import { setup, ticketFor } from './helpers.js';
import { hashSecret } from '../src/crypto.js';
import { fakeAi } from '../src/ai/llm.js';
import { runQueue } from '../src/intel/runner.js';
import { clearRobotsCache } from '../src/intel/fetch.js';
import { applyProposal } from '../src/intel/records.js';
import { JOBS, runJob, tick } from '../src/worker.js';
import { startMonthlyRun, tickMonthly, getRun, scheduledPeriod, nextScheduled, previousPeriod, normaliseSettings, setMonthlySettings, pauseRun, resumeRun, cancelRun, retryFailed, recheckCountries,
  compareSnapshots, type MonthlyDeps, type VerifyStep } from '../src/intel/monthly.js';
import { resolveStored, registerOriginals, storageRoot, sha256File, storeFile } from '../src/intel/archive.js';
import { buildDataset, workbookBuffer, csvFiles, coverLines, NOT_ASSESSED, NOT_VERIFIED, AWAITING } from '../src/intel/export-workbook.js';

// Every test file gets its own storage folder; nothing is written into api/storage.
process.env.HUB_STORAGE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-monthly-test-'));

type Ctx = Awaited<ReturnType<typeof setup>>;
const W = { 'x-admin-request': '1' };
const HUB_TYPES = ['crawl_source', 'process_document', 'discover', 'discover_sources', 'recheck', 'embed'] as const;
const SHEETS = ['Cover', 'Country Overview', 'Policy and Regulatory Records', 'AI Strategies', 'Legislation and Regulations', 'Draft Legislation', 'Institutional Developments', 'Implementation Progress', 'Source Registry',
  'Verification Results', 'Monthly Changes', 'Unverified Records', 'Methodology and Codebook', 'Data Dictionary'];

async function person(ctx: Ctx, email: string, role: 'admin' | 'analyst' | 'editor' | 'advisor') {
  await ctx.db.query('INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,$4,false)', [email, email.split('@')[0], role, await hashSecret('correct horse battery')]);
  const res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email, password: 'correct horse battery' }) });
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
  const raw = (method: string, p: string, body?: unknown) => ctx.app.request('/admin/api/intel/monthly' + p, { method, headers: { 'content-type': 'application/json', cookie, ...W }, body: body === undefined ? undefined : JSON.stringify(body) });
  const call = async (method: string, p: string, body?: unknown) => { const r = await raw(method, p, body); return { status: r.status, data: await r.json().catch(() => null) as any }; };
  return Object.assign(call, { raw });
}

// ---------------------------------------------------------------- a small fake web, model and verification engine
const LAW = (country: string) => `<!doctype html><html lang="en"><head><title>Artificial Intelligence Act of ${country}</title></head><body><main><h1>Artificial Intelligence Act of ${country}</h1>
  <p>The National Assembly adopted the Artificial Intelligence Act (Law No. 12/2026) on 3 March 2026.</p>
  <p>The Act was published in the Official Gazette on 20 March 2026 and enters into force on 1 June 2026.</p>
  <p>Providers of high-risk AI systems must ensure human oversight and inform people when they interact with an AI system.</p></main></body></html>`;
function makeWeb() {
  const web: Record<string, string> = {
    'https://gov-xk.example/robots.txt': 'User-agent: *\nAllow: /\n',
    'https://gov-xk.example/news': `<html><body><main><a href="/en/ai-act">Artificial Intelligence Act adopted</a></main></body></html>`,
    'https://gov-xk.example/en/ai-act': LAW('Kosovo'),
  };
  const seen: string[] = [];
  const fetcher = (async (input: any) => {
    const url = String(typeof input === 'string' ? input : input.url ?? input);
    seen.push(url);
    if (url.startsWith('https://query.wikidata.org/')) return new Response(JSON.stringify({ results: { bindings: [] } }), { status: 200, headers: { 'content-type': 'application/sparql-results+json' } });
    if (url.includes('down.example')) throw new Error('connect ECONNREFUSED (test)');
    const body = web[url.replace(/\/$/, '')] ?? web[url];
    if (body === undefined) return new Response('not found', { status: 404 });
    return new Response(body, { status: 200, headers: { 'content-type': url.endsWith('robots.txt') ? 'text/plain' : 'text/html; charset=utf-8' } });
  }) as typeof fetch;
  return { web, fetcher, seen };
}
const ai = fakeAi((task) => {
  if (task !== 'intel.extract') throw new Error(`unexpected task ${task}`);
  return {
    relevant: true, relevance: 0.95, ai_relation: 'ai_specific', relevance_tags: ['ai'], doc_class: 'legislation', language: 'en', title_original: 'Artificial Intelligence Act', title_en: 'Artificial Intelligence Act', country: 'XK',
    records: [{
      match_id: null, kind: 'legal', subtype: 'law', title_en: 'Artificial Intelligence Act (Law No. 12/2026)', original_title: null, status: 'published', ai_relation: 'ai_specific', binding: true,
      announced_on: null, introduced_on: null, adopted_on: '2026-03-03', published_on: '2026-03-20', in_force_on: '2026-06-01', applicable_on: null, enforcement_on: null, ends_on: null,
      institution: null, scope: 'Providers of high-risk AI systems.', regulated_entities: [], technologies: [], risk_classification: null,
      main_obligations: null, transparency: null, human_oversight: 'Providers must ensure human oversight.', data_governance: null, accountability: null, rights_implications: null, penalties: null,
      flags: { risk_based: 'unknown', transparency: 'unknown', human_oversight: 'yes', data_governance: 'unknown', accountability: 'unknown', rights: 'unknown', penalties: 'unknown', public_sector: 'unknown', sandbox: 'unknown' },
      objectives: null, budget: null, responsibilities: null, speaker: null, position_type: null, main_positions: null,
      summary: 'A law on high-risk AI systems, adopted in 2026.', summary_detail: null, key_provisions: null, implications: null, sectors: [], themes: ['human_oversight'],
      provisions: [], milestones: [], relationships: [], development: null,
      evidence: [
        { field: 'status', quote: 'published in the Official Gazette on 20 March 2026' },
        { field: 'adopted_on', quote: 'adopted the Artificial Intelligence Act (Law No. 12/2026) on 3 March 2026' },
        { field: 'binding', quote: 'The National Assembly adopted the Artificial Intelligence Act' },
        { field: 'human_oversight', quote: 'must ensure human oversight' },
      ],
    }],
    institutions: [],
  };
});
/** A verification engine double: one 'recheck' run per call, finished at once. It records what it was asked for. */
function fakeVerify() {
  const calls: { label: string; countries: string[]; records: number }[] = [];
  const step: VerifyStep = async (db, _ai, o) => {
    calls.push({ label: o.label, countries: o.scope.countries, records: o.scope.record_ids.length });
    const id = (await db.query<{ id: string }>(`INSERT INTO intel_verification_runs (kind, label, status, scope, requested_by, engine, started_at, finished_at) VALUES ('recheck', $1, 'completed', $2::jsonb, $3, 'test engine', now(), now()) RETURNING id::text AS id`,
      [o.label, JSON.stringify(o.scope), o.by])).rows[0]!.id;
    return { id, status: 'completed' };
  };
  return { step, calls };
}
async function sources(ctx: Ctx) {
  await ctx.db.query(`INSERT INTO news_sources (id, name, homepage, kind, active, purpose, hub, crawl_method, start_urls, country, category, grade, priority, frequency_hours) VALUES
    ('xk-gov','Government of Kosovo (test)','https://gov-xk.example','rss',true,'hub',true,'html_listing',ARRAY['https://gov-xk.example/news'],'XK','government','A',1,24),
    ('al-gov','Government of Albania (test)','https://down.example','rss',true,'hub',true,'html_listing',ARRAY['https://down.example/news'],'AL','government','A',1,24)`);
  await ctx.db.query(`INSERT INTO intel_source_countries (source_id, country) VALUES ('xk-gov','XK'), ('al-gov','AL')`);
}
async function drive(ctx: Ctx, deps: MonthlyDeps, fetcher: typeof fetch, stop?: () => Promise<boolean>) {
  for (let i = 0; i < 40; i++) {
    const t = await tickMonthly(ctx.db, deps);
    if (!t.runs.length) return;
    if (stop && await stop()) return;
    await runQueue(ctx.db, ai, fetcher, { maxJobs: 50, types: [...HUB_TYPES] });
  }
  throw new Error('the run did not finish');
}
const sha = (b: Buffer | Uint8Array) => crypto.createHash('sha256').update(b).digest('hex');
const sheetRows = (ws: ExcelJS.Worksheet) => { const head = (ws.getRow(1).values as any[]).slice(1); const out: Record<string, any>[] = []; ws.eachRow((r, n) => { if (n > 1) out.push(Object.fromEntries(head.map((h, i) => [h, (r.getCell(i + 1).value as any)?.text ?? r.getCell(i + 1).value]))); }); return out; };

describe('monthly schedule', () => {
  it('computes the period and the trigger without waiting', () => {
    const s = normaliseSettings({});
    expect(s).toMatchObject({ enabled: true, day: 1, hour: 0 });
    expect(previousPeriod(new Date('2027-01-01T00:00:00Z'))).toBe('2026-12');
    expect(scheduledPeriod(new Date('2026-11-30T23:59:59Z'), s)).toBeNull();          // the November trigger window ended long ago
    expect(scheduledPeriod(new Date('2026-12-01T00:00:00Z'), s)).toBe('2026-11');     // first day, 00:00 UTC: the previous month
    expect(scheduledPeriod(new Date('2026-12-02T13:00:00Z'), s)).toBe('2026-11');     // still due (a worker that was down catches up)…
    expect(scheduledPeriod(new Date('2026-12-04T00:00:00Z'), s)).toBeNull();          // …but not after the catch-up window
    expect(scheduledPeriod(new Date('2026-12-01T00:00:00Z'), { ...s, enabled: false })).toBeNull();
    const custom = normaliseSettings({ day: 5, hour: 6 });
    expect(scheduledPeriod(new Date('2027-01-05T05:59:00Z'), custom)).toBeNull();
    expect(scheduledPeriod(new Date('2027-01-05T06:00:00Z'), custom)).toBe('2026-12');
    expect(nextScheduled(new Date('2026-11-17T10:00:00Z'), s)!.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(nextScheduled(new Date('2027-01-05T07:00:00Z'), custom)!.toISOString()).toBe('2027-02-05T06:00:00.000Z');
    expect(normaliseSettings({ day: 31, hour: 99 })).toMatchObject({ day: 1, hour: 0 });   // out of range: the default
  });

  it('fires on the configured day and hour exactly once, through the worker job, with an injected clock', async () => {
    const ctx = await setup();
    let now = new Date('2026-11-30T23:59:00Z');
    const d = { db: ctx.db, cfg: ctx.cfg, ai: null, mail: async () => {}, now: () => now };
    const runs = async () => (await ctx.db.query<{ period: string; requested_by: string }>(`SELECT period, requested_by FROM intel_verification_runs WHERE kind = 'monthly' ORDER BY period`)).rows;
    expect(JOBS['hub-monthly']!.due(now, null)).toBe(true);                       // the job itself ticks every minute
    expect((await runJob(d, 'hub-monthly'))!.ok).toBe(true);
    expect(await runs()).toEqual([]);                                             // 23:59 on the last day: nothing starts
    now = new Date('2026-12-01T00:00:10Z');
    const first = await runJob(d, 'hub-monthly');
    expect((first as any).stats.started).toBe('2026-11');
    expect(await runs()).toEqual([{ period: '2026-11', requested_by: 'scheduler' }]);
    for (const at of ['2026-12-01T00:01:10Z', '2026-12-01T09:00:00Z', '2026-12-02T00:00:00Z', '2026-12-20T00:00:00Z']) {
      now = new Date(at);
      expect(((await runJob(d, 'hub-monthly')) as any).stats.started).toBeNull();
    }
    expect((await runs()).length).toBe(1);                                         // exactly once
    // A cancelled run still holds the month: the schedule does not start a second one.
    await cancelRun(ctx.db, (await ctx.db.query<{ id: string }>(`SELECT id::text AS id FROM intel_verification_runs WHERE kind = 'monthly'`)).rows[0]!.id);
    now = new Date('2026-12-01T00:05:00Z');
    await runJob(d, 'hub-monthly');
    expect((await runs()).length).toBe(1);
    // The next month, with a changed schedule: day 3, 04:00 UTC.
    await setMonthlySettings(ctx.db, { day: 3, hour: 4 }, 'test');
    now = new Date('2027-01-01T00:00:10Z');
    await runJob(d, 'hub-monthly');
    expect((await runs()).length).toBe(1);
    now = new Date('2027-01-03T04:00:00Z');
    await runJob(d, 'hub-monthly');
    expect((await runs()).map((r) => r.period)).toEqual(['2026-11', '2026-12']);
    // Disabled: nothing starts.
    await setMonthlySettings(ctx.db, { enabled: false }, 'test');
    now = new Date('2027-02-03T04:00:00Z');
    await runJob(d, 'hub-monthly');
    expect((await runs()).length).toBe(2);
    // The worker's scheduler picks the job up (it is in JOBS) and the job lock keeps two ticks apart.
    expect(await tick(d, new Date(Date.now() + 120_000))).toContain('hub-monthly');
    await ctx.db.query(`DELETE FROM job_locks`);
    await ctx.db.query(`INSERT INTO job_locks (job, locked_until) VALUES ('hub-monthly', now() + interval '5 minutes')`);
    expect(await runJob(d, 'hub-monthly')).toBeNull();
  });
});

describe('monthly run', () => {
  it('allows one run per month: a second start returns the same run', async () => {
    const ctx = await setup();
    const deps: MonthlyDeps = { ai, verify: null, now: () => new Date('2026-12-01T00:00:00Z') };
    const a = await startMonthlyRun(ctx.db, deps, { by: 'test', countries: ['XK'] });
    expect(a.created).toBe(true);
    expect(a.run.period).toBe('2026-11');
    const b = await startMonthlyRun(ctx.db, deps, { by: 'someone else' });           // other scope, same month
    expect(b.created).toBe(false);
    expect(b.run.id).toBe(a.run.id);
    expect(b.run.scope.countries).toEqual(['XK']);
    const [c, d] = await Promise.all([startMonthlyRun(ctx.db, deps, { period: '2026-10', by: 'x' }), startMonthlyRun(ctx.db, deps, { period: '2026-10', by: 'y' })]);
    expect(c.run.id).toBe(d.run.id);
    expect((await ctx.db.query(`SELECT 1 FROM intel_verification_runs WHERE kind = 'monthly'`)).rows.length).toBe(2);
    // The database itself refuses a duplicate, whatever the code does.
    await expect(ctx.db.query(`INSERT INTO intel_verification_runs (kind, label, period, requested_by) VALUES ('monthly', 'dup', '2026-11', 'x')`)).rejects.toThrow();
    await expect(startMonthlyRun(ctx.db, deps, { period: '2026-13', by: 'x' })).rejects.toThrow(/YYYY-MM/);
    await expect(startMonthlyRun(ctx.db, deps, { period: '2026-09', by: 'x', countries: ['ZZ'] })).rejects.toThrow(/unknown country/);
  });

  it('resumes after an interruption without redoing finished countries; a failing country makes the run partial; candidates are not published; the archive matches the files', async () => {
    const ctx = await setup({}, { ai });
    clearRobotsCache();
    await sources(ctx);
    await setMonthlySettings(ctx.db, { concurrency: 1 }, 'test');                   // one country at a time, so the interruption falls between two
    const { fetcher } = makeWeb();
    const v = fakeVerify();
    const { run } = await startMonthlyRun(ctx.db, { ai, verify: v.step }, { period: '2026-10', by: 'test', countries: ['XK', 'AL'] });
    const first = run.progress.order[0]!, second = run.progress.order[1]!;

    // Work until the first country is finished, then "crash": the process state is thrown away, only the database remains.
    await drive(ctx, { ai, verify: v.step, fetcher }, fetcher, async () => (await getRun(ctx.db, run.id))!.progress.countries[first]!.state !== 'running' && (await getRun(ctx.db, run.id))!.progress.countries[first]!.state !== 'queued');
    const mid = (await getRun(ctx.db, run.id))!;
    expect(mid.status).toBe('running');
    expect(['done', 'failed']).toContain(mid.progress.countries[first]!.state);
    expect(mid.progress.countries[second]!.state).not.toBe('done');
    const before = JSON.stringify(mid.progress.countries[first]);
    const jobsBefore = (await ctx.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM intel_jobs WHERE type IN ('crawl_source','discover_sources') AND (country = $1 OR source_id = $2)`, [first, `${first.toLowerCase()}-gov`])).rows[0]!.n;
    const verifyCallsBefore = v.calls.filter((c) => c.countries[0] === first).length;

    // A new process: new dependency objects, the same database. Ticking twice in a row is harmless.
    const again: MonthlyDeps = { ai, verify: v.step, fetcher };
    await tickMonthly(ctx.db, again);
    await tickMonthly(ctx.db, again);
    await drive(ctx, again, fetcher);
    const done = (await getRun(ctx.db, run.id))!;
    expect(JSON.stringify(done.progress.countries[first])).toBe(before);              // not touched again
    expect(done.progress.countries[first]!.attempts).toBe(1);
    expect((await ctx.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM intel_jobs WHERE type IN ('crawl_source','discover_sources') AND (country = $1 OR source_id = $2)`, [first, `${first.toLowerCase()}-gov`])).rows[0]!.n).toBe(jobsBefore);
    expect(v.calls.filter((c) => c.countries[0] === first).length).toBe(verifyCallsBefore);

    // One failing country (its only source is unreachable): recorded, the other is done, the run is partial.
    expect(done.status).toBe('partial');
    expect(done.finished_at).not.toBeNull();
    expect(done.progress.countries.XK!.state).toBe('done');
    expect(done.progress.countries.AL!.state).toBe('failed');
    expect(done.progress.countries.AL!.error).toMatch(/none of the 1 source crawl/);
    expect(done.stats.failures.countries).toEqual([{ code: 'AL', error: expect.stringMatching(/none of the 1 source crawl/) }]);
    expect(done.stats.failures.sources).toEqual([expect.objectContaining({ country: 'AL', id: 'al-gov', error: expect.stringMatching(/ECONNREFUSED/) })]);
    expect(done.stats.countries).toEqual({ total: 2, done: 1, failed: 1 });
    expect(done.error).toMatch(/1 of 2 jurisdiction\(s\) failed: AL/);
    // Discovery and verification were separate stages: the engine was asked once for XK, scoped to it, kind recheck.
    expect(v.calls).toEqual([{ label: 'Monthly 2026-10: recheck XK', countries: ['XK'], records: 0 }]);
    expect(done.progress.countries.XK!.verify_run_id).toMatch(/^[0-9a-f-]{36}$/);

    // Candidates are proposals; nothing was published by the run.
    expect(done.progress.countries.XK!.counts).toMatchObject({ sources_checked: 1, sources_failed: 0, new_candidates: 1, published_by_automatic_rule: 0 });
    expect((await ctx.db.query(`SELECT 1 FROM intel_proposals WHERE status = 'pending' AND country = 'XK'`)).rows.length).toBe(1);
    expect((await ctx.db.query(`SELECT 1 FROM intel_records`)).rows.length).toBe(0);
    expect((await ctx.db.query(`SELECT 1 FROM intel_proposals WHERE status = 'approved' OR auto`)).rows.length).toBe(0);
    expect((await ctx.db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'intel.rules'`)).rows[0]?.value?.autoPublish ?? false).toBe(false);   // the rule was not switched on

    // The archive: every row has a file, and the file is what the row says (size and SHA-256).
    const files = (await ctx.db.query<any>(`SELECT * FROM intel_archives WHERE run_id = $1 ORDER BY filename`, [run.id])).rows;
    expect(files.map((f) => f.kind).sort()).toEqual([...Array(14).fill('csv'), 'monthly_report', 'run_log', 'workbook', 'workbook'].sort());
    for (const f of files) {
      const abs = resolveStored(f.storage_path)!;
      expect(abs, f.storage_path).toBeTruthy();
      expect(abs.startsWith(fs.realpathSync(storageRoot()) + path.sep)).toBe(true);
      expect(fs.statSync(abs).size).toBe(f.bytes);
      expect(sha256File(abs)).toBe(f.sha256);
      expect(f.dataset_version).toBe('2026-10-r1');
      expect(f.storage_path).toMatch(new RegExp(`^archive/2026-10/${f.internal ? 'internal' : 'public'}/`));
    }
    expect(files.filter((f) => !f.internal).every((f) => /-public[.-]/.test(f.filename))).toBe(true);
    expect(files.find((f) => f.kind === 'run_log').internal && files.find((f) => f.kind === 'monthly_report').internal).toBe(true);
    const report = fs.readFileSync(resolveStored(files.find((f) => f.kind === 'monthly_report').storage_path)!, 'utf8');
    expect(report).toMatch(/status \*\*partial\*\*/);
    expect(report).toMatch(/AL · Government of Albania \(test\)/);
    expect(report).toMatch(/not yet verified: \*\*1 of 1\*\*/);                         // a denominator beside every figure
    expect(report).toMatch(/Artificial Intelligence Act \(Law No\. 12\/2026\)/);
    const log = JSON.parse(fs.readFileSync(resolveStored(files.find((f) => f.kind === 'run_log').storage_path)!, 'utf8'));
    expect(log.run.status).toBe('partial');
    expect(log.stats.snapshot).toBeUndefined();
    // The original artefacts are registered once, however often it is asked for.
    const originals = async () => (await ctx.db.query<any>(`SELECT kind, sha256, storage_path FROM intel_archives WHERE kind IN ('original_dataset','protocol','codebook') ORDER BY kind`)).rows;
    expect((await originals()).map((o) => o.kind)).toEqual(['codebook', 'original_dataset', 'protocol']);
    expect(await registerOriginals(ctx.db)).toMatchObject({ registered: 0, unchanged: 3 });
    expect((await originals()).length).toBe(3);
    for (const o of await originals()) expect(sha256File(resolveStored(o.storage_path)!)).toBe(o.sha256);

    // Retry the failed country once its source works again: only AL runs; the run becomes completed; the files are rewritten in place.
    const web2 = makeWeb();
    await ctx.db.query(`UPDATE news_sources SET homepage = 'https://gov-xk.example', start_urls = ARRAY['https://gov-xk.example/news'] WHERE id = 'al-gov'`);
    await ctx.db.query(`UPDATE intel_jobs SET status = 'cancelled' WHERE source_id = 'al-gov' AND status = 'queued'`);
    const xkBefore = JSON.stringify(done.progress.countries.XK);
    expect((await retryFailed(ctx.db, run.id, 'tester')).countries).toEqual(['AL']);
    expect((await getRun(ctx.db, run.id))!.status).toBe('running');
    await drive(ctx, { ai, verify: v.step, fetcher: web2.fetcher }, web2.fetcher);
    const fixed = (await getRun(ctx.db, run.id))!;
    expect(fixed.status).toBe('completed');
    expect(fixed.error).toBeNull();
    expect(JSON.stringify(fixed.progress.countries.XK)).toBe(xkBefore);
    expect(fixed.progress.countries.AL).toMatchObject({ state: 'done', attempts: 2 });
    expect(fixed.stats.dataset_version).toBe('2026-10-r2');
    expect((await ctx.db.query(`SELECT 1 FROM intel_archives WHERE run_id = $1`, [run.id])).rows.length).toBe(files.length);   // replaced, not duplicated
    expect((await retryFailed(ctx.db, run.id, 'tester')).countries).toEqual([]);         // nothing failed: nothing to do, status stays
    expect((await getRun(ctx.db, run.id))!.status).toBe('completed');
  });

  it('pauses, resumes, cancels and rechecks selected countries; without the verification engine it says so and re-reads official pages', async () => {
    const ctx = await setup({}, { ai });
    clearRobotsCache();
    await sources(ctx);
    const { fetcher } = makeWeb();
    const deps: MonthlyDeps = { ai, verify: null, fetcher };
    const { run } = await startMonthlyRun(ctx.db, deps, { period: '2026-09', by: 'test', countries: ['XK'] });
    await tickMonthly(ctx.db, deps);
    await pauseRun(ctx.db, run.id);
    const paused = JSON.stringify((await getRun(ctx.db, run.id))!.progress);
    await runQueue(ctx.db, ai, fetcher, { maxJobs: 20, types: [...HUB_TYPES] });
    expect((await tickMonthly(ctx.db, deps)).runs).toEqual([]);                          // a paused run is not advanced
    expect(JSON.stringify((await getRun(ctx.db, run.id))!.progress)).toBe(paused);
    await expect(pauseRun(ctx.db, run.id)).rejects.toThrow(/only a running/);
    await resumeRun(ctx.db, run.id);
    await drive(ctx, deps, fetcher);
    const done = (await getRun(ctx.db, run.id))!;
    expect(done.status).toBe('completed');
    expect(done.progress.countries.XK!.verification).toMatch(/verification engine not available/);
    expect(done.progress.countries.XK!.counts.verification_decisions).toBe(0);

    // Publish the candidate as a reviewer would; then a recheck of XK re-reads its official page through the existing job.
    const pid = (await ctx.db.query<{ id: string }>(`SELECT id FROM intel_proposals WHERE status = 'pending' AND target_type = 'record'`)).rows[0]!.id;
    await applyProposal(ctx.db, pid, { actor: 'Reviewer', publish: true });
    expect((await recheckCountries(ctx.db, run.id, ['xk', 'AL'], 'tester')).countries.sort()).toEqual(['AL', 'XK']);   // AL is added to the run's scope
    await expect(recheckCountries(ctx.db, run.id, ['ZZ'], 'tester')).rejects.toThrow(/unknown country/);
    await tickMonthly(ctx.db, deps);
    await cancelRun(ctx.db, run.id);
    const cancelled = (await getRun(ctx.db, run.id))!;
    expect(cancelled.status).toBe('cancelled');
    expect((await ctx.db.query(`SELECT 1 FROM intel_jobs WHERE requested_by = 'monthly 2026-09' AND status = 'queued'`)).rows.length).toBe(0);
    expect((await tickMonthly(ctx.db, deps)).runs).toEqual([]);
    await expect(cancelRun(ctx.db, run.id)).rejects.toThrow(/not running/);
    // A cancelled run can be taken up again for selected countries.
    await recheckCountries(ctx.db, run.id, ['XK'], 'tester');
    await drive(ctx, deps, fetcher);
    const re = (await getRun(ctx.db, run.id))!;
    expect(re.progress.countries.XK).toMatchObject({ state: 'done', attempts: 3 });
    expect(re.progress.countries.XK!.counts.official_pages_reread).toBe(1);
    expect(re.progress.countries.XK!.counts.published_records).toBe(1);
  });
});

describe('workbook, archive and public dataset', () => {
  it('exports the database: expected sheets, stable ids, pending proposals only in the internal scope, "Not assessed" instead of percentages', async () => {
    const ctx = await setup();
    const prop = async (title: string, fields: Record<string, unknown>, target = 'record') => (await ctx.db.query<{ id: string }>(`INSERT INTO intel_proposals (target_type, action, country, kind, title, fields, evidence, confidence, review_reasons, decision_note)
      VALUES ($1,'create','XK',$2,$3,$4::jsonb,'[]'::jsonb,'medium',ARRAY['New law: a person must verify it'],'=cmd reviewer note') RETURNING id`, [target, target === 'record' ? fields.kind : null, title, JSON.stringify(fields)])).rows[0]!.id;
    const law = await prop('Law on AI', { kind: 'legal', subtype: 'law', title: 'Law on AI', status: 'in_force', official_url: 'https://gov.example/law' });
    const bill = await prop('Bill on AI liability', { kind: 'legal', subtype: 'bill', title: 'Bill on AI liability', status: 'introduced' });
    const strategy = await prop('Zeta strategy paper', { kind: 'policy', subtype: 'national_ai_strategy', title: 'Zeta strategy paper', status: 'adopted' });
    const inst = await prop('Zeta Bureau', { name: 'Zeta Bureau', type: 'national_ai_office' }, 'institution');
    const published = await applyProposal(ctx.db, law, { actor: 'Reviewer', publish: true });
    await ctx.db.query(`INSERT INTO news_sources (id, name, homepage, kind, hub, crawl_method, country, category, grade, notes) VALUES ('xk-gov','Government (test)','https://gov.example','rss',true,'html_listing','XK','government','A','internal note')`);
    // A verification decision for the published record, resting on a source that was retrieved.
    const vrun = (await ctx.db.query<{ id: string }>(`INSERT INTO intel_verification_runs (kind, label, requested_by, status) VALUES ('manual','test','t','completed') RETURNING id`)).rows[0]!.id;
    const check = (await ctx.db.query<{ id: number }>(`INSERT INTO intel_source_checks (run_id, url, source_role, source_tier, record_id, country, method, http_status, access, content_retrieved, sha256, claims, outcome, process)
      VALUES ($1,'https://gov.example/law','official',1,$2,'XK','http',200,'ok',true,'abc','[{"field":"title","verdict":"supported"}]'::jsonb,'supports','test') RETURNING id`, [vrun, published])).rows[0]!.id;
    await ctx.db.query(`INSERT INTO intel_record_verifications (run_id, record_id, outcome, confidence_existence, confidence_status, check_ids, unresolved_fields, decided_by) VALUES ($1,$2,'verified_primary','high','medium',$3,ARRAY['in_force_on'],'test')`, [vrun, published, [check]]);

    const internal = await buildDataset(ctx.db, { scope: 'internal', datasetVersion: 't-1', now: new Date('2026-12-01T00:00:00Z') });
    const pub = await buildDataset(ctx.db, { scope: 'public', datasetVersion: 't-1', now: new Date('2026-12-01T00:00:00Z') });
    const wbI = new ExcelJS.Workbook(), wbP = new ExcelJS.Workbook();
    await wbI.xlsx.load(await workbookBuffer(internal) as any);
    await wbP.xlsx.load(await workbookBuffer(pub) as any);
    expect(wbI.worksheets.map((w) => w.name)).toEqual(SHEETS);
    expect(wbP.worksheets.map((w) => w.name)).toEqual(SHEETS);
    const rows = (wb: ExcelJS.Workbook, name: string) => sheetRows(wb.getWorksheet(name)!);

    // Unverified Records: pending proposals only in the internal scope.
    const unI = rows(wbI, 'Unverified Records'), unP = rows(wbP, 'Unverified Records');
    expect(unI.map((r) => r.id).sort()).toEqual([bill, strategy].sort());
    expect(unI.every((r) => r.row_type === 'proposal' && r.publication_state === AWAITING && r.why_unverified === NOT_VERIFIED)).toBe(true);
    expect(unP).toEqual([]);
    expect(JSON.stringify(wbP.worksheets.filter((w) => !['Methodology and Codebook', 'Data Dictionary'].includes(w.name)).map((w) => sheetRows(w)))).not.toContain('proposal');
    expect(JSON.stringify(wbP.worksheets.map((w) => sheetRows(w)))).not.toMatch(/Bill on AI liability|Zeta strategy paper|Zeta Bureau|reviewer note|internal note/);
    // Records: ids are the database ids; the public scope holds the published record only.
    expect(rows(wbP, 'Policy and Regulatory Records').map((r) => r.id)).toEqual([published]);
    expect(rows(wbI, 'Policy and Regulatory Records').map((r) => r.id).sort()).toEqual([published, bill, strategy].sort());
    expect(rows(wbI, 'Draft Legislation').map((r) => r.id)).toEqual([bill]);
    expect(rows(wbI, 'AI Strategies').map((r) => r.id)).toEqual([strategy]);
    expect(rows(wbI, 'Legislation and Regulations').map((r) => r.id)).toEqual([published]);
    expect(rows(wbP, 'Legislation and Regulations')[0]).toMatchObject({ status: 'In force', status_code: 'in_force', type: 'Law (act of parliament)', publication_state: 'published', official_url: 'https://gov.example/law', verification_outcome: 'verified_primary' });
    // The official_url column (its letter depends on the columns the completeness rule shows) is a link.
    const legal = wbP.getWorksheet('Legislation and Regulations')!, urlCol = (legal.getRow(1).values as any[]).indexOf('official_url');
    expect((legal.getRow(2).getCell(urlCol).value as any).hyperlink).toBe('https://gov.example/law');
    expect(rows(wbI, 'Institutional Developments').find((r) => r.id === inst)).toMatchObject({ row_type: 'proposal', publication_state: AWAITING });
    expect(rows(wbP, 'Institutional Developments')).toEqual([expect.objectContaining({ row_type: 'development', related_record_id: published, verification_outcome: 'verified_primary' })]);   // written when the record was published
    // A cell can never run as a formula; internal columns exist only internally.
    expect(rows(wbI, 'Policy and Regulatory Records').find((r) => r.id === bill)!.reviewer_notes).toBe("'=cmd reviewer note");
    expect(Object.keys(rows(wbP, 'Policy and Regulatory Records')[0]!)).not.toContain('reviewer_notes');
    expect(Object.keys(rows(wbP, 'Source Registry')[0]!)).not.toContain('notes');
    // Verification Results: the latest decision with three confidences and the supporting source; otherwise "not yet verified".
    expect(rows(wbP, 'Verification Results')).toEqual([expect.objectContaining({ subject_id: published, outcome: 'verified_primary', confidence_existence: 'high', confidence_status: 'medium', confidence_implementation: 'not_assessed',
      supporting_source: 'https://gov.example/law', unresolved_fields: 'in_force_on', sources_checked: 1 })]);
    expect(rows(wbI, 'Verification Results').find((r) => r.subject_id === bill)).toMatchObject({ outcome: NOT_VERIFIED, sources_checked: 0 });
    // Implementation: no rows exist, so every instrument says "Not assessed"; never a percentage.
    const impl = rows(wbI, 'Implementation Progress');
    expect(impl.length).toBe(3);
    expect(impl.every((r) => r.assessment === NOT_ASSESSED && r.row_type === NOT_ASSESSED)).toBe(true);
    expect(JSON.stringify(impl)).not.toContain('%');
    await ctx.db.query(`INSERT INTO intel_milestones (record_id, country, kind, title, due_on, state) VALUES ($1,'XK','entry_into_force','Entry into force','2026-06-01','published')`, [published]);
    const impl2 = (await buildDataset(ctx.db, { scope: 'public' })).sheets.find((s) => s.name === 'Implementation Progress')!.rows;
    expect(impl2).toEqual([expect.objectContaining({ record_id: published, row_type: 'milestone', assessment: 'Assessed', item: 'Entry into force' })]);
    // The codebook of the original snapshot and the Hub taxonomy are both in the methodology sheet; every column is in the dictionary.
    const method = rows(wbP, 'Methodology and Codebook');
    expect(method.some((r) => String(r.section).startsWith('Original research snapshot codebook') && r.variable_or_code === 'bletchley_declaration_2023')).toBe(true);
    expect(method.some((r) => r.section === 'Hub taxonomy' && r.variable_or_code === 'partially_applicable')).toBe(true);
    const dict = rows(wbI, 'Data Dictionary');
    for (const ws of wbI.worksheets.filter((w) => w.name !== 'Cover')) for (const h of (ws.getRow(1).values as any[]).slice(1)) expect(dict.some((d) => d.sheet === ws.name && d.column === h && d.description), `${ws.name}.${h}`).toBe(true);
    // The cover: version, extraction time, methodology, counts and coverage with denominators, citation; frozen header and filter.
    const cover = JSON.stringify(wbP.getWorksheet('Cover')!.getSheetValues());
    for (const s of ['t-1', '2026-12-01 00:00:00', 'Hub methodology 1.0', '1 of 1 records have a verification decision; 1 of 1 are verified', 'PUBLIC: published records only', 'How to cite', 'none (exported outside a monthly run)']) expect(cover).toContain(s);
    expect(JSON.stringify(wbI.getWorksheet('Cover')!.getSheetValues())).toContain('1 of 3 records have a verification decision');
    // Licence (migration 065) and the citation of this file's own version and date; the day of access is left to the reader.
    const coverRows = coverLines(pub);
    expect(coverRows.find(([k]) => k === 'Licence')?.[1]).toBe('aipolicy\'s own work in this database (summaries, classifications, structure and codebook) is available under CC BY 4.0 — reuse with credit to aipolicy. Texts and data from other sources keep their own terms; see Sources. Creative Commons Attribution 4.0 International (CC-BY-4.0): https://creativecommons.org/licenses/by/4.0/');
    expect(pub.citation).toBe(`aipolicy (2026). Global AI Law & Standards Database, version t-1, data as of 2026-12-01. A Swiss-based research project. https://aipolicy.ai/intelligence-hub/law-and-standards/ (accessed [date of access]).`);
    expect(cover).toContain(pub.citation);
    expect(wbP.getWorksheet('Source Registry')!.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 });
    expect(wbP.getWorksheet('Source Registry')!.autoFilter).toBeTruthy();
    expect(pub.coverage).toMatchObject({ denominator: 1, assessed: 1, verified: 1, verified_primary: 1, not_yet_verified: 0 });
    expect(internal.coverage).toMatchObject({ denominator: 3, assessed: 1, verified: 1, not_yet_verified: 2 });
    // CSV: the same ids and columns.
    const csv = csvFiles(pub).find((f) => f.table === 'records')!;
    expect(csv.data.split('\r\n')[0]).toMatch(/^﻿id,row_type,publication_state,country_code/);
    expect(csv.data).toContain(published);
    // Compare two versions by id and content hash.
    const later: Record<string, string> = { ...internal.snapshot, new: 'x' }; delete later[bill]; later[strategy] = 'changed';
    expect(compareSnapshots(internal.snapshot, later)).toMatchObject({ added: ['new'], removed: [bill], changed: [strategy], unchanged: 2 });
  });

  it('serves the public workbook only: internal files have no public address; path traversal is rejected; the admin API is permissioned and audited', async () => {
    const ctx = await setup({}, { ai });
    clearRobotsCache();
    await sources(ctx);
    const admin = await person(ctx, 'boss@x.org', 'admin'), editor = await person(ctx, 'ed@x.org', 'editor'), advisor = await person(ctx, 'adv@x.org', 'advisor');
    const { fetcher } = makeWeb();

    // Before any run: honest emptiness.
    const empty = await (await ctx.call('GET', '/v1/intel/dataset')).json() as any;
    expect(empty).toMatchObject({ available: false, latest_run: null, download: null, current: { published_records: 0, denominator: 0 } });
    expect((await ctx.call('GET', '/v1/intel/dataset/download')).status).toBe(404);

    // The control centre: permissions, settings, start.
    expect((await advisor('GET', '')).status).toBe(403);
    expect((await editor('PUT', '/settings', { day: 2 })).status).toBe(403);
    expect((await admin('PUT', '/settings', { day: 40 })).status).toBe(400);
    expect((await admin('PUT', '/settings', { day: 2, hour: 3 })).data.settings).toMatchObject({ day: 2, hour: 3, enabled: true });
    const view = (await editor('GET', '')).data;
    expect(view.settings.day).toBe(2);
    expect(new Date(view.next_scheduled).getUTCDate()).toBe(2);
    expect(view.current).toBeNull();
    const started = await editor('POST', '/start', { period: '2026-10', countries: ['XK'] });
    expect(started.status).toBe(201);
    expect((await editor('POST', '/start', { period: '2026-10' })).data).toMatchObject({ created: false, run: { id: started.data.run.id } });
    const id = started.data.run.id as string;
    expect((await editor('POST', `/runs/${id}/pause`)).status).toBe(200);
    expect((await editor('POST', `/runs/${id}/pause`)).status).toBe(409);
    expect((await editor('POST', `/runs/${id}/resume`)).status).toBe(200);
    await drive(ctx, { ai, verify: null, fetcher }, fetcher);
    const now = (await editor('GET', '')).data;
    expect(now.last_successful).toMatchObject({ id, status: 'completed', period: '2026-10' });
    expect(now.last_successful.stats.snapshot).toBeUndefined();                        // the hash list stays on the server
    expect(now.last_successful.stats.totals).toMatchObject({ sources_checked: 1, new_candidates: 1 });
    const detail = (await editor('GET', `/runs/${id}`)).data;
    expect(detail.run.countries[0]).toMatchObject({ code: 'XK', state: 'done' });
    expect(detail.files.length).toBe(18);
    expect(detail.files.every((f: any) => f.status === 'ok')).toBe(true);

    // The public endpoint: metadata with denominators and the public workbook; never an internal file.
    const meta = await (await ctx.call('GET', '/v1/intel/dataset')).json() as any;
    expect(meta).toMatchObject({ available: true, latest_run: { period: '2026-10', complete: true }, dataset_version: '2026-10-r1', counts: { published_records: 0 },
      verification_coverage: { denominator: 0, verified: 0, not_yet_verified: 0 }, download: { xlsx: '/v1/intel/dataset/download?period=2026-10&format=xlsx' } });
    expect(meta.licence).toMatchObject({ id: 'CC-BY-4.0', url: 'https://creativecommons.org/licenses/by/4.0/' });
    expect(meta.citation).toMatchObject({ version: '2026-10-r1' });
    expect(meta.citation.text).toMatch(/^aipolicy \(\d{4}\)\. Global AI Law & Standards Database, version 2026-10-r1, data as of \d{4}-\d{2}-\d{2}\. A Swiss-based research project\. https:\/\/aipolicy\.ai\/intelligence-hub\/law-and-standards\/ \(accessed \d{4}-\d{2}-\d{2}\)\.$/);
    const files = (await ctx.db.query<any>(`SELECT * FROM intel_archives WHERE run_id = $1`, [id])).rows;
    const pubWb = files.find((f) => f.kind === 'workbook' && !f.internal), intWb = files.find((f) => f.kind === 'workbook' && f.internal);
    // The files are open without an account (owner, 1 Dec 2026: open downloads); a signed-in reader's ticket still works.
    for (const p of [meta.download.xlsx, meta.download.csv]) {
      expect((await ctx.callAnon('GET', p)).status).toBe(200);
      expect((await ctx.callAnon('GET', await ticketFor(ctx, p))).status).toBe(200);
    }
    const dl = await ctx.call('GET', meta.download.xlsx);
    expect(dl.status).toBe(200);
    expect(dl.headers.get('content-disposition')).toContain('aipolicy-hub-2026-10-public.xlsx');
    const got = Buffer.from(await dl.arrayBuffer());
    expect(sha(got)).toBe(pubWb.sha256);
    expect(sha(got)).not.toBe(intWb.sha256);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(got as any);
    expect(wb.worksheets.map((w) => w.name)).toEqual(SHEETS);
    expect(JSON.stringify(wb.worksheets.map((w) => sheetRows(w)))).not.toContain('Artificial Intelligence Act (Law No. 12/2026)');   // the candidate is not in the public file…
    const iwb = new ExcelJS.Workbook();
    await iwb.xlsx.load(fs.readFileSync(resolveStored(intWb.storage_path)!) as any);
    expect(sheetRows(iwb.getWorksheet('Unverified Records')!).map((r) => r.title)).toEqual(['Artificial Intelligence Act (Law No. 12/2026)']);   // …it is in the internal one, flagged
    expect(sheetRows(iwb.getWorksheet('Monthly Changes')!).some((r) => r.change === 'new' && r.subject_type === 'proposal')).toBe(true);
    const csv = await ctx.call('GET', '/v1/intel/dataset/download?format=csv&table=sources');
    expect(csv.status).toBe(200);
    expect(await csv.text()).toContain('xk-gov');
    for (const q of ['format=xlsx&period=2026-10&internal=1', 'format=xlsx&period=2026-10&scope=internal']) expect(sha(Buffer.from(await (await ctx.call('GET', `/v1/intel/dataset/download?${q}`)).arrayBuffer()))).toBe(pubWb.sha256);
    for (const q of ['format=md', 'format=csv&table=../internal/records', 'format=csv&table=internal-records', 'period=../../etc', 'period=2026-10/../internal', 'format=xlsx&period=2026-1']) expect((await ctx.call('GET', `/v1/intel/dataset/download?${q}`)).status, q).toBe(400);
    expect((await ctx.call('GET', '/v1/intel/dataset/download?period=2026-09')).status).toBe(404);
    for (const p of [intWb.id, intWb.storage_path, intWb.filename, `archive/${intWb.id}/download`]) expect((await ctx.call('GET', `/v1/intel/dataset/${p}`)).status).toBe(404);
    // Even a row wrongly marked public is not served unless its file sits in the public folder of its period.
    await ctx.db.query(`UPDATE intel_archives SET internal = false, filename = 'aipolicy-hub-2026-10-public.xlsx', created_at = now() + interval '1 hour' WHERE id = $1`, [intWb.id]);
    expect(sha(Buffer.from(await (await ctx.call('GET', '/v1/intel/dataset/download?period=2026-10')).arrayBuffer()))).toBe(pubWb.sha256);
    await ctx.db.query(`UPDATE intel_archives SET internal = true, filename = 'aipolicy-hub-2026-10-internal.xlsx' WHERE id = $1`, [intWb.id]);
    // The public download is rate-limited.
    let limited = 0;
    for (let i = 0; i < 25; i++) if ((await ctx.call('GET', '/v1/intel/dataset/download?period=2026-10')).status === 429) limited++;
    expect(limited).toBeGreaterThan(0);

    // Path traversal: the resolver refuses anything outside the storage root, and so does the admin download.
    const root = storageRoot();
    const outside = path.join(os.tmpdir(), `hub-outside-${Date.now()}.txt`);
    fs.writeFileSync(outside, 'secret');
    fs.symlinkSync(outside, path.join(root, 'archive', 'link.txt'));
    for (const bad of ['../' + path.basename(outside), '../../etc/passwd', '/etc/passwd', 'archive/../../etc/passwd', 'archive\\..\\..\\x', 'archive/link.txt', 'archive/2026-10', 'archive/nope.txt', '', 'a\0b']) expect(resolveStored(bad), bad).toBeNull();
    expect(resolveStored(pubWb.storage_path)).toBeTruthy();
    await expect(storeFile(ctx.db, { relDir: '../../outside', filename: 'x.txt', data: 'x', kind: 'csv', title: 't', internal: true, by: 't' })).rejects.toThrow(/invalid storage path/);
    const evil = (await ctx.db.query<{ id: string }>(`INSERT INTO intel_archives (kind, title, filename, storage_path, bytes, sha256, created_by) VALUES ('csv','evil','passwd.md','../../../../etc/passwd',1,'x','t'), ('csv','evil','link.md','archive/link.txt',1,'x','t') RETURNING id`)).rows;
    for (const e of evil) {
      expect((await admin.raw('GET', `/archive/${e.id}/download`)).status).toBe(404);
      expect((await admin.raw('GET', `/archive/${e.id}/text`)).status).toBe(404);
    }
    expect((await admin.raw('GET', '/archive/..%2F..%2Fetc%2Fpasswd/download')).status).toBe(404);
    fs.rmSync(outside);

    // The archive page: files with their state, authenticated download (also of internal files), text view of the codebook.
    expect((await ctx.app.request(`/admin/api/intel/monthly/archive/${intWb.id}/download`)).status).toBe(401);
    expect((await advisor.raw('GET', `/archive/${intWb.id}/download`)).status).toBe(403);
    const arch = (await editor('GET', '/archive')).data;
    expect(arch.items.filter((f: any) => ['original_dataset', 'protocol', 'codebook'].includes(f.kind)).length).toBe(3);
    expect(arch.items.find((f: any) => f.id === pubWb.id)).toMatchObject({ dataset_version: '2026-10-r1', period: '2026-10', run_status: 'completed', status: 'ok', internal: false, records: 0 });
    expect(arch.items.find((f: any) => f.id === evil[0]!.id).status).toBe('missing');
    expect(arch.restore_note).toMatch(/database backups/);
    const idl = await editor.raw('GET', `/archive/${intWb.id}/download`);
    expect(idl.status).toBe(200);
    expect(sha(Buffer.from(await idl.arrayBuffer()))).toBe(intWb.sha256);
    const codebook = arch.items.find((f: any) => f.kind === 'codebook');
    expect((await editor('GET', `/archive/${codebook.id}/text`)).data.text).toContain('bletchley_declaration_2023');
    expect((await editor('GET', `/archive/${intWb.id}/text`)).status).toBe(404);          // not a text file

    // Generate again (new revision, same rows), compare two months, and the audit trail.
    const gen = await editor('POST', `/runs/${id}/generate/workbook`);
    expect(gen.data).toMatchObject({ ok: true, dataset_version: '2026-10-r2' });
    expect((await editor('POST', `/runs/${id}/generate/report`)).data.files.map((f: any) => f.kind).sort()).toEqual(['monthly_report', 'run_log']);
    expect((await ctx.db.query(`SELECT 1 FROM intel_archives WHERE run_id = $1`, [id])).rows.length).toBe(18);
    const second = (await editor('POST', '/start', { period: '2026-11', countries: ['XK'] })).data.run.id;
    const pid = (await ctx.db.query<{ id: string }>(`SELECT id FROM intel_proposals WHERE status = 'pending'`)).rows[0]!.id;
    await applyProposal(ctx.db, pid, { actor: 'Reviewer', publish: true });
    await drive(ctx, { ai, verify: null, fetcher }, fetcher);
    const cmp = (await editor('GET', `/compare?a=${id}&b=${second}`)).data;
    expect(cmp.counts).toEqual({ added: 1, changed: 0, removed: 1, unchanged: 0 });   // the approved candidate left; its record arrived
    expect(cmp.removed[0].id).toBe(pid);
    expect(cmp.added[0]).toMatchObject({ type: 'record', country: 'XK' });
    expect((await editor('GET', `/compare?a=${id}&b=nope`)).status).toBe(404);
    const after = await (await ctx.call('GET', '/v1/intel/dataset')).json() as any;
    expect(after).toMatchObject({ latest_run: { period: '2026-11' }, counts: { published_records: 1 }, verification_coverage: { denominator: 1, verified: 0, not_yet_verified: 1 }, current: { published_records: 1 } });
    const retry = await editor('POST', `/runs/${second}/retry-failed`);
    expect(retry.data).toEqual({ ok: true, countries: [] });
    expect((await editor('POST', `/runs/${second}/recheck`, { countries: [] })).status).toBe(400);
    const actions = (await ctx.db.query<{ action: string }>(`SELECT action FROM admin_audit ORDER BY id`)).rows.map((r) => r.action);
    for (const a of ['changed the Intelligence Hub monthly run schedule', 'started an Intelligence Hub monthly run', 'paused an Intelligence Hub monthly run', 'resumed an Intelligence Hub monthly run',
      'downloaded a file from the Intelligence Hub archive', 'generated the workbooks and CSV files of an Intelligence Hub monthly run', 'generated the monthly report of an Intelligence Hub monthly run']) expect(actions, a).toContain(a);
  });
});
