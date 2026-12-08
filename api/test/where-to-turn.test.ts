// Where to turn (database 9; Monday prompt of 7 Dec 2026, Phase 2 A; docs/WHERE-TO-TURN.md; migration 377).
// The rules under test: decision P — a route is published only after the independent check passed, with the label "not
// individually reviewed"; held categories (uncertain or failed check, failed or unrecorded gate, held reason) are held,
// never published; the database refuses an owner-decision publication without a passed check; the owner's review is
// sorted by risk and Accept / Reject (unpublish with reason, never delete) / Fix work; versions and dated snapshots start
// with the first record; the public API serves published routes only; the go-live threshold switches the site file and the
// listing. No network: research files are written to a temporary folder.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import type { Db } from '../src/db.js';
import { WHERE_TO_TURN, codeDecisionAreas } from '../src/modules/datasets/where-to-turn/index.js';
import { importFile, importWhereToTurn, mapLine, readGate, authorityType } from '../src/jobs/where-to-turn-import.js';
import { applyLive, liveStatus } from '../src/jobs/where-to-turn-live.js';
import { checklist, loadRecord, publishByOwnerDecision, recordOwnerDecision } from '../src/modules/observatory/store.js';
import { reviewQueue as wttReviewQueue } from '../src/admin/where-to-turn.js';
import { decideHold } from '../src/modules/publishing/holds.js';
import { syncVersions } from '../src/modules/publishing/versions.js';

const line = (id: string, o: Record<string, unknown> = {}) => ({
  id, country: 'AT', subnational_unit: null, authority_name: `Sample data protection authority ${id}`, authority_name_original: null,
  authority_website: 'https://dpa.example.org', authority_type: 'data protection',
  what_it_covers: 'any (decisions involving the processing of personal data, including automated decisions)',
  legal_basis: { right: 'Right to lodge a complaint (Art. 77) and not to be subject to a solely automated decision (Art. 22)', law: 'Regulation (EU) 2016/679 (GDPR)', article: 'Articles 22(1) and 77(1)',
    quote: 'every data subject shall have the right to lodge a complaint with a supervisory authority' },
  channel: 'online form or post', complaint_page_url: 'https://dpa.example.org/complaint', languages_accepted: 'German', cost: 'free of charge',
  deadline_to_complain: 'not stated', lawyer_needed: 'not stated', possible_outcomes: 'The authority may order the controller to comply (sample).',
  quotes: { what_it_covers: 'You can complain about any processing of your data (sample).', channel: 'Use the online form or send it by post (sample).', possible_outcomes: 'We may order the controller to comply (sample).',
    languages_accepted: 'Complaints in German (sample).', cost: 'The procedure is free of charge (sample).', legal_basis: 'every data subject shall have the right to lodge a complaint with a supervisory authority' },
  sources: [{ url: 'https://dpa.example.org/complaint', title: 'Complaint (sample)', retrieved: '2026-12-07', quote: 'Use the online form or send it by post (sample).' },
    { url: 'https://publications.europa.eu/resource/celex/32016R0679', title: 'Regulation (EU) 2016/679', retrieved: '2026-12-07', quote: 'every data subject shall have the right to lodge a complaint with a supervisory authority' }],
  check: { status: 'passed', notes: 'every quote found on the page (sample)' }, date_retrieved: '2026-12-07', notes: null, ...o });

function batch(lines: unknown[], gate: string | null): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wtt-'));
  const f = path.join(dir, 'batch-1.jsonl');
  fs.writeFileSync(f, lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
  if (gate) fs.writeFileSync(path.join(dir, 'batch-1-check.md'), `# Check of batch 1\n\n10% check gate: ${gate}.\n`);
  return f;
}
const counts = { registryPublicMin: 50, registryCellMin: 10 };

describe('Where to turn: mapping a research line', () => {
  it('keeps the source\'s words, "not stated" where nothing is said, codes the decision areas by rule, and decides what is held', () => {
    expect(authorityType('data protection')).toBe('data_protection');
    expect(authorityType('sector regulator')).toBe('sector_regulator');
    expect(authorityType('trade union')).toBeNull();                        // never guessed
    expect(codeDecisionAreas('any decision by an EU institution')).toEqual(['any']);
    expect(codeDecisionAreas('Discrimination at work and in employment, and in credit')).toEqual(['employment', 'credit']);
    const m = mapLine(line('a') as any, { gate: 'passed' });
    expect(m.holdReason).toBeNull();
    expect(m.fields).toMatchObject({ country: 'AT', authority_type: 'data_protection', deadline_to_complain: 'not stated', legal_basis_law: 'Regulation (EU) 2016/679 (GDPR)', decision_areas: ['any'] });
    expect(m.sources.map((s) => s.source_type)).toEqual(['authority_page', 'legal_text']);
    expect(m.claims.find((c) => c.field === 'legal_basis_right')).toMatchObject({ source_index: 1 });
    expect(mapLine(line('b', { check: { status: 'uncertain' } }) as any, { gate: 'passed' }).holdReason).toMatch(/uncertain/);
    expect(mapLine(line('c', { held_reason: 'uncertain: sub-pages not read' }) as any, { gate: 'passed' }).holdReason).toMatch(/sub-pages/);
    expect(mapLine(line('d') as any, { gate: 'failed' }).holdReason).toMatch(/failed the 10% check gate/);
    expect(mapLine(line('e') as any, { gate: 'not_recorded' }).holdReason).toMatch(/gate is not recorded/);
    expect(mapLine(line('f', { check: undefined }) as any, { gate: 'passed' }).holdReason).toMatch(/no result of the independent check/);
    expect(() => mapLine(line('g', { country: 'Austria' }) as any, { gate: 'passed' })).toThrow(/ISO/);
  });
});

describe('Where to turn: import under decision P', () => {
  it('publishes checked routes with the not-yet-reviewed label, holds the held categories, versions and snapshots from the first record; idempotent', async () => {
    const { db } = await setup();
    const f = batch([line('wtt-1'), line('wtt-2', { check: { status: 'uncertain', notes: 'deadline not found' } }), line('wtt-3', { held_reason: 'uncertain: intake suspended' }), { id: 'bad', country: 'XX-not' }], 'passed');
    expect(readGate(f)).toBe('passed');
    const r = await importWhereToTurn(db, [f], { snapshotCounts: counts });
    expect(r.records_before).toBe(0);
    expect(r.records_after).toBe(3);
    const o = r.files[0]!;
    expect(o.published).toHaveLength(1);
    expect(o.held).toHaveLength(2);
    expect(o.invalid).toHaveLength(1);
    const id = o.published[0]!;
    const row = (await db.query<any>(`SELECT state, approval_basis, approved_by_staff, approval_decision FROM obs_records WHERE id = $1`, [id])).rows[0];
    expect(row).toMatchObject({ state: 'published', approval_basis: 'owner_decision', approved_by_staff: null });
    expect(row.approval_decision).toMatch(/decision P/);
    expect(id).toMatch(/^WT-[0-9A-F]{8}$/);
    // the not-yet-reviewed label (never "Verified" before the owner accepts)
    expect((await db.query(`SELECT value FROM ev_verification WHERE current AND subject_type = 'wtt_routes' AND subject_id = $1 AND dimension = 'human_review'`, [id])).rows[0]).toEqual({ value: 'bulk_published_no_individual_review' });
    // the supporting quote of each field is a claim
    const claimFields = (await db.query<{ field: string }>(`SELECT DISTINCT field FROM ev_claims WHERE subject_type = 'wtt_routes' AND subject_id = $1 AND superseded_at IS NULL AND origin_table = 'obs_records'`, [id])).rows.map((x) => x.field).sort();
    expect(claimFields).toEqual(expect.arrayContaining(['channel', 'cost', 'legal_basis_quote', 'legal_basis_right', 'possible_outcomes', 'what_it_covers']));
    // held: candidates with their hold, never published
    const holds = (await db.query<any>(`SELECT h.reason, o.state FROM pub_holds h JOIN obs_records o ON o.id = h.subject_id WHERE h.dataset = 'where-to-turn' AND h.state = 'held' ORDER BY h.reason`)).rows;
    expect(holds.map((h) => h.state)).toEqual(['candidate', 'candidate']);
    expect(holds.map((h) => h.reason).join(' | ')).toMatch(/intake suspended.*\|.*uncertain|uncertain.*\|.*intake suspended/);
    // versions from the first record, and a dated snapshot listing the published route only
    expect((await db.query(`SELECT 1 FROM rec_versions WHERE subject_type = 'wtt_routes'`)).rows.length).toBeGreaterThanOrEqual(3);
    expect((await syncVersions(db)).reconciliation.every((x) => x.ok)).toBe(true);
    expect(r.snapshot).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const snap = (await db.query<{ manifest: string }>(`SELECT manifest FROM ds_snapshots WHERE dataset = 'where-to-turn'`)).rows[0]!;
    expect(JSON.parse(snap.manifest).records.map((x: [string]) => x[0])).toEqual([id]);
    // a second run creates nothing
    expect((await importFile(db, f)).existing).toBe(3);
  });

  it('holds every route of a batch whose gate failed or is not recorded', async () => {
    const { db } = await setup();
    const failed = await importFile(db, batch([line('g-1'), line('g-2')], 'FAILED'));
    expect(failed).toMatchObject({ gate: 'failed', published: [] });
    expect(failed.held).toHaveLength(2);
    const none = await importFile(db, batch([line('n-1')], null));
    expect(none).toMatchObject({ gate: 'not_recorded', published: [] });
    expect((await db.query(`SELECT 1 FROM obs_records WHERE dataset = 'where-to-turn' AND state = 'published'`)).rows.length).toBe(0);
  });

  it('the database refuses an owner-decision publication of a route whose check did not pass, and an incomplete published route', async () => {
    const { db } = await setup();
    const o = await importFile(db, batch([line('t-1', { check: { status: 'uncertain' } })], 'passed'));
    const id = o.held[0]!.id;
    await db.query(`UPDATE obs_records SET state = 'in_review' WHERE id = $1`, [id]);
    await expect(db.query(`UPDATE obs_records SET state = 'published', approval_basis = 'owner_decision', approval_decision = 'x', approved_by = 'x', published_by = 'x', approved_at = now(), published_at = now() WHERE id = $1`, [id]))
      .rejects.toThrow(/wtt_owner_decision_needs_passed_check/);
    await db.query(`UPDATE wtt_routes SET legal_basis_quote = NULL WHERE id = $1`, [id]);
    await expect(db.query(`UPDATE obs_records SET state = 'published', approval_basis = 'owner_decision', approval_decision = 'x', approved_by = 'x', published_by = 'x', approved_at = now(), published_at = now() WHERE id = $1`, [id]))
      .rejects.toThrow(/wtt_route_complete/);
    const items = checklist(WHERE_TO_TURN, (await loadRecord(db, WHERE_TO_TURN, id))!);
    expect(items.find((x) => x.id === 'legal_basis')).toMatchObject({ ok: false, blocking: true });
  });

  it('owner decision 17: the judges\' recorded decision publishes a held route (label not reviewed), keeps the completeness rule, and leaves the owner\'s review list', async () => {
    const { db } = await setup();
    const o = await importFile(db, batch([line('j-1', { check: { status: 'uncertain' } }), line('j-2'), line('j-3', { check: { status: 'uncertain' } })], 'passed'));
    const [held, , incomplete] = [o.held[0]!.id, o.published[0]!, o.held[1]!.id];
    const decision = { approver: 'Owner decision 17 (sample)', publisher: 'Adjudication sample publication', checkedOn: '2026-12-08', note: 'judges (sample)',
      reference: 'docs/prompts/OWNER-DECISIONS-2026-12-08.md, owner decision 17; sample line 1' };
    await publishByOwnerDecision(db, WHERE_TO_TURN, held, decision);
    for (const h of (await db.query<{ id: number }>(`SELECT id::int AS id FROM pub_holds WHERE subject_id = $1 AND state = 'held'`, [held])).rows) await decideHold(db, h.id, 'published', { name: 'judges (sample)', staffId: null }, 'owner decision 17 (sample)');
    expect((await db.query<any>(`SELECT state, approval_basis FROM obs_records WHERE id = $1`, [held])).rows[0]).toEqual({ state: 'published', approval_basis: 'owner_decision' });
    // the completeness rule still refuses an incomplete route, whatever the decision
    await db.query(`UPDATE wtt_routes SET legal_basis_quote = 'not stated' WHERE id = $1`, [incomplete]);
    await expect(publishByOwnerDecision(db, WHERE_TO_TURN, incomplete, decision)).rejects.toThrow();
    // a route published earlier under decision P: the judges' decision is recorded and it leaves the review list
    const earlier = o.published[0]!;
    expect((await wttReviewQueue(db)).map((i) => i.id)).toContain(earlier);
    await recordOwnerDecision(db, WHERE_TO_TURN, earlier, decision);
    const listed = (await wttReviewQueue(db)).map((i) => i.id);
    expect(listed).not.toContain(earlier);
    expect(listed).not.toContain(held);
    expect(listed).toContain(incomplete);   // not published: still to be completed
    expect((await db.query<any>(`SELECT approval_basis FROM obs_records WHERE id = $1`, [earlier])).rows[0].approval_basis).toBe('owner_decision');
  });
});

describe('Where to turn: public API and the owner\'s review', () => {
  it('serves published routes only; the review is sorted by risk; Accept, Fix, Reject (unpublish with reason, kept), Approve held, Excel; advisor refused', async () => {
    const ctx = await setup();
    const o = await importFile(ctx.db, batch([line('p-1'), line('p-2', { country: 'FR', quotes: {} }), line('h-1', { check: { status: 'uncertain' } })], 'passed'));
    const [a, b] = o.published as [string, string];
    const held = o.held[0]!.id;
    // public: in development, not listed, published routes only, internal fields never returned
    expect((await ctx.call('GET', '/v1/where-to-turn/meta')).status).toBe(200);
    const list = await (await ctx.call('GET', '/v1/where-to-turn/records')).json() as any;
    expect(list.total).toBe(2);
    expect((await ctx.call('GET', `/v1/where-to-turn/records/${held}`)).status).toBe(404);
    const pub = await (await ctx.call('GET', `/v1/where-to-turn/records/${a}`)).json() as any;
    expect(pub).toMatchObject({ id: a, authority_type: 'data_protection', labels: { authority_type: 'Data protection authority' } });
    expect(pub.check_status).toBeUndefined();
    expect(pub.research_notes).toBeUndefined();
    const ds = await (await ctx.call('GET', '/v1/datasets')).json() as any;
    expect(ds.items.map((d: any) => d.id)).not.toContain('where-to-turn');            // not listed before the threshold
    expect((await ctx.call('GET', '/v1/datasets/where-to-turn/snapshots')).status).toBe(404);   // snapshots stay internal until listed

    const advisor = await staffCaller(ctx, 'advisor');
    expect((await advisor('GET', '/where-to-turn/review')).status).toBe(403);
    const owner = await staffCaller(ctx, 'super_admin', 'Test owner');
    const rev = await (await owner('GET', '/where-to-turn/review')).json() as any;
    expect(rev.counts).toEqual({ awaiting_review: 2, held: 1, waiting: 0 });
    expect(rev.items[0]).toMatchObject({ id: held, risk: 'high', queue: 'held' });          // highest risk first
    expect(rev.items.find((i: any) => i.id === b).risk).toBe('medium');                     // fields without their quotes
    expect(rev.items.find((i: any) => i.id === a).risk).toBe('low');
    const x = await owner('GET', '/where-to-turn/review.xlsx');
    expect(x.status).toBe(200);
    expect(x.headers.get('content-type')).toMatch(/spreadsheetml/);

    // Accept: reviewed by a person
    expect((await owner('POST', `/where-to-turn/records/${a}/accept`, {})).status).toBe(200);
    expect((await ctx.db.query(`SELECT value FROM ev_verification WHERE current AND subject_type = 'wtt_routes' AND subject_id = $1 AND dimension = 'human_review'`, [a])).rows[0]).toEqual({ value: 'individually_reviewed' });
    expect((await owner('POST', `/where-to-turn/records/${a}/accept`, {})).status).toBe(409);   // only once
    // Fix: the correction, then accepted
    const fix = await owner('POST', `/where-to-turn/records/${b}/fix`, { fields: { deadline_to_complain: 'not stated' }, note: 'checked (test)' });
    expect(fix.status).toBe(200);
    expect((await ctx.db.query<any>(`SELECT approval_basis FROM obs_records WHERE id = $1`, [b])).rows[0].approval_basis).toBe('person');
    // Reject: a reason is required; the route is unpublished, never deleted, the reason kept
    expect((await owner('POST', `/where-to-turn/records/${b}/reject`, {})).status).toBe(400);
    const rj = await (await owner('POST', `/where-to-turn/records/${b}/reject`, { reason: 'wrong authority (test)' })).json() as any;
    expect(rj).toMatchObject({ state: 'unpublished', correction_suggested: true });
    expect((await ctx.db.query<any>(`SELECT state, state_reason FROM obs_records WHERE id = $1`, [b])).rows[0]).toEqual({ state: 'unpublished', state_reason: 'wrong authority (test)' });
    expect((await ctx.call('GET', `/v1/where-to-turn/records/${b}`)).status).toBe(404);
    // Approve a held route: a person publishes it after review; the hold closes
    const ap = await owner('POST', `/where-to-turn/records/${held}/approve`, { acknowledge: true });
    expect(ap.status).toBe(200);
    expect((await ctx.db.query<any>(`SELECT state FROM pub_holds WHERE subject_id = $1`, [held])).rows[0].state).toBe('published');
    expect((await ctx.db.query<any>(`SELECT approval_basis FROM obs_records WHERE id = $1`, [held])).rows[0].approval_basis).toBe('person');
    // every decision is in the trail and the versions
    const rec = await (await owner('GET', `/observatories/where-to-turn/records/${a}`)).json() as any;
    expect(rec.trail.map((h: any) => h.action)).toContain('accepted');
  });
});

async function seedPublished(db: Db, jurisdictions: number, each: number, hosts = 1) {
  for (let j = 0; j < jurisdictions; j++) for (let k = 0; k < each; k++) {
    const id = `WT-${(j * 100 + k).toString(16).toUpperCase().padStart(8, '0')}`;
    await db.query(`INSERT INTO obs_records (id, dataset, record_type, key, title, origin, created_by, created_by_kind) VALUES ($1,'where-to-turn','wtt_routes',$1,$1,'test','test','system')`, [id]);
    await db.query(`INSERT INTO wtt_routes (id, authority_name, authority_type, complaint_page_url, legal_basis_law, legal_basis_quote, check_status, subnational_unit) VALUES ($1,'Sample','data_protection',$3,'Law','words','passed',$2)`, [id, `X-${j}`, `https://x${(j * each + k) % hosts}.example/c`]);
    await db.query(`UPDATE obs_records SET country = 'US', state = 'published', approval_basis = 'owner_decision', approval_decision = 'test', approved_by = 'test', published_by = 'test', approved_at = now(), published_at = now() WHERE id = $1`, [id]);
  }
}

describe('Where to turn: the go-live threshold', () => {
  it('stays off below the owner\'s bar (50 routes, 10 sources, 5 jurisdictions) and switches on (listing + site file) when reached', async () => {
    const { db } = await setup();
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'wtt-live-')), 'where-to-turn-live.json');
    await seedPublished(db, 4, 13, 12);   // 52 routes, 12 sources, but only 4 jurisdictions
    let s = await applyLive(db, { file });
    expect(s).toMatchObject({ met: false, jurisdictions_with_routes: 4, published: 52, sources: 12 });
    expect(JSON.parse(fs.readFileSync(file, 'utf8')).jurisdictions).toEqual([]);
    expect((await db.query<any>(`SELECT public FROM ds_datasets WHERE id = 'where-to-turn'`)).rows[0].public).toBe(false);
    // a fifth jurisdiction (two routes, same sources) meets the bar; the old 20 x 2 target is only reported
    await db.query(`INSERT INTO obs_records (id, dataset, record_type, key, title, origin, created_by, created_by_kind) VALUES ('WT-FFFFFFF0','where-to-turn','wtt_routes','k-f0','t','test','test','system'), ('WT-FFFFFFF1','where-to-turn','wtt_routes','k-f1','t','test','test','system')`);
    await db.query(`INSERT INTO wtt_routes (id, authority_name, authority_type, complaint_page_url, legal_basis_law, legal_basis_quote, check_status) VALUES ('WT-FFFFFFF0','S','equality','https://x0.example/c','Law','w','passed'), ('WT-FFFFFFF1','S','consumer','https://x1.example/c','Law','w','passed')`);
    await db.query(`UPDATE obs_records SET country = 'NO', state = 'published', approval_basis = 'owner_decision', approval_decision = 't', approved_by = 't', published_by = 't', approved_at = now(), published_at = now() WHERE id = 'WT-FFFFFFF0'`);
    expect((await liveStatus(db)).met).toBe(true);   // 53 routes, 12 sources, 5 jurisdictions
    s = await applyLive(db, { file });
    expect(s.met).toBe(true);
    expect(s.coverage_target).toMatchObject({ met: false, jurisdictions_with_enough_routes: 4 });
    expect(JSON.parse(fs.readFileSync(file, 'utf8')).jurisdictions).toHaveLength(5);
    expect((await db.query<any>(`SELECT public FROM ds_datasets WHERE id = 'where-to-turn'`)).rows[0].public).toBe(true);
  });

  it('too few independent sources keep it off', async () => {
    const { db } = await setup();
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'wtt-live-')), 'where-to-turn-live.json');
    await seedPublished(db, 10, 6, 9);   // 60 routes in 10 jurisdictions, 9 sources
    expect(await applyLive(db, { file })).toMatchObject({ met: false, published: 60, sources: 9 });
  });

  it('the rollback switch: a retired dataset answers 404', async () => {
    const ctx = await setup();
    await ctx.db.query(`UPDATE ds_datasets SET status = 'retired', public = false WHERE id = 'where-to-turn'`);
    expect((await ctx.call('GET', '/v1/where-to-turn/meta')).status).toBe(404);
  });
});
