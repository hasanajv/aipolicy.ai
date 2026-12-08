// Track B1 backfill of Accountability & Remedy records: the plan fills only empty fields, with their companions, never the
// main date with the day a source was read, remedy types only with stated remedies, numbers of uses only from the record's
// evidence-of-use source, and cites every source it uses. The lint reads a "not stated" placeholder with its code as missing.
import { describe, expect, it } from 'vitest';
import { planAccountabilityFill, sourceTypeOf, type AccLine } from '../src/modules/research-data/backfill-accountability.js';
import { lintBackfillLine } from '../src/modules/research-data/lint.js';

const PAGE = 'https://authority.example.org/complaints';
const LAW = 'https://publications.europa.eu/resource/celex/32016R0679';
const REPORT = 'https://authority.example.org/annual-report-2025';
const rec = (o: Record<string, unknown> = {}) => ({
  id: 'AM-0000AAAA', state: 'published', sources: [{ url: PAGE, source_type: 'institution_page', role: 'establishes_status' }], events: [],
  formal_status: 'not_stated', use_status: 'not_stated', institution_status: 'not_stated', legal_basis_status: 'not_checked', practical_source: PAGE, ...o,
}) as any;
let n = 0;
const line = (field: string, value: unknown, source_url = PAGE): AccLine => ({ id: `rmbf-2026-12-b1-${String(++n).padStart(3, '0')}`, record_id: 'AM-0000AAAA', field, value, quote: 'quoted text', source_url, check_result: 'pass' });

describe('accountability backfill plan', () => {
  it('fills an empty content text with its status and source, and never overwrites a filled one', () => {
    const p = planAccountabilityFill(rec({ costs_text: 'Free of charge (existing).', costs_status: 'stated', costs_source: PAGE }), [line('procedure_text', 'Complaints go through the form.'), line('costs_text', 'No fee.')]);
    expect(p.fields).toMatchObject({ procedure_text: 'Complaints go through the form.', procedure_status: 'stated', procedure_source: PAGE });
    expect(p.fields.costs_text).toBeUndefined();
    expect(p.conflicts.map((c) => c.line.field)).toEqual(['costs_text']);
  });
  it('treats "not_stated" as the missing-value answer of formal_status', () => {
    const p = planAccountabilityFill(rec(), [line('formal_status', 'in_force', LAW), line('formal_status_source', LAW, LAW)]);
    expect(p.fields).toMatchObject({ formal_status: 'in_force', formal_status_source: LAW });
    expect(p.filled).toHaveLength(2);
    expect(p.sources?.map((s) => [s.url, s.source_type, s.role])).toContainEqual([LAW, 'official_legal_text', 'supporting']);
  });
  it('never sets the main date to the day a source was read', () => {
    const p = planAccountabilityFill(rec(), [line('date_key', '2026-12-08')]);
    expect(p.fields.date_key).toBeUndefined();
    expect(p.blocked[0]!.rule).toMatch(/acc_main_date_not_check_day/);
  });
  it('adds an instrument date as an event, once per type, citing its source', () => {
    const p = planAccountabilityFill(rec({ events: [{ date: '2018-05-25', event_type: 'applicable', description: 'Applicable', source_index: 0 }] }),
      [line('event.adopted', '2016-04-27', LAW), line('event.applicable', '2018-05-25', LAW)]);
    expect(p.events?.map((e) => [e.event_type, e.date, e.source_index])).toEqual([['applicable', '2018-05-25', 0], ['adopted', '2016-04-27', 1]]);
    expect(p.conflicts.map((c) => c.line.field)).toEqual(['event.applicable']);
  });
  it('records remedy types only with stated remedies', () => {
    expect(planAccountabilityFill(rec(), [line('remedy_types', ['recommendation'])]).blocked).toHaveLength(1);
    const p = planAccountabilityFill(rec(), [line('remedy_types', ['recommendation']), line('remedies_text', 'The body may recommend.')]);
    expect(p.fields.remedy_types).toEqual(['recommendation']);
  });
  it('takes a number of uses only from the source of the evidence of use', () => {
    const ok = planAccountabilityFill(rec(), [line('use_text', '1,200 complaints in 2025', REPORT), line('use_source', REPORT, REPORT), line('use_count', 1200, REPORT), line('use_period_from', '2025', REPORT)]);
    expect(ok.fields).toMatchObject({ use_status: 'stated', use_source: REPORT, use_count: 1200, use_period_from: '2025' });
    expect(ok.blocked).toHaveLength(0);
    const no = planAccountabilityFill(rec(), [line('use_count', 1200, REPORT), line('use_unit', 'complaints', REPORT)]);
    expect(no.fields.use_count).toBeUndefined();
    expect(no.blocked.map((b) => b.line.field)).toEqual(['use_count', 'use_unit']);
  });
  it('does not make the practice page the legal basis', () => {
    const p = planAccountabilityFill(rec(), [line('legal_basis_instrument', 'Sample Act', PAGE)]);
    expect(p.blocked[0]!.rule).toMatch(/acc_practice_separate_from_law/);
    const q = planAccountabilityFill(rec(), [line('legal_basis_instrument', 'Sample Act', LAW)]);
    expect(q.fields).toMatchObject({ legal_basis_instrument: 'Sample Act', legal_basis_status: 'named', legal_basis_source: LAW });
  });
  it('names a new source by its address or the field it supports', () => {
    expect(sourceTypeOf(LAW, 'costs_text')).toBe('official_legal_text');
    expect(sourceTypeOf(REPORT, 'use_count')).toBe('annual_report');
    expect(sourceTypeOf(PAGE, 'procedure_text')).toBe('institution_page');
  });
});

describe('backfill lint', () => {
  it('reads a "not stated" placeholder with the same code as a missing-value line', () => {
    const issues = lintBackfillLine({ id: 'rmbf-2026-12-b1-001', record_id: 'AM-0000AAAA', field: 'costs_text', value: 'not stated', quote: null, source_url: PAGE, missing_reason: 'not_stated', check_result: 'pending' }, 1, new Set());
    expect(issues.filter((i) => i.severity === 'error')).toEqual([]);
    const filled = lintBackfillLine({ id: 'rmbf-2026-12-b1-002', record_id: 'AM-0000AAAA', field: 'costs_text', value: 'No fee.', quote: null, source_url: PAGE, missing_reason: 'not_stated', check_result: 'pass' }, 2, new Set());
    expect(filled.some((i) => i.rule === 'C4_missing')).toBe(true);
  });
});
