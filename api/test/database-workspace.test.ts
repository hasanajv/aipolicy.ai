// The per-database workspace (owner, 25 Nov 2026: "space to manage separately each feature, each database separately";
// admin/database-workspace.ts, migration 262; docs/ADMIN-CONTROL-CENTRE.md §12). Both engines. Summary counts, the
// monthly-update tab with the owner's approval through the existing path, the public texts (preview, owner-only edit
// with a changelog note, history), downloads, the field-visibility filter, and the rights of each role.
import crypto from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { hmac } from '../src/crypto.js';
import { ENFORCEMENT } from '../src/modules/datasets/enforcement/index.js';
import { createRecord, submitRecord, type Actor } from '../src/modules/observatory/store.js';
import { addHold } from '../src/modules/publishing/holds.js';
import { withJobStamp } from '../src/modules/jobs/context.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
async function person(ctx: Ctx, role: string, name = `Test ${role}`) {
  const id = (await ctx.db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password, totp_enabled) VALUES ($1,$2,$3,'x',false,true) RETURNING id`,
    [`${role}-${crypto.randomBytes(4).toString('hex')}@staff.test`, name, role])).rows[0]!.id;
  const token = crypto.randomBytes(24).toString('base64url');
  await ctx.db.query(`INSERT INTO staff_sessions (token_hash, user_id, stage, expires_at) VALUES ($1,$2,'full', now() + interval '1 hour')`, [hmac(ctx.cfg.hashSecret, `staff-session|${token}`), id]);
  const call = async (method: string, path: string, body?: unknown) => {
    const r = await ctx.app.request('/admin/api' + path, { method, headers: { 'content-type': 'application/json', 'x-admin-request': '1', cookie: `aip_admin=${token}` }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => null) as any };
  };
  return { id, name, call };
}
const SYSTEM: Actor = { name: 'test collector', kind: 'system' };
const FIELDS = {
  title: 'Sample authority — Sample company (workspace test)', country: 'FR', action_type: 'regulatory', procedural_status: 'final_decision', finding: 'violation',
  authority_name: 'Sample authority', respondent_name: 'Sample company', alleged_violation: 'Automated decisions without human review (sample).', decided_on: '2026-05-04',
  status_as_of: '2026-06-01', outcome: 'Order to comply (sample).', appeal_status: 'none_known', final_status: 'final', official_decision_url: 'https://authority.example/decisions/1',
  summary: 'A sample decision used to test the per-database workspace and the owner approval of a monthly update in this test.',
};
const SOURCES = [{ url: 'https://authority.example/decisions/1', title: 'Decision 1 (sample)', publisher: 'Sample authority', source_type: 'official_decision', role: 'official_decision', ok: true }];

describe('per-database workspace', () => {
  it('summary: live counts of one database, its monthly update and the roles that may open it', async () => {
    const ctx = await setup();
    const owner = await person(ctx, 'super_admin', 'Test Owner'), editor = await person(ctx, 'editor'), analyst = await person(ctx, 'analyst'), researcher = await person(ctx, 'researcher'), reviewer = await person(ctx, 'reviewer');
    const a = await createRecord(ctx.db, ENFORCEMENT, { key: 'test:ws-a', fields: { ...FIELDS, title: 'Workspace candidate A (sample)' }, sources: SOURCES }, SYSTEM);
    const b = await createRecord(ctx.db, ENFORCEMENT, { key: 'test:ws-b', fields: { ...FIELDS, title: 'Workspace candidate B (sample)' }, sources: SOURCES }, SYSTEM);
    await submitRecord(ctx.db, ENFORCEMENT, b.id, { name: 'Test Owner', kind: 'person', staffId: owner.id });
    await addHold(ctx.db, { subject_type: 'obs_records', subject_id: a.id, dataset: 'enforcement', title: 'held A', check_name: 'independent source check 2026-11-24', checked_on: '2026-11-24',
      verdict: 'hold', reason: 'source unreachable (sample)', checked_urls: [], fixes: {}, evidence: null });

    const s = await owner.call('GET', '/workspaces/enforcement/summary');
    expect(s.status).toBe(200);
    expect(s.body.counts).toMatchObject({ total: 2, published: 0, held: 1, candidates: 1, in_review: 1, corrections_open: 0 });
    expect(s.body.last_change_at).toBeTruthy();
    expect(s.body.monthly).toMatchObject({ gated: true, open_run: null, last_run: null });
    expect(s.body.can).toEqual({ edit_texts: true, approve_monthly: true });
    expect((await editor.call('GET', '/workspaces/enforcement/summary')).body.can).toEqual({ edit_texts: false, approve_monthly: false });
    // the Incident Map is not the editor's area; Law & Standards not the analyst's; researchers have no datasets area
    expect((await editor.call('GET', '/workspaces/incident-map/summary')).status).toBe(404);
    expect((await analyst.call('GET', '/workspaces/law-and-standards/summary')).status).toBe(404);
    expect((await researcher.call('GET', '/workspaces/enforcement/summary')).status).toBe(403);
    expect((await reviewer.call('GET', '/workspaces/enforcement/summary')).status).toBe(200);
    // the Bias Registry: counts by status only, for the roles of its area
    await ctx.db.query(`INSERT INTO reports (ref, claim_hash, status, sector, decision_outcome, country, ai_involvement, severity, consent_version, expires_on) VALUES ('AIP-WS0001','h1','received','employment','rejected','FR','confirmed',3,'v1', current_date + 365), ('AIP-WS0002','h2','published','employment','rejected','FR','confirmed',3,'v1', current_date + 365)`);
    const br = await analyst.call('GET', '/workspaces/bias-registry/summary');
    expect(br.status).toBe(200);
    expect(br.body.counts).toMatchObject({ total: 2, published: 1, candidates: 1 });
    expect(JSON.stringify(br.body)).not.toMatch(/AIP-WS000/);
    expect((await editor.call('GET', '/workspaces/bias-registry/summary')).status).toBe(404);
    // every database of the list has a summary for the owner
    for (const id of ['law-and-standards', 'algorithm-register', 'incident-map', 'impact-assessments', 'evaluations', 'accountability', 'standards-implementation', 'governance-implementation', 'bias-registry'])
      expect((await owner.call('GET', `/workspaces/${id}/summary`)).status, id).toBe(200);
    expect((await owner.call('GET', '/workspaces/no-such-db/summary')).status).toBe(404);
  });

  it('monthly updates: this database\'s items of a finished run, approved by the owner through the existing per-database approval', async () => {
    const ctx = await setup();
    const owner = await person(ctx, 'super_admin', 'Test Owner'), admin = await person(ctx, 'admin');
    const run = (await ctx.db.query<{ id: number }>(`INSERT INTO mu_runs (status, requested_by, requested_at, started_at, ai_paused) VALUES ('running','Test Owner', now() - interval '1 minute', now(), true) RETURNING id::int AS id`)).rows[0]!.id;
    const r = await withJobStamp({ id: 1, type: 'enforcement_collect_source', payload: { monthly_update: run } }, () =>   // the run's job created it (run stamp, migration 358)
      createRecord(ctx.db, ENFORCEMENT, { key: 'test:ws-run', fields: FIELDS, sources: SOURCES }, SYSTEM));
    await ctx.db.query(`UPDATE mu_runs SET status = 'completed', finished_at = now() WHERE id = $1`, [run]);
    const m = await owner.call('GET', '/workspaces/enforcement/monthly');
    expect(m.status).toBe(200);
    expect(m.body).toMatchObject({ gated: true, can_approve: true });
    expect(m.body.runs[0]).toMatchObject({ id: run, finished: true, waiting_ids: [r.id] });
    expect(m.body.runs[0].approval).toMatchObject({ waiting: 1, decision: null });
    expect((await admin.call('GET', '/workspaces/enforcement/monthly')).body.can_approve).toBe(false);
    expect((await admin.call('POST', `/monthly-update/runs/${run}/approvals/enforcement`, { decision: 'approve' })).status).toBe(403);
    const ok = await owner.call('POST', `/monthly-update/runs/${run}/approvals/enforcement`, { decision: 'approve', note: 'checked in the workspace' });
    expect(ok.status).toBe(200);
    expect(ok.body.outcome.published).toEqual([r.id]);
    const after = await owner.call('GET', '/workspaces/enforcement/monthly');
    expect(after.body.runs[0].approval.decision).toMatchObject({ decision: 'approved', staff_name: 'Test Owner' });
    expect(after.body.runs[0].waiting_ids).toEqual([]);
    expect((await owner.call('GET', '/workspaces/enforcement/summary')).body.counts.published).toBe(1);
    expect((await owner.call('GET', '/workspaces/enforcement/summary')).body.monthly.last_run).toMatchObject({ id: run, status: 'completed' });
    // a database outside the gate says so
    expect((await owner.call('GET', '/workspaces/incident-map/monthly')).body).toMatchObject({ gated: false });
  });

  it('texts: preview as GET /v1/datasets would publish, edit by the owner only with a changelog note, history and the changelog mark', async () => {
    const ctx = await setup();
    const owner = await person(ctx, 'super_admin', 'Test Owner'), admin = await person(ctx, 'admin'), editor = await person(ctx, 'editor'), reviewer = await person(ctx, 'reviewer');
    const t = await owner.call('GET', '/workspaces/enforcement/texts');
    expect(t.status).toBe(200);
    expect(t.body.can_edit).toBe(true);
    expect(t.body.texts.description).toMatch(/Regulatory enforcement/);
    expect((await editor.call('GET', '/workspaces/enforcement/texts')).body.can_edit).toBe(false);
    const patch = { description: 'Regulatory enforcement and court cases concerning AI systems (test wording).', limitations: ['It is not a complete list (test).'] };
    const pv = await owner.call('POST', '/workspaces/enforcement/texts/preview', { patch });
    expect(pv.status).toBe(200);
    expect(pv.body.changes.map((x: any) => x.field).sort()).toEqual(['description', 'limitations']);
    expect(pv.body.public.description).toBe(patch.description);
    expect((await ctx.db.query<any>(`SELECT description FROM ds_datasets WHERE id = 'enforcement'`)).rows[0].description).toBe(t.body.texts.description);   // preview writes nothing
    expect((await reviewer.call('POST', '/workspaces/enforcement/texts/preview', { patch })).status).toBe(403);
    expect((await admin.call('PUT', '/workspaces/enforcement/texts', { patch, changelog_note: 'Test change of the description.' })).status).toBe(403);
    expect((await owner.call('PUT', '/workspaces/enforcement/texts', { patch })).body.error).toBe('changelog_note_required');
    expect((await owner.call('PUT', '/workspaces/enforcement/texts', { patch: { description: 'short' }, changelog_note: 'A test note.' })).status).toBe(400);
    const put = await owner.call('PUT', '/workspaces/enforcement/texts', { patch, changelog_note: 'Test change of the description and the limitations.' });
    expect(put.status).toBe(200);
    expect(put.body.changes).toHaveLength(2);
    const row = (await ctx.db.query<any>(`SELECT description, limitations, updated_by FROM ds_datasets WHERE id = 'enforcement'`)).rows[0];
    expect(row).toMatchObject({ description: patch.description, limitations: patch.limitations, updated_by: 'Test Owner' });
    const pub = await ctx.app.request('/v1/datasets');
    expect(((await pub.json()) as any).items.find((x: any) => x.id === 'enforcement').description).toBe(patch.description);
    const h = (await owner.call('GET', '/workspaces/enforcement/texts')).body.history;
    expect(h).toHaveLength(2);
    expect(h[0]).toMatchObject({ changelog_note: 'Test change of the description and the limitations.', changelog_written: false, changed_by: 'Test Owner' });
    expect((await owner.call('POST', `/workspaces/enforcement/texts/changes/${h[0].id}/changelog`, { written: true })).status).toBe(200);
    expect((await owner.call('GET', '/workspaces/enforcement/texts')).body.history.find((x: any) => x.id === h[0].id).changelog_written).toBe(true);
    expect((await ctx.db.query(`SELECT 1 FROM admin_audit WHERE action = 'edited the public texts of a database'`)).rows).toHaveLength(1);
    // the same change again changes nothing
    expect((await owner.call('PUT', '/workspaces/enforcement/texts', { patch, changelog_note: 'Test change of the description again.' })).body.changes).toEqual([]);
  });

  it('downloads and fields: the database\'s exports, snapshots and reader downloads; the completeness rule for its fields only', async () => {
    const ctx = await setup();
    const editor = await person(ctx, 'editor');
    const d = await editor.call('GET', '/workspaces/enforcement/downloads');
    expect(d.status).toBe(200);
    expect(d.body.exports.map((x: any) => x.href)).toContain('/v1/enforcement/export.csv');
    expect(Array.isArray(d.body.snapshots)).toBe(true);
    expect(Array.isArray(d.body.downloads_30d)).toBe(true);
    const f = await editor.call('GET', '/datasets/fields?dataset=law-and-standards');
    expect(f.status).toBe(200);
    expect(f.body.tables.length).toBeGreaterThan(0);
    expect(f.body.tables.every((x: any) => x.dataset === 'law-and-standards')).toBe(true);
    const all = await editor.call('GET', '/datasets/fields');
    expect(all.body.tables.length).toBeGreaterThan(f.body.tables.length);
  });
});
