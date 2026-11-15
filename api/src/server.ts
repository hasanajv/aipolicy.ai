import { serve } from '@hono/node-server';
import { loadConfig } from './config.js';
import { pgDb } from './db.js';
import { migrate } from './migrate.js';
import { createApp } from './app.js';
import { createMailer } from './mailer.js';
import { captchaVerifier } from './captcha.js';
import { createAi } from './ai/llm.js';

const cfg = loadConfig();
if (cfg.env === 'production' && cfg.databaseUrl.startsWith('pglite')) throw new Error('PGlite is for local development only');
const db = cfg.databaseUrl.startsWith('pglite') ? await (await import('./db-pglite.js')).pgliteDb(cfg.databaseUrl) : pgDb(cfg.databaseUrl);
await migrate(db);
const app = createApp({ cfg, db, mail: createMailer(cfg.mail, cfg.env), captcha: captchaVerifier(cfg.captcha), ai: createAi(cfg.ai, db) });
serve({ fetch: app.fetch, port: cfg.port }, (info) => console.log(`aipolicy API listening on :${info.port} (${cfg.env})`));
