// M8.3 / M8.9 / M8.10 — operations: readiness endpoint, structured request logs, response headers, the performance
// indexes of migration 165 and the secret scanner (docs/OPERATIONS.md). Both engines.
import { describe, it, expect, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { setup } from './helpers.js';
import { redact, requestId } from '../src/core/log.js';
import { extensions } from '../src/core/extensions.js';

const lines = (spy: ReturnType<typeof vi.spyOn>): Record<string, any>[] => spy.mock.calls.map((c: unknown[]) => String(c[0])).filter((l: string) => l.startsWith('{')).map((l: string) => JSON.parse(l) as Record<string, any>);

describe('GET /v1/ready', () => {
  it('is not ready until the worker has ticked, then ready; says nothing beyond three ok/fail checks', async () => {
    const { app, db } = await setup();
    const before = await app.request('/v1/ready');
    expect(before.status).toBe(503);
    expect(before.headers.get('cache-control')).toBe('no-store');
    expect(await before.json()).toEqual({ ok: false, status: 'not_ready', checks: { database: 'ok', migrations: 'ok', worker: 'fail' } });

    await db.query(`INSERT INTO job_runs (job, started_at) VALUES ('system-health', now() - interval '1 minute')`);
    // The answer is reused for 5 seconds; a new app (a restart) asks again.
    const { createApp } = await import('../src/app.js');
    const { cfg } = await setup();
    const fresh = createApp({ cfg, db, mail: async () => {}, captcha: async () => true });
    const ok = await fresh.request('/v1/ready');
    expect(ok.status).toBe(200);
    const body = await ok.json();
    expect(body).toEqual({ ok: true, status: 'ready', checks: { database: 'ok', migrations: 'ok', worker: 'ok' } });
    expect(JSON.stringify(body)).not.toMatch(/\d{4}-\d\d|\.sql|version/);
  });

  it('fails the worker check when the last tick is stale, and the migrations check when one is pending', async () => {
    const { app, db } = await setup();
    await db.query(`INSERT INTO job_runs (job, started_at) VALUES ('queue', now() - interval '20 minutes')`);
    await db.query(`DELETE FROM schema_migrations WHERE version = (SELECT max(version) FROM schema_migrations)`);
    const res = await app.request('/v1/ready');
    expect(res.status).toBe(503);
    expect((await res.json()).checks).toEqual({ database: 'ok', migrations: 'fail', worker: 'fail' });
  });

  it('keeps /v1/health independent of the worker (the Docker health check)', async () => {
    const { app } = await setup();
    expect((await app.request('/v1/health')).status).toBe(200);
  });
});

describe('structured request logs', () => {
  const saved = process.env.LOG_REQUESTS;
  afterEach(() => { if (saved === undefined) delete process.env.LOG_REQUESTS; else process.env.LOG_REQUESTS = saved; vi.restoreAllMocks(); });

  it('writes one JSON line per request with id, route pattern, status and duration — never the address, query or body', async () => {
    process.env.LOG_REQUESTS = '1';
    const { app } = await setup();
    const out = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const res = await app.request('/v1/enforcement/records/someone%40example.org?q=private%20words&token=abcdefghijklmnopqrstuvwxyz123456', { headers: { 'x-request-id': 'trace-12345678' } });
    const res2 = await app.request('/v1/search?q=my+secret+search+terms');
    const got = lines(out);
    out.mockRestore();
    expect(res.headers.get('x-request-id')).toBe('trace-12345678');
    expect(res2.headers.get('x-request-id')).toMatch(/^[0-9a-f-]{36}$/);
    const l = got.find((x) => x.request_id === 'trace-12345678')!;
    expect(l).toMatchObject({ level: 'info', msg: 'request', method: 'GET', route: '/v1/enforcement/records/:id', status: res.status });
    expect(typeof l.duration_ms).toBe('number');
    expect(typeof l.t).toBe('string');
    const all = JSON.stringify(got);
    for (const leak of ['example.org', 'someone', 'private', 'abcdefghijklmnop', 'secret search', 'my+secret']) expect(all).not.toContain(leak);
    expect(got.find((x) => x.route === '/v1/search')).toBeTruthy();
  });

  it('does not log successful health and readiness polls, and is off in tests unless asked for', async () => {
    const { app } = await setup();
    delete process.env.LOG_REQUESTS;
    let out = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    await app.request('/v1/datasets');
    expect(lines(out)).toHaveLength(0);
    out.mockRestore();
    process.env.LOG_REQUESTS = '1';
    out = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    await app.request('/v1/health');
    expect(lines(out).filter((x) => x.route === '/v1/health')).toHaveLength(0);
  });

  it('an unhandled error is logged as JSON with a redacted message, the client sees only server_error', async () => {
    const { app, db } = await setup();
    const err = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const orig = db.query.bind(db);
    // A database failure whose message quotes a value (as PostgreSQL's do), during a public list.
    (db as any).query = async (sql: string, p?: unknown[]) => { if (/FROM obs_records/.test(sql)) throw Object.assign(new Error('duplicate key value "reader@example.org" violates constraint'), { code: 'XX000' }); return orig(sql as any, p as any); };
    const res = await app.request('/v1/enforcement/records');
    (db as any).query = orig;
    const got = lines(err);
    err.mockRestore();
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'server_error' });
    const l = got.find((x) => x.msg === 'unhandled error');
    expect(l).toMatchObject({ level: 'error', route: '/v1/enforcement/records', code: 'XX000', error: 'Error' });
    expect(JSON.stringify(got)).not.toContain('reader@example.org');
  });

  it('redact() and requestId() keep personal data and odd input out', () => {
    expect(redact('mail a.b@example.co.uk now')).toBe('mail [email] now');
    expect(redact('key "Sup3r-secret" bad')).toBe('key "…" bad');
    expect(redact(`token ${'A'.repeat(40)} end`)).toBe('token [redacted] end');
    expect(redact('ab '.repeat(200)).length).toBe(300);
    expect(requestId('ok-id-12345')).toBe('ok-id-12345');
    expect(requestId('bad id with spaces')).toMatch(/^[0-9a-f-]{36}$/);
    expect(requestId('<script>alert(1)</script>')).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('response headers (M8.9 review)', () => {
  it('API answers carry a deny-all CSP, Permissions-Policy and the secure headers; pages with their own CSP keep it', async () => {
    const { app } = await setup();
    const r = await app.request('/v1/datasets');
    expect(r.headers.get('content-security-policy')).toBe("default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    expect(r.headers.get('permissions-policy')).toContain('camera=()');
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(r.headers.get('strict-transport-security')).toMatch(/max-age=\d+/);
    expect(r.headers.get('x-frame-options')).toBe('SAMEORIGIN');
    expect(r.headers.get('referrer-policy')).toBe('no-referrer');
    const nf = await app.request('/v1/nothing-here');
    expect(nf.status).toBe(404);
    expect(nf.headers.get('content-security-policy')).toContain("default-src 'none'");
    const adm = await app.request('/admin/api/auth/me');
    expect(adm.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(adm.headers.get('x-robots-tag')).toBe('noindex, nofollow');
  });
});

describe('migration 165 performance indexes (M8.10)', () => {
  it('exist, and the planner can use them for the queries as the code writes them', async () => {
    const { db } = await setup();
    const idx = new Set((await db.query<{ indexname: string }>(`SELECT indexname FROM pg_indexes WHERE schemaname = 'public'`)).rows.map((r) => r.indexname));
    expect(idx.has('job_runs_started_idx')).toBe(true);
    const plan = async (sql: string) => (await db.query<any>(`EXPLAIN ${sql}`)).rows.map((r) => Object.values(r)[0]).join('\n');
    await db.query('SET enable_seqscan = off');
    expect(await plan(`SELECT max(started_at) FROM job_runs`)).toContain('job_runs_started_idx');
    if (!(await extensions(db)).pg_trgm) return;   // the trigram indexes exist only with pg_trgm (migration 041)
    for (const n of ['algo_systems_name_fold_trgm_idx', 'algo_systems_name_en_fold_trgm_idx', 'algo_systems_body_fold_trgm_idx', 'algo_systems_unit_fold_trgm_idx', 'doc_documents_find_trgm_idx', 'doc_documents_find_fold_trgm_idx']) expect(idx.has(n), n).toBe(true);
    // The Register search as routes/algorithms.ts build() writes it.
    const register = await plan(`SELECT count(*) FROM algo_systems s WHERE s.hidden_at IS NULL AND s.withdrawn_at IS NULL AND (s.search @@ to_tsquery('simple', 'police:*')
      OR s.search_fold @@ to_tsquery('simple', aip_fold('police:*')) OR aip_fold(s.name_original) ILIKE aip_fold('%police%') OR aip_fold(s.name_en) ILIKE aip_fold('%police%')
      OR aip_fold(s.public_body) ILIKE aip_fold('%police%') OR aip_fold(s.subnational_unit) ILIKE aip_fold('%police%') OR s.id = upper('police'))`);
    for (const n of ['algo_systems_name_fold_trgm_idx', 'algo_systems_name_en_fold_trgm_idx', 'algo_systems_body_fold_trgm_idx', 'algo_systems_unit_fold_trgm_idx']) expect(register).toContain(n);
    // The admin search's documents scope as admin/admin-search.ts FOLD_MATCH writes it.
    const { FOLD_MATCH } = await import('../src/admin/admin-search.js');
    const e = `coalesce(d.title, '') || ' ' || d.url || ' ' || coalesce(d.publisher, '')`;
    const docs = (await db.query<any>(`EXPLAIN SELECT d.id FROM doc_documents d WHERE ${FOLD_MATCH(e)}`, ['%police%'])).rows.map((r) => Object.values(r)[0]).join('\n');
    expect(docs).toContain('doc_documents_find_trgm_idx');
    expect(docs).toContain('doc_documents_find_fold_trgm_idx');
  });
});

describe('secret scan (M8.9)', () => {
  it('passes on the project and fails on a folder with a credential, without printing the value', () => {
    const script = new URL('../scripts/check-secrets.mjs', import.meta.url).pathname;
    expect(execFileSync('node', [script], { encoding: 'utf8' })).toContain('Secret scan: OK');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aipolicy-secret-scan-'));
    const fake = `sk-proj-${'Ab1'.repeat(14)}`;
    fs.writeFileSync(path.join(dir, 'config.ts'), `export const key = '${fake}';\nconst db = '${['postgresql://app', 'Wr0ngPlace@db.prod-host.net:5432/x'].join(':')}';\n`);
    let out = '';
    try { execFileSync('node', [script, dir], { encoding: 'utf8' }); } catch (e) { out = String((e as { stdout?: string }).stdout); }
    fs.rmSync(dir, { recursive: true, force: true });
    expect(out).toContain('config.ts:1  OpenAI key');
    expect(out).toContain('config.ts:2  database URL with password');
    expect(out).not.toContain(fake);
    expect(out).not.toContain('Wr0ngPlace');
  });
});
