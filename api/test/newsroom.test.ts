import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { hashSecret } from '../src/crypto.js';
import { draftsStillNeeded, editionTarget } from '../src/news/pipeline.js';

const W = { 'x-admin-request': '1' };

describe('AI Policy News desk', () => {
  it('reports the day’s edition, keeps the target, and manages the source register', async () => {
    const ctx = await setup();
    await ctx.db.query(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ('ed@x.org','Edith','editor',$1,false)`, [await hashSecret('correct horse battery')]);
    const res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email: 'ed@x.org', password: 'correct horse battery' }) });
    const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
    const ed = (method: string, path: string, body?: unknown) => ctx.app.request('/admin/api' + path, { method, headers: { 'content-type': 'application/json', cookie, ...W }, body: body === undefined ? undefined : JSON.stringify(body) });

    expect(await editionTarget(ctx.db)).toEqual({ min: 5, max: 5 });
    expect(await draftsStillNeeded(ctx.db)).toBe(5);    // at most 5 a day
    await ctx.db.query(`INSERT INTO news_stories (status, headline, dek, drafted_at, published_at) VALUES ('published','Sample one','Dek', now(), now()), ('proposed','Sample two','Dek', now(), null)`);
    expect(await draftsStillNeeded(ctx.db)).toBe(3);

    const today = await (await ed('GET', '/newsroom/today')).json() as any;
    expect(today.target).toEqual({ min: 5, max: 5 });
    expect(today.published).toHaveLength(1);
    expect(today.counts).toEqual(expect.objectContaining({ waiting: 1, drafted: 2 }));
    expect(today.byRegion.map((r: any) => r.region)).toEqual(['Africa', 'Americas', 'Asia', 'Europe', 'Oceania', 'Global']);

    expect((await ed('PUT', '/newsroom/target', { min: 10, max: 8 })).status).toBe(400);
    expect((await ed('PUT', '/newsroom/target', { min: 6, max: 10 })).status).toBe(200);
    expect(await editionTarget(ctx.db)).toEqual({ min: 6, max: 10 });

    expect((await ed('POST', '/newsroom/sources', { name: 'Local network', url: 'http://10.0.0.1/news', region: 'Europe', country: 'CH', category: 'media', tier: 2 })).status).toBe(400);
    expect((await ed('POST', '/newsroom/sources', { name: 'Example Daily', url: 'https://daily.example/news', region: 'Africa', country: 'KE', category: 'media', tier: 2 })).status).toBe(201);
    const list = await (await ed('GET', '/newsroom/sources')).json() as any;
    const added = list.items.find((s: any) => s.id === 'example-daily');
    expect(added).toEqual(expect.objectContaining({ region: 'Africa', country: 'KE', discover: true, health: 'unverified', newsroom_url: 'https://daily.example/news' }));
    expect((await ed('PUT', '/newsroom/sources/example-daily', { active: false })).status).toBe(200);
    expect(((await (await ed('GET', '/newsroom/sources')).json()) as any).items.find((s: any) => s.id === 'example-daily').health).toBe('off');
  });
});
