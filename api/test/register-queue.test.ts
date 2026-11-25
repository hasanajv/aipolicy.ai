// M4.5: the Algorithm Register's monthly refresh on the shared queue. One job per source (adapter) with an
// idempotency key per source, period and run; retries and the dead letter; an attempt per try in src_attempts; the
// downloaded files in the document store (a copy only where the licence permits); the refresh's guards unchanged
// (their own tests are algorithms.test.ts and audit-register.test.ts, which run unchanged on the queue).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { testResolver } from './setup.js';
import { setHostResolver } from '../src/core/http.js';
import { buildSnapshot } from '../src/algorithms/build-snapshot.js';
import { importSnapshot } from '../src/algorithms/import.js';
import { runRefresh, registerJob as registerJobRaw, queueRefresh, executeNextRun, adoptRetried } from '../src/algorithms/refresh.js';
import { ran } from './helpers.js';
/** registerJob as these tests use it: the register is always imported first, so the job is never skipped. */
const registerJob = async (...a: Parameters<typeof registerJobRaw>) => ran(await registerJobRaw(...a));
import { REGISTER_SOURCE, REGISTER_SOURCE_TYPE } from '../src/algorithms/refresh-jobs.js';
import { runOwnJobs, runRegisteredQueue } from '../src/modules/jobs/registry.js';
import { retryDead } from '../src/modules/jobs/queue.js';
import { jobCatalog } from '../src/worker.js';
import type { Adapter } from '../src/algorithms/adapters/types.js';

process.env.HUB_STORAGE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'register-queue-test-'));
const S = 'xx-register', T = 'yy-register';
const row = (o: Record<string, unknown>) => ({
  source_id: S, source_record_id: 'r1', entry_url: 'https://register.example/r1', retrieved_at: '2026-11-17T10:00:00Z', jurisdiction: 'NL', level: 'local', public_body: 'Gemeente Utrecht',
  public_body_type: 'municipality', name_original: 'Parkeercontrole', language: 'nl', description_original: 'Scanauto controleert kentekens.', status: 'in_use', start_date: '2021-03',
  policy_area: 'transport_and_mobility', policy_area_basis: 'source_field', function: 'image_or_video_analysis', function_basis: 'rule', technology: 'computer_vision', technology_basis: 'rule',
  automation_level: 'human_decides_with_support', automation_basis: 'rule', ...o });
const source = (id: string, o: Record<string, unknown> = {}) => ({ id, name: `Register ${id}`, owner: 'Owner', jurisdiction: 'NL', level: 'national', url: 'https://register.example/', data_url: 'https://register.example/data.json',
  format: 'json', licence: 'CC0', first_published: '2023', entries_in_source: 3, entries_ingested: 3, ingested: true, not_ingested_reason: null, retrieved_at: '2026-11-17T10:00:00Z', sha256: 'ab',
  machine_readable: true, automation_feasibility: 'high', fields_available: ['name_original'], field_coverage: { rows: 3 }, ...o });
const ROWS = [row({}), row({ source_record_id: 'r2', name_original: 'Tweede' }), row({ source_record_id: 'r3', name_original: 'Derde' })];
const TROWS = ROWS.map((r) => ({ ...r, source_id: T, entry_url: String(r.entry_url).replace('register.example', 'other.example') }));
const strip = ({ source_id: _s, ...r }: Record<string, unknown>) => r;
async function ready() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'register-queue-research-'));
  const put = (file: string, data: string) => { fs.mkdirSync(path.join(root, 'europe'), { recursive: true }); fs.writeFileSync(path.join(root, 'europe', file), data); };
  fs.writeFileSync(path.join(root, 'SPEC.md'), '# spec');
  put('sources.json', JSON.stringify([source(S), source(T, { licence: null, data_url: 'https://other.example/data.json' })]));
  put('entries.jsonl', [...ROWS, ...TROWS].map((r) => JSON.stringify(r)).join('\n'));
  put('coverage.json', '[]'); put('failed.json', '[]');
  const ctx = await setup();
  await importSnapshot(ctx.db, { dir: buildSnapshot(root, '2026-11', fs.mkdtempSync(path.join(os.tmpdir(), 'register-queue-snap-'))).out });
  await ctx.db.query(`UPDATE algo_sources SET refresh_mode = 'automatic', refresh_enabled = true WHERE id IN ($1, $2)`, [S, T]);
  return ctx;
}
const now = () => new Date('2026-12-01T00:05:00Z');
/** An adapter that downloads its file through the context (the shared client), like the real ones. */
const reading = (id: string, host: string, rows: () => Record<string, unknown>[], calls: { n: number }): Adapter => ({ name: `fake ${id}`, sources: [id],
  run: async (ctx) => { calls.n++; const g = await ctx.get(`https://${host}/data.json`); return { rows: { [id]: rows() }, raw: [{ name: 'data.json', url: g.url, data: g.data, contentType: g.contentType }] }; } });
const okFetch = async (u: string) => (new URL(u).pathname === '/robots.txt' ? new Response('', { status: 404 }) : new Response(JSON.stringify({ rows: 3 }), { status: 200, headers: { 'content-type': 'application/json', etag: '"v1"' } }));
const q = async (ctx: Awaited<ReturnType<typeof setup>>, sql: string, p: unknown[] = []) => (await ctx.db.query<any>(sql, p)).rows;

describe('Register refresh on the shared queue (M4.5)', () => {
  it('one job per source with its key; attempts; documents by licence; staging cleared; the shared queue leaves the jobs alone', async () => {
    const ctx = await ready();
    const a = { n: 0 }, b = { n: 0 };
    const adapters = { x: reading(S, 'register.example', () => ROWS.map(strip), a), y: reading(T, 'other.example', () => TROWS.map(strip), b) };
    const run = await queueRefresh(ctx.db, { by: 'Valon Hasanaj', trigger: 'manual', now: now() });
    const done = await executeNextRun(ctx.db, { adapters, now, fetcher: okFetch as any, gapMs: 0 });
    expect(done).toMatchObject({ id: run.run.id, status: 'completed', snapshot: '2026-12' });
    const jobs = await q(ctx, `SELECT type, status, attempts, idempotency_key, dataset, payload FROM intel_jobs WHERE type = $1 ORDER BY id`, [REGISTER_SOURCE_TYPE]);
    expect(jobs.map((j) => [j.status, j.attempts, j.dataset])).toEqual([['succeeded', 1, 'algorithm-register'], ['succeeded', 1, 'algorithm-register']]);
    expect(jobs.map((j) => j.idempotency_key)).toEqual([`register:2026-12:${S}:run-${run.run.id}.0`, `register:2026-12:${T}:run-${run.run.id}.0`]);
    // One attempt per try in the source registry, linked to the job.
    const att = await q(ctx, `SELECT s.legacy_id, a.ok, a.found, a.job_id IS NOT NULL AS has_job FROM src_attempts a JOIN src_sources s ON s.id = a.source_id ORDER BY a.id`);
    expect(att).toEqual([{ legacy_id: S, ok: true, found: 3, has_job: true }, { legacy_id: T, ok: true, found: 3, has_job: true }]);
    // The files in the document store: a copy for the CC0 source, metadata and checksum only where the licence is unknown.
    const docs = await q(ctx, `SELECT d.url, v.storage_policy, v.storage_path IS NOT NULL AS copy, v.http_headers->>'etag' AS etag FROM doc_documents d JOIN doc_versions v ON v.document_id = d.id ORDER BY d.url`);
    expect(docs).toEqual([{ url: 'https://other.example/data.json', storage_policy: 'metadata_only', copy: false, etag: '"v1"' }, { url: 'https://register.example/data.json', storage_policy: 'raw_stored', copy: true, etag: '"v1"' }]);
    // The run's archive is as before (raw files under the snapshot), and the staged copies are gone.
    expect((await q(ctx, `SELECT kind FROM algo_files WHERE snapshot = '2026-12' ORDER BY kind, storage_path`)).map((f) => f.kind)).toEqual(['raw', 'raw', 'run_log', 'workbook']);
    expect(await q(ctx, `SELECT count(*)::int AS n FROM algo_refresh_files`)).toEqual([{ n: 0 }]);
    expect((await q(ctx, `SELECT status, output IS NULL AS cleared FROM algo_refresh_fetches ORDER BY id`))).toEqual([{ status: 'applied', cleared: true }, { status: 'applied', cleared: true }]);
    // The admin run page lists the per-source jobs; the automation centre's catalogue has the type.
    expect((await jobCatalog(ctx.db)).find((e) => e.name === REGISTER_SOURCE_TYPE)).toMatchObject({ kind: 'queue', dataset: 'algorithm-register', area: 'hub' });
    // A job of a run is never taken by the shared "queue" worker job.
    const stray = await REGISTER_SOURCE.enqueue(ctx.db, { fetch_id: 1, run_key: 'other', sources: [S] }, { idempotencyKey: 'stray' });
    expect((await runRegisteredQueue(ctx.db, {}, { minutes: 0.05 })).done[REGISTER_SOURCE_TYPE]).toBeUndefined();
    expect((await q(ctx, `SELECT status FROM intel_jobs WHERE id = $1`, [stray.id]))[0].status).toBe('queued');
    expect(a.n + b.n).toBe(2);
  });

  it('a server error is tried once more, then the dead letter; a refusal is not retried; the failed source keeps its rows', async () => {
    const ctx = await ready();
    const calls = { five: 0, robots: 0 };
    const five: Adapter = { name: 'five', sources: [S], run: async () => { calls.five++; throw new Error('HTTP 503 from register.example/data.json'); } };
    const robots: Adapter = { name: 'robots', sources: [T], run: async () => { calls.robots++; throw new Error('robots.txt of other.example does not allow /data.json'); } };
    const before = await q(ctx, `SELECT id, content_hash, withdrawn_at FROM algo_systems ORDER BY id`);
    const r = await runRefresh(ctx.db, { adapters: { five, robots }, now }, { by: 'test' });
    expect(r).toMatchObject({ status: 'failed', snapshot: null, totals: { failed: 2 } });
    expect(calls).toEqual({ five: 2, robots: 1 });
    const jobs = await q(ctx, `SELECT payload->'sources'->>0 AS src, status, attempts, dead_at IS NOT NULL AS dead, last_error_class FROM intel_jobs WHERE type = $1 ORDER BY id`, [REGISTER_SOURCE_TYPE]);
    expect(jobs).toEqual([{ src: S, status: 'failed', attempts: 2, dead: true, last_error_class: 'http_5xx' }, { src: T, status: 'failed', attempts: 1, dead: true, last_error_class: 'robots' }]);
    expect((await q(ctx, `SELECT count(*)::int AS n, count(*) FILTER (WHERE NOT ok)::int AS failed FROM src_attempts`))[0]).toEqual({ n: 3, failed: 3 });
    expect(await q(ctx, `SELECT id, content_hash, withdrawn_at FROM algo_systems ORDER BY id`)).toEqual(before);
    expect((await q(ctx, `SELECT last_refresh_status, last_refresh_error FROM algo_sources WHERE id = $1`, [S]))[0]).toEqual({ last_refresh_status: 'failed', last_refresh_error: 'HTTP 503 from register.example/data.json' });
    // Retried from the dead letter after the run: a new refresh of that source, once.
    await retryDead(ctx.db, { type: REGISTER_SOURCE_TYPE, errorClass: 'http_5xx' }, 'Valon Hasanaj');
    const runId = await adoptRetried(ctx.db);
    expect((await q(ctx, `SELECT trigger, only_sources, status, requested_by FROM algo_runs WHERE id = $1`, [runId]))[0]).toEqual({ trigger: 'manual', only_sources: [S], status: 'queued', requested_by: 'dead-letter retry (automation centre)' });
    expect((await q(ctx, `SELECT status FROM intel_jobs WHERE type = $1 AND payload->'sources'->>0 = $2`, [REGISTER_SOURCE_TYPE, S]))[0].status).toBe('cancelled');
    expect(await adoptRetried(ctx.db)).toBeNull();
  });

  it('a run taken up again uses what its earlier attempt downloaded (staged), and an applied source is not written twice', async () => {
    const ctx = await ready();
    const calls = { n: 0 };
    const changed = () => ROWS.map((r, i) => strip(i === 0 ? { ...r, status: 'decommissioned' } : r));
    const adapters = { x: reading(S, 'register.example', changed, calls) };
    const run = (await queueRefresh(ctx.db, { by: 'scheduler', trigger: 'scheduled', now: now(), period: '2026-12' })).run;
    // The earlier attempt downloaded (its job finished) and then the worker stopped before writing anything.
    const key = `run-${run.id}.0`;
    const fid = (await q(ctx, `INSERT INTO algo_refresh_fetches (run_key, run_id, period, adapter, source_ids) VALUES ($1,$2,'2026-12','x',$3) RETURNING id::int AS id`, [key, run.id, [S]]))[0].id;
    await REGISTER_SOURCE.enqueue(ctx.db, { fetch_id: fid, run_key: key, sources: [S] }, { idempotencyKey: `register:2026-12:${S}:${key}` });
    await runOwnJobs(ctx.db, { adapters, now, fetcher: okFetch as any, gapMs: 0 }, [REGISTER_SOURCE_TYPE], { run_key: key });
    expect(calls.n).toBe(1);
    const done = await executeNextRun(ctx.db, { adapters, now, fetcher: okFetch as any, gapMs: 0 });
    expect(done).toMatchObject({ status: 'completed', snapshot: '2026-12' });
    expect(calls.n).toBe(1);                                                                    // not downloaded again
    expect(await q(ctx, `SELECT count(*)::int AS n FROM intel_jobs WHERE type = $1`, [REGISTER_SOURCE_TYPE])).toEqual([{ n: 1 }]);   // the same job (idempotency key)
    expect((await q(ctx, `SELECT change FROM algo_changes WHERE snapshot = '2026-12'`)).map((c) => c.change)).toEqual(['changed']);
    // Taken up again once more (as after a crash at the very end): nothing is downloaded or written twice.
    await ctx.db.query(`UPDATE algo_runs SET status = 'running', started_at = now() - interval '91 minutes' WHERE id = $1`, [run.id]);
    const again = await registerJob(ctx.db, { adapters, now: () => new Date('2026-12-01T03:00:00Z'), fetcher: okFetch as any, gapMs: 0 });
    expect(again.ran).toMatchObject({ id: run.id, status: 'completed', snapshot: '2026-12', attempts: 2 });
    expect(calls.n).toBe(1);
    expect(await q(ctx, `SELECT count(*)::int AS n FROM algo_changes WHERE snapshot = '2026-12'`)).toEqual([{ n: 1 }]);
    expect((await q(ctx, `SELECT id FROM algo_snapshots ORDER BY id`)).map((s) => s.id)).toEqual(['2026-11', '2026-12']);
  });

  it('the network circuit breaker judges the whole run, across its jobs', async () => {
    const ctx = await ready();
    // Each download alone tries two hosts (below the breaker's minimum of three); together they tried four, all unreachable.
    const two = (id: string, hosts: string[]): Adapter => ({ name: `two ${id}`, sources: [id], run: async (c) => { for (const h of hosts) await c.get(`https://${h}/data.json`).catch(() => null); throw new Error('nothing could be downloaded'); } });
    const before = await q(ctx, `SELECT id, last_refresh_status, last_refresh_error FROM algo_sources ORDER BY id`);
    setHostResolver(async (h) => { throw Object.assign(new Error(`getaddrinfo ENOTFOUND ${h}`), { code: 'ENOTFOUND' }); });
    let r;
    try { r = await runRefresh(ctx.db, { adapters: { a: two(S, ['a.example', 'b.example']), b: two(T, ['c.example', 'd.example']) }, now, gapMs: 0, fetcher: okFetch as any }, { by: 'test' }); }
    finally { setHostResolver(testResolver); }
    expect(r.network_error).toMatch(/^network: 4 of 4 hosts/);
    expect(r.sources).toEqual([]);
    expect(await q(ctx, `SELECT id, last_refresh_status, last_refresh_error FROM algo_sources ORDER BY id`)).toEqual(before);
    expect(await q(ctx, `SELECT count(*)::int AS n FROM algo_snapshots`)).toEqual([{ n: 1 }]);
  });
});
