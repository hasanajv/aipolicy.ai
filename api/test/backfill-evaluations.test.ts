// Track B1 backfill of Evaluation & Audit records: the plan fills only empty fields with their status and source, never
// a pass/fail outcome (it needs a person's check), results and findings only once the scope is answered, and cites every
// source it uses. The lint reads a "not stated" placeholder next to any standard code as a missing-value line.
import { describe, expect, it } from 'vitest';
import { evSourceTypeOf, planEvaluationFill, type EvLine } from '../src/modules/research-data/backfill-evaluations.js';
import { lintBackfillLine } from '../src/modules/research-data/lint.js';

const REPORT = 'https://institute.example.org/report.pdf';
const OTHER = 'https://register.example.org/entry/1';
const rec = (o: Record<string, unknown> = {}) => ({
  id: 'EV-0000AAAA', state: 'published', sources: [{ url: REPORT, source_type: 'evaluation_report', role: 'establishes_status' }], events: [],
  independence: 'not_stated', evaluator_name: 'Sample Institute', version_status: 'stated', configuration_status: 'not_stated', tested_status: 'not_stated', ...o,
}) as any;
let n = 0;
const line = (field: string, value: unknown, source_url = REPORT): EvLine => ({ id: `evbf-2026-12-b1-${String(++n).padStart(3, '0')}`, record_id: 'EV-0000AAAA', field, value, quote: 'quoted text', source_url, check_result: 'pass' });

describe('evaluations backfill plan', () => {
  it('fills an empty content text with its status and source, and never overwrites a filled one', () => {
    const p = planEvaluationFill(rec({ methodology_text: 'Existing.', methodology_status: 'stated', methodology_source: REPORT }), [line('findings_text', 'The tool met the requirements.'), line('methodology_text', 'Other.')]);
    expect(p.fields).toMatchObject({ findings_text: 'The tool met the requirements.', findings_status: 'stated', findings_source: REPORT });
    expect(p.fields.methodology_text).toBeUndefined();
    expect(p.conflicts.map((c) => c.line.field)).toEqual(['methodology_text']);
  });
  it('never imports a stated outcome: it waits for a person', () => {
    const p = planEvaluationFill(rec(), [line('outcome_stated', 'did not meet the threshold')]);
    expect(p.filled).toHaveLength(0);
    expect(p.blocked[0]!.rule).toMatch(/evo_outcome_never_inferred/);
  });
  it('holds results and findings until the scope is answered', () => {
    const p = planEvaluationFill(rec({ version_status: null, configuration_status: null, tested_status: null }), [line('results_text', '80% accuracy')]);
    expect(p.blocked[0]!.rule).toMatch(/evo_result_bound_to_scope.*unanswered: version, configuration, test date/);
  });
  it('sets the scope companions and replaces the "not stated" answer by a sourced value', () => {
    const p = planEvaluationFill(rec({ version_status: 'not_stated' }), [line('version_tested', 'Model 1.0'), line('tested_to', '2021')]);
    expect(p.fields).toMatchObject({ version_tested: 'Model 1.0', version_status: 'stated', version_source: REPORT, tested_to: '2021', tested_status: 'stated', tested_source: REPORT });
  });
  it('takes a test date only from the source of the test period', () => {
    const p = planEvaluationFill(rec({ tested_status: 'stated', tested_from: '2020', tested_source: OTHER }), [line('tested_to', '2021')]);
    expect(p.blocked[0]!.rule).toMatch(/one test period, one source/);
  });
  it('fills independence with its source and the quotation, only over "not_stated", only with a code', () => {
    const p = planEvaluationFill(rec(), [line('independence', 'commissioned')]);
    expect(p.fields).toMatchObject({ independence: 'commissioned', independence_source: REPORT, independence_text: 'quoted text' });
    expect(planEvaluationFill(rec({ independence: 'independent_stated' }), [line('independence', 'commissioned')]).conflicts).toHaveLength(1);
    expect(planEvaluationFill(rec(), [line('independence', 'fully independent')]).blocked).toHaveLength(1);
  });
  it('does not name the evaluator as developer unless the record is labelled a self-report', () => {
    expect(planEvaluationFill(rec(), [line('developer_name', 'Sample  institute')]).blocked[0]!.rule).toMatch(/evo_self_report_labelled/);
    expect(planEvaluationFill(rec(), [line('developer_name', 'Sample Developer')]).fields).toMatchObject({ developer_name: 'Sample Developer', developer_source: REPORT });
  });
  it('cites a new source as supporting, typed by its address', () => {
    const p = planEvaluationFill(rec(), [line('developer_name', 'Gemeente Amsterdam', 'https://algoritmes.overheid.nl/nl/algoritme/35672180')]);
    expect(p.sources?.map((s) => [s.url, s.source_type, s.role])).toContainEqual(['https://algoritmes.overheid.nl/nl/algoritme/35672180', 'official_register', 'supporting']);
    expect(evSourceTypeOf('https://open.canada.ca/data/dataset/x/resource/y/download/peer-review.pdf')).toBe('evaluation_report');
  });
});

describe('lint of missing-value lines', () => {
  it('reads "not stated" with another standard code as missing (a warning, not an error)', () => {
    const issues = lintBackfillLine({ id: 'evbf-2026-12-b1-001', record_id: 'EV-0000AAAA', field: 'developer_name', value: 'not stated', quote: null, source_url: REPORT, missing_reason: 'withheld', check_result: 'pending' }, 1, new Set());
    expect(issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(issues.some((i) => i.rule === 'C4_missing' && i.severity === 'warning')).toBe(true);
  });
  it('keeps verified_via_proxy on a missing line as a warning and pass as an error', () => {
    const base = { id: 'evbf-2026-12-b1-002', record_id: 'EV-0000AAAA', field: 'outcome_stated', value: 'not stated', quote: null, source_url: OTHER, missing_reason: 'not_checked' };
    expect(lintBackfillLine({ ...base, check_result: 'verified_via_proxy' }, 1, new Set()).filter((i) => i.severity === 'error')).toEqual([]);
    expect(lintBackfillLine({ ...base, check_result: 'pass' }, 1, new Set()).some((i) => i.rule === 'C8_check' && i.severity === 'error')).toBe(true);
  });
});
