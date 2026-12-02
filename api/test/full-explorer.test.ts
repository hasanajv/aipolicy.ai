// The full explorer (owner, 2 Dec 2026: "fully open and well interact with a dataset or observatory"): the API
// parameters it needs where they were missing, and "Show what exists first" (owner, 2 Dec 2026).
//   * Law & Standards: year_from / year_to on the list AND on the exports (download what you see); facets=1 with counts
//     per filter value, each counted without its own filter.
//   * Observatory trackers: sort=content (Done, Partly, other, not yet assessed; alphabetical within a tier) and the
//     `empty` flag; the open data (/data) narrowed by the list's own filters, an unknown filter refused.
// Invented sample data only (marked "sample"); no network, no AI.
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';
import type { Db } from '../src/db.js';
import { AI_MODELS } from '../src/modules/datasets/ai-models/index.js';
import { createRecord, publishRecord, submitRecord, type Actor } from '../src/modules/observatory/store.js';
import { OBSERVATORY_PRODUCTS } from '../src/modules/observatories/trackers/registry.js';
import { contentTierSql, trackerOpenData, trackerRows, TrackerError } from '../src/modules/observatories/trackers/query.js';
import type { TrackerDef } from '../src/modules/observatories/trackers/types.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const get = async (ctx: Ctx, path: string) => { const r = await ctx.call('GET', path); return { status: r.status, data: await r.json().catch(() => null) as any }; };

describe('Law & Standards: year range and facets for the full explorer', () => {
  const rec = async (ctx: Ctx, o: Record<string, unknown>) => {
    const v = { kind: 'legal', subtype: 'law', ai_relation: 'ai_specific', state: 'published', country: 'XK', ...o };
    const keys = Object.keys(v);
    return (await ctx.db.query<{ id: string }>(`INSERT INTO intel_records (${keys.join(',')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(',')}) RETURNING id`, Object.values(v))).rows[0]!.id;
  };

  it('filters by the year of the main date (list, CSV and JSON alike) and counts facets without their own filter', async () => {
    const ctx = await setup();
    await rec(ctx, { title: 'Sample law 2019 (sample)', status: 'in_force', adopted_on: '2019-03-01' });
    await rec(ctx, { title: 'Sample law 2023 (sample)', status: 'in_force', adopted_on: '2023-05' });
    await rec(ctx, { title: 'Sample bill 2024 (sample)', subtype: 'bill', status: 'drafted', introduced_on: '2024-02-02', country: 'AL' });
    await rec(ctx, { title: 'Sample strategy 2025 (sample)', kind: 'policy', subtype: 'national_ai_strategy', status: 'adopted', adopted_on: '2025' });
    await rec(ctx, { title: 'Sample undated law (sample)', status: 'in_force' });
    await rec(ctx, { title: 'Sample hidden law (sample)', status: 'in_force', adopted_on: '2024-01-01', state: 'awaiting_verification' });

    const titles = async (qs: string) => (await get(ctx, `/v1/intel/records?sort=title&${qs}`)).data.items.map((r: any) => r.title);
    expect(await titles('year_from=2023')).toEqual(['Sample bill 2024 (sample)', 'Sample law 2023 (sample)', 'Sample strategy 2025 (sample)']);
    expect(await titles('year_from=2020&year_to=2024')).toEqual(['Sample bill 2024 (sample)', 'Sample law 2023 (sample)']);
    expect(await titles('year_to=2019')).toEqual(['Sample law 2019 (sample)']);          // an undated record is never matched by a year
    expect((await get(ctx, '/v1/intel/records?year_from=next')).data.total).toBe(5);       // not a year: ignored, not guessed

    // Download what you see: the exports take the same year range.
    const csv = await (await ctx.call('GET', '/v1/intel/export.csv?year_from=2020&year_to=2024')).text();
    expect(csv.split('\r\n').slice(1).filter((l) => /^[0-9a-f-]{36},/.test(l))).toHaveLength(2);
    expect(csv).not.toContain('Sample law 2019');
    const json = (await get(ctx, '/v1/intel/export.json?year_from=2020&year_to=2024')).data;
    expect(json.meta).toMatchObject({ count: 2, filters: { year_from: '2020', year_to: '2024' } });

    // Formula-safe: a value a spreadsheet would read as a formula is guarded, also when it is quoted (comma or quote in it).
    await rec(ctx, { title: '=HYPERLINK("https://evil.example","sample, click")', status: 'in_force', adopted_on: '2022-01-01' });
    const evil = await (await ctx.call('GET', '/v1/intel/export.csv?year_from=2022&year_to=2022')).text();
    expect(evil).toContain(`"'=HYPERLINK(""https://evil.example"",""sample, click"")"`);
    expect(evil).not.toMatch(/(^|,)"=HYPERLINK/m);
    // Facets only when asked; each facet counted under the other filters but not its own.
    expect((await get(ctx, '/v1/intel/records')).data.facets).toBeUndefined();
    const f = (await get(ctx, '/v1/intel/records?facets=1&kind=legal&year_from=2020')).data;
    expect(f.total).toBe(3);
    expect(f.facets.kind).toEqual([{ code: 'legal', label: 'Legal', n: 3 }, { code: 'policy', label: 'Policy', n: 1 }]);   // kind not applied to its own counts
    expect(f.facets.year.map((y: any) => y.code)).toEqual(['2019', '2022', '2023', '2024']);                                          // years in calendar order, the year range not applied to its own counts
    expect(f.facets.country.map((c: any) => c.code).sort()).toEqual(['AL', 'XK']);
    expect(f.facets.country.reduce((n: number, c: any) => n + c.n, 0)).toBe(3);
    expect(f.facets.status.every((s: any) => s.n > 0)).toBe(true);                                                         // only values that exist
    // never the hidden record
    expect(JSON.stringify(f)).not.toContain('hidden');
  });
});

// ---------------------------------------------------------------- observatory trackers
const SYSTEM: Actor = { name: 'test collector', kind: 'system' };
async function person(db: Db): Promise<Actor> {
  const id = (await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,'Test person','analyst','x',false) RETURNING id`,
    [`p-${Math.random().toString(16).slice(2)}@staff.test`])).rows[0]!.id;
  return { name: 'Test person', kind: 'person', staffId: id };
}
const today = new Date().toISOString().slice(0, 10);
async function model(db: Db, p: Actor, name: string, weights: string) {
  const m = await createRecord(db, AI_MODELS, { key: `test:${name}`, fields: { title: `${name} (Sample Developer)`, model_name: name, developer_name: 'Sample Developer', announced_on: today,
    weights_access: weights, weights_source_url: `https://models.example.org/${encodeURIComponent(name)}`, status_as_of: today },
    sources: [{ url: `https://models.example.org/${encodeURIComponent(name)}`, title: `${name} card (sample)`, source_type: 'model_card', role: 'establishes_status' }] }, SYSTEM);
  await submitRecord(db, AI_MODELS, m.id, p);
  await publishRecord(db, AI_MODELS, m.id, p, { acknowledge: true });
  return m.id;
}

describe('observatory trackers: show what exists first, and the open data narrowed by the filters', () => {
  it('sort=content puts Done, then Partly, then the rest, and the rows not yet assessed last (alphabetical within each); flags them empty', async () => {
    const ctx = await setup();
    const { db } = ctx;
    const p = await person(db);
    await model(db, p, 'Alpha Sample', 'closed_weights');
    await model(db, p, 'Bravo Sample', 'not_stated');
    await model(db, p, 'Charlie Sample', 'open_weights');
    await model(db, p, 'Delta Sample', 'not_stated');
    await model(db, p, 'Echo Sample', 'open_weights');
    const base = OBSERVATORY_PRODUCTS['frontier-ai'].trackers.find((t) => t.key === 'models')!;
    // A test tracker over the same records whose coded field reads open → done, closed → partly, not stated → not yet assessed.
    const weights = base.fields.find((f) => f.key === 'weights')!;
    const def: TrackerDef = { ...base, sorts: { model: base.sorts.model ?? Object.values(base.sorts)[0]! }, defaultSort: base.sorts.model ? 'model' : Object.keys(base.sorts)[0]!,
      fields: base.fields.map((f) => (f.key !== 'weights' ? f : { ...weights, sql: `(CASE ${weights.sql} WHEN 'open_weights' THEN 'done' WHEN 'closed_weights' THEN 'partly' ELSE 'not_assessed' END)`,
        codebook: { done: { label: 'Done', definition: 'sample' }, partly: { label: 'Partly', definition: 'sample' }, not_assessed: { label: 'Not yet assessed', definition: 'sample' } } as any })) };
    const r = await trackerRows(db, def, { sort: 'content' });
    expect(r.items.map((x: any) => x.values.model)).toEqual(['Charlie Sample', 'Echo Sample', 'Alpha Sample', 'Bravo Sample', 'Delta Sample']);
    expect(r.items.map((x: any) => x.values.weights)).toEqual(['done', 'done', 'partly', 'not_assessed', 'not_assessed']);
    expect(r.items.map((x: any) => x.empty)).toEqual([false, false, false, true, true]);
    expect(r.sort).toBe('content');
    // a tier, never a count or a score
    expect(contentTierSql(def).tier).not.toMatch(/count\(|score|rank/i);
    // the real tracker: "not stated" is a finding about the source, not an empty row; no `empty` flag without a not-yet state
    const pub = (await get(ctx, '/v1/observatories/frontier-ai/trackers/models?sort=content')).data;
    expect(pub.total).toBe(5);
    expect(pub.items.every((x: any) => !('empty' in x))).toBe(true);
    expect((await get(ctx, '/v1/observatories/frontier-ai/trackers/models?sort=nonsense')).status).toBe(400);
  }, 180_000);

  it('the open data takes the list\'s filters (download what you see); unknown filters are refused', async () => {
    const ctx = await setup();
    const { db } = ctx;
    const p = await person(db);
    await model(db, p, 'Open Sample', 'open_weights');
    await model(db, p, 'Closed Sample', 'closed_weights');
    const all = (await get(ctx, '/v1/observatories/frontier-ai/trackers/models/data?format=json')).data;
    expect(all.items).toHaveLength(2);
    expect(all.filters).toBeUndefined();
    const open = (await get(ctx, '/v1/observatories/frontier-ai/trackers/models/data?format=json&weights=open_weights')).data;
    expect(open.items.map((x: any) => x.title)).toEqual(['Open Sample']);
    expect(open.filters).toEqual({ weights: 'open_weights' });
    expect(open.items[0]).not.toHaveProperty('empty');
    const csv = await (await ctx.call('GET', '/v1/observatories/frontier-ai/trackers/models/data?format=csv&q=Closed')).text();
    expect(csv.trim().split('\r\n')).toHaveLength(2);
    expect(csv).toContain('Closed Sample');
    expect((await ctx.call('GET', '/v1/observatories/frontier-ai/trackers/models/data?format=csv&nonsense=1')).status).toBe(400);
    expect((await ctx.call('GET', '/v1/observatories/frontier-ai/trackers/models/data?format=csv&weights=not_a_code')).status).toBe(400);
    const def = OBSERVATORY_PRODUCTS['frontier-ai'].trackers.find((t) => t.key === 'models')!;
    await expect(trackerOpenData(db, def, 'public', { q: 'x' })).rejects.toBeInstanceOf(TrackerError);   // q is 2 to 120 characters
  }, 180_000);
});
