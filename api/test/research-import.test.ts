// Phase 3 research importer (Monday prompt of 7 Dec 2026, Phase 3, Method steps 4-5; src/jobs/research-import.ts).
// Under test: the field mapping of every research dataset into its existing tables; the clean step (links, dates, required
// fields); decision P (published with the not-yet-reviewed label / held unpublished with the reason / failed = dropped and
// reported, never imported); the duplicate pre-check (same source address, or title + date + jurisdiction); idempotency.
// No network: research files are written to a temporary folder. All names and addresses are samples.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { setup } from './helpers.js';
import {
  RESEARCH_DATASETS, targetOf, aliased, cleanLine, cleanUrl, cleanDate, urlKey, decide, mapScaffold, blockStart, requiredOf, findDuplicate, dupKey,
  importResearchFile, runResearchImport, COMPLETE_BACK_TO_KEY, sanctionCode, inferEnforcementSources, outcomeIssues, asMechanism, readOutcomeSidecar, routeKey, sourceRole, modelKey, developmentKind, stepKey, checkStatus, proxyProvenance, devStepKey, systemKey, respondentKey, cveKey, findingKey, inferSecuritySources, inferObservatorySources, seriesKey, refusalReason, type ResearchLine,
} from '../src/jobs/research-import.js';
import { readGate } from '../src/jobs/where-to-turn-import.js';

const DEC = 'https://dpa.example.org/decisions/2026-17.pdf';
const enf = (id: string, o: Record<string, unknown> = {}): ResearchLine => ({
  id, title: `Sample DPA fines Sample company ${id} over automated scoring`, country: 'NL', authority: 'Sample DPA', respondent_name: `Sample company ${id}`, action_type: 'regulatory',
  procedural_status: 'final_decision', finding: 'violation', alleged_violation: 'Automated decisions without human review (sample).', decision_date: '4 May 2026', status_as_of: '2026-06-01',
  outcome: 'Order to comply (sample).', appeal_status: 'none_known', final_status: 'final', official_decision_url: `https://dpa.example.org/decisions/${id}.pdf?utm_source=x`,
  summary: 'A sample decision of the sample authority on automated credit scoring, recorded for this test of the Phase 3 research importer.',
  quotes: { outcome: 'The authority orders the company to comply (sample).' },
  sources: [{ url: `https://dpa.example.org/decisions/${id}.pdf`, title: 'Decision (sample)', source_type: 'official_decision', role: 'establishes_status', retrieved: '2026-12-07', quote: 'The authority orders the company to comply (sample).' }],
  check: { status: 'passed', notes: 'quotes found (sample)', date: '2026-12-07' }, block: '2026-09-07..2026-12-07', ...o });
const incident = (id: string, o: Record<string, unknown> = {}): ResearchLine => ({
  id, title: `Case ${id}`, summary: 'A public body used an automated system to select people for checks. A court found that the selection was unlawful and ordered the body to stop using it in that form.',
  what_the_system_did: 'It scored claimants for risk and selected files for manual checks.', country: 'NL', date_start: '2014', date_key: '2021-03-01', sector: 'social_benefits',
  system_type: 'risk_scoring_or_fraud_detection', ai_involved: 'rule_based_automation', deployer: 'Example Benefits Office', deployer_type: 'public_body', harm_types: ['discrimination'],
  legal_status: 'final_court_ruling', status_as_of: '2021-03-01', evidence_grade: 'A', timeline: [{ date: '2021-03-01', event: 'The court rules.', source: 0 }],
  sources: [{ url: `https://court.example.org/doc-${id}`, title: 'Ruling (sample)', publisher: 'Example Court', type: 'court_ruling', retrieved: '2026-12-07', quote: 'The selection was unlawful (sample).' }],
  check: { status: 'passed' }, block: '2025', ...o });
const register = (id: string, o: Record<string, unknown> = {}): ResearchLine => ({
  id, jurisdiction: 'NL', level: 'national', public_body: 'Sample Ministry', name_original: `Sample system ${id}`, entry_url: `https://register.example.org/entries/${id}`,
  register_name: 'Sample algorithm register', status: 'in_use', sources: [{ url: `https://register.example.org/entries/${id}`, retrieved: '2026-12-07' }], check: { status: 'passed' }, ...o });
const law = (id: string, o: Record<string, unknown> = {}): ResearchLine => ({
  id, title: `Sample AI Act ${id}`, country: 'SE', kind: 'legal', subtype: 'law', status: 'in_force', official_url: `https://gazette.example.org/acts/${id}`, adopted_on: '2026-03-01',
  quotes: { status: 'This act enters into force on 1 March 2026 (sample).' }, sources: [{ url: `https://gazette.example.org/acts/${id}`, title: 'Act (sample)', quote: 'This act enters into force on 1 March 2026 (sample).', retrieved: '2026-12-07' }],
  check: { status: 'passed', date: '2026-12-07' }, ...o });

function batch(lines: unknown[], gate: string | null): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p3-'));
  const f = path.join(dir, 'batch-1.jsonl');
  fs.writeFileSync(f, lines.map((l) => (typeof l === 'string' ? l : JSON.stringify(l))).join('\n') + '\n');
  if (gate) fs.writeFileSync(path.join(dir, 'batch-1-check.md'), `# Check of batch 1\n\n10% check gate: ${gate}.\n`);
  return f;
}

describe('research importer: mapping of each dataset into its existing tables', () => {
  it('routes every research dataset to an existing target', () => {
    expect(RESEARCH_DATASETS).toHaveLength(8);
    const t = (d: any, x: ResearchLine = {}) => { const r = targetOf(d, x); return `${r.kind}:${r.dataset}`; };
    expect(t('enforcement')).toBe('scaffold:enforcement');
    expect(t('remedy')).toBe('scaffold:accountability');
    expect(t('evaluation-audit')).toBe('scaffold:evaluations');
    expect(t('incidents')).toBe('incident:incident-map');
    expect(t('law-standards')).toBe('law:law-and-standards');
    expect(t('algorithm-register', { name_original: 'x' })).toBe('register:algorithm-register');
    expect(t('algorithm-register', { record_dataset: 'impact-assessments' })).toBe('scaffold:impact-assessments');
    expect(t('algorithm-register', { assessment_type: 'dpia' })).toBe('scaffold:impact-assessments');
    expect(t('rules-in-practice', { part: 'standards' })).toBe('scaffold:standards-implementation');
    expect(t('rules-in-practice', { standard_reference: 'ISO/IEC 42001' })).toBe('scaffold:standards-implementation');
    expect(t('rules-in-practice', { indicator_id: 'GOV-1' })).toBe('governance:governance-implementation');
    expect(t('rules-in-practice', { part: 'state-duties' })).toBe('unsupported:state-duties');   // no coded duty named: reported, never guessed
    expect(t('rules-in-practice', { existing_duty_id: 'SD-eu-ai-act-009', delivery_status: 'partly' })).toBe('state-duty:state-duties');
    expect(t('rules-in-practice', { existing_duty_id: 'new', delivery_status: 'done' })).toBe('unsupported:state-duties');   // a new duty: codebook release
    expect(t('rules-in-practice', { existing_duty_id: 'SD-eu-ai-act-039 (related: transparency obligations)', delivery_status: 'done' })).toBe('unsupported:state-duties');
    expect(t('rules-in-practice', {})).toBe('unsupported:rules-in-practice');
    expect(t('observatories')).toBe('scaffold:observatory-developments');
    expect(t('observatories', { record_dataset: 'safety-frameworks' })).toBe('scaffold:safety-frameworks');
    expect(t('observatories', { record_dataset: 'commitments-tracker' })).toBe('unsupported:commitments-tracker');
  });

  it('maps spec field names and synonyms, keeps quotes as claims, and reports values a field cannot take', () => {
    const tE = targetOf('enforcement', {});
    const x = cleanLine(aliased(tE, enf('a', { country: 'US-CA', procedural_status: 'Final decision', finding: 'maybe' })), requiredOf(tE)).line;
    expect(x).toMatchObject({ authority_name: 'Sample DPA', decided_on: '2026-05-04', country: 'US', jurisdiction: 'US-CA' });
    expect(x.official_decision_url).toBe('https://dpa.example.org/decisions/a.pdf');
    const m = mapScaffold(tE.def!, x);
    expect(m.fields).toMatchObject({ authority_name: 'Sample DPA', decided_on: '2026-05-04', procedural_status: 'final_decision', date_key: '2026-05-04', status_as_of: '2026-06-01' });
    expect(m.fields.finding).toBeUndefined();
    expect(m.issues.join()).toMatch(/finding/);
    expect(m.claims).toEqual([expect.objectContaining({ field: 'outcome', source_index: 0 })]);
    for (const [d, extra] of [['remedy', { mechanism_type: 'human_review', institution: 'Sample ombuds' }], ['evaluation-audit', { evaluator: 'Sample institute', system: 'Sample model', evaluation_type: 'audit' }],
      ['observatories', { observatory: 'ai-safety', kind: 'evaluation', date: '2026-11-02', url: 'https://ai.example.org/note' }]] as const) {
      const t = targetOf(d as any, extra as any);
      const y = cleanLine(aliased(t, { title: 'Sample', country: 'GB', ...extra } as any), requiredOf(t)).line;
      const mm = mapScaffold(t.def!, y);
      expect(Object.keys(mm.fields).length, d).toBeGreaterThan(2);
      expect(mm.issues, d).toEqual([]);
    }
  });

  it('evaluations: types untyped sources, maps life sciences to "other", and stores no statement for independence "not stated"', () => {
    const t = targetOf('evaluation-audit', {});
    const y = cleanLine(aliased(t, { title: 'Sample', country: 'GB', evaluator_name: 'Sample institute', system_name: 'Sample model', sector: 'life_sciences',
      independence: 'not_stated', independence_text: 'We worked with the developer.', independence_source: 'https://metr.example.org/r', report_url: 'https://metr.example.org/r',
      quotes: { independence_text: 'We worked with the developer.' },
      sources: [{ url: 'https://metr.example.org/r', quote: 'We worked with the developer.' }, { url: 'https://www.nist.gov/x' }, { url: 'https://blog.example.com/y' }] } as any), requiredOf(t)).line;
    const m = mapScaffold(t.def!, y);
    expect(m.fields).toMatchObject({ sector: 'other', independence: 'not_stated' });
    expect(m.fields.independence_text).toBeUndefined();
    expect(m.fields.independence_source).toBeUndefined();
    expect(m.claims.some((c) => c.field === 'independence_text')).toBe(false);
    expect(m.sources.map((s) => [s.source_type, s.role])).toEqual([['evaluation_report', 'establishes_status'], ['authority_publication', 'supporting'], ['other', 'supporting']]);
    expect(m.issues).toEqual([]);
  });

  it('cleans links and dates, and refuses lines without required fields or a usable source', () => {
    expect(cleanUrl('https://user:pw@example.org/x')).toBeNull();
    expect(cleanUrl('ftp://example.org/x')).toBeNull();
    expect(cleanUrl('https://example.org/a?utm_source=n&id=3#top')).toBe('https://example.org/a?id=3');
    expect(urlKey('http://www.Example.org/a/')).toBe(urlKey('https://example.org/a'));
    expect(cleanDate('7 December 2026')).toBe('2026-12-07');
    expect(cleanDate('December 7, 2026')).toBe('2026-12-07');
    expect(cleanDate('2026-12-07T10:00:00Z')).toBe('2026-12-07');
    expect(cleanDate('2026-02-30')).toBeNull();
    expect(cleanDate('2025')).toBe('2025');
    expect(blockStart('2026-09-07..2026-12-07')).toBe('2026-09-07');
    expect(blockStart('2025')).toBe('2025-01-01');
    expect(blockStart('2026-Q3')).toBe('2026-07-01');
    const t = targetOf('enforcement', {});
    const bad = cleanLine(aliased(t, enf('b', { respondent_name: null, sources: [{ url: 'not a link' }], decision_date: 'soon' })), requiredOf(t));
    expect(bad.errors.join()).toMatch(/respondent_name/);
    expect(bad.errors.join()).toMatch(/usable web address/);
    expect(bad.issues.join()).toMatch(/decided_on.*not a date/);
  });

  it('a required field written null with its reason code (rule C4) is imported empty and held, not invalid', () => {
    const t = targetOf('enforcement', {});
    const coded = cleanLine(aliased(t, enf('c', { country: null, missing: { country: 'not_found' } } as any)), requiredOf(t));
    expect(coded.errors.join()).not.toMatch(/country/);
    expect(coded.issues.join()).toMatch(/country: not given by the sources \(not_found\)/);
    const bare = cleanLine(aliased(t, enf('d', { country: null } as any)), requiredOf(t));
    expect(bare.errors.join()).toMatch(/required field missing: country/);
  });

  it('decides under decision P: passed → published; uncertain, held reason, private person, gate → held; failed → dropped', () => {
    expect(decide(enf('a'), { gate: 'passed' })).toMatchObject({ publish: true, drop: null });
    expect(decide(enf('a', { check: { status: 'not_sampled' } }), { gate: 'passed' }).publish).toBe(true);
    expect(decide(enf('a', { check: { status: 'not_sampled' } }), { gate: 'not_recorded' }).publish).toBe(false);
    expect(decide(enf('a', { check: { status: 'uncertain', notes: 'amount unclear' } }), { gate: 'passed' }).holdReasons.join()).toMatch(/uncertain.*amount unclear/);
    expect(decide(enf('a', { held_reason: 'pending appeal' }), { gate: 'passed' }).holdReasons).toContain('pending appeal');
    expect(decide(enf('a', { names_private_individual: true }), { gate: 'passed' }).holdReasons.join()).toMatch(/private individual/);
    expect(decide(enf('a'), { gate: 'failed' }).holdReasons.join()).toMatch(/GATE FAILED/);
    expect(decide(enf('a', { held_reason: 'GATE FAILED' }), { gate: 'passed' }).publish).toBe(false);
    expect(decide(enf('a', { check: { status: 'failed', notes: 'no such decision' } }), { gate: 'passed' }).drop).toMatch(/no such decision/);
    expect(decide(enf('a', { check: null }), { gate: 'passed' }).holdReasons.join()).toMatch(/no result of the independent check/);
    expect(decide(enf('a'), { gate: 'passed', issues: ['x: not a date'] }).publish).toBe(false);
  });

  it('pre-checks duplicates by source address or by title + date + jurisdiction', () => {
    const t = targetOf('enforcement', {});
    const idx = { urls: new Map([[urlKey(DEC)!, 'EN-1']]), keys: new Map([[dupKey('Same title', '2026-05-04', 'NL')!, 'EN-2']]) };
    expect(findDuplicate(idx, { official_decision_url: 'http://www.dpa.example.org/decisions/2026-17.pdf' }, t)).toBe('EN-1');
    expect(findDuplicate(idx, { title: 'Same  title!', decided_on: '2026-05-04', country: 'NL', sources: [{ url: 'https://other.example.org/' }] }, t)).toBe('EN-2');
    expect(findDuplicate(idx, { title: 'Same title', decided_on: '2026-05-04', country: 'BE', sources: [{ url: 'https://other.example.org/' }] }, t)).toBeNull();
  });
});

describe('research importer: import under decision P', () => {
  it('enforcement: publishes passed records with the not-yet-reviewed label, holds the rest with the reason, drops failed ones into the report; dedupe and idempotency', async () => {
    const { db } = await setup();
    const f = batch([enf('e1'), enf('e2', { check: { status: 'uncertain', notes: 'amount unclear' } }), enf('e3', { check: { status: 'failed', notes: 'no such decision' } }),
      enf('e4', { held_reason: 'pending appeal: unproven' }), enf('e5', { official_decision_url: 'https://dpa.example.org/decisions/e1.pdf', sources: [{ url: 'https://dpa.example.org/decisions/e1.pdf', retrieved: '2026-12-07' }] }),
      enf('e6', { respondent_name: null }), 'not json', enf('e7', { finding: 'maybe' })], 'passed');
    const r = await runResearchImport(db, 'enforcement', f, { after: false });
    expect(r.counts).toMatchObject({ published: 1, held: 3, dropped: 1, duplicate: 1, invalid: 2 });
    const pub = r.results.find((x) => x.outcome === 'published')!;
    const row = (await db.query<any>(`SELECT state, approval_basis, approved_by_staff FROM obs_records WHERE id = $1`, [pub.id])).rows[0];
    expect(row).toMatchObject({ state: 'published', approval_basis: 'owner_decision', approved_by_staff: null });
    expect((await db.query(`SELECT value FROM ev_verification WHERE current AND subject_id = $1 AND dimension = 'human_review'`, [pub.id])).rows[0]).toEqual({ value: 'bulk_published_no_individual_review' });
    // held: imported unpublished, in the review list with the reason
    const holds = (await db.query<any>(`SELECT h.reason, o.state FROM pub_holds h JOIN obs_records o ON o.id = h.subject_id WHERE h.dataset = 'enforcement' AND h.state = 'held' ORDER BY h.reason`)).rows;
    expect(holds).toHaveLength(3);
    expect(holds.every((h) => h.state !== 'published')).toBe(true);
    expect(holds.map((h) => h.reason).join(' | ')).toMatch(/uncertain/);
    expect(holds.map((h) => h.reason).join(' | ')).toMatch(/pending appeal/);
    expect(holds.map((h) => h.reason).join(' | ')).toMatch(/finding/);
    // failed: never imported, in the report with the reason; the duplicate names the record it repeats
    const rep = JSON.parse(fs.readFileSync(r.report!, 'utf8'));
    expect(rep.dropped_or_not_imported.find((x: any) => x.outcome === 'dropped').reason).toMatch(/no such decision/);
    expect(rep.dropped_or_not_imported.find((x: any) => x.outcome === 'duplicate').reason).toMatch(/already there/);
    expect((await db.query(`SELECT 1 FROM obs_records WHERE key = 'research:enforcement:e3'`)).rows).toHaveLength(0);
    // a second run creates nothing; an existing record is found as a duplicate from a new line
    const again = await importResearchFile(db, 'enforcement', f);
    expect(again.counts).toMatchObject({ published: 0, held: 0, existing: 4 });
    const dupe = await importResearchFile(db, 'enforcement', batch([enf('e9', { official_decision_url: 'https://www.dpa.example.org/decisions/e1.pdf', sources: [{ url: 'https://dpa.example.org/decisions/e1.pdf' }] })], 'passed'));
    expect(dupe.counts.duplicate).toBe(1);
  });

  it('holds every record of a batch whose gate failed or is not recorded; a dry run writes nothing', async () => {
    const { db } = await setup();
    const failed = await importResearchFile(db, 'enforcement', batch([enf('g1'), enf('g2')], 'FAILED'));
    expect(failed).toMatchObject({ gate: 'failed' });
    expect(failed.counts).toMatchObject({ published: 0, held: 2 });
    const dry = await importResearchFile(db, 'enforcement', batch([enf('d1')], 'passed'), { dryRun: true });
    expect(dry.counts.published).toBe(1);
    expect((await db.query(`SELECT 1 FROM obs_records WHERE key = 'research:enforcement:d1'`)).rows).toHaveLength(0);
    expect((await db.query(`SELECT 1 FROM obs_records WHERE dataset = 'enforcement' AND state = 'published'`)).rows).toHaveLength(0);
  });

  it('incidents: im_cases published by the import actor (bulk label) or held in review with the reason', async () => {
    const { db } = await setup();
    const r = await importResearchFile(db, 'incidents', batch([incident('i1'), incident('i2', { check: { status: 'uncertain' } }), incident('i3', { harm_types: [] })], 'passed'));
    expect(r.counts).toMatchObject({ published: 1, held: 1, invalid: 1 });
    const rows = (await db.query<any>(`SELECT state, published_by, hold_reason FROM im_cases ORDER BY key`)).rows;
    expect(rows[0]).toMatchObject({ state: 'published', published_by: expect.stringMatching(/^import/) });
    expect(rows[1].state).toBe('in_review');
    expect(rows[1].hold_reason).toMatch(/uncertain/);
    expect(r.complete_back_to).toBe('2025-01-01');
  });

  it('incidents: a start date the source does not state is left empty and the case held, never guessed (rule 7)', async () => {
    const { db } = await setup();
    const r = await importResearchFile(db, 'incidents', batch([incident('n1', { date_start: 'not stated' })], 'passed'));
    expect(r.counts).toMatchObject({ held: 1, invalid: 0 });
    const row = (await db.query<any>(`SELECT state, date_start, date_key, year, hold_reason FROM im_cases`)).rows[0];
    expect(row).toMatchObject({ state: 'in_review', date_start: null, date_key: '2021-03-01', year: 2021 });
    expect(row.hold_reason).toMatch(/start date .*not stated/);
    expect((await importResearchFile(db, 'incidents', batch([incident('n1', { date_start: 'not stated' })], 'passed'))).counts).toMatchObject({ existing: 1, duplicate: 0 });
  });

  it('algorithm register: registers a new source, lists checked entries, hides held ones with the reason', async () => {
    const { db } = await setup();
    const r = await importResearchFile(db, 'algorithm-register', batch([register('r1'), register('r2', { held_reason: 'entry text not read' })], 'passed'));
    expect(r.counts).toMatchObject({ published: 1, held: 1 });
    const rows = (await db.query<any>(`SELECT name_original, hidden_at IS NOT NULL AS hidden, hidden_reason, source_id FROM algo_systems WHERE notes LIKE '%Phase 3 research%' ORDER BY name_original`)).rows;
    expect(rows.map((x) => x.hidden)).toEqual([false, true]);
    expect(rows[1].hidden_reason).toMatch(/entry text not read/);
    expect((await db.query(`SELECT 1 FROM algo_sources WHERE id = $1`, [rows[0].source_id])).rows).toHaveLength(1);
    expect((await importResearchFile(db, 'algorithm-register', batch([register('r1')], 'passed'))).counts.duplicate).toBe(1);
  });

  it('algorithm register: "not stated" stays empty in free-text and date fields, and an aipolicy translation is kept out of name_en', async () => {
    const { db } = await setup();
    await importResearchFile(db, 'algorithm-register', batch([register('t1', { start_date: 'not stated', subnational_unit: 'not stated', developer_type: 'not stated', name_en: 'Reminder letters',
      translation: { marked: 'translation: aipolicy', from: 'nl', name_en: 'Reminder letters', description_en: 'Sends reminder letters (sample).' } })], 'passed'));
    const row = (await db.query<any>(`SELECT start_date, subnational_unit, developer_type, name_en, notes FROM algo_systems WHERE notes LIKE '%Phase 3 research%'`)).rows[0];
    expect(row).toMatchObject({ start_date: null, subnational_unit: null, developer_type: 'not_stated', name_en: null });
    expect(row.notes).toMatch(/English name \(translation: aipolicy\): Reminder letters/);
  });

  it('algorithm register: entries sharing one PDF are not duplicates; same body + name is; short code forms map, unknown codes hold (deep research round 2)', async () => {
    const { db } = await setup();
    const pdf = (id: string, page: number, o: Record<string, unknown> = {}) => register(id, { source_id: 'x-sample-report', source_record_id: id, entry_url: `https://council.example.org/report.pdf#page=${page}`,
      sources: [{ url: `https://council.example.org/report.pdf#page=${page}`, retrieved: '2026-12-08' }], ...o });
    const r = await importResearchFile(db, 'algorithm-register', batch([pdf('p1', 18), pdf('p2', 18, { public_body_type: 'agency' }), pdf('p3', 19, { public_body_type: 'island_council' }),
      pdf('p4', 19, { name_original: 'Sample system p1' })], 'passed'));
    expect(r.counts).toMatchObject({ published: 2, held: 1, duplicate: 1 });
    const rows = (await db.query<any>(`SELECT source_record_id, public_body_type, hidden_reason FROM algo_systems WHERE source_id = 'x-sample-report' ORDER BY source_record_id`)).rows;
    expect(rows.map((x) => x.public_body_type)).toEqual([null, 'agency_or_regulator', null]);
    expect(rows[2].hidden_reason).toMatch(/public_body_type "island_council" is not a register code/);
    expect((await importResearchFile(db, 'algorithm-register', batch([pdf('p1', 18)], 'passed'))).counts).toMatchObject({ existing: 1, duplicate: 0 });
  });

  it('law & standards: a proposal applied by the bulk publication actor, or left pending with its review reasons', async () => {
    const { db } = await setup();
    const r = await importResearchFile(db, 'law-standards', batch([law('l1'), law('l2', { check: { status: 'uncertain' } }), law('l3', { subtype: 'novel' })], 'passed'));
    expect(r.counts).toMatchObject({ published: 1, held: 2 });
    const pub = r.results.find((x) => x.outcome === 'published')!;
    expect((await db.query<any>(`SELECT state, verified_by, analysis_origin FROM intel_records WHERE id = $1`, [pub.id])).rows[0]).toMatchObject({ state: 'published', verified_by: 'Snapshot research-2026-12 publication', analysis_origin: 'editor' });
    const pending = (await db.query<any>(`SELECT review_reasons FROM intel_proposals WHERE origin = 'import:research-2026-12' AND status = 'pending'`)).rows;
    expect(pending).toHaveLength(2);
    expect(pending.flatMap((p) => p.review_reasons).join(' ')).toMatch(/uncertain.*subtype|subtype.*uncertain/);
  });

  it('records "complete back to <date>" per dataset, keeping the earliest', async () => {
    const { db } = await setup();
    const first = await runResearchImport(db, 'enforcement', batch([enf('c1', { block: '2026' })], 'passed'), { report: false });
    // afterwards: verification, search sync, deduplication, coverage and the dataset snapshot ran without an error
    expect(Object.keys(first.after!).sort()).toEqual(['complete_back_to', 'coverage', 'dedup', 'search', 'snapshot', 'verification']);
    expect(JSON.stringify(first.after)).not.toMatch(/"error"/);
    await runResearchImport(db, 'enforcement', batch([enf('c2', { block: '2026-09-07..2026-12-07' })], 'passed'), { report: false });
    const v = (await db.query<any>(`SELECT value FROM settings WHERE key = $1`, [COMPLETE_BACK_TO_KEY])).rows[0].value;
    expect((typeof v === 'string' ? JSON.parse(v) : v).enforcement.date).toBe('2026-01-01');
  });
});

describe('research importer: enforcement batch as the checker writes it (Phase 3, dataset 1)', () => {
  it('reads "Gate: PASSED. 0 of 9 checked records failed" as a pass, and an explicit failed gate as a fail', () => {
    const f = batch([enf('g1')], null);
    fs.writeFileSync(f.replace(/\.jsonl$/, '-check.md'), '# Check\n\n**Gate: PASSED.** 0 of 9 checked records failed (0%; the limit is 10%).\n');
    expect(readGate(f)).toBe('passed');
    fs.writeFileSync(f.replace(/\.jsonl$/, '-check.md'), '# Check\n\nGate: FAILED. 3 of 9 checked records failed; 6 passed.\n');
    expect(readGate(f)).toBe('failed');
  });
  it('maps free-text sanctions to one code (the heaviest measure), "not stated" to empty, and main_date to the main date', () => {
    expect(sanctionCode('administrative fine; compliance order')).toBe('fine');
    expect(sanctionCode('reprimand; processing ban')).toBe('ban');
    expect(sanctionCode('monetary payment for consumer redress (consent order)')).toBe('settlement_payment');
    expect(sanctionCode('none (recommendations only)')).toBe('none');
    expect(sanctionCode('something else entirely')).toBeNull();
    const t = targetOf('enforcement', {} as ResearchLine);
    const x = enf('m1', { decision_date: 'not stated', main_date: '2026-02-11', procedural_status: 'preliminary_finding', finding: 'none', official_decision_url: 'not stated',
      sanction_type: 'not stated', sanction_amount: 'not stated', appeal_status: 'not stated' });
    const cl = cleanLine(aliased(t, x), requiredOf(t));
    expect(cl.errors).toEqual([]);
    expect(cl.issues).toEqual([]);
    const m = mapScaffold(t.def!, cl.line);
    expect(m.issues).toEqual([]);
    expect(m.fields.date_key).toBe('2026-02-11');
    expect(m.fields.sanction_type).toBeUndefined();
    expect(m.fields.appeal_status).toBe('none_known');
    expect(mapScaffold(t.def!, { ...cl.line, appeal_status: 'pending', sanction_type: 'reprimand; processing ban' }).fields).toMatchObject({ appeal_status: 'lodged', sanction_type: 'ban' });
    expect(mapScaffold(t.def!, { ...cl.line, appeal_status: 'none' }).fields.appeal_status).toBe('none_known');
    expect(mapScaffold(t.def!, { ...cl.line, appeal_status: 'possible (the court says the ruling is not final)' }).fields.appeal_status).toBe('possible');
  });
  it('types untyped enforcement sources: the decision address, official hosts as announcements, others as other', () => {
    const src = [{ url: 'https://news.example.com/a', source_type: 'other', role: 'supporting' }, { url: 'https://www.ftc.gov/news/release', source_type: 'other', role: 'supporting' },
      { url: 'https://dpa.example.org/decisions/9.pdf', source_type: 'other', role: 'supporting' }] as any[];
    inferEnforcementSources({ official_decision_url: 'https://dpa.example.org/decisions/9.pdf', action_type: 'regulatory' } as ResearchLine, src);
    expect(src.map((s) => `${s.source_type}/${s.role}`)).toEqual(['other/supporting', 'authority_announcement/supporting', 'official_decision/establishes_status']);
  });
  it('deep research round 2 (Europe): named European authority and court hosts count as official; "not stated" position of an undecided matter', () => {
    const src = [{ url: 'https://www.olg-koeln.nrw.de/behoerde/presse/pm.html', source_type: 'other', role: 'supporting' }, { url: 'https://garanteprivacy.it.example.com/x', source_type: 'other', role: 'supporting' }] as any[];
    inferEnforcementSources({ official_decision_url: 'https://nrwe.justiz.nrw.de/olgs/koeln/j2025/u.html', action_type: 'litigation' } as ResearchLine, src);
    expect(src.map((s) => `${s.source_type}/${s.role}`)).toEqual(['authority_announcement/establishes_status', 'other/supporting']);
    const one = [{ url: 'https://en.agcm.it/en/media/press-releases/2025/12/A576', source_type: 'other', role: 'supporting' }] as any[];
    inferEnforcementSources({ action_type: 'regulatory' } as ResearchLine, one);
    expect(one[0].source_type).toBe('authority_announcement');
    const fl = [{ url: 'https://www.myfloridalegal.com/newsrelease/x', source_type: 'other', role: 'supporting' }] as any[];
    inferEnforcementSources({ action_type: 'litigation' } as ResearchLine, fl);   // round 2 (rest of world): Florida AG's own site
    expect(`${fl[0].source_type}/${fl[0].role}`).toBe('authority_announcement/establishes_status');
    const t = targetOf('enforcement', {} as ResearchLine);
    const x = enf('rp1', { procedural_status: 'investigation', finding: 'none', respondent_position: 'not stated' });
    const cl = cleanLine(aliased(t, x), requiredOf(t));
    expect(mapScaffold(t.def!, cl.line).fields.respondent_position).toBe('No public statement found in the sources consulted.');
    expect(mapScaffold(t.def!, { ...cl.line, procedural_status: 'final_decision', finding: 'violation' }).fields.respondent_position).toBeUndefined();
  });
});

describe('research importer: remedy outcome lines (Phase 3, dataset 4; outcome fields of owner decision 6, migration 391)', () => {
  it('an outcome line without a structured outcome is held with its values in the reason; mechanism lines and other datasets are untouched', () => {
    const t = targetOf('remedy', {} as ResearchLine);
    const r = outcomeIssues(t, { record_kind: 'remedy_outcome', outcome_kind: 'compensation', amount: '365,000', currency: 'USD', related_cases: ['ENF-1'] } as ResearchLine);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatch(/without a structured outcome/);
    expect(r[0]).toMatch(/amount: 365,000 \| currency: USD \| related_cases: ENF-1/);
    expect(outcomeIssues(t, { mechanism_type: 'human_review' } as ResearchLine)).toEqual([]);
    const o = { record_kind: 'remedy_outcome', practical_status: 'observed_in_use', practical_text: 'Paid.', practical_source: 'https://gov.example.org/a', outcome_date: '2026-01-02' } as ResearchLine;
    expect(asMechanism(t, o)).toMatchObject({ practical_status: 'not_assessed', practical_text: null, practical_source: null });
    expect(asMechanism(t, o).outcome_date).toBeUndefined();   // no outcome type: no outcome column is written
    expect(outcomeIssues(t, o)[0]).toMatch(/practical_status: observed_in_use \| practical_text: Paid\./);
    expect(asMechanism(t, { practical_status: 'observed_in_use' } as ResearchLine).practical_status).toBe('observed_in_use');
    expect(outcomeIssues(targetOf('enforcement', {} as ResearchLine), { record_kind: 'remedy_outcome' } as ResearchLine)).toEqual([]);
    // a structured outcome needs an official source cited on the line and a quotation
    const src = { url: 'https://gov.example.org/decision', source_type: 'decision', role: 'establishes the status' };
    const ok = { record_kind: 'remedy_outcome', sources: [src], outcome_type: 'compensation', outcome_source_url: src.url, outcome_source_quote: 'pays EUR 10' } as ResearchLine;
    expect(outcomeIssues(t, ok)).toEqual([]);
    expect(outcomeIssues(t, { ...ok, sources: [{ ...src, source_type: 'press' }] })[0]).toMatch(/without a structured outcome/);
    expect(outcomeIssues(t, { ...ok, outcome_source_quote: null })[0]).toMatch(/without a structured outcome/);
    expect(outcomeIssues(t, { ...ok, outcome_source_url: 'https://elsewhere.example.org/x' })[0]).toMatch(/without a structured outcome/);
    expect(outcomeIssues(t, { ...ok, outcome_left_out: 'court site not readable' })[0]).toMatch(/left out of publication: court site not readable/);
  });
  it('the 8 held outcomes of batch 1: the reviewed sidecar releases the 7 with an official source and quotation; Robodebt stays unpublished', async () => {
    const real = new URL('../data/research-2026-12/p3-remedy/batch-1.jsonl', import.meta.url);
    const lines = fs.readFileSync(real, 'utf8').split('\n').filter(Boolean);
    expect(lines).toHaveLength(8);
    const f = batch(lines, 'PASSED');
    const { db } = await setup();
    const first = await importResearchFile(db, 'remedy', f, {});   // no sidecar yet: all held, as on 8 Dec 2026 00:30
    expect(first.counts).toMatchObject({ published: 0, held: 8 });
    const side = readOutcomeSidecar(fileURLToPath(real));
    expect(side.size).toBe(8);
    fs.copyFileSync(new URL('../data/research-2026-12/p3-remedy/batch-1.outcomes.jsonl', import.meta.url), f.replace(/\.jsonl$/, '.outcomes.jsonl'));
    const r = await importResearchFile(db, 'remedy', f, { recheck: true });
    expect(r.results.filter((x) => x.outcome !== 'held').map((x) => x.reason)).toEqual([null, null, null, null, null, null, null]);
    expect(r.counts).toMatchObject({ published: 7, held: 1, invalid: 0 });
    const held = r.results.find((x) => x.outcome === 'held')!;
    expect(held.reason).toMatch(/uncertain/);
    expect(held.reason).toMatch(/left out of publication: no official source could be read/);
    const rows = (await db.query<any>(`SELECT x.*, o.key, o.state, o.title FROM obs_records o JOIN acc_mechanisms x ON x.id = o.id WHERE o.dataset = 'accountability' AND o.key LIKE 'research:remedy:%'`)).rows;
    const by = (k: string) => rows.find((x) => x.title.includes(k));
    expect(by('Robodebt')).toMatchObject({ state: 'candidate', outcome_type: null, outcome_date: null, outcome_amount: null });
    expect(by('iTutorGroup')).toMatchObject({ state: 'published', outcome_type: 'settlement', outcome_currency: 'USD', outcome_date: '2023-09-11',
      outcome_source_url: 'https://www.eeoc.gov/newsroom/itutorgroup-pay-365000-settle-eeoc-discriminatory-hiring-suit' });
    expect(Number(by('iTutorGroup').outcome_amount)).toBe(365000);
    expect(by('iTutorGroup').outcome_other_types).toEqual(['compensation', 'policy_change']);
    expect(Number(by('fixed compensation').outcome_people_covered)).toBe(22000);
    expect(by('fixed compensation')).toMatchObject({ outcome_type: 'compensation', outcome_currency: 'EUR' });
    expect(by('fixed compensation').outcome_quote_translation).toMatch(/EUR 80 million/);
    expect(by('Social Insurance Agency')).toMatchObject({ state: 'published', outcome_type: 'policy_change', outcome_amount: null, practical_status: 'not_assessed' });
    // every published outcome quotes its source, and that source is cited on the record as an official source
    for (const x of rows.filter((y) => y.state === 'published')) {
      expect(x.outcome_source_quote.length).toBeGreaterThan(10);
      const s = (await db.query<any>(`SELECT source_type FROM obs_sources WHERE record_id = $1 AND url = $2`, [x.id, x.outcome_source_url])).rows[0];
      expect(['decision', 'official_guidance', 'institution_page']).toContain(s?.source_type);
    }
    // the public record page and the downloads carry the outcome (the completeness rule judges it within outcome records)
    const { publicRecord, exportRows, PUB } = await import('../src/modules/observatory/public.js');
    const { ACCOUNTABILITY } = await import('../src/modules/datasets/accountability/definition.js');
    const pub: any = await publicRecord(db, ACCOUNTABILITY, by('iTutorGroup').id);
    expect(pub).toMatchObject({ outcome_type: 'settlement', outcome_currency: 'USD', outcome_date: '2023-09-11', outcome_source_quote: 'iTutorGroup to Pay $365,000 to Settle EEOC Discriminatory Hiring Suit' });
    expect(pub.labels.outcome_type).toBe('Settlement');
    const ex = await exportRows(db, ACCOUNTABILITY, `${PUB} AND o.dataset = 'accountability'`, []);
    for (const c of ['outcome_type', 'outcome_amount', 'outcome_currency', 'outcome_amount_note', 'outcome_people_covered', 'outcome_date', 'outcome_source_url', 'outcome_source_quote']) expect(ex.head).toContain(c);
    const row = ex.data.find((x) => x[0] === by('iTutorGroup').id)!;
    expect(row[ex.head.indexOf('outcome_type')]).toBe('Settlement');
    expect(row[ex.head.indexOf('outcome_amount')]).toBe(365000);
    // the database refuses an outcome value without its type, and an amount without its currency
    const id = by('Social Insurance Agency').id;
    await expect(db.query(`UPDATE acc_mechanisms SET outcome_amount = 5 WHERE id = $1`, [id])).rejects.toThrow(/acc_outcome_amount_currency/);
    await expect(db.query(`UPDATE acc_mechanisms SET outcome_status = 'x' WHERE id = $1`, [by('Robodebt').id])).rejects.toThrow(/acc_outcome_has_its_source/);
    await expect(db.query(`UPDATE acc_mechanisms SET outcome_type = 'reversal' WHERE id = $1`, [id])).rejects.toThrow(/acc_outcome_type_code/);
  });
  it('routes in one law text are not duplicates: same address + same kind + same provision is (deep research round 2)', () => {
    const t = targetOf('remedy', {} as ResearchLine);
    const LAW = 'https://publications.europa.eu/resource/celex/02024R1689-20260727';
    const art85 = routeKey('administrative_complaint', 'Article 85')!;
    const idx = { urls: new Map([[urlKey(LAW)!, 'AM-1'], [`${urlKey(LAW)}#${art85}`, 'AM-1']]), keys: new Map<string, string>(), refs: new Map([['AM-1', art85]]) };
    const line = (type: string, provision: string | null) => ({ mechanism_type: type, legal_basis_provision: provision, sources: [{ url: LAW }] }) as ResearchLine;
    expect(findDuplicate(idx, line('public_reporting', 'Article 87'), t)).toBeNull();
    expect(findDuplicate(idx, line('administrative_complaint', 'Article 110'), t)).toBeNull();
    expect(findDuplicate(idx, line('administrative_complaint', 'Article 85'), t)).toBe('AM-1');
    expect(findDuplicate(idx, line('administrative_complaint', null), t)).toBe('AM-1');   // provision unknown: kept as a duplicate (conservative)
    // a keyword-seeded stub of another kind on the same bill page is not the same route
    const BILL = 'https://leg.colorado.gov/bills/sb26-189';
    const idx2 = { urls: new Map([[urlKey(BILL)!, 'AM-2']]), keys: new Map<string, string>(), refs: new Map([['AM-2', routeKey('access_to_information', null)!]]) };
    expect(findDuplicate(idx2, { mechanism_type: 'human_review', legal_basis_provision: 'C.R.S. section 6-1-1705(1)(a)', sources: [{ url: BILL }] } as ResearchLine, t)).toBeNull();
    // other datasets keep the address rule
    expect(findDuplicate({ urls: new Map([[urlKey(LAW)!, 'EN-1']]), keys: new Map() }, { mechanism_type: 'x', sources: [{ url: LAW }] } as ResearchLine, targetOf('enforcement', {} as ResearchLine))).toBe('EN-1');
  });
});

describe('research importer: remedy routes as deep research round 2 writes them (lock-free retry of 8 Dec 2026)', () => {
  const FILE = new URL('../data/research-2026-12/p3-remedy/deep-r2-remedy.jsonl', import.meta.url);
  const real = fs.readFileSync(FILE, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as ResearchLine);
  it('a source without a role: the official text the legal basis is quoted from establishes the route; role words become codes', () => {
    const t = targetOf('remedy', {} as ResearchLine);
    const m = mapScaffold(t.def!, real[7]!);   // line 8: EDPS, two sources, neither marked
    const est = m.sources.filter((s) => s.role === 'establishes_status');
    expect(est).toHaveLength(1);
    expect(urlKey(est[0]!.url)).toBe(urlKey(real[7]!.legal_basis_source));
    expect(sourceRole('establishes the status')).toBe('establishes_status');
    expect(sourceRole('official decision')).toBe('official_decision');
    expect(sourceRole('whatever')).toBe('supporting');
  });
  it('"kind of body only" carries no name; with no kind it is "not stated"; long quotations are cut; such lines import and publish', async () => {
    const t = targetOf('remedy', {} as ResearchLine);
    expect(mapScaffold(t.def!, real[0]!).fields).toMatchObject({ institution_status: 'kind_only', institution_kind: 'deploying_organisation' });
    expect(mapScaffold(t.def!, real[0]!).fields.institution_name).toBeUndefined();
    expect(mapScaffold(t.def!, real[5]!).fields).toMatchObject({ institution_status: 'not_stated' });   // line 6: kind "not named"
    expect(mapScaffold(t.def!, real[7]!).fields).toMatchObject({ institution_status: 'named', institution_name: 'European Data Protection Supervisor' });
    const { db } = await setup();
    // a quoted passage over the short-quotation limit (300) is cut at a word and marked "…"; "none stated" names its source
    const long = mapScaffold(t.def!, real[1]!).fields.remedies_text as string;
    expect([...long].length).toBeLessThanOrEqual(300);
    expect(long.endsWith(' …')).toBe(true);
    expect(String(real[1]!.remedies_text).replace(/\s+/g, ' ')).toContain(long.slice(0, -2));
    expect(mapScaffold(t.def!, real[30]!).fields).toMatchObject({ legal_basis_status: 'none_stated', legal_basis_source: real[30]!.sources![0]!.url });
    const f = batch([0, 1, 2, 5, 6, 7, 28, 30].map((i) => real[i]), 'PASSED');
    const r = await importResearchFile(db, 'remedy', f, {});
    expect(r.results.map((x) => x.reason).filter(Boolean)).toEqual([]);
    expect(r.counts).toMatchObject({ published: 8, held: 0, invalid: 0 });
  });
});

describe('research importer: international standards (deep research round 2, ISO/IEC and ETSI)', () => {
  it('"country: not stated" with an international jurisdiction is an international record (no country), never refused or guessed', async () => {
    const t = targetOf('law-standards', {} as ResearchLine);
    const iso = law('iso', { country: 'not stated', jurisdiction: 'International (ISO and IEC)', subtype: 'standard', status: 'published', title: 'ISO/IEC 99999:2026 Sample AI standard' });
    expect(aliased(t, iso).country).toBe('INT');
    expect(aliased(t, law('x', { country: 'not stated', jurisdiction: 'Somewhere' })).country).toBeNull();   // not international: missing, reported
    const { db } = await setup();
    const r = await importResearchFile(db, 'law-standards', batch([iso], 'PASSED'), {});
    expect(r.results.map((x) => x.reason).filter(Boolean)).toEqual([]);
    expect(r.counts.published).toBe(1);
    const row = (await db.query<any>(`SELECT country FROM intel_records WHERE title = 'ISO/IEC 99999:2026 Sample AI standard'`)).rows[0];
    expect(row).toBeDefined();
    expect(row.country).toBeNull();
    // a policy document published as a draft (NIST "initial public draft"): "in preparation", not a law's "drafted"
    expect(aliased(t, law('nist', { country: 'US', kind: 'policy', subtype: 'guideline', status: 'drafted' })).status).toBe('in_preparation');
    expect(aliased(t, law('act', { status: 'drafted' })).status).toBe('drafted');
  });
});

describe('research importer: law & standards batch as the checker writes it (Phase 3, dataset 5)', () => {
  const release = 'https://governor.example.org/2026/09/30/signs-ai-bills';
  it('one release announcing several bills is not a duplicate; worded dates, "not stated", references and probable updates are mapped', async () => {
    const { db } = await setup();
    const r = await importResearchFile(db, 'law-standards', batch([
      law('b1', { official_url: release, reference_number: 'SB 1', jurisdiction: 'Example (state)', original_title: 'not stated', applicable_on: 'An order sets 1 May 2027 for the agency to publish rules', responsible_body: 'Example Agency' }),
      law('b2', { official_url: release, reference_number: 'AB 2', ends_on: '2027-01-08 (end of feedback period)' }),
      law('b3', { official_url: release, reference_number: 'AB 2' }),
      law('b4', { kind: 'policy', subtype: 'policy_statement', status: 'published', notes: 'Updates the existing record "Sample standards".' }),
    ], 'passed'));
    expect(r.counts).toMatchObject({ published: 2, duplicate: 1, held: 1 });
    expect(r.results.find((x) => x.research_id === 'b4')!.reason).toMatch(/update of an existing record/);
    const one = (await db.query<any>(`SELECT r.gazette_ref, r.responsibilities, r.original_title, r.applicable_on, r.summary_detail, r.tags FROM intel_records r WHERE r.id = $1`, [r.results.find((x) => x.research_id === 'b1')!.id])).rows[0];
    expect(one).toMatchObject({ gazette_ref: 'SB 1', responsibilities: 'Example Agency', original_title: null, applicable_on: null });
    expect(one.summary_detail).toMatch(/Dates: applicable: An order sets 1 May 2027/);
    expect(one.tags).toContain('subnational');
    const two = (await db.query<any>(`SELECT ends_on::text AS e FROM intel_records WHERE id = $1`, [r.results.find((x) => x.research_id === 'b2')!.id])).rows[0];
    expect(two.e).toBe('2027-01-08');
    const p = (await db.query<any>(`SELECT fields->>'status' AS s FROM intel_proposals WHERE extras->'research'->>'id' = 'b4'`)).rows[0];
    expect(p.s).toBe('adopted');
  });
});

describe('research importer: observatory lines in the shared research shape (Phase 3, briefs 8-11)', () => {
  const base = (o: Record<string, unknown>): ResearchLine => ({ id: 'obs-1', title: 'Sample', jurisdiction: 'US', event_date: '2026-10-01', source_url: 'https://example.org/news/a', source_publisher: 'Sample Lab',
    source_quote: 'We are releasing Sample.', actors: ['Sample Lab'], check: { status: 'passed' }, sources: [{ url: 'https://example.org/news/a', retrieved: '2026-12-07', quote: 'We are releasing Sample.' }], ...o } as ResearchLine);
  const run = (x: ResearchLine) => { const t = targetOf('observatories', x); const c = cleanLine(aliased(t, x), requiredOf(t)); return { t, c, m: mapScaffold(t.def!, c.line) }; };

  it('routes by record_type: models with a model name, strategic measures with a known track, everything else to Field Developments', () => {
    expect(run(base({ observatory: 'Frontier AI & Commitments', tracker: 'models', record_type: 'ai-models', model_name: 'Sample 2' })).t.dataset).toBe('ai-models');
    expect(run(base({ observatory: 'Frontier AI & Commitments', tracker: 'export_controls', record_type: 'strategic-measures', track: 'export_control' })).t.dataset).toBe('observatory-developments');
    expect(run(base({ observatory: 'AI Policy Pipeline', tracker: 'strategies', record_type: 'strategic-measures', track: 'investment', amount_text: 'EUR 1 billion', currency: 'EUR' })).t.dataset).toBe('strategic-measures');
    // an investment line with no amount and currency stated (a law creating a special account) is a dated development (ogm_track_fields)
    expect(run(base({ observatory: 'AI Policy Pipeline', tracker: 'strategies', record_type: 'strategic-measures', track: 'investment' })).t.dataset).toBe('observatory-developments');
    expect(run(base({ observatory: 'AI Policy Pipeline', tracker: 'strategies', record_type: 'strategic-measures' })).t.dataset).toBe('observatory-developments');
    expect(run(base({ observatory: 'AI & Society', tracker: 'opinion', record_type: 'socioeconomic' })).t.dataset).toBe('observatory-developments');
  });

  it('codes observatory, kind, evidence status and weights by fixed tables; unknown facts go to the summary, "not stated" stays empty', () => {
    const d = run(base({ observatory: 'AI Policy Pipeline', tracker: 'consultations', record_type: 'observatory-developments', kind: 'consultation', evidence_status: 'official record',
      status: 'open', closes_on: '2027-01-08', upcoming_date: '2027-01-08 (within 60 days)' }));
    expect(d.c.issues).toEqual([]);
    expect(d.m.issues).toEqual([]);
    expect(d.m.fields).toMatchObject({ observatory: 'ai-geopolitics', kind: 'framework_or_policy', evidence_status: 'official_record', event_date: '2026-10-01' });
    expect(String(d.m.fields.summary)).toMatch(/Status: open\. Closes: 2027-01-08\. Next date: 2027-01-08 \(within 60 days\)/);
    expect(d.m.sources[0]).toMatchObject({ source_type: 'official_page', role: 'establishes_status' });
    const risk = run(base({ observatory: 'AI Safety & Risk', tracker: 'assessments', record_type: 'ai-risk', kind: 'official risk assessment / evaluation', evidence_status: 'official record' }));
    expect(risk.m.fields).toMatchObject({ observatory: 'ai-risk', kind: 'evaluation' });
    const m = run(base({ observatory: 'Frontier AI & Commitments', tracker: 'models', record_type: 'ai-models', kind: 'model release', model_name: 'Sample 2', developer: 'Sample Lab',
      announced_on: '2026-10-01', weights_access: 'open weights (stated as an "open model")', licence_stated: 'not stated', model_card_url: 'not stated (a card is referred to)', modalities: ['text', 'image'] }));
    expect(m.c.issues).toEqual([]);
    expect(m.m.issues).toEqual([]);
    expect(m.m.fields).toMatchObject({ model_name: 'Sample 2', developer_name: 'Sample Lab', weights_access: 'open_weights', modalities: ['text', 'image'], modalities_source_url: 'https://example.org/news/a',
      weights_source_url: 'https://example.org/news/a', announcement_url: 'https://example.org/news/a' });
    expect(m.m.fields.licence_stated).toBeUndefined();
    expect(m.m.fields.model_card_url).toBeUndefined();
    expect(m.m.sources[0]!.source_type).toBe('developer_announcement');
    const s = run(base({ observatory: 'Frontier AI & Commitments', tracker: 'export_controls', record_type: 'strategic-measures', track: 'investment', amount_text: 'USD 2 billion', amount_value: 2000000000, currency: 'USD', status: 'proposed (comment period closed)',
      evidence_status: 'official record', actors: ['Office of Sample, US Department of the Treasury'], document_number: '2026-1', source_url: 'https://www.federalregister.gov/documents/2026/10/26/x',
      sources: [{ url: 'https://www.federalregister.gov/documents/2026/10/26/x', retrieved: '2026-12-07' }] }));
    expect(s.m.issues).toEqual([]);
    expect(s.m.fields).toMatchObject({ track: 'investment', jurisdiction: 'US', fr_document_number: '2026-1', evidence_status: 'official_record', amount_text: 'USD 2 billion', amount_value: 2000000000, currency: 'USD' });
    expect(s.m.fields.status).toBeUndefined();   // "proposed" is not a coded status: kept as written in the summary, never guessed
    expect(String(s.m.fields.summary)).toMatch(/Status: proposed/);
    expect(s.m.sources[0]!.source_type).toBe('official_record');
  });

  it('holds a line the research marks as a possible duplicate of an existing record', () => {
    const { t, c } = run(base({ observatory: 'Frontier AI & Commitments', record_type: 'ai-models', model_name: 'Sample 2', possible_duplicate_of: 'existing record "Sample 2"' }));
    expect(outcomeIssues(t, c.line).join()).toMatch(/possible duplicate/);
    const { t: t2, c: c2 } = run(base({ observatory: 'AI & Society', record_type: 'socioeconomic', possible_duplicate_of: null }));
    expect(outcomeIssues(t2, c2.line)).toEqual([]);
  });
});

describe('research import: several evaluations in one report (deep research, thin sections, 8 Dec 2026)', () => {
  it('the same report address with another system is not a duplicate; the same report and system is', () => {
    const t = targetOf('evaluation-audit', { system_name: 'X' } as ResearchLine);
    expect(t.dataset).toBe('evaluations');
    const REPORT = 'https://www.example-audit.nl/report-2026';
    const idx = { urls: new Map([[urlKey(REPORT)!, 'EV-1']]), keys: new Map<string, string>(), refs: new Map([['EV-1', systemKey('iTrechter (Dutch police)')!]]) };
    const line = (name: string | null, url = REPORT) => ({ system_name: name, report_url: url, sources: [{ url }] }) as ResearchLine;
    expect(findDuplicate(idx, line("Detecteren risico's (Dutch Customs)"), t)).toBeNull();
    expect(findDuplicate(idx, line('iTrechter  (Dutch police)'), t)).toBe('EV-1');
    expect(findDuplicate(idx, line(null), t)).toBe('EV-1');                              // no system named: never guessed apart
    expect(findDuplicate(idx, line('iTrechter (Dutch police)', 'https://other.example/x'), t)).toBeNull();   // another report
    expect(systemKey('not stated')).toBeNull();
  });
});

describe('research import: several enforcement matters in one annual report (core-countries round 2, 8 Dec 2026)', () => {
  it('the same report address with another respondent is not a duplicate; the same respondent, none named, or a decision address is', () => {
    const t = targetOf('enforcement', {} as ResearchLine);
    expect(t.dataset).toBe('enforcement');
    const REPORT = 'https://www.example-dpa.ch/annual-report-2026.pdf';
    const idx = { urls: new Map([[urlKey(REPORT)!, 'EN-1']]), keys: new Map<string, string>(), refs: new Map([['EN-1', respondentKey('Twitter International Unlimited Company')!]]) };
    const line = (name: string | null, url = REPORT, source_type = 'official_report') => ({ respondent_name: name, official_decision_url: url, sources: [{ url, source_type }] }) as ResearchLine;
    expect(findDuplicate(idx, line('Not named: a company operating an AI service'), t)).toBeNull();
    expect(findDuplicate(idx, line('Not named: a company operating an AI service', REPORT, 'official_decision'), t)).toBe('EN-1');   // one decision, one matter
    expect(findDuplicate(idx, line('Twitter International  Unlimited Company'), t)).toBe('EN-1');
    expect(findDuplicate(idx, line(null), t)).toBe('EN-1');
    expect(respondentKey('not stated')).toBeNull();
  });
});

describe('research import: AI Models releases on one page (deep research round 2, Frontier AI)', () => {
  it('models on one release-notes page are not duplicates; the same model name is; a model update is a model release', () => {
    const t = targetOf('observatories', { record_type: 'ai-models', model_name: 'X' } as ResearchLine);
    expect(t.dataset).toBe('ai-models');
    const PAGE = 'https://docs.example.ai/release-notes';
    const idx = { urls: new Map([[urlKey(PAGE)!, 'MD-1']]), keys: new Map<string, string>(), refs: new Map([['MD-1', modelKey('Voice 3.0')!]]) };
    const line = (name: string, url = PAGE) => ({ model_name: name, sources: [{ url }] }) as ResearchLine;
    expect(findDuplicate(idx, line('Voice Transcribe 2.0'), t)).toBeNull();
    expect(findDuplicate(idx, line('Voice  3.0'), t)).toBe('MD-1');
    expect(findDuplicate(idx, line('voice 3.0', 'https://other.example.ai/post'), t)).toBe('MD-1');
    expect(developmentKind('model update')).toBe('model_release');
    expect(developmentKind('weights access (announced)')).toBe('other');
    expect(developmentKind('product deployment')).toBe('other');
    expect(developmentKind('something new')).toBe('something new');   // unknown: left as written, held
  });
  it('codes the AI Safety & Risk kinds of round 2 (policy of a public body, research, or other)', () => {
    for (const k of ['government measure (announcement)', 'international agreement (memorandum of understanding)', 'call for information',
      'official recommendations', 'international best-practice document', 'international joint statement']) expect(developmentKind(k)).toBe('framework_or_policy');
    expect(developmentKind('government-commissioned evidence review')).toBe('research_milestone');
    expect(developmentKind('international research agenda')).toBe('research_milestone');
    expect(developmentKind('official experiment report')).toBe('evaluation');
    // deep research, Frontier AI chips and compute
    for (const k of ['threshold (reporting requirement, proposed)', 'threshold (investment notification)', 'entity listing (export licence requirement)', 'import tariff on AI chips (Section 232)'])
      expect(developmentKind(k)).toBe('framework_or_policy');
    expect(developmentKind('chip and AI export promotion')).toBe('strategy_or_investment');
    expect(developmentKind('chip export licence (approval)')).toBe('other');
    expect(developmentKind('technology transfer control (prior reporting)')).toBe('framework_or_policy');
    expect(developmentKind('chip deal (government-to-government investment)')).toBe('strategy_or_investment');
    expect(developmentKind('trade investigation (anti-discrimination)')).toBe('other');
    for (const k of ['official explainer / position', 'partnership', 'international cooperation (network meeting)', 'international cooperation (network statement)', 'official status report'])
      expect(developmentKind(k)).toBe('other');
    expect(developmentKind('official risk assessment / statement')).toBe('evaluation');   // earlier rules still win
  });
  it('codes the AI & Society kinds of round 2 (papers and briefs of an international organisation, and government research, are research)', () => {
    for (const k of ['working paper (international organisation)', 'policy brief (international organisation)', 'research brief (international organisation)', 'government research (publication)'])
      expect(developmentKind(k)).toBe('research_milestone');
    expect(developmentKind('public opinion survey')).toBe('statistic');
  });
});

describe('research import: an id reused by two research files (deep research round 2)', () => {
  it('imports the second file\'s line under a file-qualified key instead of counting it as existing', async () => {
    const { db } = await setup();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p3-'));
    const write = (name: string, title: string, url: string) => {
      const f = path.join(dir, name);
      fs.writeFileSync(f, JSON.stringify({ id: 'obs-r2x-001', observatory: 'AI & Society', kind: 'public opinion survey', title, event_date: '2026-11-02', jurisdiction: 'GB',
        evidence_status: 'reported by a third party', source_url: url, source_publisher: 'Sample institute', source_quote: 'Sample finding (sample).',
        sources: [{ url, retrieved: '2026-12-07', quote: 'Sample finding (sample).' }], check: { status: 'passed', date: '2026-12-07' } }) + '\n');
      fs.writeFileSync(f.replace(/\.jsonl$/, '-check.md'), '# Check\n\n10% check gate: passed.\n');
      return f;
    };
    const a = write('deep-r2-a.jsonl', 'Sample survey A on AI use', 'https://stats.example.org/a');
    const b = write('deep-r2-b.jsonl', 'Sample survey B on AI trust', 'https://stats.example.org/b');
    // (the sample source is not an official one, so each line is held, i.e. imported unpublished: still a new record)
    const made = (r: { counts: Record<string, number> }) => (r.counts.published ?? 0) + (r.counts.held ?? 0);
    expect(made(await importResearchFile(db, 'observatories', a))).toBe(1);
    const rb = await importResearchFile(db, 'observatories', b);
    expect(made(rb)).toBe(1);
    expect(rb.counts.existing).toBe(0);
    expect((await db.query(`SELECT 1 FROM obs_records WHERE key = 'research:observatories:deep-r2-b.jsonl:obs-r2x-001'`)).rows).toHaveLength(1);
    // re-runs stay idempotent for both files
    expect((await importResearchFile(db, 'observatories', a)).counts).toMatchObject({ published: 0, held: 0, existing: 1 });
    expect((await importResearchFile(db, 'observatories', b)).counts).toMatchObject({ published: 0, held: 0, existing: 1 });
  });
});

describe('research import: incident update lines (deep research round 2)', () => {
  it('keeps update_to as text (it names an existing case, not a date)', () => {
    const t = targetOf('incidents', {});
    const c = cleanLine(aliased(t, { title: 'Sample', country: 'CA', summary: 'x', date_key: '2026-06-11', update_to: 'Grok on X: existing case (key date 2026-01-26)' } as any), requiredOf(t));
    expect(c.line.update_to).toBe('Grok on X: existing case (key date 2026-01-26)');
    expect(c.issues.join()).not.toMatch(/update_to/);
    expect(cleanLine(aliased(t, { title: 'S', country: 'CA', summary: 'x', date_key: '7 December 2026' } as any), requiredOf(t)).line.date_key).toBe('2026-12-07');
  });
});

describe('research import: owner decision Q (8 Dec 2026, deep research thin sections)', () => {
  it('publishes with decision Q\'s reference when asked, and keeps decision P as the default', async () => {
    const { db } = await setup();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p3-q-'));
    const line = (id: string, url: string) => ({ id, observatory: 'AI Policy Pipeline', record_type: 'observatory-developments', kind: 'framework or policy', tracker: 'consultations',
      title: `UK: Sample AI consultation ${id}`, event_date: '2026-12-08', country: 'GB', jurisdiction: 'United Kingdom (national)', source_publisher: 'GOV.UK', evidence_status: 'official record',
      status: 'open', summary: 'We are consulting on sample proposals for AI chatbots.', source_url: url, source_quote: 'We are consulting on sample proposals for AI chatbots.', actors: ['Sample Department'],
      sources: [{ url, retrieved: '2026-12-08', quote: 'We are consulting on sample proposals for AI chatbots.' }], check: { status: 'passed', date: '2026-12-08' } });
    const write = (name: string, x: unknown) => {
      const f = path.join(dir, name);
      fs.writeFileSync(f, JSON.stringify(x) + '\n');
      fs.writeFileSync(f.replace(/\.jsonl$/, '-check.md'), '# Check\n\n**Gate: PASSED.** 0 of 1 failed.\n');
      return f;
    };
    const q = await importResearchFile(db, 'observatories', write('q.jsonl', line('q-1', 'https://www.gov.uk/government/consultations/sample-q')), { decision: 'Q' });
    const p = await importResearchFile(db, 'observatories', write('p.jsonl', line('p-1', 'https://www.gov.uk/government/consultations/sample-p')));
    expect(q.counts.published).toBe(1);
    expect(p.counts.published).toBe(1);
    const row = async (id: string) => (await db.query<{ approval_basis: string; approval_decision: string; approved_by: string }>(
      `SELECT approval_basis, approval_decision, approved_by FROM obs_records WHERE id = $1`, [id])).rows[0]!;
    const rq = await row(q.results[0]!.id!), rp = await row(p.results[0]!.id!);
    expect(rq.approval_basis).toBe('owner_decision');   // the public label "not yet reviewed by a person"
    expect(rq.approval_decision).toMatch(/Owner decision Q of 8 December 2026/);
    expect(rq.approved_by).toMatch(/decision Q/);
    expect(rp.approval_decision).toMatch(/decision P/);
  });
});

describe('research import: dated steps on one official page (Field Developments, deep research thin sections)', () => {
  it('the same page with a different step date is a different development; the same date is a duplicate', () => {
    const t = targetOf('observatories', { observatory: 'AI Policy Pipeline', record_type: 'observatory-developments' } as ResearchLine);
    expect(t.dataset).toBe('observatory-developments');
    const PAGE = 'https://ai-act-service-desk.ec.europa.eu/en/ai-act/timeline/timeline-implementation-eu-ai-act';
    const idx = { urls: new Map([[urlKey(PAGE)!, 'OD-1']]), keys: new Map<string, string>(), refs: new Map([['OD-1', stepKey('2027-08-02')!]]) };
    const line = (title: string, d: string) => ({ title, event_date: d, jurisdiction: 'EU', source_url: PAGE, sources: [{ url: PAGE }] }) as ResearchLine;
    expect(findDuplicate(idx, line('EU AI Act deadline: Annex III rules apply', '2027-12-02'), t)).toBeNull();
    expect(findDuplicate(idx, line('EU AI Act deadline: sandboxes operational (again)', '2027-08-02'), t)).toBe('OD-1');
    // no step date known for the existing record: the shared page stays a duplicate (never guessed)
    expect(findDuplicate({ ...idx, refs: new Map() }, line('Other', '2027-12-02'), t)).toBe('OD-1');
  });
});

describe('research import: verified_via_proxy lines (deep research thin sections, world slice)', () => {
  it('a line checked through a proxy publishes like a passed one and stores the reader note with its source quote', async () => {
    expect(checkStatus('verified_via_proxy')).toBe('passed');
    const { db } = await setup();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p3-proxy-'));
    const OFFICIAL = 'https://www.camara.cl/legislacion/ProyectosDeLey/tramitacion.aspx?prmBOLETIN=99999-07';
    const PROXY = 'https://opendata.camara.cl/camaradiputados/WServices/WSLegislativo.asmx/retornarProyectoLey?prmNumeroBoletin=99999-07';
    const x = { id: 'px-1', observatory: 'AI Policy Pipeline', record_type: 'observatory-developments', kind: 'framework or policy', tracker: 'bills',
      title: 'Chile: sample bill on artificial intelligence (Boletín 99999-07) introduced', event_date: '2026-11-02', country: 'CL', jurisdiction: 'Chile (national)',
      source_publisher: 'Cámara de Diputadas y Diputados', evidence_status: 'official record', summary: 'A sample bill on artificial intelligence was introduced.',
      source_url: PROXY, source_quote: 'Regula la inteligencia artificial', official_url: OFFICIAL, actors: ['Chamber of Deputies'],
      sources: [{ url: PROXY, retrieved: '2026-12-08', quote: 'Regula la inteligencia artificial', translation: { by: 'aipolicy', text: 'Regulates artificial intelligence' } }],
      proxy_note: `Official source could not be opened automatically; checked via the Chamber of Deputies' own open-data service (opendata.camara.cl). Readers can verify it at ${OFFICIAL}.`,
      check_result: 'verified_via_proxy', check: { status: 'verified_via_proxy', date: '2026-12-08', checked_by: 'independent check' } };
    const p = proxyProvenance(x as ResearchLine)!;
    expect(p.official_url).toBe(OFFICIAL);
    expect(p.proxy_name).toBe("the Chamber of Deputies' own open-data service (opendata.camara.cl)");
    expect(proxyProvenance({ ...x, check: { status: 'passed' }, check_result: 'pass' } as ResearchLine)).toBeNull();
    const f = path.join(dir, 'proxy.jsonl');
    fs.writeFileSync(f, JSON.stringify(x) + '\n');
    fs.writeFileSync(f.replace(/\.jsonl$/, '-check.md'), '# Check\n\n**Gate: PASSED.** 0 of 1 failed.\n');
    const r = await importResearchFile(db, 'observatories', f, { decision: 'Q' });
    expect(r.counts.published).toBe(1);
    const id = r.results[0]!.id!;
    const row = (await db.query<{ check_result: string; official_url: string; proxy_name: string; field: string; translation: string }>(
      `SELECT check_result, official_url, proxy_name, field, translation FROM rec_field_provenance WHERE subject_id = $1`, [id])).rows;
    expect(row).toHaveLength(1);
    expect(row[0]).toMatchObject({ check_result: 'verified_via_proxy', official_url: OFFICIAL, field: 'source_quote', translation: 'Regulates artificial intelligence', proxy_name: "the Chamber of Deputies' own open-data service (opendata.camara.cl)" });
  });
});

describe('research import: one gazette page, the same day, two bills (Field Developments, world slice)', () => {
  it('two bills named on one page and date are different steps; without a bill number on either side they stay a duplicate', () => {
    const t = targetOf('observatories', { observatory: 'AI Policy Pipeline', record_type: 'observatory-developments' } as ResearchLine);
    const PAGE = 'https://gaceta.diputados.gob.mx/Gaceta/66/2026/jul/20260709.html';
    const idx = { urls: new Map([[urlKey(PAGE)!, 'OD-1']]), keys: new Map<string, string>(), refs: new Map([['OD-1', devStepKey('2026-07-09', 'Expediente 7550')!]]) };
    const line = (title: string, bill?: string) => ({ title, event_date: '2026-07-09', jurisdiction: 'Mexico (national)', source_url: PAGE, sources: [{ url: PAGE }], ...(bill ? { bill_number: bill } : {}) }) as ResearchLine;
    expect(findDuplicate(idx, line('Mexico: initiative 8135, deadline extended', 'Expediente 8135 (recitals) / 8136 (resolution)'), t)).toBeNull();
    expect(findDuplicate(idx, line('Mexico: initiative 7550 again', 'Expediente 7550'), t)).toBe('OD-1');
    expect(findDuplicate(idx, line('Mexico: an initiative, no number'), t)).toBe('OD-1');
    // an existing record without a bill number (the database stores none): the same date stays a duplicate
    expect(findDuplicate({ ...idx, refs: new Map([['OD-1', stepKey('2026-07-09')!]]) }, line('Other', 'Expediente 8135'), t)).toBe('OD-1');
  });
});

describe('research import: a development whose first source is another copy (Frontier AI chips)', () => {
  it('a re-run finds the same page and date by the record\'s own source address, not only its first source', async () => {
    const { db } = await setup();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p3-fr-copy-'));
    const FR = 'https://www.federalregister.gov/documents/2024/11/15/2024-99999/sample-rule';
    const GI = 'https://www.govinfo.gov/content/pkg/FR-2024-11-15/html/2024-99999.htm';
    const base = (id: string, title: string) => ({ id, observatory: 'Frontier AI & Commitments', tracker: 'export_controls', record_type: 'strategic-measures', track: 'export_control',
      kind: 'export control', title, event_date: '2024-11-15', country: 'US', jurisdiction: 'US', evidence_status: 'official record', actors: ['Sample Office'],
      source_publisher: 'Federal Register', summary: `${title}.`, source_url: FR, source_quote: 'The sample rule takes effect.',
      sources: [{ url: GI, quote: 'The sample rule takes effect.', retrieved: '2026-12-08' }], check: { status: 'passed', date: '2026-12-08' } });
    const f = path.join(dir, 'fr.jsonl');
    fs.writeFileSync(f.replace(/\.jsonl$/, '-check.md'), '# Check\n\n**Gate: PASSED.** 0 of 2 failed.\n');
    fs.writeFileSync(f, JSON.stringify(base('fr-1', 'United States: sample rule, first provision')) + '\n');
    expect((await importResearchFile(db, 'observatories', f, { decision: 'Q' })).counts.published).toBe(1);
    fs.appendFileSync(f, JSON.stringify(base('fr-2', 'United States: sample rule, second provision')) + '\n');
    const r = await importResearchFile(db, 'observatories', f, { decision: 'Q' });
    expect(r.counts).toMatchObject({ existing: 1, duplicate: 1, published: 0 });
  });
});

describe('research import: AI Security Incidents thin section (re-checks of candidates; one KEV catalog page)', () => {
  const KEV = 'https://www.cisa.gov/known-exploited-vulnerabilities-catalog';
  const si = (id: string, o: Record<string, unknown> = {}) => ({ id, observatory: 'ai-risk', record_dataset: 'ai-security-incidents', title: `Sample incident ${id}`, country: 'US', jurisdiction: 'US',
    source_kind: 'government_advisory', issuer: 'Sample agency', reported_on: '2026-11-18', actor_stated: 'not stated', actor_type: 'not_stated', techniques: ['other'], affected_system: 'Sample AI gateway',
    categories: ['cyber_risk'], status: 'confirmed_by_source', source_url: KEV, source_publisher: 'Sample agency', source_quote: 'The sample gateway contains a vulnerability (sample).',
    sources: [{ url: KEV, retrieved: '2026-12-08', quote: 'The sample gateway contains a vulnerability (sample).' }], check: { status: 'pass', date: '2026-12-08' }, check_result: 'pass', ...o });

  it('entries of one catalog page are told apart by their CVE id; the same page and CVE is a duplicate', () => {
    const t = targetOf('observatories', { record_dataset: 'ai-security-incidents' } as ResearchLine);
    expect(t.dataset).toBe('ai-security-incidents');
    const idx = { urls: new Map([[urlKey(KEV)!, 'SI-1']]), keys: new Map<string, string>(), refs: new Map([['SI-1', cveKey(['CVE-2026-40217', 'CWE-420'])!]]) };
    expect(findDuplicate(idx, si('a', { instrument_ids: ['CVE-2026-59822'] }) as ResearchLine, t)).toBeNull();
    expect(findDuplicate(idx, si('b', { title: 'CISA adds cve-2026-40217 to the catalog' }) as ResearchLine, t)).toBe('SI-1');
    expect(findDuplicate(idx, si('c') as ResearchLine, t)).toBe('SI-1');   // no CVE named: never guessed apart
    expect(cveKey('no id here')).toBeNull();
  });

  it('maps the research\'s source words to the dataset\'s source types; a security company\'s report is never official', () => {
    const src = ['atlas_case_study', 'government_advisory', 'developer_threat_report', 'vendor_security_bulletin', 'primary_threat_report', 'reliable_secondary', 'official_page'].map((t) => ({ url: 'https://x.example/', source_type: t }));
    inferSecuritySources(src as any, { official_report: {}, official_page: {}, developer_report: {}, knowledge_base: {}, other: {} });
    expect(src.map((s) => s.source_type)).toEqual(['knowledge_base', 'official_page', 'developer_report', 'developer_report', 'other', 'other', 'official_page']);
  });

  it('a re-check of a collector candidate corrects and publishes that record (or holds it), never creates a second one', async () => {
    const { db } = await setup();
    const { createRecord } = await import('../src/modules/observatory/store.js');
    const { observatory } = await import('../src/modules/observatory/registry.js');
    const def = observatory('ai-security-incidents')!;
    const mk = async (n: number) => (await createRecord(db, def, { key: `sample:si-${n}`, fields: { title: `Collector candidate ${n}`, source_kind: 'atlas_case_study', issuer: 'MITRE ATLAS', reported_on: '2026-11-01',
      actor_type: 'state_linked', techniques: ['reconnaissance'], categories: ['cyber_risk'], status: 'confirmed_by_source', source_url: `https://atlas.example.org/studies/${n}`, source_quote: 'Sample words.' },
      sources: [{ url: `https://atlas.example.org/studies/${n}`, source_type: 'knowledge_base', quote: 'Sample words.' } as any] }, { name: 'collector (test)', kind: 'system' })).id;
    const a = await mk(1), b = await mk(2);
    const url = (n: number) => `https://atlas.example.org/studies/${n}`;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p3-si-'));
    const f = path.join(dir, 'si.jsonl');
    fs.writeFileSync(f.replace(/\.jsonl$/, '-check.md'), '# Check\n\n**Gate: PASSED.** 0 of 2 failed.\n');
    const lines = [
      si('r-1', { recheck_of: a, recheck_decision: 'publish', possible_duplicate_of: a, source_kind: 'atlas_case_study', source_url: url(1), sources: [{ url: url(1), retrieved: '2026-12-08', quote: 'Sample words.', source_type: 'atlas_case_study' }, { url: 'https://developer.example.org/threat-report', retrieved: '2026-12-08', quote: 'Sample words.', source_type: 'developer_threat_report' }], title: 'Re-checked case 1' }),
      si('r-2', { recheck_of: b, recheck_decision: 'keep_held', possible_duplicate_of: b, source_url: url(2), sources: [{ url: url(2), retrieved: '2026-12-08', quote: 'Sample words.' }], held_reason: 'primary source not readable (sample)', check: { status: 'hold' }, check_result: 'hold' }),
    ];
    fs.writeFileSync(f, lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
    const r = await importResearchFile(db, 'observatories', f, { decision: 'Q' });
    expect(r.results.map((x) => x.reason)).toEqual([null, expect.any(String)]);
    expect(r.counts).toMatchObject({ published: 1, held: 1, duplicate: 0 });
    expect(r.results.map((x) => x.id)).toEqual([a, b]);
    const row = async (id: string) => (await db.query<any>(`SELECT r.state, r.title, r.approval_decision, t.actor_type FROM obs_records r JOIN asi_incidents t ON t.id = r.id WHERE r.id = $1`, [id])).rows[0];
    expect(await row(a)).toMatchObject({ state: 'published', title: 'Re-checked case 1', actor_type: 'not_stated' });
    expect((await row(a)).approval_decision).toMatch(/decision Q/);
    expect((await row(b)).state).toBe('candidate');
    expect((await db.query(`SELECT reason FROM pub_holds WHERE subject_id = $1 AND state = 'held'`, [b])).rows[0]!.reason).toMatch(/not readable/);
    expect((await db.query(`SELECT count(*)::int AS n FROM obs_records WHERE dataset = 'ai-security-incidents'`)).rows[0]!.n).toBe(2);
    const again = await importResearchFile(db, 'observatories', f, { decision: 'Q' });
    expect(again.counts).toMatchObject({ existing: 2, published: 0, held: 0 });
  });
});

describe('research import: safety research outputs → Research Publications (deep research, Safety research thin section)', () => {
  const line = (id: string, o: Record<string, unknown> = {}) => ({
    id, observatory: 'AI Safety & Risk', tracker: 'research', record_type: 'observatory-developments', sub_area: 'research outputs', kind: 'research publication',
    title: `UK AISI research: Sample jailbreak robustness study ${id}`, actors: ['UK AI Security Institute (AISI)'], event_date: '2026-04-10', country: 'GB', jurisdiction: 'GB',
    evidence_status: 'official record', source_url: `https://www.aisi.gov.uk/research/sample-${id}`, source_publisher: 'UK AI Security Institute',
    source_quote: 'We study jailbreak robustness of language models (sample).',
    bibliographic: { title_as_published: `Sample jailbreak robustness study ${id}`, authors: 'withheld', author_organisations: ['UK AI Security Institute (as listed on its research page)'],
      aisi_category: 'Safeguards', landing_url: `https://www.aisi.gov.uk/research/sample-${id}`, arxiv_id: '2602.99999', publication_type: 'preprint', venue: 'arXiv' },
    sources: [{ url: `https://www.aisi.gov.uk/research/sample-${id}`, title: 'Sample', publisher: 'UK AI Security Institute', retrieved: '2026-12-08', quote: 'We study jailbreak robustness of language models (sample).', language: 'en' }],
    missing: { authors: 'withheld' }, check: { status: 'pass', date: '2026-12-08' }, check_result: 'pass', ...o }) as ResearchLine;
  it('routes a publication with its title as published to Research Publications; other research lines stay developments', () => {
    expect(targetOf('observatories', line('a')).dataset).toBe('research-publications');
    expect(targetOf('observatories', line('b', { bibliographic: { authors: 'not stated' } })).dataset).toBe('observatory-developments');
    expect(targetOf('observatories', line('c', { kind: 'research funding call' })).dataset).toBe('observatory-developments');
    const x = aliased(targetOf('observatories', line('d')), line('d'));
    expect(x).toMatchObject({ title: 'Sample jailbreak robustness study d', publication_type: 'preprint', arxiv_id: '2602.99999', authors: [], affiliations: ['UK AI Security Institute'],
      landing_url: 'https://www.aisi.gov.uk/research/sample-d', source_categories: ['Safeguards'], topics_basis: 'keyword_rule', published_on: '2026-04-10' });
    expect((x.sources as any[])[0].source_type).toBe('institution_page');
  });
  it('publishes under decision Q with the withheld authors waived; the same arXiv id is a duplicate', async () => {
    const { db } = await setup();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p3-rp-'));
    const f = path.join(dir, 'rp.jsonl');
    fs.writeFileSync(f, [line('r1'), line('r2', { source_url: 'https://www.aisi.gov.uk/research/other', sources: [{ url: 'https://www.aisi.gov.uk/research/other', retrieved: '2026-12-08', quote: 'x' }] })].map((l) => JSON.stringify(l)).join('\n') + '\n');
    fs.writeFileSync(f.replace(/\.jsonl$/, '-check.md'), '# Check\n\n**Gate: PASSED.** 0 of 2 failed.\n');
    const r = await importResearchFile(db, 'observatories', f, { decision: 'Q' });
    expect(r.results.map((x) => x.outcome)).toEqual(['published', 'duplicate']);
    const row = (await db.query<any>(`SELECT o.state, o.approval_decision, t.authors, t.arxiv_id, o.approval_checklist FROM obs_records o JOIN rp_publications t ON t.id = o.id WHERE o.id = $1`, [r.results[0]!.id])).rows[0];
    expect(row.state).toBe('published');
    expect(row.approval_decision).toMatch(/decision Q/);
    expect(row.authors).toEqual([]);
    expect(JSON.stringify(row.approval_checklist)).toMatch(/"waived_required":\["authors"\]/);
  });
});

describe('research import: survey results → Public Opinion on AI (deep research, AI & Society thin section "opinion")', () => {
  const PDF = 'https://www.example-polls.org/ai-monitor-2026.pdf';
  const line = (id: string, o: Record<string, unknown> = {}) => ({
    id, observatory: 'AI & Society', tracker: 'opinion', record_type: 'socioeconomic', record_dataset: 'public-opinion-ai', kind: 'public opinion survey',
    title: `Sample AI Monitor 2026: GB, 60% agree ${id}`, country: 'GB', jurisdiction: 'GB', survey: 'Sample AI Monitor 2026', organisation: 'Sample Polls', actors: ['Sample Polls'],
    question_key: 'sample26-understand-ai', question_wording: 'I have a good understanding of what artificial intelligence is', answer: 'Agree',
    field_start: '2026-03-20', field_end: '2026-04-03', published_on: '2026-06-02', sample_stated: '1,000 adults', result_value: 60, result_text: '60%', result_other: 'Disagree: 30%',
    method: 'online panel', source_url: PDF, source_quote: 'Great Britain 60% 30%', evidence_status: 'primary topline published by the polling organisation',
    sources: [{ url: PDF, retrieved: '2026-12-08', quote: 'Great Britain 60% 30%', source_type: 'survey_report', role: 'primary' }], missing: {}, check: { status: 'pass', date: '2026-12-08' }, ...o }) as ResearchLine;
  it('keeps the survey fields; many results of one report are told apart by question, country and answer', () => {
    const t = targetOf('observatories', line('a'));
    expect(t.dataset).toBe('public-opinion-ai');
    const x = aliased(t, line('a'));
    expect(x).toMatchObject({ survey: 'Sample AI Monitor 2026', question_key: 'sample26-understand-ai', answer: 'Agree', result_value: 60, result_text: '60%', published_on: '2026-06-02', source_url: PDF });
    const idx = { urls: new Map([[urlKey(PDF)!, 'PO-1']]), keys: new Map<string, string>(), refs: new Map([['PO-1', findingKey('sample26-understand-ai', 'GB', 'Agree')!]]) };
    expect(findDuplicate(idx, aliased(t, line('b', { country: 'FR', jurisdiction: 'FR' })), t)).toBeNull();          // another country
    expect(findDuplicate(idx, aliased(t, line('c', { answer: 'Disagree' })), t)).toBeNull();                             // another answer
    expect(findDuplicate(idx, aliased(t, line('d', { title: 'other title' })), t)).toBe('PO-1');                         // the same result
  });
  it('imports under decision Q; a result whose report does not publish the question wording is not imported (database rule spo_as_published)', async () => {
    const { db } = await setup();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p3-po-'));
    const f = path.join(dir, 'po.jsonl');
    fs.writeFileSync(f, [line('p1'), line('p2', { country: 'FR', jurisdiction: 'FR', title: 'Sample FR' }), line('p3', { country: 'DE', jurisdiction: 'DE', title: 'Sample DE', question_wording: 'not stated', missing: { question_wording: 'not_found' } })]
      .map((l) => JSON.stringify(l)).join('\n') + '\n');
    fs.writeFileSync(f.replace(/\.jsonl$/, '-check.md'), '# Check\n\n**Gate: PASSED.** 0 of 3 failed.\n');
    const r = await importResearchFile(db, 'observatories', f, { decision: 'Q' });
    // the line stays in its research file as a lead; the wording is never guessed and the record is never stored without it
    expect(r.results.map((x) => x.outcome)).toEqual(['published', 'published', 'invalid']);
    expect(r.results[2]!.reason).toMatch(/spo_as_published/);
    const row = (await db.query<any>(`SELECT o.state, o.approval_decision, t.question_wording, t.result_text FROM obs_records o JOIN spo_findings t ON t.id = o.id WHERE o.id = $1`, [r.results[0]!.id])).rows[0];
    expect(row).toMatchObject({ state: 'published', question_wording: 'I have a good understanding of what artificial intelligence is', result_text: '60%' });
    expect(row.approval_decision).toMatch(/decision Q/);
  });
});

describe('research importer: AI & Society economy slice (deep research, thin sections, 8 Dec 2026)', () => {
  it('maps the research\'s source words to Field Developments and socioeconomic source types; an abstract mirror is never official', () => {
    const dev = ['official_table', 'press_release', 'official_document', 'survey_report', 'news', 'bibliographic_database', 'secondary_reprint', 'made_up', 'official_page'].map((t) => ({ url: 'https://x.example/', source_type: t }));
    inferObservatorySources('observatory-developments', dev as any, { actor_announcement: {}, official_page: {}, official_record: {}, press: {}, research: {}, other: {} });
    expect(dev.map((s) => s.source_type)).toEqual(['official_page', 'actor_announcement', 'official_page', 'official_page', 'press', 'research', 'other', 'other', 'official_page']);
    const sei = ['statistical_api', 'official_page', 'bibliographic_database'].map((t) => ({ url: 'https://x.example/', source_type: t }));
    inferObservatorySources('socioeconomic-indicators', sei as any, { research_record: {}, bibliographic_index: {}, statistical_api: {}, official_table: {}, survey_report: {}, other: {} });
    expect(sei.map((s) => s.source_type)).toEqual(['statistical_api', 'other', 'bibliographic_index']);
    const other = [{ url: 'https://x.example/', source_type: 'press_release' }];
    inferObservatorySources('enforcement', other as any, {});
    expect(other[0]!.source_type).toBe('press_release');   // datasets without a map are left alone
  });

  it('series of one statistical table address are told apart by series key and release date; the same series and release is a duplicate', () => {
    const t = targetOf('observatories', { record_dataset: 'socioeconomic-indicators' } as ResearchLine);
    expect(t.dataset).toBe('socioeconomic-indicators');
    const API = 'https://api.statbank.example/v1/data/ITAV28/CSV?lang=en';
    const line = (id: string, key: string, release = '2026-09-15'): ResearchLine => ({ id, title: `Series ${id}`, country: 'DK', series_key: key, release_date: release, source_url: API, sources: [{ url: API }] } as ResearchLine);
    const idx = { urls: new Map([[urlKey(API)!, 'SX-1']]), keys: new Map<string, string>(), refs: new Map([['SX-1', seriesKey('ITAV28:SIZE=1010', '2026-09-15')!]]) };
    expect(findDuplicate(idx, line('a', 'ITAV28:SIZE=1140'), t)).toBeNull();
    expect(findDuplicate(idx, line('b', 'ITAV28:SIZE=1010', '2027-09-15'), t)).toBeNull();   // a later release is its own record
    expect(findDuplicate(idx, line('c', 'itav28:size=1010'), t)).toBe('SX-1');
    expect(seriesKey('not stated', '2026-01-01')).toBeNull();
  });

  it('a store\'s validation refusal is reported with its field and reason, not a bare "invalid"', async () => {
    const { ObservatoryError } = await import('../src/modules/observatory/store.js');
    expect(refusalReason(new ObservatoryError('invalid', 400, { field: 'sources', message: 'unknown source type official_table' }))).toBe('invalid (sources: unknown source type official_table)');
    expect(refusalReason(new Error('A study needs its Research Publications record (sev_coded)'))).toBe('A study needs its Research Publications record (sev_coded)');
  });
});
