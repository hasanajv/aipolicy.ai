// Step 2 of the observatories as products: the AI Risk Intelligence and AI Socioeconomic Impact trackers
// (docs/OBSERVATORIES.md §29–§30; migrations 315–319). The record types and their database rules, the collectors' written
// rules (curated quote check, MITRE ATLAS release reader, misuse title rule, evidence rules, survey topline reader,
// JSON-stat reader), the tracker definitions (upkeep, inclusion, key questions) and the charts of published values.
// No network (items in hand, invented sample data marked "sample"), no AI.
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';
import '../src/modules/datasets/index.js';   // the record types and the Research Publications port
import type { Db } from '../src/db.js';
import { createRecord, type Actor } from '../src/modules/observatory/store.js';
import { quoteFound } from '../src/modules/observatory/quote-check.js';
import { actorFromPage, actorStated } from '../src/modules/datasets/ai-risk/collect.js';
import { AI_RISK_REGISTER, AI_SECURITY_INCIDENTS, AI_RISK_ASSESSMENTS, MISUSE_RULE, codeFromTitle, riskCandidatesFromItems, readAtlas, ASSESSMENTS, STATEMENTS, ADVISORIES, RISK_DATASETS } from '../src/modules/datasets/ai-risk/index.js';
import { actorTypeOf, techniquesOf, firstParagraph, atPrecision } from '../src/modules/datasets/ai-risk/atlas.js';
import { feedDate } from '../src/modules/observatories/trackers/dates.js';
import { SOCIOECONOMIC_EVIDENCE, readJsonStat, toplineTable, codePublication, socioCandidatesFromItems, SOCIO_DATASETS } from '../src/modules/datasets/socioeconomic/index.js';
import { RESEARCH_PUBLICATIONS } from '../src/modules/datasets/research-publications/definition.js';
import { OBSERVATORY_PRODUCTS } from '../src/modules/observatories/trackers/registry.js';
import { chartData, trackerRows } from '../src/modules/observatories/trackers/query.js';
import { GATED_DATASETS } from '../src/modules/publishing/monthly-gate.js';
import { RUN_DATASETS } from '../src/jobs/monthly-update.js';
import { CODE_SOURCES } from '../src/modules/sources/code-sources.js';

const SYSTEM: Actor = { name: 'test collector', kind: 'system' };
const stats = (source_id: string) => ({ source_id, ok: true, error: null, error_class: null, items: 0, matched: 0, created: 0, existing: 0, skipped: {} as Record<string, number>, refused: 0, notes: [] as string[] });
const count = async (db: Db, dataset: string) => (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM obs_records WHERE dataset = $1`, [dataset])).rows[0]!.n;

describe('migrations 315–319: six record types, unlisted, with their rules in the database', () => {
  it('registers the record types unlisted and gated; quotes, levels and published values are required', async () => {
    const { db } = await setup();
    for (const id of [...RISK_DATASETS, ...SOCIO_DATASETS]) {
      expect((await db.query<any>(`SELECT kind, status, public FROM ds_datasets WHERE id = $1`, [id])).rows[0]).toEqual({ kind: 'observatory', status: 'in_development', public: false });
      expect(GATED_DATASETS).toContain(id);
      expect(RUN_DATASETS).toContain(id);
    }
    const stmt = (key: string, f: Record<string, unknown>) => ({ key, origin: 'collector:test', fields: { title: `Sample statement ${key} (sample)`, category: 'cyber_risk', role: 'assessment', evidence_level: 'potential_risk',
      quote: 'Sample assessment says AI could assist cyber operations (sample).', source_url: 'https://gov.example.org/report', source_title: 'Sample report (sample)', source_publisher: 'Sample agency', source_date: '2026-01', ...f } });
    expect((await createRecord(db, AI_RISK_REGISTER, stmt('ok', {}), SYSTEM)).created).toBe(true);
    await expect(createRecord(db, AI_RISK_REGISTER, stmt('noquote', { quote: null }), SYSTEM)).rejects.toThrow(/arr_quoted/);
    await expect(createRecord(db, AI_RISK_REGISTER, stmt('nolevel', { evidence_level: null }), SYSTEM)).rejects.toThrow(/arr_level_by_role/);
    await expect(createRecord(db, AI_RISK_REGISTER, stmt('def-with-level', { role: 'definition' }), SYSTEM)).rejects.toThrow(/arr_level_by_role/);
    await expect(createRecord(db, AI_RISK_REGISTER, stmt('alarm', { title: 'Sample catastrophic risk (sample)' }), SYSTEM)).rejects.toThrow(/arr_statements_neutral|Never a ranking/);
    await expect(createRecord(db, AI_SECURITY_INCIDENTS, { key: 'x', origin: 'collector:test', fields: { title: 'Sample report (sample)', source_kind: 'developer_threat_report', issuer: 'Sample Co', reported_on: '2026-01-01',
      actor_type: 'not_stated', techniques: ['made_up'], categories: ['cyber_risk'], status: 'alleged', source_url: 'https://x.example.org', source_quote: 'Sample words (sample)' } }, SYSTEM)).rejects.toThrow(/asi_techniques_known|techniques/);
    await expect(createRecord(db, AI_RISK_ASSESSMENTS, { key: 'y', origin: 'collector:test', fields: { title: 'Sample assessment (sample)', issuer: 'Sample government', issuer_type: 'national_government', document_type: 'risk_assessment',
      risks_covered: ['cyber_risk'], source_url: 'https://gov.example.org/a' } }, SYSTEM)).rejects.toThrow(/ara_quoted/);
    // a study points to a Research Publications record — never to another record type
    const other = (await db.query<{ id: string }>(`SELECT id FROM obs_records WHERE dataset = 'ai-risk-register' LIMIT 1`)).rows[0]!.id;
    await expect(createRecord(db, SOCIOECONOMIC_EVIDENCE, { key: 'z', origin: 'collector:test', fields: { title: 'Sample study (sample)', publication_id: other, method: 'rct', outcomes: ['productivity'],
      finding: 'Measures sample productivity (sample).', finding_basis: 'outcome_description' } }, SYSTEM)).rejects.toThrow(/sev_coded/);
  });
});

describe('the AI Risk collectors (candidates only; written rules)', () => {
  it('curated lists: only entries whose quoted words are found become candidates; statements point to their assessment', async () => {
    const { db } = await setup();
    const a = ASSESSMENTS[0]!, s = STATEMENTS.find((x) => x.assessment === a.key && x.role === 'assessment')!, d = ADVISORIES[0]!;
    const st = stats('int-ai-risk-curated-sources');
    await riskCandidatesFromItems(db, 'int-ai-risk-curated-sources', [{ url: a.url, title: a.key, published: null, key: `assessment:${a.key}` }, { url: s.url, title: s.key, published: null, key: `statement:${s.key}` },
      { url: d.url, title: d.key, published: null, key: `advisory:${d.key}` }], st);
    expect(st.created).toBe(3);
    const row = (await db.query<any>(`SELECT t.assessment_id, t.evidence_level, o.state FROM arr_statements t JOIN obs_records o ON o.id = t.id`)).rows[0];
    expect(row.state).toBe('candidate');
    expect(row.assessment_id).toMatch(/^RA-/);
    expect(row.evidence_level).toBe(s.level);
    // every curated statement names a register category and, for an assessment statement, an evidence level
    for (const x of STATEMENTS) { expect(x.quote.length).toBeGreaterThan(10); if (x.role === 'assessment') expect(x.level).toBeTruthy(); }
  });

  it('the quote check is mechanical: whitespace, typographic quotes, ligatures and line-break hyphens only', () => {
    expect(quoteFound('The  report says “AI ﬁnds” vulnera-\nbilities in software.', 'AI finds" vulnerabilities')).toBe('letters');
    expect(quoteFound('Sample text: criminals use AI.', 'Sample text: criminals use AI.')).toBe('exact');
    expect(quoteFound('Sample text: criminals use AI.', 'Sample text: criminals use tools.')).toBeNull();
  });

  it('newsrooms: the misuse title rule, the monthly roll-up and the backfill window', async () => {
    const { db } = await setup();
    expect(MISUSE_RULE.test('Disrupting a sample influence campaign (sample)')).toBe(true);
    expect(MISUSE_RULE.test('Operation “Sample”: AI-assisted task scam')).toBe(true);
    expect(MISUSE_RULE.test('Sample Co cuts threat investigation time with a new product (sample)')).toBe(false);
    // a country, a language or a place is an origin, never an attribution; "state-linked" only when the source says so
    expect(codeFromTitle('Disrupting a covert influence operation from Russia (sample)')).toMatchObject({ actor_type: 'not_stated', actor_stated: null, techniques: ['influence_operation'] });
    expect(codeFromTitle('Disrupting malicious uses of AI by state-affiliated threat actors')).toMatchObject({ actor_type: 'state_linked', actor_stated: null });
    // origin and actor come from the report's page, never from its title (re-check of 1 Dec 2026)
    expect(actorFromPage('Sample text. Different parts of this activity very likely originated in Samplia, Otherland and Thirdia. Further activity likely originated in Fourthia.'))
      .toEqual({ actor_type: null, actor: null, origin: 'Samplia, Otherland and Thirdia; Fourthia' });
    expect(actorFromPage('We banned accounts that appeared to originate in Samplia and used AI to generate Otherlandish content.').origin).toBe('Samplia');
    expect(actorFromPage('The website was linked to a commercial entity with offices in Samplia and Otherland, named SampleSol.'))
      .toEqual({ actor_type: 'commercial', actor: 'a commercial entity with offices in Samplia and Otherland, named SampleSol', origin: null });   // offices are not an origin
    expect(actorStated(actorFromPage('This activity was connected to Sample Inc, a commercial marketing company in the Samplia Islands.')))
      .toBe('Sample Inc, a commercial marketing company in the Samplia Islands (origin: the Samplia Islands)');
    expect(actorFromPage('A ChatGPT account linked to this operation posted comments about Samplia.')).toEqual({ actor_type: null, actor: null, origin: null });   // a subject is not an origin
    expect(codeFromTitle('Operation “Sample”: Samplian-language influence activity').actor_stated).toBeNull();   // a title word never gives an origin
    expect(feedDate('2025-06-01T00:00:00Z')).toEqual({ date: '2025-06', basis: 'month of the report the page names (the feed gives a nominal 1st of the month)' });
    expect(feedDate('2025-06-05T02:00:00Z').date).toBe('2025-06-05');
    const st = stats('openai');
    await riskCandidatesFromItems(db, 'openai', [
      { url: 'https://news.example.org/rollup', title: 'Disrupting malicious uses of AI: June 2025', published: '2025-06-05T00:00:00Z' },
      { url: 'https://news.example.org/case', title: 'Operation “Sample”: AI-assisted task scam', published: '2025-06-01T00:00:00Z' },
      { url: 'https://news.example.org/old', title: 'Disrupting a sample operation (sample)', published: '2023-06-01T00:00:00Z' },
      { url: 'https://news.example.org/product', title: 'A new sample product (sample)', published: '2025-06-02T00:00:00Z' },
    ], st);
    expect(st.created).toBe(1);
    expect((await db.query<any>(`SELECT reported_on, date_basis FROM asi_incidents`)).rows[0]).toEqual({ reported_on: '2025-06', date_basis: 'month of the report the page names (the feed gives a nominal 1st of the month)' });
    expect(st.skipped).toMatchObject({ 'monthly roll-up of case pages of the same month': 1, 'outside the window': 1, 'title rule not matched': 1 });
  });

  it('MITRE ATLAS: the narrow release reader, incidents only, techniques and actor type by written rules', async () => {
    const yaml = `format-version: 6.2.0
collection:
  version: '2026.99'
  modified-date: 2026-11-27
techniques:
  AML.T0051:
    name: LLM Prompt Injection
  AML.T0054:
    name: LLM Jailbreak
case-studies:
  AML.CS9001:
    name: Sample Incident (sample)
    description: 'A state-sponsored group used a jailbroken sample agent [Sample Org](/entities/AML.E1)
      to reach ''sample'' systems.


      A second paragraph.'
    type: Incident
    actor: Sample group
    target: Sample system
    start-date: 2025-09-01
    start-date-granularity: Month
    created-date: 2026-08-31
    references:
    - id: r1
      title: Sample report
      url: https://reports.example.org/sample
  AML.CS9002:
    name: Sample Exercise (sample)
    description: "A red-team exercise\\
      \\ on a sample model."
    type: Exercise
relationships:
  AML.CS9001:
    employs:
    - source: AML.CS9001
      target: AML.T0054
      relationship-type: employs
`;
    const r = readAtlas(yaml);
    expect(r.version).toBe('2026.99');
    expect(r.caseStudies.map((c) => c.type)).toEqual(['Incident', 'Exercise']);
    expect(r.caseStudies[0]!.description).toBe("A state-sponsored group used a jailbroken sample agent [Sample Org](/entities/AML.E1) to reach 'sample' systems.\n\nA second paragraph.");
    expect(r.caseStudies[1]!.description).toBe('A red-team exercise on a sample model.');
    expect(r.caseStudies[0]!.references[0]!.url).toBe('https://reports.example.org/sample');
    expect(firstParagraph(r.caseStudies[0]!.description)).toBe("A state-sponsored group used a jailbroken sample agent Sample Org to reach 'sample' systems.");
    expect(techniquesOf((r.employs.get('AML.CS9001') ?? []).map((t) => r.techniqueNames.get(t)!))).toEqual(['jailbreak']);
    expect(actorTypeOf('Sample group', r.caseStudies[0]!.description)).toBe('state_linked');
    // ATLAS "Unknown" is not stated; a word in the description never sets "criminal" or "researcher"
    expect(actorTypeOf('Unknown', 'Researchers noticed more reports of a ransomware family (sample).')).toBe('not_stated');
    expect(actorTypeOf('Sample Research Team', 'A sample exercise.')).toBe('researcher');
    // the crosswalk keeps ATLAS's own labels: Impersonation is not a deepfake, Financial Harm is not fraud
    expect(techniquesOf(['Impersonation', 'Financial Harm'])).toEqual(['impersonation', 'financial_harm']);
    expect(techniquesOf(['Generate Deepfakes'])).toEqual(['deepfake_impersonation']);
    expect(atPrecision('2020-01-01', 'Year')).toBe('2020');
    expect(atPrecision('2025-06-03', 'Month')).toBe('2025-06');
    const { db } = await setup();
    const st = stats('int-mitre-atlas-data');
    const items = r.caseStudies.filter((c) => c.type === 'Incident').map((c) => ({ url: 'https://data.example.org/ATLAS.yaml', title: c.name, published: c.created, key: `atlas:${c.id}`, fields: { atlas: { ...c, release: r.version, techniques_employed: ['LLM Jailbreak'] } } }));
    await riskCandidatesFromItems(db, 'int-mitre-atlas-data', items, st);
    expect(st.created).toBe(1);
    expect((await db.query<any>(`SELECT atlas_id, source_kind, status, activity_date, actor_type, categories FROM asi_incidents`)).rows[0]).toEqual({ atlas_id: 'AML.CS9001', source_kind: 'atlas_case_study', status: 'confirmed_by_source',
      activity_date: '2025-09', actor_type: 'state_linked', categories: ['cyber_risk'] });
  });
});

describe('the AI Socioeconomic collectors (candidates only; written rules)', () => {
  it('evidence rules: empirical studies of AI with a socioeconomic outcome; reviews, attitudes and Zenodo records left out', () => {
    const p = (title: string, abstract: string | null, doi: string | null = null) => codePublication({ title, abstract, doi, topics: [] });
    expect(p('Sample AI tutors and learning (sample)', 'We report a randomized controlled trial of an AI tutor; students learned more (sample).').coding).toMatchObject({ method: 'rct', outcomes: ['education'] });
    expect(p('Sample ChatGPT and wages (sample)', 'Using administrative data and difference-in-differences, we estimate the effect of ChatGPT on earnings (sample).').coding?.method).toBe('quasi_experiment');
    expect(p('A review of AI and jobs (sample)', 'This systematic review of artificial intelligence and employment (sample).').reason).toBe('review, commentary or opinion');
    expect(p('Public attitudes toward AI in welfare (sample)', 'A survey of 1,000 respondents on artificial intelligence (sample).').reason).toMatch(/attitudes/);
    expect(p('Sample AI and jobs (sample)', 'A field experiment on AI and employment (sample).', '10.5281/zenodo.1').reason).toMatch(/Zenodo/);
    expect(p('Sample AI essay (sample)', null).reason).toBe('no abstract held');
  });

  it('the evidence scan codes a Research Publications record once and points to it (never a copy)', async () => {
    const { db } = await setup();
    const rp = await createRecord(db, RESEARCH_PUBLICATIONS, { key: 'doi:10.0000/sample', origin: 'collector:test', fields: { title: 'Sample generative AI and worker productivity (sample)', authors: ['A. Sample'], publication_type: 'working_paper',
      published_on: '2026-05', doi: '10.0000/sample', abstract: 'We report a randomized controlled trial with 500 workers: we find that generative AI raises productivity (sample).', abstract_licence: 'cc-by (sample)',
      abstract_source_url: 'https://openalex.example.org/W1', topics: ['productivity'], topics_basis: 'keyword_rule', open_access: 'yes' },
      sources: [{ url: 'https://doi.org/10.0000/sample', title: 'Sample (sample)', source_type: 'publisher_record', role: 'establishes_status' }] }, SYSTEM);
    const st = stats('int-socio-key-studies');
    await socioCandidatesFromItems(db, 'int-socio-key-studies', [], st);
    const ev = (await db.query<any>(`SELECT publication_id, method, outcomes, finding_basis, finding, sample_stated FROM sev_studies`)).rows;
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ publication_id: rp.id, method: 'rct', finding_basis: 'abstract_quote', sample_stated: '500 workers' });
    expect(ev[0].finding).toMatch(/^We report a randomized controlled trial with 500 workers: we find/);
    await socioCandidatesFromItems(db, 'int-socio-key-studies', [], stats('int-socio-key-studies'));
    expect(await count(db, 'socioeconomic-evidence')).toBe(1);
  });

  it('a survey topline is read table by table (labels paired with rows; a footer run into the last row is dropped)', () => {
    const text = ['Q31. Overall, how would you say the increased use of artificial intelligence in', 'daily life makes you feel?', 'More excited', 'than concerned DK/Refused Total',
      'Samplia Spring, 2025', 'Otherland June, 2025', '10 50 38 1 100', '17 29 53 1 100PEW RESEARCH CENTER2www.example.org', 'Q32. Next question'].join('\n');
    const t = toplineTable(text, 'Overall, how would you say the increased use of artificial intelligence in daily life makes you feel?', 5);
    expect(t).toEqual([{ label: 'Samplia', period: 'Spring, 2025', values: ['10', '50', '38', '1', '100'], row: 'Samplia Spring, 2025 10 50 38 1 100' },
      { label: 'Otherland', period: 'June, 2025', values: ['17', '29', '53', '1', '100'], row: 'Otherland June, 2025 17 29 53 1 100' }]);
    expect(toplineTable(text.replace('38 1 100', '38 100'), 'Overall, how would you say the increased use of artificial intelligence in daily life makes you feel?', 5)).toBeNull();
  });

  it('official statistics are stored as published (JSON-stat), one candidate per release; the page shows the latest release', async () => {
    const js = { updated: '2026-06-15T11:00:00+0200', label: 'Sample dataset', id: ['indic_is', 'unit', 'geo', 'time'], size: [1, 1, 2, 2],
      dimension: { indic_is: { category: { index: { X: 0 }, label: { X: 'Sample indicator' } } }, unit: { category: { index: { PC: 0 }, label: { PC: 'Percentage (sample)' } } },
        geo: { category: { index: { DE: 0, EU27_2020: 1 }, label: { DE: 'Germany', EU27_2020: 'European Union (sample)' } } }, time: { category: { index: { 2024: 0, 2025: 1 }, label: { 2024: '2024', 2025: '2025' } } } },
      value: { 0: 11.5, 1: 13.48, 3: 20 }, status: { 3: 'p' } };
    const r = readJsonStat(js);
    expect(r.series[0]).toEqual({ geo: 'DE', geoLabel: 'Germany', periods: ['2024', '2025'], values: ['11.5', '13.48'], flags: ['', ''] });
    expect(r.series[1]).toEqual({ geo: 'EU27_2020', geoLabel: 'European Union (sample)', periods: ['2024', '2025'], values: [':', '20'], flags: ['', 'p'] });
    const { db } = await setup();
    const series = { key: 'enterprises-ai', dataset: 'isoc_eb_ai', filters: {}, label: 'Sample series' };
    const item = (updated: string) => r.series.map((x) => ({ url: 'https://stats.example.org/api', title: x.geoLabel, published: updated, key: `eurostat:${series.key}:${x.geo}`, fields: { series, js: { updated, dims: r.dims }, row: x } }));
    await socioCandidatesFromItems(db, 'eu-eurostat-isoc-eb-ai', item('2025-06-01T00:00:00Z'), stats('eu-eurostat-isoc-eb-ai'));
    await socioCandidatesFromItems(db, 'eu-eurostat-isoc-eb-ai', item('2026-06-15T00:00:00Z'), stats('eu-eurostat-isoc-eb-ai'));
    expect(await count(db, 'socioeconomic-indicators')).toBe(4);
    expect((await db.query<any>(`SELECT obs_values, obs_flags FROM sei_series WHERE geo_code = 'EU27_2020' LIMIT 1`)).rows[0]).toEqual({ obs_values: [':', '20'], obs_flags: ['2025:p'] });
    const def = OBSERVATORY_PRODUCTS['ai-socioeconomic'].trackers.find((t) => t.key === 'indicators')!;
    const rows = await trackerRows(db, def, {}, 'preview');
    expect(rows.total).toBe(2);
    expect(rows.items.every((x: any) => x.date === '2026-06-15')).toBe(true);
    const lines: any = await chartData(db, 'ai-socioeconomic', OBSERVATORY_PRODUCTS['ai-socioeconomic'].charts.find((c) => c.id === 'indicators_lines')!, 'preview');
    expect(lines.groups[0].lines.find((l: any) => l.key === 'EU27_2020').points).toEqual([{ period: '2024', text: ':', value: null }, { period: '2025', text: '20', value: 20 }]);
    expect((await trackerRows(db, def, {}, 'public')).total).toBe(0);   // nothing published: nothing public
  });
});

describe('the two products: maintainable, organised around key questions', () => {
  it('every tracker declares its upkeep and inclusion criteria; every key question names charts and figures that exist', () => {
    for (const key of ['ai-risk', 'ai-socioeconomic'] as const) {
      const p = OBSERVATORY_PRODUCTS[key];
      expect(p.stage).toBe('active');
      for (const t of p.trackers) {
        expect(t.upkeep?.sources.length).toBeGreaterThan(0);
        expect(t.upkeep?.load.minutes).toBeGreaterThan(0);
        expect(t.inclusion?.length).toBeGreaterThan(0);
        for (const s of t.upkeep!.sources) expect(CODE_SOURCES.some((c) => c.id === s) || ['openai', 'anthropic', 'microsoft-ai', 'int-openalex-api', 'int-ai-safety-report', 'eu-enisa'].includes(s)).toBe(true);
      }
      expect(p.questions!.length).toBeGreaterThanOrEqual(3);
      for (const q of p.questions!) {
        for (const c of q.charts) expect(p.charts.some((x) => x.id === c)).toBe(true);
        for (const h of q.headlines ?? []) expect(p.headlines.some((x) => x.id === h)).toBe(true);
      }
    }
  });

  it('the risk matrix counts assessment statements by category and evidence level (never a score)', async () => {
    const { db } = await setup();
    const st = stats('int-ai-risk-curated-sources');
    const keys = STATEMENTS.filter((s) => s.assessment === 'iasr-2026').map((s) => ({ url: s.url, title: s.key, published: null, key: `statement:${s.key}` }));
    await riskCandidatesFromItems(db, 'int-ai-risk-curated-sources', [{ url: ASSESSMENTS[0]!.url, title: 'a', published: null, key: `assessment:${ASSESSMENTS[0]!.key}` }, ...keys], st);
    const m: any = await chartData(db, 'ai-risk', OBSERVATORY_PRODUCTS['ai-risk'].charts.find((c) => c.id === 'risk_matrix')!, 'preview');
    const expected = STATEMENTS.filter((s) => s.assessment === 'iasr-2026' && s.role === 'assessment');
    expect(m.cells.reduce((a: number, c: any) => a + c.n, 0)).toBe(expected.length);
    expect(m.columns.map((c: any) => c.key)).toEqual(['documented_events', 'potential_risk', 'speculative_scenario']);
    expect(((await chartData(db, 'ai-risk', OBSERVATORY_PRODUCTS['ai-risk'].charts.find((c) => c.id === 'risk_matrix')!, 'public')) as any).cells).toEqual([]);
  });
});
