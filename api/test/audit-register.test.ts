// Global Algorithm Register: one test per finding of the backend audit of 18 November 2026 (H3, M2, M3, M4, M6, M7,
// L3, L4, L8, L9, L11) and of the browser audit that followed (accent-insensitive search, sorting by what is shown,
// a page beyond the last one, start dates in the future). Each test fails on the code as it was before the fix.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { hashSecret } from '../src/crypto.js';
import { buildSnapshot } from '../src/algorithms/build-snapshot.js';
import { importSnapshot } from '../src/algorithms/import.js';
import { stableId, guardFormula } from '../src/algorithms/merge.js';
import { runRefresh, registerJob as registerJobRaw, registerDue, diffSource } from '../src/algorithms/refresh.js';
import { ran } from './helpers.js';
/** registerJob as these tests use it: the register is always imported first, so the job is never skipped. */
const registerJob = async (...a: Parameters<typeof registerJobRaw>) => ran(await registerJobRaw(...a));
import { createContext } from '../src/algorithms/http.js';
import { ADAPTERS } from '../src/algorithms/adapters/index.js';
import type { Adapter } from '../src/algorithms/adapters/types.js';
import { MONTHLY_DEFAULTS } from '../src/intel/monthly.js';

process.env.HUB_STORAGE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'algo-audit-test-'));
const W = { 'x-admin-request': '1' };
const S = 'xx-register';
const row = (o: Record<string, unknown>) => ({
  source_id: S, source_record_id: 'r1', entry_url: 'https://register.example/r1', retrieved_at: '2026-11-17T10:00:00Z', source_updated: '2026-10-01', jurisdiction: 'NL', level: 'local',
  subnational_unit: 'Utrecht', public_body: 'Gemeente Utrecht', public_body_type: 'municipality', name_original: 'Parkeercontrole', name_en: null, language: 'nl', description_original: 'Scanauto controleert kentekens.',
  src_category: 'Verkeer', src_status: 'In gebruik', status: 'in_use', start_date: '2021-03', end_date: null, developer: 'Leverancier BV', developer_type: 'external', src_risk_label: null,
  impact_assessment: 'yes', impact_assessment_detail: 'DPIA', personal_data: 'yes', human_oversight_original: 'Een medewerker beoordeelt elke foto.', legal_basis_original: 'Parkeerverordening', contact_original: 'info@utrecht.example',
  policy_area: 'transport_and_mobility', policy_area_basis: 'source_field', function: 'image_or_video_analysis', function_basis: 'rule', technology: 'computer_vision', technology_basis: 'rule',
  automation_level: 'human_decides_with_support', automation_basis: 'rule', notes: null, ...o });
const source = (id: string, o: Record<string, unknown> = {}) => ({ id, name: `Register ${id}`, owner: 'Owner', jurisdiction: 'NL', level: 'national', url: 'https://register.example/', data_url: 'https://register.example/data.json',
  format: 'json', licence: 'CC0', mandate: null, first_published: '2023', update_frequency_stated: null, entries_in_source: 6, entries_ingested: 6, ingested: true, not_ingested_reason: null, retrieved_at: '2026-11-17T10:00:00Z',
  sha256: 'ab', machine_readable: true, automation_feasibility: 'high', fields_available: ['name_original'], notes: null, field_coverage: { rows: 6 }, ...o });
/** Six rows of one register; countries, names and start dates chosen for the sorting and search tests. */
const ROWS = [
  row({}),                                                                                                                             // NL  2021-03
  row({ source_record_id: 'r2', name_original: 'Système de tri des demandes', public_body: 'Ville de Québec', subnational_unit: 'Québec', jurisdiction: 'CA', language: 'fr', start_date: '2019' }),
  row({ source_record_id: 'r3', name_original: 'Sagsbehandling', public_body: 'Københavns Kommune', jurisdiction: 'DK', language: 'da', start_date: 'March 2020' }),      // not a date we can read
  row({ source_record_id: 'r4', name_original: 'Antragsprüfung', public_body: 'Stadt Köln', jurisdiction: 'DE', language: 'de', start_date: '2020-11-05' }),
  row({ source_record_id: 'r5', name_original: 'Planned triage', public_body: 'Example Agency', jurisdiction: 'US', language: 'en', start_date: '2031', status: 'planned' }),   // in the future
  row({ source_record_id: 'r6', name_original: 'Chatbot', public_body: 'Ville de Paris', jurisdiction: 'FR', language: 'fr', start_date: null }),
];
const strip = ({ source_id: _s, ...r }: Record<string, unknown>) => r;
const BASE = () => ROWS.map(strip);
const id = (rid: string, src = S) => stableId(src, rid);
function research(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'algo-audit-research-'));
  const put = (c: string, file: string, data: unknown) => { fs.mkdirSync(path.join(root, c), { recursive: true }); fs.writeFileSync(path.join(root, c, file), typeof data === 'string' ? data : JSON.stringify(data)); };
  fs.writeFileSync(path.join(root, 'SPEC.md'), '# spec');
  put('europe', 'sources.json', [source(S), source('aa-second', { name: 'A second register', entries_ingested: 1 })]);
  put('europe', 'entries.jsonl', [...ROWS, row({ source_id: 'aa-second', source_record_id: 's1', name_original: 'Zeta system', public_body: 'Zeta Office' })].map((r) => JSON.stringify(r)).join('\n'));
  put('europe', 'coverage.json', []);
  put('europe', 'failed.json', []);
  return root;
}
async function ready() {
  const ctx = await setup();
  const built = buildSnapshot(research(), '2026-11', fs.mkdtempSync(path.join(os.tmpdir(), 'algo-audit-snapshot-')));
  await importSnapshot(ctx.db, { dir: built.out });
  const get = async (p: string) => { const res = await ctx.call('GET', `/v1/algorithms${p}`); return { status: res.status, res, body: res.headers.get('content-type')?.includes('json') ? await res.json() as any : await res.text() }; };
  return { ...ctx, get };
}
type Ctx = Awaited<ReturnType<typeof ready>>;
const fake = (rows: () => Record<string, unknown>[], o: Partial<Adapter> = {}): Adapter => ({ name: 'fake', sources: [S], run: async () => ({ rows: { [S]: rows() }, raw: [] }), ...o });
const now = () => new Date('2026-12-01T00:05:00Z');
async function staffOf(ctx: Ctx, role: string) {
  const email = `${role}@y.org`;
  await ctx.db.query(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,$4,false) ON CONFLICT DO NOTHING`, [email, `The ${role}`, role, await hashSecret('correct horse battery')]);
  const res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email, password: 'correct horse battery' }) });
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
  return (method: string, p: string, body?: unknown) => ctx.app.request('/admin/api/intel/register' + p, { method, headers: { 'content-type': 'application/json', cookie, ...W }, body: body === undefined ? undefined : JSON.stringify(body) });
}
const live = async (ctx: Ctx) => (await ctx.db.query<any>(`SELECT id, source_record_id, withdrawn_at IS NOT NULL AS withdrawn, hidden_at IS NOT NULL AS hidden FROM algo_systems WHERE source_id = $1 ORDER BY source_record_id`, [S])).rows;

describe('audit H3: a hidden entry does not come back when its source gives it a new id', () => {
  it('a new row with the body and name of a hidden row of the same source arrives hidden, and the run report says so', async () => {
    const ctx = await ready();
    const editor = await staffOf(ctx, 'editor');
    expect((await editor('POST', `/systems/${id('r1')}/hide`, { reason: 'Complaint: the entry names a person.' })).status).toBe(200);
    expect((await ctx.get('/systems?q=parkeercontrole')).body.total).toBe(0);
    // Next edition: the same six systems, but the source now lists the hidden one under a new id.
    const r = await runRefresh(ctx.db, { adapters: { x: fake(() => BASE().map((x) => (x.source_record_id === 'r1' ? { ...x, source_record_id: 'Y2027|r1', entry_url: 'https://register.example/2027/r1' } : x))) }, now }, { by: 'test' });
    expect(r.sources[0]).toMatchObject({ status: 'ok', new: 1, withdrawn: 1, hidden_carried: [{ id: id('Y2027|r1'), from: id('r1'), name: 'Parkeercontrole' }] });
    expect(r.log.find((l) => l.level === 'warn')!.message).toMatch(/same public body and name as the hidden entry .* arrives hidden/);
    const fresh = (await ctx.db.query<any>(`SELECT hidden_at, hidden_by, hidden_reason FROM algo_systems WHERE id = $1`, [id('Y2027|r1')])).rows[0];
    expect(fresh).toMatchObject({ hidden_by: 'The editor', hidden_reason: 'Complaint: the entry names a person.' });
    expect(fresh.hidden_at).not.toBeNull();
    // It is public nowhere: not in the list, not by its new id, not in the changes, not in the CSV.
    expect((await ctx.get('/systems?q=parkeercontrole&withdrawn=include')).body.total).toBe(0);
    expect((await ctx.get(`/systems/${id('Y2027|r1')}`)).status).toBe(404);
    expect(JSON.stringify((await ctx.get('/changes')).body)).not.toContain('Parkeercontrole');
    expect((await ctx.get('/export.csv')).body).not.toContain('Parkeercontrole');
    expect((await ctx.get('/dashboard')).body.totals.systems).toBe(6);                     // 7 rows, one hidden
    // The administration shows why, and a person can still decide it is a different system.
    const log = (await ctx.db.query<any>(`SELECT actor, action, note FROM algo_admin_log WHERE system_id = $1`, [id('Y2027|r1')])).rows[0];
    expect(log).toMatchObject({ actor: 'monthly refresh', action: 'hidden' });
    expect(log.note).toContain(id('r1'));
    expect((await editor('POST', `/systems/${id('Y2027|r1')}/unhide`, { reason: 'Checked: a different system.' })).status).toBe(200);
    expect((await ctx.get('/systems?q=parkeercontrole')).body.total).toBe(1);
  });

  it('the yearly lists (New York City, Connecticut) keep the register id of an entry: hidden stays hidden, nothing is withdrawn and added again', async () => {
    expect(ADAPTERS.usNyc!.rekeys).toBe(true);
    expect(ADAPTERS.usCt!.rekeys).toBe(true);
    const ctx = await ready();
    const editor = await staffOf(ctx, 'editor');
    await editor('POST', `/systems/${id('r1')}/hide`, { reason: 'Complaint: the entry names a person.' });
    const before = await live(ctx);
    const nextYear = () => BASE().map((x) => ({ ...x, source_record_id: `2027|${x.source_record_id}`, ...(x.source_record_id === 'r6' ? { status: 'decommissioned' } : {}) }));
    const r = await runRefresh(ctx.db, { adapters: { x: fake(nextYear, { rekeys: true }) }, now }, { by: 'test' });
    expect(r.sources[0]).toMatchObject({ status: 'ok', rows: 6, new: 0, withdrawn: 0, changed: 1, rekeyed: 6, matched: 6 });
    const after = await live(ctx);
    expect(after.map((x) => x.id).sort()).toEqual(before.map((x) => x.id).sort());          // the same six register ids
    expect(after.every((x) => x.source_record_id.startsWith('2027|') && !x.withdrawn)).toBe(true);
    expect(after.find((x) => x.id === id('r1'))!.hidden).toBe(true);
    expect((await ctx.get('/changes')).body.items.map((i: any) => [i.id, i.change])).toEqual([[id('r6'), 'changed']]);
    // The year after, the entries are found again by the id the source used last (and by name when it changes again).
    const again = await runRefresh(ctx.db, { adapters: { x: fake(nextYear, { rekeys: true }) }, now: () => new Date('2027-01-01T00:05:00Z') }, { by: 'test' });
    expect(again.sources[0]).toMatchObject({ new: 0, withdrawn: 0, changed: 0, unchanged: 6 });
    // Two entries with the same body and name are not guessed at: they are new rows, and the old ones withdrawn.
    const twins = diffSource(S, [{ ...BASE()[1]!, source_record_id: 'a' }, { ...BASE()[1]!, source_record_id: 'b' }], [{ ...ROWS[1]!, id: id('r2'), withdrawn_at: null }], { rekeys: true });
    expect(twins).toMatchObject({ rekeyed: [], withdrawn: [id('r2')] });
    expect(twins.inserts).toHaveLength(2);
  });
});

describe('audit M2: enough rows is not enough: they must be the entries the register holds', () => {
  it('fails the source when most entries are not found again, and keeps last month\'s rows', async () => {
    const ctx = await ready();
    const before = await live(ctx);
    // every id changed, the same number of rows: it used to be accepted as 6 withdrawals and 6 new systems
    const renamed = await runRefresh(ctx.db, { adapters: { x: fake(() => BASE().map((x) => ({ ...x, source_record_id: `Y2027|${x.source_record_id}` }))) }, now }, { by: 'test' });
    expect(renamed.sources[0]).toMatchObject({ status: 'failed', error: expect.stringMatching(/only 0 of the 6 entries the register holds were found again .* not 6 withdrawals and 6 new systems/) });
    // two of six found again among six rows
    const mixed = await runRefresh(ctx.db, { adapters: { x: fake(() => BASE().map((x, i) => (i < 2 ? x : { ...x, source_record_id: `new-${i}` }))) }, now }, { by: 'test' });
    expect(mixed.sources[0]).toMatchObject({ status: 'failed', error: expect.stringMatching(/only 2 of the 6/) });
    expect(await live(ctx)).toEqual(before);
    expect((await ctx.db.query(`SELECT 1 FROM algo_changes`)).rows).toHaveLength(0);
    expect((await ctx.db.query<any>(`SELECT last_refresh_status, last_refresh_error FROM algo_sources WHERE id = $1`, [S])).rows[0]).toMatchObject({ last_refresh_status: 'failed', last_refresh_error: expect.stringMatching(/found again/) });
    // A real change of that size still goes through: four of six stay, two leave, one arrives.
    const real = await runRefresh(ctx.db, { adapters: { x: fake(() => [...BASE().slice(0, 4), { ...BASE()[0]!, source_record_id: 'r7', name_original: 'Nieuw systeem' }]) }, now }, { by: 'test' });
    expect(real.sources[0]).toMatchObject({ status: 'ok', matched: 4, withdrawn: 2, new: 1 });
  });
});

describe('audit M3: a refresh in which every source fails moves nothing', () => {
  it('records no snapshot, leaves "data as of" alone, and a later partial run records one', async () => {
    const ctx = await ready();
    const before = (await ctx.get('/meta')).body;
    const down: Adapter = { name: 'down', sources: [S], run: async () => { throw new Error('network down'); } };
    const r = await runRefresh(ctx.db, { adapters: { down }, now }, { by: 'test' });
    expect(r).toMatchObject({ status: 'failed', snapshot: null });
    const after = (await ctx.get('/meta')).body;
    expect([after.snapshot, after.data_as_of]).toEqual([before.snapshot, before.data_as_of]);
    expect((await ctx.db.query<any>(`SELECT id FROM algo_snapshots`)).rows).toEqual([{ id: '2026-11' }]);
    expect((await ctx.get('/changes')).body.snapshots.map((s: any) => s.id)).toEqual(['2026-11']);
    expect((await ctx.db.query(`SELECT 1 FROM algo_files WHERE snapshot <> '2026-11'`)).rows).toHaveLength(0);
    expect((await ctx.db.query<any>(`SELECT last_refresh_status, last_refresh_snapshot FROM algo_sources WHERE id = $1`, [S])).rows[0]).toMatchObject({ last_refresh_status: 'failed', last_refresh_snapshot: '2026-11' });
    // the same through the queue: the run row has no snapshot either
    const job = await registerJob(ctx.db, { adapters: { down }, now });
    expect(job.ran).toMatchObject({ status: 'failed', snapshot: null });
    // one source works: now there is a snapshot, and the failed source points at it
    const second: Adapter = { name: 'second', sources: ['aa-second'], run: async () => ({ rows: { 'aa-second': [strip(row({ source_id: 'aa-second', source_record_id: 's1', name_original: 'Zeta system', public_body: 'Zeta Office', status: 'pilot' }))] }, raw: [] }) };
    const partial = await runRefresh(ctx.db, { adapters: { down, second }, now }, { by: 'test' });
    expect(partial).toMatchObject({ status: 'partial', snapshot: '2026-12', totals: { changed: 1 } });
    expect((await ctx.get('/meta')).body).toMatchObject({ snapshot: '2026-12', data_as_of: now().toISOString() });
    expect((await ctx.db.query<any>(`SELECT last_refresh_snapshot FROM algo_sources WHERE id = $1`, [S])).rows[0].last_refresh_snapshot).toBe('2026-12');
  });
});

describe('audit M6 and M7: the failed scheduled refresh is tried again; "Run refresh now" twice queues one run', () => {
  it('re-queues the failed scheduled run once a day while the catch-up window is open', async () => {
    const ctx = await ready();
    let up = false;
    const adapters = { x: fake(() => { if (!up) throw new Error('network down'); return BASE(); }) };
    const at = (iso: string) => ({ adapters, now: () => new Date(iso) });
    const first = await registerJob(ctx.db, at('2026-12-01T00:01:00Z'));
    expect(first.ran).toMatchObject({ trigger: 'scheduled', status: 'failed' });
    await ctx.db.query(`UPDATE algo_runs SET finished_at = '2026-12-01T00:02:00Z'`);            // the test clock is not the database's
    expect(await registerJob(ctx.db, at('2026-12-01T08:00:00Z'))).toEqual({ queued: null, ran: null });   // not again the same day
    up = true;
    const next = await registerJob(ctx.db, at('2026-12-02T00:01:00Z'));
    expect(next).toMatchObject({ queued: null, retried: first.ran!.id, ran: { id: first.ran!.id, trigger: 'scheduled', status: 'completed', snapshot: '2026-12' } });
    expect((await ctx.db.query(`SELECT 1 FROM algo_runs`)).rows).toHaveLength(1);
    await ctx.db.query(`UPDATE algo_runs SET status = 'failed'`);
    expect(await registerJob(ctx.db, at('2026-12-04T00:01:00Z'))).toEqual({ queued: null, ran: null });   // the window is closed
  });

  it('allows one waiting or running refresh only', async () => {
    const ctx = await ready();
    const editor = await staffOf(ctx, 'editor');
    await ctx.db.query(`UPDATE algo_sources SET refresh_mode = 'automatic'`);
    const rs = await Promise.all([1, 2, 3, 4].map(() => editor('POST', '/refresh', {})));
    expect(rs.map((r) => r.status).sort()).toEqual([200, 200, 200, 201]);
    expect((await ctx.db.query(`SELECT 1 FROM algo_runs WHERE status IN ('queued','running')`)).rows).toHaveLength(1);
    await expect(ctx.db.query(`INSERT INTO algo_runs (period, trigger, requested_by) VALUES ('2026-11', 'manual', 'x')`)).rejects.toThrow(/algo_runs_open_idx|unique/i);
    // the scheduler finds it open: the manual run first, the scheduled one at the next tick
    const adapters = { x: fake(BASE) };
    expect((await registerJob(ctx.db, { adapters, now: () => new Date('2026-12-01T00:01:00Z') })).ran).toMatchObject({ trigger: 'manual' });
    expect((await registerJob(ctx.db, { adapters, now: () => new Date('2026-12-01T00:02:00Z') })).ran).toMatchObject({ trigger: 'scheduled' });
  });
});

describe('audit L3, L4, L8, L9, L11 (register)', () => {
  it('L3: the formula guard is not fooled by white space in front', () => {
    for (const v of ['=1+1', '\t=1+1', '\r=cmd|x', ' =2+2', '\n@SUM(1)', '-2+3', '+cmd', '  -1+1']) expect(guardFormula(v), JSON.stringify(v)).toBe(`'${v}`);
    for (const v of ['-12.5', '+1', ' 12', '1,5', 'plain text', 'a=b', '']) expect(guardFormula(v), JSON.stringify(v)).toBe(v);
  });

  it('L4: a download is abandoned at the size limit instead of being read whole first', async () => {
    let produced = 0;
    const big = () => new Response(new ReadableStream({ pull(c) { if (produced > 60e6) return c.close(); produced += 1e6; c.enqueue(new Uint8Array(1e6)); } }));
    const ctx = createContext({ gapMs: 0, fetcher: async (u: string) => (new URL(u).pathname === '/robots.txt' ? new Response('', { status: 404 }) : big()) });
    await expect(ctx.get('https://register.example/data.json', { maxBytes: 3e6 })).rejects.toThrow(/larger than 3000000 bytes/);
    expect(produced).toBeLessThan(8e6);
    const small = await createContext({ gapMs: 0, fetcher: async (u: string) => (new URL(u).pathname === '/robots.txt' ? new Response('', { status: 404 }) : new Response('{"ok":true}')) }).get('https://register.example/data.json');
    expect(small.data.toString()).toBe('{"ok":true}');
  });

  it('L8: day 28 keeps its catch-up window across the month end', () => {
    const s = { ...MONTHLY_DEFAULTS, day: 28, catchupDays: 5 };
    expect(registerDue(new Date('2026-11-28T00:00:00Z'), s)).toBe('2026-11');
    expect(registerDue(new Date('2026-12-02T12:00:00Z'), s)).toBe('2026-11');
    expect(registerDue(new Date('2026-12-03T00:00:00Z'), s)).toBeNull();
  });

  it('L9, L11: every route is rate-limited; one system is never served from a cache', async () => {
    const ctx = await ready();
    expect((await ctx.get(`/systems/${id('r2')}`)).res.headers.get('cache-control')).toBe('no-cache');
    expect((await ctx.get('/systems')).res.headers.get('cache-control')).toBe('public, max-age=60');
    expect((await ctx.get('/dashboard')).res.headers.get('cache-control')).toBe('public, max-age=60');
    expect((await ctx.get('/methodology')).res.headers.get('cache-control')).toBe('public, max-age=300');
    await ctx.db.query(`UPDATE rate_limits SET hits = 900 WHERE bucket = 'algo-read'`);
    for (const p of ['/dashboard', '/map', '/countries', '/sources', '/changes', `/systems/${id('r2')}`]) expect((await ctx.get(p)).status, p).toBe(429);
  });
});

describe('browser audit: search, sorting, paging and the chart of start years', () => {
  it('search and the body filter ignore accents, on both sides', async () => {
    const ctx = await ready();
    const ids = async (p: string) => (await ctx.get(p)).body.items.map((i: any) => i.id);
    expect(await ids('/systems?q=quebec')).toEqual([id('r2')]);                              // "Ville de Québec"
    expect(await ids(`/systems?q=${encodeURIComponent('QUÉBEC')}`)).toEqual([id('r2')]);
    expect(await ids('/systems?q=systeme%20demandes')).toEqual([id('r2')]);                  // two words, "Système … demandes"
    expect(await ids('/systems?q=kobenhavn')).toEqual([id('r3')]);                           // København
    expect(await ids('/systems?q=koln')).toEqual([id('r4')]);
    expect(await ids(`/systems?q=${encodeURIComponent('Köln')}`)).toEqual([id('r4')]);       // and the accented spelling still works
    expect(await ids('/systems?q=antragsprufung')).toEqual([id('r4')]);
    expect(await ids(`/systems?body=${encodeURIComponent('ville de quebec')}`)).toEqual([id('r2')]);
    expect(await ids(`/systems?body=${encodeURIComponent('Ville de Québec')}`)).toEqual([id('r2')]);
    expect((await ctx.get('/export.csv?q=quebec')).res.headers.get('x-total-count')).toBe('1');
    const editor = await staffOf(ctx, 'editor');
    expect((await (await editor('GET', '/systems?q=quebec')).json() as any).total).toBe(1);
  });

  it('sorts by what the reader sees: country name, source name, and "In use since" as a date', async () => {
    const ctx = await ready();
    const col = async (p: string, f: string) => (await ctx.get(`/systems?facets=0&${p}`)).body.items.map((i: any) => i[f]);
    // Denmark (DK) comes before Germany (DE) by name, after it by code
    expect(await col('sort=country', 'country_name')).toEqual(['Canada', 'Denmark', 'France', 'Germany', 'Netherlands', 'Netherlands', 'United States']);
    expect(await col('sort=country&dir=desc', 'country_name')).toEqual(['United States', 'Netherlands', 'Netherlands', 'Germany', 'France', 'Denmark', 'Canada']);
    expect((await col('', 'country_name'))[1]).toBe('Denmark');                             // the default order is by country name too
    // the source name ("A second register" before "Register xx-register"), not its id (aa-second / xx-register happen to agree, so rename one)
    await ctx.db.query(`UPDATE algo_sources SET name = 'Zzz register' WHERE id = 'aa-second'`);
    expect((await col('sort=source', 'source_name')).at(-1)).toBe('Zzz register');
    expect((await col('sort=source&dir=desc', 'source_name'))[0]).toBe('Zzz register');
    // "In use since": by date; what cannot be read as a date ("March 2020", nothing) comes last in BOTH directions
    const asc = await col('sort=start_date&source=xx-register', 'start_date');
    expect(asc.slice(0, 4)).toEqual(['2019', '2020-11-05', '2021-03', '2031']);
    expect(asc.slice(4).sort()).toEqual(['March 2020', null].sort());
    const desc = await col('sort=start_date&dir=desc&source=xx-register', 'start_date');
    expect(desc.slice(0, 4)).toEqual(['2031', '2021-03', '2020-11-05', '2019']);
    expect(desc.slice(4).sort()).toEqual(['March 2020', null].sort());
  });

  it('a page beyond the last one is the last page; start years in the future are counted, not plotted', async () => {
    const ctx = await ready();
    const far = (await ctx.get('/systems?page=99999&pageSize=3')).body;
    expect(far).toMatchObject({ total: 7, page: 3, pages: 3, pageSize: 3 });
    expect(far.items).toHaveLength(1);
    expect((await ctx.get('/systems?q=nothingmatchesthis&page=7')).body).toMatchObject({ total: 0, page: 1, items: [] });
    expect((await ctx.get('/changes?page=500')).body).toMatchObject({ total: 0, page: 1 });
    const dash = (await ctx.get('/dashboard')).body;
    expect(dash.by_year.map((y: any) => y.year)).toEqual([2019, 2020, 2021]);              // 2031 is not on the chart
    expect(dash).toMatchObject({ future: 1, undated: 2 });
    expect(dash.by_year.reduce((n: number, y: any) => n + y.n, 0) + dash.future + dash.undated).toBe(dash.totals.systems);
    expect((await ctx.get('/systems?year_from=2030')).body.total).toBe(1);                  // the data is kept and can be filtered
    expect((await ctx.get('/countries/US')).body.future).toBe(1);
  });
});

describe('QA F2: a network or DNS outage does not mark register sources as failed', () => {
  it('stops the run as failed ("network: …") and writes nothing when most hosts cannot be reached', async () => {
    const { setHostResolver } = await import('../src/news/web.js');
    const { testResolver } = await import('./setup.js');
    const ctx = await ready();
    const before = (await ctx.db.query<any>(`SELECT id, last_refresh_status, last_refresh_error FROM algo_sources ORDER BY id`)).rows;
    const snapshots = (await ctx.db.query<any>(`SELECT count(*)::int AS n FROM algo_snapshots`)).rows[0].n;
    // The adapter reads four hosts, as a real one does with pages, files and an API; none can be looked up.
    const reader: Adapter = { name: 'reader', sources: [S], run: async (c) => {
      for (const h of ['a', 'b', 'c', 'd']) await c.get(`https://${h}.register.example/data.json`).catch(() => null);
      throw new Error('nothing could be downloaded');
    } };
    setHostResolver(async (h) => { throw Object.assign(new Error(`getaddrinfo ENOTFOUND ${h}`), { code: 'ENOTFOUND' }); });
    let r;
    try { r = await runRefresh(ctx.db, { adapters: { reader }, now, gapMs: 0, fetcher: async () => new Response('[]') }, { by: 'test' }); }
    finally { setHostResolver(testResolver); }
    expect(r.status).toBe('failed');
    expect(r.network_error).toMatch(/^network: 4 of 4 hosts/);
    expect(r.sources).toEqual([]);
    expect((await ctx.db.query<any>(`SELECT id, last_refresh_status, last_refresh_error FROM algo_sources ORDER BY id`)).rows).toEqual(before);
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM algo_snapshots`)).rows[0].n).toBe(snapshots);
    // A real failure of one source on a reachable network is still recorded as before.
    const broken: Adapter = { name: 'broken', sources: [S], run: async () => { throw new Error('HTTP 500 from register.example/data.json'); } };
    const r2 = await runRefresh(ctx.db, { adapters: { broken }, now, gapMs: 0 }, { by: 'test' });
    expect(r2.network_error ?? null).toBeNull();
    expect((await ctx.db.query<any>(`SELECT last_refresh_status FROM algo_sources WHERE id = $1`, [S])).rows[0].last_refresh_status).toBe('failed');
  });
});
