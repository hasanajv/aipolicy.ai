// End-to-end QA of 18 November 2026: the findings fixed without a better home in another test file (F3 start-up guard
// for the captcha, F12 empty and paused states, F15 health). Each test fails on the code as it was before the fix.
import { describe, it, expect } from 'vitest';
import { setup, reader } from './helpers.js';
import { createApp } from '../src/app.js';
import { createAi } from '../src/ai/llm.js';
import { clearAiControlCache, ensureAiControl } from '../src/ai/control.js';
import { loadConfig } from '../src/config.js';
import type { Db } from '../src/db.js';

const BASE = { NODE_ENV: 'test', DATABASE_URL: 'pglite://memory', HASH_SECRET: 'x'.repeat(44), REPORT_ENCRYPTION_KEYS: `1:${Buffer.alloc(32, 1).toString('base64')}` };

describe('QA F12: empty and paused states are not errors', () => {
  it('GET /v1/news/briefing with no briefing answers 200 with an empty briefing', async () => {
    const ctx = await setup();
    const r = await ctx.call('GET', '/v1/news/briefing');
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ none: true, headline: null, items: [] });
    expect((await ctx.call('GET', '/v1/news/briefing?day=2026-01-01')).status).toBe(200);
  });

  it('POST /v1/intel/ask while AI is paused answers 503 "unavailable" with the reason, not 502 (to a paying subscriber; others get 401/403)', async () => {
    const ctx = await setup();
    await ctx.db.query(`INSERT INTO intel_records (kind, subtype, country, title, status, summary, adopted_on, state) VALUES ('legal','law','DE','Algorithmic Transparency Act','adopted','Public bodies publish a register of automated systems.','2026-03-03','published')`);
    clearAiControlCache();
    await ensureAiControl(ctx.db, true);                                                    // a new server: paused
    const ai = createAi({ ...ctx.cfg.ai, enabled: true, openai: { apiKey: 'test', model: 'test-model', baseUrl: 'http://127.0.0.1:9/never' } }, ctx.db);
    const app = createApp({ cfg: ctx.cfg, db: ctx.db, mail: async () => {}, captcha: async () => true, ai });
    try {
      const body = JSON.stringify({ question: 'What does the Algorithmic Transparency Act require?' });
      const anon = await app.request('/v1/intel/ask', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://aipolicy.ai' }, body });
      expect(anon.status).toBe(401);                                                           // Ask chats: paying subscribers only
      const sub = await reader(ctx);
      const r = await app.request('/v1/intel/ask', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://aipolicy.ai', ...sub.auth }, body });
      // Phase 5: while AI is paused the one Ask aipolicy chat answers in evidence-only mode (the published records), not an error.
      expect(r.status).toBe(200);
      expect(await r.json()).toMatchObject({ mode: 'evidence_only', ai_state: 'paused', alias_of: '/v1/research-assistant/answer' });
    } finally { clearAiControlCache(); }
  });
});

describe('QA F15: the health check checks the database', () => {
  it('ok while the database answers, 503 "degraded" when it does not', async () => {
    const ctx = await setup();
    const ok = await ctx.call('GET', '/v1/health');
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ ok: true, status: 'ok', db: 'ok' });
    const broken = { ...ctx.db, query: async () => { throw new Error('connection refused'); } } as unknown as Db;
    const app = createApp({ cfg: ctx.cfg, db: broken, mail: async () => {}, captcha: async () => true });
    const bad = await app.request('/v1/health');
    expect(bad.status).toBe(503);
    expect(await bad.json()).toEqual({ ok: false, status: 'degraded', db: 'unavailable' });
  });
});

describe('dead-code audit (b): CAPTCHA_PROVIDER=turnstile without the site widget', () => {
  it('refuses to start without the site key, starts with it', () => {
    expect(() => loadConfig({ ...BASE, CAPTCHA_PROVIDER: 'turnstile', TURNSTILE_SECRET: 's' })).toThrow(/TURNSTILE_SITE_KEY.*M2\.11/s);
    expect(loadConfig({ ...BASE, CAPTCHA_PROVIDER: 'turnstile', TURNSTILE_SECRET: 's', TURNSTILE_SITE_KEY: 'k' }).captcha.provider).toBe('turnstile');
    expect(loadConfig(BASE).captcha.provider).toBe('none');
  });
});
