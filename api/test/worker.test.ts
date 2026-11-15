import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { hashSecret } from '../src/crypto.js';
import { fakeAi } from '../src/ai/llm.js';
import { JOBS, runJob, tick } from '../src/worker.js';
import { sendTimeFor } from '../src/admin/briefings.js';

const W = { 'x-admin-request': '1' };
const ai = fakeAi(() => ({ title: 'Quiet week', summary: [{ text: 'No new published items.', cites: [] }], sections: [], watch: [] }));

async function admin(ctx: Awaited<ReturnType<typeof setup>>) {
  await ctx.db.query(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ('boss@x.org','Boss','admin',$1,false)`, [await hashSecret('correct horse battery')]);
  const res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email: 'boss@x.org', password: 'correct horse battery' }) });
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
  return (method: string, path: string, body?: unknown) => ctx.app.request('/admin/api' + path, { method, headers: { 'content-type': 'application/json', cookie, ...W }, body: body === undefined ? undefined : JSON.stringify(body) });
}

describe('worker', () => {
  it('schedules jobs by time of day and weekday', () => {
    const mon = new Date('2026-11-16T06:00:00Z');
    expect(JOBS.briefing!.due(mon, null)).toBe(true);
    expect(JOBS.briefing!.due(new Date('2026-11-16T04:50:00Z'), null)).toBe(false);        // before 05:00
    expect(JOBS.briefing!.due(new Date('2026-11-17T06:00:00Z'), null)).toBe(false);        // Tuesday
    expect(JOBS.briefing!.due(mon, new Date('2026-11-16T05:01:00Z'))).toBe(false);         // already ran today
    expect(JOBS.news!.due(mon, new Date('2026-11-16T05:40:00Z'))).toBe(false);
    expect(JOBS.news!.due(mon, new Date('2026-11-16T05:30:00Z'))).toBe(true);
    // Week 9–15 Nov goes out Monday 16 Nov at 08:00 UTC; approved later than that, it goes straight away.
    expect(sendTimeFor('2026-11-15', new Date('2026-11-16T06:30:00Z'))).toBe('2026-11-16T08:00:00.000Z');
    expect(sendTimeFor('2026-11-15', new Date('2026-11-16T10:00:00Z'))).toBe('2026-11-16T10:00:00.000Z');
  });

  it('drafts the Monday briefing, emails admins, and sends only once approved and due', async () => {
    const sent: any[] = [];
    const ctx = await setup({}, { ai, mail: async (m) => { sent.push(m); } });
    const boss = await admin(ctx);
    const d = { db: ctx.db, cfg: ctx.cfg, ai, mail: async (m: any) => { sent.push(m); } };
    expect(await runJob(d, 'briefing')).toEqual(expect.objectContaining({ ok: true }));
    expect(sent.map((m) => m.to)).toEqual(['boss@x.org']);
    expect(sent[0].subject).toMatch(/please approve/);
    expect((await runJob(d, 'briefing'))!.stats).toEqual({ skipped: 'a briefing for this week already exists' });

    await ctx.db.query(`INSERT INTO subscriptions (email, email_hash, status, unsub_token_hash) VALUES ('s@example.org','h1','confirmed','u1')`);
    const { id } = (await ctx.db.query<{ id: string }>('SELECT id FROM briefings')).rows[0]!;
    await runJob(d, 'send');
    expect(sent).toHaveLength(1);                                       // a draft is never sent
    const future = new Date(Date.now() + 3_600_000).toISOString();
    expect((await boss('POST', `/briefings/${id}/approve`, { send_after: future })).status).toBe(200);
    await runJob(d, 'send');
    expect(sent).toHaveLength(1);                                       // approved, but not yet due
    await ctx.db.query(`UPDATE briefings SET send_after = now() - interval '1 minute'`);
    await runJob(d, 'send');
    expect(sent.map((m) => m.to)).toEqual(['boss@x.org', 's@example.org']);
  });

  it('locks, records runs, and respects pauses set in the admin panel', async () => {
    const ctx = await setup({}, { ai });
    const boss = await admin(ctx);
    const d = { db: ctx.db, cfg: ctx.cfg, ai, mail: async () => {} };
    await ctx.db.query(`INSERT INTO job_locks (job, locked_until) VALUES ('retention', now() + interval '5 minutes')`);
    expect(await runJob(d, 'retention')).toBeNull();                    // another worker holds it
    await ctx.db.query(`DELETE FROM job_locks`);
    expect((await runJob(d, 'retention'))!.ok).toBe(true);

    expect((await boss('PUT', '/automation/jobs/news', { paused: true })).status).toBe(200);
    expect(await tick(d, new Date('2026-11-16T01:00:00Z'))).not.toContain('news');
    const view = await (await boss('GET', '/automation')).json() as any;
    expect(view.jobs.find((j: any) => j.name === 'news').paused).toBe(true);
    expect(view.jobs.find((j: any) => j.name === 'retention').last.ok).toBe(true);
    expect(view.prompts.map((p: any) => p.name).sort()).toEqual(['briefing-writer', 'news-editor', 'policy-extractor']);
    expect(view.queues).toEqual(expect.objectContaining({ briefings_waiting: 0 }));
  });
});
