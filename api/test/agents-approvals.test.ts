// aipolicy 2.0 Phase 4, WP4.4 (docs/AGENTS-AND-APPROVALS.md): the AI Agent Management centre and the Update Approval
// Centre. Both engines (PGlite here; real PostgreSQL with npm run test:pg). No provider is contacted and AI stays paused
// in every test except one throw-away database where the gate itself is tested (no AI call is made there either).
//   * agents: who can see and change; switching an agent on is refused while the global AI switch is off; switching on
//     and model changes are Super Administrator only, after the cost estimate; only priced, confirmed models;
//   * approvals: who can see and decide; a batch is a loop over each queue's own per-item route with the person's own
//     session (its checks and permissions apply: refusals are reported per item), with a reason, recorded append-only.
import crypto from 'node:crypto';
import { describe, it, expect, beforeEach } from 'vitest';
import { setup } from './helpers.js';
import { hmac } from '../src/crypto.js';
import { ENFORCEMENT } from '../src/modules/datasets/enforcement/index.js';
import { createRecord, submitRecord, type Actor } from '../src/modules/observatory/store.js';
import { addHold } from '../src/modules/publishing/holds.js';
import { readAiControl, writeAiControl, clearAiControlCache } from '../src/ai/control.js';
import { clearAiTaskCache } from '../src/ai/tasks.js';
import { clearBudgetCache } from '../src/ai/budget.js';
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
  title: 'Sample authority — Sample company (approval centre test)', country: 'FR', action_type: 'regulatory', procedural_status: 'final_decision', finding: 'violation',
  authority_name: 'Sample authority', respondent_name: 'Sample company', alleged_violation: 'Automated decisions without human review (sample).', decided_on: '2026-05-04',
  status_as_of: '2026-06-01', outcome: 'Order to comply (sample).', appeal_status: 'none_known', final_status: 'final', official_decision_url: 'https://authority.example/decisions/1',
  summary: 'A sample decision used to test the Update Approval Centre: batch decisions through each database\'s own approval route.',
};
const SOURCES = [{ url: 'https://authority.example/decisions/1', title: 'Decision 1 (sample)', publisher: 'Sample authority', source_type: 'official_decision', role: 'official_decision', ok: true }];
const paused = async (db: Ctx['db']) => (await readAiControl(db, true, true)).paused;
/** A test-only model with a confirmed test price (US$1 per million tokens in and out). Not a real price. */
const testModel = (db: Ctx['db']) => db.query(`INSERT INTO ai_models (model, provider, input_usd_per_mtok, output_usd_per_mtok, capabilities, available, status, price_confirmed)
  VALUES ('test-model-wp44','openai',1,1,'{text,json}',true,'active',true) ON CONFLICT (model) DO NOTHING`);

beforeEach(() => { clearAiControlCache(); clearAiTaskCache(); clearBudgetCache(); });

describe('AI Agent Management centre', () => {
  it('lists every registered agent with mode, status, model, prompt version, cost and purpose; administrators only', async () => {
    const ctx = await setup();
    const owner = await person(ctx, 'super_admin', 'Test Owner'), admin = await person(ctx, 'admin');
    const r = await owner.call('GET', '/agents');
    expect(r.status).toBe(200);
    expect(r.body.ai.paused).toBe(true);
    const by = Object.fromEntries(r.body.agents.map((a: any) => [a.task, a]));
    const registered = (await ctx.db.query<{ task: string }>(`SELECT task FROM ai_tasks`)).rows.map((x) => x.task);
    expect(Object.keys(by).sort()).toEqual(registered.sort());
    expect(by['analysis.summary']).toMatchObject({ mode: 'B', enabled: false, status: 'off', schedule: expect.stringMatching(/monthly cycle/) });
    expect(by['observatories.ai_risk.summary']).toMatchObject({ mode: 'B', enabled: false, purpose: expect.stringMatching(/Draft for a person/) });
    expect(by['news.write'].prompt).toMatchObject({ name: 'news-writer', version: expect.any(String) });
    // Routine tasks use the cheapest Claude model by routing; no model is assigned by name.
    expect(by['news.write'].model).toMatchObject({ model: 'claude-haiku-5-5', source: 'routing' });
    expect(by['news.write'].cost).toMatchObject({ monthUsd: 0, share: { key: 'dailyNews' } });
    expect(r.body.can).toEqual({ manage: true, switch_off: true });
    expect((await admin.call('GET', '/agents')).body.can).toEqual({ manage: false, switch_off: true });
    const d = await admin.call('GET', '/agents/news.write');
    expect(d.status).toBe(200);
    expect(d.body.estimate).toMatchObject({ priced: false, model: 'claude-haiku-5-5' });   // no confirmed Claude price: no estimate from a guess
    for (const role of ['editor', 'analyst', 'finance_admin', 'reviewer', 'researcher', 'advisor']) expect((await (await person(ctx, role)).call('GET', '/agents')).status).toBe(403);
    expect((await owner.call('GET', '/agents/no.such.task')).status).toBe(404);
  });

  it('switching an agent on is refused while the global AI switch is off, for everybody; nothing is switched on', async () => {
    const ctx = await setup();
    const owner = await person(ctx, 'super_admin', 'Test Owner'), admin = await person(ctx, 'admin');
    expect(await paused(ctx.db)).toBe(true);
    const r = await owner.call('PUT', '/agents/analysis.summary', { enabled: true, reason: 'Trying to switch on (test)', confirm: true });
    expect(r.status).toBe(409);
    expect(r.body.error).toBe('ai_paused');
    // an Administrator is refused before that: switching on is the Super Administrator's
    const a = await admin.call('PUT', '/agents/analysis.summary', { enabled: true, reason: 'Trying to switch on (test)', confirm: true });
    expect([a.status, a.body.capability]).toEqual([403, 'ai:switch_on']);
    expect((await ctx.db.query<any>(`SELECT enabled FROM ai_tasks WHERE task = 'analysis.summary'`)).rows[0].enabled).toBe(false);
    expect(await paused(ctx.db)).toBe(true);                      // the page never switches AI on
    expect((await ctx.db.query(`SELECT 1 FROM ai_task_history WHERE changed_by IN ('Test Owner','Test admin')`)).rows).toHaveLength(0);
  });

  it('switching off: every Administrator, with a reason and a history row; editors cannot', async () => {
    const ctx = await setup();
    const admin = await person(ctx, 'admin', 'Test Admin'), editor = await person(ctx, 'editor');
    expect((await admin.call('PUT', '/agents/news.write', { enabled: false })).status).toBe(400);   // a reason is required
    const r = await admin.call('PUT', '/agents/news.write', { enabled: false, reason: 'Stop drafting for now (test)' });
    expect(r.status).toBe(200);
    expect(r.body.enabled).toBe(false);
    expect((await ctx.db.query<any>(`SELECT reason, changed_by FROM ai_task_history WHERE task = 'news.write' ORDER BY id DESC LIMIT 1`)).rows[0]).toEqual({ reason: 'Stop drafting for now (test)', changed_by: 'Test Admin' });
    expect((await ctx.db.query(`SELECT 1 FROM admin_audit WHERE action = 'switched off an AI agent (Agent Management centre)'`)).rows).toHaveLength(1);
    expect((await editor.call('PUT', '/agents/news.write', { enabled: false, reason: 'not mine (test)' })).status).toBe(403);
  });

  it('a model change is Super Administrator only, needs a priced model, and is saved only after the cost estimate is confirmed', async () => {
    const ctx = await setup();
    const owner = await person(ctx, 'super_admin', 'Test Owner'), admin = await person(ctx, 'admin');
    await testModel(ctx.db);
    const a = await admin.call('PUT', '/agents/intel.extract', { model: 'test-model-wp44', reason: 'Cheaper model (test)', confirm: true });
    expect([a.status, a.body.capability]).toEqual([403, 'ai:switch_on']);
    // a model whose price is not confirmed is refused (the gateway's own rule): the Claude prices are not entered yet
    expect((await owner.call('PUT', '/agents/intel.extract', { model: 'claude-sonnet-5-5', reason: 'Complex (test)', confirm: true })).body.error).toBe('unpriced');
    // first call: the estimate, nothing saved
    const e = await owner.call('PUT', '/agents/intel.extract', { model: 'test-model-wp44', reason: 'Cheaper model (test)' });
    expect(e.status).toBe(409);
    expect(e.body.error).toBe('confirm_estimate');
    // assumption without history: 4000 input + 1500 output tokens × US$1/M = US$0.0055 per run, 20 runs a month (Mode B)
    expect(e.body.estimate).toMatchObject({ model: 'test-model-wp44', priced: true, perRunUsd: 0.0055, runsPerMonth: 20, monthlyUsd: 0.11, basis: { tokens: 'assumption', runs: 'assumption' } });
    expect((await ctx.db.query<any>(`SELECT model FROM ai_tasks WHERE task = 'intel.extract'`)).rows[0].model).toBeNull();
    const ok = await owner.call('PUT', '/agents/intel.extract', { model: 'test-model-wp44', reason: 'Cheaper model (test)', confirm: true });
    expect(ok.status).toBe(200);
    expect((await ctx.db.query<any>(`SELECT model FROM ai_tasks WHERE task = 'intel.extract'`)).rows[0].model).toBe('test-model-wp44');
    expect((await ctx.db.query<any>(`SELECT next FROM ai_task_history WHERE task = 'intel.extract' ORDER BY id DESC LIMIT 1`)).rows[0].next).toMatchObject({ model: 'test-model-wp44' });
    // the model change switched nothing on
    expect((await ctx.db.query<any>(`SELECT enabled FROM ai_tasks WHERE task = 'intel.extract'`)).rows[0].enabled).toBe(true);
    expect(await paused(ctx.db)).toBe(true);
  });

  it('gate when AI is on (throw-away database only): switching on needs the estimate, and an agent whose estimate exceeds the budget is refused', async () => {
    const ctx = await setup();
    const owner = await person(ctx, 'super_admin', 'Test Owner');
    await testModel(ctx.db);
    // Inside this throw-away database only, to test the gate itself. No AI call is made by these requests.
    await writeAiControl(ctx.db, { paused: false, dailyUsd: null, monthlyUsd: 40 }, 'test');
    clearAiControlCache();
    await ctx.db.query(`UPDATE ai_tasks SET model = 'test-model-wp44' WHERE task = 'analysis.summary'`);
    clearAiTaskCache();
    const e = await owner.call('PUT', '/agents/analysis.summary', { enabled: true, reason: 'Start the summary (test)' });
    expect([e.status, e.body.error]).toEqual([409, 'confirm_estimate']);
    expect(e.body.estimate.withinBudget).toBe(true);
    const ok = await owner.call('PUT', '/agents/analysis.summary', { enabled: true, reason: 'Start the summary (test)', confirm: true });
    expect([ok.status, ok.body.enabled]).toEqual([200, true]);
    // a very expensive model: the estimate is above what is left of the monthly-cycle share → refused
    await ctx.db.query(`UPDATE ai_models SET input_usd_per_mtok = 100000, output_usd_per_mtok = 100000 WHERE model = 'test-model-wp44'`);
    await ctx.db.query(`UPDATE ai_tasks SET model = 'test-model-wp44' WHERE task = 'observatories.ai_risk.summary'`);
    clearAiTaskCache();
    const big = await owner.call('PUT', '/agents/observatories.ai_risk.summary', { enabled: true, reason: 'Too expensive (test)', confirm: true });
    expect([big.status, big.body.error]).toEqual([409, 'over_budget']);
    expect((await ctx.db.query<any>(`SELECT enabled FROM ai_tasks WHERE task = 'observatories.ai_risk.summary'`)).rows[0].enabled).toBe(false);
  });
});

describe('Update Approval Centre', () => {
  async function scene(ctx: Ctx, editorId: string) {
    const run = (await ctx.db.query<{ id: number }>(`INSERT INTO mu_runs (status, requested_by, requested_at, started_at, ai_paused) VALUES ('running','Test Owner', now() - interval '1 minute', now(), true) RETURNING id::int AS id`)).rows[0]!.id;
    const inRun = <T>(fn: () => Promise<T>) => withJobStamp({ id: 1, type: 'enforcement_collect_source', payload: { monthly_update: run } }, fn);   // run stamp (migration 358)
    const u1 = await inRun(() => createRecord(ctx.db, ENFORCEMENT, { key: 'test:ua-u1', fields: { ...FIELDS, title: 'Update item one (sample)' }, sources: SOURCES }, SYSTEM));
    const u2 = await inRun(() => createRecord(ctx.db, ENFORCEMENT, { key: 'test:ua-u2', fields: { ...FIELDS, title: 'Update item two (sample)' }, sources: SOURCES }, SYSTEM));
    await ctx.db.query(`UPDATE mu_runs SET status = 'completed', finished_at = now() WHERE id = $1`, [run]);
    const rv = await createRecord(ctx.db, ENFORCEMENT, { key: 'test:ua-rv', fields: { ...FIELDS, title: 'Record sent to review (sample)' }, sources: SOURCES }, SYSTEM);
    await submitRecord(ctx.db, ENFORCEMENT, rv.id, { name: 'Test Editor', kind: 'person', staffId: editorId });
    const h = await createRecord(ctx.db, ENFORCEMENT, { key: 'test:ua-h', fields: { ...FIELDS, title: 'Held record (sample)' }, sources: SOURCES }, SYSTEM);
    await ctx.db.query(`UPDATE obs_records SET created_at = now() - interval '20 days' WHERE id = ANY($1::text[])`, [[rv.id, h.id]]);
    await addHold(ctx.db, { subject_type: 'obs_records', subject_id: h.id, dataset: 'enforcement', title: 'held', check_name: 'independent source check (test)', checked_on: '2026-11-24',
      verdict: 'hold', reason: 'source unreachable (sample)', checked_urls: [], fixes: {}, evidence: null });
    const hold = (await ctx.db.query<{ id: number }>(`SELECT id::int AS id FROM pub_holds WHERE subject_id = $1`, [h.id])).rows[0]!.id;
    const op = (await ctx.db.query<{ id: number }>(`INSERT INTO ai_operations (task, dataset, subject_type, subject_id, output) VALUES ('intel.extract','law-and-standards','intel_proposals','1','{"sample":true}') RETURNING id::int AS id`)).rows[0]!.id;
    return { run, u1, u2, rv, h, hold, op };
  }
  const holdId = (hold: number) => String(hold);

  it('one place: every queue, grouped by cycle and by database, with counts and ages; filtered to the person\'s role', async () => {
    const ctx = await setup();
    const owner = await person(ctx, 'super_admin', 'Test Owner'), editor = await person(ctx, 'editor', 'Test Editor'), reviewer = await person(ctx, 'reviewer'), advisor = await person(ctx, 'advisor');
    const s = await scene(ctx, editor.id);
    const r = await owner.call('GET', '/update-approvals');
    expect(r.status).toBe(200);
    const items = r.body.items as any[];
    const find = (source: string, id: string) => items.find((i) => i.source === source && i.id === id);
    expect(find('database', s.u1.id)).toMatchObject({ database: 'enforcement', kind: 'update', run_id: s.run, batch: { approve: true, reject: true } });
    expect(find('database', s.rv.id)).toMatchObject({ kind: 'review', run_id: null, age_days: 20 });
    expect(find('held', holdId(s.hold))).toMatchObject({ database: 'enforcement', batch: { approve: false, reject: true } });
    expect(find('cycle', 'enforcement')).toMatchObject({ run_id: s.run, batch: { approve: true, reject: true } });
    expect(find('ai_output', String(s.op))).toMatchObject({ batch: { approve: true, reject: true } });
    const cyc = r.body.groups.byCycle.find((g: any) => g.key === `run:${s.run}`);
    expect(cyc.count).toBe(3);                                 // two update items + the owner's database decision
    expect(cyc.label).toMatch(new RegExp(`Monthly update #${s.run}`));
    expect(r.body.groups.byDatabase.find((g: any) => g.key === 'enforcement')).toMatchObject({ count: 5, oldest_days: 20 });
    expect(r.body.observatories.length).toBe(6);              // the six observatories, each pointing to its own database
    expect(r.body.totals.older_than_14_days).toBe(2);

    // an editor: the database items, but not the owner's decisions (update items) nor the cycle nor AI outputs
    const e = await editor.call('GET', '/update-approvals');
    expect(e.body.items.find((i: any) => i.id === s.u1.id).batch.approve).toBe(false);
    expect(e.body.items.some((i: any) => i.source === 'cycle' || i.source === 'ai_output')).toBe(false);
    expect(e.body.sources.find((x: any) => x.key === 'cycle').status).toBe('not_in_your_role');
    // the read-only reviewer sees but cannot decide; an advisor sees no database at all
    const rv = await reviewer.call('GET', '/update-approvals');
    expect(rv.status).toBe(200);
    expect(rv.body.can.decide).toBe(false);
    expect(rv.body.items.every((i: any) => !i.batch.approve && !i.batch.reject)).toBe(true);
    expect((await reviewer.call('POST', '/update-approvals/batch', { decision: 'reject', reason: 'not allowed (test)', items: [{ source: 'database', database: 'enforcement', id: s.rv.id, kind: 'review' }] })).status).toBe(403);
    expect((await advisor.call('GET', '/update-approvals')).body.items).toEqual([]);
  });

  it('a batch loops over each queue\'s own per-item route with the person\'s session: its checks and permissions apply, refusals are reported per item', async () => {
    const ctx = await setup();
    const owner = await person(ctx, 'super_admin', 'Test Owner'), editor = await person(ctx, 'editor', 'Test Editor');
    const s = await scene(ctx, editor.id);
    // a reason is required
    expect((await editor.call('POST', '/update-approvals/batch', { decision: 'approve', items: [{ source: 'database', database: 'enforcement', id: s.rv.id, kind: 'review' }] })).status).toBe(400);
    const b = await editor.call('POST', '/update-approvals/batch', { decision: 'approve', reason: 'Checked against the decision (test)', items: [
      { source: 'database', database: 'enforcement', id: s.u1.id, kind: 'update', run_id: s.run },     // the owner's decision: refused by the database's own rule
      { source: 'database', database: 'enforcement', id: s.rv.id, kind: 'review' },                    // published through the database's own path
      { source: 'ai_output', id: String(s.op) },                                                       // not the editor's area: refused by that route's capability
      { source: 'held', database: 'enforcement', id: holdId(s.hold) },                                 // approval of a held record: its own screen
      { source: 'newsletter', id: '00000000-0000-4000-8000-000000000000' },                            // never batched
    ] });
    expect(b.status).toBe(200);
    const by = Object.fromEntries(b.body.results.map((x: any) => [`${x.source}:${x.id}`, x]));
    expect(by[`database:${s.u1.id}`]).toMatchObject({ outcome: 'refused', route: '/workspaces/enforcement/approvals/decide', message: expect.stringMatching(/Only the owner/) });
    expect(by[`database:${s.rv.id}`]).toMatchObject({ outcome: 'done', route: '/workspaces/enforcement/approvals/decide' });
    expect(by[`ai_output:${s.op}`]).toMatchObject({ outcome: 'refused', status: 403 });
    expect(by[`held:${s.hold}`]).toMatchObject({ outcome: 'not_batchable', route: null });
    expect(by['newsletter:00000000-0000-4000-8000-000000000000'].outcome).toBe('not_batchable');
    expect([b.body.done, b.body.refused]).toEqual([1, 4]);
    expect((await ctx.db.query<any>(`SELECT state, approved_by FROM obs_records WHERE id = $1`, [s.rv.id])).rows[0]).toMatchObject({ state: 'published', approved_by: 'Test Editor' });
    expect((await ctx.db.query<any>(`SELECT state FROM obs_records WHERE id = $1`, [s.u1.id])).rows[0].state).not.toBe('published');
    expect((await ctx.db.query<any>(`SELECT state FROM ai_operations WHERE id = $1`, [s.op])).rows[0].state).toBe('suggested');
    // the per-item route wrote its own activity-log line; the batch is recorded (append-only)
    expect((await ctx.db.query(`SELECT 1 FROM admin_audit WHERE action = 'approved items in the Approvals list (enforcement)' AND actor_name = 'Test Editor'`)).rows.length).toBeGreaterThanOrEqual(1);
    const batch = (await ctx.db.query<any>(`SELECT decision, reason, decided_by, items, done, refused FROM ua_batches WHERE id = $1`, [b.body.batch])).rows[0];
    expect(batch).toEqual({ decision: 'approve', reason: 'Checked against the decision (test)', decided_by: 'Test Editor', items: 5, done: 1, refused: 4 });
    expect((await ctx.db.query(`SELECT 1 FROM ua_batch_items WHERE batch_id = $1`, [b.body.batch])).rows).toHaveLength(5);
    await expect(ctx.db.query(`UPDATE ua_batches SET reason = 'changed' WHERE id = $1`, [b.body.batch])).rejects.toThrow(/ua_append_only/);
    await expect(ctx.db.query(`DELETE FROM ua_batch_items WHERE batch_id = $1`, [b.body.batch])).rejects.toThrow(/ua_append_only/);

    // the owner: update items, the held record (reject), the AI output and the cycle decision, each through its own route
    const o = await owner.call('POST', '/update-approvals/batch', { decision: 'reject', reason: 'Not about AI (test)', items: [
      { source: 'database', database: 'enforcement', id: s.u2.id, kind: 'update', run_id: s.run },
      { source: 'held', database: 'enforcement', id: holdId(s.hold) },
      { source: 'ai_output', id: String(s.op) },
    ] });
    expect([o.body.done, o.body.refused]).toEqual([3, 0]);
    expect((await ctx.db.query<any>(`SELECT state FROM obs_records WHERE id = $1`, [s.u2.id])).rows[0].state).toBe('rejected');
    expect((await ctx.db.query<any>(`SELECT state FROM pub_holds WHERE id = $1`, [Number(holdId(s.hold))])).rows[0].state).toBe('rejected');
    expect((await ctx.db.query<any>(`SELECT state, decided_by, decision_note FROM ai_operations WHERE id = $1`, [s.op])).rows[0]).toEqual({ state: 'rejected', decided_by: 'Test Owner', decision_note: 'Not about AI (test)' });
    const c = await owner.call('POST', '/update-approvals/batch', { decision: 'approve', reason: 'Owner approves the run for this database (test)', items: [{ source: 'cycle', database: 'enforcement', id: 'enforcement', run_id: s.run }] });
    expect(c.body.results[0]).toMatchObject({ outcome: 'done', route: `/monthly-update/runs/${s.run}/approvals/enforcement` });
    expect((await ctx.db.query<any>(`SELECT decision, staff_name FROM mu_dataset_approvals WHERE run_id = $1 AND dataset = 'enforcement'`, [s.run])).rows[0]).toMatchObject({ decision: 'approved', staff_name: 'Test Owner' });
    // the editor cannot take the owner's cycle decision: refused by that route
    const run2 = (await ctx.db.query<{ id: number }>(`INSERT INTO mu_runs (status, requested_by, requested_at, started_at, finished_at, ai_paused) VALUES ('completed','Test Owner', now(), now(), now(), true) RETURNING id::int AS id`)).rows[0]!.id;
    const ec = await editor.call('POST', '/update-approvals/batch', { decision: 'approve', reason: 'not mine (test)', items: [{ source: 'cycle', database: 'enforcement', id: 'enforcement', run_id: run2 }] });
    expect(ec.body.results[0]).toMatchObject({ outcome: 'refused', status: 403 });
    expect((await ctx.db.query(`SELECT 1 FROM mu_dataset_approvals WHERE run_id = $1`, [run2])).rows).toHaveLength(0);
    // the batches list: the owner (activity log) sees all, the editor only their own
    expect((await owner.call('GET', '/update-approvals/batches')).body.items.length).toBe(4);
    expect((await editor.call('GET', '/update-approvals/batches')).body.items.every((x: any) => x.decided_by === 'Test Editor')).toBe(true);
  });
});
