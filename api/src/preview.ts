// Full local preview on one address: the API, the admin panel at /admin and the built website at /.
// Lets you accept a story in the admin panel and see it on the website straight away.
//   1. build the site for it:  cd site && PUBLIC_API_BASE=same-origin npx astro build --outDir ../.preview-site
//   2. run:                    cd api && SITE_DIR=../.preview-site ADMIN_UI_DIR=../admin/dist npm run preview
import path from 'node:path';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { loadConfig } from './config.js';
import { pgDb } from './db.js';
import { migrate } from './migrate.js';
import { createApp } from './app.js';
import { createMailer } from './mailer.js';
import { captchaVerifier } from './captcha.js';
import { createAi } from './ai/llm.js';

const cfg = loadConfig();
const db = cfg.databaseUrl.startsWith('pglite') ? await (await import('./db-pglite.js')).pgliteDb(cfg.databaseUrl) : pgDb(cfg.databaseUrl);
await migrate(db);
const api = createApp({ cfg, db, mail: createMailer(cfg.mail, cfg.env), captcha: captchaVerifier(cfg.captcha), ai: createAi(cfg.ai, db) });
const siteDir = path.resolve(process.env.SITE_DIR ?? '../.preview-site');
const root = path.relative(process.cwd(), siteDir);
const app = new Hono();
app.all('/v1/*', (c) => api.fetch(c.req.raw));
app.all('/admin', (c) => api.fetch(c.req.raw));
app.all('/admin/*', (c) => api.fetch(c.req.raw));
app.all('/health', (c) => api.fetch(c.req.raw));
app.use('/*', serveStatic({ root, rewriteRequestPath: (p) => (p.endsWith('/') ? p + 'index.html' : p) }));
app.get('/*', serveStatic({ root, path: '404.html' }));
serve({ fetch: app.fetch, port: cfg.port }, (i) => console.log(`aipolicy preview on :${i.port} — website /, admin /admin`));
