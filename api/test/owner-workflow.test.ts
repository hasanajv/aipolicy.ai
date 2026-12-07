// The owner's daily work in the admin (owner, 25 Nov 2026; docs/ADMIN-CONTROL-CENTRE.md §13). Both engines.
//   * an update of ONE database on demand (POST /workspaces/:id/update-run): offline with a fixture fetcher, the other
//     databases' steps skipped, its report and approvals limited to that database, the gate of the others untouched;
//   * the unified Approvals list per database (update items, held records, records in review) and its decisions: the
//     owner's item approval through the normal publication path, reject with a reason, roles;
//   * the Rejected & withdrawn list and reopening;
//   * Home "Today", the platform map and the Research Assistant's "Data it uses" panel;
//   * the downloadable aipolicy app: versions, upload, make current, GET /v1/app/latest and /download (counted).
import crypto from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { hmac } from '../src/crypto.js';
import { ENFORCEMENT } from '../src/modules/datasets/enforcement/index.js';
import { IMPACT_ASSESSMENTS } from '../src/modules/datasets/impact-assessments/index.js';
import { createRecord, submitRecord, type Actor } from '../src/modules/observatory/store.js';
import { addHold } from '../src/modules/publishing/holds.js';
import { pendingMonthlyApproval } from '../src/modules/publishing/monthly-gate.js';
import { approvalsOf } from '../src/jobs/monthly-update-approve.js';
import { driveMonthlyUpdate, getRun, stepsOf, type MuDeps } from '../src/jobs/monthly-update.js';
import { withJobStamp } from '../src/modules/jobs/context.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
async function person(ctx: Ctx, role: string, name = `Test ${role}`) {
  const id = (await ctx.db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password, totp_enabled) VALUES ($1,$2,$3,'x',false,true) RETURNING id`,
    [`${role}-${crypto.randomBytes(4).toString('hex')}@staff.test`, name, role])).rows[0]!.id;
  const token = crypto.randomBytes(24).toString('base64url');
  await ctx.db.query(`INSERT INTO staff_sessions (token_hash, user_id, stage, expires_at) VALUES ($1,$2,'full', now() + interval '1 hour')`, [hmac(ctx.cfg.hashSecret, `staff-session|${token}`), id]);
  const raw = (method: string, path: string, body?: BodyInit, type = 'application/json') => ctx.app.request('/admin/api' + path, { method, headers: { 'content-type': type, 'x-admin-request': '1', cookie: `aip_admin=${token}` }, body });
  const call = async (method: string, path: string, body?: unknown) => {
    const r = await raw(method, path, body === undefined ? undefined : JSON.stringify(body));
    return { status: r.status, body: await r.json().catch(() => null) as any };
  };
  return { id, name, call, raw };
}
const SYSTEM: Actor = { name: 'test collector', kind: 'system' };
const FIELDS = {
  title: 'Sample authority — Sample company (owner workflow test)', country: 'FR', action_type: 'regulatory', procedural_status: 'final_decision', finding: 'violation',
  authority_name: 'Sample authority', respondent_name: 'Sample company', alleged_violation: 'Automated decisions without human review (sample).', decided_on: '2026-05-04',
  status_as_of: '2026-06-01', outcome: 'Order to comply (sample).', appeal_status: 'none_known', final_status: 'final', official_decision_url: 'https://authority.example/decisions/1',
  summary: 'A sample decision used to test the owner workflow of the admin panel: approvals, rejections and updates of one database.',
};
const SOURCES = [{ url: 'https://authority.example/decisions/1', title: 'Decision 1 (sample)', publisher: 'Sample authority', source_type: 'official_decision', role: 'official_decision', ok: true }];
const calls: string[] = [];
const fetcher = (async (u: string) => { calls.push(u); return new Response('not here', { status: 404 }); }) as any;

describe('an update of one database, on demand', () => {
  it('starts for that database only, runs offline, skips the others, and its report and approvals concern that database alone', async () => {
    const ctx = await setup();
    const owner = await person(ctx, 'super_admin', 'Test Owner'), admin = await person(ctx, 'admin'), editor = await person(ctx, 'editor'), analyst = await person(ctx, 'analyst');
    expect((await editor.call('POST', '/workspaces/enforcement/update-run')).status).toBe(403);
    expect((await analyst.call('POST', '/workspaces/enforcement/update-run')).status).toBe(403);
    expect((await owner.call('POST', '/workspaces/bias-registry/update-run')).status).toBe(404);   // the Registry collects nothing (and has its own sections)
    const st = await admin.call('POST', '/workspaces/enforcement/update-run');
    expect(st.status).toBe(201);
    expect(st.body.run.datasets).toEqual(['enforcement']);
    const id = st.body.run.id;
    // one update at a time: a second press shows the open one
    const again = await owner.call('POST', '/workspaces/impact-assessments/update-run');
    expect(again.status).toBe(200);
    expect(again.body).toMatchObject({ created: false, run: { id } });
    const planned = await stepsOf(ctx.db, id);
    for (const s of planned) {
      if (s.kind === 'ai') expect(s.status).toBe('waiting_for_ai');
      else if ((s.dataset && s.dataset !== 'enforcement') || ['registry-collect', 'discovery', 'observatory-datasets-collect', 'new-dataset-sources'].includes(s.key)) {   // new-dataset-sources serves only the three Phase 2 datasets
        expect(s.status, s.key).toBe('skipped');
        expect((s.result as any).summary, s.key).toMatch(/Not part of this update/);
      } else expect(s.status, s.key).toBe('pending');
    }
    // the workspace shows it with its progress, only in the database it concerns
    const m = await owner.call('GET', '/workspaces/enforcement/monthly');
    expect(m.body.open_run).toMatchObject({ id, datasets: ['enforcement'], covers: true });
    expect(m.body.open_run.progress.total).toBe(planned.length);
    expect(m.body.can_start).toBe(true);
    expect((await editor.call('GET', '/workspaces/enforcement/monthly')).body.can_start).toBe(false);

    let clock = new Date();
    const deps: MuDeps = { cfg: ctx.cfg, ai: null, mail: async () => {}, fetcher, now: () => clock, gapMs: 0, stepBudgetMs: 30_000 };
    await driveMonthlyUpdate(ctx.db, deps, { maxTicks: 200, between: async () => { clock = new Date(clock.getTime() + 30 * 60_000); await ctx.db.query(`UPDATE intel_jobs SET run_after = now() WHERE status = 'queued' AND run_after > now()`); } });
    const run = (await getRun(ctx.db, id))!;
    expect(['completed', 'partial']).toContain(run.status);
    // offline: nothing but fixtures; no Hub crawl, no feed, no register
    expect(calls.some((u) => /feed|register|wikidata|oecd/i.test(u))).toBe(false);
    expect(run.report.scope).toEqual(['enforcement']);
    expect(run.report.datasets.map((d: any) => d.id)).toEqual(['enforcement']);
    expect(run.report.text.join(' ')).toMatch(/started for .* only/);
    expect((await approvalsOf(ctx.db, id)).map((a) => a.dataset)).toEqual(['enforcement']);
    expect((await owner.call('POST', `/monthly-update/runs/${id}/approvals/impact-assessments`, { decision: 'approve' })).body.error).toBe('not_in_run');
    // the run holds the enforcement record its job created (run stamp, migration 358), not an impact assessment a
    // person created in the same minutes
    const e = await withJobStamp({ id: 1, type: 'enforcement_collect_source', payload: { monthly_update: id } }, () => createRecord(ctx.db, ENFORCEMENT, { key: 'test:ow-run-e', fields: FIELDS, sources: SOURCES }, SYSTEM));
    const ia = await createRecord(ctx.db, IMPACT_ASSESSMENTS, { key: 'test:ow-run-ia', fields: { title: 'Sample impact assessment (test)', country: 'NL' }, sources: [] }, SYSTEM);
    expect(await pendingMonthlyApproval(ctx.db, 'enforcement', e.id)).toBe(id);
    expect(await pendingMonthlyApproval(ctx.db, 'impact-assessments', ia.id)).toBeNull();
    // the update tab of another database does not list it
    expect((await owner.call('GET', '/workspaces/incident-map/monthly')).body.runs.map((r: any) => r.id)).not.toContain(id);
    const listed = (await owner.call('GET', '/workspaces/enforcement/monthly')).body.runs[0];
    expect(listed).toMatchObject({ id, only_this: true, waiting_ids: [e.id] });
    expect((await ctx.db.query(`SELECT 1 FROM admin_audit WHERE action = 'started an update of one database'`)).rows).toHaveLength(1);
  });
});

describe('Approvals, and Rejected & withdrawn, per database', () => {
  it('lists update items, held records and records in review in one list; the owner decides items one by one; rejected items can be reopened', async () => {
    const ctx = await setup();
    const owner = await person(ctx, 'super_admin', 'Test Owner'), editor = await person(ctx, 'editor', 'Test Editor'), reviewer = await person(ctx, 'reviewer');
    const run = (await ctx.db.query<{ id: number }>(`INSERT INTO mu_runs (status, requested_by, requested_at, started_at, ai_paused) VALUES ('running','Test Owner', now() - interval '1 minute', now(), true) RETURNING id::int AS id`)).rows[0]!.id;
    const inRun = <T>(fn: () => Promise<T>) => withJobStamp({ id: 1, type: 'enforcement_collect_source', payload: { monthly_update: run } }, fn);
    const u1 = await inRun(() => createRecord(ctx.db, ENFORCEMENT, { key: 'test:ow-u1', fields: { ...FIELDS, title: 'Update item one (sample)' }, sources: SOURCES }, SYSTEM));
    const u2 = await inRun(() => createRecord(ctx.db, ENFORCEMENT, { key: 'test:ow-u2', fields: { ...FIELDS, title: 'Update item two (sample)' }, sources: SOURCES }, SYSTEM));
    await ctx.db.query(`UPDATE mu_runs SET status = 'completed', finished_at = now() WHERE id = $1`, [run]);
    const rv = await createRecord(ctx.db, ENFORCEMENT, { key: 'test:ow-rv', fields: { ...FIELDS, title: 'Record sent to review by hand (sample)' }, sources: SOURCES }, SYSTEM);
    await submitRecord(ctx.db, ENFORCEMENT, rv.id, { name: 'Test Editor', kind: 'person', staffId: editor.id });
    const h = await createRecord(ctx.db, ENFORCEMENT, { key: 'test:ow-h', fields: { ...FIELDS, title: 'Held record (sample)' }, sources: SOURCES }, SYSTEM);
    await ctx.db.query(`UPDATE obs_records SET created_at = now() - interval '2 days' WHERE id = ANY($1::text[])`, [[rv.id, h.id]]);
    await addHold(ctx.db, { subject_type: 'obs_records', subject_id: h.id, dataset: 'enforcement', title: 'held', check_name: 'independent source check 2026-11-24', checked_on: '2026-11-24',
      verdict: 'hold', reason: 'source unreachable (sample)', checked_urls: [], fixes: {}, evidence: null });

    const a = await owner.call('GET', '/workspaces/enforcement/approvals');
    expect(a.status).toBe(200);
    const kind = Object.fromEntries(a.body.items.map((x: any) => [x.id, x.kind]));
    expect(kind).toMatchObject({ [u1.id]: 'update', [u2.id]: 'update', [rv.id]: 'review', [h.id]: 'held' });
    expect(a.body.counts).toMatchObject({ update: 2, review: 1, held: 1 });
    expect(a.body.items.find((x: any) => x.id === u1.id)).toMatchObject({ run_id: run, run_finished: true });
    expect(a.body.items.find((x: any) => x.id === h.id).hold_id).toBeTruthy();
    expect(a.body.can).toMatchObject({ decide: true, approve_updates: true });
    expect((await editor.call('GET', '/workspaces/enforcement/approvals')).body.can).toMatchObject({ decide: true, approve_updates: false });
    expect((await reviewer.call('GET', '/workspaces/enforcement/approvals')).body.can.decide).toBe(false);
    expect((await reviewer.call('POST', '/workspaces/enforcement/approvals/decide', { decision: 'approve', items: [{ kind: 'review', id: rv.id }] })).status).toBe(403);

    // an editor cannot approve what an update brought in: only the owner
    const ed = await editor.call('POST', '/workspaces/enforcement/approvals/decide', { decision: 'approve', items: [{ kind: 'update', id: u1.id, run_id: run }] });
    expect(ed.body.published).toEqual([]);
    expect(ed.body.refused[0].reason).toMatch(/Only the owner/);
    // the owner approves ONE item: published through the normal path; the other stays waiting for the run
    const ok = await owner.call('POST', '/workspaces/enforcement/approvals/decide', { decision: 'approve', note: 'checked', items: [{ kind: 'update', id: u1.id, run_id: run }] });
    expect(ok.body.published).toEqual([u1.id]);
    expect((await ctx.db.query<any>(`SELECT state, approved_by FROM obs_records WHERE id = $1`, [u1.id])).rows[0]).toMatchObject({ state: 'published', approved_by: 'Test Owner' });
    expect((await ctx.db.query<any>(`SELECT decision, staff_name FROM mu_item_approvals WHERE run_id = $1 AND item_id = $2`, [run, u1.id])).rows[0]).toEqual({ decision: 'approved', staff_name: 'Test Owner' });
    expect((await approvalsOf(ctx.db, run)).find((x) => x.dataset === 'enforcement')!.waiting).toBe(1);
    // reject needs a reason; then the item is rejected through the database's own function
    expect((await owner.call('POST', '/workspaces/enforcement/approvals/decide', { decision: 'reject', items: [{ kind: 'update', id: u2.id, run_id: run }] })).status).toBe(400);
    const rj = await owner.call('POST', '/workspaces/enforcement/approvals/decide', { decision: 'reject', reason: 'Not about AI (test).', items: [{ kind: 'update', id: u2.id, run_id: run }] });
    expect(rj.body.rejected).toEqual([u2.id]);
    // a record in review (not from an update) can be approved by the editor through the normal path
    const rvOk = await editor.call('POST', '/workspaces/enforcement/approvals/decide', { decision: 'approve', items: [{ kind: 'review', id: rv.id }] });
    expect(rvOk.body.published).toEqual([rv.id]);
    const left = (await owner.call('GET', '/workspaces/enforcement/approvals')).body;
    expect(left.items.map((x: any) => x.id)).toEqual([h.id]);

    // Rejected & withdrawn: the rejected item with its reason, then reopened (back to review, nothing published)
    await owner.call('POST', `/observatories/enforcement/records/${rv.id}/unpublish`, { reason: 'Withdrawn for a test.' });
    const rej = await owner.call('GET', '/workspaces/enforcement/rejected');
    expect(rej.status).toBe(200);
    expect(rej.body.items.find((x: any) => x.id === u2.id)).toMatchObject({ kind: 'rejected', reason: 'Not about AI (test).', reopen: true });
    expect(rej.body.items.find((x: any) => x.id === rv.id)).toMatchObject({ kind: 'withdrawn', reason: 'Withdrawn for a test.' });
    expect((await owner.call('POST', '/workspaces/enforcement/rejected/reopen', { id: u2.id })).status).toBe(400);   // reason required
    expect((await reviewer.call('POST', '/workspaces/enforcement/rejected/reopen', { id: u2.id, reason: 'try' })).status).toBe(403);
    expect((await owner.call('POST', '/workspaces/enforcement/rejected/reopen', { id: u2.id, reason: 'Second look (test).' })).status).toBe(200);
    expect((await ctx.db.query<any>(`SELECT state FROM obs_records WHERE id = $1`, [u2.id])).rows[0].state).toBe('in_review');
    expect((await owner.call('GET', '/workspaces/enforcement/rejected')).body.items.some((x: any) => x.id === u2.id)).toBe(false);
    // every database has the two lists (the Bias Registry has its own sections)
    for (const id of ['law-and-standards', 'algorithm-register', 'incident-map', 'impact-assessments', 'governance-implementation']) {
      expect((await owner.call('GET', `/workspaces/${id}/approvals`)).status, id).toBe(200);
      expect((await owner.call('GET', `/workspaces/${id}/rejected`)).status, id).toBe(200);
    }
    expect((await owner.call('GET', '/workspaces/bias-registry/approvals')).status).toBe(404);
    expect((await ctx.db.query(`SELECT action FROM admin_audit WHERE action LIKE '%Approvals list%' OR action LIKE 'reopened a record%'`)).rows.length).toBeGreaterThanOrEqual(4);
  });
});

describe('Home "Today", the platform map and the Research Assistant panel', () => {
  it('Today counts what waits per database (by role); the platform map lists every public feature; the assistant reads published records only', async () => {
    const ctx = await setup();
    const owner = await person(ctx, 'super_admin', 'Test Owner'), editor = await person(ctx, 'editor'), advisor = await person(ctx, 'advisor');
    await createRecord(ctx.db, ENFORCEMENT, { key: 'test:ow-today', fields: FIELDS, sources: SOURCES }, SYSTEM);
    const t = await owner.call('GET', '/dashboard/today');
    expect(t.status).toBe(200);
    expect(t.body.needs.find((x: any) => x.key === 'db:enforcement')).toMatchObject({ n: 1, link: '#/db/enforcement/approvals' });
    expect(t.body.monthly).toBeTruthy();
    const adv = await advisor.call('GET', '/dashboard/today');
    expect(adv.status).toBe(200);
    expect(adv.body.needs.some((x: any) => x.key.startsWith('db:'))).toBe(false);
    expect(adv.body.monthly).toBeNull();
    const p = await owner.call('GET', '/dashboard/platform');
    expect(p.status).toBe(200);
    for (const f of ['Bias Registry', 'aipolicy News', 'aipolicy Monthly', 'Research library', 'Public API', 'Corrections', 'Data requests', 'Reader accounts', 'aipolicy app', 'Downloads'])
      expect(p.body.features.some((x: any) => x.feature.includes(f)), f).toBe(true);
    expect(p.body.features.every((x: any) => x.admin.length || x.how === 'outside')).toBe(true);

    // Research Assistant: every listed database it reads, with the published records it can see (live)
    await ctx.db.query(`INSERT INTO im_cases (id, key, title, summary, country, state, published_at, first_published_at) VALUES ('IM-RA0001','ra1','Published case (test)','Summary.','GB','published', now(), now()), ('IM-RA0002','ra2','Case in review (test)','Not public.','DE','in_review', NULL, NULL)`);
    const s = await owner.call('GET', '/automation/research-assistant/sources');
    expect(s.status).toBe(200);
    expect(s.body.published_only).toBe(true);
    const im = s.body.datasets.find((d: any) => d.id === 'incident-map');
    expect(im).toMatchObject({ published: 1, lists_records: true });
    expect(s.body.datasets.find((d: any) => d.id === 'enforcement').published).toBe(0);   // a candidate is not seen
    expect(s.body.datasets.length).toBeGreaterThanOrEqual(8);
    expect(s.body.notes.join(' ')).toMatch(/published records only/);
    await ctx.db.query(`UPDATE im_cases SET state = 'published', published_at = now() WHERE id = 'IM-RA0002'`);
    expect((await owner.call('GET', '/automation/research-assistant/sources')).body.datasets.find((d: any) => d.id === 'incident-map').published).toBe(2);
    expect((await editor.call('GET', '/automation/research-assistant/sources')).status).toBe(403);
  });
});

describe('the downloadable aipolicy app', () => {
  it('versions: draft, upload (type from the bytes), make current, latest, download counted; 404 while none is current; owner and administrators only', async () => {
    const ctx = await setup();
    const owner = await person(ctx, 'super_admin', 'Test Owner'), admin = await person(ctx, 'admin'), editor = await person(ctx, 'editor');
    expect((await ctx.app.request('/v1/app/latest')).status).toBe(404);
    expect((await ctx.app.request('/v1/app/download')).status).toBe(404);
    expect((await editor.call('GET', '/app-releases')).status).toBe(403);
    expect((await editor.call('POST', '/app-releases', { version: '1.0.0' })).status).toBe(403);
    const c1 = await owner.call('POST', '/app-releases', { version: '1.0.0', notes: 'First version (test).', platform: 'Windows / macOS / Linux' });
    expect(c1.status).toBe(201);
    expect(c1.body).toMatchObject({ version: '1.0.0', status: 'draft', downloads: 0 });
    expect((await owner.call('POST', '/app-releases', { version: '1.0.0' })).status).toBe(409);
    expect((await owner.call('POST', '/app-releases', { version: '../x' })).status).toBe(400);
    // nothing is public before it is made current; it cannot be made current without a file
    expect((await owner.call('POST', `/app-releases/${c1.body.id}/publish`)).body.error).toBe('no_file');
    // the type is read from the bytes: a text file is refused, a ZIP accepted
    const text = await owner.raw('POST', `/app-releases/${c1.body.id}/file?name=app.zip`, new TextEncoder().encode('just some text, not a package'), 'application/octet-stream');
    expect(text.status).toBe(415);
    const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00, 0x08, 0x00, 1, 2, 3, 4, 5, 6]);
    const up = await owner.raw('POST', `/app-releases/${c1.body.id}/file?name=aipolicy-app.zip`, zip, 'application/octet-stream');
    expect(up.status).toBe(201);
    const f = await up.json() as any;
    expect(f).toMatchObject({ filename: 'aipolicy-app.zip', mime: 'application/zip', bytes: zip.length, sha256: crypto.createHash('sha256').update(zip).digest('hex') });
    expect((await ctx.app.request('/v1/app/latest')).status).toBe(404);   // still a draft
    expect((await admin.call('POST', `/app-releases/${c1.body.id}/publish`)).status).toBe(200);
    const latest = await (await ctx.app.request('/v1/app/latest')).json() as any;
    expect(latest).toMatchObject({ version: '1.0.0', notes: 'First version (test).', platform: 'Windows / macOS / Linux', size: zip.length, checksum: { algorithm: 'SHA-256', value: f.sha256 } });
    expect(latest.download_url).toMatch(/\/v1\/app\/download$/);
    expect(JSON.stringify(latest)).not.toMatch(/created_by|Test Owner/);
    const dl = await ctx.app.request('/v1/app/download');
    expect(dl.status).toBe(200);
    expect(dl.headers.get('content-disposition')).toMatch(/attachment; filename="aipolicy-app.zip"/);
    expect(dl.headers.get('x-content-type-options')).toBe('nosniff');
    expect(new Uint8Array(await dl.arrayBuffer())).toEqual(zip);
    await ctx.app.request('/v1/app/download');
    // a second version made current retires the first; counts stay per version
    const c2 = await owner.call('POST', '/app-releases', { version: '1.1.0', notes: 'Second (test).', file_url: 'https://downloads.example/aipolicy-1.1.0.zip' });
    expect((await owner.raw('POST', `/app-releases/${c1.body.id}/file`, zip, 'application/octet-stream')).status).toBe(409);   // a published file is never replaced
    expect((await owner.call('POST', `/app-releases/${c2.body.id}/publish`)).status).toBe(200);
    const list = (await owner.call('GET', '/app-releases')).body.items;
    expect(list.find((x: any) => x.version === '1.0.0')).toMatchObject({ status: 'retired', downloads: 2 });
    expect(list.find((x: any) => x.version === '1.1.0')).toMatchObject({ status: 'current', downloads: 0 });
    const redirect = await ctx.app.request('/v1/app/download');
    expect(redirect.status).toBe(302);
    expect(redirect.headers.get('location')).toBe('https://downloads.example/aipolicy-1.1.0.zip');
    expect((await owner.call('POST', `/app-releases/${c2.body.id}/retire`)).status).toBe(200);
    expect((await ctx.app.request('/v1/app/latest')).status).toBe(404);
    expect((await ctx.db.query(`SELECT 1 FROM admin_audit WHERE action LIKE '%aipolicy app version%'`)).rows.length).toBeGreaterThanOrEqual(5);
  });
});
