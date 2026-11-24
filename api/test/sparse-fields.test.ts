// The completeness rule (owner, 24 Nov 2026, finishing package item 3; modules/publishing/field-visibility.ts): a field
// is public only when filled for at least the threshold share (default 50%) of the published records; identity fields
// always; subset fields within their subset; nothing judged while a dataset has no published record (its dictionary
// keeps the structure, downloads show no column no published record has). Hidden fields stay in the admin.
import { describe, it, expect } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { computeVisibility, type FieldSpec } from '../src/modules/publishing/field-visibility.js';
import { INCIDENT_FIELDS } from '../src/incidents/public-fields.js';
import { OBSERVATORY_DEFS } from '../src/modules/datasets/index.js';
import { observatoryFieldSpec } from '../src/modules/observatory/registry.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const parseHead = (csv: string) => csv.replace(/^﻿/, '').split(/\r?\n/)[0]!;

async function cases(ctx: Ctx, developers: (string | null)[]) {
  let i = 0;
  for (const dev of developers) {
    i++;
    await ctx.db.query(`INSERT INTO im_cases (id, key, title, summary, what_the_system_did, country, date_key, state, published_at, first_published_at, developer, legal_status, place, lat, lon)
      VALUES ($1, $2, $3, 'A summary.', 'It scored people.', 'NL', '2024', 'published', now(), now(), $4, 'regulator_decision', $5, $6, $7)`,
      [`IM-00000${i}`, `k${i}`, `Case ${i}`, dev, i === 1 ? 'Amsterdam' : null, i === 1 ? 52.37 : null, i === 1 ? 4.89 : null]);
  }
}

describe('the completeness rule (sparse fields)', () => {
  it('hides a field filled for fewer than half of the published records from every public surface, and brings it back when the data grow', async () => {
    const ctx = await setup();
    await cases(ctx, ['Vendor A', null, null, null]);   // developer: 1 of 4 = 25%
    const one = await (await ctx.call('GET', '/v1/incidents/cases/IM-000001')).json() as any;
    expect(one.title).toBe('Case 1');
    expect('developer' in one).toBe(false);
    expect('summary' in one).toBe(true);
    // A subset field is judged within its subset: coordinates only for cases with a place (1 of 1 = 100%).
    expect(one.lat).toBeCloseTo(52.37);
    const csv = await (await ctx.call('GET', '/v1/incidents/export.csv')).text();
    expect(parseHead(csv)).not.toContain('Developer or vendor');
    expect(parseHead(csv)).toContain('Title');
    const json = await (await ctx.call('GET', '/v1/incidents/export.json')).json() as any;
    expect(json.fields.map((f: any) => f.name)).not.toContain('developer');
    expect(json.cases[0]).not.toHaveProperty('developer');
    const dict = await (await ctx.call('GET', '/v1/incidents/dictionary.json')).json() as any;
    expect(dict.tables[0].fields.map((f: any) => f.name)).not.toContain('developer');
    const meta = await (await ctx.call('GET', '/v1/incidents/meta')).json() as any;
    expect(meta.fields).not.toHaveProperty('developer');
    const fields = await (await ctx.call('GET', '/v1/datasets/incident-map/fields')).json() as any;
    const dev = fields.tables[0].fields.find((f: any) => f.name === 'developer');
    expect(dev).toMatchObject({ shown: false, filled_percent: 25, class: 'field' });
    expect(fields.tables[0].fields.find((f: any) => f.name === 'title')).toMatchObject({ shown: true, class: 'identity' });
    expect(JSON.stringify(fields)).not.toContain('Vendor A');   // never a value

    // The admin keeps it: the editor's case and the full report.
    const admin = await staffCaller(ctx, 'admin');
    const full = await (await admin('GET', '/datasets/fields')).json() as any;
    const t = full.tables.find((x: any) => x.dataset === 'incident-map');
    expect(t.hidden).toContain('developer');
    expect(t.fields.find((f: any) => f.name === 'developer')).toMatchObject({ filled: 1, base: 4, shown: false });

    // The data grow: 3 of 4 → shown again, everywhere, with no other change.
    await ctx.db.query(`UPDATE im_cases SET developer = 'Vendor B' WHERE id IN ('IM-000002', 'IM-000003')`);
    expect((await (await ctx.call('GET', '/v1/incidents/cases/IM-000002')).json() as any).developer).toBe('Vendor B');
    expect(parseHead(await (await ctx.call('GET', '/v1/incidents/export.csv')).text())).toContain('Developer or vendor');
    expect(((await (await ctx.call('GET', '/v1/incidents/dictionary.json')).json()) as any).tables[0].fields.map((f: any) => f.name)).toContain('developer');
  });

  it('the threshold is a setting of the configuration centre (0 switches the rule off)', async () => {
    const ctx = await setup();
    await cases(ctx, ['Vendor A', null, null, null]);
    await ctx.db.query(`INSERT INTO cfg_values (key, value, updated_by) VALUES ('publication.sparse_field_threshold_percent', '20'::jsonb, 'test')`);
    expect((await (await ctx.call('GET', '/v1/incidents/cases/IM-000001')).json() as any).developer).toBe('Vendor A');
    await ctx.db.query(`UPDATE cfg_values SET value = '0'::jsonb WHERE key = 'publication.sparse_field_threshold_percent'`);
    const v = await computeVisibility(ctx.db, INCIDENT_FIELDS);
    expect(v.shows('developer')).toBe(true);
    expect(v.shows('region')).toBe(false);   // no published case has it
  });

  it('a dataset with no published record keeps every field in its dictionary and shows no empty column in downloads', async () => {
    const ctx = await setup();
    // Procurement is removed from the public platform (migration 256) but its code is kept dormant: switch it back on here.
    await ctx.db.query(`UPDATE ds_datasets SET status = 'in_development', public = true WHERE id = 'procurement'`);
    for (const d of OBSERVATORY_DEFS) {
      const v = await computeVisibility(ctx.db, observatoryFieldSpec(d));
      expect(v.noData, d.dataset).toBe(true);
      expect(v.hiddenStructure.size, d.dataset).toBe(0);
      const dict = await (await ctx.call('GET', `${d.apiPath}/dictionary.json`)).json() as any;
      const csv = parseHead(await (await ctx.call('GET', `${d.apiPath}/export.csv`)).text()).split(',');
      expect(csv.length, d.dataset).toBeLessThan(dict.tables[0].fields.length);
      expect(csv, d.dataset).toEqual(expect.arrayContaining(['Identifier', 'Title']));
      // Every field of the definition is still described.
      const meta = await (await ctx.call('GET', `${d.apiPath}/meta`)).json() as any;
      expect(meta.fields.length, d.dataset).toBeGreaterThan(5);
    }
  });

  it('Law & Standards: a sparse field leaves the record, the filters and the sector pages', async () => {
    const ctx = await setup();
    const rec = async (o: Record<string, unknown>) => {
      const v = { kind: 'legal', subtype: 'law', ai_relation: 'ai_specific', state: 'published', country: 'DE', title: 'An act', summary: 'Summary.', ...o };
      const keys = Object.keys(v);
      return (await ctx.db.query<{ id: string }>(`INSERT INTO intel_records (${keys.join(',')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(',')}) RETURNING id`, Object.values(v))).rows[0]!.id;
    };
    const a = await rec({ sectors: ['health'] });
    await rec({}); await rec({});
    const r = (await (await ctx.call('GET', `/v1/intel/records/${a}`)).json() as any).record;
    expect(r.title).toBe('An act');
    expect('sectors' in r).toBe(false);
    expect('f_risk_based' in r).toBe(false);   // "unknown" everywhere: a default, not an answer
    expect(((await (await ctx.call('GET', '/v1/intel/sectors')).json()) as any).items).toEqual([]);
    expect((await ctx.call('GET', '/v1/intel/sectors/health')).status).toBe(404);
    // The filter is ignored rather than revealing the hidden values through the count.
    expect(((await (await ctx.call('GET', '/v1/intel/records?sector=health')).json()) as any).total).toBe(3);
    expect(((await (await ctx.call('GET', '/v1/intel/meta')).json()) as any).sectors).toBeUndefined();
  });

  it('a spec judges subset fields within their subset and identity fields never', async () => {
    const ctx = await setup();
    await cases(ctx, [null, null, null]);
    const spec: FieldSpec = { dataset: 'incident-map', table: 'test', label: 'Test', from: 'im_cases c', published: `c.state = 'published'`, fields: [
      { name: 'title', label: 'Title', class: 'identity', filled: `false` },
      { name: 'lat', label: 'Lat', class: 'subset', filled: 'c.lat IS NOT NULL', subset: { sql: `c.place IS NOT NULL`, label: 'with a place' } },
      { name: 'place', label: 'Place', class: 'field', filled: 'c.place IS NOT NULL', with: ['place_label'] },
    ] };
    const v = await computeVisibility(ctx.db, spec);
    expect(v.shows('title')).toBe(true);
    expect(v.fields.find((f) => f.name === 'lat')).toMatchObject({ filled: 1, base: 1, shown: true });
    expect(v.fields.find((f) => f.name === 'place')).toMatchObject({ filled: 1, base: 3, shown: false });
    expect(v.shows('place_label')).toBe(false);
    expect(v.shows('anything_else')).toBe(true);
  });
});
