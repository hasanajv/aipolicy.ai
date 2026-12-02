// aipolicy 2.0 Phase 1 — financial safeguards (docs/COST-CONTROLS.md; brief Part VI and Part XII.D/E). Runs on PGlite
// (npm test) and on real PostgreSQL (npm run test:pg). Uses a local stand-in for the OpenAI HTTP API only: no provider
// is contacted, no key is used, and AI stays paused everywhere except inside these throw-away databases.
import { describe, it, expect, beforeEach } from 'vitest';
import http from 'node:http';
import fs from 'node:fs';
import { z } from 'zod';
import { setup, staffCaller, reader, entitle } from './helpers.js';
import { createAi, forAccount, AiUnavailable, BudgetRefused, DuplicateRequest, LimitExceeded, type Ai } from '../src/ai/llm.js';
import { writeAiControl, clearAiControlCache } from '../src/ai/control.js';
import { clearAiTaskCache } from '../src/ai/tasks.js';
import { writeAiLimits, clearAiLimitsCache } from '../src/ai/limits.js';
import { readBudget, writeBudget, clearBudgetCache, reserve, settle, routeOf, ledgerStatus, notifyThresholds, type Route } from '../src/ai/budget.js';
import { hasEntitlement } from '../src/account/entitlements.js';
import { arm2Settings, ARM2_DEFAULT_MAX_USD } from '../src/experiments/arm2.js';
import type { AiConfig } from '../src/config.js';
import type { Db } from '../src/db.js';

/** A stand-in for the OpenAI Responses and embeddings APIs: counts requests, answers after `delay` ms. */
function provider(o: { delay?: number; status?: number; usage?: { input: number; output: number } } = {}) {
  let calls = 0, embeds = 0;
  const server = http.createServer((req, res) => {
    let raw = ''; req.on('data', (c) => (raw += c)); req.on('end', () => {
      const body = raw ? JSON.parse(raw) : {};
      const isEmbed = (req.url ?? '').includes('/embeddings');
      if (isEmbed) embeds++; else calls++;
      setTimeout(() => {
        if (res.destroyed) return;
        res.setHeader('content-type', 'application/json');
        if (o.status) { res.statusCode = o.status; return res.end(JSON.stringify({ error: { message: 'stand-in failure', type: 'server_error' } })); }
        if (isEmbed) return res.end(JSON.stringify({ object: 'list', model: body.model, data: (body.input as string[]).map((_, i) => ({ object: 'embedding', index: i, embedding: Array(1536).fill(0.01) })), usage: { prompt_tokens: 10, total_tokens: 10 } }));
        res.end(JSON.stringify({ id: 'r', object: 'response', model: body.model, status: 'completed',
          output: [{ type: 'message', id: 'm', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: '{"answer":"ok"}', annotations: [] }] }],
          usage: { input_tokens: o.usage?.input ?? 10, output_tokens: o.usage?.output ?? 5, total_tokens: 15 } }));
      }, o.delay ?? 0);
    });
  });
  return new Promise<{ base: string; calls: () => number; embeds: () => number; close: () => void }>((resolve) => server.listen(0, () =>
    resolve({ base: `http://127.0.0.1:${(server.address() as { port: number }).port}`, calls: () => calls, embeds: () => embeds, close: () => { server.closeAllConnections?.(); server.close(); } })));
}
const cfg = (base: string): AiConfig => ({ enabled: true, startPaused: false, order: ['openai'], openai: { apiKey: 'test-not-a-key', model: 'test-model', baseUrl: `${base}/oa`, embedModel: 'test-embed' }, anthropic: { model: 'claude-opus-5-5' } });
const prompt = { name: 't', text: 'Answer.', version: 't' };
const q = (task: string, extra: Record<string, unknown> = {}) => ({ task, prompt, input: { q: 'x' }, schema: z.object({ answer: z.string() }), maxTokens: 100, ...extra });
/** Test-only prices: US$1,000 per million tokens (US$0.001 a token), so the arithmetic is visible. Not real prices. */
async function prepare(db: Db, o: { cap?: number; margin?: number; shares?: Partial<{ dailyNews: number; monthlyCycle: number; newsletter: number; manual: number }> } = {}) {
  await db.query(`INSERT INTO ai_models (model, provider, input_usd_per_mtok, output_usd_per_mtok, capabilities, available, status, price_confirmed) VALUES ('test-model','openai',1000,1000,'{text,json}',true,'active',true),
    ('test-embed','openai',1000,0,'{embeddings}',true,'active',true) ON CONFLICT (model) DO NOTHING`);
  await db.query(`UPDATE ai_tasks SET enabled = true`);
  await writeAiControl(db, { paused: false, dailyUsd: null, monthlyUsd: o.cap ?? 40 }, 'Test Admin');
  const b = await readBudget(db, true);
  await writeBudget(db, { ...b, safetyMarginUsd: o.margin ?? 0, shares: { ...b.shares, ...(o.shares ?? {}) } }, 'Test Admin');
  await writeAiLimits(db, { maxRetries: 0, maxConcurrent: 32, askConcurrentPerUser: 8 }, 'Test Admin');
  clearAiControlCache(); clearAiTaskCache(); clearBudgetCache(); clearAiLimitsCache();
}
const counter = async (db: Db, ledger: string, scope = 'global') => (await db.query<any>(`SELECT spent_usd::float AS spent, reserved_usd::float AS reserved, in_flight FROM ai_budget_counters WHERE ledger = $1 AND scope = $2`, [ledger, scope])).rows[0];
const route = (task: string, o: Partial<Route> = {}): Route => ({ ...routeOf(task, null), ...o });

beforeEach(() => { clearAiControlCache(); clearAiTaskCache(); clearBudgetCache(); clearAiLimitsCache(); });

describe('XII.E operational ledger (US$40, atomic reservations)', () => {
  it('parallel requests cannot overspend: exactly the requests that fit are reserved (nonessential: up to 85 %), the rest refused before any call', async () => {
    const { db } = await setup();
    await prepare(db, { cap: 1 });                         // US$1 cap, no margin: each request reserves (22 + 100) × $0.001 = $0.122
    const p = await provider({ delay: 150 });
    try {
      const ai = createAi(cfg(p.base), db);
      const out = await Promise.allSettled(Array.from({ length: 12 }, () => ai.json(q('test.parallel'))));
      const ok = out.filter((r) => r.status === 'fulfilled').length;
      const refused = out.filter((r) => r.status === 'rejected' && (r.reason as Error) instanceof BudgetRefused);
      // A nonessential task stops at 85 %: 6 × 0.122 = 0.732 < 0.85 lets a 7th start (0.854); the 8th is refused.
      expect(ok).toBe(7);
      expect(refused).toHaveLength(5);
      expect(p.calls()).toBe(7);                            // refused requests never reached the provider
      const c = await counter(db, 'operational');
      expect(c.reserved).toBe(0);                           // every reservation released after reconciliation
      expect(c.spent).toBeCloseTo(7 * 0.015, 6);            // actual cost from the provider's usage (10 in + 5 out)
      expect(c.in_flight).toBe(0);
      const e = (await db.query<any>(`SELECT state, count(*)::int AS n, sum(actual_usd)::float AS usd FROM ai_ledger_entries GROUP BY state`)).rows;
      expect(e).toEqual([{ state: 'settled', n: 7, usd: expect.closeTo(0.105, 6) }]);
    } finally { p.close(); }
  });

  it('reservations at the database level are atomic: 40 parallel reservations of US$1 against a US$10 cap → exactly 10', async () => {
    const { db } = await setup();
    await prepare(db, { cap: 10, shares: { manual: 10, dailyNews: 10, monthlyCycle: 0, newsletter: 0 } });
    const lim = { maxConcurrent: 64 } as any;
    const { readAiLimits } = await import('../src/ai/limits.js');
    const limits = { ...(await readAiLimits(db, true)), ...lim };
    const out = await Promise.allSettled(Array.from({ length: 40 }, () => reserve(db, { route: route('x.atomic', { essential: true, essentialAuthorised: true }), provider: 'openai', model: 'test-model', estimateUsd: 1, limits })));
    expect(out.filter((r) => r.status === 'fulfilled')).toHaveLength(10);
    expect((await counter(db, 'operational')).reserved).toBe(10);
    // failure releases: settling with no cost frees the whole reservation; no negative balance
    for (const r of out) if (r.status === 'fulfilled') await settle(db, r.value, 0, { error: 'provider error' });
    const c = await counter(db, 'operational');
    expect([c.reserved, c.spent, c.in_flight]).toEqual([0, 0, 0]);
    expect((await db.query<any>(`SELECT DISTINCT state FROM ai_ledger_entries`)).rows).toEqual([{ state: 'released' }]);
  });

  it('a failed request releases its reservation; a timed-out one is charged at its estimate, flagged, retried only on the same model', async () => {
    const { db } = await setup();
    await prepare(db);
    const fail = await provider({ status: 500 });
    try {
      const ai = createAi(cfg(fail.base), db);
      await expect(ai.json(q('test.fail'))).rejects.toThrow(/AI request failed/);
      const c = await counter(db, 'operational');
      expect([c.reserved, c.spent]).toEqual([0, 0]);
      expect((await db.query<any>(`SELECT state, error IS NOT NULL AS failed FROM ai_ledger_entries`)).rows).toEqual([{ state: 'released', failed: true }]);
    } finally { fail.close(); }
    const slow = await provider({ delay: 2_000 });
    try {
      await writeAiLimits(db, { maxRetries: 1 }, 'Test Admin'); clearAiLimitsCache();
      const ai = createAi(cfg(slow.base), db);
      await expect(ai.json(q('test.timeout', { timeoutMs: 200 }))).rejects.toThrow(/AI request failed/);
      expect(slow.calls()).toBe(2);                                                   // one bounded retry (maxRetries 1), the SDK's own retries off
      const runs = (await db.query<any>(`SELECT ok, cost_estimated, input_tokens, output_tokens, cost_usd::float AS usd, model FROM ai_runs WHERE task = 'test.timeout' ORDER BY id`)).rows;
      expect(runs).toHaveLength(2);
      for (const r of runs) expect(r).toMatchObject({ ok: false, cost_estimated: true, output_tokens: 100, model: 'test-model', usd: expect.closeTo(0.122, 6) });
      const e = (await db.query<any>(`SELECT state, reserved_usd::float AS reserved, actual_usd::float AS actual FROM ai_ledger_entries WHERE task = 'test.timeout'`)).rows[0];
      expect(e).toMatchObject({ state: 'settled', reserved: expect.closeTo(0.244, 6), actual: expect.closeTo(0.244, 6) });   // one reservation for both attempts
      expect((await counter(db, 'operational')).reserved).toBe(0);
    } finally { slow.close(); }
  });

  it('thresholds 85/95/100 %: nonessential stops, then only authorised essential tasks, then a hard stop; an alert at each threshold', async () => {
    const { db } = await setup();
    await prepare(db, { cap: 40, margin: 0, shares: { manual: 0, dailyNews: 40, monthlyCycle: 0, newsletter: 0 } });
    const { readAiLimits } = await import('../src/ai/limits.js');
    const limits = await readAiLimits(db, true);
    const spend = async (usd: number) => { const r = await reserve(db, { route: route('x.seed', { workflow: 'daily_news', essential: true, essentialAuthorised: true }), provider: 'openai', model: 'test-model', estimateUsd: usd, limits }); await settle(db, r, usd); };
    const tryIt = (o: Partial<Route>) => reserve(db, { route: route('x.try', { workflow: 'daily_news', ...o }), provider: 'openai', model: 'test-model', estimateUsd: 0.01, limits });
    await spend(20.4);                                                                  // 51 %
    await notifyThresholds(db);
    expect((await db.query<any>(`SELECT key FROM sys_alerts WHERE category = 'budget' ORDER BY key`)).rows.map((r) => r.key.split(':').pop())).toEqual(['50']);
    await spend(14);                                                                    // 86 %
    await expect(tryIt({ essential: false })).rejects.toMatchObject({ code: 'nonessential_stopped' });
    await settle(db, await tryIt({ essential: true }), 0.01);                           // essential still runs
    await spend(4);                                                                     // 96 %
    await expect(tryIt({ essential: true })).rejects.toMatchObject({ code: 'essential_only' });
    await settle(db, await tryIt({ essential: true, essentialAuthorised: true }), 0.01); // authorised essential still runs
    await spend(1.58);                                                                  // 100 %
    await expect(tryIt({ essential: true, essentialAuthorised: true })).rejects.toMatchObject({ code: 'hard_stop' });
    const alerts = (await db.query<any>(`SELECT key, severity FROM sys_alerts WHERE category = 'budget' ORDER BY key`)).rows;
    expect(alerts.map((a) => a.key.split(':').pop()).sort((a: string, b: string) => Number(a) - Number(b))).toEqual(['50', '70', '85', '95', '100']);
    // the health checks report the same alerts (so the system-health job keeps them open and e-mails each once)
    const { platformChecks } = await import('../src/modules/health/report.js');
    expect((await platformChecks(db)).filter((c) => c.category === 'budget')).toHaveLength(5);
    const st = await ledgerStatus(db);
    expect(st.operational).toMatchObject({ capUsd: 40, level: 'hard_stop' });
  });

  it('the safety margin stops new requests before the nominal cap; the shares never let one area spend another\'s', async () => {
    const { db } = await setup();
    await prepare(db, { cap: 10, margin: 2, shares: { manual: 1, dailyNews: 9 } });
    const { readAiLimits } = await import('../src/ai/limits.js');
    const limits = await readAiLimits(db, true);
    const r = (workflow: string | null, usd: number) => reserve(db, { route: route('x', { workflow, essential: true, essentialAuthorised: true }), provider: 'openai', model: 'test-model', estimateUsd: usd, limits });
    await expect(r('daily_news', 8.5)).rejects.toMatchObject({ code: 'operational_cap' });   // 8.5 > 10 − 2
    await settle(db, await r('daily_news', 7.9), 7.9);
    await expect(r(null, 0.5)).rejects.toMatchObject({ code: 'operational_cap' });            // only 0.1 left before the margin
    // A fresh month for the share test.
    const { db: db2 } = await setup();
    await prepare(db2, { cap: 10, margin: 0, shares: { manual: 1, dailyNews: 9 } });
    const r2 = (workflow: string | null, usd: number) => reserve(db2, { route: route('x', { workflow }), provider: 'openai', model: 'test-model', estimateUsd: usd, limits });
    await settle(db2, await r2(null, 0.9), 0.9);                                             // manual share: 0.9 of 1
    await expect(r2('research_lab', 0.2)).rejects.toMatchObject({ code: 'operational_share' });
    await settle(db2, await r2('daily_news', 0.2), 0.2);                                     // daily news has its own share
  });

  it('global controls: all operational AI off, daily news off, monthly update postponed, manual approval; none can switch AI on', async () => {
    const { db } = await setup();
    await prepare(db);
    const p = await provider();
    try {
      const ai = createAi(cfg(p.base), db);
      const set = async (c: Record<string, unknown>) => { const b = await readBudget(db, true); await writeBudget(db, { ...b, controls: { ...b.controls, ...c } as any }, 'Test Admin'); clearBudgetCache(); };
      await db.query(`INSERT INTO mb_cycles (period, trigger, requested_by, ai_state, ai_opened_at) VALUES (to_char(now(), 'YYYY-MM'), 'manual', 'test', 'open', now())`);   // a monthly cycle's AI window (mode-B tasks run only inside one, Phase 4)
      await set({ dailyNewsOff: true });
      await expect(ai.json(q('news.write'))).rejects.toMatchObject({ code: 'switched_off' });
      await ai.json(q('intel.extract'));                                                     // other workflows continue
      await set({ dailyNewsOff: false, monthlyUpdatePostponedUntil: '2999-01-01' });
      await expect(ai.json(q('intel.extract'))).rejects.toThrow(/postponed until 2999-01-01/);
      await expect(ai.json(q('weekly.write'))).rejects.toThrow(/postponed/);
      await ai.json(q('news.write'));
      await set({ monthlyUpdatePostponedUntil: null, requireManualApproval: true });
      await expect(ai.json(q('news.write'))).rejects.toMatchObject({ code: 'manual_approval' });
      await db.query(`UPDATE ai_tasks SET approved_until = now() + interval '1 hour' WHERE task = 'news.write'`); clearAiTaskCache();
      await ai.json(q('news.write'));
      await set({ requireManualApproval: false, operationalOff: true });
      await expect(ai.json(q('news.assess'))).rejects.toMatchObject({ code: 'switched_off' });
      expect(p.calls()).toBe(3);
      // The pause stays the owner's: no control above unpauses AI.
      await writeAiControl(db, { paused: true, dailyUsd: null }, 'Test Admin'); clearAiControlCache();
      await set({ operationalOff: false });
      await expect(ai.json(q('news.assess'))).rejects.toThrow(/paused/);
    } finally { p.close(); }
  });

  it('token, document and batch limits refuse before any call; an idempotency key prevents a second execution and a second bill', async () => {
    const { db } = await setup();
    await prepare(db);
    const p = await provider();
    try {
      await writeAiLimits(db, { maxInputTokens: 100, maxRecordsPerBatch: 2, maxDocumentsPerRequest: 1 }, 'Test Admin'); clearAiLimitsCache();
      const ai = createAi(cfg(p.base), db);
      await expect(ai.json({ ...q('test.big'), input: { text: 'x'.repeat(2_000) } })).rejects.toBeInstanceOf(LimitExceeded);
      await expect(ai.json({ ...q('test.docs'), documents: [10, 10] })).rejects.toThrow(/documents in one request/);
      await expect(ai.json({ ...q('test.batch'), records: 3 })).rejects.toThrow(/records in one batch/);
      await expect(ai.embed!({ task: 'news.embed', texts: ['a', 'b', 'c'] })).rejects.toBeInstanceOf(LimitExceeded);
      expect(p.calls() + p.embeds()).toBe(0);
      // output tokens are capped by the gateway's limit
      await writeAiLimits(db, { maxInputTokens: 60000, maxOutputTokens: 150 }, 'Test Admin'); clearAiLimitsCache();
      await ai.json({ ...q('test.out'), maxTokens: 5000, idempotencyKey: 'job-0001-abc' });
      await expect(ai.json({ ...q('test.out'), idempotencyKey: 'job-0001-abc' })).rejects.toBeInstanceOf(DuplicateRequest);
      expect(p.calls()).toBe(1);
      expect((await db.query(`SELECT 1 FROM ai_ledger_entries WHERE idempotency_key = 'job-0001-abc'`)).rows).toHaveLength(1);
    } finally { p.close(); }
  });

  it('a model outside the catalogue (missing, unavailable or disabled) is refused; costs are attributed to workflow, agent, pillar, provider and model', async () => {
    const { db } = await setup();
    await prepare(db);
    const p = await provider();
    try {
      await db.query(`UPDATE ai_models SET available = false WHERE model = 'test-model'`);
      await expect(createAi(cfg(p.base), db).json(q('news.write'))).rejects.toThrow(/no price set for model test-model/);
      await db.query(`UPDATE ai_models SET available = true, status = 'disabled' WHERE model = 'test-model'`);
      await expect(createAi(cfg(p.base), db).json(q('news.write'))).rejects.toThrow(/no price set/);
      expect(p.calls()).toBe(0);
      await db.query(`UPDATE ai_models SET status = 'active' WHERE model = 'test-model'`);
      await createAi(cfg(p.base), db).json(q('news.write'));
      expect((await db.query<any>(`SELECT ledger, task, workflow, agent, pillar, provider, model FROM ai_ledger_entries`)).rows[0])
        .toEqual({ ledger: 'operational', task: 'news.write', workflow: 'daily_news', agent: 'daily_news', pillar: '6', provider: 'openai', model: 'test-model' });
    } finally { p.close(); }
  });
});

describe('XII.D Ask aipolicy ledger (paying subscribers, US$3 a month, revenue-backed)', () => {
  it('entitlement on the server: free, unpaid, expired, cancelled and refunded accounts have none; an active paid one has', async () => {
    const ctx = await setup();
    const free = await reader(ctx, undefined, false);
    expect(await hasEntitlement(ctx.db, free.id, 'ask_aipolicy')).toBe(false);
    const cases: [string, Parameters<typeof entitle>[2], boolean][] = [
      ['unpaid', { payment: 'failed' }, false], ['incomplete', { status: 'incomplete', payment: null }, false], ['past due', { status: 'past_due' }, false],
      ['expired', { expired: true }, false], ['cancelled', { status: 'cancelled' }, false], ['refunded', { payment: 'refunded' }, false],
      ['plan without Ask', { features: ['downloads'] }, false], ['active and paid', {}, true]];
    for (const [label, o, want] of cases) {
      const id = (await ctx.db.query<{ id: string }>(`INSERT INTO reader_users (email_hash, email_enc) VALUES ($1, '\\x00') RETURNING id`, [`test-${label}`])).rows[0]!.id;
      const r = { id };
      await entitle(ctx.db, r.id, o);
      expect(await hasEntitlement(ctx.db, r.id, 'ask_aipolicy'), label).toBe(want);
    }
  });

  it('every request is reserved per account: parallel requests cannot pass US$3; changing plans resets nothing; no negative balance', async () => {
    const ctx = await setup();
    await prepare(ctx.db);
    const sub = await reader(ctx, undefined, false);
    await entitle(ctx.db, sub.id, { amountUsd: 100 });                                    // revenue 100 → allocation 100 × 0.75 × 0.30 = 22.50
    const p = await provider({ delay: 100, usage: { input: 1000, output: 100 } });         // actual: US$1.10 a request
    try {
      const ai = forAccount(createAi(cfg(p.base), ctx.db), sub.id);
      const ask = () => ai.json({ ...q('ask_aipolicy'), maxTokens: 1200 });               // reserves (22 + 1200) × 0.001 = 1.222
      const out = await Promise.allSettled(Array.from({ length: 6 }, ask));
      expect(out.filter((r) => r.status === 'fulfilled')).toHaveLength(2);                // 2 × 1.222 ≤ 3; a third would not fit
      expect(out.filter((r) => r.status === 'rejected').every((r) => (r as PromiseRejectedResult).reason.code === 'ask_user_allowance')).toBe(true);
      expect(p.calls()).toBe(2);
      const user = await counter(ctx.db, 'ask', `account:${sub.id}`);
      expect(user.spent).toBeCloseTo(2.2, 6);
      expect(user.reserved).toBe(0);
      // a new plan for the same account (upgrade) does not reset the month's allowance
      await entitle(ctx.db, sub.id, { plan: 'institutional', amountUsd: 300 });
      await expect(ask()).rejects.toMatchObject({ code: 'ask_user_allowance' });
      // separate accounting: nothing was charged to the operational ledger
      expect(await counter(ctx.db, 'operational')).toBeUndefined();
      expect((await ctx.db.query<any>(`SELECT DISTINCT ledger, account_id::text AS a FROM ai_runs`)).rows).toEqual([{ ledger: 'ask', a: sub.id }]);
    } finally { p.close(); }
  });

  it('revenue-backed: when the allocation from collected revenue is used up, a user with allowance left is refused; refunds do not count', async () => {
    const ctx = await setup();
    await prepare(ctx.db);
    const a = await reader(ctx, undefined, false), b = await reader(ctx, undefined, false);
    await entitle(ctx.db, a.id, { amountUsd: 4 });                                        // 4 × 0.75 × 0.30 = 0.90
    await entitle(ctx.db, b.id, { amountUsd: 0 });
    const refunded = await reader(ctx, undefined, false);
    await entitle(ctx.db, refunded.id, { amountUsd: 1000, payment: 'refunded' });         // never counts as revenue
    const p = await provider();
    try {
      const ai = createAi(cfg(p.base), ctx.db);
      await forAccount(ai, a.id).json({ ...q('ask_aipolicy'), maxTokens: 400 });          // reserves 0.422, costs 0.015
      await forAccount(ai, b.id).json({ ...q('ask_aipolicy'), maxTokens: 400 });
      await expect(forAccount(ai, b.id).json({ ...q('ask_aipolicy'), maxTokens: 900 })).rejects.toMatchObject({ code: 'ask_revenue_allocation' });
      const st = await ledgerStatus(ctx.db);
      expect(st.ask).toMatchObject({ revenueUsd: 4, allocationUsd: expect.closeTo(0.9, 6) });
      // an account without a subscription is refused at the gateway too, and no account at all is refused
      await expect(forAccount(ai, refunded.id).json(q('ask_aipolicy'))).rejects.toMatchObject({ code: 'ask_not_entitled' });
      await expect(ai.json(q('ask_aipolicy'))).rejects.toMatchObject({ code: 'ask_account_required' });
      // the global switch "Ask aipolicy off" refuses even an entitled account with allowance left
      const bs = await readBudget(ctx.db, true);
      await writeBudget(ctx.db, { ...bs, controls: { ...bs.controls, askOff: true } }, 'Test Admin'); clearBudgetCache();
      await expect(forAccount(ai, a.id).json({ ...q('ask_aipolicy'), maxTokens: 10 })).rejects.toMatchObject({ code: 'switched_off' });
    } finally { p.close(); }
  });

  it('the routes: /v1/research-assistant/answer and /v1/intel/ask need a paying subscriber (401; the one free question of a free account needs AI: 503 while it is off); requests per account are limited', async () => {
    const ctx = await setup();
    const free = await reader(ctx, undefined, false), sub = await reader(ctx);
    const post = (path: string, body: unknown, h: Record<string, string> = {}) => ctx.callAnon('POST', path, body, h);
    const question = { question: 'Which countries regulate welfare algorithms?' };
    for (const path of ['/v1/research-assistant/answer', '/v1/intel/ask']) {
      expect((await post(path, question)).status, path).toBe(401);
      const r = await post(path, question, free.auth);
      // A free account's one free question (owner, 2 Dec 2026): no AI here, so it is refused honestly and NOT used up.
      expect([r.status, await r.json()], path).toEqual([503, { error: 'answers_not_started', ai_state: 'not_configured', free_question: 'available' }]);
      expect((await post(path, question, sub.auth)).status, path).toBe(200);                  // entitled; no AI client here: evidence-only answer (Phase 5)
    }
    // per-account hourly limit (rate limiter of ratelimit.ts, keyed by the account)
    await writeAiLimits(ctx.db, { askRequestsPerUserPerHour: 1 }, 'Test Admin'); clearAiLimitsCache();
    const sub2 = await reader(ctx);
    expect((await post('/v1/research-assistant/answer', question, sub2.auth)).status).toBe(200);
    expect((await post('/v1/research-assistant/answer', question, sub2.auth)).status).toBe(429);
  });

  it('public Hub search makes no AI call by default; semantic re-ranking only with the admin switch, on the operational ledger', async () => {
    let embeds = 0;
    const spy: Ai = { status: () => ({ enabled: true, providers: [] }), json: async () => { throw new Error('no'); }, embed: async ({ texts }) => { embeds++; return { model: 'x', vectors: texts.map(() => [1, 0]) }; } };
    const ctx = await setup({}, { ai: spy });
    expect((await ctx.callAnon('GET', '/v1/intel/search?q=algorithmic+transparency')).status).toBe(200);
    expect(embeds).toBe(0);
    const b = await readBudget(ctx.db, true);
    await writeBudget(ctx.db, { ...b, controls: { ...b.controls, publicSemanticSearch: true } }, 'Test Admin'); clearBudgetCache();
    await ctx.callAnon('GET', '/v1/intel/search?q=algorithmic+accountability');
    expect(embeds).toBe(1);
    expect((await ctx.db.query<any>(`SELECT ledger, enabled FROM ai_tasks WHERE task = 'intel.search'`)).rows[0]).toEqual({ ledger: 'operational', enabled: false });
  });
});

describe('XII.E Cost Control Centre and roles', () => {
  it('Super, Platform and Finance Administrators change financial settings (audited); other roles cannot; owner limits cannot be raised', async () => {
    const ctx = await setup();
    const fin = await staffCaller(ctx, 'finance_admin'), adm = await staffCaller(ctx, 'admin'), ed = await staffCaller(ctx, 'editor'), rev = await staffCaller(ctx, 'reviewer');
    const j = async (r: Response) => ({ status: r.status, body: await r.json() as any });
    for (const c of [ed, rev]) expect((await c('GET', '/cost-control')).status).toBe(403);
    const v = await j(await fin('GET', '/cost-control'));
    expect(v.status).toBe(200);
    expect(v.body).toMatchObject({ live: true, canEdit: true, status: { operational: { capUsd: 40, safetyMarginUsd: 2 }, ask: { perUserUsd: 3 } }, platform: { ceilingUsd: 70 },
      forecast: { label: 'Projection, not a measurement' } });
    expect(v.body.settings.providerNotes.join(' ')).toMatch(/billing|invoice/i);
    // owner limits
    expect((await j(await fin('PUT', '/cost-control/budget', { operationalMonthlyUsd: 50, reason: 'try more' }))).body.error).toBe('above_owner_limit');
    expect((await j(await fin('PUT', '/cost-control/budget', { ask: { perUserUsd: 5 }, reason: 'try more' }))).body.error).toBe('above_owner_limit');
    expect((await j(await adm('PUT', '/cost-control/budget', { platform: { ceilingUsd: 80 }, reason: 'try more' }))).body.error).toBe('above_owner_limit');
    // shares never above the cap
    expect((await j(await fin('PUT', '/cost-control/budget', { shares: { dailyNews: 30, monthlyCycle: 14, newsletter: 1, manual: 3 }, reason: 'too much news' }))).body.error).toBe('shares_above_cap');
    // the platform ceiling (ledger C): the Claude subscription counts, nothing twice
    expect((await fin('POST', '/cost-control/fixed-costs', { period: new Date().toISOString().slice(0, 7), category: 'claude_subscription', label: 'Claude plan (share for aipolicy)', amount_usd: 20, reason: 'owner said' })).status).toBe(201);
    expect((await fin('POST', '/cost-control/fixed-costs', { period: new Date().toISOString().slice(0, 7), category: 'hosting', label: 'Server', amount_usd: 15, reason: 'invoice' })).status).toBe(201);
    expect((await j(await fin('POST', '/cost-control/fixed-costs', { period: '2026-11', category: 'ai_api', label: 'x', amount_usd: 1, reason: 'double count' }))).status).toBe(400);
    const tight = await j(await fin('PUT', '/cost-control/budget', { platform: { externalDataUsd: 10 }, reason: 'paid data' }));
    expect(tight.body.error).toBe('exceeds_platform_ceiling');                                  // 40 + 35 + 10 > 70
    const ok = await j(await fin('PUT', '/cost-control/budget', { operationalMonthlyUsd: 30, safetyMarginUsd: 3, shares: { dailyNews: 15, monthlyCycle: 10, newsletter: 1, manual: 2 }, reason: 'fit under the ceiling' }));
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ master: { monthlyUsd: 30 }, budget: { safetyMarginUsd: 3 } });
    const view = (await j(await fin('GET', '/cost-control'))).body;
    expect(view.platform).toMatchObject({ fixedTotalUsd: 35, aiOperationalUsd: 0, totalUsd: 35, overCeiling: false, complete: false });
    // the standing lines seeded for the owner (migration 280) carry no amount: never an invented one
    expect(view.platform.notEntered).toEqual(expect.arrayContaining(['Claude subscription (share allocated to aipolicy)', 'Hetzner server (API, worker and database)', 'Mailbox info@aipolicy.ai']));
    const hetzner = view.platform.fixed.find((f: any) => f.label.startsWith('Hetzner'));
    expect(hetzner).toMatchObject({ standing: true, amount_usd: null });
    expect((await fin('PUT', `/cost-control/fixed-costs/${hetzner.id}`, { amount_usd: 0, reason: 'placeholder until the invoice' })).status).toBe(200);
    expect(view.platform.categories.find((c: any) => c.key === 'claude_subscription').usd).toBe(20);
    // controls, limits, tasks, agents, models: each audited with a reason
    expect((await fin('PUT', '/cost-control/controls', { askOff: true, reason: 'hold Ask' })).status).toBe(200);
    expect((await fin('PUT', '/cost-control/limits', { maxOutputTokens: 4000, reason: 'smaller answers' })).status).toBe(200);
    expect((await fin('PUT', '/cost-control/tasks/news.write', { essential_authorised: true, reason: 'keep news at 95 %' })).status).toBe(200);
    expect((await fin('PUT', '/cost-control/agents/research_lab_unknown', { enabled: false, reason: 'no such agent' })).status).toBe(404);
    expect((await fin('PUT', '/cost-control/agents/research_intelligence', { enabled: false, reason: 'not this month' })).status).toBe(200);
    expect((await j(await fin('PUT', '/cost-control/models/gpt-5-nano', { provider: 'openai', input_usd_per_mtok: 0.05, output_usd_per_mtok: 0.4, available: true, status: 'active', fallback_model: 'gpt-5', reason: 'test change' }))).body.error).toBe('escalation');
    expect((await fin('PUT', '/cost-control/models/gpt-5-mini', { provider: 'openai', input_usd_per_mtok: 0.25, output_usd_per_mtok: 2, available: true, status: 'active', fallback_model: 'gpt-5-nano', price_checked_on: '2026-11-30', reason: 'checked today' })).status).toBe(200);
    expect((await j(await fin('PUT', '/cost-control/models/new-model', { provider: 'openai', input_usd_per_mtok: null, output_usd_per_mtok: null, available: true, status: 'active', reason: 'test change' }))).body.error).toBe('unpriced');
    const log = (await ctx.db.query<any>(`SELECT action FROM admin_audit WHERE actor_name LIKE 'Test %' ORDER BY id`)).rows.map((r) => r.action);
    expect(log).toEqual(expect.arrayContaining(['entered a fixed platform cost', 'changed the AI budgets (Cost Control Centre)', 'changed the global AI cost controls', 'changed the AI token and request limits',
      'changed an AI task (Cost Control Centre)', 'switched off an AI agent', 'changed a model in the AI model catalogue']));
    const csv = await fin('GET', '/cost-control/export.csv');
    expect(csv.headers.get('content-type')).toContain('text/csv');
    expect((await csv.text()).split('\r\n')[0]).toMatch(/^type,id,ledger,period,task/);
  });

  it('only the Super Administrator switches AI on, typing "switch AI on"; an Administrator can pause but not unpause', async () => {
    const ctx = await setup();
    await writeAiControl(ctx.db, { paused: true, dailyUsd: 1.5 }, 'test'); clearAiControlCache();
    const owner = await staffCaller(ctx, 'super_admin'), adm = await staffCaller(ctx, 'admin');
    const r1 = await adm('PUT', '/automation/ai-control', { paused: false, dailyUsd: 1.5, confirm: 'switch AI on' });
    expect([r1.status, (await r1.json() as any).capability]).toEqual([403, 'ai:switch_on']);
    expect((await owner('PUT', '/automation/ai-control', { paused: false, dailyUsd: 1.5 })).status).toBe(400);
    expect((await owner('PUT', '/automation/ai-control', { paused: false, dailyUsd: 1.5, confirm: 'switch ai on please' })).status).toBe(400);
    const ok = await owner('PUT', '/automation/ai-control', { paused: false, dailyUsd: 1.5, confirm: 'switch AI on' });
    expect(ok.status).toBe(200);
    expect((await adm('PUT', '/automation/ai-control', { paused: true, dailyUsd: 1.5 })).status).toBe(200);   // pausing: any Administrator
    const log = (await ctx.db.query<any>(`SELECT action FROM admin_audit ORDER BY id`)).rows.map((r) => r.action);
    expect(log).toEqual(expect.arrayContaining(['tried to switch AI on (refused: Super Administrator only)', 'switched AI on (typed "switch AI on")', 'paused all AI (no AI spending)']));
    clearAiControlCache();
  });
});

describe('data migration and retention', () => {
  it('one US$40 ledger: stored area budgets are rewritten into their shares, the old values kept in the activity log; the Lab benchmark gets a money limit', async () => {
    const { db } = await setup();
    await db.query(`INSERT INTO settings (key, value, updated_by) VALUES ('news.budget', '{"dailyUsd": 3, "monthlyUsd": 60, "maxCallsPerDay": 400}', 'x'),
      ('newsletter.budget', '{"perEditionUsd": 2, "monthlyUsd": 10}', 'x'), ('lab.arm2', '{"models": [], "temperatures": [0], "maxCallsPerRun": 10, "maxUsdPerRun": null}', 'x')
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`);
    expect((await arm2Settings(db)).maxUsdPerRun).toBe(ARM2_DEFAULT_MAX_USD);          // read with a limit even before the rewrite
    await db.query(`INSERT INTO admin_audit (actor_name, action) VALUES ('Test Admin', 'signed in')`);   // a database in use (a fresh one has no values to keep)
    await db.exec(fs.readFileSync(new URL('../migrations/279_one_operational_ledger.sql', import.meta.url), 'utf8'));
    const v = Object.fromEntries((await db.query<any>(`SELECT key, value FROM settings WHERE key IN ('news.budget','newsletter.budget','lab.arm2')`)).rows.map((r) => [r.key, r.value]));
    expect(v['news.budget']).toMatchObject({ dailyUsd: 0.7, monthlyUsd: 20, maxCallsPerDay: 400 });
    expect(v['newsletter.budget']).toMatchObject({ perEditionUsd: 1, monthlyUsd: 1 });
    expect(v['lab.arm2'].maxUsdPerRun).toBe(2);
    const audit = (await db.query<any>(`SELECT target, detail FROM admin_audit WHERE actor_name = 'migration 279' ORDER BY id`)).rows;
    expect(audit.find((a) => a.target === 'settings news.budget').detail.before).toMatchObject({ dailyUsd: 3, monthlyUsd: 60 });
    expect(audit.find((a) => a.target === 'settings newsletter.budget').detail.before).toMatchObject({ monthlyUsd: 10 });
    const { newsSettings } = await import('../src/news/config.js');
    expect((await newsSettings(db)).budget.monthlyUsd).toBe(20);
    const b = await readBudget(db, true);
    expect(Object.values(b.shares).reduce((t, x) => t + x, 0)).toBeLessThanOrEqual(40);
  });

  it('the financial ledger survives the 13-month deletion of ai_runs', async () => {
    const { db } = await setup();
    await db.query(`INSERT INTO ai_ledger_entries (ledger, period, task, provider, model, state, reserved_usd, actual_usd, created_at) VALUES ('operational', '2015-01', 'news.write', 'openai', 'gpt-5-mini', 'settled', 1, 0.5, now() - interval '11 years')`);
    await db.query(`INSERT INTO ai_runs (task, provider, model, ok, input_tokens, output_tokens, ms, prompt_version, cost_usd, at) VALUES ('news.write','openai','gpt-5-mini',true,1,1,1,'v',0.5, now() - interval '11 years')`);
    const { JOBS } = await import('../src/worker.js');
    await JOBS.retention!.run({ db } as any);
    expect((await db.query(`SELECT 1 FROM ai_runs`)).rows).toHaveLength(0);
    expect((await db.query(`SELECT 1 FROM ai_ledger_entries`)).rows).toHaveLength(1);
  });
});

describe('AI stays off', () => {
  it('a fresh database is paused, Ask and the free AI paths are off, and the gateway refuses before any call', async () => {
    const { db } = await setup();
    const { ensureAiControl } = await import('../src/ai/control.js');
    clearAiControlCache();
    expect((await ensureAiControl(db, true)).paused).toBe(true);
    const off = (await db.query<any>(`SELECT task FROM ai_tasks WHERE NOT enabled ORDER BY task`)).rows.map((r) => r.task);
    expect(off).toEqual(expect.arrayContaining(['ask_aipolicy', 'intel.ask', 'intel.search', 'news.daily']));
    const p = await provider();
    try {
      await expect(createAi({ ...cfg(p.base), startPaused: true }, db).json(q('news.write'))).rejects.toBeInstanceOf(AiUnavailable);
      expect(p.calls()).toBe(0);
    } finally { p.close(); clearAiControlCache(); }
  });
});

describe('Claude primary, routing by task (owner, 30 Nov 2026)', () => {
  /** A stand-in for the Anthropic Messages API: records the model asked for. */
  function claude() {
    const models: string[] = [];
    const server = http.createServer((req, res) => {
      let raw = ''; req.on('data', (c) => (raw += c)); req.on('end', () => {
        const body = raw ? JSON.parse(raw) : {};
        models.push(body.model);
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ id: 'msg', type: 'message', role: 'assistant', model: body.model, content: [{ type: 'text', text: '{"answer":"ok"}' }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 10, output_tokens: 5 } }));
      });
    });
    return new Promise<{ base: string; models: string[]; close: () => void }>((resolve) => server.listen(0, () => resolve({ base: `http://127.0.0.1:${(server.address() as { port: number }).port}`, models, close: () => server.close() })));
  }
  const ccfg = (base: string, key = true): AiConfig => ({ enabled: true, startPaused: false, order: ['anthropic', 'openai'], openai: { apiKey: 'test-not-a-key', model: 'test-model', baseUrl: `${base}/oa` },
    anthropic: { apiKey: key ? 'test-not-a-key' : undefined, model: 'claude-haiku-5-5', baseUrl: `${base}/an` } });

  it('the default configuration puts Claude first; routine → Haiku, complex → Sonnet, Opus only by assignment; unconfirmed prices are refused', async () => {
    const { loadConfig } = await import('../src/config.js');
    const c0 = loadConfig({ NODE_ENV: 'test', DATABASE_URL: 'pglite://memory', HASH_SECRET: 'x'.repeat(44), REPORT_ENCRYPTION_KEYS: `1:${Buffer.alloc(32, 1).toString('base64')}` });
    expect(c0.ai.order[0]).toBe('anthropic');
    const { db } = await setup();
    await prepare(db);
    const cat = (await db.query<any>(`SELECT model, input_usd_per_mtok, price_confirmed, available, note FROM ai_models WHERE provider = 'anthropic' ORDER BY model`)).rows;
    expect(cat.map((m) => m.model)).toEqual(['claude-haiku-5-5', 'claude-opus-5-5', 'claude-sonnet-5-5']);
    for (const m of cat) expect(m).toMatchObject({ input_usd_per_mtok: null, price_confirmed: false, available: false });   // no price from memory
    expect(cat.find((m) => m.model === 'claude-haiku-5-5').note).toMatch(/to be confirmed from the provider's current price list/);
    await db.query(`INSERT INTO mb_cycles (period, trigger, requested_by, ai_state, ai_opened_at) VALUES (to_char(now(), 'YYYY-MM'), 'manual', 'test', 'open', now())`);   // a monthly cycle's AI window (mode-B tasks run only inside one, Phase 4)
    const p = await claude();
    try {
      // No confirmed price yet: refused before any call (the budget can never be computed from a guess).
      await expect(createAi(ccfg(p.base), db).json(q('news.write'))).rejects.toThrow(/no price set for model claude-haiku-5-5/);
      expect(p.models).toHaveLength(0);
      // An administrator enters the prices (test-only figures, not real prices): they become confirmed.
      const { upsertModel } = await import('../src/ai/catalogue.js');
      for (const m of ['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5']) await upsertModel(db, m, { provider: 'anthropic', input_usd_per_mtok: 1, output_usd_per_mtok: 1, available: true, status: 'active' }, 'Test Admin');
      const ai = createAi(ccfg(p.base), db);
      await ai.json(q('news.write'));
      await db.query(`UPDATE ai_tasks SET complexity = 'complex' WHERE task = 'intel.briefing'`); clearAiTaskCache();
      await createAi(ccfg(p.base), db).json(q('intel.briefing'));
      await db.query(`UPDATE ai_tasks SET model = 'claude-opus-5-5' WHERE task = 'weekly.write'`); clearAiTaskCache();
      await createAi(ccfg(p.base), db).json(q('weekly.write'));
      expect(p.models).toEqual(['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5']);
      // The caller's OpenAI model hint does not move a Claude-routed task to OpenAI.
      await createAi(ccfg(p.base), db).json({ ...q('news.verify'), model: 'test-model' });
      expect(p.models.at(-1)).toBe('claude-haiku-5-5');
      // Without the owner's Anthropic key nothing is called: never a silent switch to OpenAI.
      await expect(createAi(ccfg(p.base, false), db).json(q('news.write'))).rejects.toThrow(/Anthropic \(Claude\), the default provider, is not configured/);
      expect(p.models).toHaveLength(4);
    } finally { p.close(); }
  });
});
