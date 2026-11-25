// aipolicy Monthly, 100% automated (owner decision of 25 Nov 2026; migration 265; docs/AIPOLICY-MONTHLY.md §0.5). Both
// engines. The draft waits until the owner has decided the databases of the run; it is then drafted from published
// records and news only (no AI), and sent by itself after the review window at the send time — unless paused or
// cancelled; never without an e-mail service (held, with the owner's notice); never with an unpublished item.
import crypto from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { hmac } from '../src/crypto.js';
import { fakeAi } from '../src/ai/llm.js';
import { weeklyTick } from '../src/weekly/run.js';
import { dueAt, AUTO_APPROVER } from '../src/weekly/auto-send.js';
import { ENFORCEMENT } from '../src/modules/datasets/enforcement/index.js';
import { createRecord, type Actor } from '../src/modules/observatory/store.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const noAi = fakeAi((task) => { throw new Error(`no AI call expected (${task})`); });
const SYSTEM: Actor = { name: 'test collector', kind: 'system' };
async function owner(ctx: Ctx) {
  const id = (await ctx.db.query<{ id: string }>(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password, totp_enabled) VALUES ($1,'Test Owner','super_admin','x',false,true) RETURNING id`, [`o-${crypto.randomBytes(4).toString('hex')}@staff.test`])).rows[0]!.id;
  const token = crypto.randomBytes(24).toString('base64url');
  await ctx.db.query(`INSERT INTO staff_sessions (token_hash, user_id, stage, expires_at) VALUES ($1,$2,'full', now() + interval '1 hour')`, [hmac(ctx.cfg.hashSecret, `staff-session|${token}`), id]);
  const call = async (method: string, path: string, body?: unknown) => {
    const r = await ctx.app.request('/admin/api' + path, { method, headers: { 'content-type': 'application/json', 'x-admin-request': '1', cookie: `aip_admin=${token}` }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: r.status, body: await r.json().catch(() => null) as any };
  };
  return { id, call };
}
async function seed(ctx: Ctx) {
  const q = (sql: string, p: unknown[] = []) => ctx.db.query(sql, p);
  await q(`INSERT INTO im_cases (id, key, title, summary, country, state, published_at, first_published_at) VALUES
    ('IM-A50001','as1','Published case of the month (auto)','A published summary.','GB','published', now(), now()),
    ('IM-A50002','as2','Case still in review (auto)','Not public.','DE','in_review', NULL, NULL)`);
  await q(`INSERT INTO news_stories (status, slug, headline, dek, body, category, jurisdictions, published_at) VALUES
    ('published','auto-article','Regulator publishes AI guidance (auto)','The approved summary.','Body.','policy','{EU}', now()),
    ('awaiting_verification','auto-draft','Unpublished draft article (auto)','Draft dek.','Draft body.','policy','{EU}', NULL)`);
  await q(`INSERT INTO subscriptions (email, email_hash, status, unsub_token_hash, confirmed_at) VALUES ('reader@example.org','h1','confirmed','t1',now()), ('pending@example.org','h2','pending','t2',null)`);
}
/** A finished run that brought in one enforcement item, waiting for the owner. */
async function runWithItem(ctx: Ctx, ownerId: string) {
  const run = (await ctx.db.query<{ id: number }>(`INSERT INTO mu_runs (status, requested_by, requested_by_id, requested_at, started_at, ai_paused) VALUES ('running','Test Owner',$1, now() - interval '1 minute', now(), true) RETURNING id::int AS id`, [ownerId])).rows[0]!.id;
  await createRecord(ctx.db, ENFORCEMENT, { key: 'test:auto-item', fields: { title: 'Enforcement item of the run (auto, sample)', country: 'FR' }, sources: [] }, SYSTEM);
  await ctx.db.query(`UPDATE mu_runs SET status = 'completed', finished_at = now() WHERE id = $1`, [run]);
  return run;
}
const later = (h: number) => new Date(Date.now() + h * 3_600_000);

describe('aipolicy Monthly: automatic drafting and sending', () => {
  it('drafts only after the owner decided the run\'s databases, then sends by itself after the review window, to confirmed subscribers, published items only', async () => {
    const ctx = await setup({ SMTP_URL: 'smtp://mail.example' }, { ai: noAi });
    const sent: any[] = [];
    const mail = async (m: any) => { sent.push(m); };
    await seed(ctx);
    const o = await owner(ctx);
    const run = await runWithItem(ctx, o.id);
    // the run waits for the owner's decision: no draft yet
    const t1 = await weeklyTick(ctx.db, noAi, mail, ctx.cfg);
    expect(t1.autoDraft).toMatchObject({ run, waiting_for_approvals: true });
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM newsletter_editions`)).rows[0].n).toBe(0);
    expect((await o.call('GET', '/newsletter/automation')).body.waiting_for_approvals).toEqual([{ run_id: run, link: `#/monthly-update/${run}` }]);
    // the owner decides (declines: nothing published), the draft follows
    expect((await o.call('POST', `/monthly-update/runs/${run}/approvals/enforcement`, { decision: 'decline' })).status).toBe(200);
    const t2 = await weeklyTick(ctx.db, noAi, mail, ctx.cfg);
    expect(t2.autoDraft).toMatchObject({ run, outcome: 'drafted' });
    const ed = (await ctx.db.query<any>(`SELECT * FROM newsletter_editions`)).rows[0];
    expect(ed.status).toBe('awaiting_approval');
    const v = (await ctx.db.query<any>(`SELECT content FROM newsletter_versions WHERE edition_id = $1 AND version = 1`, [ed.id])).rows[0].content;
    const text = JSON.stringify(v);
    expect(v.drafting).toBe('template');
    expect(text).toContain('Published case of the month (auto)');
    expect(text).toContain('Regulator publishes AI guidance (auto)');
    for (const hidden of ['Case still in review (auto)', 'Unpublished draft article (auto)', 'Draft dek.', 'Enforcement item of the run']) expect(text).not.toContain(hidden);
    const a = (await o.call('GET', '/newsletter/automation')).body;
    expect(a.settings).toMatchObject({ autoSend: true, reviewHours: 48 });
    expect(a.next).toMatchObject({ edition_id: ed.id, state: 'waiting', run_id: run, auto_send_on: true });
    expect(new Date(a.next.due_at).getTime() - new Date(a.next.drafted_at).getTime()).toBeGreaterThanOrEqual(48 * 3_600_000);
    expect((await o.call('GET', `/newsletter/editions/${ed.id}`)).body.autoSend).toMatchObject({ state: 'waiting' });
    // inside the window: nothing is sent to subscribers
    sent.length = 0;
    await weeklyTick(ctx.db, noAi, mail, ctx.cfg, later(24));
    expect(sent.some((m) => m.to === 'reader@example.org')).toBe(false);
    // after the window, at the send time: approved on the owner's standing decision and sent
    const out = await weeklyTick(ctx.db, noAi, mail, ctx.cfg, later(80));
    expect(out.autoSend).toBeTruthy();
    expect(sent.map((m) => m.to)).toEqual(['reader@example.org']);
    const after = (await ctx.db.query<any>(`SELECT status, approved_by, recipients FROM newsletter_editions WHERE id = $1`, [ed.id])).rows[0];
    expect(after).toMatchObject({ status: 'distributed', approved_by: AUTO_APPROVER, recipients: 1 });
    expect((await ctx.db.query<any>(`SELECT state FROM newsletter_auto_sends WHERE edition_id = $1`, [ed.id])).rows[0].state).toBe('sent');
    // the footer says what happened: sent automatically after a review period, not "approved by an editor"
    expect(sent[0].text).toContain('sent automatically after a review period');
    expect(sent[0].text).not.toContain('read and approved by an editor');
    // the send time: never before the window ends, at sendAt on sendDay
    expect(dueAt('2026-11-25T10:00:00Z', { reviewHours: 48, sendAt: '08:00', sendDay: null }).toISOString()).toBe('2026-11-28T08:00:00.000Z');
    expect(dueAt('2026-11-25T07:00:00Z', { reviewHours: 48, sendAt: '08:00', sendDay: null }).toISOString()).toBe('2026-11-27T08:00:00.000Z');
    expect(dueAt('2026-11-25T10:00:00Z', { reviewHours: 48, sendAt: '09:30', sendDay: 3 }).toISOString()).toBe('2026-12-03T09:30:00.000Z');
  });

  it('pause stops the automatic send; resume sends it; a record unpublished meanwhile holds it back; cancel leaves the manual path', async () => {
    const ctx = await setup({ SMTP_URL: 'smtp://mail.example' }, { ai: noAi });
    const sent: any[] = [];
    const mail = async (m: any) => { sent.push(m); };
    await seed(ctx);
    const o = await owner(ctx);
    await ctx.db.query(`INSERT INTO mu_runs (status, requested_by, requested_at, started_at, finished_at, ai_paused) VALUES ('completed','Test Owner', now() - interval '2 minutes', now() - interval '2 minutes', now(), true)`);
    await weeklyTick(ctx.db, noAi, mail, ctx.cfg);
    await weeklyTick(ctx.db, noAi, mail, ctx.cfg);
    const id = (await ctx.db.query<any>(`SELECT id FROM newsletter_editions`)).rows[0].id;
    expect((await o.call('POST', `/newsletter/editions/${id}/auto-send/pause`, { note: 'I want to read it first' })).body.auto_send).toMatchObject({ state: 'paused' });
    sent.length = 0;
    await weeklyTick(ctx.db, noAi, mail, ctx.cfg, later(80));
    expect(sent.filter((m) => m.to === 'reader@example.org')).toEqual([]);
    expect((await ctx.db.query<any>(`SELECT status FROM newsletter_editions WHERE id = $1`, [id])).rows[0].status).toBe('awaiting_approval');
    // a cited record is taken off the site meanwhile: the public gate holds the edition back, nothing is sent
    await ctx.db.query(`UPDATE im_cases SET state = 'unpublished' WHERE id = 'IM-A50001'`);
    expect((await o.call('POST', `/newsletter/editions/${id}/auto-send/resume`)).body.auto_send).toMatchObject({ state: 'waiting' });
    await weeklyTick(ctx.db, noAi, mail, ctx.cfg, later(80));
    expect(sent.filter((m) => m.to === 'reader@example.org')).toEqual([]);
    const held = (await ctx.db.query<any>(`SELECT state, note FROM newsletter_auto_sends WHERE edition_id = $1`, [id])).rows[0];
    expect(held.state).toBe('held');
    expect(held.note).toMatch(/no longer public/);
    // cancel: never sent automatically; the manual approval of an exact version stays available
    expect((await o.call('POST', `/newsletter/editions/${id}/auto-send/cancel`)).body.auto_send).toMatchObject({ state: 'cancelled' });
    expect((await o.call('POST', `/newsletter/editions/${id}/auto-send/resume`)).status).toBe(409);
    expect((await ctx.db.query(`SELECT 1 FROM admin_audit WHERE action LIKE '%automatic send of aipolicy Monthly%'`)).rows).toHaveLength(3);
  });

  it('never sends without an e-mail service: held, logged, the owner told in the admin', async () => {
    const ctx = await setup({}, { ai: noAi });
    const sent: any[] = [];
    const mail = async (m: any) => { sent.push(m); };
    await seed(ctx);
    const o = await owner(ctx);
    await ctx.db.query(`INSERT INTO mu_runs (status, requested_by, requested_at, started_at, finished_at, ai_paused) VALUES ('completed','Test Owner', now() - interval '2 minutes', now() - interval '2 minutes', now(), true)`);
    await weeklyTick(ctx.db, noAi, mail, ctx.cfg);
    await weeklyTick(ctx.db, noAi, mail, ctx.cfg);
    const id = (await ctx.db.query<any>(`SELECT id FROM newsletter_editions`)).rows[0].id;
    await weeklyTick(ctx.db, noAi, mail, ctx.cfg, later(80));
    expect(sent).toEqual([]);
    expect((await ctx.db.query<any>(`SELECT status FROM newsletter_editions WHERE id = $1`, [id])).rows[0].status).toBe('awaiting_approval');
    const a = (await o.call('GET', '/newsletter/automation')).body;
    expect(a.mail_configured).toBe(false);
    expect(a.next).toMatchObject({ edition_id: id, state: 'held' });
    expect(a.next.note).toMatch(/no e-mail service/);
    expect((await o.call('GET', '/dashboard/today')).body.scheduled.find((x: any) => /automatic send/.test(x.label)).text).toMatch(/no e-mail service/);
    // switched off: the edition waits for a manual approval instead
    expect((await o.call('PUT', '/newsletter/settings/schedule', { ...(await o.call('GET', '/newsletter/settings')).body.settings.schedule, autoSend: false })).status).toBe(200);
    expect((await o.call('GET', '/newsletter/automation')).body.settings.autoSend).toBe(false);
  });
});
