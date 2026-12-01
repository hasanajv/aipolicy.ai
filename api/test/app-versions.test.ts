// The aipolicy app as an installable web app (decision of 25 Nov 2026; Phase 5 app work, 30 Nov 2026): a version is the
// app's address, /v1/app/latest says so (app_url), and Admin → App versions shows the deployed build's version and
// service-worker version from /app-version.json (APP_DIR when this server serves the app build). Store-era data is kept.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { setup, staffCaller } from './helpers.js';

const json = async (r: Response) => ({ status: r.status, body: await r.json() as any });
afterEach(() => { delete process.env.APP_DIR; });

describe('aipolicy app versions (installable web app)', () => {
  it('a version that is an address: latest gives app_url, the download button opens it (counted); the admin reads the deployed build', async () => {
    const ctx = await setup();
    const admin = await staffCaller(ctx, 'admin');
    const editor = await staffCaller(ctx, 'editor');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'app-build-'));
    fs.writeFileSync(path.join(dir, 'app-version.json'), JSON.stringify({ version: '0.3.0', build: 'abc123def456', service_worker: '0.3.0+abc123def456', built_at: '2026-11-30T20:00:00.000Z' }));
    process.env.APP_DIR = dir;

    let list = await json(await admin('GET', '/app-releases'));
    expect(list.status).toBe(200);
    expect(list.body).toMatchObject({ app_url: null, changelog_url: 'https://aipolicy.ai/changelog/', page_url: 'https://aipolicy.ai/get-app/' });
    expect(list.body.deployed).toMatchObject({ source: 'server', version: '0.3.0', build: 'abc123def456', service_worker: '0.3.0+abc123def456' });
    expect(list.body.rules.join(' ')).toMatch(/installable web app/);
    expect((await editor('GET', '/app-releases')).status).toBe(403);

    const c = await json(await admin('POST', '/app-releases', { version: '0.3.0', notes: 'First installable web app (test).', file_url: 'https://app.example.org/' }));
    expect(c.status).toBe(201);
    expect((await admin('POST', `/app-releases/${c.body.id}/publish`)).status).toBe(200);
    const latest = await json(await ctx.app.request('/v1/app/latest'));
    expect(latest.body).toMatchObject({ version: '0.3.0', app_url: 'https://app.example.org/', size: null, checksum: null });
    const open = await ctx.app.request('/v1/app/download');
    expect(open.status).toBe(302);
    expect(open.headers.get('location')).toBe('https://app.example.org/');
    list = await json(await admin('GET', '/app-releases'));
    expect(list.body.app_url).toBe('https://app.example.org/');
    expect(list.body.items[0]).toMatchObject({ version: '0.3.0', status: 'current', downloads: 1, stored: false });
  });

  it('without APP_DIR and in tests no outside address is fetched: deployed is null; a stored file keeps app_url null', async () => {
    const ctx = await setup();
    const admin = await staffCaller(ctx, 'admin');
    await admin('POST', '/app-releases', { version: '1.0.0', file_url: 'https://app.example.org/' });
    const list = await json(await admin('GET', '/app-releases'));
    expect(list.body.deployed).toBeNull();
    // A store-era version with a stored file (kept, never deleted): latest gives no app_url.
    await ctx.db.query(`INSERT INTO app_releases (version, status, filename, mime, bytes, data, created_by, published_at) VALUES ('0.9.0', 'current', 'a.zip', 'application/zip', 4, '\\x504b0304'::bytea, 'test', now())`);
    const latest = await json(await ctx.app.request('/v1/app/latest'));
    expect(latest.body).toMatchObject({ version: '0.9.0', app_url: null });
  });
});
