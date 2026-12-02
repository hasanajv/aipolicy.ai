// Ask aipolicy: ONE free question per free account (owner decision of 2 Dec 2026; modules/research-assistant/free.ts;
// migration 374). Under test: the first question of a free account is answered in full (AI mode) and recorded; the
// second is refused with the paywall code; the daily overall cap ("Free questions are used up for today"); paying
// subscribers unaffected by the cap and by the free record; signed out → 401 with the sign-in hint; AI off → the honest
// refusal (503 answers_not_started) without using the free question; a failed provider call gives the question back;
// the free answer is charged to the operational ledger (share "manual"), never to the Ask ledger; /access; the admin
// view and the Super Administrator's setting. AI runs only through a local stand-in provider in a throw-away database.
import http from 'node:http';
import { describe, expect, it, beforeEach } from 'vitest';
import { setup, reader, staffCaller } from './helpers.js';
import { createAi } from '../src/ai/llm.js';
import { createApp } from '../src/app.js';
import { writeAiControl, clearAiControlCache } from '../src/ai/control.js';
import { writeAiTask, clearAiTaskCache } from '../src/ai/tasks.js';
import { writeAiLimits, clearAiLimitsCache } from '../src/ai/limits.js';
import { clearBudgetCache } from '../src/ai/budget.js';
import { syncSearch } from '../src/modules/search/sync.js';
import { DEFAULT_FREE_DAILY_CAP, writeFreeSettings, freeEstimate } from '../src/modules/research-assistant/free.js';
import type { AiConfig } from '../src/config.js';
import type { Db } from '../src/db.js';

const SITE = 'https://aipolicy.ai';
const ANSWER = '/v1/research-assistant/answer';
beforeEach(() => { clearAiControlCache(); clearAiTaskCache(); clearBudgetCache(); clearAiLimitsCache(); });

async function seed(db: Db) {
  for (const [country, title] of [['DE', 'Federal algorithmic accountability act'], ['KE', 'Kenya AI strategy'], ['BR', 'Brazil AI bill']])
    await db.query(`INSERT INTO intel_records (kind, subtype, country, title, state, published_at, adopted_on, binding, summary)
      VALUES ('legal','law',$1,$2,'published', now(), '2024-05-02', true, $3)`, [country, title, `${title}.`]);
  await syncSearch(db);
}

function provider(o: { status?: number } = {}) {
  let calls = 0;
  const server = http.createServer((req, res) => {
    req.on('data', () => {}); req.on('end', () => {
      calls++;
      res.setHeader('content-type', 'application/json');
      if (o.status) { res.statusCode = o.status; return res.end(JSON.stringify({ error: { message: 'stand-in failure', type: 'server_error' } })); }
      const answer = { statements: [{ kind: 'fact', text: 'Germany adopted an algorithmic accountability act.', cites: ['S1'] }], limits: [], insufficient: false };
      res.end(JSON.stringify({ id: 'r', object: 'response', model: 'test-model', status: 'completed',
        output: [{ type: 'message', id: 'm', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: JSON.stringify(answer), annotations: [] }] }],
        usage: { input_tokens: 1000, output_tokens: 200, total_tokens: 1200 } }));
    });
  });
  return new Promise<{ base: string; calls: () => number; close: () => void }>((resolve) => server.listen(0, () =>
    resolve({ base: `http://127.0.0.1:${(server.address() as { port: number }).port}`, calls: () => calls, close: () => { server.closeAllConnections?.(); server.close(); } })));
}
const aiCfg = (base: string): AiConfig => ({ enabled: true, startPaused: false, order: ['openai'], openai: { apiKey: 'test-not-a-key', model: 'test-model', baseUrl: `${base}/oa` }, anthropic: { model: 'claude-haiku-5-5' } });

/** AI switched on for ask_aipolicy in a throw-away database, a test-only confirmed price, the stand-in provider. */
async function aiOn(o: { status?: number } = {}) {
  const p = await provider(o);
  const ctx = await setup();
  await seed(ctx.db);
  await ctx.db.query(`INSERT INTO ai_models (model, provider, input_usd_per_mtok, output_usd_per_mtok, capabilities, available, status, price_confirmed)
    VALUES ('test-model','openai',1,1,'{text,json}',true,'active',true) ON CONFLICT (model) DO NOTHING`);
  await writeAiControl(ctx.db, { paused: false, dailyUsd: null, monthlyUsd: 40 }, 'Test Admin');
  await writeAiTask(ctx.db, 'ask_aipolicy', { enabled: true }, 'test: a throw-away database', 'Test Admin');
  await writeAiLimits(ctx.db, { maxRetries: 0 }, 'Test Admin');
  clearAiControlCache(); clearAiTaskCache(); clearBudgetCache(); clearAiLimitsCache();
  const app = createApp({ cfg: ctx.cfg, db: ctx.db, mail: async () => {}, captcha: async () => true, ai: createAi(aiCfg(p.base), ctx.db) });
  const post = (body: unknown, auth: Record<string, string> = {}, path = ANSWER) => app.request(path, { method: 'POST', headers: { 'content-type': 'application/json', origin: SITE, ...auth }, body: JSON.stringify(body) });
  const access = async (auth: Record<string, string> = {}) => (await app.request('/v1/research-assistant/access', { headers: { origin: SITE, ...auth } })).json() as Promise<any>;
  return { p, ctx, app, post, access };
}
const reasons = async (db: Db) => (await db.query<any>(`SELECT reason FROM ask_refusals ORDER BY id`)).rows.map((r) => r.reason);

describe('Ask aipolicy: one free question per free account (owner, 2 Dec 2026)', () => {
  it('the first question of a free account is answered in full and recorded; the second is refused with the paywall code', async () => {
    const { p, ctx, post, access } = await aiOn();
    try {
      const free = await reader(ctx, undefined, false);
      expect(await access(free.auth)).toMatchObject({ signed_in: true, entitled: false, ai_mode: 'available', free: { per_account: 1, used: false, cap_reached: false, available: true } });
      const r1 = await post({ question: 'Which AI laws exist in Germany?' }, free.auth);
      expect(r1.status).toBe(200);
      const a1 = await r1.json() as any;
      expect(a1).toMatchObject({ mode: 'ai', free_question: 'answered' });
      expect(a1.statements).toEqual([{ kind: 'fact', text: 'Germany adopted an algorithmic accountability act.', cites: ['S1'] }]);
      expect(p.calls()).toBe(1);
      const row = (await ctx.db.query<any>(`SELECT account_id::text AS a, state, channel, cost_usd::float AS cost FROM ask_free_questions`)).rows;
      expect(row).toEqual([{ a: free.id, state: 'answered', channel: 'research', cost: expect.any(Number) }]);
      expect(row[0].cost).toBeGreaterThan(0);
      // charged to the OPERATIONAL ledger, share "manual" (workflow ask_free) — never to the Ask ledger
      expect((await ctx.db.query<any>(`SELECT ledger, workflow, state FROM ai_ledger_entries`)).rows).toEqual([{ ledger: 'operational', workflow: 'ask_free', state: 'settled' }]);
      expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM ai_budget_counters WHERE ledger = 'ask'`)).rows[0].n).toBe(0);
      expect((await ctx.db.query<any>(`SELECT spent_usd::float AS s FROM ai_budget_counters WHERE ledger = 'operational' AND scope = 'share:manual'`)).rows[0].s).toBeGreaterThan(0);
      expect((await ctx.db.query<any>(`SELECT mode, free FROM ask_requests`)).rows).toEqual([{ mode: 'ai', free: true }]);
      // the second question: the paywall (no AI call), also on the Hub alias
      for (const path of [ANSWER, '/v1/intel/ask']) {
        const r2 = await post({ question: 'And which AI laws exist in Kenya?' }, free.auth, path);
        expect([r2.status, await r2.json()], path).toEqual([403, { error: 'subscription_required', free_question: 'used' }]);
      }
      expect(p.calls()).toBe(1);
      expect(await access(free.auth)).toMatchObject({ free: { used: true, available: false } });
      expect(await reasons(ctx.db)).toEqual(['free_question_used', 'free_question_used']);
      // no question text anywhere
      expect(JSON.stringify((await ctx.db.query(`SELECT * FROM ask_free_questions`)).rows)).not.toContain('Germany');
    } finally { p.close(); }
  });

  it('the daily overall cap: "Free questions are used up for today"; paying subscribers are unaffected', async () => {
    const { p, ctx, post, access } = await aiOn();
    try {
      await writeFreeSettings(ctx.db, 2, 'Test Admin');
      const [a, b, c] = [await reader(ctx, undefined, false), await reader(ctx, undefined, false), await reader(ctx, undefined, false)];
      expect((await post({ question: 'AI laws in Germany' }, a.auth)).status).toBe(200);
      expect((await post({ question: 'AI laws in Kenya' }, b.auth)).status).toBe(200);
      expect(await access(c.auth)).toMatchObject({ free: { used: false, cap_reached: true, available: false } });
      const r = await post({ question: 'AI laws in Brazil' }, c.auth);
      expect(r.status).toBe(429);
      expect(await r.json()).toEqual({ error: 'free_daily_cap', free_question: 'available', message: 'Free questions are used up for today — try again tomorrow, or subscribe.' });
      expect(p.calls()).toBe(2);
      // the account that met the cap keeps its free question (no row)
      expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM ask_free_questions WHERE account_id = $1`, [c.id])).rows[0].n).toBe(0);
      // a paying subscriber: the cap does not apply, the answer comes from the Ask ledger
      const sub = await reader(ctx);
      const s1 = await post({ question: 'AI laws in Brazil' }, sub.auth);
      expect(s1.status).toBe(200);
      expect(await s1.json()).toMatchObject({ mode: 'ai' });
      expect((await post({ question: 'AI laws in Kenya again' }, sub.auth)).status).toBe(200);
      expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM ask_free_questions WHERE account_id = $1`, [sub.id])).rows[0].n).toBe(0);
      expect([...new Set((await ctx.db.query<any>(`SELECT ledger FROM ai_ledger_entries WHERE workflow = 'ask_aipolicy'`)).rows.map((x) => x.ledger))]).toEqual(['ask']);
      expect(await access(sub.auth)).toMatchObject({ entitled: true, allowance: { per_user_usd: 3 } });
      expect((await access(sub.auth)).free).toBeUndefined();
      expect(await reasons(ctx.db)).toEqual(['free_daily_cap']);
      // a cap of 0 stops every free question at once
      await writeFreeSettings(ctx.db, 0, 'Test Admin');
      expect((await post({ question: 'AI laws in Brazil' }, (await reader(ctx, undefined, false)).auth)).status).toBe(429);
    } finally { p.close(); }
  });

  it('signed out: 401 with the sign-in hint; nothing recorded', async () => {
    const { p, ctx, post, access } = await aiOn();
    try {
      const r = await post({ question: 'AI laws in Germany' });
      expect([r.status, await r.json()]).toEqual([401, { error: 'unauthorized', subscription_required: true, free_question: 'sign_in' }]);
      expect(await access()).toMatchObject({ signed_in: false, free: { per_account: 1 } });
      expect(p.calls()).toBe(0);
      expect(await reasons(ctx.db)).toEqual(['signed_out']);
    } finally { p.close(); }
  });

  it('a provider failure gives the free question back (no answer was delivered)', async () => {
    const { p, ctx, post } = await aiOn({ status: 500 });
    try {
      const free = await reader(ctx, undefined, false);
      const r = await post({ question: 'AI laws in Germany' }, free.auth);
      expect([r.status, await r.json()]).toEqual([503, { error: 'unavailable', free_question: 'available' }]);
      expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM ask_free_questions`)).rows[0].n).toBe(0);
      expect((await ctx.db.query<any>(`SELECT state FROM ai_ledger_entries`)).rows).toEqual([{ state: 'released' }]);
    } finally { p.close(); }
  });

  it('AI off (paused, the state of every development environment): the honest refusal, the free question is not used', async () => {
    const ctx = await setup();
    await seed(ctx.db);
    const free = await reader(ctx, undefined, false);
    const r = await ctx.callAnon('POST', ANSWER, { question: 'AI laws in Germany' }, free.auth);
    expect(r.status).toBe(503);
    expect(await r.json()).toMatchObject({ error: 'answers_not_started', free_question: 'available' });
    const acc = await (await ctx.callAnon('GET', '/v1/research-assistant/access', undefined, free.auth)).json() as any;
    expect(acc).toMatchObject({ entitled: false, free: { used: false, available: false } });
    expect(acc.ai_mode).not.toBe('available');
    expect((await ctx.db.query<any>(`SELECT count(*)::int AS n FROM ask_free_questions`)).rows[0].n).toBe(0);
    expect(await reasons(ctx.db)).toEqual(['free_ai_off']);
    // a paying subscriber keeps today's behaviour while AI is off: the evidence-only answer
    const sub = await reader(ctx);
    expect(await (await ctx.callAnon('POST', ANSWER, { question: 'AI laws in Germany' }, sub.auth)).json()).toMatchObject({ mode: 'evidence_only' });
  });
});

describe('Ask aipolicy free questions: admin', () => {
  it('finance sees usage and the cap; only a Super Administrator changes the cap (with a reason, logged)', async () => {
    const { p, ctx, post } = await aiOn();
    try {
      const free = await reader(ctx, undefined, false);
      await post({ question: 'AI laws in Germany' }, free.auth);
      const fin = await staffCaller(ctx, 'finance_admin');
      const u = await (await fin('GET', '/cost-control/ask-usage')).json() as any;
      expect(u.free).toMatchObject({ daily_cap: DEFAULT_FREE_DAILY_CAP, today: 1, month: { questions: 1, answered: 1 }, accounts_used_ever: 1 });
      expect(u.can_edit_free).toBe(false);
      expect(JSON.stringify(u.free)).not.toContain(free.id);
      expect((await fin('PUT', '/cost-control/ask-usage/free', { dailyCap: 50, reason: 'more room' })).status).toBe(403);
      const sup = await staffCaller(ctx, 'super_admin');
      expect((await (await sup('GET', '/cost-control/ask-usage')).json() as any).can_edit_free).toBe(true);
      expect((await sup('PUT', '/cost-control/ask-usage/free', { dailyCap: 5 })).status).toBe(400);   // a reason is required
      const w = await sup('PUT', '/cost-control/ask-usage/free', { dailyCap: 5, reason: 'launch week' });
      expect(w.status).toBe(200);
      expect(await w.json()).toMatchObject({ daily_cap: 5 });
      expect((await ctx.db.query<any>(`SELECT action, target FROM admin_audit WHERE action LIKE '%free Ask%'`)).rows).toEqual([{ action: 'changed the daily cap on free Ask aipolicy questions', target: `${DEFAULT_FREE_DAILY_CAP} → 5 — launch week` }]);
    } finally { p.close(); }
  });

  it('the default cap follows from the budget arithmetic (Haiku list price, half of the manual share)', async () => {
    const ctx = await setup();
    await ctx.db.query(`UPDATE ai_models SET input_usd_per_mtok = 0.10, output_usd_per_mtok = 0.50 WHERE model = 'claude-haiku-5-5'`);
    const e = await freeEstimate(ctx.db);
    expect(e).toMatchObject({ model: 'claude-haiku-5-5', price_confirmed: false, attempts: 2, per_attempt_usd: 0.00175, reserved_usd: 0.0035, free_budget_usd: 1.5, derived_daily_cap: 13 });
    expect(e.derived_daily_cap).toBe(DEFAULT_FREE_DAILY_CAP);
  });
});
