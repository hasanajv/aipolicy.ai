// The fixes of the methodology audit of 1 Dec 2026 (docs/METHODOLOGY-CODE-GAPS.md). One test per item:
//   C5  dates of different precision are compared at their own precision at a window boundary (Frontier open-weights
//       12-month figures, Geopolitics "last 12 months", Research "conferences from today");
//   C2  a year-only date on a monthly chart is counted as "year only", not as "undated";
//   C3  caps are disclosed (total, drawn, not_drawn and a note); the feed's month counts are not capped;
//   C4  "Other" counts items once;
//   C6  one rounding rule for shares, served with the figures;
//   C8  the compute chart's rule holds no dated sentence; the months covered are computed;
//   C1  "jurisdictions" counts main and other jurisdictions (the filter's rule);
//   D2  the registry's observatory views list exactly what their trackers read; D3 the served-status rule; D5 vocabulary;
//   A1/A2/A3/A4  no served text claims an individual review "by a person" where that is untrue.
// No network, invented sample data marked "sample", no AI.
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';
import { createRecord, type Actor } from '../src/modules/observatory/store.js';
import { AI_MODELS } from '../src/modules/datasets/ai-models/index.js';
import { OBSERVATORY_DEVELOPMENTS } from '../src/modules/datasets/observatory-developments/index.js';
import { OBSERVATORY_DEFS } from '../src/modules/datasets/index.js';
import { OBSERVATORY_PRODUCTS, trackerTargets, ALL_TRACKERS } from '../src/modules/observatories/trackers/registry.js';
import { chartData, feed, headlines, SERVED_STATUS_SQL, DRAW_CAP, baseSql } from '../src/modules/observatories/trackers/query.js';
import { onOrAfter, onOrBefore, onOrAfterSql, inLastMonthsSql, inMonthsBeforeSql, fromTodaySql, sharePercent, precisionOfDate, SHARE_ROUNDING_RULE } from '../src/modules/observatories/trackers/dates.js';
import type { ChartSpec } from '../src/modules/observatories/trackers/types.js';
import { TARGETS, FRESHNESS_VOCABULARY } from '../src/modules/targets/registry.js';
import { COMPARE_ROWS, SIGNAL_RULES, TIMELINE_TYPES, TREND_SERIES } from '../src/modules/analysis/definitions.js';
import { computeComparison, computeTrends, selectTrends } from '../src/modules/analysis/tools.js';
import { methodologyDocument } from '../src/modules/analysis/methodology.js';
import { statsPublic } from '../src/modules/observatory/public.js';
import { INITIAL_COLLECTION_BASIS, FIRST_RELEASE_BASIS } from '../src/modules/datasets/review-basis.js';

const SYSTEM: Actor = { name: 'test collector', kind: 'system' };
const ymd = (d: Date) => d.toISOString().slice(0, 10);
/** The day `n` months before today, as the database computes it (now() - interval 'n months'). */
const monthsAgo = async (db: any, n: number) => (await db.query(`SELECT to_char(now() - interval '${n} months', 'YYYY-MM-DD') AS d`)).rows[0].d as string;
const model = (key: string, f: Record<string, unknown>) => ({ key: `test:${key}`, fields: { title: `Sample Model ${key} (Sample Developer) (sample)`, model_name: `Sample Model ${key}`, developer_name: 'Sample Developer', weights_access: 'open_weights', weights_source_url: 'https://models.example.org/w',
  ...(f.modalities ? { modalities_source_url: 'https://models.example.org/m' } : {}), ...f } });
const dev = (key: string, f: Record<string, unknown> = {}) => ({ key, origin: 'collector:test', fields: { title: `Sample development ${key} (sample)`, observatory: 'frontier-ai', kind: 'compute_infrastructure', actors: ['Sample Company'],
  event_date: ymd(new Date()), source_url: `https://news.example.org/${key}`, source_quote: 'Sample Company opens a sample data centre (sample)', evidence_status: 'announced_by_actor', ...f },
  sources: [{ url: `https://news.example.org/${key}`, title: 'Sample post (sample)', source_type: 'actor_announcement', role: 'establishes_status', quote: 'Sample Company opens a sample data centre (sample)' }] });

describe('C5 — dates are compared at their own precision', () => {
  it('the rule in JavaScript: month and year precision count from the boundary\'s month or year', () => {
    const b = '2025-12-01';
    expect([onOrAfter('2025-12-01', b), onOrAfter('2025-11-30', b)]).toEqual([true, false]);
    expect([onOrAfter('2025-12', b), onOrAfter('2025-11', b)]).toEqual([true, false]);       // a plain text comparison says '2025-12' < '2025-12-01'
    expect([onOrAfter('2025', b), onOrAfter('2024', b)]).toEqual([true, false]);
    expect([onOrAfter(null, b), onOrAfter('soon', b), onOrAfter('', b)]).toEqual([false, false, false]);
    expect([onOrBefore('2025-12', b), onOrBefore('2026-01', b), onOrBefore('2025', b), onOrBefore('2026', b)]).toEqual([true, false, true, false]);
    expect(['2025-12-01', '2025-12', '2025', 'x', null].map(precisionOfDate)).toEqual(['day', 'month', 'year', 'none', 'none']);
  });

  it('the same rule in SQL, never NULL', async () => {
    const { db } = await setup();
    const cases: [string | null, boolean][] = [['2025-12-01', true], ['2025-11-30', false], ['2025-12', true], ['2025-11', false], ['2025', true], ['2024', false], [null, false], ['soon', false]];
    for (const [d, want] of cases) {
      const r = (await db.query<{ v: boolean | null }>(`SELECT ${onOrAfterSql('$1::text', `'2025-12-01'`)} AS v`, [d])).rows[0]!.v;
      expect(r, String(d)).toBe(want);
      expect(onOrAfter(d, '2025-12-01'), `js ${d}`).toBe(want);
    }
  });

  it('Frontier AI: a release dated to the boundary month is in the last 12 months and not in the 12 before; one without an announcement date uses its source date', async () => {
    const { db } = await setup();
    const b12 = await monthsAgo(db, 12), b24 = await monthsAgo(db, 24), b18 = await monthsAgo(db, 18), b6 = await monthsAgo(db, 6);
    await createRecord(db, AI_MODELS, model('month-at-boundary', { announced_on: b12.slice(0, 7) }), SYSTEM);                // month precision, the boundary's month
    await createRecord(db, AI_MODELS, model('year-at-boundary', { announced_on: b12.slice(0, 4), weights_access: 'closed_weights' }), SYSTEM);   // year precision, the boundary's year
    await createRecord(db, AI_MODELS, model('day-recent', { announced_on: b6 }), SYSTEM);
    await createRecord(db, AI_MODELS, model('day-before', { announced_on: b18 }), SYSTEM);
    await createRecord(db, AI_MODELS, model('month-at-24', { announced_on: b24.slice(0, 7) }), SYSTEM);                     // the earlier boundary's month: in "before"
    await createRecord(db, AI_MODELS, model('too-old', { announced_on: (await monthsAgo(db, 40)) }), SYSTEM);
    // no announcement date: the tracker shows the first source's date, so the figures use it too
    await createRecord(db, AI_MODELS, { ...model('source-dated', {}), sources: [{ url: 'https://news.example.org/m', title: 'Sample post (sample)', source_type: 'developer_announcement', role: 'establishes_status', date: b6 }] } as any, SYSTEM);
    const hs = new Map((await headlines(db, 'frontier-ai', 'preview')).headlines.map((h: any) => [h.id, h]));
    const recent = hs.get('open_recent')!, before = hs.get('open_before')!;
    expect((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM obs_sources WHERE date IS NOT NULL`)).rows[0]!.n).toBe(1);   // the source's date is stored
    // recent: month-at-boundary, year-at-boundary (the boundary's year), day-recent, source-dated
    expect(recent.of).toBe(4);
    expect(recent.value).toBe(3);                                             // the year-precision one is closed weights
    // before: day-before and month-at-24 — unless a year-precision or month-precision date already counted as recent
    const month24Recent = onOrAfter(b24.slice(0, 7), b12);
    expect(month24Recent).toBe(false);
    expect(before.of).toBe(2);
    expect(before.value).toBe(2);
    // never in both periods, never in neither when inside the 24 months
    const both = (await db.query<{ n: number }>(`SELECT count(*)::int AS n ${baseSql(OBSERVATORY_PRODUCTS['frontier-ai'].trackers[0]!, 'preview')} AND ${inLastMonthsSql('t.announced_on', 12)} AND ${inMonthsBeforeSql('t.announced_on', 12)}`)).rows[0]!.n;
    expect(both).toBe(0);
    expect(String(recent.basis)).toMatch(/compared at that precision/);
    expect(recent).toMatchObject({ percent: expect.any(Number), percent_text: expect.any(String) });
  });

  it('Geopolitics "last 12 months" and Research "conferences from today" use the same helpers', async () => {
    const geo = OBSERVATORY_PRODUCTS['ai-geopolitics'].headlines.find((h) => h.id === 'measures_12m')!;
    expect(geo.where).toBe(inLastMonthsSql('t.event_date', 12));
    expect(geo.where).not.toMatch(/t\.event_date >= to_char/);
    const up = OBSERVATORY_PRODUCTS['ai-research'].headlines.find((h) => h.id === 'upcoming_conferences')!;
    expect(up.where).toBe(fromTodaySql('coalesce(t.end_date, t.event_date)'));
    const { db } = await setup();
    const today = ymd(new Date());
    // a conference dated only to the current month, or the current year, is "from today"; last month's is not
    const prevMonth = (await monthsAgo(db, 1)).slice(0, 7);
    const rows = (await db.query<any>(`SELECT ${fromTodaySql('$1::text')} AS month_now, ${fromTodaySql('$2::text')} AS year_now, ${fromTodaySql('$3::text')} AS last_month, ${fromTodaySql('$4::text')} AS today`,
      [today.slice(0, 7), today.slice(0, 4), prevMonth, today])).rows[0];
    expect(rows).toEqual({ month_now: true, year_now: true, last_month: false, today: true });
  });
});

describe('C2, C3, C8 — monthly charts: year-only dates, caps and computed coverage', () => {
  it('a year-only date is "year only", not "undated"; the compute chart computes the months it covers', async () => {
    const { db } = await setup();
    const today = ymd(new Date());
    await createRecord(db, OBSERVATORY_DEVELOPMENTS, dev('a'), SYSTEM);
    await createRecord(db, OBSERVATORY_DEVELOPMENTS, dev('b', { event_date: today.slice(0, 7) }), SYSTEM);
    await createRecord(db, OBSERVATORY_DEVELOPMENTS, dev('c', { event_date: today.slice(0, 4) }), SYSTEM);   // year only
    const spec = OBSERVATORY_PRODUCTS['frontier-ai'].charts.find((c) => c.id === 'compute_by_month')!;
    expect(spec.rule).not.toMatch(/20\d\d|January|November|backfill/);        // no dated sentence in the rule
    const c: any = await chartData(db, 'frontier-ai', spec, 'preview');
    expect(c).toMatchObject({ year_only: 1, undated: 0, outside_window: 0 });
    expect(c.series[0].points.at(-1)).toEqual({ month: today.slice(0, 7), n: 2 });
    expect(c.coverage).toEqual({ first: today.slice(0, 7), latest: today.slice(0, 7) });
    expect(c.note).toMatch(/dated from \w+ \d{4} to \w+ \d{4} \(computed/);
  });

  it('a dots chart serves how many items it does not draw; the feed counts every month without a cap', async () => {
    const { db } = await setup();
    expect(DRAW_CAP).toBe(400);
    const today = ymd(new Date());
    const ids: string[] = [];
    for (const k of ['a', 'b', 'c']) ids.push((await createRecord(db, OBSERVATORY_DEVELOPMENTS, dev(k), SYSTEM)).id);
    const dots: ChartSpec = { id: 't', label: 't', rule: 'r', kind: 'dots', tracker: 'compute', group: 'actor', series: 'evidence_status', months: 12 };
    const c: any = await chartData(db, 'frontier-ai', dots, 'preview');
    expect(c).toMatchObject({ items_total: 3, drawn: 3, not_drawn: 0, draw_cap: 400 });
    expect(c).not.toHaveProperty('total');   // never a key that could be read as a sum
    expect(c.note ?? '').not.toMatch(/not drawn/);
    const f: any = await feed(db, 'frontier-ai', {}, 'preview');
    expect(f).toMatchObject({ total: 3, month_total: 3, not_listed: 0, year_only: 0, list_cap: 400 });
    expect(f.months).toEqual([{ month: today.slice(0, 7), items: 3 }]);
    expect(f.items).toHaveLength(3);
    expect(f.recent).toHaveLength(3);
  });
});

describe('C4 — "Other" counts items, not values', () => {
  it('an item with two values under "Other" is counted once', async () => {
    const { db } = await setup();
    const today = ymd(new Date());
    await createRecord(db, AI_MODELS, model('m1', { announced_on: today, modalities: ['text'] }), SYSTEM);
    await createRecord(db, AI_MODELS, model('m2', { announced_on: today, modalities: ['text'] }), SYSTEM);
    await createRecord(db, AI_MODELS, model('m3', { announced_on: today, modalities: ['text', 'image', 'audio'] }), SYSTEM);   // image and audio fall under "Other"
    const bars: ChartSpec = { id: 't', label: 't', rule: 'r', kind: 'bars', tracker: 'models', group: 'modalities', top: 1 };
    const c: any = await chartData(db, 'frontier-ai', bars, 'preview');
    expect(c.bars).toHaveLength(1);
    expect(c.bars[0]).toMatchObject({ key: 'text', total: 3 });
    expect(c.other).toEqual({ values: 2, total: 1, value_counts: 2, counts: 'items' });
    expect(c.items).toBe(3);
    expect(c.multi_value).toBe(true);
    expect(c.counting_note).toMatch(/counts once in the bar of each of its values/);
  });
});

describe('C6 — one rounding rule for shares', () => {
  it('whole per cent, half up, "<1" and ">99", none without a denominator', () => {
    expect(sharePercent(1, 3)).toEqual({ percent: 33, percent_text: '33' });
    expect(sharePercent(1, 8)).toEqual({ percent: 13, percent_text: '13' });        // 12.5 rounds up
    expect(sharePercent(1, 1000)).toEqual({ percent: 0, percent_text: '<1' });
    expect(sharePercent(999, 1000)).toEqual({ percent: 100, percent_text: '>99' });
    expect(sharePercent(0, 5)).toEqual({ percent: 0, percent_text: '0' });
    expect(sharePercent(5, 5)).toEqual({ percent: 100, percent_text: '100' });
    expect(sharePercent(0, 0)).toEqual({ percent: null, percent_text: null });
  });
  it('the observatories serve the rule and a percentage with every share figure', async () => {
    const { db } = await setup();
    const h: any = await headlines(db, 'frontier-ai', 'preview');
    expect(h.rounding_rule).toContain(SHARE_ROUNDING_RULE);
    for (const x of h.headlines.filter((y: any) => y.kind === 'share')) expect(x).toHaveProperty('percent_text');
  });
});

describe('C1 — "jurisdictions" follows the country filter\'s rule', () => {
  it('counts main and other jurisdictions; countries_main keeps the map\'s count', async () => {
    const { db } = await setup();
    const def = OBSERVATORY_DEFS.find((d) => d.dataset === 'enforcement')!;
    const s0: any = await statsPublic(db, def, {});
    expect(s0).toMatchObject({ countries: 0, countries_main: 0 });
    expect(s0.countries_rule).toMatch(/main jurisdiction and for every other jurisdiction/);
  });
});

describe('D2, D3, D5 — targets', () => {
  it('each observatory view of the registry lists exactly the targets its public trackers read', () => {
    const slug: Record<string, string> = { 'frontier-ai-observatory': 'frontier-ai', 'ai-safety-observatory': 'ai-safety', 'ai-risk-observatory': 'ai-risk', 'ai-geopolitics-observatory': 'ai-geopolitics',
      'ai-socioeconomic-observatory': 'ai-socioeconomic', 'ai-research-observatory': 'ai-research' };
    const ids = new Set(TARGETS.map((t) => t.id));
    for (const t of TARGETS.filter((x) => x.kind === 'observatory_view')) {
      expect([...t.datasets!].sort(), t.id).toEqual(trackerTargets(slug[t.id]!).sort());
      for (const d of t.datasets!) expect(ids.has(d), `${t.id} → ${d} is a registered target`).toBe(true);
    }
    expect(TARGETS.find((t) => t.id === 'ai-geopolitics-observatory')!.datasets).toEqual(['law-thresholds', 'law-and-standards']);
    expect(TARGETS.find((t) => t.id === 'ai-risk-observatory')!.datasets).not.toContain('ai-models');
  });

  it('the geopolitics view is stale exactly when one of its own targets is', async () => {
    const { db } = await setup();
    const row = (await db.query<{ datasets: string[] }>(`SELECT datasets FROM aip_targets WHERE id = 'ai-geopolitics-observatory'`)).rows[0]!;
    expect(row.datasets).toEqual(['law-thresholds', 'law-and-standards']);
  });

  it('trackers serve items under every catalogue status except planned and retired', async () => {
    const { db } = await setup();
    expect(SERVED_STATUS_SQL()).toBe(`dd.status NOT IN ('planned','retired')`);
    for (const t of ALL_TRACKERS().filter((x) => !x.fromView)) { expect(baseSql(t, 'public')).toContain(SERVED_STATUS_SQL()); expect(baseSql(t, 'public')).not.toMatch(/status = 'in_development'/); }
    await createRecord(db, OBSERVATORY_DEVELOPMENTS, dev('a'), SYSTEM);
    const spec = OBSERVATORY_PRODUCTS['frontier-ai'].charts.find((c) => c.id === 'compute_by_month')!;
    const n = async () => ((await chartData(db, 'frontier-ai', spec, 'preview')) as any).series[0].points.at(-1).n;
    expect(await n()).toBe(1);
    await db.query(`UPDATE ds_datasets SET status = 'retired' WHERE id = 'observatory-developments'`);
    expect(await n()).toBe(0);
  });

  it('one vocabulary: a target is stale, a record possibly outdated, a tracker point-in-time', () => {
    expect([FRESHNESS_VOCABULARY.target.word, FRESHNESS_VOCABULARY.record.word, FRESHNESS_VOCABULARY.tracker.word]).toEqual(['stale', 'possibly outdated', 'point-in-time']);
    for (const t of ALL_TRACKERS()) if (t.upkeep?.pointInTime) {
      expect(t.upkeep.pointInTime).toHaveProperty('reviewAfterDays');
      expect(t.upkeep.pointInTime).not.toHaveProperty('staleAfterDays');
    }
    expect(TARGETS.find((t) => t.id === 'governance-implementation')!.labelFollowsSchedule).toBe(true);
  });

  it('migration 365: Governance Implementation is labelled monthly; Research Publications cites its own page', async () => {
    const { db } = await setup();
    const g = (await db.query<any>(`SELECT update_frequency FROM ds_datasets WHERE id = 'governance-implementation'`)).rows[0];
    expect(g.update_frequency).toBe('monthly');
    const rp = (await db.query<any>(`SELECT public, citation, page_url, methodology_url FROM ds_datasets WHERE id = 'research-publications'`)).rows[0];
    expect(rp.public).toBe(false);                                   // not listed in the Databases index
    expect(rp.citation).toContain('https://aipolicy.ai/research-publications/');
    expect(rp.citation).not.toContain('/observatories/');
    expect([rp.page_url, rp.methodology_url]).toEqual(['/research-publications/', '/research-publications/methodology/']);
    const policies = (await db.query<{ update_policy: string }>(`SELECT update_policy FROM ds_datasets WHERE kind = 'observatory'`)).rows.map((r) => r.update_policy ?? '');
    for (const p of policies) expect(p).not.toMatch(/every candidate is checked by a person/);
    const view = (await db.query<{ d: string }>(`SELECT pg_get_viewdef('obs_search_source'::regclass) AS d`)).rows[0]!.d;
    expect(view).toMatch(/research-publications/);
    expect(view).not.toMatch(/status = 'in_development'/);
  });
});

describe('A1–A4 — truthful verification wording in served texts', () => {
  const untrue = /checked by a person|a person checks each one|reviewed by a person before|published by a person|confirmed by a person, for/i;
  it('no dataset rule claims an individual review by a person; the actual basis is stated', () => {
    for (const d of OBSERVATORY_DEFS) for (const r of d.methodology.rules) {
      if (['review', 'review_basis', 'rules', 'selection'].includes(r.id)) expect(r.text, `${d.dataset} ${r.id}`).not.toMatch(/Every record is checked by a person|a person checks each one/);
    }
    for (const id of ['enforcement', 'impact-assessments', 'accountability', 'standards-implementation', 'evaluations']) {
      const m = OBSERVATORY_DEFS.find((d) => d.dataset === id)!.methodology;
      const basis = m.rules.find((r) => r.id === 'review_basis')!;
      expect(basis).toMatchObject({ wording: 'draft', text: INITIAL_COLLECTION_BASIS });   // a DRAFT entry beside the approved rule
      expect(basis.text).toMatch(/24 November 2026 by the owner's decision/);
    }
    for (const id of ['ai-models', 'research-publications']) expect(OBSERVATORY_DEFS.find((d) => d.dataset === id)!.methodology.rules.find((r) => r.id === 'review')!.text).toBe(FIRST_RELEASE_BASIS);
    expect(FIRST_RELEASE_BASIS).toMatch(/independent AI check/);
    // naming decision of 30 Nov 2026: the databases are not called "the observatory" in their own texts
    for (const id of ['evaluations', 'accountability']) {
      const m = OBSERVATORY_DEFS.find((d) => d.dataset === id)!.methodology;
      expect([...m.rules.map((r) => r.text), ...(m.limitations ?? [])].join(' ')).not.toMatch(/The observatory (describes|does not|never)/);
    }
  });

  it('the observatories\' served rules and the analysis definitions state the actual basis', async () => {
    const { observatoryMethod } = await import('../src/modules/observatories/trackers/method.js');
    const { intelObservatory } = await import('../src/modules/observatories/definitions.js');
    const { db } = await setup();
    const o = intelObservatory('frontier-ai')!;
    const m: any = await observatoryMethod(db, o, {});
    expect(m.rules[2]).toMatch(/independent AI check/);
    expect(m.rules[2]).toMatch(/monthly update are approved by a person/);
    expect(m.rules.join(' ')).not.toMatch(untrue);
    const texts = [...SIGNAL_RULES.flatMap((r) => [r.rule, r.source]), ...COMPARE_ROWS.map((r) => r.rule), ...Object.values(TIMELINE_TYPES).map((t) => t.rule)].join(' ');
    expect(texts).not.toMatch(untrue);
    expect(COMPARE_ROWS.find((r) => r.id === 'governance')!.rule).toMatch(/owner's decision for the initial collection/);
    const doc = methodologyDocument();
    expect(doc).toMatch(/records_after_reference_year/);
    expect(doc).toMatch(/does not mean that a person reviewed each record one by one/);
  });
});

describe('D4 — Research Publications in Compare and Trends only when published', () => {
  const base: any = { law: [], institutions: [], enforcement: [], incidents: [], register: [], tech_edges: [], obs: [], models: [], gov_observations: [], gov_indicators: [],
    countries: [{ code: 'NL', name: 'Netherlands', kind: 'country', region: 'Europe' }], developments: [], groups: [] };
  it('without published records the row and the series are left out; with them they are counted', () => {
    const none = computeComparison({ ...base, publications: [] });
    expect(none.data.rows.map((r) => r.id)).not.toContain('research_publications');
    expect(Object.keys(computeTrends({ ...base, publications: [] }, '2026-12').data.series)).not.toContain('research_publications');
    const pubs = [{ id: 'RP-0000AB01', key: 'obs_records:RP-0000AB01', country: 'NL', other_countries: [], year: 2025, title: 'Sample paper (sample)', date: '2025-05-01', url: 'https://doi.example.org/1' },
      { id: 'RP-0000AB02', key: 'obs_records:RP-0000AB02', country: 'DE', other_countries: ['NL'], year: 2027, title: 'Sample paper 2 (sample)', date: '2027', url: null }];
    const some = computeComparison({ ...base, publications: pubs });
    expect(some.data.rows.map((r) => r.id)).toContain('research_publications');
    const cell = some.data.jurisdictions[0]!.cells.research_publications!;
    expect(cell).toMatchObject({ n: 2, href: '/research-publications/?country=NL' });
    expect(cell.items[0]!.href).toBe('/research-publications/?q=RP-0000AB02');
    const tr = computeTrends({ ...base, publications: pubs }, '2026-12');
    const s: any = selectTrends(tr.data, { jurisdictions: ['NL'] }).research_publications;
    expect(s.points).toEqual([{ year: 2025, n: 1, partial: false }]);
    expect(s.records_after_reference_year).toBe(1);                    // C9: counted apart, stated in the method
    expect(TREND_SERIES.research_publications!.whenPublished).toBe(true);
  });
});
