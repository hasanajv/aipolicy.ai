// Track B1 backfill of AI Incident Map cases: the plan fills only empty fields of the six backfill fields, never
// overwrites a filled one, takes only ISO (partial) dates, and holds a value that says it is not in the source.
import { describe, expect, it } from 'vitest';
import { IM_FIELDS, IM_LABELS, planIncidentFill, type ImLine } from '../src/modules/research-data/backfill-incidents.js';

const SRC = 'https://regulator.example.org/decision';
const rec = (o: Record<string, unknown> = {}) => ({ id: 'IM-0000AA', state: 'published', developer: null, place: null, outcome: 'Fine.', region: null, city: '', investigation_date: null, ...o });
let n = 0;
const line = (field: string, value: unknown): ImLine => ({ id: `imbf-2026-12-b1-${String(++n).padStart(3, '0')}`, record_id: 'IM-0000AA', field, value, quote: 'quoted text', source_url: SRC, check_result: 'pass' });

describe('incident map backfill plan', () => {
  it('fills empty fields and never overwrites a filled one', () => {
    const p = planIncidentFill(rec(), [line('developer', 'Sample Vendor Ltd'), line('city', 'Utrecht'), line('outcome', 'Other outcome.')]);
    expect(p.fields).toEqual({ developer: 'Sample Vendor Ltd', city: 'Utrecht' });
    expect(p.conflicts.map((c) => [c.line.field, c.existing])).toEqual([['outcome', 'Fine.']]);
  });
  it('takes a date only as YYYY, YYYY-MM or YYYY-MM-DD', () => {
    expect(planIncidentFill(rec(), [line('investigation_date', '2023-02')]).fields).toEqual({ investigation_date: '2023-02' });
    expect(planIncidentFill(rec(), [line('investigation_date', 'February 2023')]).blocked[0]!.rule).toMatch(/YYYY/);
    expect(planIncidentFill(rec(), [line('investigation_date', '2023-13')]).blocked).toHaveLength(1);
  });
  it('holds a value that says part of it is not in the source', () => {
    const p = planIncidentFill(rec(), [line('place', 'North Island (25 supermarkets; not listed in the source)')]);
    expect(p.filled).toHaveLength(0);
    expect(p.blocked[0]!.rule).toMatch(/im_value_from_source/);
  });
  it('fills only the six backfill fields, and the same field once', () => {
    expect(Object.keys(IM_FIELDS).sort()).toEqual(['city', 'developer', 'investigation_date', 'outcome', 'place', 'region']);
    expect(planIncidentFill(rec(), [line('legal_status', 'final_court_ruling')]).blocked).toHaveLength(1);
    const p = planIncidentFill(rec(), [line('region', 'Hesse'), line('region', 'Bavaria')]);
    expect(p.fields.region).toBe('Hesse');
    expect(p.conflicts).toHaveLength(1);
    expect(IM_LABELS.investigation_date).toBe('Date the investigation opened');
  });
});
