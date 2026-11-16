// Serves the built admin panel (admin/dist) at /admin with a strict Content Security Policy.
// Unknown paths fall back to index.html so the panel's own links work on reload.
import fs from 'node:fs';
import path from 'node:path';
import { Hono } from 'hono';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json',
};
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https:; font-src 'self'; connect-src 'self'; " +
  "frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'";

export function adminUi(dir: string) {
  const root = path.resolve(dir);
  const app = new Hono();
  app.get('*', (c) => {
    let rel: string;
    try { rel = decodeURIComponent(new URL(c.req.url).pathname.replace(/^\/admin\/?/, '')); } catch { return c.notFound(); }
    let file = path.resolve(root, rel || 'index.html');
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, 'index.html');
    if (!fs.existsSync(file)) return c.text('Admin panel not built. Run: cd admin && npm run build', 503);
    const ext = path.extname(file);
    c.header('Content-Type', TYPES[ext] ?? 'application/octet-stream');
    c.header('Content-Security-Policy', CSP);
    c.header('Cache-Control', ext === '.html' ? 'no-store' : 'public, max-age=31536000, immutable');
    return c.body(fs.readFileSync(file));
  });
  return app;
}
