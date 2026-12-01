// aipolicy 2.0 Phase 4 — operating modes, schedules and the Mode B monthly cycle (docs/AUTOMATION.md). Runs on PGlite
// (npm test) and PostgreSQL (npm run test:pg). AI: a local stand-in for the OpenAI HTTP API only (no provider is
// contacted, no key is used; test-only prices); AI is unpaused only inside these throw-away databases.
import { describe, it, expect, beforeEach } from 'vitest';
import http from 'node:http';
import { z } from 'zod';
import { setup, staffCaller } from './helpers.js';
import { createAi, AiUnavailable } from '../src/ai/llm.js';
import { writeAiControl, clearAiControlCache } from '../src/ai/control.js';
import { clearAiTaskCache } from '../src/ai/tasks.js';
import { writeAiLimits, clearAiLimitsCache } from '../src/ai/limits.js';
import { readBudget, writeBudget, clearBudgetCache } from '../src/ai/budget.js';
import { frequencyOf } from '../src/modules/automation/schedules.js';
import { startCycle, tickCycle, driveCycle, cancelCycle, getCycle, stagesOf, runningCycle } from '../src/jobs/monthly-update-cycle.js';
import { stepsOf, type MuDeps } from '../src/jobs/monthly-update.js';
import type { AiConfig } from '../src/config.js';
import type { Db } from '../src/db.js';

type Ctx = Awaited<ReturnType<typeof setup>>;

/** A stand-in for the OpenAI Responses API: counts requests and answers {"answer":"ok"}. */
function provider() {
  let calls = 0;
  const server = http.createServer((req, res) => {
    let raw = ''; req.on('data', (c) => (raw += c)); req.on('end', () => {
      const body = raw ? JSON.parse(raw) : {};
      calls++;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ id: 'r', object: 'response', model: body.model, status: 'completed',
        output: [{ type: 'message', id: 'm', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: '{"answer":"ok"}', annotations: [] }] }],
        usage: { input_tokens: 10, output_tokens: 5, total_tokens: 15 } }));
    });
  });
  return new Promise<{ base: string; calls: () => number; close: () => void }>((resolve) => server.listen(0, () =>
    resolve({ base: `http://127.0.0.1:${(server.address() as { port: number }).port}`, calls: () => calls, close: () => { server.closeAllConnections?.(); server.close(); } })));
}
const aiCfg = (base: string): AiConfig => ({ enabled: true, startPaused: false, order: ['openai'], openai: { apiKey: 'test-not-a-key', model: 'test-model', baseUrl: `${base}/oa` }, anthropic: { model: 'claude-haiku-5-5' } });
const ask = (task: string) => ({ task, prompt: { name: 't', text: 'Answer.', version: 't' }, input: { q: 'x' }, schema: z.object({ answer: z.string() }), maxTokens: 100 });
/** Test-only prices (US$10 per million tokens; not real prices), AI unpaused, the observatory summaries left off as seeded. */
async function aiOn(db: Db, o: { monthlyCycleShare?: number } = {}) {
  await db.query(`INSERT INTO ai_models (model, provider, input_usd_per_mtok, output_usd_per_mtok, capabilities, available, status, price_confirmed) VALUES ('test-model','openai',10,10,'{text,json}',true,'active',true) ON CONFLICT (model) DO NOTHING`);
  await writeAiControl(db, { paused: false, dailyUsd: null, monthlyUsd: 40 }, 'Test Admin');
  const b = await readBudget(db, true);
  await writeBudget(db, { ...b, safetyMarginUsd: 0, shares: { ...b.shares, ...(o.monthlyCycleShare != null ? { monthlyCycle: o.monthlyCycleShare } : {}) } }, 'Test Admin');
  await writeAiLimits(db, { maxRetries: 0, maxConcurrent: 8 }, 'Test Admin');
  clearAiControlCache(); clearAiTaskCache(); clearBudgetCache(); clearAiLimitsCache();
}
const notFound = (async () => new Response('not here', { status: 404 })) as any;
const deps = (ctx: Ctx, ai: MuDeps['ai'], extra: Partial<MuDeps> = {}): MuDeps => ({ db: ctx.db, cfg: ctx.cfg, ai, mail: async () => {}, fetcher: notFound, stepBudgetMs: 20_000, gapMs: 0, ...extra });
const counters = async (db: Db) => (await db.query<any>(`SELECT scope, reserved_usd::float AS reserved, in_flight FROM ai_budget_counters WHERE ledger = 'operational' ORDER BY scope`)).rows;
const openEntries = async (db: Db) => (await db.query<any>(`SELECT id, state, task FROM ai_ledger_entries WHERE state IN ('reserved','held')`)).rows;

beforeEach(() => { clearAiControlCache(); clearAiTaskCache(); clearBudgetCache(); clearAiLimitsCache(); });

describe('WP4.1 schedules: a frequency increase needs a Super Administrator; an unaffordable one is refused', () => {
  it('increase → awaiting confirmation (Administrator cannot confirm), confirmed by a Super Administrator with the phrase; a decrease applies at once', async () => {
    const ctx = await setup();
    const admin = await staffCaller(ctx, 'admin'), boss = await staffCaller(ctx, 'super_admin'), editor = await staffCaller(ctx, 'editor');
    const list = await (await admin('GET', '/automation/schedules')).json() as any;
    expect(list.targets.filter((t: any) => t.type !== 'workflow').every((t: any) => t.frequency === 'monthly')).toBe(true);   // default: inside the monthly cycle
    expect(list.targets.find((t: any) => t.id === 'daily-news')).toMatchObject({ mode: 'A', frequency: 'daily' });
    expect((await editor('GET', '/automation/schedules')).status).toBe(403);

    const est = await (await admin('POST', '/automation/schedules/estimate', { targetType: 'database', targetId: 'enforcement', frequency: 'weekly' })).json() as any;
    expect(est.estimate).toMatchObject({ currentRunsPerMonth: 1, proposedRunsPerMonth: 4, additionalRuns: 3, increase: true, permitted: true });

    const p = await admin('POST', '/automation/schedules/changes', { targetType: 'database', targetId: 'enforcement', frequency: 'weekly', reason: 'Court decisions move fast' });
    expect(p.status).toBe(202);
    const change = (await p.json() as any).change;
    expect(change).toMatchObject({ status: 'awaiting_confirmation', increase: true, permitted: true });
    expect(change.estimate).toMatchObject({ currentFrequency: 'monthly', proposedFrequency: 'weekly', additionalRuns: 3, remainingBudgetUsd: expect.any(Number), projectedMonthlyUsd: expect.any(Number) });
    expect((await frequencyOf(ctx.db, 'database', 'enforcement')).frequency).toBe('monthly');   // nothing changes before the confirmation

    expect((await admin('POST', `/automation/schedules/changes/${change.id}/confirm`, { confirm: 'confirm cost increase' })).status).toBe(403);
    expect((await boss('POST', `/automation/schedules/changes/${change.id}/confirm`, { confirm: 'yes' })).status).toBe(400);
    const ok = await boss('POST', `/automation/schedules/changes/${change.id}/confirm`, { confirm: 'confirm cost increase', note: 'Fine for now' });
    expect(ok.status).toBe(200);
    expect((await ok.json() as any).change.status).toBe('confirmed');
    expect((await frequencyOf(ctx.db, 'database', 'enforcement')).frequency).toBe('weekly');
    expect((await boss('POST', `/automation/schedules/changes/${change.id}/confirm`, { confirm: 'confirm cost increase' })).status).toBe(409);   // once only

    const down = await admin('POST', '/automation/schedules/changes', { targetType: 'database', targetId: 'enforcement', frequency: 'monthly', reason: 'Back to the cycle' });
    expect(down.status).toBe(200);
    expect((await down.json() as any).change.status).toBe('applied');
    expect((await frequencyOf(ctx.db, 'database', 'enforcement')).frequency).toBe('monthly');

    // Locked: daily news (mode A, WP4.3) and the newsletter (owner rule)
    expect((await admin('POST', '/automation/schedules/changes', { targetType: 'workflow', targetId: 'newsletter', frequency: 'weekly', reason: 'More often' })).status).toBe(409);
    // Every decision is in the activity log
    const log = (await ctx.db.query<any>(`SELECT action FROM admin_audit WHERE action LIKE '%schedule%' ORDER BY id`)).rows.map((r) => r.action);
    expect(log).toEqual(expect.arrayContaining(['proposed a schedule change (cost increase: awaiting a Super Administrator)', 'confirmed a schedule cost increase', 'changed a schedule (lower frequency, applied)']));
  });

  it('a change whose estimate does not fit the budget is refused and recorded; it cannot be confirmed', async () => {
    const ctx = await setup();
    const admin = await staffCaller(ctx, 'admin'), boss = await staffCaller(ctx, 'super_admin');
    // The extraction agent: planning figure US$6 a cycle; weekly = 4 × 6 = 24 a month, above the monthly-cycle share of 14.
    const r = await admin('POST', '/automation/schedules/changes', { targetType: 'agent', targetId: 'collection_extraction', frequency: 'weekly', reason: 'Extract more often' });
    expect(r.status).toBe(409);
    const j = await r.json() as any;
    expect(j.error).toBe('refused');
    expect(j.estimate).toMatchObject({ permitted: false, additionalRuns: 3, additional: { aiUsd: 18 }, plannedShareUsd: expect.any(Number), shareLimitUsd: 14 });
    expect(j.estimate.reasons.join(' ')).toMatch(/above its US\$14/);
    const row = (await ctx.db.query<any>(`SELECT id, status, permitted FROM auto_schedule_changes WHERE target_id = 'collection_extraction'`)).rows[0];
    expect(row).toMatchObject({ status: 'refused', permitted: false });
    expect((await boss('POST', `/automation/schedules/changes/${row.id}/confirm`, { confirm: 'confirm cost increase' })).status).toBe(409);
    expect((await frequencyOf(ctx.db, 'agent', 'collection_extraction')).frequency).toBe('monthly');
    // A cheaper agent's increase fits its share (knowledge engine, manual share US$3: 2 × 0.50).
    const fit = await admin('POST', '/automation/schedules/changes', { targetType: 'agent', targetId: 'knowledge_engine', frequency: 'biweekly', reason: 'Embeddings twice a month' });
    expect(fit.status).toBe(202);
    // A budget already spent: an increase that fits the share in principle but not what remains this month is refused.
    await ctx.db.query(`INSERT INTO ai_budget_counters (ledger, period, scope, spent_usd) VALUES ('operational', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM'), 'share:manual', 3)
      ON CONFLICT (ledger, period, scope) DO UPDATE SET spent_usd = 3`);
    const late = await admin('POST', '/automation/schedules/changes', { targetType: 'agent', targetId: 'knowledge_engine', frequency: 'weekly', reason: 'More often' });
    expect(late.status).toBe(409);
    expect((await late.json() as any).estimate.reasons.join(' ')).toMatch(/does not fit what remains this month/);
  });

  it('turning the monthly cycle schedule on needs a Super Administrator and the phrase; the setting is off by default', async () => {
    const ctx = await setup();
    const admin = await staffCaller(ctx, 'admin'), boss = await staffCaller(ctx, 'super_admin');
    const view = await (await admin('GET', '/automation/cycle')).json() as any;
    expect(view.settings).toMatchObject({ enabled: false, day: 1, rebuildHookUrl: '' });
    expect(view.nextCycleAt).toBeNull();
    const on = { enabled: true, day: 3, hour: 1, reason: 'Start the monthly cycle' };
    expect((await admin('PUT', '/automation/cycle/settings', on)).status).toBe(403);
    expect((await boss('PUT', '/automation/cycle/settings', on)).status).toBe(400);
    expect((await boss('PUT', '/automation/cycle/settings', { ...on, rebuildHookUrl: 'http://insecure.example/hook', confirm: 'confirm cost increase' })).status).toBe(400);
    expect((await boss('PUT', '/automation/cycle/settings', { ...on, confirm: 'confirm cost increase' })).status).toBe(200);
    expect((await admin('PUT', '/automation/cycle/settings', { ...on, hour: 4 })).status).toBe(200);   // a change that is not an increase
    expect((await (await admin('GET', '/automation/cycle')).json() as any).nextCycleAt).not.toBeNull();
    const modes = await (await admin('GET', '/automation/modes')).json() as any;
    expect(modes.jobs.find((j: any) => j.name === 'news-daily').mode).toBe('A');
    expect(modes.jobs.find((j: any) => j.name === 'law-monitor').mode).toBe('B');
    expect(modes.jobs.find((j: any) => j.name === 'retention').mode).toBe('housekeeping');
    expect(modes.tasks.find((t: any) => t.task === 'intel.extract').mode).toBe('B');
  });
});

describe('WP4.2 the AI gateway and the cycle window', () => {
  it('a mode-B task is refused outside a cycle; inside it draws from the ONE cycle reservation; after the shutdown it is refused again and nothing stays reserved', async () => {
    const ctx = await setup();
    await aiOn(ctx.db);
    const p = await provider();
    try {
      const ai = createAi(aiCfg(p.base), ctx.db);
      await expect(ai.json(ask('intel.extract'))).rejects.toThrow(/runs only while a cycle has its AI window open/);
      await expect(ai.json(ask('intel.extract'))).rejects.toBeInstanceOf(AiUnavailable);
      expect(p.calls()).toBe(0);
      await ai.json(ask('news.write'));                                  // mode A is not concerned
      expect(p.calls()).toBe(1);

      const d = deps(ctx, ai);
      const { cycle } = await startCycle(ctx.db, d, { trigger: 'manual', by: 'Test Admin' });
      await tickCycle(ctx.db, d, { budgetMs: 1 });                       // initiation: AI on, budget fits → window open
      let c = (await getCycle(ctx.db, cycle!.id))!;
      expect(c).toMatchObject({ ai_state: 'open', ai_postponed: false });
      expect(c.hold_usd).toBeGreaterThan(0);
      const held = (await ctx.db.query<any>(`SELECT state, reserved_usd::float AS usd FROM ai_ledger_entries WHERE id = $1`, [c.hold_entry_id])).rows[0];
      expect(held).toMatchObject({ state: 'held', usd: c.hold_usd });

      await ai.json(ask('intel.extract'));                               // inside the window
      expect(p.calls()).toBe(2);
      const after = (await ctx.db.query<any>(`SELECT reserved_usd::float AS usd FROM ai_ledger_entries WHERE id = $1`, [c.hold_entry_id])).rows[0];
      expect(after.usd).toBeLessThan(c.hold_usd!);                       // drawn from the hold
      const e = (await ctx.db.query<any>(`SELECT cycle_id::int AS cycle_id, state FROM ai_ledger_entries WHERE task = 'intel.extract'`)).rows;
      expect(e).toEqual([{ cycle_id: c.id, state: 'settled' }]);

      await cancelCycle(ctx.db, c.id, 'Test Admin');
      await driveCycle(ctx.db, d, { maxTicks: 50 });
      c = (await getCycle(ctx.db, c.id))!;
      expect(c).toMatchObject({ status: 'cancelled', ai_state: 'closed' });
      expect(await openEntries(ctx.db)).toEqual([]);                     // every reservation released
      for (const r of await counters(ctx.db)) expect([r.reserved, r.in_flight]).toEqual([0, 0]);
      await expect(ai.json(ask('intel.extract'))).rejects.toThrow(/runs only while a cycle/);
      expect(p.calls()).toBe(2);
    } finally { p.close(); }
  }, 120_000);

  it('a failed budget check postpones the AI stages and informs the administrators; nothing is called', async () => {
    const ctx = await setup();
    await aiOn(ctx.db, { monthlyCycleShare: 1 });                        // the cycle estimate (US$9) does not fit a US$1 share
    await staffCaller(ctx, 'admin', 'Budget Admin');
    const p = await provider();
    try {
      const ai = createAi(aiCfg(p.base), ctx.db);
      const sent: any[] = [];
      const d = deps(ctx, ai, { mail: async (m) => { sent.push(m); } });
      const { cycle } = await startCycle(ctx.db, d, { trigger: 'manual', by: 'Test Admin' });
      await tickCycle(ctx.db, d, { budgetMs: 1 });
      const c = (await getCycle(ctx.db, cycle!.id))!;
      expect(c).toMatchObject({ ai_state: 'not_opened', ai_postponed: true, hold_entry_id: null });
      expect(c.ai_postponed_reason).toMatch(/Budget check failed/);
      expect((await ctx.db.query<any>(`SELECT category FROM sys_alerts WHERE key = $1`, [`budget:cycle:${c.id}:postponed`])).rows).toEqual([{ category: 'budget' }]);
      expect(sent.some((m) => /AI stages postponed/.test(m.subject))).toBe(true);
      const steps = await stepsOf(ctx.db, c.mu_run_id!);
      for (const s of steps.filter((x) => x.kind === 'ai')) expect(s.status).not.toBe('pending');   // the run's AI steps are not run
      await expect(ai.json(ask('intel.extract'))).rejects.toThrow(/runs only while a cycle/);
      await cancelCycle(ctx.db, c.id, 'Test Admin');
      await driveCycle(ctx.db, d, { maxTicks: 50 });
      const stages = await stagesOf(ctx.db, c.id);
      expect(stages.find((s) => s.key === 'initiation')!.result.summary).toMatch(/POSTPONED/);
      expect(p.calls()).toBe(0);
      expect(await openEntries(ctx.db)).toEqual([]);
    } finally { p.close(); }
  }, 120_000);
});

describe('WP4.2 a full monthly cycle on the database, with a stand-in AI provider', () => {
  it('stages 1–10 in order; AI calls only while the window is open, none after; reservations released; nothing published or sent', async () => {
    const ctx = await setup();
    await aiOn(ctx.db);
    await ctx.db.query(`UPDATE countries SET discovered_at = now()`);   // no country discovery due (a real run asks Wikidata)
    // One retrieved document mentioning AI waits for processing: the cycle's extraction stage reads it with AI.
    const doc = (await ctx.db.query<{ id: string }>(`INSERT INTO intel_documents (url, canonical_url, title, state, country, grade, text, content_hash) VALUES ($1,$1,'AI act draft','retrieved','NL','A',$2,'h1') RETURNING id::text AS id`,
      ['https://gov.example.nl/ai-act', 'The government presents a draft law on artificial intelligence. '.repeat(10)])).rows[0]!.id;
    await ctx.db.query(`INSERT INTO intel_jobs (type, document_id, priority, requested_by) VALUES ('process_document', $1, 5, 'test')`, [doc]);
    const p = await provider();
    try {
      const ai = createAi(aiCfg(p.base), ctx.db);
      let clock = new Date();
      const d = deps(ctx, ai, { now: () => clock });
      const { cycle } = await startCycle(ctx.db, d, { trigger: 'manual', by: 'Test Admin' });
      const windowAtCalls: string[] = [];
      let lastCalls = 0;
      await driveCycle(ctx.db, d, { maxTicks: 400, between: async () => {
        if (p.calls() > lastCalls) { windowAtCalls.push((await getCycle(ctx.db, cycle!.id))!.ai_state); lastCalls = p.calls(); }
        // waiting steps are checked again later: move the clock on, as the worker's minutes would
        clock = new Date(clock.getTime() + 30 * 60_000);
        await ctx.db.query(`UPDATE intel_jobs SET run_after = now() WHERE status = 'queued' AND run_after > now()`);
      } });
      const c = (await getCycle(ctx.db, cycle!.id))!;
      expect(await runningCycle(ctx.db)).toBeNull();
      expect(['completed', 'partial']).toContain(c.status);
      expect(c.ai_state).toBe('closed');
      expect(p.calls()).toBeGreaterThan(0);                               // the extraction stage used AI…
      expect(windowAtCalls.every((s) => s === 'open')).toBe(true);        // …only while the window was open
      const runs = (await ctx.db.query<any>(`SELECT at FROM ai_runs WHERE task LIKE 'intel.%'`)).rows;
      for (const r of runs) {
        expect(new Date(r.at).getTime()).toBeGreaterThanOrEqual(new Date(c.ai_opened_at!).getTime());
        expect(new Date(r.at).getTime()).toBeLessThanOrEqual(new Date(c.ai_closed_at!).getTime());
      }
      // the ledger: every request of the cycle attributed to it and settled; the hold released; nothing reserved
      expect(await openEntries(ctx.db)).toEqual([]);
      for (const r of await counters(ctx.db)) expect([r.reserved, r.in_flight]).toEqual([0, 0]);
      expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM ai_ledger_entries WHERE task = 'intel.extract' AND cycle_id = $1 AND cycle_stage = 'processing'`, [c.id])).rows[0].n).toBeGreaterThan(0);
      // stage order: every stage ran, Knowledge Engine → search → analysis
      const stages = await stagesOf(ctx.db, c.id);
      expect(stages.map((s) => s.key)).toEqual(['initiation', 'collection', 'processing', 'verification', 'integration', 'knowledge-sync', 'search-sync', 'analysis', 'newsletter', 'report', 'shutdown', 'site-rebuild']);
      for (const s of stages) expect(['succeeded', 'skipped', 'failed', 'postponed']).toContain(s.status);
      const at = (k: string, f: 'started_at' | 'finished_at') => new Date(stages.find((s) => s.key === k)![f]!).getTime();
      expect(at('knowledge-sync', 'finished_at')).toBeLessThanOrEqual(at('search-sync', 'started_at'));
      expect(at('search-sync', 'finished_at')).toBeLessThanOrEqual(at('analysis', 'started_at'));
      expect(at('integration', 'finished_at')).toBeLessThanOrEqual(at('knowledge-sync', 'started_at'));
      expect(stages.find((s) => s.key === 'knowledge-sync')!.status).toBe('succeeded');
      expect(stages.find((s) => s.key === 'search-sync')!.status).toBe('succeeded');
      expect(stages.find((s) => s.key === 'analysis')!.status).toBe('succeeded');
      expect(stages.find((s) => s.key === 'site-rebuild')).toMatchObject({ status: 'skipped' });   // no hook configured: no call
      // the report: costs per stage, sources, approvals; the observatory datasets were part of the run
      expect(c.report).toMatchObject({ ai: { costs: { totalUsd: expect.any(Number) } }, non_ai_costs: { usd: 0 }, final_costs: expect.any(Object), open_reservations_at_shutdown: 0 });
      const steps = await stepsOf(ctx.db, c.mu_run_id!);
      expect(steps.find((s) => s.key === 'observatory-datasets-collect')).toBeDefined();
      expect(steps.find((s) => s.key === 'ai-extraction')!.status).toBe('succeeded');
      // nothing published, nothing sent: no newsletter edition left the draft states
      expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM newsletter_editions WHERE status IN ('scheduled','sending','distributed')`)).rows[0].n).toBe(0);
      // after the cycle: a mode-B request is refused and the provider is not called
      const before = p.calls();
      await expect(ai.json(ask('intel.extract'))).rejects.toThrow(/runs only while a cycle/);
      expect(p.calls()).toBe(before);
    } finally { p.close(); }
  }, 600_000);
});
