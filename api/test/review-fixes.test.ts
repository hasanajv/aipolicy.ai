// Fixes from the pre-launch engineering review: each test fails on the code as it was before the fix.
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { hashSecret } from '../src/crypto.js';
import { loadConfig, DEFAULT_OPENAI_MODEL } from '../src/config.js';
import { runRetention } from '../src/jobs/retention.js';
import { v2 } from './report-form.test.js';

const W = { 'x-admin-request': '1' };
async function signedIn(ctx: Awaited<ReturnType<typeof setup>>, role: string) {
  const email = `${role}@x.org`;
  await ctx.db.query(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,$4,false)`, [email, role, role, await hashSecret('correct horse battery')]);
  const req = (method: string, path: string, body?: unknown, cookie = '') => ctx.app.request(path, {
    method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}), ...W }, body: body === undefined ? undefined : JSON.stringify(body) });
  const res = await req('POST', '/admin/api/auth/login', { email, password: 'correct horse battery' });
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
  return (method: string, path: string, body?: unknown) => req(method, '/admin/api' + path, body, cookie);
}

describe('Registry: what staff write on a case is encrypted at rest', () => {
  it('stores internal notes and status reasons as ciphertext, shows them to analysts, and deletes notes with the narrative', async () => {
    const ctx = await setup();
    expect((await ctx.call('POST', '/v2/reports', v2())).status).toBe(201);
    const analyst = await signedIn(ctx, 'analyst');
    const id = (await (await analyst('GET', '/reports')).json() as any).items[0].id;
    expect((await analyst('POST', `/reports/${id}/note`, { text: 'Spoke to Jane Doe on +41 79 000 00 00.' })).status).toBe(200);
    expect((await analyst('POST', `/reports/${id}/status`, { to: 'held', reason: 'Waiting for Jane Doe to send the letter.' })).status).toBe(200);
    const rows = (await ctx.pg.query<any>(`SELECT action, rationale, rationale_enc FROM report_events WHERE action IN ('note','status') ORDER BY id`)).rows;
    expect(rows).toHaveLength(2);
    for (const r of rows) {
      expect(r.rationale).toBeNull();
      expect(Buffer.from(r.rationale_enc).toString('latin1')).not.toContain('Jane');
    }
    const detail = await (await analyst('GET', `/reports/${id}`)).json() as any;
    expect(detail.events.map((e: any) => e.rationale)).toEqual([null, 'Spoke to Jane Doe on +41 79 000 00 00.', 'Waiting for Jane Doe to send the letter.']);
    expect(detail.events[1]).not.toHaveProperty('rationale_enc');
    expect((await analyst('GET', '/reports.xlsx')).status).toBe(200);
    // Past the retention date the note goes with the story; the record of handling (the status change) stays.
    await ctx.db.query(`UPDATE reports SET expires_on = current_date - 1`);
    expect(await runRetention(ctx.db)).toMatchObject({ reportsRedacted: 1, notesDeleted: 1 });
    expect((await ctx.pg.query<any>(`SELECT action FROM report_events ORDER BY id`)).rows.map((r) => r.action)).toEqual(['received', 'status']);
  });
});

describe('admin API: a malformed identifier is the caller\'s mistake, not a server error', () => {
  it('answers 400 or 404 instead of 500', async () => {
    const ctx = await setup();
    const editor = await signedIn(ctx, 'editor');
    for (const [method, path] of [['GET', '/intel/jobs/not-a-number'], ['GET', '/intel/briefings/1'], ['GET', '/news/jobs/xyz'], ['POST', '/intel/documents/00000000-0000-0000-0000-000000000000/reprocess'], ['GET', '/newsletter/editions/1/compare']] as const) {
      const res = await editor(method, path, method === 'POST' ? {} : undefined);
      expect([400, 404], `${method} ${path} -> ${res.status}`).toContain(res.status);
    }
  });
});

describe('configuration', () => {
  const base = { HASH_SECRET: Buffer.alloc(32, 1).toString('base64'), REPORT_ENCRYPTION_KEYS: `1:${Buffer.alloc(32, 2).toString('base64')}`, DATABASE_URL: 'pglite://memory' };
  it('an OpenAI key without OPENAI_MODEL still gives a working provider (the server set-up writes only the key)', () => {
    expect(loadConfig({ ...base, OPENAI_API_KEY: 'k' }).ai.openai.model).toBe(DEFAULT_OPENAI_MODEL);
    expect(loadConfig({ ...base, OPENAI_API_KEY: 'k', OPENAI_MODEL: 'other-model' }).ai.openai.model).toBe('other-model');
    expect(loadConfig({ ...base }).ai.openai.model).toBeUndefined();
  });
});

describe('newsletter sign-up when the mail service is down', () => {
  it('answers the same as always and never logs the address', async () => {
    const logged: string[] = [];
    // M8.3 follow-up: failures are structured JSON lines on stderr (core/log.ts), not console.error.
    const orig = process.stderr.write.bind(process.stderr);
    (process.stderr as any).write = (chunk: unknown) => { const l = String(chunk); if (l.startsWith('{')) logged.push(l); return true; };
    try {
      const ctx = await setup({}, { mail: async (m) => { throw new Error(`550 mailbox <${m.to}> rejected`); } });
      const res = await ctx.call('POST', '/v1/subscriptions', { email: 'private.person@example.com' });
      expect(res.status).toBe(202);
      expect(await res.json()).toEqual({ status: 'pending_confirmation' });
      expect((await ctx.pg.query<any>(`SELECT status FROM subscriptions`)).rows).toEqual([{ status: 'pending' }]);
      const contact = await ctx.call('POST', '/v1/contact', { name: 'Private Person', email: 'private.person@example.com', message: 'hello' });
      expect(contact.status).toBe(201);
    } finally { (process.stderr as any).write = orig; }
    expect(logged.length).toBe(2);
    expect(logged.join('\n')).not.toMatch(/private\.person|example\.com/);
  });
});
