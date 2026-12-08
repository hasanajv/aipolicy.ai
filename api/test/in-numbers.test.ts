// "In numbers" and risk profiles (Monday prompt of 7 Dec 2026, Phase 8 A and A2). Every figure is recomputed here
// directly from the records and compared with the API; the honesty rules are tested on their own: published records
// only, a percentage only from a base of 20, the base always given, money per currency, awaiting-review note above 10%,
// hidden databases answer 404, headline figures reach ts_points, and a risk profile is public only after its link check.
import { describe, expect, it } from 'vitest';
import type { Db } from '../src/db.js';
import { setup, staffCaller } from './helpers.js';
import { computeNumbers, LAW_STATUS_GROUPS, MIN_BASE, NUMBERS, pctOf } from '../src/modules/numbers/index.js';
import { LEGAL_STATUSES } from '../src/intel/taxonomy.js';
import { countSeries } from '../src/modules/series/index.js';
import { profiles, recordCheck } from '../src/modules/numbers/risk-profiles.js';
import { runKnowledgeSync } from '../src/jobs/knowledge-sync.js';

const n = async (db: Db, sql: string, p: unknown[] = []) => Number((await db.query<{ n: number }>(sql, p)).rows[0]!.n);
const fig = (b: any, id: string) => b.figures.find((f: any) => f.id === id);

async function seedLaws(db: Db) {
  const rows: [string, string, string, string | null, string][] = [
    ['legal', 'in_force', 'FR', '2024-05-01', 'published'], ['legal', 'fully_applicable', 'DE', '2023-01-10', 'published'], ['legal', 'adopted', 'US', '2026-03-01', 'published'],
    ['legal', 'introduced', 'US', null, 'published'], ['legal', 'drafted', 'GB', null, 'published'], ['policy', 'adopted', 'JP', '2025-01-01', 'published'],
    ['legal', 'in_force', 'IT', '2025-09-01', 'awaiting_verification'],   // not published: never counted
  ];
  for (const [kind, status, country, adopted, state] of rows) {
    await db.query(`INSERT INTO intel_records (kind, subtype, country, title, state, status, adopted_on, themes, published_at) VALUES ($1, 'law', $2, $3, $4, $5, $6::date, '{}', now())`,
      [kind, country, `Sample ${kind} ${status} ${country} (sample)`, state, status, adopted]);
  }
}
async function seedIncidents(db: Db) {
  const cases: [string, string, string[], string, string, number][] = [
    ['IM-NUM001', 'FR', ['discrimination'], 'employment', 'regulator_decision', 2024], ['IM-NUM002', 'FR', ['discrimination', 'privacy_or_data_protection_violation'], 'social_benefits', 'reported_only', 2025],
    ['IM-NUM003', 'NL', ['wrongful_denial_of_benefit_or_service'], 'social_benefits', 'final_court_ruling', 2025],
  ];
  for (const [id, country, harms, sector, legal, year] of cases) {
    await db.query(`INSERT INTO im_cases (id, key, title, summary, country, state, harm_types, sector, legal_status, year) VALUES ($1, $1, $2, 'Sample.', $3, 'published', $4, $5, $6, $7)`,
      [id, `Sample case ${id}: biased scoring (sample)`, country, harms, sector, legal, year]);
  }
  await db.query(`INSERT INTO im_cases (id, key, title, summary, country, state, harm_types) VALUES ('IM-NUM009', 'k9', 'Held case (sample)', 'Sample.', 'DE', 'in_review', '{discrimination}')`);
}

describe('In numbers: every figure recomputed from the records', () => {
  it('computes every block on an empty database without a figure out of nothing', async () => {
    const { db } = await setup();
    for (const d of NUMBERS) {
      const b = (await computeNumbers(db, d.key))!;
      expect(b.key).toBe(d.key);
      expect(b.as_of).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      for (const f of b.figures) if (f.kind === 'count') expect(f.value).toBe(0);
      for (const f of b.figures) if (f.kind === 'share') expect(f.pct).toBeNull();   // base 0 < 20: no percentage
    }
  });

  it('AI Law & Standards: status groups, years and region match the records; drafts are never counted', async () => {
    const ctx = await setup();
    await seedLaws(ctx.db);
    const b = await (await ctx.call('GET', '/v1/numbers/law-and-standards')).json() as any;
    const PUB = `FROM intel_records WHERE state = 'published' AND deleted_at IS NULL AND merged_into IS NULL`;
    expect(fig(b, 'records').value).toBe(await n(ctx.db, `SELECT count(*) AS n ${PUB}`));
    expect(fig(b, 'records').value).toBe(6);
    expect(fig(b, 'jurisdictions').value).toBe(await n(ctx.db, `SELECT count(DISTINCT country) AS n ${PUB}`));
    expect(fig(b, 'laws_in_force').value).toBe(await n(ctx.db, `SELECT count(*) AS n ${PUB} AND kind = 'legal' AND status IN ('in_force','partially_applicable','fully_applicable','amended')`));
    expect(fig(b, 'laws_in_force').value).toBe(2);
    expect(fig(b, 'laws_adopted').value).toBe(1);
    expect(fig(b, 'laws_proposed').value).toBe(2);
    const years = b.charts.find((c: any) => c.id === 'laws_per_year');
    expect(years.rows.map((r: any) => [r.code, r.n])).toEqual([['2023', 1], ['2024', 1], ['2026', 1]]);
    expect(years.undated).toBe(2);
    const seg = b.charts.find((c: any) => c.id === 'law_status');
    expect(seg.rows.find((r: any) => r.code === 'in_force')).toMatchObject({ n: 2, label: 'In force' });
    expect(seg.percent).toBe(false);   // base 5 < 20
    expect(b.complete_back_to).toEqual({ date: null, research_key: 'law-standards' });
    // CSV of one chart
    const csv = await (await ctx.call('GET', '/v1/numbers/law-and-standards/laws_per_year.csv')).text();
    expect(csv.split('\n')[0]).toBe('dataset,chart,code,label,records,base,as_of');
    expect(csv).toContain('law-and-standards,laws_per_year,2024,2024,1,5,');
    expect(csv).toContain('not_recorded,No year stated,2,');
  });

  it('the law status groups equal the taxonomy\'s groups', () => {
    const want: Record<string, string[]> = { proposed: [], adopted: [], in_force: [], ended: [] };
    const map: Record<string, string> = { pre: 'proposed', adopted: 'adopted', applies: 'in_force', ended: 'ended' };
    for (const [k, v] of Object.entries(LEGAL_STATUSES)) want[map[v.group]!]!.push(k);
    for (const g of Object.keys(want)) expect([...LAW_STATUS_GROUPS[g as keyof typeof LAW_STATUS_GROUPS]].sort()).toEqual(want[g]!.sort());
  });

  it('AI Incident Map: harm types (one case in several), sectors, established share shown as counts below 20', async () => {
    const ctx = await setup();
    await seedIncidents(ctx.db);
    const b = await (await ctx.call('GET', '/v1/numbers/incident-map')).json() as any;
    expect(fig(b, 'cases').value).toBe(await n(ctx.db, `SELECT count(*) AS n FROM im_cases WHERE state = 'published' AND merged_into IS NULL`));
    expect(fig(b, 'cases').value).toBe(3);
    expect(fig(b, 'jurisdictions').value).toBe(2);
    expect(fig(b, 'established')).toMatchObject({ n: 2, base: 3, pct: null });
    const harm = b.charts.find((c: any) => c.id === 'by_harm');
    expect(harm.multi).toBe(true);
    expect(harm.percent).toBe(false);
    expect(harm.rows.find((r: any) => r.code === 'discrimination')).toMatchObject({ n: 2, label: 'Discrimination' });
    const sector = b.charts.find((c: any) => c.id === 'by_sector');
    expect(sector.rows[0]).toMatchObject({ code: 'social_benefits', n: 2, label: 'Social benefits' });
  });

  it('a percentage only from a base of 20, and always with its base', () => {
    expect(pctOf(7, 12)).toBeNull();
    expect(pctOf(7, MIN_BASE - 1)).toBeNull();
    expect(pctOf(5, MIN_BASE)).toBe(25);
    expect(pctOf(1, 3 * MIN_BASE)).toBe(2);
  });

  it('AI Enforcement: actions, fines per currency (median, largest), awaiting-review note, published only', async () => {
    const ctx = await setup();
    const analyst = await staffCaller(ctx, 'analyst');
    const BASE = { country: 'FR', action_type: 'regulatory', procedural_status: 'final_decision', finding: 'violation', summary: 'The sample authority decided that the sample company used an automated scoring system without the safeguards the law requires.',
      authority_name: 'Sample authority', respondent_name: 'Sample company', alleged_violation: 'Automated decisions without review (sample).', opened_on: '2025-02', status_as_of: '2026-06-01',
      outcome: 'Order and a fine (sample).', sanction_type: 'fine', appeal_status: 'none_known', final_status: 'final', official_decision_url: 'https://authority.example/d/1', case_reference: 'Decision (sample)' };
    const SOURCES = [{ url: 'https://authority.example/d/1', title: 'Decision (sample)', publisher: 'Sample authority', source_type: 'official_decision', role: 'official_decision', quote: 'The company shall …' }];
    for (const [i, extra] of ([{ decided_on: '2025-03-01', sanction_amount: 1000, sanction_currency: 'EUR' }, { decided_on: '2026-05-04', sanction_amount: 3000, sanction_currency: 'EUR' },
      { country: 'US', action_type: 'litigation', decided_on: '2026-01-10', sanction_amount: 5000, sanction_currency: 'USD' }] as Record<string, unknown>[]).entries()) {
      const r = await analyst('POST', '/observatories/enforcement/records', { fields: { ...BASE, title: `Sample authority — Company ${i} (scoring)`, ...extra }, sources: SOURCES });
      const { id } = await r.json() as any;
      await analyst('POST', `/observatories/enforcement/records/${id}/submit`, {});
      expect((await analyst('POST', `/observatories/enforcement/records/${id}/publish`, { acknowledge: true })).status).toBe(200);
    }
    // one record published by decision P (not reviewed by a person): counted, and the note shows (1 of 3 > 10%)
    await ctx.db.query(`UPDATE obs_records SET approval_basis = 'owner_decision' WHERE id = (SELECT id FROM obs_records WHERE dataset = 'enforcement' ORDER BY id LIMIT 1)`).catch(() => undefined);
    const b = await (await ctx.call('GET', '/v1/numbers/enforcement')).json() as any;
    const PUB = `FROM obs_records o JOIN enf_actions x ON x.id = o.id WHERE o.dataset = 'enforcement' AND o.state = 'published'`;
    expect(fig(b, 'actions').value).toBe(await n(ctx.db, `SELECT count(*) AS n ${PUB}`));
    expect(fig(b, 'actions').value).toBe(3);
    expect(fig(b, 'fines').value).toBe(3);
    expect(fig(b, 'largest_fine')).toMatchObject({ value: 3000, currency: 'EUR', unit: 'EUR' });
    const money = b.charts.find((c: any) => c.id === 'fines_by_currency');
    expect(money.rows).toEqual([{ code: 'EUR', n: 2, extra: { median: 2000, max: 3000 }, label: 'EUR' }, { code: 'USD', n: 1, extra: { median: 5000, max: 5000 }, label: 'USD' }]);
    expect(b.base.records).toBe(3);
    const awaiting = await n(ctx.db, `SELECT count(*) AS n ${PUB} AND o.approval_basis = 'owner_decision'`);
    expect(b.base.awaiting_review).toBe(awaiting);
    expect(b.base.awaiting_note).toBe(awaiting / 3 > 0.1);
    const years = b.charts.find((c: any) => c.id === 'per_year');
    expect(years.rows.map((r: any) => [r.code, r.n])).toEqual([['2025', 1], ['2026', 2]]);
    const juris = b.charts.find((c: any) => c.id === 'by_jurisdiction');
    expect(juris.rows[0]).toMatchObject({ code: 'FR', n: 2 });
    // an "In numbers" chart can be embedded ("always latest" only)
    const e = await (await ctx.call('GET', '/v1/embeds/in.enforcement.by_jurisdiction')).json() as any;
    expect(e).toMatchObject({ published: true, mode: 'latest', fixed_available: false, form: 'bars' });
    expect(e.points[0].value).toBe(2);
    expect((await ctx.call('GET', '/v1/embeds/in.enforcement.by_jurisdiction?edition=2026-11')).status).toBe(400);
    const page = await (await ctx.call('GET', '/v1/embeds/page/in.enforcement.by_jurisdiction')).text();
    expect(page).toContain('Category');
  });

  it('databases hidden until they go live answer 404; the Bias Registry has no block', async () => {
    const ctx = await setup();
    await ctx.db.query(`UPDATE ds_datasets SET public = false WHERE id IN ('where-to-turn','commitments-tracker','public-procurement')`);
    for (const k of ['where-to-turn', 'commitments-tracker', 'public-procurement', 'bias-registry', 'nope'])
      expect((await ctx.call('GET', `/v1/numbers/${k}`)).status).toBe(404);
    expect((await ctx.call('GET', '/v1/numbers/where-to-turn/by_jurisdiction.csv')).status).toBe(404);
    expect((await ctx.call('GET', '/v1/embeds/in.where-to-turn.by_jurisdiction')).status).toBe(200);
    expect((await (await ctx.call('GET', '/v1/embeds/in.where-to-turn.by_jurisdiction')).json() as any).published).toBe(false);
  });

  it('headline figures are written to ts_points by the monthly count (kind b)', async () => {
    const ctx = await setup();
    await seedLaws(ctx.db);
    await countSeries(ctx.db, { kinds: ['b'], keys: ['law-and-standards'] });
    const rows = (await ctx.db.query<{ measure: string; value: string }>(`SELECT measure, value::text AS value FROM ts_points WHERE dataset = 'law-and-standards' AND kind = 'b' AND breakdown = 'total' AND measure LIKE 'n\\_%'`)).rows;
    const m = Object.fromEntries(rows.map((r) => [r.measure, Number(r.value)]));
    expect(m).toMatchObject({ n_records: 6, n_laws_in_force: 2, n_laws_adopted: 1, n_laws_proposed: 2, n_jurisdictions: 5 });
  });
});

describe('Risk profiles: linked by written rules, public only after the link check', () => {
  it('stays unpublished until 20% of links are checked with under 10% errors and two chain steps have records', async () => {
    const ctx = await setup();
    await seedIncidents(ctx.db);
    await ctx.db.query(`INSERT INTO intel_records (kind, subtype, country, title, summary, state, status, themes, published_at) VALUES ('legal', 'law', 'FR', 'Sample law against algorithmic discrimination (sample)', 'Sample.', 'published', 'in_force', '{}', now())`);
    await runKnowledgeSync(ctx.db, 'test', { duplicates: false });
    let { statuses, links } = await profiles(ctx.db, 'algorithmic_discrimination');
    const s0 = statuses[0]!;
    expect(s0.per_step.harm).toBeGreaterThanOrEqual(2);   // the Incident Map harm "discrimination" (draw rule)
    expect(s0.per_step.rules).toBe(1);                    // keyword rule over the law's title
    expect(s0.eligible).toBe(true);
    expect(s0.live).toBe(false);
    expect((await ctx.call('GET', '/v1/risk-profiles/algorithmic_discrimination')).status).toBe(404);
    expect((await (await ctx.call('GET', '/v1/risk-profiles')).json() as any).items).toEqual([]);
    // a checker marks every link: one "unclear" is left out but is not an error
    for (const [i, l] of links.entries()) await recordCheck(ctx.db, { risk: l.risk, record_key: l.record_key, verdict: i === 0 ? 'unclear' : 'ok' }, { name: 'Fable 5.2 checker', kind: 'independent_check' });
    ({ statuses, links } = await profiles(ctx.db, 'algorithmic_discrimination'));
    expect(statuses[0]).toMatchObject({ live: true, wrong: 0, error_rate: 0, gap_ready: true });
    const p = await (await ctx.call('GET', '/v1/risk-profiles/algorithmic_discrimination')).json() as any;
    expect(p.evidence_level).toBe('documented_event');
    const harm = p.steps.find((x: any) => x.step === 'harm');
    expect(harm.n).toBe(links.filter((l) => l.step === 'harm' && l.verdict === 'ok').length);
    expect(p.gap).toMatchObject({ harm_jurisdictions: expect.any(Number) });
    // jurisdictions not in the scope of every chain database are "not covered", never "no law"
    expect(p.gap.covered + p.gap.not_covered.length).toBe(p.gap.harm_jurisdictions);
    // verdicts are kept forever
    await expect(ctx.db.query(`DELETE FROM rp_link_checks`)).rejects.toThrow();
    // admin: the queue and a person's verdict
    const admin = await staffCaller(ctx, 'admin');
    const qr = await admin('GET', '/risk-profiles/algorithmic_discrimination/links?verdict=unclear');
    const q = await qr.json() as any;
    expect(qr.status).toBe(200);
    expect(q.count).toBe(1);
    expect((await admin('POST', '/risk-profiles/algorithmic_discrimination/checks', { record_key: q.items[0].record_key, verdict: 'ok' })).status).toBe(200);
    expect((await admin('POST', '/risk-profiles/algorithmic_discrimination/checks', { record_key: 'nope:1', verdict: 'ok' })).status).toBe(400);
    const all = await (await admin('GET', '/risk-profiles')).json() as any;
    expect(all.items).toHaveLength(9);
  });

  it('a wrong-link rate of 10% or more keeps the page unpublished', async () => {
    const ctx = await setup();
    await seedIncidents(ctx.db);
    await runKnowledgeSync(ctx.db, 'test', { duplicates: false });
    const { links } = await profiles(ctx.db, 'incidents_failures');
    expect(links.length).toBeGreaterThan(0);
    await recordCheck(ctx.db, { risk: 'incidents_failures', record_key: links[0]!.record_key, verdict: 'wrong' }, { name: 'Fable 5.2 checker', kind: 'independent_check' });
    const { statuses } = await profiles(ctx.db, 'incidents_failures');
    expect(statuses[0]!.live).toBe(false);
  });
});
