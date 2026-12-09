// Phase 10 (Monday prompt of 7 Dec 2026). Bills step by step, Compare proposals, Key texts and the debate pages were removed
// on 8 Dec 2026 (owner decision 15, below the publication bar of decision 14); their code went on 9 Dec 2026. What stays:
// the public endpoints answer 410 Gone, the chart embed is gone, the records stay in the database (never deleted, every
// version kept), and the Commitments Tracker's public "Due soon" (Phase 10 A). No network.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { publicDueSoon } from '../src/routes/commitments-tracker.js';
import { importFile } from '../src/jobs/commitments-tracker-import.js';

describe('Phase 10 B-E removed (owner decision 15): 410 Gone, no embed, no admin screen, records kept', () => {
  it('answers 410 with a pointer, keeps the p10 records and their history', async () => {
    const ctx = await setup();
    const db = ctx.db;
    for (const p of ['/v1/debates/bills', '/v1/debates/bills/us-s2937', '/v1/debates/compare', '/v1/debates/compare.csv', '/v1/debates/pages']) {
      const r = await ctx.call('GET', p);
      expect(r.status, p).toBe(410);
      expect(((await r.json()) as any)).toMatchObject({ error: 'gone', reason: 'section removed (owner decision 15)' });
    }
    const emb = await ctx.call('GET', '/v1/embeds/page/compare-proposals');
    expect(await emb.text()).not.toContain('Compare proposals');
    const owner = await staffCaller(ctx, 'super_admin', 'Test owner');
    expect((await owner('GET', '/debates')).status).toBe(403);   // no admin screen any more: an unknown admin path is refused
    // the stored records: never deleted, an old version never rewritten, the history append-only
    await db.query(`INSERT INTO p10_items (item_key, kind, version, is_current, state, unpublished_reason, check_status, gate, data, data_hash, created_by)
      VALUES ('p10-bill-us-s2937','bill',1,true,'unpublished','section removed (owner decision 15)','passed','passed','{"slug":"us-s2937"}','h','test')`);
    await db.query(`INSERT INTO p10_history (item_key, kind, change, note, recorded_by) VALUES ('p10-bill-us-s2937','bill','unpublished','section removed (owner decision 15)','test')`);
    await expect(db.query(`DELETE FROM p10_items WHERE item_key = 'p10-bill-us-s2937'`)).rejects.toThrow(/never deleted/);
    await expect(db.query(`DELETE FROM p10_history`)).rejects.toThrow(/append-only/);
    await expect(db.query(`UPDATE p10_items SET data = '{}'::jsonb WHERE item_key = 'p10-bill-us-s2937'`)).rejects.toThrow(/never rewritten/);
  });
});

describe('Phase 10 A: the public "Due soon" and "Recently checked" of the Commitments Tracker', () => {
  it('lists published promises only, by check-by date, with the public status', async () => {
    const ctx = await setup();
    const INST = 'https://instrument.example.org/commitments';
    const line = (id: string, o: Record<string, unknown> = {}) => ({ id, organisation_name: 'Sample AI Lab (sample)', organisation_type: 'company', country: 'US',
      instrument_name: 'Sample voluntary commitments (sample)', instrument_type: 'voluntary_commitment', instrument_key: 'sample_2023', instrument_item: id, instrument_date: '2023-07-21', instrument_url: INST,
      promise_quote: 'The companies commit to testing (sample).', promise_summary: 'Test before release (sample).', topic: 'security testing', due_date: 'none stated', check_by_date: null,
      what_would_show_kept: 'A report (sample).', status: 'not yet assessed', evidence: [], date_assessed: null, quotes: {}, sources: [{ url: INST, title: 'Commitments (sample)', retrieved: '2026-12-06', quote: 'commit to testing (sample)' }],
      check: { status: 'passed' }, date_retrieved: '2026-12-06', ...o });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ctr-'));
    const f = path.join(dir, 'batch-1.jsonl');
    fs.writeFileSync(f, [line('1', { status: 'not yet due', check_by_date: '2027-01-15' }), line('2', { check_by_date: '2026-10-01' }), line('3', { check_by_date: '2027-06-01' }),
      line('4', { status: 'kept', evidence: [{ url: 'https://lab.example.org/report', quote: 'We tested (sample).', type: 'own_report', date: '2026-11-01' }], date_assessed: '2026-12-01' }),
      line('5', { status: 'not yet due', check_by_date: '2027-01-10', check: { status: 'uncertain' } })].map((l) => JSON.stringify(l)).join('\n') + '\n');
    fs.writeFileSync(path.join(dir, 'batch-1-check.md'), '# Check of batch 1\n\n10% check gate: passed.\n');
    await importFile(ctx.db, f);
    const r = await publicDueSoon(ctx.db, '2026-12-08');
    expect(r.due.map((d: any) => [d.check_by_date, d.status, d.overdue])).toEqual([['2026-10-01', 'not_yet_assessed', true], ['2027-01-15', 'not_yet_due', false]]);   // held "5" and the far "3" are not listed
    expect(r.recent.map((d: any) => d.status)).toEqual(['kept']);
  });
});
