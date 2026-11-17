import { describe, it, expect } from 'vitest';
import http from 'node:http';
import { z } from 'zod';
import { setup } from './helpers.js';
import { createAi, AiUnavailable, loadPrompt } from '../src/ai/llm.js';
import { readAiControl, writeAiControl, clearAiControlCache, DEFAULT_DAILY_USD } from '../src/ai/control.js';
import type { AiConfig } from '../src/config.js';

/** Counts every request that reaches the "provider", so a paused system can be shown to make none. */
function provider() {
  let calls = 0;
  const server = http.createServer((req, res) => {
    let raw = ''; req.on('data', (c) => (raw += c)); req.on('end', () => {
      calls++;
      const body = raw ? JSON.parse(raw) : {};
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ id: 'resp_1', object: 'response', model: body.model, status: 'completed',
        output: [{ type: 'message', id: 'm1', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: '{"answer":"ok"}', annotations: [] }] }],
        usage: { input_tokens: 10, output_tokens: 5, total_tokens: 15 } }));
    });
  });
  return new Promise<{ base: string; calls: () => number; close: () => void }>((resolve) => server.listen(0, () =>
    resolve({ base: `http://127.0.0.1:${(server.address() as { port: number }).port}`, calls: () => calls, close: () => server.close() })));
}
const cfg = (base: string, startPaused: boolean): AiConfig => ({ enabled: true, startPaused, order: ['openai'],
  openai: { apiKey: 'test', model: 'your-openai-model', baseUrl: `${base}/oa` }, anthropic: { model: 'claude-opus-5-5' } });
const ask = { task: 'test.answer', prompt: loadPrompt('news-writer'), input: { q: 'x' }, schema: z.object({ answer: z.string() }) };

describe('AI master control', () => {
  it('a new server that starts paused makes no AI call until an admin switches AI on', async () => {
    const { db } = await setup();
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

  it('stops at the daily ceiling for all AI spending, and defaults are sensible', async () => {
    const { db } = await setup();
    const p = await provider();
    try {
      clearAiControlCache();
      expect(await readAiControl(db, false, true)).toEqual({ paused: false, dailyUsd: DEFAULT_DAILY_USD });
      expect((await readAiControl(db, true, true)).paused).toBe(true);
      const ai = createAi(cfg(p.base, false), db);
      await writeAiControl(db, { paused: false, dailyUsd: 0 }, 'Test Admin');
      await expect(ai.json(ask)).rejects.toThrow(/daily AI limit/);
      expect(p.calls()).toBe(0);
      await writeAiControl(db, { paused: false, dailyUsd: null }, 'Test Admin');   // no ceiling
      await ai.json(ask);
      expect(p.calls()).toBe(1);
    } finally { p.close(); clearAiControlCache(); }
  });
});
