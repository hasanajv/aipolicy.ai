import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { hashSecret } from '../src/crypto.js';

const W = { 'x-admin-request': '1' };
const view = (ctx: any, path: string, ua: string, app = false) => ctx.app.request('/v1/collect', { method: 'POST', headers: { 'content-type': 'text/plain', origin: 'https://aipolicy.ai', 'user-agent': ua }, body: JSON.stringify({ path, ref: 'https://www.example.org/x', app }) });

describe('audience', () => {
  it('counts views and weekly visitors without storing who they are; bots are ignored', async () => {
    const ctx = await setup();
    const phone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile', desk = 'Mozilla/5.0 (Windows NT 10.0) Chrome/140';
    expect((await view(ctx, '/newsroom/', phone)).status).toBe(204);
    await view(ctx, '/', phone); await view(ctx, '/', desk); await view(ctx, '/app/', phone, true);
    await view(ctx, '/', 'Googlebot/2.1');
    const pv = (await ctx.db.query(`SELECT * FROM page_views`)).rows;
    expect(pv).toHaveLength(4);
    expect(JSON.stringify(pv)).not.toMatch(/iPhone|127\.0|::1/);
    expect(pv[0]!.referrer).toBe('example.org');
    await ctx.db.query(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ('ed@x.org','Edith','editor',$1,false)`, [await hashSecret('correct horse battery')]);
    const res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email: 'ed@x.org', password: 'correct horse battery' }) });
    const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
    const a = await (await ctx.app.request('/admin/api/audience', { headers: { cookie } })).json() as any;
    const thisWeek = a.weeks.at(-1);
    expect(thisWeek.views).toBe(4);
    expect(thisWeek.visitors).toBe(2);   // one phone, one desktop (same address in tests)
    expect(a.devices.find((d: any) => d.k === 'mobile').n).toBe(3);
    expect(a.paid.available).toBe(false);
  });
});
