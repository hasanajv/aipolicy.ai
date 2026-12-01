// aipolicy 2.0 Phase 3, WP3.3 — the Intelligence and Analytical Engine (spec Pillar 4; Part VIII; migrations 294–295;
// docs/ANALYSIS-METHODOLOGY.md).
//
// Reproducibility (same data → same output; the stored result is reused while the inputs' content hash is unchanged, and
// only the outputs whose inputs changed are recomputed); published records only (a draft or an unpublished case never
// reaches a number); every signal names its record, rule and rule version; indicators are labelled indicators, never
// predictions; the benchmark gives dimension values with coverage and never codes a missing record as 0; NO ranking is
// published until the owner approves the methodology and switches it on; effectiveness tables carry "correlation, not
// causation"; the methodology document is generated from the definitions; the one AI task is registered switched off.
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import {
  addMonths, benchmarkRanking, computeBenchmark, computeEarlyWarning, computeEffectiveness, computeGap, computeOutput, computeSignals, monthOf,
} from '../src/modules/analysis/compute.js';
import { BENCHMARK_COMPONENTS, DEFAULT_CONFIG, OUTPUTS, SIGNAL_RULES } from '../src/modules/analysis/definitions.js';
import type { Inputs } from '../src/modules/analysis/inputs.js';
import { methodologyDocument } from '../src/modules/analysis/methodology.js';
import { refreshAnalysis, latestOutput } from '../src/modules/analysis/engine.js';
import { runKnowledgeSync } from '../src/jobs/knowledge-sync.js';
import { ANALYSIS_REFRESH } from '../src/jobs/analysis-refresh.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const j = async (r: Response) => ({ status: r.status, body: await r.json() as any });
const REF = '2026-11';

const empty = (): Inputs => ({ law: [], institutions: [], enforcement: [], incidents: [], register: [], tech_edges: [], obs: [], models: [], gov_observations: [], gov_indicators: [], countries: [], developments: [], groups: [], publications: [] });
const law = (o: Partial<Inputs['law'][number]> & { id: string }) => ({ key: `intel_records:${o.id}`, kind: 'legal', subtype: 'law', status: 'in_force', binding: true, country: 'NL', title: `Act ${o.id}`, text: `act ${o.id}`,
  adopted_on: null, in_force_on: null, introduced_on: null, published_on: null, url: `https://law.example.org/${o.id}`, ...o });

describe('Analysis engine: pure computations (deterministic, traceable)', () => {
  it('signals: each names its record, rule and version; thresholds per currency; future and undated records give none', () => {
    const i = empty();
    i.law = [law({ id: 'a', adopted_on: '2026-03-10', in_force_on: '2026-06-01' }), law({ id: 'b', adopted_on: '2027-01-01' }), law({ id: 'c', binding: false, kind: 'policy', subtype: 'guideline', status: 'adopted', adopted_on: '2026-01-01' }), law({ id: 'd' })];
    const enf = (id: string, amount: number | null, cur: string | null, status = 'final_decision') => ({ id, key: `obs_records:${id}`, country: 'NL', title: id, procedural_status: status, decided_on: '2026-04-01', date_key: '2026-04-01', sanction_type: 'fine', sanction_amount: amount, sanction_currency: cur, url: null });
    i.enforcement = [enf('E1', 2_000_000, 'EUR'), enf('E2', 999_999, 'EUR'), enf('E3', 5_000_000, 'XYZ'), enf('E4', 9_000_000, 'EUR', 'investigation')];
    i.incidents = [{ id: 'IM-1', key: 'im_cases:IM-1', country: 'DE', title: 'c', date_key: '2024-05-02', legal_status: 'regulator_decision', status_group: 'established', sector: 'health', system_type: null, url: 'https://dpa.example.org' },
      { id: 'IM-2', key: 'im_cases:IM-2', country: 'DE', title: 'c2', date_key: '2025-01-01', legal_status: 'reported_only', status_group: 'reported', sector: null, system_type: null, url: null }];
    const r = computeSignals(i, DEFAULT_CONFIG, REF);
    const ids = r.data.signals.map((s) => s.id).sort();
    expect(ids).toEqual(['SIG-ENF-MAJOR:obs_records:E1', 'SIG-INC-OUTCOME:im_cases:IM-1', 'SIG-LAW-ADOPTED:intel_records:a', 'SIG-LAW-IN-FORCE:intel_records:a']);
    for (const s of r.data.signals) {
      expect(s.record_key).toMatch(/^[a-z_]+:.+/);
      expect(SIGNAL_RULES.find((x) => x.id === s.rule)?.version).toBe(s.rule_version);
    }
    expect(r.data.not_assessed).toEqual([{ record_key: 'obs_records:E3', reason: 'no threshold for currency XYZ' }]);
    expect(r.data.signals.find((s) => s.rule === 'SIG-INC-OUTCOME')!.recent).toBe(false);   // 2024: outside the last 12 complete months
    expect(r.data.signals.find((s) => s.rule === 'SIG-LAW-IN-FORCE')!.recent).toBe(true);
    // A lower threshold (configuration) changes the result, and the result says which threshold it used.
    const r2 = computeSignals(i, { ...DEFAULT_CONFIG, enforcement_thresholds: { EUR: 500_000 } }, REF);
    expect(r2.data.signals.filter((s) => s.rule === 'SIG-ENF-MAJOR').map((s) => s.detail.threshold)).toEqual([500_000, 500_000]);
    // Same inputs in another order → identical output.
    const shuffled = { ...i, law: [...i.law].reverse(), enforcement: [...i.enforcement].reverse() };
    expect(computeSignals(shuffled, DEFAULT_CONFIG, REF)).toEqual(r);
  });

  it('early warning: indicators with windows and explicit thresholds, never predictions; too few records → not assessed', () => {
    const i = empty();
    const inc = (n: number, month: string) => Array.from({ length: n }, (_, k) => ({ id: `${month}-${k}`, key: `im_cases:${month}-${k}`, country: 'NL', title: 't', date_key: `${month}-15`, legal_status: null, status_group: null, sector: 'employment', system_type: null, url: null }));
    i.incidents = [...inc(10, '2026-03'), ...inc(4, '2025-02'), { ...inc(1, '2026-01')[0]!, date_key: '2026' }];
    const r = computeEarlyWarning(i, DEFAULT_CONFIG, REF);
    expect(r.data.windows).toEqual({ current: { from: '2025-11', to: '2026-10' }, previous: { from: '2024-11', to: '2025-10' } });
    const cases = r.data.indicators.find((x) => x.id === 'EW-INC-CASE')!;
    expect(cases).toMatchObject({ kind: 'indicator', is_prediction: false, change: 1.5, status: 'above_threshold', records_without_month: 1 });
    expect(cases.current.n).toBe(10);
    expect(cases.current.record_keys).toHaveLength(10);
    expect(cases.statement).toMatch(/not a prediction/);
    expect(r.data.indicators.find((x) => x.id === 'EW-REG-BIND')!.status).toBe('insufficient_data');
    expect(computeEarlyWarning(i, { ...DEFAULT_CONFIG, ew_change_threshold: 2 }, REF).data.indicators.find((x) => x.id === 'EW-INC-CASE')!.status).toBe('within_threshold');
    expect(addMonths('2026-01', -2)).toBe('2025-11');
    expect(monthOf('2026')).toBeNull();
  });

  it('benchmark: coding rule per component, absence of a record is never 0, values only with sufficient coverage, no rank', () => {
    const i = empty();
    i.countries = [{ code: 'NL', name: 'Netherlands', kind: 'country', region: 'Europe' }, { code: 'DE', name: 'Germany', kind: 'country', region: 'Europe' }, { code: 'EU', name: 'European Union', kind: 'supranational', region: 'Europe' }];
    i.gov_indicators = BENCHMARK_COMPONENTS.filter((k) => k.kind === 'indicator').map((k) => ({ id: k.id, name: k.label, dimension: k.dimension, value_type: k.id === 'GOV-RCP-01' ? 'count' : 'categorical', status: 'approved' }));
    const o = (id: number, ind: string, j: string, status: string, code: string | null, num: number | null = null, period = '2026') => ({ id: String(id), indicator_id: ind, jurisdiction: j, period, value_status: status, value_code: code, value_number: num });
    i.gov_observations = [o(1, 'GOV-LEG-01', 'NL', 'value', 'no', null, '2025'), o(2, 'GOV-LEG-01', 'NL', 'value', 'yes'), o(3, 'GOV-LEG-02', 'NL', 'no_evidence_found', null), o(4, 'GOV-LEG-03', 'NL', 'value', 'no'),
      o(5, 'GOV-RCP-01', 'NL', 'value', null, 0), o(6, 'GOV-STD-02', 'DE', 'value', 'observing')];
    i.law = [law({ id: 'eu', country: 'EU', subtype: 'regulation' })];
    const b = computeBenchmark(i, DEFAULT_CONFIG);
    const nl = b.data.jurisdictions.find((x) => x.code === 'NL')!.dimensions.regulatory_development as any;
    // GOV-LEG-01 latest period = yes (1); GOV-LEG-02 no evidence = no value; GOV-LEG-03 no = 0; LS-BINDING-IN-FORCE via the EU = 1; LS-STRATEGY no record = no value
    expect(nl).toMatchObject({ components: 5, components_with_value: 3, coverage: 0.6, sufficient: true, value: 0.667 });
    expect(nl.values['LS-BINDING-IN-FORCE']).toEqual({ value: 1, evidence: ['intel_records:eu'] });
    expect(nl.values['LS-STRATEGY']).toBeUndefined();
    expect((b.data.jurisdictions.find((x) => x.code === 'NL')!.dimensions.institutional_capacity as any).values['GOV-RCP-01'].value).toBe(0);
    const de = b.data.jurisdictions.find((x) => x.code === 'DE')!.dimensions as any;
    expect(de.international_cooperation).toMatchObject({ value: 0.5, coverage: 1 });
    expect(de.regulatory_development).toMatchObject({ components_with_value: 1, coverage: 0.2, sufficient: false, value: null });
    expect(JSON.stringify(b)).not.toMatch(/"rank"/);
    // The ordering exists only as a function behind the switch; ties share a rank.
    const rk = benchmarkRanking(b.data, { ...DEFAULT_CONFIG, benchmark_min_dimensions: 1 });
    expect(rk.map((x) => [x.code, x.rank])).toEqual([['NL', 1], ['DE', 2]]);
  });

  it('effectiveness: descriptive two-by-two tables, never a causal claim', () => {
    const i = empty();
    i.countries = ['NL', 'DE', 'FR', 'JP'].map((code) => ({ code, name: code, kind: 'country', region: null }));
    i.law = [law({ id: 'nl' }), law({ id: 'de', country: 'DE', status: 'drafted', subtype: 'bill' }), law({ id: 'fr', country: 'FR', binding: false, kind: 'policy' })];
    i.enforcement = [{ id: 'E', key: 'obs_records:E', country: 'NL', title: 'e', procedural_status: 'final_decision', decided_on: null, date_key: null, sanction_type: null, sanction_amount: null, sanction_currency: null, url: null }];
    const r = computeEffectiveness(i);
    const rel = r.data.relations.find((x) => x.id === 'REL-LAW-ENF')!;
    expect(r.data.population).toBe(3);   // JP has no Law & Standards record: not analysed
    expect(rel).toMatchObject({ causal_claim: false, kind: 'descriptive association', exposed: { jurisdictions: 1, with_outcome: 1, codes: ['NL'] }, not_exposed: { jurisdictions: 2, with_outcome: 0 }, difference_in_shares: 1 });
  });

  it('policy–technology gap: evidence on both sides, status by written rules', () => {
    const i = empty();
    i.countries = [{ code: 'NL', name: 'Netherlands', kind: 'country', region: null }, { code: 'DE', name: 'Germany', kind: 'country', region: null }];
    i.register = ['1', '2', '3', '4', '5', '6'].map((id) => ({ id: `AR-${id}`, jurisdiction: Number(id) <= 3 ? 'NL' : 'DE', kind: 'official_register', start_date: null }));
    i.tech_edges = i.register.map((r) => ({ id: r.id, technology: 'Generative AI' }));
    i.law = [law({ id: 'nl', text: 'rules for generative ai systems' })];
    const r = computeGap(i, DEFAULT_CONFIG);
    expect(r.data.rows.map((x: any) => [x.jurisdiction, x.topic, x.status])).toEqual([['DE', 'generative_ai', 'no_instrument_recorded'], ['NL', 'generative_ai', 'topic_binding_recorded']]);
    const nl = r.data.rows.find((x: any) => x.jurisdiction === 'NL');
    expect(nl.technology.register_entries.record_keys).toEqual(['algo_systems:AR-1', 'algo_systems:AR-2', 'algo_systems:AR-3']);
    expect(nl.regulation.topic_binding_in_force.record_keys).toEqual(['intel_records:nl']);
  });

  it('every output of an empty database computes (no data is not an error)', () => {
    for (const id of OUTPUTS) expect(() => computeOutput(id, empty(), DEFAULT_CONFIG, REF)).not.toThrow();
  });
});

async function seed(ctx: Ctx) {
  const db = ctx.db;
  for (const [code, name, kind] of [['NL', 'Netherlands', 'country'], ['DE', 'Germany', 'country'], ['EU', 'European Union', 'supranational']])
    await db.query(`INSERT INTO countries (code, name, region, subregion, kind) VALUES ($1,$2,'Europe','Western Europe',$3) ON CONFLICT (code) DO NOTHING`, [code, name, kind]);
  const admin = (await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ('seed-an@staff.test','Seed Person','admin','x',false) RETURNING id`)).rows[0]!.id;
  await db.query(`INSERT INTO intel_records (kind, subtype, country, title, summary, state, published_at, status, binding, adopted_on, in_force_on, official_url, evidence_grade)
    VALUES ('legal','law','NL','Sample act on generative AI (NL)','Rules for generative AI systems.','published', now(),'in_force', true,'2026-03-10','2026-06-01','https://wetten.example.org/act-1','A'),
           ('legal','law','DE','Unpublished draft act (DE)','Generative AI rules.','awaiting_verification', NULL,'adopted', true,'2026-04-01', NULL,'https://law.example.org/de','E')`);
  await db.query(`INSERT INTO im_cases (id, key, title, country, state, legal_status, date_key, system_type, evidence_grade) VALUES
    ('IM-AN0001','an1','Chatbot decision by a regulator (NL)','NL','in_review','regulator_decision','2026-05-02','generative_ai','A'),
    ('IM-AN0002','an2','Unpublished case (DE)','DE','in_review','final_court_ruling','2026-05-03','generative_ai','A')`);
  await db.query(`UPDATE im_cases SET state = 'published', published_at = now(), first_published_at = now(), published_by = 'Test' WHERE id = 'IM-AN0001'`);
  for (const [id, state, amount] of [['EN-0000AA01', 'published', 2_000_000], ['EN-0000AA02', 'in_review', 90_000_000]] as const) {
    await db.query(`INSERT INTO obs_records (id, dataset, record_type, key, title, country, year, date_key, state, origin, created_by, created_by_kind, approved_by_staff, published_by_staff, approved_at, published_at, first_published_at)
      VALUES ($1,'enforcement','enf_actions',$1,$1,'NL',2026,'2026-04-01',$2,'manual','Test','person',$3,$3,now(),now(),now())`, [id, state, admin]);
    await db.query(`INSERT INTO enf_actions (id, procedural_status, decided_on, sanction_type, sanction_amount, sanction_currency) VALUES ($1,'final_decision','2026-04-01','fine',$2,'EUR')`, [id, amount]);
    await db.query(`INSERT INTO obs_sources (record_id, position, url, quote, supports, source_type, role, added_by) VALUES ($1,0,'https://dpa.example.org/d','q','The decision','official_decision','establishes_status','Test')`, [id]);
  }
  await db.query(`INSERT INTO algo_snapshots (id, kind, data_as_of) VALUES ('s1','baseline', now())`);
  await db.query(`INSERT INTO algo_sources (id, name, kind, url, ingested, refresh_mode) VALUES ('nl-a','Sample register A','official_register','https://a.example.org',true,'automatic')`);
  for (const id of ['AR-A1', 'AR-A2', 'AR-A3'])
    await db.query(`INSERT INTO algo_systems (id, kind, source_id, source_record_id, entry_url, retrieved_at, jurisdiction, level, public_body, name_original, first_seen, last_seen, technology, technology_basis, start_date)
      VALUES ($1,'official_register','nl-a',$1,$2, now(),'NL','local','Gemeente Voorbeeld',$1,'s1','s1','generative_ai','source_field','2026-02-01')`, [id, `https://a.example.org/e#${id}`]);
  await runKnowledgeSync(db, 'test', { duplicates: false });
  return { admin };
}

describe('Analysis engine: published records only, cached by content hash, served with provenance', () => {
  it('reproducible: the second refresh recomputes nothing; a change recomputes only the outputs that read it; drafts never count', async () => {
    const ctx = await setup();
    await seed(ctx);
    const r1 = await refreshAnalysis(ctx.db, { by: 'test', ref: REF });
    expect(Object.values(r1.outputs).every((o) => o.recomputed)).toBe(true);
    const r2 = await refreshAnalysis(ctx.db, { by: 'test', ref: REF });
    expect(Object.values(r2.outputs).some((o) => o.recomputed)).toBe(false);
    for (const id of OUTPUTS) expect(r2.outputs[id]!.input_hash).toBe(r1.outputs[id]!.input_hash);
    // Unpublished records never reach any output.
    const all = JSON.stringify((await ctx.db.query(`SELECT result FROM an_computations`)).rows);
    for (const hidden of ['IM-AN0002', 'EN-0000AA02', 'Unpublished draft act']) expect(all).not.toContain(hidden);
    const sig = (await latestOutput(ctx.db, 'signals'))!;
    expect(sig.result.signals.map((s: any) => s.id).sort()).toEqual(['SIG-ENF-MAJOR:obs_records:EN-0000AA01', 'SIG-INC-OUTCOME:im_cases:IM-AN0001', 'SIG-LAW-ADOPTED:' + sig.result.signals.find((s: any) => s.rule === 'SIG-LAW-ADOPTED').record_key,
      'SIG-LAW-IN-FORCE:' + sig.result.signals.find((s: any) => s.rule === 'SIG-LAW-IN-FORCE').record_key].sort());
    const gap = (await latestOutput(ctx.db, 'policy_tech_gap'))!;
    expect(gap.result.rows.find((x: any) => x.jurisdiction === 'NL' && x.topic === 'generative_ai')).toMatchObject({ status: 'topic_binding_recorded', technology: { register_entries: { n: 3 }, incidents: { n: 1 } } });
    // Publishing the DE case changes the incident inputs: every output reading incidents recomputes (since timelines@2 the timeline reads them too).
    await ctx.db.query(`UPDATE im_cases SET state = 'published', published_at = now(), first_published_at = now(), published_by = 'Test' WHERE id = 'IM-AN0002'`);
    const r3 = await refreshAnalysis(ctx.db, { by: 'test', ref: REF });
    expect(r3.outputs.signals!.recomputed).toBe(true);
    expect(r3.outputs.comparison!.recomputed).toBe(true);
    expect(r3.outputs.timelines!.recomputed).toBe(true);
    expect((await latestOutput(ctx.db, 'signals'))!.result.signals.some((s: any) => s.record_key === 'im_cases:IM-AN0002')).toBe(true);
    // A new reference month moves the windows of the time-relative outputs only.
    const r4 = await refreshAnalysis(ctx.db, { by: 'test', ref: '2026-12' });
    expect(r4.outputs.early_warning!.recomputed).toBe(true);
    expect(r4.outputs.benchmark!.recomputed).toBe(false);
  });

  it('public API: every answer carries the query version, input hash and coverage; no rank anywhere; signals have a source', async () => {
    const ctx = await setup();
    await seed(ctx);
    const meta = await j(await ctx.call('GET', '/v1/analysis/meta'));
    expect(meta.status).toBe(200);
    expect(meta.body).toMatchObject({ wording: 'draft', ranking_published: false });
    // Early warning, benchmark, effectiveness and the gap are switched off by default (owner, 1 Dec 2026): 404 until the owner publishes them.
    for (const p of ['early-warning', 'benchmark', 'effectiveness', 'policy-technology-gap']) expect((await ctx.call('GET', `/v1/analysis/${p}`)).status, p).toBe(404);
    const owner = await staffCaller(ctx, 'super_admin', 'The Owner');
    for (const f of ['early_warning', 'benchmark', 'effectiveness', 'policy_tech_gap']) expect((await owner('PUT', `/analysis/features/${f}`, { on: true })).status).toBe(200);
    for (const p of ['signals', 'early-warning', 'benchmark', 'effectiveness', 'policy-technology-gap', 'comparison?j=NL', 'timelines', 'trends']) {
      const r = await j(await ctx.call('GET', `/v1/analysis/${p}`));
      expect(r.status, p).toBe(200);
      expect(r.body.query_version, p).toMatch(/^[a-z_]+@\d+$/);
      expect(r.body.input_hash, p).toMatch(/^sha256:[0-9a-f]{64}$/);
      expect(r.body.coverage, p).toBeTruthy();
      expect(r.body.methodology_status, p).toMatch(/draft/);
      expect(JSON.stringify(r.body), p).not.toMatch(/"rank"\s*:/);
    }
    const s = await j(await ctx.call('GET', '/v1/analysis/signals?jurisdiction=NL&since=2026-01'));
    expect(s.body.total).toBeGreaterThan(0);
    for (const x of s.body.items) { expect(x.record_key).toBeTruthy(); expect(x.rule).toMatch(/^SIG-/); expect(x.rule_version).toBe(1); expect(x.href).toMatch(/^\//); }
    expect((await j(await ctx.call('GET', '/v1/analysis/signals?since=yesterday'))).status).toBe(400);
    const ew = await j(await ctx.call('GET', '/v1/analysis/early-warning'));
    expect(ew.body.indicators.every((x: any) => x.kind === 'indicator' && x.is_prediction === false)).toBe(true);
    const eff = await j(await ctx.call('GET', '/v1/analysis/effectiveness'));
    expect(eff.body.correlation_not_causation).toMatch(/Correlation, not causation/);
    const cmp = await j(await ctx.call('GET', '/v1/analysis/comparison?jurisdictions=NL,DE'));
    expect(cmp.body.jurisdictions.map((x: any) => x.code)).toEqual(['NL', 'DE']);
    expect((await j(await ctx.call('GET', '/v1/analysis/comparison'))).status).toBe(400);
    expect((await j(await ctx.call('GET', '/v1/analysis/benchmark/ranking'))).body).toMatchObject({ published: false, ranking: null });
    const m = await j(await ctx.call('GET', '/v1/analysis/methodology'));
    expect(m.body.markdown).toBe(methodologyDocument());
  });

  it('admin: figures for the sources area; recompute and settings for administrators; ranking only after the owner approves the methodology', async () => {
    const ctx = await setup();
    await seed(ctx);
    const analyst = await staffCaller(ctx, 'analyst'), admin = await staffCaller(ctx, 'admin'), owner = await staffCaller(ctx, 'super_admin', 'The Owner');
    const sum = await j(await analyst('GET', '/analysis/summary'));
    expect(sum.status).toBe(200);
    expect(sum.body).toMatchObject({ switches: { benchmark_ranking: false }, can_recompute: false, can_approve: false, ai_task: { task: 'analysis.summary', enabled: false, mode: 'B' } });
    expect(sum.body.methodology.every((x: any) => x.status === 'draft' && x.version === 1)).toBe(true);
    expect((await analyst('POST', '/analysis/recompute', {})).status).toBe(403);
    const rc = await j(await admin('POST', '/analysis/recompute', {}));
    expect(rc.status).toBe(200);
    expect(Object.keys(rc.body.outputs)).toEqual([...OUTPUTS]);
    expect((await j(await admin('PUT', '/analysis/config', { benchmark_min_coverage: 5 }))).status).toBe(400);
    expect((await j(await admin('PUT', '/analysis/config', { benchmark_min_coverage: 0.25, enforcement_thresholds: { EUR: 3_000_000 } }))).body.config).toMatchObject({ benchmark_min_coverage: 0.25, enforcement_thresholds: { EUR: 3_000_000, USD: 1_000_000 } });
    // The new threshold drops the EUR 2 million decision at the next refresh (configuration is part of the input hash).
    const rc2 = await j(await admin('POST', '/analysis/recompute', {}));
    expect(rc2.body.outputs.signals.recomputed).toBe(true);
    expect((await latestOutput(ctx.db, 'signals'))!.result.signals.some((s: any) => s.rule === 'SIG-ENF-MAJOR')).toBe(false);
    // Switches: Super Administrator only, and the ranking needs the approved benchmark methodology.
    expect((await admin('PUT', '/analysis/switches/benchmark_ranking', { on: true })).status).toBe(403);
    const refused = await j(await owner('PUT', '/analysis/switches/benchmark_ranking', { on: true }));
    expect(refused).toMatchObject({ status: 409, body: { error: 'methodology_not_approved' } });
    expect((await admin('POST', '/analysis/methodology/benchmark/1/approve', { note: 'ok' })).status).toBe(403);
    expect((await owner('POST', '/analysis/methodology/benchmark/1/approve', { note: ' ' })).status).toBe(400);
    expect((await j(await owner('POST', '/analysis/methodology/benchmark/1/approve', { note: 'Approved after reading the draft.' }))).body.methodology.find((x: any) => x.part === 'benchmark')).toMatchObject({ status: 'approved', approved_by: 'The Owner' });
    await expect(ctx.db.query(`UPDATE an_methodologies SET status = 'approved' WHERE part = 'signals'`)).rejects.toThrow(/an_methodology_approved_by_a_person/);
    expect((await j(await owner('PUT', '/analysis/switches/benchmark_ranking', { on: true }))).body).toMatchObject({ switches: { benchmark_ranking: true }, ranking_published: true });
    // The benchmark is also a public feature the owner must switch on (off by default).
    expect((await ctx.call('GET', '/v1/analysis/benchmark/ranking')).status).toBe(404);
    await owner('PUT', '/analysis/features/benchmark', { on: true });
    const pub = await j(await ctx.call('GET', '/v1/analysis/benchmark/ranking'));
    expect(pub.body).toMatchObject({ published: true });
    expect(Array.isArray(pub.body.ranking)).toBe(true);
    // The benchmark endpoint itself still never ranks.
    expect(JSON.stringify((await j(await ctx.call('GET', '/v1/analysis/benchmark'))).body)).not.toMatch(/"rank"\s*:/);
    const log = (await ctx.db.query<{ action: string }>(`SELECT action FROM admin_audit ORDER BY id`)).rows.map((r) => r.action).join('\n');
    expect(log).toMatch(/approved the analysis methodology benchmark v1/);
    expect(log).toMatch(/switched the analysis switch benchmark_ranking on/);
  });

  it('the monthly-cycle job is registered (mode B stage, no AI) and the AI summary task is registered switched off', async () => {
    const ctx = await setup();
    expect(ANALYSIS_REFRESH.type).toBe('analysis_refresh');
    expect(ANALYSIS_REFRESH.class).toBe('A');
    const q = await ANALYSIS_REFRESH.enqueue(ctx.db, { month: REF });
    expect(q.created).toBe(true);
    expect((await ANALYSIS_REFRESH.enqueue(ctx.db, { month: REF })).created).toBe(false);   // one per month
    expect((await ctx.db.query<any>(`SELECT enabled, mode, pillar, workflow FROM ai_tasks WHERE task = 'analysis.summary'`)).rows[0]).toEqual({ enabled: false, mode: 'B', pillar: '4', workflow: 'monthly_update' });
  });

  it('the methodology document for the owner is the generator\'s text, unchanged', () => {
    const doc = fs.readFileSync(new URL('../../docs/ANALYSIS-METHODOLOGY.md', import.meta.url), 'utf8');
    expect(doc).toBe(methodologyDocument());
    expect(doc).toMatch(/DRAFT/);
    expect(doc).toMatch(/Correlation, not causation/);
    expect(doc).toMatch(/never a prediction/);
  });
});
