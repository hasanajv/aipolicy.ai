// GET /v1/<observatory>/stats (Dec 2026): the counts behind the database pages' charts. The rules under test: published
// records only (a candidate is never counted), the same filters as /records (an unknown value is a 400), every vocabulary
// value in its fixed order, years only from the public main date, and amounts per currency, never converted or added.
// Also the two other read-only aggregates added for the database pages: the governance coverage per indicator and the
// Algorithm Register's policy area by level of government.
import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { Db } from '../src/db.js';
import { seedCodebook, deriveProposals, decideIndicator, decideObservation } from '../src/modules/datasets/governance-implementation/index.js';
import { setup, staffCaller } from './helpers.js';
import { createRecord, type Actor } from '../src/modules/observatory/store.js';
import { ENFORCEMENT } from '../src/modules/datasets/enforcement/index.js';

const SYSTEM: Actor = { name: 'test collector', kind: 'system' };
const BASE = {
  country: 'FR', action_type: 'regulatory', procedural_status: 'final_decision', finding: 'violation',
  summary: 'The sample authority decided that the sample company used an automated scoring system without the safeguards the law requires, and ordered it to change the process.',
  authority_name: 'Sample authority', respondent_name: 'Sample company', alleged_violation: 'Automated decisions without human review (sample).', opened_on: '2025-02',
  status_as_of: '2026-06-01', outcome: 'Order to comply and a fine (sample).', sanction_type: 'fine', appeal_status: 'none_known', final_status: 'final',
  official_decision_url: 'https://authority.example/decisions/1', case_reference: 'Decision (sample)',
};
const SOURCES = [{ url: 'https://authority.example/decisions/1', title: 'Decision (sample)', publisher: 'Sample authority', source_type: 'official_decision', role: 'official_decision', quote: 'The company shall …' }];

describe('observatory stats: counts of published records for the charts', () => {
  it('counts published records only, applies the list filters, keeps currencies apart and refuses unknown filter values', async () => {
    const ctx = await setup();
    const analyst = await staffCaller(ctx, 'analyst');
    const publish = async (title: string, extra: Record<string, unknown>) => {
      const r = await analyst('POST', '/observatories/enforcement/records', { fields: { ...BASE, title, ...extra }, sources: SOURCES });
      expect(r.status).toBe(201);
      const { id } = await r.json() as any;
      expect((await analyst('POST', `/observatories/enforcement/records/${id}/submit`, {})).status).toBe(200);
      expect((await analyst('POST', `/observatories/enforcement/records/${id}/publish`, { acknowledge: true })).status).toBe(200);
      return id as string;
    };
    await publish('Sample authority — Company A (scoring)', { decided_on: '2025-03-01', sanction_amount: 1000, sanction_currency: 'EUR' });
    await publish('Sample authority — Company B (scoring)', { decided_on: '2026-05-04', sanction_amount: 2000, sanction_currency: 'EUR' });
    await publish('Sample court — Company C (hiring)', { country: 'US', action_type: 'litigation', decided_on: '2026-01-10', sanction_amount: 5000, sanction_currency: 'USD' });
    // A candidate (never published) must not be counted anywhere.
    await createRecord(ctx.db, ENFORCEMENT, { key: 'test:candidate', fields: { ...BASE, title: 'Candidate — not public', country: 'DE', decided_on: '2026-02-02' } }, SYSTEM);

    const s = await (await ctx.call('GET', '/v1/enforcement/stats')).json() as any;
    expect(s).toMatchObject({ dataset: 'enforcement', total: 3, countries: 2, date: { from: '2025-03-01', to: '2026-05-04', undated: 0 } });
    expect(s.by_country.map((c: any) => [c.code, c.n])).toEqual([['FR', 2], ['US', 1]]);
    expect(s.by_country.find((c: any) => c.code === 'DE')).toBeUndefined();
    expect(s.by_year.map((y: any) => [y.year, y.n])).toEqual([[2025, 1], [2026, 2]]);
    expect(s.by_year[1].by.action_type).toEqual({ regulatory: 1, litigation: 1 });
    // Every vocabulary value, in the definition's own order, zeros included.
    const at = s.fields.find((f: any) => f.name === 'action_type');
    expect(at.values.map((v: any) => v.code)).toEqual(Object.keys(ENFORCEMENT.fields.find((f) => f.name === 'action_type')!.vocab!));
    expect(at.values.find((v: any) => v.code === 'regulatory').n).toBe(2);
    // Amounts: per year and currency, never converted or summed across currencies.
    expect(s.amounts.items).toEqual([
      { year: 2025, currency: 'EUR', n: 1, sum: 1000, max: 1000 },
      { year: 2026, currency: 'EUR', n: 1, sum: 2000, max: 2000 },
      { year: 2026, currency: 'USD', n: 1, sum: 5000, max: 5000 },
    ]);
    // The cells add up to the total (the page crosses two fields from them).
    expect(s.cells.reduce((n: number, c: any) => n + c.n, 0)).toBe(3);
    expect(Object.keys(s.cells[0])).toEqual(expect.arrayContaining(['country', 'year', 'action_type', 'procedural_status', 'n']));

    // The same filters as /records.
    const f = await (await ctx.call('GET', '/v1/enforcement/stats?country=US')).json() as any;
    expect(f.total).toBe(1);
    expect(f.amounts.items).toEqual([{ year: 2026, currency: 'USD', n: 1, sum: 5000, max: 5000 }]);
    const list = await (await ctx.call('GET', '/v1/enforcement/records?action_type=regulatory')).json() as any;
    expect(((await (await ctx.call('GET', '/v1/enforcement/stats?action_type=regulatory')).json()) as any).total).toBe(list.total);
    expect((await ctx.call('GET', '/v1/enforcement/stats?procedural_status=nonsense')).status).toBe(400);
    expect((await ctx.call('GET', '/v1/enforcement/stats?year_from=20x5')).status).toBe(400);
  });

  it('an observatory whose main date is our own work has no years and no date span; a planned dataset has no stats', async () => {
    const ctx = await setup();
    const s = await (await ctx.call('GET', '/v1/accountability/stats')).json() as any;
    expect(s).toMatchObject({ dataset: 'accountability', total: 0, date: null, by_year: [], amounts: null });
    expect(s.fields.length).toBeGreaterThan(0);
    await ctx.db.query(`UPDATE ds_datasets SET status = 'planned', public = false WHERE id = 'enforcement'`);
    expect((await ctx.call('GET', '/v1/enforcement/stats')).status).toBe(404);
  });
});

// GET /v1/governance-implementation/coverage: per approved indicator, on its own. Same rule as every governance response:
// no score, index, rank or aggregate in any key, and no total across indicators.

async function govStaff(db: Db, role: string) {
  const id = (await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,'x',false) RETURNING id`,
    [`${role}-${crypto.randomBytes(4).toString('hex')}@staff.test`, `Test ${role}`, role])).rows[0]!.id;
  return { name: `Test ${role}`, staffId: id, role };
}
const AGGREGATE = /(score|rank|index|composite|aggregate|overall|weighted|league|percentile|position)/i;
const keysOf = (v: unknown, out: string[] = []): string[] => {
  if (Array.isArray(v)) v.forEach((x) => keysOf(x, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { out.push(k); keysOf(x, out); }
  return out;
};

describe('governance coverage: each approved indicator on its own', () => {
  it('counts confirmed observations per approved indicator in codebook order, drafts absent, no aggregate keys', async () => {
    const ctx = await setup();
    await seedCodebook(ctx.db);
    await ctx.db.query(`INSERT INTO intel_records (kind, subtype, country, title, official_url, status, ai_relation, binding, state, published_at)
      VALUES ('legal','law','JP','Sample law (JP)','https://law.example.org/jp','in_force','ai_specific',true,'published', now())`);
    await deriveProposals(ctx.db, 'test', new Date('2026-11-23T12:00:00Z'));
    const analyst = await govStaff(ctx.db, 'analyst'), researcher = await govStaff(ctx.db, 'researcher');
    for (const o of (await ctx.db.query<{ id: number }>(`SELECT id FROM gov_observations WHERE review_state = 'proposed'`)).rows) await decideObservation(ctx.db, o.id, { decision: 'confirm' }, analyst);
    const before = await (await ctx.call('GET', '/v1/governance-implementation/coverage')).json() as any;
    expect(before.items.find((x: any) => x.indicator.id === 'GOV-LEG-01')).toBeUndefined();   // a draft has no values
    await decideIndicator(ctx.db, 'GOV-LEG-01', { decision: 'approve', methodology_ref: 'Sample protocol (test)' }, researcher);
    const j = await (await ctx.call('GET', '/v1/governance-implementation/coverage')).json() as any;
    const leg = j.items.find((x: any) => x.indicator.id === 'GOV-LEG-01');
    expect(leg).toMatchObject({ observations: 1, jurisdictions: 1 });
    expect(leg.values.find((v: any) => v.code === 'yes').n).toBe(1);
    expect(leg.states.find((s: any) => s.id === 'value').n).toBe(1);
    expect(j.in_scope).toBeGreaterThan(100);
    expect(keysOf(j).filter((k) => AGGREGATE.test(k))).toEqual([]);
    expect(Object.keys(j)).toEqual(['items', 'in_scope', 'note']);   // no total across indicators
  });
});

describe('algorithm register: policy area by level of government', () => {
  it('is part of the dashboard, public codes only (a withheld keyword-rule code is counted as code null)', async () => {
    const ctx = await setup();
    await ctx.db.query(`INSERT INTO algo_snapshots (id, kind, data_as_of) VALUES ('s1','baseline', now()) ON CONFLICT DO NOTHING`);
    await ctx.db.query(`INSERT INTO algo_sources (id, name, owner, jurisdiction, level, kind, url, ingested, refresh_mode) VALUES ('nl-sample','nl-sample','Sample ministry','NL','national','official_register','https://register.example.org/nl',true,'automatic')`);
    for (const [id, level] of [['ALG-1', 'national'], ['ALG-2', 'national'], ['ALG-3', 'local']])
      await ctx.db.query(`INSERT INTO algo_systems (id, kind, source_id, source_record_id, entry_url, retrieved_at, jurisdiction, level, public_body, name_original, impact_assessment, first_seen, last_seen)
        VALUES ($1,'system','nl-sample',$1,'https://register.example.org/e/' || $1, now(),'NL',$2,'Sample body','Sample system','not_stated','s1','s1')`, [id, level]);
    const d = await (await ctx.call('GET', '/v1/algorithms/dashboard')).json() as any;
    expect(Array.isArray(d.area_by_level)).toBe(true);
    expect(d.area_by_level.reduce((n: number, r: any) => n + r.n, 0)).toBe(d.totals.systems);
    expect(d.area_by_level.filter((r: any) => r.level === 'national').reduce((n: number, r: any) => n + r.n, 0)).toBe(2);
    for (const r of d.area_by_level) expect(Object.keys(r).sort()).toEqual(['area', 'area_label', 'level', 'level_label', 'n']);
  });
});
