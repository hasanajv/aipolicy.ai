// Full local preview on one address: the API, the admin panel at /admin and the built website at /.
// Lets you accept a story in the admin panel and see it on the website straight away.
//   1. build the site for it:  cd site && PUBLIC_API_BASE=same-origin npx astro build --outDir ../.preview-site
//   2. run:                    cd api && SITE_DIR=../.preview-site ADMIN_UI_DIR=../admin/dist npm run preview
import fs from 'node:fs';
import path from 'node:path';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { loadConfig } from './config.js';
import { openDb } from './open-db.js';
import { migrate } from './migrate.js';
import { createApp } from './app.js';
import { createMailer } from './mailer.js';
import { captchaVerifier } from './captcha.js';
import { createAi, ensureAiPrices } from './ai/llm.js';
import { ensureAiControl } from './ai/control.js';
import { healthHandler } from './health.js';

const cfg = loadConfig();
const db = await openDb(cfg.databaseUrl);
await migrate(db);
await ensureAiControl(db, !!cfg.ai.startPaused);   // first start: AI paused unless AI_START_PAUSED=0 (QA F3)
await ensureAiPrices(db);   // list prices of the configured models (18 Nov 2026); an admin's prices are kept
const api = createApp({ cfg, db, mail: createMailer(cfg.mail, cfg.env), captcha: captchaVerifier(cfg.captcha), ai: createAi(cfg.ai, db) });
const siteDir = path.resolve(process.env.SITE_DIR ?? '../.preview-site');
const root = path.relative(process.cwd(), siteDir);
const app = new Hono();
app.all('/v1/*', (c) => api.fetch(c.req.raw));
app.all('/v2/*', (c) => api.fetch(c.req.raw));
app.all('/admin', (c) => api.fetch(c.req.raw));
app.all('/admin/*', (c) => api.fetch(c.req.raw));
// The API's health check, also at /health (the production stack checks /v1/health; both check the database).
app.get('/health', healthHandler(db));
app.use('/*', serveStatic({ root, rewriteRequestPath: (p) => (p.endsWith('/') ? p + 'index.html' : p) }));
// Anything else: the site's 404 page with the status 404 (it used to be served with 200, QA F15).
app.all('/*', (c) => {
  let page = '<!doctype html><title>Not found</title><h1>Not found</h1>';
  try { page = fs.readFileSync(path.join(siteDir, '404.html'), 'utf8'); } catch { /* the site was built without a 404 page */ }
  return c.html(page, 404);
});
serve({ fetch: app.fetch, port: cfg.port }, (i) => console.log(`aipolicy preview on :${i.port} — website /, admin /admin`));
