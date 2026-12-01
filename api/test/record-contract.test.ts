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
    // 'not_established' (migration 372; lead decision of the state-duties release-1 run): a delivery whose date no official source states
    expect(enumVals).toEqual(['stated_in_document', 'official_announcement', 'publication_metadata', 'page_modified', 'repository_created', 'file_name', 'registry_entry', 'person_entered', 'not_established']);
    const codes = new Set((await db.query<{ code: string }>(`SELECT code FROM aip_record_types`)).rows.map((r) => r.code));
    for (const d of OBSERVATORY_DEFS) expect(codes, d.recordType).toContain(d.recordType);
    const checks = await recordContract(db);
    expect(checks.map((c) => c.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(checks.find((c) => c.id === 5)!.status).toBe('enforced');
    expect(checks.find((c) => c.id === 6)!.status).toBe('enforced');
    // The tables of S2 and S3 (migrations 367, 369, 372) are born compliant: registered, a delete guard each, no CASCADE
    // into them, every date with its generated precision and its aip_date_basis.
    const NEW_TABLES = ['lpm_text_versions', 'lpm_cell_versions', 'lpm_law_links', 'sd_duties', 'sd_duty_versions', 'sd_delivery', 'sd_delivery_versions'];
    for (const t of NEW_TABLES) expect(codes, t).toContain(t);
    const mentions = (id: number) => checks.find((c) => c.id === id)!.violations.filter((v) => NEW_TABLES.some((t) => new RegExp(`(^|[ .→])${t}([ .:]|$)`).test(v)));
    for (const id of [1, 2, 4, 8, 9]) expect(mentions(id), `rule ${id}`).toEqual([]);
    // every foreign key OF the new tables (and of their companions) is ON DELETE RESTRICT
    const loose = (await db.query<{ con: string }>(`SELECT k.conname AS con FROM pg_constraint k JOIN pg_class c ON c.oid = k.conrelid WHERE k.contype = 'f' AND k.confdeltype <> 'r'
      AND c.relname IN ('lpm_text_versions','lpm_text_files','lpm_cell_versions','lpm_law_links','lpm_recode_tasks','lpm_text_signals','sd_law_scope','sd_duties','sd_duty_versions','sd_units','sd_delivery','sd_delivery_versions','sd_search_places','sd_searches')`)).rows;
    expect(loose).toEqual([]);
    // WARN: printed, never failed
    for (const c of checks) if (c.violations.length) console.warn(`[record-contract] rule ${c.id} (${c.status}): ${c.violations.length} violation(s), e.g. ${c.violations.slice(0, 3).join(' | ')}`);
  });
});
