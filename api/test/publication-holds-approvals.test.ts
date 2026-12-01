// Owner decision of 24 Nov 2026 (docs/architecture/DECISIONS.md, "Publish the initial collections after checking"):
// (1) records held by the independent source check appear in the admin Review list, grouped by database, with the
//     checker's reason, the addresses it checked and its proposed corrections; the owner clears them with "Approve and
//     publish", "Edit, then publish", "Keep held" or "Reject" — through the normal publication path, recorded as the
//     owner's own individual review (migration 257, admin/held.ts);
// (2) a publication by the owner's DECISION is never recorded as a person's review (approval basis 'owner_decision');
// (3) every monthly update needs the owner's approval PER DATABASE before its items can be published (migration 258).
import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { setup, staffCaller } from './helpers.js';
import type { Db } from '../src/db.js';
import { hmac } from '../src/crypto.js';
import { ENFORCEMENT } from '../src/modules/datasets/enforcement/index.js';
import { createRecord, loadRecord, publishByOwnerDecision, publishRecord, submitRecord, ObservatoryError, type Actor } from '../src/modules/observatory/store.js';
import { addHold } from '../src/modules/publishing/holds.js';
import { syncReview } from '../src/modules/review/sync.js';
import { seedCodebook, decideObservation } from '../src/modules/datasets/governance-implementation/index.js';
import { approveIndicatorByOwnerDecision } from '../src/modules/datasets/governance-implementation/store.js';
import { startRun, stepsOf } from '../src/jobs/monthly-update.js';
import { withJobStamp } from '../src/modules/jobs/context.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const SYSTEM: Actor = { name: 'test collector', kind: 'system' };
const FIELDS = {
  title: 'Sample authority — Sample company (automated credit scoring)', country: 'FR', action_type: 'regulatory', procedural_status: 'final_decision', finding: 'violation',
  authority_name: 'Sample authority', respondent_name: 'Sample company', alleged_violation: 'Automated decisions without human review (sample).', decided_on: '2026-05-04',
  status_as_of: '2026-06-01', outcome: 'Order to comply (sample).', appeal_status: 'none_known', final_status: 'final', official_decision_url: 'https://authority.example/decisions/1',
};
const SOURCES = [{ url: 'https://authority.example/decisions/1', title: 'Decision 1 (sample)', publisher: 'Sample authority', source_type: 'official_decision', role: 'official_decision', ok: true }];

async function owner(ctx: Ctx) {
  const id = (await ctx.db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,'Test Owner','super_admin','x',false) RETURNING id`,
    [`owner-${crypto.randomBytes(4).toString('hex')}@staff.test`])).rows[0]!.id;
  const token = crypto.randomBytes(24).toString('base64url');
  await ctx.db.query(`INSERT INTO staff_sessions (token_hash, user_id, stage, expires_at) VALUES ($1,$2,'full', now() + interval '1 hour')`, [hmac(ctx.cfg.hashSecret, `staff-session|${token}`), id]);
  const call = (method: string, path: string, body?: unknown) => ctx.app.request('/admin/api' + path, {
    method, headers: { 'content-type': 'application/json', 'x-admin-request': '1', cookie: `aip_admin=${token}` }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { id, call };
}
const dim = async (db: Db, id: string, d: string) => (await db.query<{ value: string }>(`SELECT value FROM ev_verification WHERE subject_id = $1 AND dimension = $2 AND current`, [id, d])).rows[0]?.value;

describe('records held by the independent source check', () => {
  it('appear in the Review list and Home, grouped by database, and the owner clears them through the normal publication path as their own review', async () => {
    const ctx = await setup();
    const { db } = ctx;
    const { id: ownerId, call } = await owner(ctx);
    const a = await createRecord(db, ENFORCEMENT, { key: 'test:held-a', fields: { ...FIELDS, title: 'Sample authority — held record A (sample)' }, sources: SOURCES }, SYSTEM);
    const b = await createRecord(db, ENFORCEMENT, { key: 'test:held-b', fields: { ...FIELDS, title: 'Sample authority — held record B (sample)' }, sources: SOURCES }, SYSTEM);
    const c = await createRecord(db, ENFORCEMENT, { key: 'test:held-c', fields: { ...FIELDS, title: 'Sample authority — held record C (sample)' }, sources: SOURCES }, SYSTEM);
    for (const [r, fixes] of [[a, { authority_name: 'Sample regulator' }], [b, {}], [c, {}]] as const)
      await addHold(db, { subject_type: 'obs_records', subject_id: r.id, dataset: 'enforcement', title: `held ${r.id}`, check_name: 'independent source check 2026-11-24', checked_on: '2026-11-24',
        verdict: 'hold', reason: 'source unreachable (sample)', checked_urls: ['https://authority.example/decisions/1 (403)'], fixes, evidence: 'Checked 2026-11-24 (sample).' });
    await syncReview(db, 'test');
    // the review list: one task per held record in the queue publication_held (not again in the observatory's own queue)
    const tasks = (await db.query<{ queue: string; kind: string; reasons: string[]; dataset: string }>(`SELECT queue, kind, reasons, dataset FROM rev_tasks WHERE state <> 'resolved' AND subject_id = ANY($1)`, [[a.id, b.id, c.id]])).rows;
    expect(tasks).toHaveLength(3);
    expect(tasks.every((t) => t.queue === 'publication_held' && t.kind === 'held' && t.dataset === 'enforcement')).toBe(true);
    expect(tasks[0]!.reasons[0]).toMatch(/^Held by the independent source check 2026-11-24 \(2026-11-24\): source unreachable/);
    const home = await (await call('GET', '/dashboard/actions')).json() as { items: { id: string; count: number; link: string }[] };
    expect(home.items.find((x) => x.id === 'review:publication_held')).toMatchObject({ count: 3, link: '#/review?queue=publication_held' });
    // the held list, grouped by database, with reason, checked addresses and the proposed corrections
    const list = await (await call('GET', '/held')).json() as any;
    expect(list.total).toBe(3);
    expect(list.groups.map((g: any) => [g.dataset, g.n])).toEqual([['enforcement', 3]]);
    const ha = list.groups[0].items.find((h: any) => h.subject_id === a.id);
    expect(ha).toMatchObject({ reason: 'source unreachable (sample)', checked_urls: ['https://authority.example/decisions/1 (403)'], fixes: { authority_name: 'Sample regulator' } });
    const form = await (await call('GET', `/held/${ha.id}`)).json() as any;
    expect(form.form.find((f: any) => f.name === 'authority_name')).toMatchObject({ current: 'Sample authority', proposed: 'Sample regulator' });
    expect(form.form.find((f: any) => f.name === 'summary').proposed).toMatch(/^Regulatory or supervisory action by Sample regulator concerning Sample company/);

    // Approve and publish (the proposed correction applied): published by the owner as a person, a real individual review
    expect((await call('POST', `/held/${ha.id}/publish`, { fixes: ha.fixes, note: 'opened the decision in my browser' })).status).toBe(200);
    const ra = (await loadRecord(db, ENFORCEMENT, a.id))!;
    expect(ra).toMatchObject({ state: 'published', approval_basis: 'person', approved_by_staff: ownerId, authority_name: 'Sample regulator' });
    expect(ra.summary).toMatch(/^Regulatory or supervisory action by Sample regulator/);
    expect(ra.method_note).toMatch(/fixed sentence template/);
    expect(await dim(db, a.id, 'human_review')).toBe('individually_reviewed');
    // Edit, then publish (the person's own summary)
    const hb = list.groups[0].items.find((h: any) => h.subject_id === b.id);
    expect((await call('POST', `/held/${hb.id}/publish`, { fixes: {}, summary: 'The sample authority decided against the sample company; checked by the owner in the decision itself (sample text of more than fifteen words).' })).status).toBe(200);
    expect((await loadRecord(db, ENFORCEMENT, b.id))!.summary).toMatch(/^The sample authority decided/);
    // Keep held (with a reason), then reject
    const hc = list.groups[0].items.find((h: any) => h.subject_id === c.id);
    expect((await call('POST', `/held/${hc.id}/reject`, { keep: true, reason: 'still cannot open it' })).status).toBe(200);
    expect((await loadRecord(db, ENFORCEMENT, c.id))!.state).toBe('candidate');
    expect((await call('POST', `/held/${hc.id}/reject`, { keep: false, reason: 'not an AI case' })).status).toBe(200);
    expect((await loadRecord(db, ENFORCEMENT, c.id))!.state).toBe('rejected');
    expect((await db.query(`SELECT state FROM pub_holds ORDER BY id`)).rows.map((r: any) => r.state)).toEqual(['published', 'published', 'rejected']);
    await syncReview(db, 'test');
    expect((await db.query(`SELECT count(*)::int AS n FROM rev_tasks WHERE queue = 'publication_held' AND state <> 'resolved'`)).rows[0]).toEqual({ n: 0 });
    expect((await db.query(`SELECT count(*)::int AS n FROM admin_audit WHERE action LIKE '%held record%'`)).rows[0]).toEqual({ n: 3 });
    // a role without the observatories area does not see the list
    const advisor = await staffCaller(ctx, 'advisor');
    expect((await advisor('GET', '/held')).status).toBe(403);
  });
});

describe('a held Governance observation', () => {
  it('is confirmed by the owner as a person only with a source a reader can open', async () => {
    const ctx = await setup();
    const { db } = ctx;
    const { id: ownerId, call } = await owner(ctx);
    await seedCodebook(db);
    await approveIndicatorByOwnerDecision(db, 'GOV-LEG-01', { name: 'Owner decision of 24 Nov 2026', reference: 'test', note: 'approved (test)', version: 1 });
    const o = (await db.query<{ id: number }>(`INSERT INTO gov_observations (indicator_id, indicator_version, jurisdiction, period, as_of, value_status, value_code, source_url, source_title, evidence_refs, review_state, origin, created_by)
      VALUES ('GOV-LEG-01', 1, 'DE', '2026', '2026-11-17', 'value', 'yes', 'https://aipolicy.ai/intelligence-hub/record/?id=x', 'Global AI Law & Standards Database: 1 published record', '[{"id":"x"}]', 'proposed', 'derived:law_ai_law_in_force', 'test') RETURNING id::int AS id`)).rows[0]!.id;
    await addHold(db, { subject_type: 'gov_observations', subject_id: String(o), dataset: 'governance-implementation', title: 'GOV-LEG-01 — DE (2026) = yes', check_name: 'independent source check 2026-11-24', checked_on: '2026-11-24',
      verdict: 'hold', reason: 'source unreachable: the official text could not be opened (sample)', checked_urls: ['https://www.gesetze-im-internet.de/sample (no answer)'] });
    await syncReview(db, 'test');
    expect((await db.query(`SELECT dataset FROM rev_tasks WHERE queue = 'publication_held' AND state <> 'resolved'`)).rows).toEqual([{ dataset: 'governance-implementation' }]);
    const h = ((await (await call('GET', '/held')).json()) as any).groups[0].items[0];
    expect((await call('POST', `/held/${h.id}/publish`, {})).status).toBe(400);   // our own record page is not a source
    expect((await call('POST', `/held/${h.id}/publish`, { fixes: { source_url: 'https://www.gesetze-im-internet.de/sample', source_title: 'Sample act', source_publisher: 'Federal Ministry of Justice (official)' } })).status).toBe(200);
    expect((await db.query(`SELECT review_state, confirmation_basis, confirmed_by_staff::text AS by, source_url FROM gov_observations WHERE id = $1`, [o])).rows[0])
      .toEqual({ review_state: 'confirmed', confirmation_basis: 'person', by: ownerId, source_url: 'https://www.gesetze-im-internet.de/sample' });
    expect((await db.query(`SELECT count(*)::int AS n FROM gov_public_observations WHERE id = $1`, [o])).rows[0]).toEqual({ n: 1 });
  });
});

describe('a publication by the owner\'s decision', () => {
  it('names the decision, never a person, and never reads as an individual review', async () => {
    const { db } = await setup();
    const r = await createRecord(db, ENFORCEMENT, { key: 'test:decision', fields: { ...FIELDS, summary: 'A sample decision of the sample authority on automated credit scoring, recorded for this test of the owner decision path.' }, sources: SOURCES }, SYSTEM);
    await publishByOwnerDecision(db, ENFORCEMENT, r.id, { approver: 'Owner decision of 24 Nov 2026', publisher: 'Initial collections 2026-11-24 publication', reference: 'Owner decision (test)', note: 'test', checkedOn: '2026-11-24' });
    const rec = (await loadRecord(db, ENFORCEMENT, r.id))!;
    expect(rec).toMatchObject({ state: 'published', approval_basis: 'owner_decision', approved_by_staff: null, published_by_staff: null, approved_by: 'Owner decision of 24 Nov 2026' });
    expect(await dim(db, r.id, 'human_review')).toBe('bulk_published_no_individual_review');
    // the database still refuses a published row without a person or a named decision
    await expect(db.query(`UPDATE obs_records SET approval_decision = NULL WHERE id = $1`, [r.id])).rejects.toThrow(/obs_published_by_a_person/);
    await expect(db.query(`UPDATE obs_records SET approval_basis = 'person' WHERE id = $1`, [r.id])).rejects.toThrow(/obs_published_by_a_person/);
    // a Governance indicator approved by the decision: no staff account, the decision in the append-only record
    await seedCodebook(db);
    const i = await approveIndicatorByOwnerDecision(db, 'GOV-LEG-01', { name: 'Owner decision of 24 Nov 2026', reference: 'test', note: 'approved after the independent check (test)', version: 1 });
    expect(i).toMatchObject({ status: 'approved', approval_basis: 'owner_decision', approved_by_staff: null });
    expect((await db.query(`SELECT basis, staff_id FROM gov_indicator_approvals WHERE indicator_id = 'GOV-LEG-01'`)).rows).toEqual([{ basis: 'owner_decision', staff_id: null }]);
    await expect(db.query(`INSERT INTO gov_indicator_approvals (indicator_id, version, decision, staff_id, staff_name, staff_role, methodology_ref) VALUES ('GOV-LEG-01', 1, 'approved', NULL, 'x', 'x', 'x')`)).rejects.toThrow();
  });
});

describe('the owner approves each monthly update per database', () => {
  it('keeps a run\'s items unpublishable until the owner approves their database, one database at a time', async () => {
    const ctx = await setup();
    const { db } = ctx;
    const { call } = await owner(ctx);
    const editorId = (await db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ('ed@staff.test','Test editor','editor','x',false) RETURNING id`)).rows[0]!.id;
    const editor: Actor = { name: 'Test editor', kind: 'person', staffId: editorId };
    const run = (await db.query<{ id: number }>(`INSERT INTO mu_runs (status, requested_by, requested_at, started_at, ai_paused) VALUES ('running','Test Owner', now() - interval '1 minute', now(), true) RETURNING id::int AS id`)).rows[0]!.id;
    // an item the run brought in (stamped with the run by the job that created it, migration 358)
    const r = await withJobStamp({ id: 1, type: 'enforcement_collect_source', payload: { monthly_update: run } }, () =>
      createRecord(db, ENFORCEMENT, { key: 'test:run-item', fields: { ...FIELDS, summary: 'A sample decision found by a monthly update, used to test the approval of the owner per database in this test.' }, sources: SOURCES }, SYSTEM));
    await submitRecord(db, ENFORCEMENT, r.id, editor);
    await expect(publishRecord(db, ENFORCEMENT, r.id, editor, { acknowledge: true })).rejects.toMatchObject({ code: 'monthly_approval_required' });
    // no decision while the run is open
    expect((await call('POST', `/monthly-update/runs/${run}/approvals/enforcement`, { decision: 'approve' })).status).toBe(409);
    await db.query(`UPDATE mu_runs SET status = 'completed', finished_at = now() WHERE id = $1`, [run]);
    const view = await (await call('GET', `/monthly-update/runs/${run}`)).json() as any;
    expect(view.can_approve).toBe(true);
    expect(view.approvals.find((x: any) => x.dataset === 'enforcement')).toMatchObject({ waiting: 1, decision: null });
    // only the owner decides
    const admin = await staffCaller(ctx, 'admin');
    expect((await admin('POST', `/monthly-update/runs/${run}/approvals/enforcement`, { decision: 'approve' })).status).toBe(403);
    // another database's approval does not release this one
    expect((await call('POST', `/monthly-update/runs/${run}/approvals/impact-assessments`, { decision: 'approve' })).status).toBe(200);
    await expect(publishRecord(db, ENFORCEMENT, r.id, editor, { acknowledge: true })).rejects.toBeInstanceOf(ObservatoryError);
    // declined: still unpublishable; approved: published through the normal path as the owner's approval
    expect((await call('POST', `/monthly-update/runs/${run}/approvals/enforcement`, { decision: 'decline', note: 'not yet' })).status).toBe(200);
    expect((await loadRecord(db, ENFORCEMENT, r.id))!.state).toBe('in_review');
    const ok = await (await call('POST', `/monthly-update/runs/${run}/approvals/enforcement`, { decision: 'approve', note: 'checked' })).json() as any;
    expect(ok.outcome).toMatchObject({ items: 1, published: [r.id], left_in_review: [] });
    expect((await loadRecord(db, ENFORCEMENT, r.id))!).toMatchObject({ state: 'published', approval_basis: 'person', approved_by: 'Test Owner' });
    expect((await db.query(`SELECT dataset, decision FROM mu_dataset_approvals WHERE run_id = $1 ORDER BY dataset`, [run])).rows).toEqual([{ dataset: 'enforcement', decision: 'approved' }, { dataset: 'impact-assessments', decision: 'approved' }]);
    // a Governance proposal of the run waits too
    await seedCodebook(db);
    const o = (await db.query<{ id: number }>(`INSERT INTO gov_observations (indicator_id, indicator_version, jurisdiction, period, value_status, value_code, source_url, evidence_quote, review_state, origin, created_by, run_id)
      VALUES ('GOV-LEG-01', 1, 'FR', '2026', 'value', 'yes', 'https://example.org/law', 'quote (sample)', 'proposed', 'person', 'test', $1) RETURNING id::int AS id`, [run])).rows[0]!.id;
    await expect(decideObservation(db, o, { decision: 'confirm' }, { name: 'Test editor', staffId: editorId, role: 'editor' })).rejects.toMatchObject({ code: 'monthly_approval_required' });
  });
});

describe('a retired database', () => {
  it('has no review tasks and its monthly collection step is skipped', async () => {
    const { db } = await setup();
    await db.query(`UPDATE ds_datasets SET status = 'retired', public = false WHERE id = 'enforcement'`);
    await createRecord(db, ENFORCEMENT, { key: 'test:retired', fields: { title: 'Sample authority — record of a retired database (sample)', country: 'FR' } }, SYSTEM);
    const r = await syncReview(db, 'test');
    expect(r.stats.observatory_enforcement!.open).toBe(0);
    const run = await startRun(db, { by: 'Test Owner' });
    const step = (await stepsOf(db, run.run.id)).find((s) => s.key === 'enforcement-collect')!;
    expect(step.status).toBe('skipped');
    expect((step.result as { summary?: string }).summary).toMatch(/retired/);
    expect((await stepsOf(db, run.run.id)).find((s) => s.key === 'impact-assessments-collect')!.status).toBe('pending');
  });
});
