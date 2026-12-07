// Commitments Tracker (Frontier AI & Commitments Observatory; Monday prompt of 7 Dec 2026, Phase 2 B + Phase 10 A statuses;
// docs/COMMITMENTS-TRACKER.md; migration 378). The rules under test: rule 7 (no status without evidence: "not yet
// assessed"); "not kept" is published as "not yet assessed" — no evidence, no date, no source, no claim — until the owner
// accepts it; every status change is a dated history entry with its evidence (append-only); decision P publication and
// holds; the review queue sorted by risk with Accept / Reject / Fix / accept-not-kept / reject-not-kept and Excel; due soon;
// versions and snapshots from the first record; the go-live threshold. No network: research files go to a temporary folder.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import { COMMITMENTS_TRACKER, shownStatus, reviewRisk } from '../src/modules/datasets/commitments-tracker/index.js';
import { importCommitments, importFile, mapLine, status as statusOf } from '../src/jobs/commitments-tracker-import.js';
import { applyLive, itemNumber, liveStatus, signatories } from '../src/jobs/commitments-tracker-live.js';
import { dueSoon } from '../src/admin/commitments-tracker.js';
import { checklist, loadRecord } from '../src/modules/observatory/store.js';

const INST = 'https://instrument.example.org/commitments';
const line = (id: string, o: Record<string, unknown> = {}) => ({
  id, organisation_name: 'Sample AI Lab (sample)', organisation_type: 'company', country: 'US',
  instrument_name: 'Sample voluntary commitments (sample)', instrument_type: 'voluntary_commitment', instrument_key: 'sample_2023', instrument_item: '1', instrument_date: '2023-07-21', instrument_url: INST,
  promise_quote: 'The companies commit to internal and external security testing of their AI systems before their release (sample).', promise_summary: 'Test systems before release (sample).',
  topic: 'security testing', due_date: 'none stated', check_by_date: null, what_would_show_kept: 'A published report of pre-release testing (sample).',
  status: 'kept', evidence: [{ url: 'https://lab.example.org/report', quote: 'We tested the model before release (sample).', type: 'own_report', date: '2024-03-01' }], date_assessed: '2026-12-06',
  quotes: { promise_summary: 'security testing of their AI systems before their release (sample)' },
  sources: [{ url: INST, title: 'Commitments (sample)', retrieved: '2026-12-06', quote: 'The companies commit to internal and external security testing (sample).' }],
  check: { status: 'passed', notes: 'quotes found (sample)' }, date_retrieved: '2026-12-06', ...o });

function batch(lines: unknown[], gate: string | null): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ctr-'));
  const f = path.join(dir, 'batch-1.jsonl');
  fs.writeFileSync(f, lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
  if (gate) fs.writeFileSync(path.join(dir, 'batch-1-check.md'), `# Check of batch 1\n\n10% check gate: ${gate}.\n`);
  return f;
}
const counts = { registryPublicMin: 50, registryCellMin: 10 };
const publicStatus = async (ctx: any, id: string) => (await (await ctx.call('GET', `/v1/commitments-tracker/records/${id}`)).json()) as any;

describe('Commitments Tracker: mapping a research line (rule 7, Phase 10 A statuses)', () => {
  it('keeps the words, records "not yet assessed" without evidence, masks "not kept", and decides what is held', () => {
    expect(statusOf('partly kept')).toBe('partly_kept');
    expect(statusOf('not yet due')).toBe('not_yet_due');
    expect(statusOf('broken promise')).toBeNull();                       // never guessed
    expect(itemNumber('Commitment VIII')).toBe(8);
    expect(itemNumber('3. Security testing')).toBe(3);
    expect(signatories('us_voluntary_2023')).toHaveLength(15);
    expect(signatories('seoul_frontier_2024')).toHaveLength(20);
    const m = mapLine(line('a') as any, { gate: 'passed' });
    expect(m.holdReason).toBeNull();
    expect(m.fields).toMatchObject({ assessed_status: 'kept', topic: 'security_testing', due_date: 'none stated', check_by_basis: 'none_stated', assessed_evidence_type: 'own_report' });
    expect(m.sources.map((s) => s.source_type)).toEqual(['instrument', 'organisation_document']);
    // no evidence → not yet assessed (and why, in the internal notes)
    const n = mapLine(line('b', { evidence: [] }) as any, { gate: 'passed' });
    expect(n.fields.assessed_status).toBe('not_yet_assessed');
    expect(n.downgraded).toMatchObject({ from: 'kept' });
    expect(mapLine(line('c', { status: 'extended', extended_to: '2027-01' }) as any, { gate: 'passed' }).fields.assessed_status).toBe('not_yet_assessed');   // no announcement
    expect(mapLine(line('d', { status: 'not yet due', evidence: [] }) as any, { gate: 'passed' }).fields.assessed_status).toBe('not_yet_assessed');       // no check-by date
    expect(mapLine(line('e', { status: 'not yet due', evidence: [], check_by_date: '2027-03-01' }) as any, { gate: 'passed' }).fields.assessed_status).toBe('not_yet_due');
    // not kept: the evidence stays internal (no public source, no claim), the record is NOT held for it
    const nk = mapLine(line('f', { status: 'not kept', evidence: [{ url: 'https://regulator.example.org/finding', quote: 'The company did not test (sample).', type: 'regulator_finding' }], quotes: { evidence: 'did not test' } }) as any, { gate: 'passed' });
    expect(nk).toMatchObject({ masked: true, holdReason: null });
    expect(nk.sources.map((s) => s.url)).toEqual([INST]);
    expect(nk.claims.map((c) => c.field)).toEqual(['promise_quote']);
    expect(shownStatus(nk.fields)).toMatchObject({ status: 'not_yet_assessed', evidence_url: null, date_assessed: null });
    expect(mapLine(line('g', { check: { status: 'uncertain' } }) as any, { gate: 'passed' }).holdReason).toMatch(/uncertain/);
    expect(mapLine(line('h') as any, { gate: 'failed' }).holdReason).toMatch(/10% check gate/);
    expect(mapLine(line('i', { topic: 'safety culture' }) as any, { gate: 'passed' }).holdReason).toMatch(/topic/);
    expect(mapLine(line('j', { disputed: true }) as any, { gate: 'passed' }).holdReason).toMatch(/own position/);
    expect(() => mapLine(line('k', { instrument_url: 'not a link' }) as any, { gate: 'passed' })).toThrow(/instrument_url/);
    expect(reviewRisk({ assessed_status: 'not_kept', check_status: 'passed' }).level).toBe('high');
  });

  it('reads the research helpers\' shape (instrument object, promise_number, summary_aipolicy, quote aliases)', () => {
    const raw = { id: 'r-1', organisation: 'Sample Lab (sample)', organisation_type: 'company', promise_number: 'III', promise_quote: 'assess the risks (sample)', summary_aipolicy: 'Assess risks. (summary: aipolicy)',
      instrument: { name: 'Frontier AI Safety Commitments, AI Seoul Summit 2024', type: 'voluntary commitment', date: '2024-05-21', url: INST, issuer: 'Sample (sample)' },
      topic: 'risk thresholds', due_date: 'none stated', check_by_date: null, check_by_basis: 'no date stated in the source', status: 'kept',
      evidence: [{ url: 'https://lab.example.org/fw', quote: 'Version 1.0 (sample)', document: 'Framework (sample)', document_date: '2024-07-02' }], date_assessed: '2026-12-07', disputed: false,
      quotes: { organisation: 'Sample Lab', promise: 'assess the risks', status: 'Version 1.0 (sample)' }, sources: [{ url: INST, retrieved: '2026-12-07', quote: 'assess the risks (sample)' }],
      check: { status: 'passed', notes: 'ok', date: '2026-12-07', checked_by: 'x' }, held_reason: null };
    const m = mapLine(raw as any, { gate: 'passed' });
    expect(m.holdReason).toBeNull();
    expect(m.fields).toMatchObject({ organisation_name: 'Sample Lab (sample)', instrument_key: 'seoul_frontier_2024', instrument_item: 'III', instrument_type: 'voluntary_commitment',
      promise_summary: 'Assess risks.', check_by_basis: 'none_stated', assessed_status: 'kept', assessed_evidence_date: '2024-07-02', disputed: 'no' });
    expect(m.claims.map((c) => c.field).sort()).toEqual(['evidence_quote', 'organisation_name', 'promise_quote']);
    expect(m.fields.research_notes).toMatch(/Check-by basis \(research\): no date stated/);
  });
});

describe('Commitments Tracker: import, "not kept" and the status history', () => {
  it('publishes under decision P, masks "not kept" until accepted, keeps a dated history, refuses bad statuses; versions and snapshot from the first record', async () => {
    const ctx = await setup();
    const { db } = ctx;
    const f = batch([line('ct-1'), line('ct-2', { status: 'not kept', instrument_item: '2', evidence: [{ url: 'https://regulator.example.org/finding', quote: 'The company did not test (sample).', type: 'regulator_finding', date: '2025-01-10' }] }),
      line('ct-3', { check: { status: 'uncertain' } }), { id: 'bad' }], 'passed');
    const r = await importCommitments(db, [f], { snapshotCounts: counts });
    const o = r.files[0]!;
    expect(r).toMatchObject({ records_before: 0, records_after: 3 });
    expect(o.published).toHaveLength(2);
    expect(o.held).toHaveLength(1);
    expect(o.invalid).toHaveLength(1);
    expect(o.not_kept_waiting).toHaveLength(1);
    const [kept, nk] = o.published as [string, string];
    expect(o.not_kept_waiting[0]).toBe(nk);
    expect(kept).toMatch(/^CT-[0-9A-F]{8}$/);
    expect((await db.query(`SELECT value FROM ev_verification WHERE current AND subject_type = 'ctr_promises' AND subject_id = $1 AND dimension = 'human_review'`, [kept])).rows[0]).toEqual({ value: 'bulk_published_no_individual_review' });
    // public: kept with its evidence; "not kept" as "not yet assessed", nothing of its evidence shown
    const pk = await publicStatus(ctx, kept);
    expect(pk).toMatchObject({ status: 'kept', evidence_url: 'https://lab.example.org/report', date_assessed: '2026-12-06', labels: { status: 'Kept' } });
    expect(pk.assessed_status).toBeUndefined();
    const pn = await publicStatus(ctx, nk);
    expect(pn).toMatchObject({ status: 'not_yet_assessed', evidence_url: null, evidence_quote: null, date_assessed: null });
    expect(JSON.stringify(pn)).not.toMatch(/did not test|regulator\.example/);
    const hn = await (await ctx.call('GET', `/v1/commitments-tracker/records/${nk}/status-history`)).json() as any;
    expect(JSON.stringify(hn)).not.toMatch(/did not test|not_kept/);
    expect((await ctx.call('GET', `/v1/commitments-tracker/records/${o.held[0]!.id}/status-history`)).status).toBe(404);   // held: not public
    // the database refuses a status without evidence, and "extended" without the announcement
    await expect(db.query(`UPDATE ctr_promises SET assessed_status = 'kept', assessed_evidence_url = NULL WHERE id = $1`, [kept])).rejects.toThrow(/ctr_evidence_needed/);
    await expect(db.query(`UPDATE ctr_promises SET assessed_status = 'extended', extended_to = '2027-01' WHERE id = $1`, [kept])).rejects.toThrow(/ctr_extended_needs_announcement/);
    await expect(db.query(`UPDATE ctr_promises SET status = 'not_kept' WHERE id = $1`, [nk]).then(async () => (await db.query<any>(`SELECT status FROM ctr_promises WHERE id = $1`, [nk])).rows[0].status)).resolves.toBe('not_yet_assessed');
    // the history is append-only
    await expect(db.query(`UPDATE ctr_status_history SET status = 'kept' WHERE promise_id = $1`, [nk])).rejects.toThrow(/append-only/);
    // the owner accepts "not kept": now shown, with its evidence, and a dated history entry
    const owner = await staffCaller(ctx, 'super_admin', 'Test owner');
    const rev = await (await owner('GET', '/commitments-tracker/review')).json() as any;
    expect(rev.counts).toMatchObject({ not_kept: 1, awaiting_review: 1, held: 1 });
    expect(rev.items.slice(0, 2).map((i: any) => i.id).sort()).toEqual([nk, o.held[0]!.id].sort());   // high risk first
    expect(rev.items.at(-1)).toMatchObject({ id: kept, risk: 'low' });
    expect((await owner('POST', `/commitments-tracker/records/${kept}/accept-not-kept`, {})).status).toBe(409);
    expect((await owner('POST', `/commitments-tracker/records/${nk}/accept-not-kept`, { note: 'checked (test)' })).status).toBe(200);
    expect(await publicStatus(ctx, nk)).toMatchObject({ status: 'not_kept', evidence_url: 'https://regulator.example.org/finding', date_assessed: '2026-12-06' });
    const h2 = await (await ctx.call('GET', `/v1/commitments-tracker/records/${nk}/status-history`)).json() as any;
    expect(h2.items.at(-1)).toMatchObject({ status: 'not_kept', evidence_url: 'https://regulator.example.org/finding' });
    const ih = await (await owner('GET', `/commitments-tracker/records/${nk}/status-history`)).json() as any;
    expect(ih.items.at(-1)).toMatchObject({ assessed_status: 'not_kept', status: 'not_kept', not_kept_accepted: true });
    expect(ih.items.every((x: any) => x.changed_at)).toBe(true);
    // a later change of the assessed status clears the acceptance; a new "not kept" waits again
    await db.query(`UPDATE ctr_promises SET assessed_evidence_quote = 'The company did not test, new finding (sample).' WHERE id = $1`, [nk]);
    expect((await db.query<any>(`SELECT status, not_kept_accepted_at FROM ctr_promises WHERE id = $1`, [nk])).rows[0]).toEqual({ status: 'not_yet_assessed', not_kept_accepted_at: null });
    // reject-not-kept: recorded as not yet assessed, with the reason, nothing deleted
    expect((await owner('POST', `/commitments-tracker/records/${nk}/reject-not-kept`, {})).status).toBe(400);
    expect((await owner('POST', `/commitments-tracker/records/${nk}/reject-not-kept`, { reason: 'the finding is about another model (test)' })).status).toBe(200);
    expect((await db.query<any>(`SELECT assessed_status, status FROM ctr_promises WHERE id = $1`, [nk])).rows[0]).toEqual({ assessed_status: 'not_yet_assessed', status: 'not_yet_assessed' });
    expect(Number((await db.query<any>(`SELECT count(*)::int AS n FROM ctr_status_history WHERE promise_id = $1`, [nk])).rows[0].n)).toBeGreaterThanOrEqual(4);
    // versions from the first record and a dated snapshot of the published promises
    expect((await db.query(`SELECT 1 FROM rec_versions WHERE subject_type = 'ctr_promises'`)).rows.length).toBeGreaterThanOrEqual(3);
    expect(r.snapshot).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // idempotent
    expect((await importFile(db, f)).existing).toBe(3);
  });

  it('review actions: Accept, Fix, Reject (unpublish, kept), Approve held, Excel, due soon; advisor refused; not listed before the threshold', async () => {
    const ctx = await setup();
    const o = await importFile(ctx.db, batch([line('r-1'), line('r-2', { instrument_item: '2' }), line('r-3', { check: { status: 'uncertain' } }),
      line('r-4', { status: 'not yet due', evidence: [], check_by_date: '2026-12-20', instrument_item: '4' }), line('r-5', { status: 'not yet assessed', evidence: [], check_by_date: '2026-01-01', instrument_item: '5' })], 'passed'));
    const [a, b] = o.published as [string, string];
    const held = o.held[0]!.id;
    expect((await ctx.call('GET', '/v1/commitments-tracker/meta')).status).toBe(200);
    expect(((await (await ctx.call('GET', '/v1/datasets')).json()) as any).items.map((d: any) => d.id)).not.toContain('commitments-tracker');
    const advisor = await staffCaller(ctx, 'advisor');
    expect((await advisor('GET', '/commitments-tracker/review')).status).toBe(403);
    const owner = await staffCaller(ctx, 'super_admin', 'Test owner');
    const x = await owner('GET', '/commitments-tracker/review.xlsx');
    expect(x.status).toBe(200);
    expect(x.headers.get('content-type')).toMatch(/spreadsheetml/);
    const due = await dueSoon(ctx.db, 60, '2026-12-07');
    expect(due.map((d) => d.due).sort()).toEqual(['due_soon', 'overdue']);
    expect((await owner('GET', '/commitments-tracker/due-soon')).status).toBe(200);
    expect((await owner('POST', `/commitments-tracker/records/${a}/accept`, {})).status).toBe(200);
    expect((await ctx.db.query(`SELECT value FROM ev_verification WHERE current AND subject_type = 'ctr_promises' AND subject_id = $1 AND dimension = 'human_review'`, [a])).rows[0]).toEqual({ value: 'individually_reviewed' });
    expect((await owner('POST', `/commitments-tracker/records/${b}/fix`, { fields: { promise_summary: 'Test before release (fixed, sample).' } })).status).toBe(200);
    expect((await ctx.db.query<any>(`SELECT approval_basis FROM obs_records WHERE id = $1`, [b])).rows[0].approval_basis).toBe('person');
    const rj = await (await owner('POST', `/commitments-tracker/records/${b}/reject`, { reason: 'wrong instrument (test)' })).json() as any;
    expect(rj).toMatchObject({ state: 'unpublished', correction_suggested: true });
    expect((await ctx.call('GET', `/v1/commitments-tracker/records/${b}`)).status).toBe(404);
    expect((await owner('POST', `/commitments-tracker/records/${held}/approve`, { acknowledge: true })).status).toBe(200);
    const rec = await loadRecord(ctx.db, COMMITMENTS_TRACKER, a);
    expect(checklist(COMMITMENTS_TRACKER, rec!).find((i) => i.id === 'evidence')).toMatchObject({ ok: true });
  });
});

describe('Commitments Tracker: the go-live threshold', () => {
  it('stays off until every signatory × item of 2023 and 2024 has a published, checked promise', async () => {
    const { db } = await setup();
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ctr-live-')), 'commitments-tracker-live.json');
    let s = await applyLive(db, { file });
    expect(s).toMatchObject({ met: false, expected: 280, covered: 0 });
    expect(JSON.parse(fs.readFileSync(file, 'utf8')).instruments).toEqual([]);
    let n = 0;
    const seed = async (key: string, org: string, item: string) => {
      const id = `CT-${(n++).toString(16).toUpperCase().padStart(8, '0')}`;
      await db.query(`INSERT INTO obs_records (id, dataset, record_type, key, title, origin, created_by, created_by_kind) VALUES ($1,'commitments-tracker','ctr_promises',$1,$1,'test','test','system')`, [id]);
      await db.query(`INSERT INTO ctr_promises (id, organisation_name, organisation_type, instrument_name, instrument_url, promise_quote, topic, instrument_key, instrument_item, check_status) VALUES ($1,$2,'company','I','https://x.example/i','words','other',$3,$4,'passed')`, [id, org, key, item]);
      await db.query(`UPDATE obs_records SET state = 'published', approval_basis = 'owner_decision', approval_decision = 't', approved_by = 't', published_by = 't', approved_at = now(), published_at = now() WHERE id = $1`, [id]);
    };
    for (const org of signatories('us_voluntary_2023')) for (let i = 1; i <= 8; i++) await seed('us_voluntary_2023', org, String(i));
    const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
    const seoul = signatories('seoul_frontier_2024');
    for (const org of seoul.slice(1)) for (const r of roman) await seed('seoul_frontier_2024', org, `Commitment ${r}`);
    for (const r of roman.slice(0, 7)) await seed('seoul_frontier_2024', seoul[0]!, r);
    s = await liveStatus(db);
    expect(s).toMatchObject({ met: false, covered: 279 });
    expect(s.instruments[1]!.missing).toEqual([{ organisation: seoul[0], items: [8] }]);
    await seed('seoul_frontier_2024', seoul[0]!, 'VIII');
    s = await applyLive(db, { file });
    expect(s.met).toBe(true);
    expect(JSON.parse(fs.readFileSync(file, 'utf8')).instruments).toHaveLength(2);
    expect((await db.query<any>(`SELECT public FROM ds_datasets WHERE id = 'commitments-tracker'`)).rows[0].public).toBe(true);
  });

  it('the rollback switch: a retired dataset answers 404, the status history too', async () => {
    const ctx = await setup();
    await ctx.db.query(`UPDATE ds_datasets SET status = 'retired', public = false WHERE id = 'commitments-tracker'`);
    expect((await ctx.call('GET', '/v1/commitments-tracker/meta')).status).toBe(404);
    expect((await ctx.call('GET', '/v1/commitments-tracker/records/CT-00000000/status-history')).status).toBe(404);
  });
});
