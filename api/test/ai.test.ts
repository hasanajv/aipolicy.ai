import { describe, it, expect } from 'vitest';
import http from 'node:http';
import { z } from 'zod';
import { setup } from './helpers.js';
import { createAi, providerSchema, loadPrompt } from '../src/ai/llm.js';
import { quoteIn, unknownNumbers, numbersOf } from '../src/ai/grounding.js';
import type { AiConfig } from '../src/config.js';

/** A local stand-in for both providers' HTTP APIs, so the official SDKs run for real. */
function mockProviders(opts: { openai: 'fail' | 'ok'; anthropic: 'ok' | 'refusal' }) {
  const seen: { path: string; body: any }[] = [];
  const server = http.createServer((req, res) => {
    let raw = ''; req.on('data', (c) => (raw += c)); req.on('end', () => {
      const body = raw ? JSON.parse(raw) : null; seen.push({ path: req.url!, body });
      res.setHeader('content-type', 'application/json');
      if (req.url!.startsWith('/oa/responses')) {
        if (opts.openai === 'fail') { res.statusCode = 400; return res.end(JSON.stringify({ error: { message: 'bad model', type: 'invalid_request_error' } })); }
        return res.end(JSON.stringify({ id: 'resp_1', object: 'response', model: body.model, status: 'completed', output: [{ type: 'message', id: 'm1', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: '{"answer":"from openai"}', annotations: [] }] }], usage: { input_tokens: 10, output_tokens: 5, total_tokens: 15 } }));
      }
      if (req.url!.startsWith('/an/v1/messages')) {
        const refusal = opts.anthropic === 'refusal';
        return res.end(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', model: body.model, content: refusal ? [] : [{ type: 'text', text: '{"answer":"from claude"}' }], stop_reason: refusal ? 'refusal' : 'end_turn', stop_sequence: null, stop_details: refusal ? { type: 'refusal', category: null, explanation: null } : null, usage: { input_tokens: 20, output_tokens: 7 } }));
      }
      res.statusCode = 404; res.end('{}');
    });
  });
  return new Promise<{ base: string; seen: typeof seen; close: () => void }>((resolve) => server.listen(0, () => {
    const port = (server.address() as { port: number }).port;
    resolve({ base: `http://127.0.0.1:${port}`, seen, close: () => server.close() });
  }));
}
const cfgFor = (base: string): AiConfig => ({ enabled: true, order: ['openai', 'anthropic'],
  openai: { apiKey: 'test', model: 'your-openai-model', baseUrl: `${base}/oa` }, anthropic: { apiKey: 'test', model: 'claude-opus-5-5', baseUrl: `${base}/an` } });
const schema = z.object({ answer: z.string() });
/** The models of these tests get a price in the model catalogue: a model with no price is refused by the gateway.
 *  Test-only prices; the benchmark task (off by default since migration 268) is switched on in this throw-away database. */
const priced = async (db: Awaited<ReturnType<typeof setup>>['db']) => {
  await db.query(`INSERT INTO ai_models (model, provider, input_usd_per_mtok, output_usd_per_mtok, available, status, price_confirmed) VALUES
    ('your-openai-model','openai',1,2,true,'active',true), ('claude-opus-5-5','anthropic',4,20,true,'active',true), ('claude-haiku-5-5','anthropic',1,2,true,'active',true),
    ('gpt-4o','openai',2.5,10,true,'active',true), ('gpt-5-mini','openai',1,2,true,'active',true), ('cheap-claude','anthropic',0.5,1,true,'active',true)
    ON CONFLICT (model) DO UPDATE SET input_usd_per_mtok = EXCLUDED.input_usd_per_mtok, output_usd_per_mtok = EXCLUDED.output_usd_per_mtok, available = true, price_confirmed = true`);
  await db.query(`UPDATE ai_tasks SET enabled = true WHERE task = 'experiments.arm2'`);
};

describe('AI layer', () => {
  it('no automatic escalation: after the primary model fails, a more expensive provider is never tried; only an assigned, equal-or-cheaper fallback is', async () => {
    const { db } = await setup(); await priced(db);
    const m = await mockProviders({ openai: 'fail', anthropic: 'ok' });
    try {
      const ai = createAi(cfgFor(m.base), db);
      // 1. No fallback assigned: the failure is recorded and the request stops; Claude (dearer) is never called.
      await expect(ai.json({ task: 'test.answer', prompt: loadPrompt('news-writer'), input: { q: 'x' }, schema })).rejects.toThrow(/no fallback model is assigned/);
      expect(m.seen.filter((s) => s.path.startsWith('/an'))).toHaveLength(0);
      expect((await db.query<any>(`SELECT provider, ok, ledger_entry_id IS NOT NULL AS metered FROM ai_runs ORDER BY id`)).rows).toEqual([{ provider: 'openai', ok: false, metered: true }]);
      // The SDK makes no retry of its own (a 400 is not retried by the gateway either): one request reached the provider.
      expect(m.seen.filter((s) => s.path.startsWith('/oa'))).toHaveLength(1);
      // 2. A more expensive fallback cannot be used even if it is assigned in the catalogue.
      await db.query(`UPDATE ai_models SET fallback_model = 'claude-opus-5-5' WHERE model = 'your-openai-model'`);
      const ai2 = createAi(cfgFor(m.base), db);
      await expect(ai2.json({ task: 'test.answer', prompt: loadPrompt('news-writer'), input: { q: 'x' }, schema })).rejects.toThrow(/no automatic escalation/);
      expect(m.seen.filter((s) => s.path.startsWith('/an'))).toHaveLength(0);
      // 3. An equal-or-cheaper fallback assigned by an administrator is used.
      await db.query(`UPDATE ai_models SET fallback_model = 'cheap-claude' WHERE model = 'your-openai-model'`);
      const ai3 = createAi({ ...cfgFor(m.base), anthropic: { apiKey: 'test', model: 'claude-opus-5-5', baseUrl: `${m.base}/an` } }, db);
      const r = await ai3.json({ task: 'test.answer', prompt: loadPrompt('news-writer'), input: { q: 'x' }, schema });
      expect(r).toEqual(expect.objectContaining({ data: { answer: 'from claude' }, provider: 'anthropic', model: 'cheap-claude' }));
      const sent = m.seen.find((s) => s.path.startsWith('/an'))!.body;
      expect(sent.model).toBe('cheap-claude');
      expect(sent.output_config.format.type).toBe('json_schema');
      expect(sent).not.toHaveProperty('fallbacks');                     // no server-side switch to another model either
      const oa = m.seen.find((s) => s.path.startsWith('/oa'))!.body;
      expect(oa.text.format).toEqual(expect.objectContaining({ type: 'json_schema', strict: true }));
    } finally { m.close(); }
  });

  it('uses the primary provider when it works, and treats a refusal as a failure', async () => {
    const { db } = await setup(); await priced(db);
    const m = await mockProviders({ openai: 'ok', anthropic: 'refusal' });
    try {
      const ai = createAi(cfgFor(m.base), db);
      expect((await ai.json({ task: 't', prompt: loadPrompt('news-writer'), input: {}, schema })).provider).toBe('openai');
      const onlyClaude = createAi({ ...cfgFor(m.base), order: ['anthropic'] }, db);
      await expect(onlyClaude.json({ task: 't', prompt: loadPrompt('news-writer'), input: {}, schema })).rejects.toThrow(/refused/);
    } finally { m.close(); }
  });

  it('builds strict provider schemas', () => {
    const s = providerSchema(z.object({ a: z.string().max(5), b: z.array(z.object({ c: z.number().min(1) })).max(3), d: z.string().nullable() }));
    expect(JSON.stringify(s)).not.toMatch(/maxLength|minimum|maxItems|\$schema/);
    expect(s).toEqual(expect.objectContaining({ additionalProperties: false, required: ['a', 'b', 'd'] }));
  });
});

describe('grounding checks', () => {
  const src = 'The Commission adopted the “Code of Practice” on 10 July 2025. Fines reach €35 million or 7% of turnover.';
  it('accepts exact quotes regardless of typography and spacing', () => {
    expect(quoteIn('adopted the "Code of Practice"  on 10 July 2025', src)).toBe(true);
    expect(quoteIn('adopted the Code of Conduct on 10 July 2025', src)).toBe(false);
    expect(quoteIn('short', src)).toBe(false);
  });
  it('flags numbers that are not in the sources', () => {
    expect(numbersOf('in 2025, 7% and 35 million')).toEqual(['2025', '7%', '35']);
    expect(unknownNumbers('Fines of €35 million or 7% from July 2025', [src])).toEqual([]);
    expect(unknownNumbers('Fines of €40 million or 6% from 2026', [src])).toEqual(['40', '6%', '2026']);
  });
});

describe('raw calls for research benchmarks (pre-launch review)', () => {
  it('gives a reasoning model room to think on top of the limit for its answer, and leaves other models exactly as asked', async () => {
    const { RAW_REASONING_HEADROOM } = await import('../src/ai/llm.js');
    const { db } = await setup(); await priced(db);
    const m = await mockProviders({ openai: 'ok', anthropic: 'ok' });
    try {
      const ai = createAi(cfgFor(m.base), db);
      const thinking = await ai.raw!({ task: 'experiments.arm2', provider: 'openai', model: 'gpt-5-mini', system: 's', user: 'u', temperature: 0.7, maxTokens: 600 });
      const plain = await ai.raw!({ task: 'experiments.arm2', provider: 'openai', model: 'gpt-4o', system: 's', user: 'u', temperature: 0.7, maxTokens: 600 });
      const [a, b] = m.seen.filter((s) => s.path.startsWith('/oa')).map((s) => s.body);
      expect(a.max_output_tokens).toBe(600 + RAW_REASONING_HEADROOM);
      expect(a).not.toHaveProperty('temperature');
      expect(thinking.temperatureApplied).toBe(false);
      expect(b.max_output_tokens).toBe(600);
      expect(b.temperature).toBe(0.7);
      expect(plain.temperatureApplied).toBe(true);
    } finally { m.close(); }
  });
});
