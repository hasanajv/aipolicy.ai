// "Ask aipolicy" (Phase 5): the request limits, the usage and refusal log (migration 299) and the usage report of the Cost
// Control Centre (docs/RESEARCH-ASSISTANT.md §8). Privacy: no question text, filter, answer or address is ever stored; an
// account is shown to staff only as a pseudonym (a keyed hash of its id), so usage can be reviewed without reading anyone's
// questions or identifying the reader.
import crypto from 'node:crypto';
import type { Db } from '../../db.js';
import { ledgerStatus, periodOf } from '../../ai/budget.js';

/** Abuse protection (server side; the page's checks are cosmetic). Per-hour and per-day limits come from ai.limits
 *  (askRequestsPerUserPerHour / PerDay / PerIpPerHour, Cost Control Centre); these are the fixed ones of the chat. */
export const ASK_LIMITS = { questionMaxChars: 500, questionMinChars: 8, maxTurns: 10, turnMaxChars: 500, perMinute: 5 } as const;

export type Channel = 'research' | 'hub';
export const REFUSALS = ['signed_out', 'not_entitled', 'invalid', 'question_too_long', 'conversation_too_long', 'instruction_like', 'rate_limited_minute', 'rate_limited_hour',
  'rate_limited_day', 'rate_limited_address', 'daily_ceiling', 'allowance_exhausted', 'revenue_allocation', 'switched_off', 'model_price_unconfirmed', 'ai_unavailable',
  'duplicate_request', 'concurrency',
  // The one free question of a free account (owner, 2 Dec 2026; free.ts): already used, the daily overall cap, AI off.
  'free_question_used', 'free_daily_cap', 'free_ai_off'] as const;
export type Refusal = (typeof REFUSALS)[number];

const uuid = (s: string | null | undefined) => (s && /^[0-9a-f-]{36}$/i.test(s) ? s : null);

export async function logRefusal(db: Db, account: string | null | undefined, channel: Channel, reason: Refusal) {
  await db.query(`INSERT INTO ask_refusals (period, account_id, channel, reason) VALUES ($1, $2, $3, $4)`, [periodOf(), uuid(account), channel, reason]).catch(() => {});
}
export async function logRequest(db: Db, account: string, channel: Channel, mode: 'evidence_only' | 'ai', records: number, costUsd = 0, free = false) {
  await db.query(`INSERT INTO ask_requests (period, account_id, channel, mode, records, cost_usd, free) VALUES ($1, $2, $3, $4, $5, $6::numeric, $7)`,
    [periodOf(), account, channel, mode, records, Math.max(0, costUsd), free]).catch(() => {});
}

/** Requests of all accounts today (UTC), for the admin's "Ask questions per day" ceiling: answered requests plus AI runs
 *  of the Ask tasks recorded outside this log (the former Hub Ask). */
export async function askedToday(db: Db): Promise<number> {
  const r = (await db.query<{ n: number }>(`SELECT (SELECT count(*) FROM ask_requests WHERE at >= date_trunc('day', now()))::int
      + (SELECT count(*) FROM ai_runs WHERE task = 'intel.ask' AND at >= date_trunc('day', now()))::int AS n`)).rows[0];
  return Number(r?.n ?? 0);
}

/** What the account has used this month (cosmetic, for the page; the ledger enforces). */
export async function allowanceOf(db: Db, account: string, perUserUsd: number) {
  const r = (await db.query<any>(`SELECT spent_usd::float AS s, reserved_usd::float AS r FROM ai_budget_counters WHERE ledger = 'ask' AND period = $1 AND scope = $2`, [periodOf(), `account:${account}`])).rows[0];
  const used = Math.round(((r?.s ?? 0) + (r?.r ?? 0)) * 1e4) / 1e4;
  return { period: periodOf(), per_user_usd: perUserUsd, used_usd: used, remaining_usd: Math.max(0, Math.round((perUserUsd - used) * 1e4) / 1e4) };
}

/** A stable pseudonym of an account for staff views (never the id, never the e-mail). */
export const pseudonym = (secret: Buffer, account: string) => `reader-${crypto.createHmac('sha256', secret).update(`ask|${account}`).digest('hex').slice(0, 10)}`;

/** The Cost Control Centre's Ask aipolicy report for one month: the ledger, cost vs revenue, per-account usage
 *  (pseudonymous), refusals by reason and by day. No question text exists to show. */
export async function askUsage(db: Db, secret: Buffer, period = periodOf()) {
  const st = await ledgerStatus(db, period);
  const a = st.ask;
  const perAccount = (await db.query<any>(`
    WITH acc AS (
      SELECT substring(scope FROM 9) AS account, spent_usd::float AS spent, reserved_usd::float AS reserved, requests FROM ai_budget_counters WHERE ledger = 'ask' AND period = $1 AND scope LIKE 'account:%'
      UNION SELECT account_id::text, 0, 0, 0 FROM ask_requests WHERE period = $1
      UNION SELECT account_id::text, 0, 0, 0 FROM ask_refusals WHERE period = $1 AND account_id IS NOT NULL)
    SELECT a.account, max(a.spent) AS spent, max(a.reserved) AS reserved, max(a.requests)::int AS ai_reservations,
      (SELECT count(*)::int FROM ask_requests q WHERE q.period = $1 AND q.account_id::text = a.account AND q.mode = 'ai') AS ai_answers,
      (SELECT count(*)::int FROM ask_requests q WHERE q.period = $1 AND q.account_id::text = a.account AND q.mode = 'evidence_only') AS evidence_answers,
      (SELECT count(*)::int FROM ask_refusals f WHERE f.period = $1 AND f.account_id::text = a.account) AS refusals
    FROM acc a GROUP BY a.account`, [period])).rows;
  const users = perAccount.map((r) => {
    const used = Number(r.spent) + Number(r.reserved);
    return { reader: pseudonym(secret, r.account), spent_usd: Number(r.spent), reserved_usd: Number(r.reserved), ai_answers: r.ai_answers, evidence_answers: r.evidence_answers, refusals: r.refusals,
      remaining_usd: Math.max(0, Math.round((a.perUserUsd - used) * 1e6) / 1e6), at_limit: used >= a.perUserUsd - 1e-6 };
  }).sort((x, y) => x.reader.localeCompare(y.reader));
  const refusals = (await db.query<any>(`SELECT reason, channel, count(*)::int AS n FROM ask_refusals WHERE period = $1 GROUP BY 1, 2 ORDER BY 1, 2`, [period])).rows;
  const byDay = (await db.query<any>(`SELECT to_char(at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day, mode, count(*)::int AS n FROM ask_requests WHERE period = $1 GROUP BY 1, 2 ORDER BY 1, 2`, [period])).rows;
  const spent = a.spentUsd;
  const usedAllowances = users.reduce((s, u) => s + Math.min(a.perUserUsd, u.spent_usd + u.reserved_usd), 0);
  return {
    period, in_build: true,
    ledger: { per_user_usd: a.perUserUsd, paying_accounts: a.payingAccounts, paying_cap_usd: a.payingCapUsd, revenue_usd: a.revenueUsd, reserve_usd: a.reserveUsd,
      revenue_backed_usd: a.revenueBackedUsd, allocation_usd: a.allocationUsd, spent_usd: spent, reserved_usd: a.reservedUsd, remaining_usd: a.remainingUsd, in_flight: a.inFlight, pct: a.pct },
    cost_vs_revenue: { revenue_usd: a.revenueUsd, ask_ai_cost_usd: spent, contribution_after_ask_ai_usd: Math.round((a.revenueUsd - spent) * 1e6) / 1e6,
      cost_per_paying_account_usd: a.payingAccounts ? Math.round(spent / a.payingAccounts * 1e6) / 1e6 : null,
      unused_allowances_usd: Math.max(0, Math.round((a.payingCapUsd - usedAllowances) * 1e6) / 1e6) },
    operational_spent_usd: st.operational.spentUsd,
    users, users_at_limit: users.filter((u) => u.at_limit).length,
    requests: { ai: byDay.filter((r) => r.mode === 'ai').reduce((s, r) => s + r.n, 0), evidence_only: byDay.filter((r) => r.mode === 'evidence_only').reduce((s, r) => s + r.n, 0), by_day: byDay },
    refusals,
    privacy: 'No question text, answer, filter or address is stored. Readers appear only as pseudonyms.',
  };
}
