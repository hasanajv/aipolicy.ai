// Duties on the state (S3), package P7: the codebook's problems, the importer, approval and the two ledgers
// (docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md §3.2–3.4; lead decisions of release 1). Both engines.
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { codedLaw, person, aiActor, publishAll, q, EVIDENCE } from './state-duties-fixture.js';
import { comparePartialDates, deadlinePassed, dutyProblems, JUDGING_WORDS, type DutyInput } from '../src/modules/datasets/state-duties/codebook.js';
import { decideDuties, updateDuty, publishDutyVersion, lawDuties, adminOverview, closeFirstRelease, deadlineGroups } from '../src/modules/datasets/state-duties/store.js';
import { setDelivery, decideDelivery, publishDeliveryVersion, deliveryHistory, dateBasisOf } from '../src/modules/datasets/state-duties/delivery.js';
import { readDutiesRelease } from '../src/jobs/state-duties-release.js';

const DUTY: DutyInput = { id: 'SD-test-act-001', law_id: 'test-act', duty_type: 'guidance', addressee_as_written: 'The Authority', addressee_kind: 'single_body', what: 'Issue guidelines.', articles: 'Article 6',
  quote: 'The Authority shall issue guidelines by 2 February 2026.', source_url: 'https://law.example.org/act', deadline_kind: 'absolute', deadline_on: '2026-02-02', deadline_on_basis: 'stated_in_document', deadline_quote: 'by 2 February 2026',
  units: [{ unit_code: 'self', unit_name: 'The Authority', jurisdiction: 'Testland' }] };

describe('S3 codebook (P7)', () => {
  it('lists the problems of a coded duty; an empty list is required to import', () => {
    expect(dutyProblems(DUTY)).toEqual([]);
    const p = (o: Partial<DutyInput>) => dutyProblems({ ...DUTY, ...o }).join(' | ');
    expect(p({ id: 'SD-other-act-001' })).toMatch(/does not name its law/);
    expect(p({ duty_type: 'penalty' as any })).toMatch(/not in the codebook/);
    expect(p({ quote: 'x'.repeat(601) })).toMatch(/longer than 600/);
    expect(p({ quote_language: 'it' })).toMatch(/working translation/);
    expect(p({ deadline_quote: null })).toMatch(/words that set it/);
    expect(p({ deadline_kind: 'relative', deadline_on: '2027-01-01' })).toMatch(/rule as written|computed by aipolicy/);
    expect(p({ deadline_kind: 'recurring', recurrence: null })).toMatch(/first due date and its period/);
    expect(p({ deadline_kind: 'none_stated' })).toMatch(/no deadline date/);
    expect(p({ deadline_kind: 'none_stated', deadline_on: null, recurrence: 'P1Y' })).toBe('');
    expect(p({ addressee_kind: 'each_of_group' })).toMatch(/names the group/);
    expect(p({ duty_type: 'other' })).toMatch(/carries a note/);
    expect(p({ what: 'Designate the authority; the state missed this.' })).toMatch(/judges a government/);
    expect(p({ units: [{ unit_code: 'DE', unit_name: 'Germany', jurisdiction: 'Germany' }] })).toMatch(/single unit "self"/);
    expect(p({ deadline_on: '2026-13-01' })).toMatch(/YYYY/);
  });

  it('compares dates at their own precision and never calls a month-only date passed inside that month', () => {
    expect(comparePartialDates('2026-02', '2026-02-02')).toBe(0);
    expect(comparePartialDates('2026-03', '2026-02-02')).toBe(1);
    expect(comparePartialDates('2025', '2026-02-02')).toBe(-1);
    expect(deadlinePassed('2026-12', '2026-12-01')).toBe(false);
    expect(deadlinePassed('2026-11', '2026-12-01')).toBe(true);
    expect(deadlinePassed(null, '2026-12-01')).toBe(false);
    expect(JUDGING_WORDS.test('no later than 2 August')).toBe(false);   // "later" is not "late"
    expect(JUDGING_WORDS.test('violations')).toBe(true);
    expect(dateBasisOf('Publication date of the Commission news item')).toBe('publication_metadata');
    expect(dateBasisOf('Date of the Act as printed in its heading')).toBe('stated_in_document');
    expect(deadlineGroups([{ status: 'not_yet_due', due_on: '2027-01-01' }, { status: 'not_yet_due', due_on: '2027-08-02' }, { status: 'no_official_notice_found', due_on: '2025-08-02' },
      { status: 'done', due_on: '2025-08-02' }, { status: 'not_assessed', due_on: '2025-08-02' }], '2026-12-01')).toEqual({ due_soon: 1, deadline_passed: 1, done: 1, not_assessed: 1 });
  });

  it('reads the real release 1 files: every duty passes the codebook, units name their search places\' jurisdiction', () => {
    const dir = new URL('../data/state-duties/release-1/', import.meta.url);
    const file = JSON.parse(fs.readFileSync(new URL('duties.json', dir), 'utf8'));
    const places = JSON.parse(fs.readFileSync(new URL('search-places.json', dir), 'utf8')).places;
    const rel = readDutiesRelease(file, places, { 'us-tx-hb149': 'United States — Texas', 'us-ca-sb53': 'United States — California', 'us-co-sb26-189': 'United States — Colorado', 'eu-ai-act': 'European Union', 'it-l132-2025': 'Italy', 'kr-ai-basic-act': 'Republic of Korea' }, {});
    expect(rel.duties).toHaveLength(91);
    expect(rel.duties.flatMap((d) => dutyProblems(d).map((p) => `${d.id}: ${p}`))).toEqual([]);
    expect(rel.duties.filter((d) => d.state === 'rejected').map((d) => d.id).sort()).toEqual(['SD-kr-ai-basic-act-002', 'SD-us-ca-sb53-006']);
    const self = (law: string) => rel.duties.find((d) => d.law_id === law)!.units![0]!.jurisdiction;
    expect([self('us-tx-hb149'), self('us-ca-sb53'), self('us-co-sb26-189'), self('eu-ai-act')]).toEqual(['Texas', 'California', 'Colorado', 'European Union']);
    expect(rel.duties.find((d) => d.id === 'SD-eu-ai-act-029')!.units!.find((u) => u.unit_code === 'AT')!.jurisdiction).toBe('Austria');
    expect(rel.duties.filter((d) => d.deadline_computed).every((d) => d.deadline_kind === 'relative')).toBe(true);
  });
});

describe('S3 store and delivery (P7)', () => {
  it('imports a release as candidates, idempotently, filling the text version; an absence the database refuses is loaded as not yet checked', async () => {
    const ctx = await setup();
    const f = await codedLaw(ctx, { absence: 'possible_notice' });
    const d = (await q(ctx, `SELECT id, state, text_version_id, quote_check FROM sd_duties WHERE law_id = $1 ORDER BY id`, [f.law])).rows;
    expect(d.map((x: any) => [x.state, x.text_version_id, x.quote_check])).toEqual([['candidate', f.tv, 'pass'], ['candidate', f.tv, 'pass'], ['candidate', f.tv, 'pass']]);
    const fr = (await q(ctx, `SELECT status, review_note, origin, due_on FROM sd_delivery WHERE id = $1`, [f.delivery['T-3']])).rows[0];
    expect(fr.status).toBe('not_assessed');
    expect(fr.review_note).toMatch(/absence rule does not allow it/);
    expect(fr.origin).toBe('ai_research');
    expect(fr.due_on).toBe('2025-08-02');
    // a "done" row keeps the coder's sentence on the date and its basis
    expect((await q(ctx, `SELECT delivered_on_basis::text AS b, delivered_on_note FROM sd_delivery WHERE id = $1`, [f.delivery['T-1']])).rows[0]).toEqual({ b: 'stated_in_document', delivered_on_note: 'Date of the guidelines as printed on them.' });
    // what the whole law looks like for the admin
    const ov = await adminOverview(ctx.db);
    expect(ov.laws.find((l: any) => l.law_id === f.law)).toMatchObject({ duties: 3, published: 0, first_release_open: true });
  });

  it('a person approves; the AI-check account approves the first release only; the ledgers keep every published state', async () => {
    const ctx = await setup();
    const f = await codedLaw(ctx);
    const ai = await aiActor(ctx);
    // the AI-check approval names its verdicts
    expect((await decideDuties(ctx.db, [f.id(1)], 'approve', ai)).refused[0]!.reason).toMatch(/names the verdicts/);
    const r = await publishAll(ctx, f, ai);
    expect(r.duties.done).toHaveLength(3);
    expect(r.delivery.done).toHaveLength(5);
    expect((await q(ctx, `SELECT count(*)::int AS n FROM sd_duty_versions WHERE state = 'published' AND change_kind = 'first_coding' AND approval_basis = 'first_release_ai_checked'`)).rows[0].n).toBe(3);
    // a delivery record of an unpublished duty waits; a second approval is refused
    expect((await decideDuties(ctx.db, [f.id(1)], 'approve', ai, undefined, { approvalRef: 'x' })).refused[0]!.reason).toMatch(/only a candidate/);
    // a correction of a published duty: a candidate version, then published by a person with its public correction entry
    const who = await person(ctx);
    await expect(updateDuty(ctx.db, f.id(1), { what: 'Issue guidelines on the Act.' }, who)).rejects.toThrow(/names its kind/);
    await expect(updateDuty(ctx.db, f.id(1), { what: 'Issue guidelines on the Act.' }, who, { kind: 'correction' })).rejects.toThrow(/reason/);
    const u = await updateDuty(ctx.db, f.id(1), { what: 'Issue guidelines on the practical application of the Act and its examples.' }, who, { kind: 'correction', reason: 'The duty includes the examples of Article 6(5).' });
    expect(u.version_id).toBeTruthy();
    expect((await q(ctx, `SELECT what FROM sd_duties WHERE id = $1`, [f.id(1)])).rows[0].what).toBe('Issue guidelines on the practical application of the Act.');   // the public row waits
    expect((await publishDutyVersion(ctx.db, [u.version_id!], ai)).refused[0]!.reason).toMatch(/first release only|AI-check/);   // the AI-check account never approves a change
    const p = await publishDutyVersion(ctx.db, [u.version_id!], who);
    expect(p.published).toEqual([u.version_id]);
    expect((await q(ctx, `SELECT what, version FROM sd_duties WHERE id = $1`, [f.id(1)])).rows[0]).toEqual({ what: 'Issue guidelines on the practical application of the Act and its examples.', version: 2 });
    expect((await q(ctx, `SELECT count(*)::int AS n FROM corr_entries WHERE dataset = 'state-duties' AND subject_type = 'sd_duty' AND subject_id = $1 AND state = 'published'`, [f.id(1)])).rows[0].n).toBe(1);
    expect((await q(ctx, `SELECT count(*)::int AS n FROM sd_duty_versions WHERE duty_id = $1 AND superseded_at IS NOT NULL`, [f.id(1)])).rows[0].n).toBe(1);
    // delivery: a status change of a published record is a candidate version; the old status stays public until a person publishes it
    // the deadline was 2 August 2025: "done" on 3 November 2026 is refused by the database, even as a candidate
    await expect(setDelivery(ctx.db, { duty_id: f.id(2), unit_code: 'FR', status: 'done', delivered_on: '2026-11-03', delivered_on_basis: 'stated_in_document', as_of: '2026-12-02',
      evidence: { ...EVIDENCE, evidence_kind: 'official_gazette', evidence_url: 'https://gazette.example.fr/decret' } }, who)).rejects.toThrow(/after_deadline_fits/);
    expect((await q(ctx, `SELECT status FROM sd_delivery WHERE id = $1`, [f.delivery['T-3']])).rows[0].status).toBe('no_official_notice_found');
    const s2 = await setDelivery(ctx.db, { duty_id: f.id(2), unit_code: 'FR', status: 'done_after_deadline', delivered_on: '2026-11-03', as_of: '2026-12-02', evidence: { ...EVIDENCE, evidence_kind: 'official_gazette', evidence_url: 'https://gazette.example.fr/decret' } }, who);
    expect((await publishDeliveryVersion(ctx.db, [s2.version_id!], who)).published).toHaveLength(1);
    const hist = await deliveryHistory(ctx.db, f.delivery['T-3']!, { publishedOnly: true });
    expect(hist.map((v) => [v.version_no, v.change_kind, v.status])).toEqual([[1, 'first_record', 'no_official_notice_found'], [2, 'status_change', 'done_after_deadline']]);
    expect(JSON.stringify(hist)).not.toContain('Test Reviewer');   // no approver name in the public series
    // unpublish with a reason; nothing is deleted
    expect((await decideDelivery(ctx.db, [f.delivery['T-2']!], 'unpublish', who)).refused[0]!.reason).toMatch(/reason/);
    expect((await decideDelivery(ctx.db, [f.delivery['T-2']!], 'unpublish', who, 'Wrong act cited.')).done).toHaveLength(1);
    await expect(q(ctx, `DELETE FROM sd_delivery WHERE id = $1`, [f.delivery['T-2']])).rejects.toThrow(/no_delete/);
    // once a law's first release is closed, the AI-check account approves nothing more of it
    await closeFirstRelease(ctx.db, f.law, 'test');
    expect((await q(ctx, `SELECT first_release_open FROM sd_law_scope WHERE law_id = $1`, [f.law])).rows[0].first_release_open).toBe(false);
  });

  it('the public reading shows published duties only, units without a record as not yet checked, and the places searched for an absence', async () => {
    const ctx = await setup();
    const f = await codedLaw(ctx);
    const who = await person(ctx);
    await decideDuties(ctx.db, [f.id(1), f.id(2)], 'approve', who);
    await decideDelivery(ctx.db, [f.delivery['T-1']!, f.delivery['T-3']!], 'approve', who);
    const pub = await lawDuties(ctx.db, f.law, { publishedOnly: true, today: '2026-12-01' });
    expect(pub.map((d) => d.id)).toEqual([f.id(1), f.id(2)]);   // duty 3 is a candidate: not shown
    const units = pub[1].units;
    expect(units.map((u: any) => [u.unit_code, u.status, u.tracked])).toEqual([['FR', 'no_official_notice_found', true], ['DE', 'not_assessed', true], ['IT', 'not_assessed', false]]);
    const fr = units.find((u: any) => u.unit_code === 'FR');
    expect(fr).toMatchObject({ deadline_passed: true, as_of: '2026-12-01', evidence: null });
    expect(fr.places_searched).toEqual([expect.objectContaining({ place: f.places.fr, searched_on: '2026-12-01', result: 'nothing_found' })]);
    expect(units.find((u: any) => u.unit_code === 'DE')).toMatchObject({ status: 'not_assessed', delivery_id: null });   // its record is a candidate
    expect(JSON.stringify(pub)).not.toMatch(/review_note|approved_by|Test Reviewer/);
    expect(pub[0].units[0]).toMatchObject({ status: 'done', delivered_on: '2026-01-20', evidence: expect.objectContaining({ url: EVIDENCE.evidence_url }) });
  });
});
