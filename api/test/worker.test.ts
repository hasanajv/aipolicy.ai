import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { hashSecret } from '../src/crypto.js';
import { fakeAi } from '../src/ai/llm.js';
import { JOBS, JOB_META, jobMode, runJob, tick } from '../src/worker.js';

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
    expect(JOBS.news!.due(mon, new Date('2026-11-16T05:55:00Z'))).toBe(false);
    expect(JOBS.news!.due(mon, new Date('2026-11-16T05:50:00Z'))).toBe(true);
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
    expect(view.prompts.map((p: any) => p.name).sort()).toEqual(['ask-aipolicy', 'intel-assistant', 'intel-briefing', 'intel-extractor', 'intel-verify', 'news-assessor', 'news-daily', 'news-verifier', 'news-writer', 'results-writer', 'weekly-editor', 'weekly-selector']);
    
  });

  it('commerce-sweep: a daily housekeeping job (no AI) that runs the expiry sweep and the deletion-cancellation retry', async () => {
    const ctx = await setup({}, { ai });
    const d = { db: ctx.db, cfg: ctx.cfg, ai: null, mail: async () => {} };
    expect(jobMode('commerce-sweep')).toBe('housekeeping');
    expect(JOB_META['commerce-sweep']).toEqual({ area: 'automation', dataset: null });
    expect(JOBS['commerce-sweep']!.due(new Date('2026-12-01T03:49:00Z'), new Date('2026-11-30T03:50:00Z'))).toBe(false);
    expect(JOBS['commerce-sweep']!.due(new Date('2026-12-01T03:50:00Z'), new Date('2026-11-30T03:50:00Z'))).toBe(true);
    const run = await runJob(d, 'commerce-sweep');
    expect(run!.ok).toBe(true);
  });
});
