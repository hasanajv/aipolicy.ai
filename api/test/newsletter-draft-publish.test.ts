// aipolicy Monthly: drafted automatically, published only by the owner (owner decision of 25 Nov 2026: "newsletter can be
// produced automatically after the dataset updates, but I need to be able to read and edit and then publish it from
// admin"; migration 265; docs/AIPOLICY-MONTHLY.md §0.5). Both engines. The draft waits until the owner has decided the
// databases of the run; it is then drafted from published records and news only (no AI). Nothing is ever sent by itself,
// however long it waits: the owner reads it, edits it, approves one exact version and sends it from the admin.
import crypto from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { hmac } from '../src/crypto.js';
import { fakeAi } from '../src/ai/llm.js';
import { weeklyTick } from '../src/weekly/run.js';
import { ENFORCEMENT } from '../src/modules/datasets/enforcement/index.js';
import { createRecord, type Actor } from '../src/modules/observatory/store.js';
import { withJobStamp } from '../src/modules/jobs/context.js';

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
  // the run's collector job created it: the item carries the run stamp (migration 358), which is what the approval finds it by
  await withJobStamp({ id: 1, type: 'enforcement_collect_source', payload: { monthly_update: run } }, () =>
    createRecord(ctx.db, ENFORCEMENT, { key: 'test:auto-item', fields: { title: 'Enforcement item of the run (auto, sample)', country: 'FR' }, sources: [] }, SYSTEM));
  await ctx.db.query(`UPDATE mu_runs SET status = 'completed', finished_at = now() WHERE id = $1`, [run]);
  return run;
}
/** A finished run with nothing to decide, and the two ticks that draft its edition. */
async function drafted(ctx: Ctx, mail: (m: any) => Promise<void>) {
  await ctx.db.query(`INSERT INTO mu_runs (status, requested_by, requested_at, started_at, finished_at, ai_paused) VALUES ('completed','Test Owner', now() - interval '2 minutes', now() - interval '2 minutes', now(), true)`);
  await weeklyTick(ctx.db, noAi, mail, ctx.cfg);
  await weeklyTick(ctx.db, noAi, mail, ctx.cfg);
  return (await ctx.db.query<any>(`SELECT id FROM newsletter_editions`)).rows[0].id as string;
}
const later = (h: number) => new Date(Date.now() + h * 3_600_000);
const toReaders = (sent: any[]) => sent.filter((m) => m.to === 'reader@example.org' || m.to === 'pending@example.org');

describe('aipolicy Monthly: drafted automatically, published by the owner', () => {
  it('drafts only after the owner decided every database of the run, from published records and news only, and tells the owner', async () => {
    const ctx = await setup({ SMTP_URL: 'smtp://mail.example' }, { ai: noAi });
    const sent: any[] = [];
    const mail = async (m: any) => { sent.push(m); };
    await seed(ctx);
    const o = await owner(ctx);
    const run = await runWithItem(ctx, o.id);
    // the run waits for the owner's decision: no draft yet; the newsletter page and Today say what it waits for
    const t1 = await weeklyTick(ctx.db, noAi, mail, ctx.cfg);
    expect(t1.autoDraft).toMatchObject({ run, waiting_for_approvals: true });
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM newsletter_editions`)).rows[0].n).toBe(0);
    const ov1 = (await o.call('GET', '/newsletter/overview')).body;
    expect(ov1.draftReady).toBeNull();
    expect(ov1.waitingForApprovals).toEqual([{ run_id: run, link: `#/monthly-update/${run}` }]);
    const today1 = (await o.call('GET', '/dashboard/today')).body;
    expect(today1.needs.some((x: any) => x.key === 'newsletter_draft')).toBe(false);
    expect(today1.scheduled.find((x: any) => /next edition/.test(x.label)).link).toBe(`#/monthly-update/${run}`);
    // the owner decides (declines: nothing published), the draft follows
    expect((await o.call('POST', `/monthly-update/runs/${run}/approvals/enforcement`, { decision: 'decline' })).status).toBe(200);
    const t2 = await weeklyTick(ctx.db, noAi, mail, ctx.cfg);
    expect(t2.autoDraft).toMatchObject({ run, outcome: 'drafted' });
    const ed = (await ctx.db.query<any>(`SELECT * FROM newsletter_editions`)).rows[0];
    expect(ed.status).toBe('awaiting_approval');
    expect(ed.approved_by).toBeNull();
    const v = (await ctx.db.query<any>(`SELECT content FROM newsletter_versions WHERE edition_id = $1 AND version = 1`, [ed.id])).rows[0].content;
    const text = JSON.stringify(v);
    expect(v.drafting).toBe('template');
    expect(text).toContain('Published case of the month (auto)');
    expect(text).toContain('Regulator publishes AI guidance (auto)');
    for (const hidden of ['Case still in review (auto)', 'Unpublished draft article (auto)', 'Draft dek.', 'Enforcement item of the run']) expect(text).not.toContain(hidden);
    // the owner is told: Today ("draft ready — read, edit and publish", linking to the edition) and the newsletter page
    const need = (await o.call('GET', '/dashboard/today')).body.needs.find((x: any) => x.key === 'newsletter_draft');
    expect(need).toMatchObject({ label: 'aipolicy Monthly draft ready — read, edit and publish', link: `#/newsletter/${ed.id}`, urgent: true });
    expect((await o.call('GET', '/newsletter/overview')).body.draftReady).toMatchObject({ edition_id: ed.id, state: 'ready', run_id: run, version: 1, link: `#/newsletter/${ed.id}` });
    // nothing was sent to anyone outside the team (the admins' "draft ready" notice only)
    expect(toReaders(sent)).toEqual([]);
  });

  it('never sends by itself, however long the draft waits; there is no automatic-send setting or table', async () => {
    const ctx = await setup({ SMTP_URL: 'smtp://mail.example' }, { ai: noAi });
    const sent: any[] = [];
    const mail = async (m: any) => { sent.push(m); };
    await seed(ctx);
    const o = await owner(ctx);
    const id = await drafted(ctx, mail);
    for (const h of [24, 48, 49, 80, 24 * 30, 24 * 365]) await weeklyTick(ctx.db, noAi, mail, ctx.cfg, later(h));
    expect(toReaders(sent)).toEqual([]);
    const ed = (await ctx.db.query<any>(`SELECT status, approved_by, approved_version, recipients FROM newsletter_editions WHERE id = $1`, [id])).rows[0];
    expect(ed).toMatchObject({ status: 'awaiting_approval', approved_by: null, approved_version: null, recipients: 0 });
    expect((await ctx.db.query<any>(`SELECT to_regclass('newsletter_auto_sends') AS t`)).rows[0].t).toBeNull();
    // the settings have no automatic sending; a stray "autoSend" is ignored, not stored
    const sch = (await o.call('GET', '/newsletter/settings')).body.settings.schedule;
    for (const k of ['autoSend', 'reviewHours', 'sendDay']) expect(sch).not.toHaveProperty(k);
    expect((await o.call('PUT', '/newsletter/settings/schedule', { ...sch, autoSend: true, reviewHours: 1 })).status).toBe(200);
    const stored = (await ctx.db.query<any>(`SELECT value FROM settings WHERE key = 'newsletter.schedule'`)).rows[0].value;
    expect(stored).not.toHaveProperty('autoSend');
    expect((await o.call('GET', '/newsletter/automation')).status).toBe(404);
    expect((await o.call('POST', `/newsletter/editions/${id}/auto-send/pause`)).status).toBe(404);
    await weeklyTick(ctx.db, noAi, mail, ctx.cfg, later(24 * 400));
    expect(toReaders(sent)).toEqual([]);
  });

  it('read, edit, publish: the owner edits, approves the exact version and sends it; it goes to confirmed subscribers with the original footer', async () => {
    const ctx = await setup({ SMTP_URL: 'smtp://mail.example' }, { ai: noAi });
    const sent: any[] = [];
    const mail = async (m: any) => { sent.push(m); };
    await seed(ctx);
    const o = await owner(ctx);
    const id = await drafted(ctx, mail);
    // read
    const d = (await o.call('GET', `/newsletter/editions/${id}`)).body;
    expect(d.recipients).toMatchObject({ confirmed: 1 });
    expect(d).not.toHaveProperty('autoSend');
    expect((await o.call('GET', `/newsletter/editions/${id}/preview/text`)).status).toBe(200);
    // edit: a new version, still waiting for the owner
    const edit = await o.call('PUT', `/newsletter/editions/${id}/content`, { content: { ...d.content, headline: 'Edited by the owner: November 2026' }, note: 'Headline' });
    expect(edit.status).toBe(200);
    expect(edit.body.version).toBe(2);
    // approving an older version is refused; the exact current version is approved
    expect((await o.call('POST', `/newsletter/editions/${id}/approve`, { version: 1 })).status).toBe(409);
    expect((await o.call('POST', `/newsletter/editions/${id}/approve`, { version: 2 })).status).toBe(200);
    await weeklyTick(ctx.db, noAi, mail, ctx.cfg, later(24 * 30));
    expect(toReaders(sent)).toEqual([]);   // approved is not sent: only the owner's send is
    // publish: send now
    expect((await o.call('POST', `/newsletter/editions/${id}/schedule`, { now: true, segment: 'all' })).status).toBe(200);
    await weeklyTick(ctx.db, noAi, mail, ctx.cfg);
    expect(toReaders(sent).map((m) => m.to)).toEqual(['reader@example.org']);
    const after = (await ctx.db.query<any>(`SELECT status, approved_by, approved_version, recipients FROM newsletter_editions WHERE id = $1`, [id])).rows[0];
    expect(after).toMatchObject({ status: 'distributed', approved_by: 'Test Owner', approved_version: 2, recipients: 1 });
    const m = toReaders(sent)[0];
    expect(m.text).toContain('Edited by the owner: November 2026');
    expect(m.text).toContain('read and approved by an editor before it is sent');
    expect(m.text).not.toContain('sent automatically');
    // once sent, it is no longer "ready" on Today or the newsletter page
    expect((await o.call('GET', '/dashboard/today')).body.needs.some((x: any) => x.key === 'newsletter_draft')).toBe(false);
    expect((await o.call('GET', '/newsletter/overview')).body.draftReady).toBeNull();
  });

  it('nothing unpublished goes out: a record taken off the site after approval stops the send', async () => {
    const ctx = await setup({ SMTP_URL: 'smtp://mail.example' }, { ai: noAi });
    const sent: any[] = [];
    const mail = async (m: any) => { sent.push(m); };
    await seed(ctx);
    const o = await owner(ctx);
    const id = await drafted(ctx, mail);
    const v = (await o.call('GET', `/newsletter/editions/${id}`)).body.version.version;
    expect((await o.call('POST', `/newsletter/editions/${id}/approve`, { version: v })).status).toBe(200);
    await ctx.db.query(`UPDATE im_cases SET state = 'unpublished' WHERE id = 'IM-A50001'`);
    expect((await o.call('POST', `/newsletter/editions/${id}/schedule`, { now: true, segment: 'all' })).status).toBe(200);
    await weeklyTick(ctx.db, noAi, mail, ctx.cfg).catch(() => null);
    expect(toReaders(sent)).toEqual([]);
    const ed = (await ctx.db.query<any>(`SELECT status, block_reason FROM newsletter_editions WHERE id = $1`, [id])).rows[0];
    expect(ed.status).toBe('blocked');
    expect(ed.block_reason).toMatch(/no longer public/);
    expect((await o.call('GET', '/dashboard/today')).body.needs.find((x: any) => x.key === 'newsletter_draft')).toMatchObject({ label: 'aipolicy Monthly draft needs attention — open it' });
  });
});
