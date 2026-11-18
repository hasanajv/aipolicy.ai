import { describe, it, expect } from 'vitest';
import http from 'node:http';
import { z } from 'zod';
import { setup } from './helpers.js';
import { createAi, AiUnavailable, loadPrompt, ensureAiPrices, LIST_PRICES_2026_11_18 } from '../src/ai/llm.js';
import { readAiControl, writeAiControl, clearAiControlCache, ensureAiControl, aiSpentThisMonth, DEFAULT_DAILY_USD, DEFAULT_MONTHLY_USD } from '../src/ai/control.js';
import { loadConfig, type AiConfig } from '../src/config.js';

/** Counts every request that reaches the "provider", so a paused system can be shown to make none. Answers the
 *  Responses API, embeddings and image generation (the four ways the AI client reaches a provider). */
function provider() {
  let calls = 0;
  const paths: string[] = [];
  const server = http.createServer((req, res) => {
    let raw = ''; req.on('data', (c) => (raw += c)); req.on('end', () => {
      calls++; paths.push(req.url ?? '');
      const body = raw ? JSON.parse(raw) : {};
      res.setHeader('content-type', 'application/json');
      if ((req.url ?? '').includes('/embeddings')) return res.end(JSON.stringify({ object: 'list', model: body.model, data: (body.input as string[]).map((_, i) => ({ object: 'embedding', index: i, embedding: [0.1, 0.2] })), usage: { prompt_tokens: 1000, total_tokens: 1000 } }));
      if ((req.url ?? '').includes('/images/')) return res.end(JSON.stringify({ created: 1, data: [{ b64_json: Buffer.from('img').toString('base64') }] }));   // no token counts: priced per image
      res.end(JSON.stringify({ id: 'resp_1', object: 'response', model: body.model, status: 'completed',
        output: [{ type: 'message', id: 'm1', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: '{"answer":"ok"}', annotations: [] }] }],
        usage: { input_tokens: 10_000, output_tokens: 2_000, total_tokens: 12_000 } }));
    });
  });
  return new Promise<{ base: string; calls: () => number; paths: string[]; close: () => void }>((resolve) => server.listen(0, () =>
    resolve({ base: `http://127.0.0.1:${(server.address() as { port: number }).port}`, calls: () => calls, paths, close: () => server.close() })));
}
const cfg = (base: string, startPaused: boolean, model = 'gpt-6-luna'): AiConfig => ({ enabled: true, startPaused, order: ['openai'],
  openai: { apiKey: 'test', model, baseUrl: `${base}/oa`, imageModel: 'gpt-image-2', embedModel: 'text-embedding-3-small' }, anthropic: { model: 'claude-opus-5-5' } });
const ask = { task: 'test.answer', prompt: loadPrompt('news-writer'), input: { q: 'x' }, schema: z.object({ answer: z.string() }) };
const on = (db: Parameters<typeof writeAiControl>[0], o: Partial<{ dailyUsd: number | null; monthlyUsd: number | null }> = {}) => writeAiControl(db, { paused: false, dailyUsd: null, monthlyUsd: null, ...o }, 'Test Admin');

describe('AI master control', () => {
  it('a new server that starts paused makes no AI call until an admin switches AI on', async () => {
    const { db } = await setup();
    await ensureAiPrices(db);
    const p = await provider();
    try {
      clearAiControlCache();
      const ai = createAi(cfg(p.base, true), db);
      await expect(ai.json(ask)).rejects.toBeInstanceOf(AiUnavailable);
      await expect(ai.json(ask)).rejects.toThrow(/paused/);
      expect(p.calls()).toBe(0);
      expect((await db.query(`SELECT 1 FROM ai_runs`)).rows.length).toBe(0);     // nothing spent, nothing logged as spend

      await writeAiControl(db, { paused: false, dailyUsd: DEFAULT_DAILY_USD }, 'Test Admin');
      const r = await ai.json(ask);
      expect(r.data).toEqual({ answer: 'ok' });
      expect(p.calls()).toBe(1);

      await writeAiControl(db, { paused: true, dailyUsd: DEFAULT_DAILY_USD }, 'Test Admin');
      await expect(ai.json(ask)).rejects.toThrow(/paused/);
      expect(p.calls()).toBe(1);
    } finally { p.close(); clearAiControlCache(); }
  });

  it('stops at the daily ceiling for all AI spending, and defaults are the recommended ones (US$1.50 a day, US$45 a month)', async () => {
    const { db } = await setup();
    await ensureAiPrices(db);
    const p = await provider();
    try {
      clearAiControlCache();
      expect(await readAiControl(db, false, true)).toEqual({ paused: false, dailyUsd: 1.5, monthlyUsd: 45, askPerDay: null });
      expect([DEFAULT_DAILY_USD, DEFAULT_MONTHLY_USD]).toEqual([1.5, 45]);
      expect((await readAiControl(db, true, true)).paused).toBe(true);
      const ai = createAi(cfg(p.base, false), db);
      await on(db, { dailyUsd: 0 });
      await expect(ai.json(ask)).rejects.toThrow(/daily AI limit/);
      expect(p.calls()).toBe(0);
      await on(db);   // no ceiling
      await ai.json(ask);
      expect(p.calls()).toBe(1);
    } finally { p.close(); clearAiControlCache(); }
  });

  it('cost review (1): a model with no price is refused, never run at zero cost; the list prices of 18 Nov 2026 are added', async () => {
    const { db } = await setup();
    const p = await provider();
    try {
      clearAiControlCache();
      await on(db);
      // Before the list prices are added (as on a server set up before this change): gpt-6-luna has no price.
      const luna = createAi(cfg(p.base, false), db);
      await expect(luna.json(ask)).rejects.toThrow('no price set for model gpt-6-luna: add its price in the admin');
      expect(p.calls()).toBe(0);
      const other = createAi(cfg(p.base, false, 'some-new-model'), db);
      await expect(other.json({ ...ask })).rejects.toThrow(/no price set for model some-new-model/);
      await expect(other.raw!({ task: 'lab.benchmark', provider: 'openai', model: 'some-new-model', system: 's', user: 'u', temperature: 0 })).rejects.toThrow(/no price set/);
      await expect(luna.image!({ task: 'news.image', prompt: 'x' })).rejects.toThrow(/no price set for model gpt-image-2/);
      expect(p.calls()).toBe(0);
      expect((await db.query(`SELECT 1 FROM ai_runs`)).rows.length).toBe(0);
      // Start-up adds the two list prices; an admin's own price is never overwritten.
      await db.query(`UPDATE settings SET value = value || '{"gpt-image-2": {"input": 6, "output": 31}}'::jsonb WHERE key = 'ai.prices'`);
      await ensureAiPrices(db);
      const table = (await db.query<any>(`SELECT value FROM settings WHERE key = 'ai.prices'`)).rows[0].value;
      expect(table['gpt-6-luna']).toEqual(LIST_PRICES_2026_11_18['gpt-6-luna']);
      expect(table['gpt-6-luna']).toEqual({ input: 0.10, cached: 0.01, output: 0.50 });
      expect(table['gpt-image-2']).toEqual({ input: 6, output: 31 });
      expect(table['gpt-5-mini']).toBeTruthy();                                              // the earlier table is kept
    } finally { p.close(); clearAiControlCache(); }
  });

  it('cost review (1): every way of calling AI goes through the gate and is counted (text, raw, embeddings, images)', async () => {
    const { db } = await setup();
    await ensureAiPrices(db);
    const p = await provider();
    try {
      clearAiControlCache();
      const ai = createAi(cfg(p.base, false), db);
      // Paused: all four ways refuse before any request.
      await writeAiControl(db, { paused: true, dailyUsd: null }, 'Test Admin');
      for (const call of [() => ai.json(ask), () => ai.raw!({ task: 'lab.benchmark', provider: 'openai', model: 'gpt-6-luna', system: 's', user: 'u', temperature: 0 }),
        () => ai.embed!({ task: 'intel.search', texts: ['a'] }), () => ai.image!({ task: 'news.image', prompt: 'x' })]) await expect(call()).rejects.toThrow(/paused/);
      expect(p.calls()).toBe(0);
      // On: each call is logged with a cost.
      await on(db);
      await ai.json({ ...ask, task: 'intel.extract' });
      await ai.json({ ...ask, task: 'intel.ask' });
      await ai.json({ ...ask, task: 'news.write' });
      await ai.json({ ...ask, task: 'weekly.edit' });
      await ai.json({ ...ask, task: 'experiments.summary' });
      await ai.raw!({ task: 'lab.benchmark', provider: 'openai', model: 'gpt-6-luna', system: 's', user: 'u', temperature: 0 });
      await ai.embed!({ task: 'intel.search', texts: ['a', 'b'] });
      await ai.image!({ task: 'news.image', prompt: 'x' });
      const rows = (await db.query<any>(`SELECT task, model, cost_usd::float AS usd FROM ai_runs ORDER BY id`)).rows;
      expect(rows.map((r) => r.task)).toEqual(['intel.extract', 'intel.ask', 'news.write', 'weekly.edit', 'experiments.summary', 'lab.benchmark', 'intel.search', 'news.image']);
      for (const r of rows) expect(r.usd, r.task).toBeGreaterThan(0);
      // 10,000 in and 2,000 out at 0.10 / 0.50 per million = US$0.002
      expect(rows[0].usd).toBeCloseTo(0.002, 6);
      expect(rows.find((r) => r.task === 'news.image').usd).toBeCloseTo(0.042, 6);            // per image (no token counts)
      expect(rows.find((r) => r.task === 'intel.search').usd).toBeCloseTo(0.00002, 8);
    } finally { p.close(); clearAiControlCache(); }
  });

  it('cost review (2): a monthly ceiling for all AI together, on the current calendar month (UTC)', async () => {
    const { db } = await setup();
    await ensureAiPrices(db);
    const p = await provider();
    try {
      clearAiControlCache();
      const ai = createAi(cfg(p.base, false), db);
      // Spending earlier this month (not today) and last month.
      await db.query(`INSERT INTO ai_runs (task, provider, model, ok, input_tokens, output_tokens, ms, prompt_version, cost_usd, at) VALUES
        ('news.write','openai','gpt-6-luna',true,0,0,1,'v',30, date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'),
        ('news.write','openai','gpt-6-luna',true,0,0,1,'v',500, (date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') - interval '1 hour')`);
      expect(await aiSpentThisMonth(db)).toBe(30);
      await on(db, { monthlyUsd: 30 });
      await expect(ai.json(ask)).rejects.toThrow(/monthly AI limit of \$30 is reached/);
      expect(p.calls()).toBe(0);
      await on(db, { monthlyUsd: 45 });
      await ai.json(ask);
      expect(p.calls()).toBe(1);
      // Saving only the daily limit (an older admin page) keeps the monthly one.
      await writeAiControl(db, { paused: false, dailyUsd: 2 }, 'Test Admin');
      expect((await readAiControl(db, true, true)).monthlyUsd).toBe(45);
    } finally { p.close(); clearAiControlCache(); }
  });

  it('cost review (2, 3): the admin page shows this month\'s spend and saves the monthly ceiling and the Ask limit', async () => {
    const W = { 'x-admin-request': '1' };
    const ctx = await setup();
    const { hashSecret } = await import('../src/crypto.js');
    await ctx.db.query('INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,$2,$3,$4,false)', ['boss@x.org', 'Boss', 'admin', await hashSecret('correct horse battery')]);
    const login = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email: 'boss@x.org', password: 'correct horse battery' }) });
    const cookie = (login.headers.get('set-cookie') ?? '').split(';')[0]!;
    const admin = async (method: string, path: string, body?: unknown) => { const r = await ctx.app.request(`/admin/api${path}`, { method, headers: { 'content-type': 'application/json', cookie, ...W }, body: body === undefined ? undefined : JSON.stringify(body) }); return { status: r.status, data: await r.json() as any }; };
    try {
      clearAiControlCache();
      await ctx.db.query(`INSERT INTO ai_runs (task, provider, model, ok, input_tokens, output_tokens, ms, prompt_version, cost_usd) VALUES ('news.write','openai','gpt-6-luna',true,0,0,1,'v',0.25)`);
      const view = await admin('GET', '/automation');
      expect(view.data.control).toMatchObject({ paused: true, monthlyUsd: 45, dailyUsd: 1.5, spentMonthUsd: 0.25, spentTodayUsd: 0.25 });
      const saved = await admin('PUT', '/automation/ai-control', { paused: true, dailyUsd: 1.5, monthlyUsd: 20, askPerDay: 50 });
      expect(saved.status).toBe(200);
      expect(saved.data).toMatchObject({ paused: true, monthlyUsd: 20, askPerDay: 50, spentMonthUsd: 0.25 });
      expect((await admin('PUT', '/automation/ai-control', { paused: true, dailyUsd: 1, monthlyUsd: -1 })).status).toBe(400);
      // The Ask limit applies: 50 questions today already → refused before any AI is asked.
      for (let i = 0; i < 50; i++) await ctx.db.query(`INSERT INTO ai_runs (task, provider, model, ok, input_tokens, output_tokens, ms, prompt_version, cost_usd) VALUES ('intel.ask','openai','gpt-6-luna',true,0,0,1,'v',0)`);
      clearAiControlCache();
      const r = await ctx.call('POST', '/v1/intel/ask', { question: 'What does the AI Act require?' });
      expect(r.status).toBe(429);
    } finally { clearAiControlCache(); }
  });

  it('QA F3: without AI_START_PAUSED a new server starts paused; the first start stores it and restarts keep the admin\'s choice', async () => {
    const base = { NODE_ENV: 'test', DATABASE_URL: 'pglite://memory', HASH_SECRET: 'x'.repeat(44), REPORT_ENCRYPTION_KEYS: `1:${Buffer.alloc(32, 1).toString('base64')}` };
    expect(loadConfig(base).ai.startPaused).toBe(true);                                    // unset: paused (it used to mean AI on)
    expect(loadConfig({ ...base, AI_START_PAUSED: '' }).ai.startPaused).toBe(true);
    expect(loadConfig({ ...base, AI_START_PAUSED: '1' }).ai.startPaused).toBe(true);
    expect(loadConfig({ ...base, AI_START_PAUSED: 'yes' }).ai.startPaused).toBe(true);
    expect(loadConfig({ ...base, AI_START_PAUSED: '0' }).ai.startPaused).toBe(false);
    expect(loadConfig({ ...base, AI_START_PAUSED: 'false' }).ai.startPaused).toBe(false);
    const { db } = await setup();
    try {
      const first = { paused: true, dailyUsd: DEFAULT_DAILY_USD, monthlyUsd: DEFAULT_MONTHLY_USD, askPerDay: null };
      expect(await ensureAiControl(db, true)).toEqual(first);
      const row = (await db.query<any>(`SELECT value, updated_by FROM settings WHERE key = 'ai.control'`)).rows[0];
      expect(row.value).toEqual(first);
      // The admin switches AI on; a restart with AI_START_PAUSED unset (paused) keeps the admin's choice.
      await writeAiControl(db, { paused: false, dailyUsd: 2 }, 'Test Admin');
      expect(await ensureAiControl(db, true)).toMatchObject({ paused: false, dailyUsd: 2 });
      // And the other way round: AI_START_PAUSED=0 at a restart does not switch on what the admin paused.
      await writeAiControl(db, { paused: true, dailyUsd: 2 }, 'Test Admin');
      expect((await ensureAiControl(db, false)).paused).toBe(true);
    } finally { clearAiControlCache(); }
  });
});
