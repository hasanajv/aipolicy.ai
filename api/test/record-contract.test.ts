// Technical backbone review of 1 Dec 2026, §1 "Contract tests", in WARN MODE (migration 362): the ten rules are checked
// and their violations REPORTED, not failed. Only the foundations are asserted: the registry and the enum exist, every
// observatory definition is registered, and the rules already enforced by triggers hold. Both engines.
// The full report: npm run contract:report → docs/architecture/RECORD-CONTRACT-STATUS.md.
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { recordContract } from '../src/modules/quality/record-contract.js';
import { OBSERVATORY_DEFS } from '../src/modules/datasets/index.js';

describe('record contract (warn mode)', () => {
  it('reports every rule; asserts only what is already enforced', async () => {
    const { db } = await setup();
    const enumVals = (await db.query<{ v: string }>(`SELECT unnest(enum_range(NULL::aip_date_basis))::text AS v`)).rows.map((r) => r.v);
    expect(enumVals).toEqual(['stated_in_document', 'official_announcement', 'publication_metadata', 'page_modified', 'repository_created', 'file_name', 'registry_entry', 'person_entered']);
    const codes = new Set((await db.query<{ code: string }>(`SELECT code FROM aip_record_types`)).rows.map((r) => r.code));
    for (const d of OBSERVATORY_DEFS) expect(codes, d.recordType).toContain(d.recordType);
    const checks = await recordContract(db);
    expect(checks.map((c) => c.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(checks.find((c) => c.id === 5)!.status).toBe('enforced');
    expect(checks.find((c) => c.id === 6)!.status).toBe('enforced');
    // WARN: printed, never failed
    for (const c of checks) if (c.violations.length) console.warn(`[record-contract] rule ${c.id} (${c.status}): ${c.violations.length} violation(s), e.g. ${c.violations.slice(0, 3).join(' | ')}`);
  });
});
