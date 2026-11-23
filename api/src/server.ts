import { serve } from '@hono/node-server';
import { loadConfig } from './config.js';
import { openDb } from './open-db.js';
import { migrate } from './migrate.js';
import { createApp } from './app.js';
import { log } from './core/log.js';
import { createMailer } from './mailer.js';
import { captchaVerifier } from './captcha.js';
import { createAi, ensureAiPrices } from './ai/llm.js';
import { ensureAiControl } from './ai/control.js';

const cfg = loadConfig();
if (cfg.env === 'production' && cfg.databaseUrl.startsWith('pglite')) throw new Error('PGlite is for local development only');
const db = await openDb(cfg.databaseUrl);
await migrate(db);
await ensureAiControl(db, !!cfg.ai.startPaused);   // first start: AI paused unless AI_START_PAUSED=0 (QA F3)
await ensureAiPrices(db);   // list prices of the configured models (18 Nov 2026); an admin's prices are kept
const app = createApp({ cfg, db, mail: createMailer(cfg.mail, cfg.env), captcha: captchaVerifier(cfg.captcha), ai: createAi(cfg.ai, db) });
serve({ fetch: app.fetch, port: cfg.port }, (info) => log('info', 'api listening', { port: info.port, env: cfg.env }));
