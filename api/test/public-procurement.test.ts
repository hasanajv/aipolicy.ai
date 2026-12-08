// Public AI Procurement Database (database 10; Monday prompt of 7 Dec 2026, Phase 2 C; docs/PROCUREMENT.md; migration 379).
// The rules under test: a notice counts only with the notice's own AI words; decision P (published only after the
// independent check passed, labelled not individually reviewed; held categories held); the database refuses an incomplete
// or unchecked publication; "bought but not registered" is an admin-only lead, never public; the Register link; versions and
// snapshots from the first record; search rules are versioned (a change needs its reason); the go-live threshold (one
// jurisdiction complete for 2024–2026, checked records, rules published). No network: files go to a temporary folder.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { PUBLIC_PROCUREMENT, cpvFamilies } from '../src/modules/datasets/public-procurement/index.js';
import { importFile, importPublicProcurement, mapLine, portalOf, noticeKind, recheckChecklistHolds } from '../src/jobs/public-procurement-import.js';
import { applyLive, liveStatus } from '../src/jobs/public-procurement-live.js';
import { checklist, loadRecord } from '../src/modules/observatory/store.js';
import { syncVersions } from '../src/modules/publishing/versions.js';

const line = (id: string, o: Record<string, unknown> = {}) => ({
  id, notice_kind: 'award', portal: 'contracts_finder', country: 'GB', buyer_name: `Sample council ${id}`, buyer_level: 'local', suppliers: ['Sample Supplier Ltd'],
  title: `Sample AI casework assistant ${id}`, purpose_quote: 'Supply of an AI-assisted casework triage tool (sample).', purpose_summary: 'A council buys a tool that sorts casework (sample).',
  value_amount: 120000, value_currency: 'GBP', value_label: 'awarded value', procedure_type: 'Open procedure', notice_date: '2025-03-04', award_date: '2025-02-20',
  contract_start: '2025-04-01', contract_end: '2027-03-31', notice_id: `CF-SAMPLE-${id}`, notice_url: `https://www.contractsfinder.service.gov.uk/notice/sample-${id}`,
  classification_codes: ['72000000', '48000000-8'], why_ai_quote: 'uses machine learning to triage cases (sample)', matched_terms: ['machine learning'], search_rules_version: 'UK-1',
  register_status: 'not_checked', date_retrieved: '2026-12-07',
  quotes: { buyer_name: 'Sample council (sample).', suppliers: 'Awarded to Sample Supplier Ltd (sample).', value_amount: 'Awarded value £120,000 (sample).', procedure_type: 'Open procedure (sample).', notice_date: 'Published 4 March 2025 (sample).', award_date: 'Awarded 20 February 2025 (sample).' },
  sources: [{ url: `https://www.contractsfinder.service.gov.uk/notice/sample-${id}`, title: 'Award notice (sample)', retrieved: '2026-12-07', quote: 'uses machine learning to triage cases (sample)' }],
  check: { status: 'passed', notes: 'quotes found on the notice (sample)' }, ...o });
function batch(lines: unknown[], gate: string | null, coverage?: unknown[]): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ppr-'));
  const f = path.join(dir, 'batch-1.jsonl');
  fs.writeFileSync(f, lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
  if (gate) fs.writeFileSync(path.join(dir, 'batch-1-check.md'), `# Check of batch 1\n\n10% check gate: ${gate}.\n`);
  if (coverage) fs.writeFileSync(path.join(dir, 'batch-1-coverage.json'), JSON.stringify(coverage));
  return f;
}
const counts = { registryPublicMin: 50, registryCellMin: 10 };

describe('Public AI Procurement: mapping a research line', () => {
  it('keeps the notice\'s words, codes the CPV families by rule, reads nested forms, decides what is held', () => {
    expect(cpvFamilies(['72212000-4', 'CPV 48000000', '85000000'])).toEqual(['48000000', '72000000']);
    expect(cpvFamilies(['85000000'])).toEqual([]);
    expect(portalOf(null, 'https://ted.europa.eu/en/notice/-/detail/1-2025')).toBe('ted');
    expect(portalOf('Find a Tender')).toBe('find_a_tender');
    expect(noticeKind('Contract award notice')).toBe('award');
    expect(noticeKind('Tender notice')).toBe('tender');
    const m = mapLine(line('a') as any, { gate: 'passed' });
    expect(m.holdReason).toBeNull();
    expect(m.fields).toMatchObject({ portal: 'contracts_finder', search_jurisdiction: 'UK', cpv_families: ['48000000', '72000000'], value_amount: 120000, value_currency: 'GBP', buyer_level: 'local' });
    expect(m.sources[0]).toMatchObject({ source_type: 'official_notice' });
    const nested = mapLine({ id: 'n', notice_kind: 'tender', country: 'FR', buyer: { name: 'Sample ministry', level: 'national' }, purpose: { quote: 'An AI system (sample).', summary: 'ours' },
      money: { value: '1,000', currency: 'eur', label: 'estimated value' }, identification: { notice_id: '123-2025', notice_url: 'https://ted.europa.eu/en/notice/-/detail/123-2025', why_ai_quote: 'artificial intelligence', classification_codes: ['48000000'] },
      check: { status: 'passed' } } as any, { gate: 'passed' });
    expect(nested.fields).toMatchObject({ portal: 'ted', search_jurisdiction: 'EU', buyer_name: 'Sample ministry', buyer_level: 'national', value_amount: 1000, value_currency: 'EUR', notice_kind: 'tender', procedure_type: 'not stated' });
    // the research file's own shape (batch 1): names written out, money.values[], codes { scheme, codes[] }, register_link words
    const rf = mapLine({ id: 'r', jurisdiction: 'United Kingdom', portal: 'Find a Tender', record_kind: 'tender closed without an award', buyer: { name: 'Sample trust', country: 'United Kingdom', level: 'Regional or local authority' },
      suppliers: [{ name: 'Sample Ltd', companies_house_number: '1' }], purpose_quote: 'An AI tool (sample).', summary_aipolicy: 'ours', money: { values: [{ label: 'contract value', amount: 10, currency: 'GBP' }] },
      process: { procedure_type: 'Open', notice_date: '2026-01-02', contract_period: { start: '2026-02-01', end: 'not stated' } },
      identification: { notice_id: '1-2026', url: 'https://www.find-tender.service.gov.uk/Notice/1-2026', classification_codes: { scheme: 'CPV', codes: [{ code: '72000000', description: 'IT services' }] }, why_ai_quote: 'machine learning', matched_terms: ['machine learning'], earlier_notices_same_procurement: ['0-2025'] },
      register_link: 'none found by name match (sample)', quotes: { why_ai: 'machine learning', money: 'contract value 10' } } as any, { gate: 'passed', verdict: { status: 'passed', notes: null } });
    expect(rf.fields).toMatchObject({ country: 'GB', search_jurisdiction: 'UK', notice_kind: 'tender', buyer_level: null, buyer_level_stated: 'Regional or local authority', value_amount: 10, value_currency: 'GBP', value_label: 'contract value',
      contract_start: '2026-02-01', contract_end: null, classification_codes: ['CPV 72000000 (IT services)'], cpv_families: ['72000000'], related_notice_ids: ['0-2025'], register_status: 'not_found', purpose_summary: 'ours' });
    expect(rf.lead).toBe(true);
    expect(rf.claims.map((c) => c.field)).toEqual(expect.arrayContaining(['why_ai_quote', 'value_amount', 'purpose_quote']));
    expect(mapLine(line('b', { check: { status: 'uncertain' } }) as any, { gate: 'passed' }).holdReason).toMatch(/uncertain/);
    expect(mapLine(line('c', { held_reason: 'named private individual' }) as any, { gate: 'passed' }).holdReason).toMatch(/private individual/);
    expect(mapLine(line('d') as any, { gate: 'failed' }).holdReason).toMatch(/failed the 10% check gate/);
    // a Register entry that does not exist is not linked (never guessed)
    expect(mapLine(line('e', { register_entry_id: 'AR-0000000000' }) as any, { gate: 'passed', registerIds: new Set() }).fields).toMatchObject({ register_entry_id: null, register_status: 'not_checked' });
    expect(mapLine(line('f', { register_status: 'not_found' }) as any, { gate: 'passed' }).lead).toBe(true);
    expect(() => mapLine(line('g', { portal: 'a news site', notice_url: 'https://news.example.com/x' }) as any, { gate: 'passed' })).toThrow(/official portals/);
    // round 2 shapes (8 Dec 2026): AusTender, TED notice_result_value / lots / placeholders, gross-only values
    const base = { purpose_quote: 'An AI tool (sample).', check: { status: 'passed' }, record_kind: 'contract award' };
    const au = mapLine({ ...base, id: 'au', jurisdiction: 'Australia (federal)', portal: 'AusTender', buyer: { name: 'Sample department', country: 'Australia', level: 'federal (Commonwealth)' },
      money: { contract_value: 445280, currency: 'AUD', label: 'contract value (sample)' }, identification: { notice_id: 'CN1', url: 'https://www.tenders.gov.au/Cn/Show/CN1', why_ai_quote: 'AI' } } as any, { gate: 'passed' });
    expect(au.fields).toMatchObject({ portal: 'other_official', country: 'AU', search_jurisdiction: 'AU', buyer_level: 'national', value_amount: 445280, value_currency: 'AUD' });
    const ted = (money: unknown) => mapLine({ ...base, id: 't', portal: 'Tenders Electronic Daily (TED)', buyer: { name: 'Sample body', country: 'Iceland' }, money,
      identification: { notice_id: '1-2026', url: 'https://ted.europa.eu/en/notice/-/detail/1-2026', why_ai_quote: 'AI' } } as any, { gate: 'passed' }).fields;
    expect(ted({ notice_result_value: 1000, currency: 'EUR', label: 'x'.repeat(150) + '; ' + 'y'.repeat(100) })).toMatchObject({ country: 'IS', value_amount: 1000, value_label: 'x'.repeat(150) + ' (see notes)' });
    expect(ted({ notice_result_value: -1, currency: 'EUR', label: 'total value' })).toMatchObject({ value_amount: null, value_label: expect.stringMatching(/placeholder/) });
    expect(ted({ estimated_values_by_lot: [10, 20], currency: 'EUR', label: 'estimate per lot' })).toMatchObject({ value_amount: null, value_label: 'several values, not added up: lot 1 10 EUR; lot 2 20 EUR' });
    expect(ted({ values: [{ label: 'award value', amount: 'not stated', amount_gross: 1200, currency: 'GBP' }] })).toMatchObject({ value_amount: 1200, value_label: expect.stringMatching(/including VAT/) });
  });
});

describe('Public AI Procurement: import under decision P', () => {
  it('publishes checked contracts with the not-yet-reviewed label, holds the rest, versions and snapshots from the first record; idempotent', async () => {
    const { db } = await setup();
    const f = batch([line('pp-1'), line('pp-2', { check: { status: 'uncertain', notes: 'value unclear' } }), line('pp-3', { why_ai_quote: null }), { id: 'bad', country: 'Britain' }], 'passed',
      [{ jurisdiction: 'UK', portal: 'contracts_finder', notice_kind: 'award', period_from: '2024-01-01', period_to: '2026-12-07', rules_version: 'UK-1', searched_on: '2026-12-07', complete: true, candidates: 40, records: 3, excluded: 37 }]);
    const r = await importPublicProcurement(db, [f], { snapshotCounts: counts });
    expect(r).toMatchObject({ records_before: 0, records_after: 3 });
    const o = r.files[0]!;
    expect(o.published).toHaveLength(1);
    expect(o.held).toHaveLength(2);           // uncertain; missing AI words (blocking item) → held, never published
    expect(o.invalid).toHaveLength(1);
    expect(o.coverage).toBe(1);
    const id = o.published[0]!;
    expect(id).toMatch(/^PP-[0-9A-F]{8}$/);
    expect((await db.query<any>(`SELECT state, approval_basis FROM obs_records WHERE id = $1`, [id])).rows[0]).toEqual({ state: 'published', approval_basis: 'owner_decision' });
    expect((await db.query(`SELECT value FROM ev_verification WHERE current AND subject_type = 'ppr_contracts' AND subject_id = $1 AND dimension = 'human_review'`, [id])).rows[0]).toEqual({ value: 'bulk_published_no_individual_review' });
    expect((await db.query<any>(`SELECT cpv_families FROM ppr_contracts WHERE id = $1`, [id])).rows[0].cpv_families).toEqual(['48000000', '72000000']);
    expect((await db.query(`SELECT 1 FROM rec_versions WHERE subject_type = 'ppr_contracts'`)).rows.length).toBeGreaterThanOrEqual(3);
    expect((await syncVersions(db)).reconciliation.every((x) => x.ok)).toBe(true);
    expect(r.snapshot).toMatch(/^\d{4}-\d{2}-\d{2}/);
    const snap = (await db.query<{ manifest: string }>(`SELECT manifest FROM ds_snapshots WHERE dataset = 'public-procurement'`)).rows[0]!;
    expect(JSON.parse(snap.manifest).records.map((x: [string]) => x[0])).toEqual([id]);
    expect((await importFile(db, f)).existing).toBe(3);
  });

  it('the database refuses an owner-decision publication without a passed check, and a publication without the AI words', async () => {
    const { db } = await setup();
    const o = await importFile(db, batch([line('t-1', { check: { status: 'uncertain' } })], 'passed'));
    const id = o.held[0]!.id;
    await db.query(`UPDATE obs_records SET state = 'in_review' WHERE id = $1`, [id]);
    const pub = `UPDATE obs_records SET state = 'published', approval_basis = 'owner_decision', approval_decision = 'x', approved_by = 'x', published_by = 'x', approved_at = now(), published_at = now() WHERE id = $1`;
    await expect(db.query(pub, [id])).rejects.toThrow(/ppr_owner_decision_needs_passed_check/);
    await db.query(`UPDATE ppr_contracts SET why_ai_quote = NULL WHERE id = $1`, [id]);
    await expect(db.query(pub, [id])).rejects.toThrow(/ppr_contract_complete/);
    const items = checklist(PUBLIC_PROCUREMENT, (await loadRecord(db, PUBLIC_PROCUREMENT, id))!);
    expect(items.find((x) => x.id === 'why_ai')).toMatchObject({ ok: false, blocking: true });
  });
});

describe('Public AI Procurement: an award without a notice date (USAspending)', () => {
  it('is published (notice date not required, docs/PROCUREMENT.md §2); a checklist-only hold is re-checked once and closed', async () => {
    const { db } = await setup();
    const o = await importFile(db, batch([line('ua-1', { portal: 'usaspending', country: 'US', notice_date: 'not stated', quotes: {} })], 'passed'));
    expect(o.published).toHaveLength(1);
    const o2 = await importFile(db, batch([line('ua-2', { purpose_quote: null })], 'passed'));
    expect(o2.held[0]!.reason).toMatch(/^not published: checklist_open/);
    expect(await recheckChecklistHolds(db)).toEqual({ holds: 1, published: 0, still_held: 1 });   // still open: stays held
    expect((await db.query(`SELECT state FROM pub_holds WHERE dataset = 'public-procurement'`)).rows).toEqual([{ state: 'held' }]);
  });
});

describe('Public AI Procurement: public API, leads and the owner\'s review', () => {
  it('serves published contracts only and never the lead; review sorted by risk; leads admin-only; Register link; rules and coverage', async () => {
    const ctx = await setup();
    await ctx.db.query(`INSERT INTO algo_sources (id, name, kind, jurisdiction, url) SELECT 'test-src', 'Test source', 'register', 'GB', 'https://register.example.org' WHERE NOT EXISTS (SELECT 1 FROM algo_sources WHERE id = 'test-src')`).catch(() => {});
    const o = await importFile(ctx.db, batch([line('p-1', { register_status: 'not_found', register_note: 'searched the Register by buyer (sample)' }), line('p-2', { quotes: {} }), line('h-1', { check: { status: 'uncertain' } })], 'passed'));
    const [a, b] = o.published as [string, string];
    const held = o.held[0]!.id;
    expect(o.leads).toBe(1);
    const list = await (await ctx.call('GET', '/v1/public-procurement/records')).json() as any;
    expect(list.total).toBe(2);
    expect((await ctx.call('GET', `/v1/public-procurement/records/${held}`)).status).toBe(404);
    const pub = await (await ctx.call('GET', `/v1/public-procurement/records/${a}`)).json() as any;
    expect(pub).toMatchObject({ id: a, notice_kind: 'award', labels: { notice_kind: 'Contract award' } });
    for (const k of ['register_status', 'register_note', 'check_status', 'research_notes', 'held_reason', 'possible_duplicate_of']) expect(pub[k], k).toBeUndefined();
    expect(JSON.stringify(list)).not.toMatch(/not_found|not registered/i);
    const ds = await (await ctx.call('GET', '/v1/datasets')).json() as any;
    expect(ds.items.map((d: any) => d.id)).not.toContain('public-procurement');
    expect((await ctx.call('GET', '/v1/datasets/public-procurement/snapshots')).status).toBe(404);
    // the old, retired procurement database stays retired and unreachable
    expect((await ctx.call('GET', '/v1/procurement/records')).status).toBe(404);

    const advisor = await staffCaller(ctx, 'advisor');
    expect((await advisor('GET', '/public-procurement/leads')).status).toBe(403);
    const owner = await staffCaller(ctx, 'super_admin', 'Test owner');
    const rev = await (await owner('GET', '/public-procurement/review')).json() as any;
    expect(rev.counts).toEqual({ awaiting_review: 2, held: 1, waiting: 0 });
    expect(rev.leads).toBe(1);
    expect(rev.items[0]).toMatchObject({ id: held, risk: 'high' });
    const leads = await (await owner('GET', '/public-procurement/leads')).json() as any;
    expect(leads.items.map((x: any) => x.id)).toEqual([a]);
    expect((await owner('GET', '/public-procurement/review.xlsx')).status).toBe(200);
    // the Register link: an unknown entry is refused
    expect((await owner('POST', `/public-procurement/records/${b}/register`, { register_entry_id: 'AR-0000000000' })).status).toBe(400);
    expect((await owner('POST', `/public-procurement/records/${b}/register`, { register_entry_id: null, register_status: 'not_found' })).status).toBe(200);
    expect(((await (await owner('GET', '/public-procurement/leads')).json()) as any).items).toHaveLength(2);
    // accept, reject (unpublished, kept), approve held
    expect((await owner('POST', `/public-procurement/records/${a}/accept`, {})).status).toBe(200);
    const rj = await (await owner('POST', `/public-procurement/records/${b}/reject`, { reason: 'generic IT (test)' })).json() as any;
    expect(rj).toMatchObject({ state: 'unpublished', correction_suggested: true });
    expect((await ctx.db.query(`SELECT 1 FROM obs_records WHERE id = $1`, [b])).rows).toHaveLength(1);
    expect((await owner('POST', `/public-procurement/records/${held}/approve`, { acknowledge: true })).status).toBe(200);
    // search rules: versioned; a change needs its reason; a version is never edited
    const rules = await (await owner('GET', '/public-procurement/rules')).json() as any;
    expect(rules.items.map((r: any) => r.version)).toEqual(expect.arrayContaining(['EU-1', 'UK-1', 'UK-2', 'US-1']));
    expect((await owner('POST', '/public-procurement/rules', { version: 'UK-3', jurisdiction: 'UK', written_on: '2026-12-08', replaces: 'UK-2', document: 'docs/PROCUREMENT.md' })).status).toBe(400);
    expect((await owner('POST', '/public-procurement/rules', { version: 'UK-3', jurisdiction: 'UK', written_on: '2026-12-08', replaces: 'UK-2', change_reason: 'added "ambient voice" (test)', document: 'docs/PROCUREMENT.md' })).status).toBe(201);
    expect((await owner('POST', '/public-procurement/rules', { version: 'UK-3', jurisdiction: 'UK', written_on: '2026-12-08', document: 'x x x' })).status).toBe(409);
    const cov = await owner('POST', '/public-procurement/coverage', { jurisdiction: 'UK', portal: 'find_a_tender', notice_kind: 'award', period_from: '2024-01-01', period_to: '2026-12-07', rules_version: 'UK-1', searched_on: '2026-12-07', complete: true });
    expect(cov.status).toBe(201);
  });
});

describe('Public AI Procurement: the go-live threshold', () => {
  it('stays off until one jurisdiction is complete (every portal × kind), with checked records and its rules published', async () => {
    const { db } = await setup();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ppr-live-'));
    const file = path.join(dir, 'public-procurement-live.json'), content = path.join(dir, 'public-procurement.json');
    fs.writeFileSync(content, JSON.stringify({ methodology: { searchRules: [] } }));
    await importFile(db, batch([line('l-1')], 'passed'));
    const run = (portal: string, kind: string, complete = true, on = '2026-12-07') => db.query(`INSERT INTO ppr_search_coverage (jurisdiction, portal, notice_kind, period_from, period_to, rules_version, searched_on, complete, recorded_by)
      VALUES ('UK',$1,$2,'2024-01-01',$4,'UK-1',$4,$3,'test')`, [portal, kind, complete, on]);
    await run('contracts_finder', 'award'); await run('contracts_finder', 'tender'); await run('find_a_tender', 'award'); await run('find_a_tender', 'tender', false);
    let s = await applyLive(db, { file, contentFile: content });
    const uk = () => s.jurisdictions.find((j) => j.jurisdiction === 'UK')!;
    expect(s.met).toBe(false);
    expect(uk()).toMatchObject({ complete: false, missing_runs: ['find_a_tender/tender'], published: 1 });
    expect(JSON.parse(fs.readFileSync(file, 'utf8')).jurisdictions).toEqual([]);
    await run('find_a_tender', 'tender', true, '2026-12-08');   // a re-run the next day, read to the end
    s = await liveStatus(db, { contentFile: content });
    expect(uk()).toMatchObject({ complete: true, rules_published: false, met: false });     // the rules must be published first
    fs.writeFileSync(content, JSON.stringify({ methodology: { searchRules: [{ version: 'UK-1' }] } }));
    // an unchecked record keeps it off
    const o = await importFile(db, batch([line('l-2', { check: undefined })], 'passed'));
    expect(o.held).toHaveLength(1);
    s = await liveStatus(db, { contentFile: content });
    expect(uk()).toMatchObject({ unchecked: 1, met: false });
    await db.query(`UPDATE ppr_contracts SET check_status = 'uncertain' WHERE id = $1`, [o.held[0]!.id]);
    s = await applyLive(db, { file, contentFile: content });
    expect(s).toMatchObject({ met: true, qualifying: ['UK'] });
    expect(JSON.parse(fs.readFileSync(file, 'utf8')).jurisdictions).toEqual(['UK']);
    expect((await db.query<any>(`SELECT public FROM ds_datasets WHERE id = 'public-procurement'`)).rows[0].public).toBe(true);
  });

  it('the rollback switch: a retired dataset answers 404', async () => {
    const ctx = await setup();
    await ctx.db.query(`UPDATE ds_datasets SET status = 'retired', public = false WHERE id = 'public-procurement'`);
    expect((await ctx.call('GET', '/v1/public-procurement/meta')).status).toBe(404);
  });
});

describe('Public AI Procurement: owner decision 17 (independent judges, no human review queue)', () => {
  it('publishes a held contract on the judges\' passed check with their fixes and claims, rejects another (kept), and the owner\'s review no longer lists them', async () => {
    const { db } = await setup();
    const { applyCheckCorrections, publishByOwnerDecision, rejectByDecision } = await import('../src/modules/observatory/store.js');
    const { reviewQueue } = await import('../src/admin/public-procurement.js');
    const o = await importFile(db, batch([line('j-1', { check: { status: 'uncertain' } }), line('j-2', { check: { status: 'uncertain' } }), line('j-3')], 'passed'));
    const [pub, rej] = o.held.map((x) => x.id) as [string, string];
    const waiting = await reviewQueue(db);
    expect(waiting.map((i) => i.id)).toEqual(expect.arrayContaining([pub, rej, o.published[0]]));
    const by = 'import (adjudication test, owner decision 17: independent judges, not yet reviewed by a person)';
    const cur = (await loadRecord(db, PUBLIC_PROCUREMENT, pub))!;
    await applyCheckCorrections(db, PUBLIC_PROCUREMENT, pub, { fields: { value_amount: 90000, check_status: 'passed', check_notes: 'judges re-opened the notice (test)' },
      claims: [...cur.claims.filter((c) => c.field !== 'value_amount'), { field: 'value_amount', statement: null, quote: 'Lot 2 value £90,000 (sample).', page: null, section: null, source_index: 0 } as any] }, by, 'judges\' fixes (test)');
    const fixed = (await loadRecord(db, PUBLIC_PROCUREMENT, pub))!;
    expect(fixed.claims.find((c) => c.field === 'value_amount')?.quote).toBe('Lot 2 value £90,000 (sample).');
    await publishByOwnerDecision(db, PUBLIC_PROCUREMENT, pub, { approver: 'Owner decision 17 (test)', publisher: 'Adjudication test publication', checkedOn: '2026-12-08',
      reference: 'docs/prompts/OWNER-DECISIONS-2026-12-08.md, owner decision 17; test line 1', note: 'not yet reviewed by a person (test)' });
    await rejectByDecision(db, PUBLIC_PROCUREMENT, rej, { by, reason: 'AI not the thing bought (test)', reference: 'owner decision 17; test line 2' });
    const states = Object.fromEntries((await db.query<{ id: string; state: string; approval_basis: string }>(`SELECT id, state, approval_basis FROM obs_records WHERE id = ANY($1::text[])`, [[pub, rej]])).rows.map((r) => [r.id, `${r.state}/${r.approval_basis}`]));
    expect(states).toEqual({ [pub]: 'published/owner_decision', [rej]: 'rejected/person' });
    const { decideHold } = await import('../src/modules/publishing/holds.js');
    for (const [id, st] of [[pub, 'published'], [rej, 'rejected']] as const) {
      for (const h of (await db.query<{ id: number }>(`SELECT id::int AS id FROM pub_holds WHERE subject_id = $1 AND state = 'held'`, [id])).rows) await decideHold(db, h.id, st, { name: by, staffId: null }, 'judges (test)');
    }
    const ids = (await reviewQueue(db)).map((i) => i.id);
    expect(ids).not.toContain(pub);
    expect(ids).not.toContain(rej);
    expect(ids).toContain(o.published[0]);   // published under decision P, not decided by the judges: still waiting
  });
});
