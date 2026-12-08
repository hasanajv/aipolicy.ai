// Track B1 backfill of the Rules in Practice datasets: the plans per dataset (pure), the lint of numeric record ids and
// of a missing-value line whose pass covers its code, the gate wording of the check file and the proxy name. No database.
import { describe, expect, it } from 'vitest';
import { planGovFill, planSdFill, planStdFill, ripTableOf, type RipLine } from '../src/modules/research-data/backfill-rules-in-practice.js';
import { lintBackfillLine } from '../src/modules/research-data/lint.js';
import { backfillGate, proxyNameOf } from '../src/modules/research-data/field-provenance.js';

const line = (o: Partial<RipLine>): RipLine => ({ id: 'ripbf-2026-12-b1-001', record_id: '1', field: 'evidence_quote', value: 'x', quote: 'The quoted words', source_url: 'https://gov.example/a', check_result: 'pass', ...o });

describe('Rules in Practice backfill plans', () => {
  it('finds the table from the line, or from an ST- id', () => {
    expect(ripTableOf({ table: 'gov_observations', record_id: '12' })).toBe('gov_observations');
    expect(ripTableOf({ record_id: 'ST-C69AF6C5' })).toBe('std_adoptions');
    expect(ripTableOf({ record_id: 'AR-F048E89825' })).toBeNull();
  });
  it('governance: fills an empty quotation, never a second value, never over a filled field', () => {
    const cur = { value_status: 'value', value_code: 'yes', evidence_quote: null, value_text: null };
    const p = planGovFill(cur, 'categorical', [line({ value: 'The words' }), line({ id: 'b', field: 'value_text', value: 'AI Act' })]);
    expect(p.fill).toEqual({ evidence_quote: 'The words' });
    expect(p.blocked.map((b) => b.rule)).toEqual([expect.stringMatching(/^gov_obs_value_with_source_and_evidence/)]);
    expect(planGovFill({ ...cur, evidence_quote: 'kept' }, 'categorical', [line({})]).conflicts).toHaveLength(1);
    expect(planGovFill({ ...cur, value_status: 'not_collected', value_code: null }, 'categorical', [line({})]).blocked).toHaveLength(1);
  });
  it('standards: dates and sector codes by the codebook, the date source as companion, the source cited, filled fields kept', () => {
    const cur = { sources: [{ url: 'https://algoritmes.overheid.nl/nl/algoritme/1' }], status_as_of: '2026-11-17', effective_on: null, effective_source: null, sector: null, standard_published_on: null } as never;
    const p = planStdFill(cur, [
      line({ field: 'effective_on', value: '2023-10-05', source_url: 'https://algoritmes.overheid.nl/nl/algoritme/1' }),
      line({ id: 'b', field: 'sector', value: 'public_administration', source_url: 'https://algoritmes.overheid.nl/nl/algoritme/1' }),
      line({ id: 'c', field: 'sector', value: 'everything' }),
      line({ id: 'd', field: 'status_as_of', value: '2026-06-10' }),
      line({ id: 'e', field: 'standard_published_on', value: '2018-06', source_url: 'https://w3c.github.io/wcag/guidelines/22/' }),
    ]);
    expect(p.fields).toEqual({ effective_on: '2023-10-05', effective_source: 'https://algoritmes.overheid.nl/nl/algoritme/1', sector: 'public_administration', standard_published_on: '2018-06' });
    expect(p.conflicts.map((c) => c.existing)).toEqual(['2026-11-17']);
    expect(p.blocked).toHaveLength(1);
    expect(p.sources?.map((s) => [s.url, s.source_type, s.role])).toContainEqual(['https://w3c.github.io/wcag/guidelines/22/', 'standards_body_publication', 'supporting']);
  });
  it('delivery: the page date only on a status that claims something, from the evidence page itself', () => {
    const cur = { status: 'done', evidence_url: 'https://gov.example/a', evidence_date: null };
    expect(planSdFill(cur, [line({ field: 'evidence_date', value: '2026-11-25' })]).fill).toEqual({ evidence_date: '2026-11-25' });
    expect(planSdFill(cur, [line({ field: 'evidence_date', value: '2026-11-25', source_url: 'https://other.example' })]).blocked).toHaveLength(1);
    const none = planSdFill({ status: 'no_official_notice_found', evidence_url: null }, [line({ field: 'evidence_date', value: '2024-09-12' }), line({ id: 'b', field: 'evidence_url', value: 'https://gov.example/x' })]);
    expect(none.filled).toEqual([]);
    expect(none.blocked.every((b) => /^no claim, no evidence/.test(b.rule))).toBe(true);
  });
});

describe('lint, gate and proxy name for this batch format', () => {
  const filled = { id: 'ripbf-2026-12-b1-079', record_id: '121', table: 'gov_observations', field: 'evidence_quote', value: 'Words', quote: 'Words', source_url: 'https://x.example',
    archive_url: 'http://web.archive.org/web/2026/https://x.example', missing_reason: null, check_result: 'pass', retrieved: '2026-12-08' };
  const errors = (x: Record<string, unknown>) => lintBackfillLine(x, 1, new Set()).filter((i) => i.severity === 'error').map((i) => `${i.rule}:${i.field}`);
  it('accepts a numeric id only for a table with numeric ids', () => {
    expect(errors(filled)).toEqual([]);
    expect(errors({ ...filled, table: undefined })).toContain('C1_id:record_id');
  });
  it('reads pass on a missing-value line as the check of its code only when the checker says so', () => {
    const missing = { ...filled, value: 'not stated', quote: '', missing_reason: 'not_stated' };
    expect(errors(missing)).toContain('C8_check:check_result');
    expect(errors({ ...missing, check_note: "Missing-value line, not a filled value: value is 'not stated' with valid C4 code 'not_stated'." })).toEqual([]);
  });
  it('reads the gate written as "Gate result: **PASSED, not held.**"', () => {
    expect(backfillGate('Independent checker. Gate result: **PASSED, not held.** 1 of 257 failed').ok).toBe(true);
    expect(backfillGate('Gate result: **HELD.** 7% failed').ok).toBe(false);
  });
  it('names the proxy from the reader note, never "proxy source_url"', () => {
    expect(proxyNameOf({ proxy_note: 'Official source could not be opened automatically; checked via proxy source_url.', note: 'Official source could not be opened automatically (403); checked via the Publications Office of the EU. Readers can verify it at https://eur-lex.europa.eu/x.', source_url: 'https://publications.europa.eu/x' }))
      .toBe('the Publications Office of the EU');
    expect(proxyNameOf({ note: 'checked via another firm', source_url: 'https://www.bakermckenzie.com/x' })).toBe('bakermckenzie.com');
  });
});
