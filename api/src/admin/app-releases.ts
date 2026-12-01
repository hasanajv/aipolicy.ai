// Admin → aipolicy App (owner, 25 Nov 2026: "make sure that admin has a specific section which will help me manage the app
// version"; migration 266). Owner and administrators (ROUTE_CAPABILITIES row /app-releases: config:view to read,
// config:edit to change). Every change is in the activity log.
//
// The app is an installable web app (decision of 25 Nov 2026; no store builds). A version is a record of a deployed app
// build: its number, what changed, and the app's address (stored in file_url; the download page opens it). The admin
// page no longer offers file uploads or platform labels; the endpoints and the stored data of the earlier downloadable
// app are kept (nothing is deleted). GET also reports the DEPLOYED app: /app-version.json of the app build (version,
// service-worker version, build time), read from APP_DIR when this server serves the app build, otherwise fetched from
// the current version's address.
//
//   GET    /app-releases              every version (without the file), the public page and its QR target, the deployed app
//   POST   /app-releases              { version, notes, platform, file_url? }  a new DRAFT version
//   PUT    /app-releases/:id          { notes?, platform?, file_url? }  edit (the file address only while a draft)
//   POST   /app-releases/:id/file     raw body (?name=)  the file, type read from its bytes (limit APP_RELEASE_MAX_MB)
//   GET    /app-releases/:id/file     download it here (attachment; never opened by the panel)
//   POST   /app-releases/:id/publish  make it the current version (the previous one is retired)
//   POST   /app-releases/:id/retire   take it off (with no current version the page says that none is released)
import fs from 'node:fs/promises';
import path from 'node:path';
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { getRelease, listReleases, makeCurrent, retire, storeFile, ReleaseError, APP_FILE_KINDS } from '../modules/app-releases/store.js';

export function appReleasesAdmin(deps: Deps) {
  const { db, cfg } = deps;
  const app = new Hono<AdminEnv>();
  const idOf = (c: any) => (/^\d{1,12}$/.test(c.req.param('id')) ? Number(c.req.param('id')) : null);
  const fail = (c: any, e: unknown) => { if (e instanceof ReleaseError) return c.json({ error: e.code, message: e.message }, e.status); throw e; };
  const site = cfg.publicSiteUrl.replace(/\/$/, '');

  // The deployed app build's /app-version.json (written by site/scripts/app-postbuild.mjs). Never throws: null when unknown.
  const deployed = async (appUrl: string | null) => {
    const pick = (j: any) => (j && typeof j.version === 'string' ? { version: String(j.version).slice(0, 40), build: String(j.build ?? '').slice(0, 40), service_worker: String(j.service_worker ?? '').slice(0, 80), built_at: typeof j.built_at === 'string' ? j.built_at : null } : null);
    const dir = process.env.APP_DIR;
    if (dir) {
      try { return { source: 'server', ...pick(JSON.parse(await fs.readFile(path.join(path.resolve(dir), 'app-version.json'), 'utf8')))! }; } catch { /* fall through */ }
    }
    if (appUrl && cfg.env !== 'test') {   // tests never reach outside hosts
      try {
        const r = await fetch(new URL('/app-version.json', appUrl), { signal: AbortSignal.timeout(4000), redirect: 'error', headers: { accept: 'application/json' } });
        const p = r.ok ? pick(await r.json()) : null;
        if (p) return { source: 'address', ...p };
      } catch { /* not reachable */ }
    }
    return null;
  };
  app.get('/', async (c) => {
    const items = await listReleases(db);
    const appUrl = (items.find((r: any) => r.status === 'current' && r.file_url && !r.stored) ?? items.find((r: any) => r.file_url && !r.stored))?.file_url ?? null;
    return c.json({ items, page_url: `${site}/get-app/`, download_url: `${cfg.publicApiUrl.replace(/\/$/, '')}/v1/app/download`,
      app_url: appUrl, deployed: await deployed(appUrl), changelog_url: `${site}/changelog/`,
      max_bytes: cfg.appReleaseMaxBytes, formats: Object.values(APP_FILE_KINDS).map((k) => k.label),
      rules: ['The aipolicy app is an installable web app: there are no store versions and nothing to upload. Each deployed app build is installed by readers from its address.',
        'A new version starts as a draft: nothing is public until you make it current. Only one version is current; making another one current retires it.',
        'The download page opens the current version’s address, where the browser offers to install the app; installed apps update themselves when they are next opened.',
        'Opens of the download button are counted per version, as a number only: nothing about the person is stored.'] });
  });

  const base = z.object({ notes: z.string().trim().max(8000).optional(), platform: z.string().trim().max(120).optional(), file_url: z.string().trim().url().startsWith('https://').max(1000).nullable().optional() });
  app.post('/', async (c) => {
    const b = base.extend({ version: z.string().trim().regex(/^[0-9A-Za-z][0-9A-Za-z.+_-]{0,39}$/) }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', message: 'Give a version such as 1.0.0 (letters, digits, dots, dashes).' }, 400);
    if ((await db.query(`SELECT 1 FROM app_releases WHERE version = $1`, [b.data.version])).rows.length) return c.json({ error: 'exists', message: 'This version number exists already.' }, 409);
    const r = (await db.query<{ id: number }>(`INSERT INTO app_releases (version, notes, platform, file_url, created_by) VALUES ($1,$2,$3,$4,$5) RETURNING id::int AS id`,
      [b.data.version, b.data.notes ?? '', b.data.platform ?? '', b.data.file_url ?? null, c.get('staff').name])).rows[0]!;
    await audit(deps, c.get('staff'), 'created an aipolicy app version (draft)', b.data.version);
    return c.json(await getRelease(db, r.id), 201);
  });
  app.put('/:id', async (c) => {
    const id = idOf(c); const r = id && await getRelease(db, id);
    if (!id || !r) return c.json({ error: 'not_found' }, 404);
    const b = base.strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    if (b.data.file_url !== undefined && r.status !== 'draft') return c.json({ error: 'wrong_state', message: 'The file of a published version cannot be changed: create a new version.' }, 409);
    await db.query(`UPDATE app_releases SET notes = coalesce($2, notes), platform = coalesce($3, platform), file_url = CASE WHEN $5 THEN $4 ELSE file_url END,
        data = CASE WHEN $5 AND $4::text IS NOT NULL THEN NULL ELSE data END, bytes = CASE WHEN $5 AND $4::text IS NOT NULL THEN NULL ELSE bytes END,
        sha256 = CASE WHEN $5 AND $4::text IS NOT NULL THEN NULL ELSE sha256 END, filename = CASE WHEN $5 AND $4::text IS NOT NULL THEN NULL ELSE filename END,
        mime = CASE WHEN $5 AND $4::text IS NOT NULL THEN NULL ELSE mime END WHERE id = $1`,
      [id, b.data.notes ?? null, b.data.platform ?? null, b.data.file_url ?? null, b.data.file_url !== undefined]);
    await audit(deps, c.get('staff'), 'edited an aipolicy app version', r.version, { fields: Object.keys(b.data) });
    return c.json(await getRelease(db, id));
  });
  app.post('/:id/file', async (c) => {
    const id = idOf(c);
    if (!id) return c.json({ error: 'not_found' }, 404);
    const data = new Uint8Array(await c.req.arrayBuffer());
    if (data.length > cfg.appReleaseMaxBytes) return c.json({ error: 'payload_too_large', message: `The file is larger than ${Math.round(cfg.appReleaseMaxBytes / 1048576)} MB.` }, 413);
    try {
      const r = await storeFile(db, id, data, c.req.query('name') ?? null, c.get('staff').name);
      await audit(deps, c.get('staff'), 'uploaded the file of an aipolicy app version', `${r.version} · ${r.filename}`, { bytes: data.length, sha256: r.sha256, kind: r.kind });
      return c.json(r, 201);
    } catch (e) { return fail(c, e); }
  });
  app.get('/:id/file', async (c) => {
    const id = idOf(c);
    const f = id ? (await db.query<any>(`SELECT version, filename, mime, data FROM app_releases WHERE id = $1 AND data IS NOT NULL`, [id])).rows[0] : null;
    if (!f) return c.json({ error: 'not_found' }, 404);
    await audit(deps, c.get('staff'), 'downloaded the file of an aipolicy app version (admin)', `${f.version} · ${f.filename}`);
    return c.body(new Uint8Array(f.data), 200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="${String(f.filename).replace(/["\\\r\n]/g, '')}"`,
      'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': 'sandbox; default-src \'none\'', 'Cache-Control': 'private, no-store' });
  });
  app.post('/:id/publish', async (c) => {
    const id = idOf(c); const r = id && await getRelease(db, id);
    if (!id || !r) return c.json({ error: 'not_found' }, 404);
    try { await makeCurrent(db, id, c.get('staff').name); } catch (e) { return fail(c, e); }
    await audit(deps, c.get('staff'), 'made an aipolicy app version current', r.version);
    return c.json(await getRelease(db, id));
  });
  app.post('/:id/retire', async (c) => {
    const id = idOf(c); const r = id && await getRelease(db, id);
    if (!id || !r) return c.json({ error: 'not_found' }, 404);
    try { await retire(db, id, c.get('staff').name); } catch (e) { return fail(c, e); }
    await audit(deps, c.get('staff'), 'retired an aipolicy app version', r.version);
    return c.json(await getRelease(db, id));
  });
  return app;
}
