// M8.4 / M8.5 — the public API description, API keys, usage analytics, data dictionaries and dataset snapshots
// (docs/API.md). The route inventory reads the composed application's own route table, so a public route that is added
// without a description (or described but removed) fails here.
import crypto from 'node:crypto';
import { describe, it, expect, beforeAll } from 'vitest';
import { setup } from './helpers.js';
import { hmac } from '../src/crypto.js';
import { DOWNLOADS } from '../src/account/downloads.js';
import { NOT_DESCRIBED, buildOpenApi, operations, toHonoPathPattern } from '../src/routes/openapi.js';
import { DICTIONARY_DATASETS, UNLISTED_BY_DESIGN } from '../src/routes/dictionary.js';
import { OBSERVATORY_DEFS } from '../src/modules/datasets/index.js';
import { exportRows, PUB } from '../src/modules/observatory/public.js';
import { takeSnapshot } from '../src/modules/api/snapshots.js';
import { hashApiKey } from '../src/modules/api/keys.js';
import { DEPRECATIONS } from '../src/modules/api/deprecations.js';
import { API_DESCRIPTION_VERSION } from '../src/routes/openapi.js';
import fs from 'node:fs';

type Ctx = Awaited<ReturnType<typeof setup>>;
const routesOf = (ctx: Ctx) => {
  const seen = new Set<string>();
  for (const r of (ctx.app as unknown as { routes: { method: string; path: string }[] }).routes) {
    if (r.method === 'ALL' || !/^\/v[12]\//.test(r.path)) continue;
    seen.add(`${r.method} ${r.path}`);
  }
  return [...seen];
};
async function staffCookie(ctx: Ctx, role: string) {
  const id = (await ctx.db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,'x',false) RETURNING id`,
    [`${role}-${crypto.randomBytes(3).toString('hex')}@api.test`, `API ${role}`, role])).rows[0]!.id;
  const token = crypto.randomBytes(24).toString('base64url');
  await ctx.db.query(`INSERT INTO staff_sessions (token_hash, user_id, stage, expires_at) VALUES ($1,$2,'full', now() + interval '1 hour')`, [hmac(ctx.cfg.hashSecret, `staff-session|${token}`), id]);
  return `aip_admin=${token}`;
}
const admin = (ctx: Ctx, cookie: string) => (method: string, path: string, body?: unknown) => ctx.app.request(`/admin/api${path}`, {
  method, headers: { 'content-type': 'application/json', 'x-admin-request': '1', cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
/** The described S2 (changes over time) routes without a path parameter. */
const S2_PLAIN = ['/v1/law-provisions/changes', '/v1/law-provisions/history.csv', '/v1/law-provisions/history.json', '/v1/law-provisions/text-versions.csv', '/v1/law-provisions/law-links.csv'];
const sha256 = (s: string) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');

describe('OpenAPI description (M8.4)', () => {
  let ctx: Ctx;
  beforeAll(async () => { ctx = await setup(); });

  it('describes every public route, and only routes that exist (route table of the composed app)', () => {
    const routes = routesOf(ctx);
    const described = new Set(operations().map((o) => `${o.method.toUpperCase()} ${toHonoPathPattern(o.path)}`));
    const excluded = (r: string) => NOT_DESCRIBED.some((x) => x.route.test(r));
    const missing = routes.filter((r) => !described.has(r) && !excluded(r));
    expect(missing, 'public routes without an OpenAPI description (add them to routes/openapi.ts, or to NOT_DESCRIBED with a reason)').toEqual([]);
    const absent = [...described].filter((d) => !routes.includes(d));
    expect(absent, 'described operations without a route').toEqual([]);
    const both = routes.filter((r) => described.has(r) && excluded(r));
    expect(both, 'a route both described and excluded').toEqual([]);
    const stale = NOT_DESCRIBED.filter((x) => !routes.some((r) => x.route.test(r))).map((x) => String(x.route));
    expect(stale, 'NOT_DESCRIBED rows that match no route').toEqual([]);
    expect(described.size).toBeGreaterThan(150);
  });

  it('every bulk download is described as needing a free reader account (session or ticket), and nothing else is', () => {
    const spec = buildOpenApi() as any;
    for (const [path, item] of Object.entries<any>(spec.paths)) for (const [m, op] of Object.entries<any>(item)) {
      const isDownload = m === 'get' && !!DOWNLOADS[path];
      expect(!!op['x-bulk-download'], `${m} ${path}`).toBe(isDownload);
      if (isDownload) expect(op.security).toEqual([{ readerSession: [] }, { downloadTicket: [] }]);
      else if (op.security.some((s: any) => s.readerSession)) expect(path).toBe('/v1/account/download-ticket');
      else expect(op.security).toEqual([{}, { apiKey: [] }]);   // anonymous, or with an optional key
    }
    for (const p of Object.keys(DOWNLOADS)) expect(spec.paths[p]?.get, p).toBeTruthy();
  });

  it('is a well-formed OpenAPI 3.1 document: unique operation ids, declared path parameters, resolvable references', async () => {
    const res = await ctx.call('GET', '/v1/openapi.json');
    expect(res.status).toBe(200);
    const spec = await res.json() as any;
    expect(spec.openapi).toBe('3.1.0');
    expect(spec.info.version).toMatch(/^\d+\.\d+\.\d+$/);
    const ids = new Set<string>();
    const refs: string[] = [];
    const walk = (v: unknown) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (k === '$ref') refs.push(x as string); else walk(x); } };
    walk(spec);
    for (const [path, item] of Object.entries<any>(spec.paths)) {
      const names = [...path.matchAll(/\{([A-Za-z_]+)\}/g)].map((m) => m[1]);
      for (const op of Object.values<any>(item)) {
        expect(ids.has(op.operationId), op.operationId).toBe(false);
        ids.add(op.operationId);
        expect(op.parameters.filter((p: any) => p.in === 'path').map((p: any) => p.name)).toEqual(names);
        expect(op.responses['200']).toBeTruthy();
        expect(op.summary.length).toBeGreaterThan(5);
      }
    }
    for (const r of refs) {
      const target = r.replace(/^#\//, '').split('/').reduce((o: any, k) => o?.[k], spec);
      expect(target, r).toBeTruthy();
    }
    // /v1/ready (the operations engineer's readiness check) is described, not changed.
    expect(spec.paths['/v1/ready'].get).toBeTruthy();
    // Observatory filters come from the definitions: every enum filter field is a parameter of /records.
    for (const d of OBSERVATORY_DEFS.filter((x) => x.dataset !== 'public-procurement')) {   // procurement removed 8 Dec 2026 (owner decision 15)
      const params = spec.paths[`${d.apiPath}/records`].get.parameters.map((p: any) => p.name);
      for (const f of d.fields.filter((x) => x.filter && x.kind === 'enum' && x.public !== false)) expect(params, `${d.dataset} ${f.name}`).toContain(f.name);
    }
  });

  it('versioning policy: the description version is in the changelog; deprecations carry their headers and a six-month notice', async () => {
    const doc = fs.readFileSync(new URL('../../docs/API.md', import.meta.url), 'utf8');
    expect(doc).toContain(`| ${API_DESCRIPTION_VERSION} |`);
    for (const d of DEPRECATIONS) expect(new Date(d.sunset).getTime() - new Date(d.announced).getTime(), d.route).toBeGreaterThanOrEqual(182 * 86_400_000);
    DEPRECATIONS.push({ method: 'GET', route: '/v1/coverage', announced: '2026-11-23', sunset: '2027-06-01', replacement: '/v1/intelligence/countries', note: 'test only' });
    try {
      const op = (buildOpenApi() as any).paths['/v1/coverage'].get;
      expect(op.deprecated).toBe(true);
      expect(op['x-deprecation'].sunset).toBe('2027-06-01');
      const res = await ctx.call('GET', '/v1/coverage');
      expect(res.status).toBe(200);
      expect(res.headers.get('deprecation')).toBe(`@${Date.parse('2026-11-23') / 1000}`);
      expect(res.headers.get('sunset')).toBe(new Date('2027-06-01').toUTCString());
      expect(res.headers.get('link')).toContain('rel="successor-version"');
      expect((await ctx.call('GET', '/v1/sources')).headers.get('deprecation')).toBeNull();
    } finally { DEPRECATIONS.pop(); }
  });

  it('every described GET without parameters answers (no 404 or 5xx) on an empty database', async () => {
    const bad: string[] = [];
    for (const o of operations()) {
      // /v1/ready answers 503 until a worker has run (that is what it is for).
      if (o.method !== 'get' || o.path.includes('{') || DOWNLOADS[o.path] || o.path === '/v1/ready') continue;
      const res = await ctx.call('GET', o.path);
      // Two answers depend on data an empty database does not have: the public monthly workbook and the Registry pulse.
      // Duties on the state answer 404 not_published while their own switch is off (sd_settings.public_api; content rule 1).
      // So do the changes over time of the matrix while lpm_settings.public_api_history is off (S2; checked switched on below).
      if (res.status === 404 && (o.path.startsWith('/v1/state-duties/') || S2_PLAIN.includes(o.path)) && (await res.clone().json()).error === 'not_published') continue;
      // Phase 6: the Accountability Index answers 404 not_published until the owner publishes the first edition (its method is always readable).
      if (res.status === 404 && o.path.startsWith('/v1/accountability-index') && (await res.clone().json()).error === 'not_published') continue;
      if (res.status >= 500 || (res.status === 404 && !['/v1/intel/dataset', '/v1/registry/pulse', '/v1/news/briefing'].includes(o.path))) bad.push(`${o.path} → ${res.status}`);
    }
    expect(bad).toEqual([]);
  }, 180_000);

  it('the changes over time of the matrix answer on an empty database once switched on, and say not_published while off', async () => {
    const S2 = operations().filter((o) => o.method === 'get' && S2_PLAIN.includes(o.path));
    expect(S2.map((o) => o.path).sort()).toEqual([...S2_PLAIN].sort());
    const prev = (await ctx.db.query<{ a: boolean; h: boolean }>(`SELECT public_api AS a, public_api_history AS h FROM lpm_settings WHERE id`)).rows[0]!;
    try {
      await ctx.db.query(`UPDATE lpm_settings SET public_api = true, public_api_history = false WHERE id`);
      for (const o of S2) {
        const res = await ctx.call('GET', o.path);
        expect([res.status, (await res.json() as any).error], o.path).toEqual([404, 'not_published']);
      }
      await ctx.db.query(`UPDATE lpm_settings SET public_api = true, public_api_history = true WHERE id`);
      for (const o of S2) {
        const res = await ctx.call('GET', o.path === '/v1/law-provisions/changes' ? `${o.path}?since=2026-01-01` : o.path);
        expect(res.status, o.path).toBe(200);
        const body = await res.text();
        if (o.produces === 'text/csv') expect(body.split('\r\n').filter(Boolean).length, o.path).toBe(2); // the notice and the header, no rows
        else expect(JSON.parse(body), o.path).toMatchObject({ wording: 'draft', ...(o.path.endsWith('changes') ? { changes: [] } : { rows: [] }) });
      }
      // `since` is required (described so): without it the answer is 400, never 404 or 5xx.
      expect((await ctx.call('GET', '/v1/law-provisions/changes')).status).toBe(400);
    } finally {
      await ctx.db.query(`UPDATE lpm_settings SET public_api = $1, public_api_history = $2 WHERE id`, [prev.a, prev.h]);
    }
  });
});

describe('API keys and usage analytics (M8.4)', () => {
  let ctx: Ctx;
  let as: ReturnType<typeof admin>;
  beforeAll(async () => { ctx = await setup({ TRUST_PROXY: '1' }); as = admin(ctx, await staffCookie(ctx, 'admin')); });

  it('anonymous access is unchanged; a wrong, revoked or expired key is refused; a valid key works; only the hash is stored', async () => {
    expect((await ctx.call('GET', '/v1/datasets')).status).toBe(200);
    expect((await ctx.call('GET', '/v1/datasets', undefined, { 'x-api-key': 'nonsense' })).status).toBe(401);
    expect(await (await ctx.call('GET', '/v1/datasets', undefined, { 'x-api-key': `aip_${'A'.repeat(43)}` })).json()).toEqual({ error: 'invalid_api_key' });

    const made = await as('POST', '/api-access/keys', { name: 'University lab', holder: 'Example University', requests_per_minute: 5, route_limit_multiplier: 3 });
    expect(made.status).toBe(201);
    const { key, item } = await made.json() as any;
    expect(key).toMatch(/^aip_[A-Za-z0-9_-]{43}$/);
    expect(item).toMatchObject({ name: 'University lab', status: 'active', prefix: key.slice(0, 12), requests_per_minute: 5, route_limit_multiplier: 3 });
    expect(JSON.stringify(item)).not.toContain(key);
    const row = (await ctx.db.query<any>('SELECT * FROM api_keys WHERE id = $1', [item.id])).rows[0];
    expect(row.key_hash).toBe(hashApiKey(key));
    expect(JSON.stringify(row)).not.toContain(key.slice(12));
    // The list never shows the value or the hash.
    const list = await (await as('GET', '/api-access/keys')).json() as any;
    expect(JSON.stringify(list)).not.toContain(row.key_hash);
    expect(JSON.stringify(list)).not.toContain(key.slice(12));

    expect((await ctx.call('GET', '/v1/datasets', undefined, { 'x-api-key': key })).status).toBe(200);
    // Per-key ceiling: 5 per minute over the whole API.
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await ctx.call('GET', '/v1/coverage', undefined, { 'x-api-key': key })).status);
    expect(statuses.slice(0, 4).every((s) => s === 200)).toBe(true);
    const limited = await ctx.call('GET', '/v1/coverage', undefined, { 'x-api-key': key });
    expect(limited.status).toBe(429);
    expect(await limited.json()).toEqual({ error: 'rate_limited', limit: 'api_key' });
    expect(limited.headers.get('retry-after')).toBe('60');
    // Anonymous callers are not affected by the key's ceiling.
    expect((await ctx.call('GET', '/v1/coverage')).status).toBe(200);

    // Raising the limit, then revoking: refused at once.
    expect((await as('PUT', `/api-access/keys/${item.id}/limits`, { requests_per_minute: 1000 })).status).toBe(200);
    expect((await ctx.call('GET', '/v1/sources', undefined, { 'x-api-key': key })).status).toBe(200);
    expect((await as('POST', `/api-access/keys/${item.id}/revoke`, { reason: 'test' })).status).toBe(200);
    expect((await ctx.call('GET', '/v1/sources', undefined, { 'x-api-key': key })).status).toBe(401);
    expect((await as('POST', `/api-access/keys/${item.id}/revoke`, {})).status).toBe(409);
    expect((await as('PUT', `/api-access/keys/${item.id}/limits`, { requests_per_minute: 10 })).status).toBe(409);
    // A key is never deleted and stays revoked (database rule).
    await expect(ctx.db.query('DELETE FROM api_keys WHERE id = $1', [item.id])).rejects.toThrow(/never deleted/);
    await expect(ctx.db.query('UPDATE api_keys SET revoked_at = NULL WHERE id = $1', [item.id])).rejects.toThrow(/stays revoked/);
    // Expired keys are refused.
    const exp = await (await as('POST', '/api-access/keys', { name: 'Short', expires_at: new Date(Date.now() + 3_600_000).toISOString() })).json() as any;
    await ctx.db.query(`ALTER TABLE api_keys DISABLE TRIGGER api_keys_guard`);
    await ctx.db.query(`UPDATE api_keys SET expires_at = now() - interval '1 second' WHERE id = $1`, [exp.item.id]);
    await ctx.db.query(`ALTER TABLE api_keys ENABLE TRIGGER api_keys_guard`);
    expect((await ctx.call('GET', '/v1/datasets', undefined, { 'x-api-key': exp.key })).status).toBe(401);
    // The activity log names the prefix, never the value.
    const log = (await ctx.db.query<any>(`SELECT action, detail FROM admin_audit WHERE action LIKE 'api_key.%' ORDER BY id`)).rows;
    expect(log.map((r) => r.action)).toEqual(['api_key.issue', 'api_key.limits', 'api_key.revoke', 'api_key.issue']);
    expect(JSON.stringify(log)).not.toContain(key.slice(12));
  });

  it('route limits are counted per key and multiplied; a forwarded address cannot pose as a key', async () => {
    const { key, item } = await (await as('POST', '/api-access/keys', { name: 'Bulk', requests_per_minute: 1000, route_limit_multiplier: 2 })).json() as any;
    // /v1/sources allows 120 per 10 minutes per client: with the key, 240.
    let ok = 0;
    for (let i = 0; i < 130; i++) if ((await ctx.call('GET', '/v1/sources', undefined, { 'x-api-key': key, 'x-forwarded-for': '203.0.113.7' })).status === 200) ok++;
    expect(ok).toBe(130);
    // The same address without the key keeps its own, unchanged limit.
    let anon = 0;
    for (let i = 0; i < 125; i++) if ((await ctx.call('GET', '/v1/sources', undefined, { 'x-forwarded-for': '203.0.113.7' })).status === 200) anon++;
    expect(anon).toBe(120);
    // A forwarded "address" in the key's form does not get the key's limits.
    let spoof = 0;
    for (let i = 0; i < 125; i++) if ((await ctx.call('GET', '/v1/sources', undefined, { 'x-forwarded-for': `apikey:${item.id}` })).status === 200) spoof++;
    expect(spoof).toBe(120);
  }, 120_000);

  it('usage is counted per day, method, route pattern and key — with no address, query or value', async () => {
    const { key, item } = await (await as('POST', '/api-access/keys', { name: 'Counter', requests_per_minute: 1000 })).json() as any;
    await ctx.call('GET', '/v1/enforcement/records/EN-00000000?secret=xyz', undefined, { 'x-forwarded-for': '198.51.100.9' });
    await ctx.call('GET', '/v1/enforcement/records/EN-00000001', undefined, { 'x-api-key': key });
    await ctx.call('GET', '/v1/health');
    await ctx.call('GET', '/v1/no-such-route/qzprobe');
    const r = await (await as('GET', '/api-access/usage?days=7')).json() as any;
    const rec = r.by_endpoint.find((e: any) => e.route === '/v1/enforcement/records/:id');
    expect(rec).toMatchObject({ method: 'GET', requests: 2, client_errors: 2 });
    expect(r.by_endpoint.some((e: any) => e.route === '/v1/health')).toBe(false);
    expect(r.by_endpoint.some((e: any) => e.route === '(no route)')).toBe(true);
    expect(r.by_key.find((k: any) => k.key_id === item.id)).toMatchObject({ name: 'Counter', requests: 1 });
    expect(r.by_key.find((k: any) => k.anonymous).requests).toBeGreaterThan(0);
    expect(r.by_day.length).toBeGreaterThan(0);
    const one = await (await as('GET', `/api-access/usage?days=7&key=${item.id}`)).json() as any;
    expect(one.totals.requests).toBe(1);
    // Nothing personal in the table: its columns, and its content.
    const cols = (await ctx.db.query<{ column_name: string }>(`SELECT column_name FROM information_schema.columns WHERE table_name = 'api_usage_daily' ORDER BY ordinal_position`)).rows.map((x) => x.column_name);
    expect(cols).toEqual(['day', 'method', 'route', 'key_id', 'requests', 'client_errors', 'rate_limited', 'server_errors']);
    const dump = JSON.stringify((await ctx.db.query('SELECT * FROM api_usage_daily')).rows);
    for (const s of ['198.51.100.9', '203.0.113.7', 'secret', 'xyz', 'EN-0000000', 'qzprobe']) expect(dump).not.toContain(s);
    expect((await as('GET', '/api-access/usage?days=0')).status).toBe(400);
    expect((await as('GET', '/api-access/usage?key=x')).status).toBe(400);
    const ov = await (await as('GET', '/api-access/overview')).json() as any;
    expect(ov.openapi.operations).toBeGreaterThan(150);
  });

  it('only administrators issue, change and revoke keys or read usage', async () => {
    for (const role of ['editor', 'analyst', 'researcher', 'advisor', 'reviewer']) {
      const other = admin(ctx, await staffCookie(ctx, role));
      expect((await other('GET', '/api-access/keys')).status, role).toBe(403);
      expect((await other('POST', '/api-access/keys', { name: 'x' })).status, role).toBe(403);
      expect((await other('GET', '/api-access/usage')).status, role).toBe(403);
    }
    const sa = admin(ctx, await staffCookie(ctx, 'super_admin'));
    expect((await sa('GET', '/api-access/keys')).status).toBe(200);
    expect((await as('POST', '/api-access/keys', { name: '' })).status).toBe(400);
    expect((await as('POST', '/api-access/keys', { name: 'x', requests_per_minute: 0 })).status).toBe(400);
    expect((await as('POST', '/api-access/keys', { name: 'x', expires_at: '2020-01-01T00:00:00Z' })).status).toBe(400);
  });
});

describe('data dictionaries and snapshots (M8.5)', () => {
  let ctx: Ctx;
  beforeAll(async () => { ctx = await setup(); });

  it('every listed dataset with records has a dictionary built from its own definitions', async () => {
    const listed = new Set(((await (await ctx.call('GET', '/v1/datasets')).json()) as any).items.map((d: any) => d.id));
    for (const d of DICTIONARY_DATASETS) {
      expect(listed.has(d.dataset), d.dataset).toBe(true);
      const res = await ctx.call('GET', `${d.api}/dictionary.json`);
      expect(res.status, d.dataset).toBe(200);
      const j = await res.json() as any;
      expect(j.dataset).toBe(d.dataset);
      expect(j.dictionary_version).toMatch(/^sha256:[0-9a-f]{16}$/);
      expect(j.tables.length).toBeGreaterThan(0);
      for (const t of j.tables) {
        // The Bias Registry's aggregate tables are small (2–5 columns); every record table has more than five.
        expect(t.fields.length, `${d.dataset}.${t.name}`).toBeGreaterThan(d.dataset === 'bias-registry' ? 1 : 5);
        for (const f of t.fields) { expect(f.name).toBeTruthy(); expect(f.label).toBeTruthy(); expect(['string', 'integer', 'number', 'boolean', 'array']).toContain(f.type); expect('description' in f).toBe(true); }
      }
      // The same version twice (deterministic).
      expect(((await (await ctx.call('GET', `${d.api}/dictionary.json`)).json()) as any).dictionary_version).toBe(j.dictionary_version);
    }
    // Observatories: exactly the export's columns (as the structure: with nothing published the completeness rule keeps
    // every field in the dictionary, while a download leaves out the columns no published record has), with the
    // vocabularies of the definition.
    // (the two record datasets of the intelligence observatories are not listed yet, by design: they have no dictionary until then)
    for (const d of OBSERVATORY_DEFS.filter((x) => !UNLISTED_BY_DESIGN.includes(x.dataset))) {
      expect((await ctx.call('GET', `${d.apiPath}/dictionary.json`)).status, d.dataset).toBe(200);
      const j = await (await ctx.call('GET', `${d.apiPath}/dictionary.json`)).json() as any;
      const t = await exportRows(ctx.db, d, `${PUB} AND false`, [], () => null, null, 'structure');
      expect(j.tables[0].fields.map((f: any) => f.name)).toEqual(t.head);
      for (const f of d.fields.filter((x) => x.kind === 'enum' && x.public !== false && x.export !== false && x.table === 'specific')) {
        const df = j.tables[0].fields.find((x: any) => x.name === f.name);
        expect(df.values.map((v: any) => v.code), `${d.dataset}.${f.name}`).toEqual(Object.keys(f.vocab!));
      }
    }
    // Every table names its R package among its downloads (owner, 24 Nov 2026: Download for R for every dataset).
    for (const d of DICTIONARY_DATASETS) for (const t of ((await (await ctx.call('GET', `${d.api}/dictionary.json`)).json()) as any).tables)
      expect(t.downloads.some((p: string) => p.endsWith('.r.zip')), `${d.dataset}.${t.name}`).toBe(true);
    // Codebook definitions are carried over (Incident Map: evidence grade).
    const im = await (await ctx.call('GET', '/v1/incidents/dictionary.json')).json() as any;
    expect(im.tables[0].fields.find((f: any) => f.name === 'evidence_grade').description).toMatch(/^A: an official document/);
    // A dataset that is not listed has no dictionary.
    await ctx.db.query(`UPDATE ds_datasets SET public = false WHERE id = 'enforcement'`);
    expect((await ctx.call('GET', '/v1/enforcement/dictionary.json')).status).toBe(404);
    await ctx.db.query(`UPDATE ds_datasets SET public = true WHERE id = 'enforcement'`);
  });

  it('snapshots: manifest hashed byte for byte, stable versions, no new version without a change, frozen rows', async () => {
    const as = admin(ctx, await staffCookie(ctx, 'editor'));
    expect((await ctx.call('GET', '/v1/datasets/incident-map/snapshots')).status).toBe(200);
    const first = await as('POST', '/datasets/snapshots', { dataset: 'incident-map' });
    expect(first.status).toBe(201);
    const s1 = (await first.json() as any).snapshot;
    expect(s1.version).toBe(new Date().toISOString().slice(0, 10));
    const again = await as('POST', '/datasets/snapshots', { dataset: 'incident-map' });
    expect(again.status).toBe(200);
    expect((await again.json() as any).snapshot.version).toBe(s1.version);

    const list = await (await ctx.call('GET', '/v1/datasets/incident-map/snapshots')).json() as any;
    expect(list.items).toHaveLength(1);
    expect(list.items[0]).toMatchObject({ version: s1.version, checksum: s1.checksum, manifest_url: `/v1/datasets/incident-map/snapshots/${s1.version}` });
    expect(list.items[0].created_by).toBeUndefined();
    const m = await ctx.call('GET', list.items[0].manifest_url);
    const body = await m.text();
    expect(`sha256:${sha256(body)}`).toBe(s1.checksum);
    expect(m.headers.get('x-checksum-sha256')).toBe(sha256(body));
    const manifest = JSON.parse(body);
    expect(manifest).toMatchObject({ dataset: 'incident-map', version: s1.version, records: [] });
    expect(Object.keys(manifest)).toEqual(['dataset', 'name', 'version', 'created_at', 'counts', 'data_as_of', 'dictionary_version', 'licence', 'record_unit', 'records']);
    // A change gives the next version of the day.
    const s2 = await takeSnapshot(ctx.db, 'incident-map', { by: 'test', dictionaryVersion: 'sha256:changed', counts: { registryPublicMin: 50, registryCellMin: 5 } });
    expect(s2.created).toBe(true);
    expect(s2.snapshot.version).toBe(`${s1.version}.2`);
    // Aggregate only: counts, never records.
    const br = await takeSnapshot(ctx.db, 'bias-registry', { by: 'test', dictionaryVersion: null, counts: { registryPublicMin: 50, registryCellMin: 5 } });
    const brm = await (await ctx.call('GET', `/v1/datasets/bias-registry/snapshots/${br.snapshot.version}`)).json() as any;
    expect(brm.records).toBeNull();
    // Frozen, and only listed datasets.
    await expect(ctx.db.query(`UPDATE ds_snapshots SET checksum = NULL WHERE dataset = 'incident-map'`)).rejects.toThrow(/never changed/);
    await expect(ctx.db.query(`DELETE FROM ds_snapshots`)).rejects.toThrow(/never changed/);
    expect((await as('POST', '/datasets/snapshots', { dataset: 'news' })).status).toBe(404);
    expect((await ctx.call('GET', '/v1/datasets/news/snapshots')).status).toBe(404);
    expect((await ctx.call('GET', '/v1/datasets/incident-map/snapshots/1999-01-01')).status).toBe(404);
    const advisor = admin(ctx, await staffCookie(ctx, 'advisor'));
    expect((await advisor('POST', '/datasets/snapshots', { dataset: 'incident-map' })).status).toBe(403);
    const log = (await ctx.db.query<any>(`SELECT action FROM admin_audit WHERE action = 'dataset.snapshot'`)).rows;
    expect(log).toHaveLength(1);
  });
});
