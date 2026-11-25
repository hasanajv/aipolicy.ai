// Final accuracy audit of 26 Nov 2026 (reports: scratchpad audit-1126): the code rules that keep the public figures of
// the Law & Standards Database true. One definition per figure (src/intel/classify.ts), and the views must agree:
//   1. a development is public only while its record is published, and "verified" is the record's outcome;
//   2. "the last N days" is measured on the date of the event; a sentence counts only the instruments it names; our
//      own correction of a record is not a development;
//   3. statistics, dashboard, countries index, country profile and comparison give the same counts;
//   4. "dedicated AI supervisory institution" is not shown as zero while the types it counts are not coded;
//   5. "EU regulations that apply directly" counts regulations, not directives;
//   6. a country page with a published institution is not "no verified information yet";
//   7. no status: not classified; a bill is never shown as binding;
//   8. the institution and record details carry no workflow or staff column.
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { updateRecord } from '../src/intel/records.js';
import { computeCoverage } from '../src/modules/coverage/compute.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const get = async (ctx: Ctx, path: string) => { const r = await ctx.call('GET', path); return { status: r.status, data: await r.json().catch(() => null) as any }; };
const rec = async (ctx: Ctx, o: Record<string, unknown>) => {
  const v = { kind: 'legal', subtype: 'law', ai_relation: 'ai_specific', state: 'published', ...o };
  const keys = Object.keys(v);
  return (await ctx.db.query<{ id: string }>(`INSERT INTO intel_records (${keys.join(',')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(',')}) RETURNING id`, Object.values(v))).rows[0]!.id;
};
const dev = async (ctx: Ctx, o: Record<string, unknown>) => {
  const v = { category: 'new_legislation', state: 'published', verified_by: 'An editor', significance: 3, published_on: day(0), ...o };
  const keys = Object.keys(v);
  return (await ctx.db.query<{ id: string }>(`INSERT INTO intel_developments (${keys.join(',')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(',')}) RETURNING id`, Object.values(v))).rows[0]!.id;
};
const day = (ago: number) => new Date(Date.now() - ago * 864e5).toISOString().slice(0, 10);
const ruleOff = (ctx: Ctx) => ctx.db.query(`INSERT INTO cfg_values (key, value, updated_by) VALUES ('publication.sparse_field_threshold_percent', '0'::jsonb, 'test')`);   // small fixtures (the rule itself: test/sparse-fields.test.ts)
const sum = (rows: any[], k: string) => rows.reduce((n, r) => n + (r[k] ?? 0), 0);

describe('developments: public only with a published record', () => {
  it('leaves out a development whose record is unpublished, deleted, merged or missing, everywhere, and reports the record\'s own outcome as "verified"', async () => {
    const ctx = await setup();
    await ruleOff(ctx);
    const primary = await rec(ctx, { country: 'XK', title: 'AI Act of Kosovo', status: 'in_force', verification_outcome: 'verified_primary' });
    const unverified = await rec(ctx, { country: 'XK', title: 'Data Act of Kosovo', status: 'in_force', verification_outcome: 'unable_to_verify' });
    const held = await rec(ctx, { country: 'XK', title: 'Held decree', status: 'in_force', state: 'awaiting_verification', verification_outcome: 'verified_primary' });
    const deleted = await rec(ctx, { country: 'AL', title: 'Deleted law', status: 'in_force', deleted_at: new Date().toISOString() });
    const merged = await rec(ctx, { country: 'AL', title: 'Merged law', status: 'in_force', merged_into: primary });
    await dev(ctx, { headline: 'Kosovo adopts its AI Act', country: 'XK', record_id: primary, event_on: day(3) });
    await dev(ctx, { headline: 'Kosovo adopts its Data Act', country: 'XK', record_id: unverified, event_on: day(4) });
    await dev(ctx, { headline: 'Orphan: held decree', country: 'XK', record_id: held, event_on: day(1) });
    await dev(ctx, { headline: 'Orphan: deleted law', country: 'AL', record_id: deleted, event_on: day(1) });
    await dev(ctx, { headline: 'Orphan: merged law', country: 'AL', record_id: merged, event_on: day(1) });
    await dev(ctx, { headline: 'Orphan: no record', country: 'AL', record_id: null, event_on: day(1) });
    await dev(ctx, { headline: 'Not published itself', country: 'XK', record_id: primary, event_on: day(1), state: 'verified' });

    const feed = (await get(ctx, '/v1/intel/developments')).data;
    expect(feed.total).toBe(2);
    expect(feed.totalUnfiltered).toBe(2);
    expect(feed.items.map((d: any) => [d.headline, d.verified, d.record_verification_outcome])).toEqual([['Kosovo adopts its AI Act', true, 'verified_primary'], ['Kosovo adopts its Data Act', false, 'unable_to_verify']]);
    expect((await get(ctx, '/v1/intel/developments?verified=1')).data.items.every((d: any) => d.verified)).toBe(true);
    expect((await get(ctx, '/v1/intel/developments?verified=1')).data.total).toBe(1);

    const xk = (await get(ctx, '/v1/intel/countries/kosovo')).data, al = (await get(ctx, '/v1/intel/countries/albania')).data;
    expect(xk.developments.map((d: any) => d.headline)).toEqual(['Kosovo adopts its AI Act', 'Kosovo adopts its Data Act']);
    expect(xk.totals.developments).toBe(2);
    expect(al.developments).toEqual([]);          // a country with no published record shows no development
    expect(al.totals.developments).toBe(0);
    const o = (await get(ctx, '/v1/intel/overview')).data;
    expect(o.totals.developments).toBe(2);
    expect(o.developments).toEqual({ d7: 2, d30: 2, d90: 2 });
    expect(o.latest.map((d: any) => d.headline).sort()).toEqual(['Kosovo adopts its AI Act', 'Kosovo adopts its Data Act']);
    expect(o.map.find((c: any) => c.code === 'AL').recent).toBe(0);
    expect((await get(ctx, '/v1/intel/search?q=Orphan')).data.developments).toEqual([]);
    expect((await get(ctx, `/v1/intel/records/${primary}`)).data.developments.map((d: any) => d.headline)).toEqual(['Kosovo adopts its AI Act']);

    // taking the record out of publication takes its developments with it, at once
    await ctx.db.query(`UPDATE intel_records SET state = 'verified' WHERE id = $1`, [primary]);
    expect((await get(ctx, '/v1/intel/developments')).data.items.map((d: any) => d.headline)).toEqual(['Kosovo adopts its Data Act']);
  });
});

describe('recent activity: the date of the event, the instruments the sentence names, no editorial corrections', () => {
  it('counts a window on event dates only and each highlight on the instrument types it names', async () => {
    const ctx = await setup();
    await ruleOff(ctx);
    const law = await rec(ctx, { country: 'XK', title: 'AI Act of Kosovo', status: 'in_force' });
    const oldLaw = await rec(ctx, { country: 'AL', title: 'Albanian AI Law of 2024', status: 'in_force' });
    const guidance = await rec(ctx, { country: 'RS', subtype: 'guidance', title: 'Regulator guidance', status: 'in_force', binding: false });
    const strategy = await rec(ctx, { country: 'XK', kind: 'policy', subtype: 'national_ai_strategy', ai_relation: null, title: 'AI Strategy 2030', status: 'adopted' });
    const guideline = await rec(ctx, { country: 'AL', kind: 'policy', subtype: 'guideline', ai_relation: null, title: 'Guidelines for civil servants', status: 'adopted' });
    await dev(ctx, { headline: 'Act enters into force', country: 'XK', record_id: law, event_on: day(10) });
    await dev(ctx, { headline: 'Loaded today, happened in 2024', country: 'AL', record_id: oldLaw, event_on: '2024-05-01' });   // entered the database today
    await dev(ctx, { headline: 'Loaded today, no event date', country: 'AL', record_id: oldLaw, event_on: null });
    await dev(ctx, { headline: 'Planned for next year', country: 'AL', record_id: oldLaw, event_on: day(-200) });
    await dev(ctx, { headline: 'Guidance issued', country: 'RS', record_id: guidance, event_on: day(5) });                    // not legislation
    await dev(ctx, { headline: 'Strategy adopted', country: 'XK', record_id: strategy, category: 'strategy', event_on: day(20) });
    await dev(ctx, { headline: 'Strategy adopted (reported twice)', country: 'XK', record_id: strategy, category: 'strategy', event_on: day(19) });
    await dev(ctx, { headline: 'Guidelines published', country: 'AL', record_id: guideline, category: 'strategy', event_on: day(6) });   // not a national strategy or action plan
    await dev(ctx, { headline: 'Older strategy news', country: 'XK', record_id: strategy, category: 'strategy', event_on: day(75) });

    const o = (await get(ctx, '/v1/intel/overview')).data;
    expect(o.developments).toEqual({ d7: 2, d30: 5, d90: 6 });   // by event date; never the 9 rows recorded today
    expect(Object.fromEntries(o.map.filter((c: any) => ['XK', 'AL', 'RS'].includes(c.code)).map((c: any) => [c.code, c.recent]))).toEqual({ XK: 4, AL: 1, RS: 1 });
    const h = (await get(ctx, '/v1/intel/highlights')).data.items;
    expect(h.find((x: any) => x.kind === 'legislation')).toMatchObject({ text: '1 country with new or advancing AI legislation in the last 60 days.', records: [{ id: law, country: 'XK' }] });
    expect(h.find((x: any) => x.kind === 'strategy')).toMatchObject({ text: '1 national AI strategy or action plans recorded in the last 60 days.', records: [{ id: strategy }] });
  });

  it('writes no development for our own correction of a status; a change found in evidence is dated by the record', async () => {
    const ctx = await setup();
    const id = await rec(ctx, { country: 'XK', title: 'AI Act of Kosovo', status: 'adopted', adopted_on: '2026-03-03' });
    const devs = async () => (await ctx.db.query<any>(`SELECT category, event_on, state FROM intel_developments WHERE record_id = $1 ORDER BY created_at`, [id])).rows;
    await updateRecord(ctx.db, id, { status: 'published' }, { actor: 'An editor', reason: 'Corrected: the act was published, not only adopted', editor: true });
    await updateRecord(ctx.db, id, { status: 'adopted' }, { actor: 'An editor', reason: 'Correction from the primary-source review', correction: true });
    expect(await devs()).toEqual([]);
    await updateRecord(ctx.db, id, { status: 'in_force', in_force_on: '2026-06-01' }, { actor: 'An editor', reason: 'Update from new evidence' });
    expect(await devs()).toEqual([{ category: 'status_change', event_on: '2026-06-01', state: 'published' }]);
    expect((await get(ctx, `/v1/intel/records/${id}`)).data.history.map((v: any) => v.fields)).toContainEqual(['status']);   // the corrections stay in the record's public history
  });
});

describe('one definition per figure: the public views agree', () => {
  it('gives the same laws in force, drafts and policies in the statistics, the dashboard, the countries index, the profile and the comparison', async () => {
    const ctx = await setup();
    await ruleOff(ctx);
    const L = { country: 'XK', status: 'in_force', binding: true };
    await rec(ctx, { ...L, title: 'Law in force A', announced_on: '2021-02', adopted_on: '2024-05-01', in_force_on: '2025-01-01' });
    await rec(ctx, { ...L, title: 'Law in force B', subtype: 'regulation', status: 'partially_applicable', binding: null, in_force_on: '2026' });
    await rec(ctx, { ...L, title: 'Non-binding charter in force', binding: false });
    await rec(ctx, { ...L, title: 'Guidance in force', subtype: 'guidance' });
    await rec(ctx, { ...L, title: 'Standard in force', subtype: 'standard', status: 'partially_applicable', binding: false });
    await rec(ctx, { ...L, title: 'Adopted law', status: 'adopted', adopted_on: '2026-09-01' });
    await rec(ctx, { ...L, title: 'Repealed law', status: 'repealed' });
    const bill = await rec(ctx, { ...L, title: 'Draft bill', subtype: 'bill', status: 'drafted' });
    const withdrawn = await rec(ctx, { ...L, title: 'Withdrawn bill', subtype: 'bill', status: 'withdrawn' });
    const noStatus = await rec(ctx, { ...L, title: 'Bill without a recorded status', subtype: 'bill', status: null });
    await rec(ctx, { country: 'XK', kind: 'policy', subtype: 'national_ai_strategy', ai_relation: null, title: 'Strategy', status: 'adopted', binding: false, adopted_on: '2025' });
    await rec(ctx, { country: 'XK', kind: 'policy', subtype: 'guideline', ai_relation: null, title: 'Guideline', status: 'adopted', binding: false });
    const alLaw = await rec(ctx, { country: 'AL', title: 'Albanian law in force', status: 'in_force', binding: true, published_on: '2019-07-01' });   // only a date the public does not see
    await rec(ctx, { country: 'AL', subtype: 'draft', title: 'Albanian draft', status: 'under_consultation', binding: true });
    await rec(ctx, { country: 'AL', kind: 'policy', subtype: 'action_plan', ai_relation: null, title: 'Albanian action plan', status: 'in_preparation', announced_on: '2026-01' });
    await rec(ctx, { country: 'EU', subtype: 'regulation', title: 'EU regulation in force', status: 'in_force', binding: true, in_force_on: '2024-08-01' });
    await rec(ctx, { country: null, kind: 'agreement', subtype: 'treaty', ai_relation: null, title: 'International convention', status: 'adopted', adopted_on: '2024' });
    await rec(ctx, { country: 'XK', title: 'Unpublished law', status: 'in_force', binding: true, state: 'awaiting_verification' });   // never counted

    const stats = (await get(ctx, '/v1/intel/stats')).data.indicators, dash = (await get(ctx, '/v1/intel/dashboard')).data, idx = (await get(ctx, '/v1/intel/countries')).data.items;
    const cmp = (await get(ctx, '/v1/intel/compare?countries=XK,AL')).data.countries, prof = (await get(ctx, '/v1/intel/countries/kosovo')).data.profile;
    const stage = Object.fromEntries(dash.legal_pipeline.stages.map((s: any) => [s.code, s.n]));
    const by = Object.fromEntries(idx.map((c: any) => [c.code, c])), top = Object.fromEntries(dash.top_jurisdictions.map((c: any) => [c.code, c]));

    // laws in force: the binding law-type instruments only (2 in XK, 1 in AL, 1 EU)
    expect(stats.laws_in_force).toMatchObject({ value: 4, of: 13 });
    expect([sum(idx, 'laws_in_force'), sum(dash.by_region, 'laws_in_force'), sum(dash.top_jurisdictions, 'laws_in_force')]).toEqual([4, 4, 4]);
    // drafts: a recorded pre-adoption status; the bill without a status and the withdrawn bill are not drafts
    expect(stats.drafts).toMatchObject({ value: 2, of: 13 });
    expect([stage.pre, sum(idx, 'drafts'), sum(dash.by_region, 'drafts'), sum(dash.top_jurisdictions, 'drafts')]).toEqual([2, 2, 2, 2]);
    // policies: policy records; the bill without a status is not one
    expect([sum(idx, 'policies'), sum(dash.by_region, 'policies'), sum(dash.top_jurisdictions, 'policies')]).toEqual([3, 3, 3]);
    for (const c of cmp) for (const k of ['laws_in_force', 'drafts', 'policies']) expect([c.code, k, c.profile.counts[k]]).toEqual([c.code, k, by[c.code][k]]);
    for (const code of ['XK', 'AL', 'EU']) for (const k of ['records', 'laws_in_force', 'drafts', 'policies']) expect([code, k, top[code][k]]).toEqual([code, k, by[code][k]]);
    // the profile lists every record once, by the same classification as the index
    expect(prof.summary).toMatchObject({ in_force: by.XK.laws_in_force, adopted_not_in_force: by.XK.adopted_not_in_force, pipeline: by.XK.drafts, guidance: by.XK.guidance, ended: 2, not_recorded: 1 });
    expect(by.XK).toMatchObject({ laws_in_force: 2, adopted_not_in_force: 1, drafts: 1, policies: 2, guidance: 5 });
    expect(prof.not_recorded.map((r: any) => r.id)).toEqual([noStatus]);
    for (const k of ['in_force', 'adopted', 'pipeline', 'guidance', 'ended']) expect(prof[k].map((r: any) => r.id)).not.toContain(noStatus);
    // the pipeline of all legal instruments: its "in force" is the laws in force plus the three soft instruments in force
    expect(stage).toEqual({ pre: 2, adopted: 1, applies: 7, ended: 2 });
    expect(dash.legal_pipeline).toMatchObject({ total: 13, not_recorded: 1 });
    expect(stage.pre + stage.adopted + stage.applies + stage.ended + dash.legal_pipeline.not_recorded).toBe(dash.legal_pipeline.total);
    expect(cmp.find((c: any) => c.code === 'XK').profile.pipeline).toMatchObject({ pre: 1, adopted: 1, applies: 5, ended: 2, not_recorded: 1, total: 10 });

    // by year: each published record once, in the year of its EARLIEST milestone among the dates the public sees
    const years = Object.fromEntries(dash.by_year.items.map((y: any) => [y.year, y]));
    expect(years['2021']).toMatchObject({ law: 1 });                        // announced 2021, adopted 2024, in force 2025
    expect(years['2024']).toMatchObject({ law: 1, other: 1 });              // the EU regulation and the convention
    expect(dash.by_year.undated).toBe(10);                                  // among them the Albanian law, dated only by a hidden column
    expect((await get(ctx, `/v1/intel/records/${alLaw}`)).data.record).not.toHaveProperty('published_on');
    expect(dash.by_year.before + dash.by_year.undated + dash.by_year.items.reduce((n: number, y: any) => n + y.law + y.draft + y.policy + y.other, 0)).toBe((await get(ctx, '/v1/intel/stats')).data.records);

    // binding is never stated for a bill; a proposal recorded as binding "would be binding if adopted"
    const list = Object.fromEntries((await get(ctx, '/v1/intel/records?pageSize=50')).data.items.map((r: any) => [r.id, r]));
    expect(list[bill]).toMatchObject({ binding: null, binding_if_adopted: true });
    expect(list[withdrawn]).toMatchObject({ binding: null, binding_if_adopted: false });
    expect(list[noStatus]).toMatchObject({ binding: null, binding_if_adopted: false, status: null, status_label: null });
    expect((await get(ctx, `/v1/intel/records/${bill}`)).data.record).toMatchObject({ binding: null, binding_if_adopted: true });
    expect(list[alLaw]).toMatchObject({ binding: true, binding_if_adopted: false });
    expect(dash.binding).toEqual({ binding: 6, non_binding: 4, not_recorded: 7, total: 17 });   // the three bills and the draft are not counted as binding
    expect((await (await ctx.call('GET', '/v1/intel/export.json?country=XK&status=drafted')).json() as any).records[0]).toMatchObject({ id: bill, binding: null, binding_if_adopted: true });
  });

  it('counts international instruments (records without a country) in the International row of the coverage table', async () => {
    const ctx = await setup();
    await rec(ctx, { country: null, kind: 'agreement', subtype: 'treaty', ai_relation: null, title: 'International convention', status: 'adopted' });
    await rec(ctx, { country: 'XK', title: 'AI Act of Kosovo', status: 'in_force' });
    await computeCoverage(ctx.db, 'test');
    const cov = (await get(ctx, '/v1/coverage')).data;
    const cell = (code: string) => cov.rows.find((r: any) => r.code === code).cells['law-and-standards'].published;
    expect([cell('INT'), cell('XK'), cell('AL')]).toEqual([1, 1, 0]);
  });
});

describe('institutions: no false zero, a consistent stage, no internal column', () => {
  it('leaves the supervisory-institution figure out while its types are not coded, and never calls a country with a published institution "no verified information"', async () => {
    const ctx = await setup();
    await ruleOff(ctx);
    const ministry = (await ctx.db.query<{ id: string }>(`INSERT INTO intel_institutions (name, type, country, state, verified_by, created_by, confidence, verification_outcome) VALUES ('Ministry of Innovation', 'ministry', 'AL', 'published', 'Snapshot publication', 'Snapshot publication', 'medium', 'unable_to_verify') RETURNING id`)).rows[0]!.id;
    await ctx.db.query(`INSERT INTO intel_institutions (name, type, country, state) VALUES ('Agency for Information Society', 'other', 'XK', 'published'), ('Draft body', 'ai_regulator', 'RS', 'awaiting_verification')`);
    let o = (await get(ctx, '/v1/intel/overview')).data;
    expect(o.indicators).not.toHaveProperty('institution');
    expect(o.map[0]).not.toHaveProperty('institution');
    expect(o.indicators.with_information.value).toBe(2);
    expect(o.stages.find((s: any) => s.code === 'no_verified_information').count).toBe(o.indicators.countries.value - 2);
    const al = (await get(ctx, '/v1/intel/countries/albania')).data;
    expect(al.institutions.map((i: any) => i.name)).toEqual(['Ministry of Innovation']);
    expect(al.features.stage).toBe('strategy_or_guidance');
    expect((await get(ctx, '/v1/intel/countries/serbia')).data.features.stage).toBe('no_verified_information');
    expect((await get(ctx, '/v1/intel/compare?groups=western_balkans')).data.regions[0]).not.toHaveProperty('institution');
    expect((await get(ctx, '/v1/intel/compare?groups=western_balkans')).data.regions[0].withInformation.n).toBe(2);

    // the public answer for one institution: named columns only
    const one = (await get(ctx, `/v1/intel/institutions/${ministry}`)).data.institution;
    expect(one).toMatchObject({ id: ministry, name: 'Ministry of Innovation', type: 'ministry', type_label: 'Ministry', country: 'AL', country_name: 'Albania', status: 'active' });
    for (const k of ['verification_outcome', 'verification_at', 'verified_by', 'created_by', 'deleted_at', 'state', 'confidence', 'search', 'created_at', 'updated_at']) expect(one).not.toHaveProperty(k);

    // once a published institution is coded as an AI regulator or AI office, the figure is a real count
    await ctx.db.query(`UPDATE intel_institutions SET type = 'ai_regulator' WHERE name = 'Agency for Information Society'`);
    o = (await get(ctx, '/v1/intel/overview')).data;
    expect(o.indicators.institution).toMatchObject({ value: 1, label: 'Dedicated AI supervisory institution' });
    expect((await get(ctx, '/v1/intel/compare?groups=western_balkans')).data.regions[0].institution.n).toBe(1);
  });

  it('keeps workflow and staff columns out of the record detail', async () => {
    const ctx = await setup();
    const id = await rec(ctx, { country: 'XK', title: 'AI Act of Kosovo', status: 'in_force', created_by: 'A. Editor', verified_by: 'A. Editor', origin: 'editor' });
    const r = (await get(ctx, `/v1/intel/records/${id}`)).data.record;
    expect(r).toMatchObject({ id, title: 'AI Act of Kosovo' });
    for (const k of ['created_by', 'verified_by', 'deleted_at', 'state', 'origin', 'merged_into', 'search']) expect(r).not.toHaveProperty(k);
  });
});

describe('EU member states: regulations apply directly, directives do not', () => {
  it('counts only EU regulations in "EU regulations that apply directly", and still lists every EU instrument in force', async () => {
    const ctx = await setup();
    const E = { country: 'EU', status: 'in_force', binding: true };
    await rec(ctx, { ...E, title: 'Artificial Intelligence Act (Regulation (EU) 2024/1689)', status: 'partially_applicable' });
    await rec(ctx, { ...E, title: 'General Data Protection Regulation (Regulation (EU) 2016/679)' });
    await rec(ctx, { ...E, title: 'Rules typed as a regulation', subtype: 'regulation' });
    await rec(ctx, { ...E, title: 'Product Liability Directive (Directive (EU) 2024/2853)' });
    await rec(ctx, { ...E, title: 'Directive (EU) 2030/1 amending Regulation (EU) 2024/1689' });
    const de = (await get(ctx, '/v1/intel/countries/germany')).data.profile;
    expect(de.summary).toMatchObject({ eu_in_force: 5, eu_regulations: 3 });
    expect(de.eu_in_force).toHaveLength(5);
  });
});
