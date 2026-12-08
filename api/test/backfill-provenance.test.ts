// Track B1 backfill (migration 388): the backfill-line lint, the import gate and the proxy note. Pure functions: no database.
import { describe, expect, it } from 'vitest';
import { isBackfillLine, lintBackfillLine, lintLine } from '../src/modules/research-data/lint.js';
import { backfillGate, proxyNote } from '../src/modules/research-data/field-provenance.js';

const filled = { id: 'arbf-2026-12-b1-00001', record_id: 'AR-F048E89825', field: 'source_updated', value: '2026-10-21', quote: 'Date modified: October 21, 2026',
  source_url: 'https://www.toronto.ca/x', archive_url: 'https://web.archive.org/web/2026/https://www.toronto.ca/x', missing_reason: null, check_result: 'pass', retrieved: '2026-12-08' };
const rules = (x: Record<string, unknown>) => lintBackfillLine(x, 1, new Set()).filter((i) => i.severity !== 'info').map((i) => `${i.rule}:${i.field}`);

describe('backfill-line lint', () => {
  it('recognises a backfill line and passes a complete one', () => {
    expect(isBackfillLine(filled)).toBe(true);
    expect(isBackfillLine({ id: 'x', sources: [] })).toBe(false);
    expect(rules(filled)).toEqual([]);
    expect(lintLine(filled, 1, new Set()).filter((i) => i.severity !== 'info')).toEqual([]);
  });
  it('needs a quotation and a source for a filled value, an ISO date for a date field, a reason for an empty one', () => {
    expect(rules({ ...filled, quote: '' })).toContain('C5_source:quote');
    expect(rules({ ...filled, source_url: 'www.x' })).toContain('C5_source:source_url');
    expect(rules({ ...filled, value: 'October 2026' })).toContain('C3_date:source_updated');
    expect(rules({ ...filled, archive_url: null })).toContain('C6_archive:archive_url');
    expect(rules({ ...filled, archive_url: null, archive_note: 'archive.org reports no snapshot' })).toEqual([]);
    expect(rules({ ...filled, value: null, missing_reason: 'unknown', check_result: 'pending' })).toContain('C4_missing:missing_reason');
    expect(rules({ ...filled, value: null, missing_reason: 'not_stated', check_result: 'pending' })).toEqual([]);
    expect(rules({ ...filled, value: null, missing_reason: 'not_stated', check_result: 'pass' })).toContain('C8_check:check_result');
    expect(rules({ ...filled, check_result: 'verified_via_proxy' })).toContain('C5_source:official_url');
    expect(rules({ ...filled, check_result: 'ok' })).toContain('C8_check:check_result');
  });
});

describe('import gate and proxy note', () => {
  it('imports only a batch whose independent check PASSED', () => {
    expect(backfillGate('**Gate result: PASSED (not held).** 0 of 2,145 values failed').ok).toBe(true);
    expect(backfillGate('**Gate: PASSED**').ok).toBe(true);
    expect(backfillGate('**Gate: HELD** 7% failed').ok).toBe(false);
    expect(backfillGate('no gate line here').ok).toBe(false);
    expect(backfillGate('# Check\n\n## Gate: PASSED (not held)\n\n8 of 174 failed').ok).toBe(true);
    expect(backfillGate('## Gate: HELD\n').ok).toBe(false);
    expect(backfillGate(null).ok).toBe(false);
  });
  it('words the proxy note as the deep-research plan sets it', () => {
    expect(proxyNote('EUR-Lex mirror', 'https://eur-lex.europa.eu/eli/reg/2024/1689/oj'))
      .toBe('Official source could not be opened automatically; checked via EUR-Lex mirror. Readers can verify it at https://eur-lex.europa.eu/eli/reg/2024/1689/oj.');
  });
});
