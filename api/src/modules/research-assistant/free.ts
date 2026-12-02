// Ask aipolicy: ONE free question per free account (owner decision of 2 Dec 2026; docs/RESEARCH-ASSISTANT.md §8a;
// docs/COST-CONTROLS.md §4a; migration 374). A signed-in reader without a paid subscription gets one question with a
// full answer; from the second question the paywall answers. A daily overall cap on free questions keeps their cost
// inside the operational AI budget (US$40 a month); paying subscribers are not affected by it.
//
// Where the money goes: a free answer is charged by the central AI gateway to the OPERATIONAL ledger, share "manual"
// (workflow 'ask_free', ai/llm.ts gate), never to the revenue-backed Ask ledger (that one belongs to paying accounts).
// The share and the master cap therefore bound the money whatever the cap says; the cap bounds the number of answers.
//
// THE DEFAULT CAP (DEFAULT_FREE_DAILY_CAP = 13 a day), derived from the AI budget:
//   operational cap US$40/month − safety margin US$2 = US$38, split into shares: daily news 20, monthly cycle 14,
//   newsletter 1, manual 3. Free questions take at most HALF of the manual share: US$1.50 a month ≈ US$0.048 a day
//   (÷ 31 days, the longest month).
//   One answer (modules/research-assistant/answer.ts) sends the prompt (≈2,700 characters) plus up to 10 records of up
//   to ≈1,200 characters each: ≈15,000 characters ≈ 5,000 input tokens (the gateway's estimate: characters ÷ 3), and
//   asks for at most 2,500 output tokens. The gateway reserves (input × price_in + output × price_out) × (1 + retries),
//   with ai.limits maxRetries = 1 by default.
//   Routed model: ask_aipolicy is a routine task → claude-haiku-5-5, list price US$0.10 / US$0.50 per million tokens
//   (to be confirmed in the model catalogue before AI is switched on):
//     per attempt 5,000 × 0.10/1e6 + 2,500 × 0.50/1e6 = US$0.0005 + US$0.00125 = US$0.00175; reserved × 2 = US$0.0035.
//   Daily cap = floor(US$1.50 ÷ 31 ÷ US$0.0035) = floor(13.8) = 13 free questions a day, at most ≈ US$1.41 a month
//   reserved (actual cost about half of that: one attempt, shorter answers).
//   If an administrator marks the task complex (claude-sonnet-5-5, US$2 / US$10): US$0.035 per attempt, US$0.07
//   reserved, and the same arithmetic gives 0 a day: the admin page shows that derived figure next to the setting.
import type { Db } from '../../db.js';
import { readBudget, periodOf } from '../../ai/budget.js';
import { readAiTasks, taskFor } from '../../ai/tasks.js';
import { readAiLimits } from '../../ai/limits.js';
import { readCatalogue, pricesOf } from '../../ai/catalogue.js';
import type { Channel } from './ask.js';

export const DEFAULT_FREE_DAILY_CAP = 13;
export const FREE_SETTING = 'ask.free_questions';
/** The part of the operational "manual" share free questions may use (the arithmetic above). */
export const FREE_SHARE_OF_MANUAL = 0.5;
/** The answer's size the estimate assumes (answer.ts: maxTokens 2500; ≈15,000 characters of prompt and records). */
export const FREE_ESTIMATE = { inputTokens: 5_000, outputTokens: 2_500, daysInMonth: 31 } as const;
const MAX_CAP = 10_000;

export interface FreeSettings { dailyCap: number; updated_by: string | null; updated_at: string | null }
export async function readFreeSettings(db: Db): Promise<FreeSettings> {
  const r = (await db.query<any>(`SELECT value, updated_by, updated_at FROM settings WHERE key = $1`, [FREE_SETTING]).catch(() => ({ rows: [] as any[] }))).rows[0];
  const n = Number(r?.value?.dailyCap);
  return { dailyCap: Number.isInteger(n) && n >= 0 && n <= MAX_CAP ? n : DEFAULT_FREE_DAILY_CAP, updated_by: r?.updated_by ?? null, updated_at: r?.updated_at ? new Date(r.updated_at).toISOString() : null };
}
export async function writeFreeSettings(db: Db, dailyCap: number, by: string): Promise<FreeSettings> {
  if (!Number.isInteger(dailyCap) || dailyCap < 0 || dailyCap > MAX_CAP) throw new Error(`the daily cap must be a whole number from 0 to ${MAX_CAP}`);
  await db.query(`INSERT INTO settings (key, value, updated_by, updated_at) VALUES ($1, $2::jsonb, $3, now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`, [FREE_SETTING, JSON.stringify({ dailyCap }), by]);
  return readFreeSettings(db);
}

/** Whether the account has used (or is now using) its free question. */
export async function freeUsed(db: Db, account: string): Promise<boolean> {
  return (await db.query(`SELECT 1 FROM ask_free_questions WHERE account_id = $1`, [account])).rows.length > 0;
}
/** Free questions of all accounts today (UTC), claimed or answered. */
export async function freeToday(db: Db): Promise<number> {
  return Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ask_free_questions WHERE day = (now() AT TIME ZONE 'UTC')::date`)).rows[0]?.n ?? 0);
}

/**
 * Claims the account's free question in ONE statement: it succeeds only if the account has no row yet AND fewer than
 * `cap` free questions were claimed today. 'used' = the account already had one; 'cap' = the daily cap is reached.
 */
export async function claimFree(db: Db, account: string, channel: Channel, cap: number): Promise<'claimed' | 'used' | 'cap'> {
  const r = await db.query(`INSERT INTO ask_free_questions (account_id, channel)
      SELECT $1, $2 WHERE (SELECT count(*) FROM ask_free_questions WHERE day = (now() AT TIME ZONE 'UTC')::date) < $3
    ON CONFLICT (account_id) DO NOTHING RETURNING 1`, [account, channel, cap]);
  if (r.rows.length) return 'claimed';
  return (await freeUsed(db, account)) ? 'used' : 'cap';
}
/** The answer was delivered: the free question is used for good. */
export async function answeredFree(db: Db, account: string, costUsd: number) {
  await db.query(`UPDATE ask_free_questions SET state = 'answered', cost_usd = $2::numeric WHERE account_id = $1`, [account, Math.max(0, costUsd)]);
}
/** No answer could be produced: the claim is withdrawn and the reader keeps the free question. */
export async function releaseFree(db: Db, account: string) {
  await db.query(`DELETE FROM ask_free_questions WHERE account_id = $1 AND state = 'claimed'`, [account]);
}

/** The cost estimate of one free answer from the gateway's own model catalogue and routing (the arithmetic above). */
export async function freeEstimate(db: Db) {
  const task = taskFor(await readAiTasks(db), 'ask_aipolicy');
  const r = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'ai.routing'`).catch(() => ({ rows: [] as any[] }))).rows[0]?.value ?? {};
  const model = task?.model ?? (task?.complexity === 'complex' ? (typeof r.complex === 'string' ? r.complex : 'claude-sonnet-5-5') : (typeof r.routine === 'string' ? r.routine : 'claude-haiku-5-5'));
  const rows = await readCatalogue(db);
  const confirmed = pricesOf(rows, true)[model] ?? null;
  const listed = pricesOf(rows, false)[model] ?? null;
  const p = confirmed ?? listed;
  const limits = await readAiLimits(db);
  const tries = 1 + limits.maxRetries;
  const b = await readBudget(db);
  const freeBudgetUsd = Math.round(b.shares.manual * FREE_SHARE_OF_MANUAL * 100) / 100;
  const perAttemptUsd = p ? (FREE_ESTIMATE.inputTokens * p.input + FREE_ESTIMATE.outputTokens * p.output) / 1e6 : null;
  const reservedUsd = perAttemptUsd == null ? null : perAttemptUsd * tries;
  const derivedCap = reservedUsd ? Math.floor(freeBudgetUsd / FREE_ESTIMATE.daysInMonth / reservedUsd + 1e-9) : null;
  return {
    model, price_confirmed: !!confirmed, price_per_mtok: p ? { input: p.input, output: p.output } : null,
    input_tokens: FREE_ESTIMATE.inputTokens, output_tokens: FREE_ESTIMATE.outputTokens, attempts: tries,
    per_attempt_usd: perAttemptUsd == null ? null : Math.round(perAttemptUsd * 1e6) / 1e6, reserved_usd: reservedUsd == null ? null : Math.round(reservedUsd * 1e6) / 1e6,
    manual_share_usd: b.shares.manual, free_budget_usd: freeBudgetUsd, days: FREE_ESTIMATE.daysInMonth, derived_daily_cap: derivedCap, default_daily_cap: DEFAULT_FREE_DAILY_CAP,
  };
}

/** The Cost Control Centre's view of free questions: today against the cap, this month, by day, cost. No account shown. */
export async function freeUsage(db: Db, period = periodOf()) {
  const s = await readFreeSettings(db);
  const byDay = (await db.query<any>(`SELECT to_char(day, 'YYYY-MM-DD') AS day, count(*)::int AS n, count(*) FILTER (WHERE state = 'answered')::int AS answered, coalesce(sum(cost_usd), 0)::float AS cost_usd
    FROM ask_free_questions WHERE to_char(day, 'YYYY-MM') = $1 GROUP BY 1 ORDER BY 1`, [period])).rows;
  const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ask_free_questions`)).rows[0]?.n ?? 0;
  const refusals = (await db.query<any>(`SELECT reason, count(*)::int AS n FROM ask_refusals WHERE period = $1 AND reason IN ('free_question_used', 'free_daily_cap', 'free_ai_off') GROUP BY 1 ORDER BY 1`, [period])).rows;
  return {
    daily_cap: s.dailyCap, updated_by: s.updated_by, updated_at: s.updated_at, today: await freeToday(db),
    month: { questions: byDay.reduce((a, r) => a + r.n, 0), answered: byDay.reduce((a, r) => a + r.answered, 0), cost_usd: Math.round(byDay.reduce((a, r) => a + r.cost_usd, 0) * 1e6) / 1e6, by_day: byDay },
    accounts_used_ever: Number(total), refusals, estimate: await freeEstimate(db),
  };
}
