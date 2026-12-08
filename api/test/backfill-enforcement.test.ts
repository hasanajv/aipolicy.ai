// Track B1 backfill of Enforcement & Litigation records: the plan fills only empty fields, never overwrites a filled one,
// keeps the decision fields to decided matters, takes codes only from the vocabularies, never fills an amount (it needs
// its currency and an editor) and holds the lines the independent check asked to settle first.
import { describe, expect, it } from 'vitest';
import { planEnforcementFill, type EnLine } from '../src/modules/research-data/backfill-enforcement.js';

const SRC = 'https://court.example.org/judgment.html';
const rec = (o: Record<string, unknown> = {}) => ({ id: 'EN-0000AAAA', state: 'published', sources: [], events: [], procedural_status: 'final_decision', legal_frameworks: [], ...o }) as any;
let n = 0;
const line = (field: string, value: unknown, o: Partial<EnLine> = {}): EnLine => ({ id: `enbf-2026-12-b1-${String(++n).padStart(3, '0')}`, record_id: 'EN-0000AAAA', field, value, quote: 'quoted text', source_url: SRC, check_result: 'pass', ...o });

describe('enforcement backfill plan', () => {
  it('fills empty fields and never overwrites a filled one', () => {
    const p = planEnforcementFill(rec({ opened_on: '2023' }), [line('opened_on', '2024'), line('legal_frameworks', ['GDPR Art. 22']), line('appeal_status', 'possible')]);
    expect(p.fields).toEqual({ legal_frameworks: ['GDPR Art. 22'], appeal_status: 'possible' });
    expect(p.conflicts.map((c) => c.line.field)).toEqual(['opened_on']);
    expect(p.filled.find((f) => f.line.field === 'legal_frameworks')!.value).toBe('GDPR Art. 22');
  });
  it('keeps the decision fields to decided matters', () => {
    const p = planEnforcementFill(rec({ procedural_status: 'complaint' }), [line('decided_on', '2024-05-01'), line('sanction_type', 'fine'), line('opened_on', '2023-02')]);
    expect(p.blocked.map((b) => b.line.field).sort()).toEqual(['decided_on', 'sanction_type']);
    expect(p.fields).toEqual({ opened_on: '2023-02' });
  });
  it('takes codes and dates only in their forms', () => {
    const p = planEnforcementFill(rec(), [line('sanction_type', 'penalty'), line('appeal_status', 'maybe'), line('opened_on', 'March 2023'), line('legal_frameworks', 'GDPR')]);
    expect(p.filled).toHaveLength(0);
    expect(p.blocked).toHaveLength(4);
  });
  it('holds a lodged appeal on a final decision, an earlier decision date, an amount and a held line', () => {
    const p = planEnforcementFill(rec({ opened_on: '2024-03-01' }), [line('appeal_status', 'lodged'), line('decided_on', '2023-12-01'), line('sanction_amount', 1000), line('sanction_type', 'other', { hold_reason: 'coding to harmonise' })]);
    expect(p.filled).toHaveLength(0);
    expect(p.blocked.map((b) => b.rule).join(' | ')).toMatch(/appeal_pending.*earlier than the opening date.*currency.*held by the independent check/s);
  });
  it('accepts a decision date in the same year as a year-only opening date', () => {
    expect(planEnforcementFill(rec({ opened_on: '2024' }), [line('decided_on', '2024-06-30')]).fields).toEqual({ decided_on: '2024-06-30' });
  });
  it('never changes a main date already recorded through a new opening date', () => {
    const p = planEnforcementFill(rec({ date_key: '2025-12-24', opened_on: null, decided_on: null }), [line('opened_on', '2025-07')]);
    expect(p.filled).toHaveLength(0);
    expect(String(p.conflicts[0]!.existing)).toMatch(/main date.*2025-12-24.*2025-07/);
    expect(planEnforcementFill(rec({ date_key: '2025-12-24', decided_on: '2025-12-24' }), [line('opened_on', '2025-07')]).fields).toEqual({ opened_on: '2025-07' });
  });
});
