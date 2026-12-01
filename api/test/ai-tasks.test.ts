// M4.7 AI task registry and limits; AI operations kept apart from records (migration 192; docs/AI-TASKS.md).
import { describe, it, expect } from 'vitest';
import http from 'node:http';
import { z } from 'zod';
import { setup, staffCaller } from './helpers.js';
import { createAi, AiUnavailable, loadPrompt, ensureAiPrices } from '../src/ai/llm.js';
import { readAiControl, writeAiControl, clearAiControlCache } from '../src/ai/control.js';
import { readAiTasks, taskFor, writeAiTask, clearAiTaskCache } from '../src/ai/tasks.js';
import { recordAiOperation, decideAiOperation } from '../src/ai/operations.js';
import type { AiConfig } from '../src/config.js';

function provider() {
  let calls = 0;
  const bodies: any[] = [];
  const server = http.createServer((req, res) => {
    let raw = ''; req.on('data', (c) => (raw += c)); req.on('end', () => {
      calls++;
      const body = raw ? JSON.parse(raw) : {};
      bodies.push(body);
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ id: 'resp_1', object: 'response', model: body.model, status: 'completed',
        output: [{ type: 'message', id: 'm1', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: '{"answer":"ok"}', annotations: [] }] }],
        usage: { input_tokens: 10_000, output_tokens: 2_000, total_tokens: 12_000 } }));
    });
  });
  return new Promise<{ base: string; calls: () => number; bodies: any[]; close: () => void }>((resolve) => server.listen(0, () =>
    resolve({ base: `http://127.0.0.1:${(server.address() as { port: number }).port}`, calls: () => calls, bodies, close: () => server.close() })));
}
const cfg = (base: string): AiConfig => ({ enabled: true, startPaused: true, order: ['openai'],
  openai: { apiKey: 'test', model: 'gpt-6-luna', baseUrl: `${base}/oa` }, anthropic: { model: 'claude-opus-5-5' } });
const ask = (task: string) => ({ task, prompt: loadPrompt('news-writer'), input: { q: 'x' }, schema: z.object({ answer: z.string() }), maxTokens: 8000 });

describe('M4.7 AI task registry', () => {
  it('seeds the known tasks with no limit, so behaviour and the master control are unchanged; AI stays paused', async () => {
    const { db } = await setup();
    clearAiTaskCache(); clearAiControlCache();
    const tasks = await readAiTasks(db, true);
    expect(tasks.length).toBeGreaterThanOrEqual(17);
    // No task has a limit. Since migration 268 only daily news (mode A) and the monthly cycle (mode B) start switched on;
    // Ask (C), manual tasks, the Daily Briefing and the two unbuilt tasks start off (aipolicy 2.0, brief 7.5).
    const on = ['news.assess', 'news.write', 'news.verify', 'news.embed', 'intel.extract', 'intel.verify', 'intel.embed', 'weekly.select', 'weekly.write'];
    for (const t of tasks) expect([t.enabled, t.openai_model, t.max_output_tokens, t.daily_usd, t.monthly_usd, t.max_calls_per_day], t.task).toEqual([on.includes(t.task), null, null, null, null, null]);
    expect(Object.fromEntries(tasks.map((t) => [t.task, t.mode]))).toMatchObject({ 'news.write': 'A', 'news.daily': 'A', 'intel.extract': 'B', 'weekly.write': 'B', ask_aipolicy: 'C', 'intel.ask': 'C',
      'intel.search': 'manual', 'experiments.arm2': 'manual', 'news.image': 'manual' });
    for (const off of ['intel.ask', 'intel.search', 'news.daily']) expect(tasks.find((t) => t.task === off)?.enabled, off).toBe(false);
    // prefix matching at a dot only
    expect(taskFor(tasks, 'intel.embed.records')?.task).toBe('intel.embed');
    expect(taskFor(tasks, 'intel.embedding')).toBeNull();
    expect(taskFor(tasks, 'unknown.task')).toBeNull();
    // the master control is not touched by the registry: a new server starts paused with the default ceilings
    expect(await readAiControl(db, true, true)).toEqual({ paused: true, dailyUsd: 1.5, monthlyUsd: 40, askPerDay: null });
  });

  it('a task switched off or at its own limit is refused (ai_unavailable) while other tasks continue; model and token cap apply', async () => {
    const { db } = await setup();
    await ensureAiPrices(db);
    const p = await provider();
    try {
      clearAiTaskCache(); clearAiControlCache();
      // The test switches AI on in its own throw-away database to reach the task gate.
      await writeAiControl(db, { paused: false, dailyUsd: null, monthlyUsd: null }, 'Test Admin');
      await db.query(`UPDATE ai_tasks SET enabled = true WHERE task = 'intel.briefing'`);   // manual task, off by default (migration 268)
      await db.query(`UPDATE ai_models SET price_confirmed = true WHERE model = 'gpt-5-mini'`);  // an August 2025 list price, confirmed for this test
      const ai = createAi(cfg(p.base), db);
      await writeAiTask(db, 'news.write', { enabled: false }, 'test: switch off', 'Test Admin');
      await expect(ai.json(ask('news.write'))).rejects.toBeInstanceOf(AiUnavailable);
      await expect(ai.json(ask('news.write'))).rejects.toThrow(/news.write is switched off/);
      expect(p.calls()).toBe(0);
      await ai.json(ask('news.verify'));                        // another task continues
      expect(p.calls()).toBe(1);

      await writeAiTask(db, 'news.verify', { max_calls_per_day: 1 }, 'test: one call a day', 'Test Admin');
      await expect(ai.json(ask('news.verify'))).rejects.toThrow(/daily call limit of the AI task news.verify/);
      await db.query(`INSERT INTO mb_cycles (period, trigger, requested_by, ai_state, ai_opened_at) VALUES (to_char(now(), 'YYYY-MM'), 'manual', 'test', 'open', now())`);   // a monthly cycle's AI window (mode-B tasks run only inside one, Phase 4)
      await writeAiTask(db, 'intel.extract', { daily_usd: 0.001 }, 'test: tiny budget', 'Test Admin');
      await ai.json(ask('intel.extract'));                      // US$0.002 spent: now over the task budget
      await expect(ai.json(ask('intel.extract'))).rejects.toThrow(/daily limit of the AI task intel.extract/);
      await writeAiTask(db, 'intel.verify', { monthly_usd: 0 }, 'test: none this month', 'Test Admin');
      await expect(ai.json(ask('intel.verify'))).rejects.toThrow(/monthly limit of the AI task intel.verify/);
      // the limits of a prefix row cover the names below it
      await writeAiTask(db, 'intel.briefing', { enabled: false }, 'test', 'Test Admin');
      await expect(ai.json(ask('intel.briefing.country'))).rejects.toThrow(/intel.briefing is switched off/);

      const before = p.calls();
      await writeAiTask(db, 'weekly.write', { openai_model: 'gpt-5-mini', max_output_tokens: 1200 }, 'test: cheaper model', 'Test Admin');
      await ai.json(ask('weekly.write'));
      expect(p.calls()).toBe(before + 1);
      expect(p.bodies.at(-1).model).toBe('gpt-5-mini');
      expect(p.bodies.at(-1).max_output_tokens).toBe(1200);
      // history is append-only, the master control unchanged
      expect((await db.query(`SELECT 1 FROM ai_task_history WHERE changed_by = 'Test Admin'`)).rows.length).toBe(6);
      await expect(db.query(`DELETE FROM ai_task_history`)).rejects.toThrow(/append-only/);
      expect((await readAiControl(db, true, true)).monthlyUsd).toBeNull();
    } finally { p.close(); clearAiControlCache(); clearAiTaskCache(); }
  });

  it('AI operations keep outputs apart from records: output fixed, decision by a person with a reason, final, never deleted', async () => {
    const { db } = await setup();
    const id = await recordAiOperation(db, { task: 'register.suggest', dataset: 'algorithm-register', subject_type: 'algo_systems', subject_id: 'GAR-1', field: 'automation_level', output: { automation_level: 'human_decides_with_support' } });
    await expect(db.query(`UPDATE ai_operations SET output = '{}'::jsonb WHERE id = $1`, [id])).rejects.toThrow(/never edited/);
    await expect(db.query(`UPDATE ai_operations SET state = 'accepted' WHERE id = $1`, [id])).rejects.toThrow(/ai_operation_decided_by_a_person/);
    expect(await decideAiOperation(db, id, 'rejected', 'not stated by the source', 'Test Editor')).toBe(true);
    expect(await decideAiOperation(db, id, 'accepted', 'second try', 'Test Editor')).toBe(false);
    await expect(db.query(`UPDATE ai_operations SET state = 'accepted', decision_note = 'x y z' WHERE id = $1`, [id])).rejects.toThrow(/final/);
    await expect(db.query(`DELETE FROM ai_operations WHERE id = $1`, [id])).rejects.toThrow(/kept/);
  });

  it('admin AI page: administrators only; limits changed with a reason and logged; the master control is read-only there', async () => {
    const ctx = await setup();
    clearAiTaskCache();
    const admin = await staffCaller(ctx, 'admin'), editor = await staffCaller(ctx, 'editor');
    expect((await editor('GET', '/automation/ai/tasks')).status).toBe(403);
    const r = await admin('GET', '/automation/ai/tasks');
    expect(r.status).toBe(200);
    const j: any = await r.json();
    expect(j.control).toMatchObject({ paused: true, editable_here: false });
    expect(j.tasks.find((t: any) => t.task === 'news.write').usage).toEqual({ dayUsd: 0, monthUsd: 0, dayCalls: 0 });
    expect((await admin('PUT', '/automation/ai/tasks/news.write', { enabled: false })).status).toBe(400);              // a reason is required
    expect((await admin('PUT', '/automation/ai/tasks/news.write', { paused: false, reason: 'try' })).status).toBe(400); // the master switch is not here
    expect((await admin('PUT', '/automation/ai/tasks/news.write', { openai_model: 'unpriced-model', reason: 'try' })).status).toBe(400);
    const ok = await admin('PUT', '/automation/ai/tasks/news.write', { daily_usd: 0.5, reason: 'limit news drafting' });
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as any).daily_usd).toBe(0.5);
    expect((await admin('PUT', '/automation/ai/tasks/nope.task', { daily_usd: 1, reason: 'x y z' })).status).toBe(404);
    expect((await ctx.db.query(`SELECT 1 FROM admin_audit WHERE action = 'changed an AI task limit'`)).rows.length).toBe(1);
    const ops: any = await (await admin('GET', '/automation/ai/operations')).json();
    expect(ops).toEqual({ items: [], counts: {} });
    expect((await readAiControl(ctx.db, true, true)).paused).toBe(true);
  });
});
