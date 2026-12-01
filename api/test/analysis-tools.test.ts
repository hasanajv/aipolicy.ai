// Research & Analysis tools (owner decisions of 1 Dec 2026): CORRECTNESS of "Compare jurisdictions", the timeline, the
// trend series and the signals — the owner's main ask ("they have to be tested … and produce the right results").
//
// Part 1: pure functions with hand-computed fixtures (every expected number is worked out by hand in the comments).
// Part 2: on a database: published records only, and every number equals the database's own list for the same filter
// (the same check scripts/analysis-reconcile.mts runs on a copy of the real data), feature switches, CSV export.
import { describe, it, expect } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { computeComparison, computeTimelines, computeTrends, selectTimeline, selectTrends, hrefOf } from '../src/modules/analysis/tools.js';
import { computeSignals } from '../src/modules/analysis/compute.js';
import { COMPARE_ROWS, DEFAULT_CONFIG, NO_RECORD, TREND_SERIES } from '../src/modules/analysis/definitions.js';
import type { Inputs, LawRow } from '../src/modules/analysis/inputs.js';
import { runKnowledgeSync } from '../src/jobs/knowledge-sync.js';

const REF = '2026-11';
const empty = (): Inputs => ({ law: [], institutions: [], enforcement: [], incidents: [], register: [], tech_edges: [], obs: [], models: [], gov_observations: [], gov_indicators: [], countries: [], developments: [], groups: [], publications: [] });
const C = (code: string, name = code, kind = 'country', region = 'Europe') => ({ code, name, kind, region });
const law = (o: Partial<LawRow> & { id: string }): LawRow => ({ key: `intel_records:${o.id}`, kind: 'legal', subtype: 'law', status: 'in_force', binding: true, country: 'NL', title: `Act ${o.id}`, text: '', fulltext: `Act ${o.id}`,
  adopted_on: null, in_force_on: null, introduced_on: null, published_on: null, url: `https://law.example.org/${o.id}`, in_force_recorded: o.in_force_on ?? null, ...o });
const inc = (id: string, country: string, o: Partial<Inputs['incidents'][number]> = {}) => ({ id, key: `im_cases:${id}`, country, title: `Case ${id}`, date_key: null, legal_status: null, status_group: null, sector: null, system_type: null, url: null, other_countries: [], year: null, ...o });
const enf = (id: string, country: string, status: string, o: Partial<Inputs['enforcement'][number]> = {}) => ({ id, key: `obs_records:${id}`, country, title: `Action ${id}`, procedural_status: status, decided_on: null, date_key: null,
  sanction_type: null, sanction_amount: null, sanction_currency: null, url: null, other_countries: [], year: null, ...o });
const obs = (id: string, dataset: string, country: string, o: Partial<Inputs['obs'][number]> = {}) => ({ id, key: `obs_records:${id}`, dataset, country, title: `${dataset} ${id}`, date: null, other_countries: [], year: null, url: null, ...o });
const dev = (id: string, o: Partial<Inputs['developments'][number]> = {}) => ({ id, key: `obs_records:${id}`, observatory: 'ai-geopolitics', kind: 'strategy_or_investment', country: 'NL', other_countries: [], title: `Development ${id}`,
  event_date: '2026-05-04', actors: [], source_url: `https://gov.example.org/${id}`, source_publisher: 'Government', evidence_status: 'official_record', ...o });
const cellsOf = (r: ReturnType<typeof computeComparison>, code: string) => r.data.jurisdictions.find((j) => j.code === code)!.cells;

describe('Compare jurisdictions: each count is the database list with the same filter (hand-computed fixtures)', () => {
  const fixture = () => {
    const i = empty();
    i.countries = [C('NL', 'Netherlands'), C('DE', 'Germany'), C('EU', 'European Union', 'supranational'), C('US', 'United States', 'country', 'Americas'), C('CH', 'Switzerland')];
    i.law = [
      // NL: in force ×2 (in_force, amended), adopted ×1 (published), draft ×2 (drafted, introduced), repealed ×1 (in no row), policy ×2 (strategy adopted + guideline)
      law({ id: 'n1', status: 'in_force', in_force_on: '2025-01-01', adopted_on: '2024-06-01' }),
      law({ id: 'n2', status: 'amended', in_force_on: '2026-03-01' }),
      law({ id: 'n3', status: 'published', adopted_on: '2026-02-02' }),
      law({ id: 'n4', status: 'drafted', introduced_on: '2026-04-01', subtype: 'bill' }),
      law({ id: 'n5', status: 'introduced', subtype: 'bill' }),
      law({ id: 'n6', status: 'repealed' }),
      law({ id: 'n7', kind: 'policy', subtype: 'national_ai_strategy', status: 'adopted', adopted_on: '2019-10-08' }),
      law({ id: 'n8', kind: 'policy', subtype: 'guideline', status: 'adopted' }),
      // EU: two applying instruments, one adopted only
      law({ id: 'e1', country: 'EU', status: 'in_force', in_force_on: '2024-08-01', title: 'EU AI Act' }),
      law({ id: 'e2', country: 'EU', status: 'partially_applicable', in_force_on: '2025-02-02' }),
      law({ id: 'e3', country: 'EU', status: 'adopted' }),
      // US: export-control rule (AI Geopolitics keyword rules), a national strategy in preparation (not adopted → 0)
      law({ id: 'u1', country: 'US', title: 'Export controls on advanced computing items', fulltext: 'Export controls on advanced computing items and the entity list', status: 'in_force' }),
      law({ id: 'u2', country: 'US', kind: 'policy', subtype: 'national_ai_strategy', status: 'in_preparation' }),
      law({ id: 'u3', country: 'US', title: 'Potato chips labelling act', fulltext: 'Potato chips labelling act', status: 'in_force' }),   // "chips" in lower case is not the CHIPS keyword
    ];
    i.institutions = [{ id: '1', key: 'intel_institutions:1', country: 'NL', name: 'Autoriteit Persoonsgegevens', established_on: '2016', type: 'data_protection_authority', url: 'https://ap.example.nl' }];
    i.enforcement = [enf('EN1', 'NL', 'final_decision', { decided_on: '2025-03-01' }), enf('EN2', 'NL', 'investigation', { date_key: '2026-01-01' }),
      enf('EN3', 'DE', 'settled', { other_countries: ['NL'], decided_on: '2026-05-01', sanction_amount: 3_000_000, sanction_currency: 'eur' })];
    // NL incidents: 2 own + 1 with NL among other countries = 3; with an outcome: 1 (regulator_decision) + DE's court ruling naming NL = 2
    i.incidents = [inc('I1', 'NL', { legal_status: 'regulator_decision', date_key: '2024-02-01' }), inc('I2', 'NL', { legal_status: 'reported_only' }),
      inc('I3', 'DE', { other_countries: ['NL', 'FR'], legal_status: 'final_court_ruling', date_key: '2025-07-07' })];
    i.register = [{ id: 'A1', jurisdiction: 'NL', kind: 'official_register', start_date: null }, { id: 'A2', jurisdiction: 'NL', kind: 'official_register', start_date: null },
      { id: 'A3', jurisdiction: 'NL', kind: 'disclosure', start_date: null }, { id: 'A4', jurisdiction: 'DE', kind: 'inventory', start_date: null }];
    i.obs = [obs('IA1', 'impact-assessments', 'NL'), obs('IA2', 'impact-assessments', 'DE', { other_countries: ['NL'] }), obs('EV1', 'evaluations', 'US'),
      ...Array.from({ length: 7 }, (_, k) => obs(`ST${k}`, 'standards-implementation', 'NL', { date: k === 3 ? null : `2026-0${k + 1}-01` }))];
    i.gov_indicators = [{ id: 'GOV-LEG-01', name: 'AI-specific law adopted', dimension: 'leg', value_type: 'categorical', status: 'approved' },
      { id: 'GOV-X', name: 'Draft indicator', dimension: 'leg', value_type: 'categorical', status: 'draft' }];
    const g = (id: string, ind: string, period: string, code: string | null, status = 'value') => ({ id, indicator_id: ind, jurisdiction: 'NL', period, value_status: status, value_code: code, value_number: null, source_url: `https://src.example.org/${id}` });
    i.gov_observations = [g('1', 'GOV-LEG-01', '2025', 'no'), g('2', 'GOV-LEG-01', '2026', 'yes'), g('3', 'GOV-X', '2026', 'yes'), g('4', 'GOV-LEG-01', '2027', null, 'no_evidence_found')];
    i.developments = [dev('OD-1'), dev('OD-2', { country: null, other_countries: ['NL', 'DE'], observatory: 'frontier-ai', kind: 'compute_infrastructure' })];
    i.groups = [{ code: 'eu', name: 'European Union', kind: 'region', members: ['DE', 'NL'] }];
    return i;
  };

  it('law rows use the explorer\'s status groups; an EU instrument is the EU\'s and shown apart for a member state', () => {
    const r = computeComparison(fixture());
    const nl = cellsOf(r, 'NL');
    expect([nl.law_applies!.n, nl.law_adopted!.n, nl.law_pipeline!.n, nl.strategy!.n, nl.policies!.n]).toEqual([2, 1, 2, 1, 2]);
    expect(nl.law_via_eu!.n).toBe(2);   // e1, e2 apply; e3 only adopted
    expect(nl.law_via_eu!.items.map((x) => x.key)).toEqual(['intel_records:e2', 'intel_records:e1']);   // newest first
    expect(cellsOf(r, 'EU').law_applies!.n).toBe(2);
    expect(cellsOf(r, 'EU').law_via_eu).toBeNull();    // the EU itself: not applicable
    expect(cellsOf(r, 'US').law_via_eu).toBeNull();    // not a member state
    expect(cellsOf(r, 'CH').law_via_eu).toBeNull();
    expect(cellsOf(r, 'US').strategy!.n).toBe(0);       // in preparation is not adopted
    // Links: the database's own list with the same filter.
    expect(nl.law_applies!.href).toBe('/intelligence-hub/regulations/?country=NL&status=in_force,partially_applicable,fully_applicable,amended');
    expect(nl.law_applies!.items[0]).toMatchObject({ key: 'intel_records:n2', href: '/intelligence-hub/record/?id=n2', source_url: 'https://law.example.org/n2', date: '2026-03-01', note: 'Amended' });
  });

  it('scaffold databases and the Incident Map count a record for its country AND its other countries', () => {
    const r = computeComparison(fixture());
    const nl = cellsOf(r, 'NL'), de = cellsOf(r, 'DE');
    expect([nl.incidents!.n, nl.incident_outcomes!.n, de.incidents!.n, cellsOf(r, 'US').incidents!.n]).toEqual([3, 2, 1, 0]);
    expect([nl.enforcement!.n, nl.enforcement_decisions!.n, de.enforcement_decisions!.n]).toEqual([3, 2, 1]);
    expect(nl.enforcement_decisions!.items[0]).toMatchObject({ key: 'obs_records:EN3', date: '2026-05-01', href: '/enforcement/record/?id=EN3', note: 'Settled · EUR 3,000,000' });
    expect([nl.impact_assessments!.n, de.impact_assessments!.n]).toEqual([2, 1]);
    expect([nl.register_official!.n, nl.register_all!.n, de.register_official!.n, de.register_all!.n]).toEqual([2, 3, 0, 1]);
  });

  it('a cell shows at most five records, newest first, undated last, and says how many more', () => {
    const st = cellsOf(computeComparison(fixture()), 'NL').standards!;
    expect(st.n).toBe(7);
    expect(st.items).toHaveLength(3);   // the oversight rows show three
    expect(st.more).toBe(4);
    expect(st.items.map((x) => x.date)).toEqual(['2026-07-01', '2026-06-01', '2026-05-01']);
    const all = cellsOf(computeComparison(fixture()), 'NL').law_pipeline!;
    expect(all.items.map((x) => x.key)).toEqual(['intel_records:n4', 'intel_records:n5']);   // dated first, the undated bill last
  });

  it('federal and state laws apart (comparison@4): the split adds up to the count; a state law names its state; no split without one', () => {
    const i = empty();
    i.countries = [C('US', 'United States', 'country', 'Americas'), C('NL', 'Netherlands')];
    i.law = [law({ id: 'f1', country: 'US' }), law({ id: 's1', country: 'US', subnational: 'California' }), law({ id: 's2', country: 'US', subnational: '' }), law({ id: 'n1' })];
    const us = cellsOf(computeComparison(i), 'US').law_applies!;
    expect(us.n).toBe(3);
    expect(us.split).toEqual({ national: 1, subnational: 2 });
    expect(us.items.find((x) => x.key === 'intel_records:s1')!.note).toBe('In force · California');
    expect(us.items.find((x) => x.key === 'intel_records:s2')!.note).toBe('In force');      // no unit named: nothing is added
    expect(cellsOf(computeComparison(i), 'NL').law_applies!.split).toBeUndefined();
  });

  it('no record: a zero, the database link, and the standing sentence; never a gap filled by guesswork', () => {
    const us = cellsOf(computeComparison(fixture()), 'US');
    expect(us.accountability).toMatchObject({ n: 0, items: [], more: 0, href: '/accountability/?country=US' });
    expect(NO_RECORD).toBe('No published record (absence of records is not absence of activity)');
  });

  it('governance: the latest period with a value of each APPROVED indicator', () => {
    const gv = cellsOf(computeComparison(fixture()), 'NL').governance!;
    expect(gv.n).toBe(1);
    expect(gv.items[0]).toMatchObject({ title: 'AI-specific law adopted', date: '2026', note: 'Yes', source_url: 'https://src.example.org/2' });
  });

  it('observatory facts: export-control records by the AI Geopolitics keyword rules, and published developments with their source', () => {
    const r = computeComparison(fixture());
    const us = cellsOf(r, 'US').geo_export_controls!;
    expect(us.n).toBe(1);   // u1 only: "chips" in lower case is not the CHIPS keyword
    expect(us.items[0]!.note).toMatch(/Matched: .*export controls/);
    const nl = cellsOf(r, 'NL').obs_developments!, de = cellsOf(r, 'DE').obs_developments!;
    expect([nl.n, de.n]).toEqual([2, 1]);
    expect(nl.items.find((x) => x.key === 'obs_records:OD-2')).toMatchObject({ href: '/observatories/frontier-ai/', source_url: 'https://gov.example.org/OD-2', note: 'Frontier AI & Models · Compute and infrastructure · Government' });
    expect(r.coverage.observatory_developments).toBe(2);
  });

  it('every row of the definitions is present for every jurisdiction (null only for "via the EU" outside the member states)', () => {
    const r = computeComparison(fixture());
    for (const j of r.data.jurisdictions) for (const row of COMPARE_ROWS) {
      if (row.euOnly && !j.eu_member) expect(j.cells[row.id]).toBeNull();
      else expect(j.cells[row.id], `${j.code} ${row.id}`).toMatchObject({ n: expect.any(Number) });
    }
    expect(r.data.jurisdictions.find((j) => j.code === 'NL')!.groups).toEqual(['eu']);
    expect(r.data.jurisdictions.find((j) => j.code === 'CH')!.has_records).toBe(false);
    // Deterministic: another order of the same inputs gives the same result.
    const i = fixture(); i.law.reverse(); i.incidents.reverse(); i.obs.reverse();
    expect(computeComparison(i)).toEqual(r);
  });
});

describe('Timeline: dated events of every database, de-duplicated, undated counted apart', () => {
  const fixture = () => {
    const i = empty();
    i.law = [
      law({ id: 'same', adopted_on: '2024-07-12', in_force_on: '2024-07-12' }),                 // one event, "adopted and in force"
      law({ id: 'two', adopted_on: '2024-06-13', in_force_on: '2024-08-01', country: 'EU' }),   // two events
      law({ id: 'bill', status: 'drafted', introduced_on: '2025-03' }),                         // introduced, month precision
      law({ id: 'year', adopted_on: '2024' }),                                                  // year precision
      law({ id: 'none' }),                                                                      // undated
    ];
    i.incidents = [inc('I1', 'DE', { other_countries: ['NL'], date_key: '2024-05-01', legal_status: 'regulator_decision' }), inc('I2', 'FR', {})];
    i.developments = [dev('OD-9', { event_date: '2026-01-15', country: 'US' })];
    return i;
  };
  it('one event per record, kind and date; same-day adoption and entry into force are one event', () => {
    const t = computeTimelines(fixture());
    expect(t.data.events.map((e) => `${e.type}:${e.key.split(':')[1]}:${e.date}`)).toEqual([
      'development:OD-9:2026-01-15', 'law_introduced:bill:2025-03', 'law_in_force:two:2024-08-01', 'law_adopted_in_force:same:2024-07-12', 'law_adopted:two:2024-06-13',
      'incident:I1:2024-05-01', 'law_adopted:year:2024']);   // a year-only date after the dated events of its year
    expect(t.data.undated).toEqual([{ type: 'incident', jurisdictions: ['FR'], key: 'im_cases:I2' }, { type: 'law_adopted', jurisdictions: ['NL'], key: 'intel_records:none' }]);
    expect(t.data.events.find((e) => e.type === 'incident')!).toMatchObject({ jurisdictions: ['DE', 'NL'], detail: 'Outcome: Regulator decision', href: '/registry/incident-map/case/?id=I1' });
    expect(t.data.events.find((e) => e.type === 'development')!).toMatchObject({ href: '/observatories/ai-geopolitics/', source_url: 'https://gov.example.org/OD-9' });
    expect(t.coverage).toMatchObject({ events: 7, undated: 2, year_precision_only: 1 });
  });
  it('selection: jurisdiction (other countries included), EU instruments for a member state marked as such, kinds, years, words', () => {
    const d = computeTimelines(fixture()).data;
    const nl = selectTimeline(d, { jurisdictions: ['NL'] });
    expect(nl.events.map((e) => e.key)).toEqual(['intel_records:bill', 'intel_records:same', 'im_cases:I1', 'intel_records:year']);
    expect(nl.undated).toEqual({ law_adopted: 1 });
    const nlEu = selectTimeline(d, { jurisdictions: ['NL'], viaEu: true });
    expect(nlEu.events.filter((e: any) => e.via_eu).map((e) => e.type)).toEqual(['law_in_force', 'law_adopted']);
    expect(selectTimeline(d, { jurisdictions: ['US'], viaEu: true }).events.some((e: any) => e.via_eu)).toBe(false);   // not a member state
    // Kinds: asking for "adopted" also finds the combined same-day event.
    expect(selectTimeline(d, { types: ['law_adopted'] }).events.map((e) => e.key.split(':')[1])).toEqual(['same', 'two', 'year']);
    expect(selectTimeline(d, { from: 2025, to: 2025 }).events.map((e) => e.type)).toEqual(['law_introduced']);
    expect(selectTimeline(d, { q: 'case' }).events.map((e) => e.key)).toEqual(['im_cases:I1']);
    // The year histogram follows the same selection (2024 for NL: same + I1 + year; groups law / incidents).
    expect(nl.years).toEqual({ 2024: { law: 2, incidents: 1 }, 2025: { law: 1 } });
  });
});

describe('Trends: records per year by the database\'s own year; current year partial; undated and later records apart', () => {
  const fixture = () => {
    const i = empty();
    i.law = [law({ id: 'a', adopted_on: '2024-02-01', in_force_on: '2024-09-01', in_force_recorded: null }), law({ id: 'b', adopted_on: '2024-11-30' }), law({ id: 'c', adopted_on: '2026-01-01', country: 'DE' }),
      law({ id: 'd', adopted_on: null }), law({ id: 'e', adopted_on: '2027-01-01' }), law({ id: 'p', kind: 'policy', subtype: 'national_ai_strategy', adopted_on: '2019', status: 'adopted' })];
    i.incidents = [inc('I1', 'DE', { other_countries: ['NL'], year: 2025 }), inc('I2', 'NL', { year: 2025 }), inc('I3', 'FR', { year: null })];
    return i;
  };
  it('series, years, partial year, undated, after the reference year', () => {
    const d = computeTrends(fixture(), REF).data;
    const all = selectTrends(d, {});
    expect(all.laws_adopted).toMatchObject({ points: [{ year: 2024, n: 2, partial: false }, { year: 2026, n: 1, partial: true }], total: 5, records_without_year: 1, records_after_reference_year: 1 });
    // Entry into force counts the RECORDED in-force date only (the explorer's year_in_force filter): none here.
    expect(all.laws_in_force!.points).toEqual([]);
    expect(all.strategies!.points).toEqual([{ year: 2019, n: 1, partial: false }]);
    expect(all.incidents).toMatchObject({ points: [{ year: 2025, n: 2, partial: false }], records_without_year: 1 });
  });
  it('a record naming two selected jurisdictions counts once; a group selects its members', () => {
    const d = computeTrends(fixture(), REF).data;
    expect(selectTrends(d, { jurisdictions: ['NL', 'DE'] }).incidents!.points).toEqual([{ year: 2025, n: 2, partial: false }]);
    expect(selectTrends(d, { jurisdictions: ['DE'] }).incidents!.points).toEqual([{ year: 2025, n: 1, partial: false }]);
    expect(selectTrends(d, { members: ['DE'] }).laws_adopted!.points).toEqual([{ year: 2026, n: 1, partial: true }]);
    expect(Object.keys(selectTrends(d, { series: ['incidents'] }))).toEqual(['incidents']);
  });
});

describe('Signals: each with its record, rule and source; observatory developments by written kinds', () => {
  it('SIG-OBS-DEV for policy, strategy and evaluation developments only; links to the observatory and the source', () => {
    const i = empty();
    i.developments = [dev('OD-1', { kind: 'framework_or_policy', event_date: '2026-06-01' }), dev('OD-2', { kind: 'conference', event_date: '2026-06-02' }), dev('OD-3', { event_date: null }),
      dev('OD-4', { kind: 'evaluation', event_date: '2026-12-01' })];
    const s = computeSignals(i, DEFAULT_CONFIG, REF).data.signals;
    expect(s.map((x) => x.id)).toEqual(['SIG-OBS-DEV:obs_records:OD-1']);   // conference: not a signal kind; undated; after the reference month
    expect(s[0]).toMatchObject({ href: '/observatories/ai-geopolitics/', source_url: 'https://gov.example.org/OD-1', jurisdictions: ['NL'], detail: { observatory_name: 'AI Geopolitics & Strategy', kind_label: 'Framework or policy' } });
  });
  it('every record kind links to its page', () => {
    expect(hrefOf('obs_records:EN-1', 'enforcement')).toBe('/enforcement/record/?id=EN-1');
    expect(hrefOf('obs_records:OD-1', 'observatory-developments')).toBeNull();
    expect(hrefOf('algo_systems:AR-1')).toBe('/intelligence-hub/algorithm-register/system/?id=AR-1');
  });
});

// ---------------------------------------------------------------- Part 2: on a database
type Ctx = Awaited<ReturnType<typeof setup>>;
const j = async (r: Response) => ({ status: r.status, body: await r.json() as any });
async function seed(ctx: Ctx) {
  const db = ctx.db;
  for (const [code, name, kind] of [['NL', 'Netherlands', 'country'], ['DE', 'Germany', 'country'], ['EU', 'European Union', 'supranational'], ['US', 'United States', 'country']])
    await db.query(`INSERT INTO countries (code, name, region, subregion, kind) VALUES ($1,$2,'Europe','Western Europe',$3) ON CONFLICT (code) DO NOTHING`, [code, name, kind]);
  const admin = (await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ('seed-tools@staff.test','Seed Person','admin','x',false) RETURNING id`)).rows[0]!.id;
  const L = (kind: string, subtype: string, country: string, title: string, state: string, status: string, adopted: string | null, inForce: string | null) =>
    db.query(`INSERT INTO intel_records (kind, subtype, country, title, summary, state, published_at, status, binding, adopted_on, in_force_on, official_url, evidence_grade)
      VALUES ($1,$2,$3,$4,'Summary.',$5, CASE WHEN $5 = 'published' THEN now() END,$6, $1 = 'legal',$7,$8,'https://law.example.org/x','A')`, [kind, subtype, country, title, state, status, adopted, inForce]);
  await L('legal', 'law', 'NL', 'NL act in force', 'published', 'in_force', '2024-01-01', '2025-01-01');
  await L('legal', 'law', 'NL', 'NL act amended', 'published', 'amended', '2023-01-01', '2023-06-01');
  await L('legal', 'bill', 'NL', 'NL bill', 'published', 'drafted', null, null);
  await L('legal', 'law', 'NL', 'NL unpublished act', 'awaiting_verification', 'in_force', '2024-01-01', '2025-01-01');
  await L('legal', 'regulation', 'EU', 'EU regulation', 'published', 'in_force', '2024-06-13', '2024-08-01');
  await L('policy', 'national_ai_strategy', 'DE', 'DE strategy', 'published', 'adopted', '2018-11-15', null);
  await L('legal', 'law', 'US', 'US export controls on advanced computing', 'published', 'in_force', '2025-01-15', '2025-01-15');
  await db.query(`INSERT INTO im_cases (id, key, title, country, other_countries, state, legal_status, date_key, year, evidence_grade) VALUES
    ('IM-TL0001','tl1','Case NL','NL','{}','in_review','regulator_decision','2025-05-02',2025,'A'),
    ('IM-TL0002','tl2','Case DE naming NL','DE','{NL}','in_review','final_court_ruling','2024-05-03',2024,'A'),
    ('IM-TL0003','tl3','Unpublished case NL','NL','{}','in_review','final_court_ruling','2024-05-03',2024,'A')`);
  await db.query(`UPDATE im_cases SET state = 'published', published_at = now(), first_published_at = now(), published_by = 'Test' WHERE id IN ('IM-TL0001','IM-TL0002')`);
  const O = async (id: string, dataset: string, type: string, country: string, other: string[], state: string, year: number) => {
    await db.query(`INSERT INTO obs_records (id, dataset, record_type, key, title, country, other_countries, year, date_key, state, origin, created_by, created_by_kind, approved_by_staff, published_by_staff, approved_at, published_at, first_published_at)
      VALUES ($1,$2,$3,$1,$1,$4,$5,$6,$9,$7,'manual','Test','person',$8,$8,now(),now(),now())`, [id, dataset, type, country, other, year, state, admin, `${year}-04-01`]);
  };
  await O('EN-0000AB01', 'enforcement', 'enf_actions', 'NL', [], 'published', 2025);
  await O('EN-0000AB02', 'enforcement', 'enf_actions', 'DE', ['NL'], 'published', 2026);
  await O('EN-0000AB03', 'enforcement', 'enf_actions', 'NL', [], 'in_review', 2026);
  for (const [id, st] of [['EN-0000AB01', 'final_decision'], ['EN-0000AB02', 'investigation'], ['EN-0000AB03', 'final_decision']])
    await db.query(`INSERT INTO enf_actions (id, procedural_status, decided_on) VALUES ($1,$2,'2026-04-01')`, [id, st]);
  for (const id of ['EN-0000AB01', 'EN-0000AB02', 'EN-0000AB03'])
    await db.query(`INSERT INTO obs_sources (record_id, position, url, quote, supports, source_type, role, added_by) VALUES ($1,0,'https://dpa.example.org/d','q','The decision','official_decision','establishes_status','Test')`, [id]);
  // Observatory developments: one published (counted), one candidate (never counted).
  for (const [id, state] of [['OD-0000AB01', 'published'], ['OD-0000AB02', 'candidate']] as const) {
    await O(id, 'observatory-developments', 'obd_developments', 'NL', [], state, 2026);
    await db.query(`INSERT INTO obd_developments (id, observatory, kind, actors, event_date, source_url, source_publisher, source_quote, evidence_status)
      VALUES ($1,'ai-geopolitics','strategy_or_investment','{Government}','2026-04-01','https://gov.example.org/' || $1,'Government','The government adopts a programme.','official_record')`, [id]);
  }
  await runKnowledgeSync(db, 'test', { duplicates: false });
  return { admin };
}

describe('On a database: published records only; every number equals the database\'s own list', () => {
  it('comparison counts = the list endpoints\' totals for the same filter; drafts and candidates never count', async () => {
    const ctx = await setup();
    await seed(ctx);
    const cmp = await j(await ctx.call('GET', '/v1/analysis/comparison?j=NL,DE,US'));
    expect(cmp.status).toBe(200);
    expect(cmp.body.jurisdictions.map((x: any) => x.code)).toEqual(['NL', 'DE', 'US']);   // as requested, never ranked
    const nl = cmp.body.jurisdictions[0].cells;
    // Hand count: NL applies = in force + amended (the unpublished act excluded) = 2; pipeline 1; via the EU 1;
    // incidents 2 (own + DE naming NL; the unpublished case excluded); enforcement 2 (own + DE naming NL); decisions 1; developments 1.
    expect([nl.law_applies.n, nl.law_pipeline.n, nl.law_via_eu.n, nl.incidents.n, nl.incident_outcomes.n, nl.enforcement.n, nl.enforcement_decisions.n, nl.obs_developments.n]).toEqual([2, 1, 1, 2, 2, 2, 1, 1]);
    expect(cmp.body.jurisdictions[1].cells.strategy.n).toBe(1);
    expect(cmp.body.jurisdictions[2].cells.geo_export_controls.n).toBe(1);
    expect(JSON.stringify(cmp.body)).not.toMatch(/unpublished|IM-TL0003|EN-0000AB03|OD-0000AB02/i);
    // Every row with a database list: the same number as that list.
    let checked = 0;
    for (const x of cmp.body.jurisdictions) for (const row of COMPARE_ROWS) {
      if (!row.api || !x.cells[row.id]) continue;
      const list = await j(await ctx.call('GET', row.api.replace(/\{code\}/g, x.code)));
      expect(list.status, row.api).toBe(200);
      const total = typeof list.body.total === 'number' ? list.body.total : list.body.items.length;
      expect(x.cells[row.id].n, `${x.code} ${row.id}`).toBe(total);
      checked++;
    }
    expect(checked).toBeGreaterThanOrEqual(45);
    // Trend bars = the list for that year.
    const tr = await j(await ctx.call('GET', '/v1/analysis/trends?j=NL'));
    expect(tr.body.statement).toMatch(/A change in coverage is not a change in prevalence/);
    for (const [id, s] of Object.entries<any>(tr.body.series)) for (const p of s.points) {
      const api = TREND_SERIES[id]!.api; if (!api) continue;
      const list = await j(await ctx.call('GET', `${api.replace(/\{year\}/g, String(p.year))}&country=NL`));
      expect(p.n, `${id} ${p.year}`).toBe(list.body.total);
    }
    expect(tr.body.series.incidents.points).toEqual([{ year: 2024, n: 1, partial: false }, { year: 2025, n: 1, partial: false }]);
  });

  it('timeline and signals over the API; validation; CSV export with the counts and links', async () => {
    const ctx = await setup();
    await seed(ctx);
    const tl = await j(await ctx.call('GET', '/v1/analysis/timelines?j=NL&via_eu=1'));
    expect(tl.status).toBe(200);
    expect(tl.body.events.filter((e: any) => e.via_eu).map((e: any) => e.title)).toEqual(['EU regulation', 'EU regulation']);
    expect(tl.body.events.some((e: any) => e.type === 'development' && e.source_url === 'https://gov.example.org/OD-0000AB01')).toBe(true);
    expect((await ctx.call('GET', '/v1/analysis/timelines?types=nonsense')).status).toBe(400);
    expect((await ctx.call('GET', '/v1/analysis/comparison?j=NL,DE,US,EU,FR')).status).toBe(400);
    expect((await ctx.call('GET', '/v1/analysis/comparison?j=XX')).status).toBe(400);
    const sig = await j(await ctx.call('GET', '/v1/analysis/signals?month=2026-04'));
    expect(sig.body.items.map((s: any) => s.rule)).toContain('SIG-OBS-DEV');
    expect(sig.body.months[0]).toMatchObject({ month: expect.stringMatching(/^\d{4}-\d{2}$/) });
    const csv = await ctx.call('GET', '/v1/analysis/comparison.csv?j=NL,DE');
    expect(csv.status).toBe(200);
    expect(csv.headers.get('content-type')).toMatch(/text\/csv/);
    const text = await csv.text();
    expect(text).toMatch(/"Netherlands \(NL\): count"/);
    expect(text).toMatch(/"AI laws and regulations that apply"/);
    expect(text).toMatch(/https:\/\/aipolicy\.ai\/intelligence-hub\/regulations\/\?country=NL/);
    expect(text).toContain(NO_RECORD);
  });

  it('feature switches: only the owner publishes or withdraws a feature; an off feature answers 404 and leaves the meta list', async () => {
    const ctx = await setup();
    await seed(ctx);
    for (const p of ['early-warning', 'benchmark', 'benchmark/ranking', 'effectiveness', 'policy-technology-gap'])
      expect((await j(await ctx.call('GET', `/v1/analysis/${p}`))).body, p).toMatchObject({ error: 'not_published' });
    const meta = await j(await ctx.call('GET', '/v1/analysis/meta'));
    expect(Object.entries(meta.body.features).filter(([, f]: any) => f.on).map(([k]) => k)).toEqual(['compare', 'timeline', 'trends', 'signals']);
    const admin = await staffCaller(ctx, 'admin'), owner = await staffCaller(ctx, 'super_admin', 'The Owner');
    expect((await admin('PUT', '/analysis/features/trends', { on: false })).status).toBe(403);
    expect((await j(await owner('PUT', '/analysis/features/nonsense', { on: true }))).status).toBe(400);
    expect((await j(await owner('PUT', '/analysis/features/trends', { on: false }))).body.features.trends).toBe(false);
    expect((await ctx.call('GET', '/v1/analysis/trends')).status).toBe(404);
    expect((await j(await owner('GET', '/analysis/summary'))).body.features.find((f: any) => f.id === 'trends')).toMatchObject({ on: false, default: true });
    await owner('PUT', '/analysis/features/early_warning', { on: true });
    expect((await ctx.call('GET', '/v1/analysis/early-warning')).status).toBe(200);
  });
});
