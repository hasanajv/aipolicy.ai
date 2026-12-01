// The downloadable aipolicy app on the public site (owner, 25 Nov 2026; migration 266; managed in Admin → aipolicy App).
//
//   GET /v1/app/latest    { version, notes, platform, size, checksum, download_url, app_url, released_at } of the CURRENT
//                         version (app_url: the address of the installable web app when the version is an address, not a file),
//                         or 404 { error: 'no_release' } while none is current (the /get-app/ page then says so)
//   GET /v1/app/download  the current version's file (attachment, nosniff) or a redirect to where it is hosted; counts one
//                         download for that version. Nothing about the person is stored.
import { Hono } from 'hono';
import type { Deps } from '../app.js';
import { currentRelease, downloadCurrent } from '../modules/app-releases/store.js';

export function appRoutes(deps: Deps) {
  const { db, cfg } = deps;
  const app = new Hono();
  app.get('/latest', async (c) => {
    const r = await currentRelease(db);
    c.header('Cache-Control', 'public, max-age=60');
    if (!r) return c.json({ error: 'no_release' }, 404);
    return c.json({ version: r.version, notes: r.notes, platform: r.platform || null, size: r.bytes, checksum: r.sha256 ? { algorithm: 'SHA-256', value: r.sha256 } : null,
      download_url: `${cfg.publicApiUrl.replace(/\/$/, '')}/v1/app/download`, app_url: !r.stored && r.file_url ? r.file_url : null, released_at: r.published_at });
  });
  app.get('/download', async (c) => {
    const r = await downloadCurrent(db);
    if (!r) return c.json({ error: 'no_release' }, 404);
    if (r.file_url && !r.data) return c.redirect(r.file_url, 302);
    return c.body(new Uint8Array(r.data), 200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="${String(r.filename).replace(/["\\\r\n]/g, '')}"`,
      'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', ...(r.sha256 ? { 'Digest': `sha-256=${Buffer.from(r.sha256, 'hex').toString('base64')}` } : {}) });
  });
  return app;
}
