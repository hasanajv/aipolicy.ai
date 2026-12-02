// The two AI cost ledgers of the central AI gateway (brief Part VI 6.2–6.4, 6.6, 6.8; migration 274;
// docs/COST-CONTROLS.md §2–3). Called by ai/llm.ts around EVERY provider request:
//
//   1. reserve()  before the request: the switches, the manual-approval rule, entitlement (Ask), then ONE conditional
//                 UPDATE per counter row (row lock): reserved + spent + estimate must fit under the limit, the threshold
//                 policy must allow the task, and the in-flight count must be under the concurrency limit. Under
//                 PostgreSQL READ COMMITTED a waiting UPDATE re-checks its WHERE clause on the row the first one
//                 committed, and PGlite runs one statement at a time, so parallel requests cannot overspend on either.
//   2. settle()   after the request (also on failure or timeout): the actual cost from the provider's usage is added to
//                 spent and the whole reservation is released. A reservation left open by a crashed process expires and
//                 is charged in full (the provider may have billed it): the cap stays conservative.
//
//   operational  cap = the master control's monthly ceiling (ai.control.monthlyUsd; owner: US$40), minus the safety
//                margin. Thresholds of the nominal cap: 50 % inform, 70 % warn and review, 85 % stop nonessential,
//                95 % only essential tasks explicitly authorised, 100 % hard stop. An alert at each (sys_alerts).
//                A free Ask question (owner, 2 Dec 2026; workflow 'ask_free') is charged HERE, share "manual", not to
//                the Ask ledger (modules/research-assistant/free.ts: one per free account, a daily overall cap).
//   ask          per account US$3 a calendar month (no rollover, no transfer, no negative balance; the counter belongs to
//                the account and the month, not to a plan, so changing plans resets nothing), AND a global allocation
//                funded by collected revenue: paid, not refunded payments of the month × (1 − reserve %) × AI share %.
import type { Db } from '../db.js';
import { readAiControl, DEFAULT_MONTHLY_USD } from './control.js';
import type { AiTask } from './tasks.js';
import type { AiLimits } from './limits.js';
import { BudgetRefused, DuplicateRequest } from './errors.js';
import { hasEntitlement, collectedRevenue, entitledAccounts } from '../account/entitlements.js';

export type Ledger = 'operational' | 'ask';
export interface Thresholds { inform: number; warn: number; stopNonessential: number; essentialOnly: number; hardStop: number }
export interface BudgetControls { operationalOff: boolean; dailyNewsOff: boolean; monthlyUpdatePostponedUntil: string | null; askOff: boolean; requireManualApproval: boolean;
  /** Semantic re-ranking (an embedding per query) for the public Hub search. OFF: public search is keyword/index only. */
  publicSemanticSearch: boolean }
/** Shares of the operational cap (migration 279): area budgets inside the ONE US$40 ledger. They never sum above the cap. */
export interface Shares { dailyNews: number; monthlyCycle: number; newsletter: number; manual: number }
export const SHARE_KEYS = ['dailyNews', 'monthlyCycle', 'newsletter', 'manual'] as const;
/** The share a workflow spends from: daily news (mode A), the monthly cycle (mode B), the newsletter, everything else manual. */
export const shareOf = (workflow: string | null): keyof Shares => (workflow === 'daily_news' ? 'dailyNews' : workflow === 'monthly_update' ? 'monthlyCycle' : workflow === 'newsletter' ? 'newsletter' : 'manual');
export interface BudgetSettings {
  thresholds: Thresholds; safetyMarginUsd: number; shares: Shares;
  ask: { perUserUsd: number; revenueSharePct: number; reservePct: number };
  platform: { ceilingUsd: number; externalDataUsd: number };
  controls: BudgetControls;
}

/** The owner's decisions (30 Nov 2026). Settings may be LOWER; raising them needs a code change and a dated entry in
 *  docs/architecture/DECISIONS.md, so no admin control can silently lift a safeguard. */
export const OWNER_LIMITS = { operationalMonthlyUsd: 40, askPerUserUsd: 3, platformCeilingUsd: 70 } as const;

export const DEFAULT_BUDGET: BudgetSettings = {
  thresholds: { inform: 50, warn: 70, stopNonessential: 85, essentialOnly: 95, hardStop: 100 }, safetyMarginUsd: 2,
  shares: { dailyNews: 20, monthlyCycle: 14, newsletter: 1, manual: 3 },
  ask: { perUserUsd: 3, revenueSharePct: 30, reservePct: 25 }, platform: { ceilingUsd: 70, externalDataUsd: 0 },
  controls: { operationalOff: false, dailyNewsOff: false, monthlyUpdatePostponedUntil: null, askOff: false, requireManualApproval: false, publicSemanticSearch: false },
};
export const THRESHOLD_KEYS = ['inform', 'warn', 'stopNonessential', 'essentialOnly', 'hardStop'] as const;

const num = (v: unknown, lo: number, hi: number, d: number) => { const x = Number(v); return v == null || !Number.isFinite(x) ? d : Math.max(lo, Math.min(hi, x)); };
/** Normalises stored settings; every value is bounded (owner limits are the upper bounds). Throws on inconsistent thresholds. */
export function cleanBudget(v: any): BudgetSettings {
  const d = DEFAULT_BUDGET;
  const t = Object.fromEntries(THRESHOLD_KEYS.map((k) => [k, num(v?.thresholds?.[k], 1, 100, d.thresholds[k])])) as unknown as Thresholds;
  for (let i = 1; i < THRESHOLD_KEYS.length; i++) if (t[THRESHOLD_KEYS[i]!] < t[THRESHOLD_KEYS[i - 1]!]) throw new Error('thresholds must rise: inform ≤ warn ≤ stop nonessential ≤ essential only ≤ hard stop');
  const c = v?.controls ?? {};
  const until = typeof c.monthlyUpdatePostponedUntil === 'string' && /^\d{4}-\d{2}-\d{2}/.test(c.monthlyUpdatePostponedUntil) ? c.monthlyUpdatePostponedUntil.slice(0, 10) : null;
  const shares = Object.fromEntries(SHARE_KEYS.map((k) => [k, num(v?.shares?.[k], 0, OWNER_LIMITS.operationalMonthlyUsd, d.shares[k])])) as unknown as Shares;
  if (SHARE_KEYS.reduce((a, k) => a + shares[k], 0) > OWNER_LIMITS.operationalMonthlyUsd + 1e-9) throw new Error(`the shares sum above the operational cap of US$${OWNER_LIMITS.operationalMonthlyUsd}`);
  return {
    thresholds: t, safetyMarginUsd: num(v?.safetyMarginUsd, 0, OWNER_LIMITS.operationalMonthlyUsd, d.safetyMarginUsd), shares,
    ask: { perUserUsd: num(v?.ask?.perUserUsd, 0, OWNER_LIMITS.askPerUserUsd, d.ask.perUserUsd), revenueSharePct: num(v?.ask?.revenueSharePct, 0, 100, d.ask.revenueSharePct),
      reservePct: num(v?.ask?.reservePct, 0, 100, d.ask.reservePct) },
    platform: { ceilingUsd: num(v?.platform?.ceilingUsd, 0, OWNER_LIMITS.platformCeilingUsd, d.platform.ceilingUsd), externalDataUsd: num(v?.platform?.externalDataUsd, 0, OWNER_LIMITS.platformCeilingUsd, d.platform.externalDataUsd) },
    controls: { operationalOff: !!c.operationalOff, dailyNewsOff: !!c.dailyNewsOff, monthlyUpdatePostponedUntil: until, askOff: !!c.askOff, requireManualApproval: !!c.requireManualApproval, publicSemanticSearch: c.publicSemanticSearch === true },
  };
}

let cache: { at: number; db: Db; value: BudgetSettings } | null = null;
export const clearBudgetCache = () => { cache = null; };
export async function readBudget(db: Db, fresh = false): Promise<BudgetSettings> {
  if (!fresh && cache && cache.db === db && Date.now() - cache.at < 15_000) return cache.value;
  const v = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'ai.budget'`).catch(() => ({ rows: [] as { value: any }[] }))).rows[0]?.value;
  let value: BudgetSettings;
  try { value = cleanBudget(v); } catch { value = DEFAULT_BUDGET; }
  cache = { at: Date.now(), db, value };
  return value;
}
export async function writeBudget(db: Db, next: BudgetSettings, by: string): Promise<BudgetSettings> {
  const clean = cleanBudget(next);
  await db.query(`INSERT INTO settings (key, value, updated_by, updated_at) VALUES ('ai.budget', $1::jsonb, $2, now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`, [JSON.stringify(clean), by]);
  clearBudgetCache();
  return clean;
}

/** The current calendar month, UTC ('YYYY-MM'). */
export const periodOf = (d = new Date()) => d.toISOString().slice(0, 7);

/** The operational cap: the master control's monthly ceiling, never above the owner's US$40. */
export async function operationalCap(db: Db, startPaused = true): Promise<number> {
  const m = (await readAiControl(db, startPaused)).monthlyUsd;
  return Math.min(OWNER_LIMITS.operationalMonthlyUsd, m ?? DEFAULT_MONTHLY_USD);
}

/** The global Ask allocation of a month: collected revenue × (1 − reserve %) × AI share %, and never more than the
 *  paying accounts × the per-account allowance (Phase 5: total Ask spend ≤ paying users × US$3 AND ≤ revenue headroom).
 *  No revenue or no paying account: the allocation is 0 and every Ask AI request is refused. */
export async function askAllocation(db: Db, period: string, s?: BudgetSettings) {
  const b = s ?? await readBudget(db);
  const revenue = await collectedRevenue(db, period);
  const reserveUsd = revenue * b.ask.reservePct / 100;
  const revenueBackedUsd = Math.max(0, (revenue - reserveUsd) * b.ask.revenueSharePct / 100);
  const payingAccounts = await entitledAccounts(db, 'ask_aipolicy');
  const payingCapUsd = payingAccounts * b.ask.perUserUsd;
  return { revenue, reserveUsd, revenueBackedUsd, payingAccounts, payingCapUsd, allocationUsd: Math.min(revenueBackedUsd, payingCapUsd) };
}

// ------------------------------------------------------------------ routing and attribution
export interface Route {
  task: string; ledger: Ledger; workflow: string | null; agent: string | null; pillar: string | null;
  essential: boolean; essentialAuthorised: boolean; approvedUntil: string | null;
}
/** Attribution of a task name from its registry row (a task without a row: operational, nonessential, no workflow). */
export function routeOf(task: string, t: AiTask | null): Route {
  return { task, ledger: t?.ledger === 'ask' ? 'ask' : 'operational', workflow: t?.workflow ?? null, agent: t?.agent ?? null, pillar: t?.pillar ?? null,
    essential: !!t?.essential, essentialAuthorised: !!t?.essential && !!t?.essential_authorised, approvedUntil: t?.approved_until ?? null };
}

// ------------------------------------------------------------------ reserve / settle
export interface Reservation { id: number; ledger: Ledger; period: string; account: string | null; workflow: string | null; reservedUsd: number }
export interface ReserveInput { route: Route; provider: string; model: string | null; estimateUsd: number; account?: string | null; idempotencyKey?: string | null; ref?: string | null; limits: AiLimits; startPaused?: boolean }

const usd = (x: unknown) => Math.round(Number(x ?? 0) * 1e6) / 1e6;
const fmt = (x: number) => `$${x.toFixed(2)}`;

/** Reservations older than this are expired (the process that made them is gone): charged in full. */
const staleSeconds = (l: AiLimits) => Math.ceil(l.maxExecutionMs * (l.maxRetries + 1) / 1000) + 300;
async function expireStale(tx: Db, l: AiLimits) {
  const stale = (await tx.query<any>(`UPDATE ai_ledger_entries SET state = 'expired', actual_usd = reserved_usd, settled_at = now(),
      error = coalesce(error, 'reservation expired (the request never reported back): charged in full, the provider may have billed it')
    WHERE state = 'reserved' AND created_at < now() - make_interval(secs => $1) RETURNING ledger, period, account_id, workflow, reserved_usd`, [staleSeconds(l)])).rows;
  for (const e of stale) for (const scope of scopesOf(e.ledger, e.account_id, e.workflow))
    await tx.query(`UPDATE ai_budget_counters SET reserved_usd = GREATEST(0, reserved_usd - $4::numeric), spent_usd = spent_usd + $4::numeric, in_flight = GREATEST(0, in_flight - 1), updated_at = now()
      WHERE ledger = $1 AND period = $2 AND scope = $3`, [e.ledger, e.period, scope, e.reserved_usd]);
}
/** The counter rows an entry reserved on (the share is derived from the entry's workflow, as at reservation). */
const scopesOf = (ledger: string, account: string | null, workflow?: string | null) => (ledger === 'ask' && account ? [`account:${account}`, 'global'] : ['global', `share:${shareOf(workflow ?? null)}`]);

async function ensureCounter(tx: Db, ledger: Ledger, period: string, scope: string) {
  // A month's counter starts from what ai_runs already holds for it (spend recorded before the ledger existed).
  await tx.query(`INSERT INTO ai_budget_counters (ledger, period, scope, spent_usd)
    SELECT $1, $2, $3, coalesce((SELECT sum(cost_usd) FROM ai_runs WHERE ledger = $1 AND to_char(at AT TIME ZONE 'UTC', 'YYYY-MM') = $2
      AND ($3 = 'global' OR 'account:' || account_id::text = $3)), 0)
    ON CONFLICT (ledger, period, scope) DO NOTHING`, [ledger, period, scope]);
}

export async function reserve(db: Db, i: ReserveInput): Promise<Reservation> {
  const b = await readBudget(db);
  const { route, limits } = i;
  const ctl = b.controls;
  // The global switches (Cost Control Centre). Each only refuses; none allows more.
  if (route.ledger === 'operational' && ctl.operationalOff) throw new BudgetRefused('switched_off', 'All operational AI is switched off in the Cost Control Centre; no AI call was made');
  if (route.workflow === 'daily_news' && ctl.dailyNewsOff) throw new BudgetRefused('switched_off', 'Daily news generation is switched off in the Cost Control Centre; no AI call was made');
  if ((route.workflow === 'monthly_update' || route.workflow === 'newsletter') && ctl.monthlyUpdatePostponedUntil && ctl.monthlyUpdatePostponedUntil > new Date().toISOString().slice(0, 10))
    throw new BudgetRefused('switched_off', `The monthly update is postponed until ${ctl.monthlyUpdatePostponedUntil} (Cost Control Centre); no AI call was made`);
  if ((route.ledger === 'ask' || route.workflow === 'ask_free') && ctl.askOff) throw new BudgetRefused('switched_off', 'Ask aipolicy is switched off in the Cost Control Centre; no AI call was made');
  // A free Ask question (workflow 'ask_free') is reader-triggered, not an operational task a person approves in advance.
  if (route.ledger === 'operational' && route.workflow !== 'ask_free' && ctl.requireManualApproval && !(route.approvedUntil && new Date(route.approvedUntil).getTime() > Date.now()))
    throw new BudgetRefused('manual_approval', `Manual approval is required for operational AI and the task ${route.task} has no current approval (Cost Control Centre); no AI call was made`);
  let account: string | null = null;
  let allocationUsd = 0;
  const period = periodOf();
  if (route.ledger === 'ask') {
    account = i.account ?? null;
    if (!account) throw new BudgetRefused('ask_account_required', 'Ask aipolicy runs only for a signed-in account; no AI call was made');
    if (!(await hasEntitlement(db, account, 'ask_aipolicy'))) throw new BudgetRefused('ask_not_entitled', 'Ask aipolicy is available only to paying subscribers; no AI call was made');
    allocationUsd = (await askAllocation(db, period, b)).allocationUsd;
  }
  // A free question keeps its account on the entry (attribution only; it reserves on the operational counters).
  if (route.workflow === 'ask_free') account = i.account ?? null;
  const cap = route.ledger === 'operational' ? await operationalCap(db, i.startPaused ?? true) : 0;
  const est = Math.max(0.000001, usd(i.estimateUsd));

  const id = await db.transaction(async (tx) => {
    await expireStale(tx, limits);
    if (i.idempotencyKey && (await tx.query(`SELECT 1 FROM ai_ledger_entries WHERE idempotency_key = $1`, [i.idempotencyKey])).rows.length) throw new DuplicateRequest(i.idempotencyKey);
    const share = shareOf(route.workflow);
    const counters: { scope: string; limit: number; conc: number; label: string }[] = route.ledger === 'operational'
      ? [{ scope: 'global', limit: Math.max(0, cap - b.safetyMarginUsd), conc: limits.maxConcurrent, label: 'operational' },
         { scope: `share:${share}`, limit: b.shares[share], conc: limits.maxConcurrent, label: 'share' }]
      : [{ scope: `account:${account}`, limit: b.ask.perUserUsd, conc: limits.askConcurrentPerUser, label: 'user' }, { scope: 'global', limit: allocationUsd, conc: limits.maxConcurrent, label: 'revenue' }];
    for (const c of counters) {
      await ensureCounter(tx, route.ledger, period, c.scope);
      const t = b.thresholds;
      const policy = route.ledger === 'operational' && c.scope === 'global'
        ? `AND (spent_usd + reserved_usd) < $7::numeric * ${t.hardStop} / 100
           AND ($8::boolean OR (spent_usd + reserved_usd) < $7::numeric * ${t.stopNonessential} / 100)
           AND ($9::boolean OR (spent_usd + reserved_usd) < $7::numeric * ${t.essentialOnly} / 100)` : '';
      const params: unknown[] = [route.ledger, period, c.scope, est, c.limit, c.conc];
      if (policy) params.push(cap, route.essential, route.essential && route.essentialAuthorised);
      const ok = (await tx.query(`UPDATE ai_budget_counters SET reserved_usd = reserved_usd + $4::numeric, in_flight = in_flight + 1, requests = requests + 1, updated_at = now()
        WHERE ledger = $1 AND period = $2 AND scope = $3 AND spent_usd + reserved_usd + $4::numeric <= $5::numeric AND in_flight < $6 ${policy}
        RETURNING 1`, params)).rows.length;
      if (!ok) {
        const cur = (await tx.query<any>(`SELECT spent_usd, reserved_usd, in_flight FROM ai_budget_counters WHERE ledger = $1 AND period = $2 AND scope = $3`, [route.ledger, period, c.scope])).rows[0];
        const used = usd(cur?.spent_usd) + usd(cur?.reserved_usd);
        if (Number(cur?.in_flight ?? 0) >= c.conc) throw new BudgetRefused(c.label === 'user' ? 'user_concurrency' : 'concurrency', `Too many AI requests are running at once (limit ${c.conc}); no AI call was made`);
        if (c.label === 'share') throw new BudgetRefused('operational_share', `The ${share} share of the operational AI budget (${fmt(c.limit)} a month) has ${fmt(Math.max(0, c.limit - used))} left, not enough for this request (about ${fmt(est)}); no AI call was made`);
        if (route.ledger === 'operational') {
          const pct = cap > 0 ? used / cap * 100 : 100;
          if (pct >= t.hardStop) throw new BudgetRefused('hard_stop', `The operational AI budget of ${fmt(cap)} is used up (${pct.toFixed(0)} %): hard stop until next month (UTC); no AI call was made`);
          if (pct >= t.essentialOnly && !(route.essential && route.essentialAuthorised)) throw new BudgetRefused('essential_only', `The operational AI budget is at ${pct.toFixed(0)} %: only essential tasks explicitly authorised in the Cost Control Centre run; ${route.task} is not one; no AI call was made`);
          if (pct >= t.stopNonessential && !route.essential) throw new BudgetRefused('nonessential_stopped', `The operational AI budget is at ${pct.toFixed(0)} %: nonessential AI (${route.task}) is stopped; no AI call was made`);
          throw new BudgetRefused('operational_cap', `This request (about ${fmt(est)}) does not fit in what remains of the operational AI budget (${fmt(Math.max(0, c.limit - used))} of ${fmt(cap)} less the safety margin of ${fmt(b.safetyMarginUsd)}); no AI call was made`);
        }
        if (c.label === 'user') throw new BudgetRefused('ask_user_allowance', `This account's Ask aipolicy allowance for the month (${fmt(b.ask.perUserUsd)} of AI cost) has ${fmt(Math.max(0, c.limit - used))} left, not enough for this request; no AI call was made`);
        throw new BudgetRefused('ask_revenue_allocation', `The revenue-backed Ask aipolicy allocation of this month (${fmt(c.limit)}) has ${fmt(Math.max(0, c.limit - used))} left, not enough for this request; no AI call was made`);
      }
    }
    if (route.ledger === 'ask') {
      // Requests per account: the account's counter row is locked by the UPDATE above until this transaction ends, so
      // parallel sessions of one account are counted one after the other.
      const r = (await tx.query<{ day: number; hour: number }>(`SELECT count(*) FILTER (WHERE created_at >= date_trunc('day', now()))::int AS day,
          count(*) FILTER (WHERE created_at >= now() - interval '1 hour')::int AS hour FROM ai_ledger_entries WHERE account_id = $1 AND created_at >= now() - interval '1 day'`, [account])).rows[0]!;
      if (r.day >= limits.askRequestsPerUserPerDay || r.hour >= limits.askRequestsPerUserPerHour)
        throw new BudgetRefused('user_requests', `This account has reached its Ask aipolicy request limit (${limits.askRequestsPerUserPerHour} an hour, ${limits.askRequestsPerUserPerDay} a day); no AI call was made`);
    }
    try {
      return Number((await tx.query<{ id: string }>(`INSERT INTO ai_ledger_entries (ledger, period, account_id, task, workflow, agent, pillar, provider, model, essential, idempotency_key, ref, reserved_usd)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::numeric) RETURNING id`, [route.ledger, period, account, route.task, route.workflow, route.agent, route.pillar, i.provider, i.model,
        route.essential, i.idempotencyKey ?? null, i.ref ?? null, est])).rows[0]!.id);
    } catch (e) {
      if (i.idempotencyKey && /unique|duplicate/i.test((e as Error).message)) throw new DuplicateRequest(i.idempotencyKey);
      throw e;
    }
  });
  return { id, ledger: route.ledger, period, account, workflow: route.workflow, reservedUsd: est };
}

/** Reconciles a reservation with the provider's actual cost (null = unknown: charged as reserved), releasing the rest. */
export async function settle(db: Db, r: Reservation, actualUsd: number | null, o: { inTok?: number; outTok?: number; error?: string | null } = {}) {
  const actual = actualUsd == null ? r.reservedUsd : Math.max(0, usd(actualUsd));
  await db.transaction(async (tx) => {
    const e = (await tx.query<any>(`UPDATE ai_ledger_entries SET state = $2, actual_usd = $3::numeric, input_tokens = $4, output_tokens = $5, error = $6, settled_at = now()
      WHERE id = $1 AND state = 'reserved' RETURNING reserved_usd`, [r.id, actual > 0 ? 'settled' : 'released', actual, o.inTok ?? null, o.outTok ?? null, o.error ?? null])).rows[0];
    if (!e) return;   // already expired (and charged in full)
    for (const scope of scopesOf(r.ledger, r.account, r.workflow))
      await tx.query(`UPDATE ai_budget_counters SET reserved_usd = GREATEST(0, reserved_usd - $4::numeric), spent_usd = spent_usd + $5::numeric, in_flight = GREATEST(0, in_flight - 1), updated_at = now()
        WHERE ledger = $1 AND period = $2 AND scope = $3`, [r.ledger, r.period, scope, e.reserved_usd, actual]);
  });
  await notifyThresholds(db).catch(() => {});
}

// ------------------------------------------------------------------ status and alerts
export type Level = 'normal' | 'inform' | 'warn' | 'stop_nonessential' | 'essential_only' | 'hard_stop';
export function levelOf(pct: number, t: Thresholds): Level {
  return pct >= t.hardStop ? 'hard_stop' : pct >= t.essentialOnly ? 'essential_only' : pct >= t.stopNonessential ? 'stop_nonessential' : pct >= t.warn ? 'warn' : pct >= t.inform ? 'inform' : 'normal';
}

async function counter(db: Db, ledger: Ledger, period: string, scope = 'global') {
  const r = (await db.query<any>(`SELECT spent_usd, reserved_usd, in_flight, requests FROM ai_budget_counters WHERE ledger = $1 AND period = $2 AND scope = $3`, [ledger, period, scope]).catch(() => ({ rows: [] as any[] }))).rows[0];
  if (r) return { spent: usd(r.spent_usd), reserved: usd(r.reserved_usd), inFlight: Number(r.in_flight), requests: Number(r.requests) };
  // No request this month yet: what ai_runs holds (spend recorded outside the ledger, e.g. before it existed).
  const s = (await db.query<{ usd: string | null }>(`SELECT sum(cost_usd) AS usd FROM ai_runs WHERE ledger = $1 AND to_char(at AT TIME ZONE 'UTC', 'YYYY-MM') = $2 ${scope === 'global' ? '' : `AND 'account:' || account_id::text = $3`}`,
    scope === 'global' ? [ledger, period] : [ledger, period, scope]).catch(() => ({ rows: [] as any[] }))).rows[0];
  return { spent: usd(s?.usd), reserved: 0, inFlight: 0, requests: 0 };
}

/** Both ledgers now: what the gateway enforces, for the Cost Control Centre and the health checks. */
export async function ledgerStatus(db: Db, period = periodOf()) {
  const b = await readBudget(db, true);
  const cap = await operationalCap(db);
  const op = await counter(db, 'operational', period);
  const pct = cap > 0 ? (op.spent + op.reserved) / cap * 100 : 100;
  const ask = await counter(db, 'ask', period);
  const alloc = await askAllocation(db, period, b);
  const askPct = alloc.allocationUsd > 0 ? (ask.spent + ask.reserved) / alloc.allocationUsd * 100 : (ask.spent + ask.reserved > 0 ? 100 : 0);
  return {
    period, budget: b,
    shares: await Promise.all(SHARE_KEYS.map(async (k) => { const c = await counter(db, 'operational', period, `share:${k}`); return { key: k, limitUsd: b.shares[k], spentUsd: c.spent, reservedUsd: c.reserved, remainingUsd: Math.max(0, b.shares[k] - c.spent - c.reserved) }; })),
    operational: { capUsd: cap, safetyMarginUsd: b.safetyMarginUsd, effectiveCapUsd: Math.max(0, cap - b.safetyMarginUsd), spentUsd: op.spent, reservedUsd: op.reserved,
      remainingUsd: Math.max(0, cap - b.safetyMarginUsd - op.spent - op.reserved), inFlight: op.inFlight, requests: op.requests, pct: Math.round(pct * 10) / 10, level: levelOf(pct, b.thresholds) },
    ask: { perUserUsd: b.ask.perUserUsd, revenueUsd: alloc.revenue, reserveUsd: alloc.reserveUsd, revenueBackedUsd: alloc.revenueBackedUsd, payingAccounts: alloc.payingAccounts, payingCapUsd: alloc.payingCapUsd, allocationUsd: alloc.allocationUsd, spentUsd: ask.spent, reservedUsd: ask.reserved,
      remainingUsd: Math.max(0, alloc.allocationUsd - ask.spent - ask.reserved), inFlight: ask.inFlight, requests: ask.requests, pct: Math.round(askPct * 10) / 10 },
  };
}

const ALERT_TEXT: Record<keyof Thresholds, [string, 'warning' | 'critical']> = {
  inform: ['has used {p} % of its monthly cap (inform)', 'warning'],
  warn: ['has used {p} % of its monthly cap: review the remaining scheduled AI tasks', 'warning'],
  stopNonessential: ['has used {p} % of its monthly cap: nonessential AI is stopped', 'critical'],
  essentialOnly: ['has used {p} % of its monthly cap: only essential, explicitly authorised AI tasks run', 'critical'],
  hardStop: ['has reached its monthly cap: hard stop, no further operational AI request is accepted', 'critical'],
};
/** The budget alerts that apply now (one per threshold reached this month, per ledger). Used by the health checks, so
 *  the system-health job keeps them open and e-mails each once; closed when the month (and its spend) changes. */
export async function budgetAlerts(db: Db) {
  const s = await ledgerStatus(db);
  const out: { key: string; severity: 'warning' | 'critical'; title: string; detail: string }[] = [];
  const t = s.budget.thresholds;
  const op = s.operational.pct;
  for (const k of THRESHOLD_KEYS) if (op >= t[k]) {
    const [text, severity] = ALERT_TEXT[k];
    out.push({ key: `budget:operational:${s.period}:${t[k]}`, severity, title: `Operational AI budget ${text.replace('{p}', String(t[k]))}`,
      detail: `${fmt(s.operational.spentUsd)} spent and ${fmt(s.operational.reservedUsd)} reserved of ${fmt(s.operational.capUsd)} in ${s.period} (safety margin ${fmt(s.operational.safetyMarginUsd)}). Cost Control Centre.` });
  }
  if (s.ask.spentUsd + s.ask.reservedUsd > 0) for (const k of ['warn', 'stopNonessential', 'hardStop'] as const) if (s.ask.pct >= t[k])
    out.push({ key: `budget:ask:${s.period}:${t[k]}`, severity: k === 'hardStop' ? 'critical' : 'warning', title: `Ask aipolicy has used ${t[k]} % of its revenue-backed allocation`,
      detail: `${fmt(s.ask.spentUsd)} spent of ${fmt(s.ask.allocationUsd)} (collected revenue ${fmt(s.ask.revenueUsd)}) in ${s.period}. Cost Control Centre.` });
  return out;
}

/** Opens the admin notification of every threshold reached (sys_alerts; e-mailed once by the system-health job). */
export async function notifyThresholds(db: Db) {
  for (const a of await budgetAlerts(db))
    await db.query(`INSERT INTO sys_alerts (key, category, severity, title, detail) VALUES ($1, 'budget', $2, $3, $4) ON CONFLICT (key) DO UPDATE SET last_seen_at = now(), detail = EXCLUDED.detail`,
      [a.key, a.severity, a.title, a.detail]);
}
