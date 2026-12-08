// Phase 10 (Monday prompt of 7 Dec 2026): follow the big debates (docs/DEBATES.md; migration 383) and the Commitments
// Tracker's public "Due soon" (Phase 10 A). The rules under test: decision P from the checked files and CHECK.md (a file
// that failed the gate is never published; a held comparison row is never shown); "not researched" is never "Not
// addressed"; versions are kept and never deleted; an unpublished item stays unpublished; the monthly re-check moves a bill
// on only from its official status file and writes a dated history entry and the monthly points; the debate pages stay
// off until 4 complete pages passed the balance check; rows are ordered by date. No network.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { COLUMNS, mapDebate, NOT_RESEARCHED, buildLive, compareCsv, importItems, itemHistory, liveFromDb, loadFiles, mentions, readGates, recheckBills, recordBalance, stageFromBillStatus, RESEARCH_DIR } from '../src/modules/debates/index.js';
import { publicDueSoon } from '../src/routes/commitments-tracker.js';
import { importFile } from '../src/jobs/commitments-tracker-import.js';

const statusXml = (actions: [string, string][]) => `<billStatus><bill><actions>${actions.map(([d, t]) => `<item><actionDate>${d}</actionDate><text>${t}</text></item>`).join('')}</actions></bill></billStatus>`;

describe('Phase 10: the checked research files (decision P)', () => {
  it('reads the gate of each file and publishes only checked items from passed files', () => {
    const g = readGates();
    expect(g['a0-corrections.jsonl']).toBe('failed');
    expect(g['bills.jsonl']).toBe('passed');
    expect(g['compare.jsonl']).toBe('passed');
    const items = loadFiles();
    const by = (k: string) => items.filter((i) => i.kind === k);
    expect(by('bill').length).toBe(11);
    expect(by('bill').every((b) => b.state === 'published')).toBe(true);
    const held = by('compare_row').filter((r) => r.state === 'held').map((r) => r.slug).sort();
    expect(held).toEqual(['us-ca-sb53', 'us-ny-raise']);           // source not read: held, never shown
    expect(by('key_text').length).toBe(7);
    // "not researched" (or a source not read) is never shown as "Not addressed"
    for (const r of by('compare_row')) for (const c of COLUMNS) {
      const v = r.data.cells[c.key];
      if (v.value !== NOT_RESEARCHED && c.key !== 'status_and_date') { expect(['Yes', 'Partly', 'No', 'Not addressed']).toContain(v.value); if (v.value !== 'Not addressed') expect(v.quote).toBeTruthy(); expect(v.url).toMatch(/^https:\/\//); }
    }
    // every main bill step has a date and an official link
    for (const b of by('bill')) for (const s of b.data.steps.filter((x: any) => x.main)) { expect(s.date).toMatch(/^\d{4}-\d{2}-\d{2}$/); expect(s.url).toMatch(/^https:\/\//); }
  });

  it('a file whose gate failed, or a line not passed, is held', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'p10-'));
    fs.copyFileSync(path.join(RESEARCH_DIR, 'bills.jsonl'), path.join(dir, 'bills.jsonl'));
    fs.writeFileSync(path.join(dir, 'CHECK.md'), '| File | Records | Gate |\n|---|---|---|\n| bills.jsonl | 11 | **GATE FAILED** |\n');
    expect(loadFiles(dir).every((i) => i.state === 'held' && /failed the 10% check gate/.test(i.held_reason!))).toBe(true);
    fs.writeFileSync(path.join(dir, 'CHECK.md'), '| File | Records | Gate |\n|---|---|---|\n| bills.jsonl | 11 | passed |\n');
    const line = JSON.parse(fs.readFileSync(path.join(dir, 'bills.jsonl'), 'utf8').split('\n')[0]!);
    fs.writeFileSync(path.join(dir, 'bills.jsonl'), JSON.stringify({ ...line, check: { status: 'uncertain' } }) + '\n');
    expect(loadFiles(dir)[0]!.state).toBe('held');
  });

  it('compare rows are ordered by date, never ranked; the CSV keeps "not yet researched" apart', () => {
    const live = buildLive(loadFiles().map((i) => ({ key: i.key, kind: i.kind, state: i.state, human_review: 'not_individually_reviewed', data: { ...i.data, slug: i.slug } })), { source: 'test' });
    const dates = live.compare.map((r: any) => String(r.date ?? ''));
    expect([...dates].sort()).toEqual(dates);
    expect(live.compare.every((r: any) => r.review === 'Not yet reviewed by a person')).toBe(true);
    expect(JSON.stringify(live.compare)).not.toMatch(/"score"|"rank"|strongest|weakest/i);
    const csv = compareCsv(live);
    expect(csv).toMatch(/not yet researched/);
    expect(csv.split('\n')[0]).toContain('Who it covers (the threshold)');
    expect(live.debates).toEqual([]);                               // 4 of 6 complete (8 Dec 2026), but the files carry no balance check: off
    expect(live.debatesStatus).toMatchObject({ total: 6, complete: 4, balanceChecked: 0, needed: 4, shown: 0 });
    expect(mentions('see S. 2937 and H.R. 5388', [{ slug: 'a', bill_number: 'S. 2937', short_title: null }, { slug: 'b', bill_number: 'H.R. 5388', short_title: null }, { slug: 'c', bill_number: 'S. 29', short_title: null }])).toEqual(['a', 'b']);
  });

  it('reads the stage from an official status file', () => {
    expect(stageFromBillStatus(statusXml([['2025-09-29', 'Introduced in Senate'], ['2025-09-29', 'Read twice and referred to the Committee on the Judiciary.']]))).toMatchObject({ stage: 'in_committee' });
    expect(stageFromBillStatus(statusXml([['2026-05-13', 'Introduced in House'], ['2026-07-22', 'On passage Passed by the Yeas and Nays: 216 - 212'], ['2026-12-01', 'Passed Senate with an amendment by Unanimous Consent.']]))).toMatchObject({ stage: 'passed_second_chamber', date: '2026-12-01' });
    expect(stageFromBillStatus(statusXml([['2027-01-05', 'Became Public Law No: 119-99.']]))).toMatchObject({ stage: 'signed_or_enacted' });
    expect(stageFromBillStatus('<billStatus/>')).toBeNull();
  });
});

describe('Phase 10: the database (versions, never deleted), the monthly re-check, the API and admin', () => {
  it('imports, keeps versions, re-checks a bill, writes history and points, serves only published items', async () => {
    const ctx = await setup();
    const db = ctx.db;
    const items = loadFiles();
    const first = await importItems(db, items);
    expect(first).toMatchObject({ created: 34, held: 2 });
    expect(await importItems(db, items)).toMatchObject({ created: 0, versioned: 0, unchanged: 34 });
    await expect(db.query(`DELETE FROM p10_items WHERE item_key = 'p10-bill-us-s2937'`)).rejects.toThrow(/never deleted/);
    await expect(db.query(`DELETE FROM p10_history`)).rejects.toThrow(/append-only/);
    await expect(db.query(`UPDATE p10_items SET data = '{}'::jsonb WHERE item_key = 'p10-bill-us-s2937'`)).rejects.toThrow(/never rewritten/);

    // the monthly re-check: S. 2937 passed the Senate (mock official status file); a bill with no status file is listed, not guessed
    const fetcher = async (u: string) => ({ ok: true, status: 200, text: async () => (/119s2937/.test(u)
      ? statusXml([['2025-09-29', 'Introduced in Senate'], ['2025-09-29', 'Read twice and referred to the Committee on the Judiciary.'], ['2026-11-30', 'Passed Senate without amendment by Voice Vote.']])
      : statusXml([['2025-01-01', 'Introduced in House']])) });
    const r = await recheckBills(db, fetcher, { runId: null });
    expect(r.moved).toEqual([{ key: 'p10-bill-us-s2937', from: 'in_committee', to: 'passed_first_chamber', date: '2026-11-30' }]);
    expect(r.finished).toBeGreaterThanOrEqual(2);                     // in force, enacted or dropped: not re-checked
    const versions = (await db.query<any>(`SELECT version, is_current FROM p10_items WHERE item_key = 'p10-bill-us-s2937' ORDER BY version`)).rows;
    expect(versions).toEqual([{ version: 1, is_current: false }, { version: 2, is_current: true }]);
    expect((await itemHistory(db, 'p10-bill-us-s2937')).find((h: any) => h.change === 'stage_changed')).toMatchObject({ from_value: 'in_committee', to_value: 'passed_first_chamber', change_date: '2026-11-30' });
    // a second re-check finds nothing new
    expect((await recheckBills(db, fetcher)).moved).toEqual([]);
    // monthly points: bills by stage (b) and stage dates (a)
    const { countSeries } = await import('../src/modules/series/index.js');
    await countSeries(db, { keys: ['law-and-standards'], now: new Date('2026-12-08T00:00:00Z') });
    const pts = (await db.query<any>(`SELECT measure, kind, breakdown, breakdown_value, value::int AS value FROM ts_points WHERE dataset = 'law-and-standards' AND measure IN ('bills_by_stage','bill_stage_dates')`)).rows;
    expect(pts.find((p: any) => p.measure === 'bills_by_stage' && p.breakdown === 'total')?.value).toBe(11);
    expect(pts.some((p: any) => p.measure === 'bill_stage_dates' && p.kind === 'a')).toBe(true);

    // public API: published only, labelled
    const bills = (await (await ctx.call('GET', '/v1/debates/bills')).json()) as any;
    expect(bills.items).toHaveLength(11);
    const one = (await (await ctx.call('GET', '/v1/debates/bills/us-s2937')).json()) as any;
    expect(one).toMatchObject({ stage_reached: 'passed_first_chamber', review: 'Not yet reviewed by a person' });
    expect(one.history.some((h: any) => h.change === 'stage_changed')).toBe(true);
    const cmp = (await (await ctx.call('GET', '/v1/debates/compare')).json()) as any;
    expect(cmp.rows.map((x: any) => x.slug)).not.toContain('us-ca-sb53');
    const csv = await ctx.call('GET', '/v1/debates/compare.csv');
    expect(csv.headers.get('content-type')).toMatch(/text\/csv/);
    expect(((await (await ctx.call('GET', '/v1/debates/pages')).json()) as any).items).toEqual([]);
    const emb = await ctx.call('GET', '/v1/embeds/page/compare-proposals');
    expect(emb.status).toBe(200);
    const html = await emb.text();
    expect(html).toContain('Compare proposals');
    expect(html).not.toMatch(/<script/i);
    expect(emb.headers.get('content-security-policy')).toMatch(/frame-ancestors \*/);

    // admin: the owner's review; unpublish needs a reason; an unpublished item stays unpublished after a re-import
    const advisor = await staffCaller(ctx, 'advisor');
    expect((await advisor('GET', '/debates')).status).toBe(403);
    const owner = await staffCaller(ctx, 'super_admin', 'Test owner');
    const ovr = await owner('GET', '/debates');
    if (ovr.status !== 200) throw new Error(`admin /debates: ${ovr.status} ${await ovr.text()}`);
    const ov = (await ovr.json()) as any;
    expect(ov.counts.compare_row).toEqual({ all: 10, published: 8, held: 2 });
    expect(ov.items[0].state).toBe('held');                            // sorted by risk
    expect(ov.debateSwitch).toMatchObject({ ready: 0, needed: 4, on: false });
    expect((await owner('POST', '/debates/p10-kt-us-s2937/unpublish', {})).status).toBe(400);
    expect((await owner('POST', '/debates/p10-kt-us-s2937/unpublish', { reason: 'test: wrong card' })).status).toBe(200);
    expect((await owner('POST', '/debates/p10-bill-us-hr8170/accept', {})).status).toBe(200);
    await importItems(db, items);
    const live = await liveFromDb(db);
    expect(live.keyTexts.map((k: any) => k.slug)).not.toContain('us-s2937');
    expect(live.bills.find((b: any) => b.slug === 'us-hr8170').review).toBeNull();   // reviewed by a person
    expect((await db.query(`SELECT count(*)::int AS n FROM p10_items WHERE item_key = 'p10-kt-us-s2937'`)).rows[0]).toEqual({ n: 2 });

    // the debate pages appear only once 4 complete pages passed the balance check
    const debates = ['p10-debate-pace', 'p10-debate-us-preemption', 'p10-debate-chips', 'p10-debate-liability'];
    for (const k of debates.slice(0, 3)) await recordBalance(db, k, { by: 'test', status: 'passed', complete: true });
    expect((await liveFromDb(db)).debates).toEqual([]);
    await recordBalance(db, debates[3]!, { by: 'test', status: 'passed', complete: true });
    const shown = (await liveFromDb(db)).debates;
    expect(shown).toHaveLength(4);
    expect(shown.every((d: any) => d.note === 'aipolicy takes no side in this debate.')).toBe(true);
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

describe('debate pages: whose positions are shown (8 Dec 2026)', () => {
  it('shows offices, office-holders and organisations speaking officially; never a private person or an unchecked position', () => {
    const p = (who: string, role: string, check = 'passed') => ({ who, role, date: '2026-01-01', quotes: ['q'], sources: [{ url: 'https://x.example/' }], check: { status: check } });
    const d = mapDebate({ question: 'q', happened: [], whats_next: [], positions: [
      p('A', 'office'), p('B', 'office-holder'), p('C', "organisation's official voice"), p('D', 'person'), p('E', 'private individual'), p('F', 'office', 'uncertain')] });
    expect(d.positions.map((x: any) => x.who)).toEqual(['A', 'B', 'C']);
    expect(d.held_positions).toBe(1);
  });
});

describe('quotes from official XML status files (8 Dec 2026)', () => {
  it('keep the words, not the markup', () => {
    const d = mapDebate({ question: 'q', positions: [], whats_next: [], happened: [{ date: '2025-07-01', what: 'w', quotes: ['<vote_result_text>Amendment Agreed to (99-1)</vote_result_text>'], sources: [{ url: 'https://x.example/' }], check: { status: 'passed' } }] });
    expect(d.happened[0].quote).toBe('Amendment Agreed to (99-1)');
    const e = mapDebate({ question: 'q', positions: [], whats_next: [], happened: [{ date: '2025-07-01', what: 'w', quotes: ['x'], sources: [{ url: 'https://x.example/', quote: '<vote_result_text>Amendment Agreed to (99-1)</vote_result_text>' }], check: { status: 'passed' } }] });
    expect(e.happened[0].sources[0].quote).toBe('Amendment Agreed to (99-1)');
  });
});
