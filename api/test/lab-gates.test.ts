// M7.1 — Research Lab lifecycle and the ethics gate, on the prepared Module 2 study exactly as its file imports it.
import path from 'node:path';
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import { setup, labGatesOff } from './helpers.js';
import { hashSecret } from '../src/crypto.js';
import { importStudy } from '../src/experiments/study-file.js';
import { protocolHash } from '../src/experiments/design.js';
import { labLifecycle, currentEthics, LAB_STAGES } from '../src/experiments/lifecycle.js';

const FILE = path.resolve(import.meta.dirname, '../data/studies/module-2-conjoint.json');
const json = JSON.parse(fs.readFileSync(FILE, 'utf8'));
type Ctx = Awaited<ReturnType<typeof setup>>;
const W = { 'x-admin-request': '1' };
async function person(ctx: Ctx, email: string, role = 'analyst') {
  await ctx.db.query('INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,$4,false)', [email, email.split('@')[0], role, await hashSecret('correct horse battery')]);
  const res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email, password: 'correct horse battery' }) });
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
  const call = (method: string, p: string, body?: unknown) => ctx.app.request('/admin/api' + p, { method, headers: { 'content-type': 'application/json', cookie, ...W }, body: body === undefined ? undefined : JSON.stringify(body) });
  const raw = (p: string, data: Uint8Array, type: string) => ctx.app.request('/admin/api' + p, { method: 'POST', headers: { 'content-type': type, cookie, ...W }, body: data as BodyInit });
  return Object.assign(call, { raw });
}
const j = async (r: Response | Promise<Response>) => (await r).json() as Promise<any>;

/** A study approved by protocol review. `owner: true` keeps the gates as migration 115 set them (the owner signs);
 *  otherwise they are put back to their M7.1 state (all off, approving body free text) for the M7.1 tests. */
async function approved({ owner = false } = {}) {
  const ctx = await setup();
  if (!owner) await labGatesOff(ctx.db);
  const a = await person(ctx, 'ana@x.org'), b = await person(ctx, 'ben@x.org'), boss = await person(ctx, 'boss@x.org', 'admin'), ed = await person(ctx, 'ed@x.org', 'editor');
  const sa = await person(ctx, 'owner@x.org', 'super_admin');
  const { id } = await importStudy(ctx.db, FILE, { by: 'ana' });
  const before = (await ctx.db.query<any>('SELECT * FROM experiments WHERE id = $1', [id])).rows[0];
  expect((await j(a('GET', `/experiments/${id}`))).lifecycle.stage).toBe('draft');
  expect((await a('PUT', `/experiments/${id}`, { hypotheses: 'Test hypothesis for the gate tests.' })).status).toBe(200);
  expect((await a('POST', `/experiments/${id}/submit`)).status).toBe(200);
  expect((await j(a('GET', `/experiments/${id}`))).lifecycle.stage).toBe('protocol_review');
  expect((await b('POST', `/experiments/${id}/approve`)).status).toBe(200);
  for (const it of json.launch_checklist) expect((await a('POST', `/experiments/${id}/checklist`, { id: it.id, done: true })).status).toBe(200);
  return { ctx, a, b, boss, ed, sa, id, before };
}

describe('lifecycle (pure)', () => {
  const f = { status: 'approved', phase: null, results_public: false, archived_at: null, full_launched_at: null, soft_launched_at: null, ethicsOk: false, translationsOk: false, secondReview: false };
  it('maps the existing states onto the eleven stages', () => {
    expect(LAB_STAGES.map(([k]) => k)).toEqual(['draft', 'protocol_review', 'ethics_approval', 'translation_review', 'pilot', 'second_review', 'full_launch', 'fieldwork', 'analysis', 'publication', 'archive']);
    expect(labLifecycle({ ...f, status: 'draft' }).stage).toBe('draft');
    expect(labLifecycle({ ...f, status: 'review' }).stage).toBe('protocol_review');
    expect(labLifecycle(f).stage).toBe('ethics_approval');
    expect(labLifecycle({ ...f, ethicsOk: true }).stage).toBe('translation_review');
    expect(labLifecycle({ ...f, ethicsOk: true, translationsOk: true }).stage).toBe('pilot');
    expect(labLifecycle({ ...f, status: 'live', phase: 'soft', soft_launched_at: new Date() }).stage).toBe('pilot');
    expect(labLifecycle({ ...f, status: 'paused', phase: 'soft', soft_launched_at: new Date(), secondReview: true }).stage).toBe('full_launch');
    const full = labLifecycle({ ...f, status: 'live', phase: 'full', full_launched_at: new Date() });
    expect(full.stage).toBe('fieldwork');
    expect(full.steps.find((s) => s.id === 'ethics_approval')!.state).toBe('missing');   // launched without an ethics record
    expect(full.steps.find((s) => s.id === 'pilot')!.state).toBe('skipped');
    expect(labLifecycle({ ...f, status: 'closed' }).stage).toBe('analysis');
    expect(labLifecycle({ ...f, status: 'closed', results_public: true }).stage).toBe('publication');
    expect(labLifecycle({ ...f, status: 'closed', archived_at: new Date() }).stage).toBe('archive');
  });
  it('the latest decision for the fingerprint counts', () => {
    const r = [{ id: 1, protocol_fingerprint: 'x', protocol_version: 1, decision: 'approved' as const, recorded_at: '2026-01-01' },
      { id: 2, protocol_fingerprint: 'x', protocol_version: 1, decision: 'not_approved' as const, recorded_at: '2026-02-01' },
      { id: 3, protocol_fingerprint: 'y', protocol_version: 2, decision: 'approved' as const, recorded_at: '2026-03-01' }];
    expect(currentEthics(r, 'x')!.id).toBe(2);
    expect(currentEthics(r, 'z')).toBeNull();
  });
});

describe('ethics gate and records', () => {
  it('gate OFF (the M7.1 setting): launching works as before, with a clear warning that no ethics approval is recorded', async () => {
    const P = await approved();
    expect(await j(P.a('GET', '/experiments/settings/gates'))).toEqual({ ethicsRequired: false, translationReviewRequired: false, secondReviewRequired: false, ethicsApprover: 'anyone' });
    const d = await j(P.a('GET', `/experiments/${P.id}`));
    expect(d.lifecycle.stage).toBe('ethics_approval');
    expect(d.lifecycle.warning).toMatch(/No ethics approval is recorded for protocol version 1\. The ethics gate is switched off/);
    expect(d.lifecycle.refusals).toEqual({ soft: null, full: null, goFull: null });
    const checks = await j(P.a('GET', `/experiments/${P.id}/checks`));
    expect(checks.items.find((i: any) => i.id === 'ethics')).toMatchObject({ level: 'warn' });
    expect(checks.readyToLaunch).toBe(true);
    expect((await P.a('POST', `/experiments/${P.id}/launch`, { mode: 'soft' })).status).toBe(200);
    expect((await j(P.a('GET', `/experiments/${P.id}`))).lifecycle.stage).toBe('pilot');
  });

  it('gate ON: soft and full launch are refused (even for an admin) until an approved record exists for the current fingerprint', async () => {
    const P = await approved();
    expect((await P.a('PUT', '/experiments/settings/gates', { ethicsRequired: true })).status).toBe(403);   // admins only
    expect(await j(P.boss('PUT', '/experiments/settings/gates', { ethicsRequired: true }))).toMatchObject({ ethicsRequired: true });
    for (const mode of ['soft', 'full']) expect(await j(P.a('POST', `/experiments/${P.id}/launch`, { mode }))).toMatchObject({ error: 'ethics_approval_required' });
    expect(await j(P.boss('POST', `/experiments/${P.id}/launch`, { mode: 'full', anyway: true }))).toMatchObject({ error: 'ethics_approval_required' });
    expect((await j(P.a('GET', `/experiments/${P.id}/checks`))).items.find((i: any) => i.id === 'ethics').level).toBe('todo');
    // Invalid records.
    expect((await P.a('POST', `/experiments/${P.id}/ethics`, { approving_body: '(to be decided)', decision: 'exempt' })).status).toBe(400);
    expect((await P.a('POST', `/experiments/${P.id}/ethics`, { approving_body: '(to be decided)', decision: 'approved_with_conditions' })).status).toBe(400);
    expect((await P.a('POST', `/experiments/${P.id}/ethics`, { approving_body: '(to be decided)', decision: 'maybe' })).status).toBe(400);
    // Not approved: still refused.
    expect((await P.a('POST', `/experiments/${P.id}/ethics`, { approving_body: '(to be decided)', decision: 'not_approved', decided_on: '2026-11-18' })).status).toBe(201);
    expect(await j(P.a('POST', `/experiments/${P.id}/launch`, { mode: 'soft' }))).toMatchObject({ error: 'ethics_approval_required' });
    // Approved with conditions: allowed.
    const rec = await j(P.a('POST', `/experiments/${P.id}/ethics`, { approving_body: '(to be decided)', decision: 'approved_with_conditions', conditions: 'Debriefing reviewed before launch', reference: 'REF-1', decided_on: '2026-11-18' }));
    const life = await j(P.a('GET', `/experiments/${P.id}/lifecycle`));
    expect(life.ethics[0]).toMatchObject({ id: rec.id, decision: 'approved_with_conditions', recorded_by: 'ana', protocol_version: 1, current: true, reference: 'REF-1', decided_on: '2026-11-18' });
    expect(life.ethics[0].protocol_fingerprint).toBe(protocolHash((await P.ctx.db.query<any>('SELECT * FROM experiments WHERE id = $1', [P.id])).rows[0]));
    expect(life.stage).toBe('translation_review');   // five offered languages are not reviewed yet (informational)
    expect((await P.a('POST', `/experiments/${P.id}/launch`, { mode: 'soft' })).status).toBe(200);
    // An amendment changes the fingerprint: the full launch then needs a new record.
    expect((await P.a('POST', `/experiments/${P.id}/amend`, { reason: 'Pilot showed a target change is needed', changes: { target_n: 1600 } })).status).toBe(200);
    expect(await j(P.b('POST', `/experiments/${P.id}/go-full`, {}))).toMatchObject({ error: 'ethics_approval_required' });
    expect((await P.a('POST', `/experiments/${P.id}/ethics`, { approving_body: '(to be decided)', decision: 'exempt', exempt_reason: 'Amendment of the target only' })).status).toBe(201);
    expect((await P.b('POST', `/experiments/${P.id}/go-full`, {})).status).toBe(200);
    const events = (await P.ctx.db.query<{ note: string }>(`SELECT note FROM experiment_events WHERE experiment_id = $1 AND action = 'ethics' ORDER BY id`, [P.id])).rows.map((r) => r.note);
    expect(events[0]).toMatch(/not approved \(\(to be decided\)\)/);
  });

  it('documents are stored with the record, readable only in the Research area, and logged', async () => {
    const P = await approved();
    const rec = await j(P.a('POST', `/experiments/${P.id}/ethics`, { approving_body: '(to be decided)', decision: 'approved', decided_on: '2026-11-18' }));
    const pdf = new Uint8Array(Buffer.from('%PDF-1.4\n% sample decision letter\n'));
    expect((await P.a.raw(`/experiments/${P.id}/ethics/${rec.id}/documents?name=decision.exe`, pdf, 'application/x-msdownload')).status).toBe(415);
    const up = await j(P.a.raw(`/experiments/${P.id}/ethics/${rec.id}/documents?name=Decision%20letter%3Cscript%3E.pdf`, pdf, 'application/pdf'));
    expect(up).toMatchObject({ filename: 'Decision letter_script_.pdf', bytes: pdf.length });
    // Larger than the 64 KB admin limit, below 10 MB: accepted on this route only.
    const big = new Uint8Array(300 * 1024).fill(65);
    expect((await P.a.raw(`/experiments/${P.id}/ethics/${rec.id}/documents?name=appendix.txt`, big, 'text/plain')).status).toBe(201);
    expect((await P.a.raw(`/experiments/${P.id}/ethics/${rec.id}/documents?name=x.txt`, new Uint8Array(10 * 1024 * 1024 + 10), 'text/plain')).status).toBe(413);
    expect((await P.a('PUT', `/experiments/${P.id}/plan`, { eligibility: 'x'.repeat(70 * 1024) })).status).toBe(413);   // everywhere else the limit stays
    const life = await j(P.a('GET', `/experiments/${P.id}/lifecycle`));
    expect(life.ethics[0].documents.map((d: any) => d.filename)).toEqual(['Decision letter_script_.pdf', 'appendix.txt']);
    const dl = await P.b('GET', `/experiments/${P.id}/ethics/${rec.id}/documents/${up.id}`);
    expect(dl.status).toBe(200);
    expect(dl.headers.get('content-type')).toBe('application/pdf');
    expect(new Uint8Array(await dl.arrayBuffer())).toEqual(pdf);
    expect((await P.ed('GET', `/experiments/${P.id}/ethics/${rec.id}/documents/${up.id}`)).status).toBe(403);
    expect((await P.ctx.db.query(`SELECT 1 FROM admin_audit WHERE action = 'downloaded an ethics document'`)).rows.length).toBe(1);
  });

  it('translation review and the second review are informational unless switched on', async () => {
    const P = await approved();
    await P.boss('PUT', '/experiments/settings/gates', { translationReviewRequired: true, secondReviewRequired: true });
    const r = await j(P.a('POST', `/experiments/${P.id}/launch`, { mode: 'soft' }));
    expect(r).toMatchObject({ error: 'translation_review_required', languages: ['de', 'fr', 'it', 'sv', 'et'] });
    for (const l of r.languages) expect((await P.b('POST', `/experiments/${P.id}/languages/${l}`, { reviewed: true })).status).toBe(200);
    expect((await P.a('POST', `/experiments/${P.id}/launch`, { mode: 'soft' })).status).toBe(200);
    expect(await j(P.b('POST', `/experiments/${P.id}/go-full`, {}))).toMatchObject({ error: 'second_review_required' });
    expect((await P.a('POST', `/experiments/${P.id}/second-review`, { decision: 'approved', note: 'Pilot answers look right' })).status).toBe(403);   // the person who started the pilot
    expect((await P.b('POST', `/experiments/${P.id}/second-review`, { decision: 'approved', note: 'Pilot answers look right' })).status).toBe(200);
    expect((await j(P.a('GET', `/experiments/${P.id}`))).lifecycle.stage).toBe('full_launch');
    expect((await P.b('POST', `/experiments/${P.id}/go-full`, {})).status).toBe(200);
    const d = await j(P.a('GET', `/experiments/${P.id}`));
    expect(d.lifecycle.stage).toBe('fieldwork');
    expect(d.lifecycle.steps.find((s: any) => s.id === 'second_review').state).toBe('done');
    // Close → analysis; archive (admin only, closed only) → archive; public pages are unaffected by the label.
    expect((await P.a('POST', `/experiments/${P.id}/archive`)).status).toBe(403);
    expect((await P.boss('POST', `/experiments/${P.id}/archive`)).status).toBe(409);
    expect((await P.a('POST', `/experiments/${P.id}/close`)).status).toBe(200);
    expect((await j(P.a('GET', `/experiments/${P.id}`))).lifecycle.stage).toBe('analysis');
    expect((await P.boss('POST', `/experiments/${P.id}/archive`, { note: 'Fieldwork round 1 finished' })).status).toBe(200);
    expect((await j(P.a('GET', '/experiments'))).items.find((x: any) => x.id === P.id).lifecycle).toBe('archive');
    expect((await P.boss('POST', `/experiments/${P.id}/unarchive`)).status).toBe(200);
    expect((await j(P.a('GET', `/experiments/${P.id}`))).lifecycle.stage).toBe('analysis');
  });

  it('records leave the prepared study itself untouched', async () => {
    const P = await approved();
    await P.a('POST', `/experiments/${P.id}/ethics`, { approving_body: '(to be decided)', decision: 'approved' });
    const after = (await P.ctx.db.query<any>('SELECT * FROM experiments WHERE id = $1', [P.id])).rows[0];
    for (const k of ['title', 'summary', 'question', 'analysis_plan', 'consent_text', 'thanks_text', 'design', 'translations', 'language', 'eligibility', 'scientific_title']) expect(after[k]).toEqual(P.before[k]);
    expect(P.before.design).toEqual(json.design);
  });
});

// Owner decision of 18 Nov 2026, night, item 4 (migration 115): the owner, as Super Administrator, signs each experiment.
describe('the owner as ethics approver (migration 115)', () => {
  it('is configured by the migration: gate on, the owner approves', async () => {
    const P = await approved({ owner: true });
    expect(await j(P.a('GET', '/experiments/settings/gates'))).toEqual({ ethicsRequired: true, translationReviewRequired: false, secondReviewRequired: false, ethicsApprover: 'super_admin' });
    const d = await j(P.a('GET', `/experiments/${P.id}`));
    expect(d.lifecycle).toMatchObject({ stage: 'ethics_approval', awaitingOwnerEthics: true });
    expect(d.lifecycle.warning).toMatch(/^Awaiting the owner's ethics approval for protocol version 1\. The ethics gate is on/);
    expect(d.lifecycle.refusals.soft).toMatchObject({ error: 'ethics_approval_required' });
    expect((await j(P.sa('GET', '/experiments'))).items.find((x: any) => x.id === P.id)).toMatchObject({ awaiting_owner_ethics: true, lifecycle: 'ethics_approval' });
    expect((await j(P.a('GET', `/experiments/${P.id}/checks`))).items.find((i: any) => i.id === 'ethics')).toMatchObject({ level: 'todo', hint: expect.stringMatching(/^The owner \(Super Administrator\) records his decision/) });
  });

  it('refuses every launch until the owner signs; only he records the decision, with its date and a reference', async () => {
    const P = await approved({ owner: true });
    for (const who of [P.a, P.boss, P.sa]) for (const mode of ['soft', 'full']) expect(await j(who('POST', `/experiments/${P.id}/launch`, { mode, anyway: true }))).toMatchObject({ error: 'ethics_approval_required' });
    // Analysts and administrators cannot record it.
    for (const who of [P.a, P.boss]) expect(await j(who('POST', `/experiments/${P.id}/ethics`, { approving_body: 'Some board', decision: 'approved', decided_on: '2026-11-18', reference: 'X-1' }))).toMatchObject({ error: 'owner_approval_only' });
    // Date and reference are required from the owner.
    expect(await j(P.sa('POST', `/experiments/${P.id}/ethics`, { decision: 'approved' }))).toMatchObject({ error: 'invalid', fields: ['decided_on', 'reference'] });
    expect(await j(P.sa('POST', `/experiments/${P.id}/ethics`, { decision: 'approved', decided_on: '2026-11-18' }))).toMatchObject({ error: 'invalid', fields: ['reference'] });
    // Not approved: still refused.
    expect((await P.sa('POST', `/experiments/${P.id}/ethics`, { decision: 'not_approved', decided_on: '2026-11-18', reference: 'ETH-2026-00' })).status).toBe(201);
    expect(await j(P.a('POST', `/experiments/${P.id}/launch`, { mode: 'soft' }))).toMatchObject({ error: 'ethics_approval_required' });
    // Approved by the owner: the approving body is fixed, his name recorded, the launch goes ahead.
    const rec = await j(P.sa('POST', `/experiments/${P.id}/ethics`, { approving_body: 'ignored', decision: 'approved', decided_on: '2026-11-19', reference: 'ETH-2026-01', note: 'Signed by the owner' }));
    const life = await j(P.a('GET', `/experiments/${P.id}/lifecycle`));
    expect(life.ethics[0]).toMatchObject({ id: rec.id, decision: 'approved', approving_body: 'Owner (Super Administrator)', recorded_by: 'owner', signed_by_owner: true, counts: true, decided_on: '2026-11-19', reference: 'ETH-2026-01', current: true });
    expect(life).toMatchObject({ ethicsOk: true, awaitingOwnerEthics: false, currentEthics: { reference: 'ETH-2026-01', signed_by_owner: true } });
    // An optional document can be attached to the owner's record.
    const pdf = new Uint8Array(Buffer.from('%PDF-1.4\n% owner decision\n'));
    expect((await P.sa.raw(`/experiments/${P.id}/ethics/${rec.id}/documents?name=decision.pdf`, pdf, 'application/pdf')).status).toBe(201);
    expect((await j(P.a('GET', '/experiments'))).items.find((x: any) => x.id === P.id).awaiting_owner_ethics).toBe(false);
    expect((await P.a('POST', `/experiments/${P.id}/launch`, { mode: 'soft' })).status).toBe(200);
    const audit = (await P.ctx.db.query<any>(`SELECT detail FROM admin_audit WHERE action = 'recorded an ethics decision for an experiment' ORDER BY id DESC LIMIT 1`)).rows[0];
    expect(JSON.stringify(audit)).toMatch(/ETH-2026-01/);
    // An amendment needs the owner's approval again (per protocol version).
    expect((await P.a('POST', `/experiments/${P.id}/amend`, { reason: 'Pilot showed a target change is needed', changes: { target_n: 1600 } })).status).toBe(200);
    expect(await j(P.b('POST', `/experiments/${P.id}/go-full`, {}))).toMatchObject({ error: 'ethics_approval_required' });
    expect((await P.sa('POST', `/experiments/${P.id}/ethics`, { decision: 'approved', decided_on: '2026-11-20', reference: 'ETH-2026-01a' })).status).toBe(201);
    expect((await P.b('POST', `/experiments/${P.id}/go-full`, {})).status).toBe(200);
  });

  it('records made before the owner rule do not count; only a Super Administrator changes the rule', async () => {
    const P = await approved();   // M7.1 state
    expect((await P.a('POST', `/experiments/${P.id}/ethics`, { approving_body: '(to be decided)', decision: 'approved', decided_on: '2026-11-18' })).status).toBe(201);
    expect((await j(P.a('GET', `/experiments/${P.id}/lifecycle`))).ethicsOk).toBe(true);
    // An administrator cannot make the owner the approver, nor switch the gate off once he is; the Super Administrator can.
    expect((await P.boss('PUT', '/experiments/settings/gates', { ethicsApprover: 'super_admin' })).status).toBe(403);
    expect(await j(P.sa('PUT', '/experiments/settings/gates', { ethicsApprover: 'super_admin', ethicsRequired: true }))).toMatchObject({ ethicsApprover: 'super_admin', ethicsRequired: true });
    expect((await P.boss('PUT', '/experiments/settings/gates', { ethicsRequired: false })).status).toBe(403);
    expect((await P.boss('PUT', '/experiments/settings/gates', { secondReviewRequired: true })).status).toBe(200);   // the other gates stay the admins'
    const life = await j(P.a('GET', `/experiments/${P.id}/lifecycle`));
    expect(life).toMatchObject({ ethicsOk: false, awaitingOwnerEthics: true });
    expect(life.ethics[0]).toMatchObject({ signed_by_owner: false, counts: false, current: true });
    expect(currentEthics([{ id: 1, protocol_fingerprint: 'x', protocol_version: 1, decision: 'approved', recorded_at: '2026-01-01', signed_by_owner: false }], 'x', true)).toBeNull();
  });
});
