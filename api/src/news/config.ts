// AI Policy News settings, editable in the admin panel (settings table, keys "news.*"). Every pipeline stage reads
// them at run time, so a change applies from the next job. Defaults are the values of migration 021.
import type { Db } from '../db.js';
import { costOf, type Prices } from '../ai/llm.js';
import { catalogPrices } from '../ai/catalogue.js';
import { readBudget } from '../ai/budget.js';

export const DIMENSIONS = ['global', 'policy', 'technology', 'society', 'novelty', 'credibility', 'audience'] as const;
export type Dimension = (typeof DIMENSIONS)[number];
export const DIMENSION_LABELS: Record<Dimension, string> = {
  global: 'Global significance', policy: 'Policy and regulatory relevance', technology: 'Technological importance', society: 'Societal and economic impact',
  novelty: 'Novelty', credibility: 'Source credibility', audience: 'Relevance to the aipolicy audience',
};

export interface NewsSettings {
  edition: { target: number; max: number; breakingMax: number };
  weights: Record<Dimension, number>;
  thresholds: { preScore: number; minScore: number; breakingScore: number; minConfidence: 'high' | 'medium' | 'low'; maxAgeHours: number; assessBatch: number; assessPerCycle: number };
  models: { assess: string | null; write: string | null; escalate: string | null; verify: string | null; fallback: boolean };
  generation: { minWords: number; maxWords: number; maxInputTokens: number; maxOutputTokens: number; timeoutMs: number; maxAttempts: number; evidenceCharsPerSource: number; aiReview: 'off' | 'risky' | 'always' };
  budget: { dailyUsd: number | null; monthlyUsd: number | null; maxCallsPerDay: number | null };
  autopublish: { enabled: boolean; minScore: number; maxTier: number };
  slots: { times: string[] };
  crawler: { paused: boolean };
}
export const DEFAULTS: NewsSettings = {
  edition: { target: 5, max: 8, breakingMax: 2 },
  weights: { global: 20, policy: 20, technology: 15, society: 15, novelty: 15, credibility: 10, audience: 5 },
  thresholds: { preScore: 4, minScore: 60, breakingScore: 88, minConfidence: 'medium', maxAgeHours: 72, assessBatch: 15, assessPerCycle: 45 },
  models: { assess: 'gpt-5-mini', write: 'gpt-5-mini', escalate: null, verify: 'gpt-5-mini', fallback: false },
  generation: { minWords: 200, maxWords: 300, maxInputTokens: 12000, maxOutputTokens: 6000, timeoutMs: 120000, maxAttempts: 2, evidenceCharsPerSource: 2500, aiReview: 'risky' },
  // A share of the ONE US$40 operational ledger (migration 279; ai/budget.ts shares.dailyNews, default 20 a month).
  budget: { dailyUsd: 0.7, monthlyUsd: 20, maxCallsPerDay: 400 },
  autopublish: { enabled: false, minScore: 75, maxTier: 2 },
  slots: { times: ['06:30', '09:30', '12:30', '15:30', '18:30'] },
  crawler: { paused: false },
};
const KEYS = Object.keys(DEFAULTS) as (keyof NewsSettings)[];

export async function newsSettings(db: Db): Promise<NewsSettings> {
  const rows = (await db.query<{ key: string; value: any }>(`SELECT key, value FROM settings WHERE key = ANY($1::text[])`, [KEYS.map((k) => `news.${k}`)])).rows;
  const out: any = {};
  for (const k of KEYS) out[k] = { ...(DEFAULTS[k] as object), ...(rows.find((r) => r.key === `news.${k}`)?.value ?? {}) };
  // The news budget is a share of the operational ledger: never above the daily-news share (Cost Control Centre), so the
  // two can never disagree. The ledger itself enforces the share on every request as well.
  const share = (await readBudget(db)).shares.dailyNews;
  out.budget = { ...out.budget, monthlyUsd: out.budget.monthlyUsd == null ? share : Math.min(out.budget.monthlyUsd, share) };
  return out as NewsSettings;
}
export async function setNewsSetting<K extends keyof NewsSettings>(db: Db, key: K, value: NewsSettings[K], by: string) {
  await db.query(`INSERT INTO settings (key, value, updated_by, updated_at) VALUES ($1, $2::jsonb, $3, now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`, [`news.${key}`, JSON.stringify(value), by]);
}

/** Prices of the model catalogue (ai/catalogue.ts), the single price source since aipolicy 2.0 Phase 1. */
export async function aiPrices(db: Db): Promise<Prices> {
  return catalogPrices(db);
}

// ------------------------------------------------------------------ cost controls (backend, before every call)
export class BudgetExceeded extends Error {
  constructor(public reason: string) { super(`AI budget reached: ${reason}`); this.name = 'BudgetExceeded'; }
  postponed = true;   // the job runner treats it as "try again later", not as a failure
}
/** Spend on news tasks (news.*) today and this month (UTC), from the usage log. Calls to unpriced models are counted. */
export async function newsSpend(db: Db, prefix = 'news.') {
  const r = (await db.query<{ day_usd: string | null; month_usd: string | null; day_calls: number; unpriced_day: number }>(`SELECT
      sum(cost_usd) FILTER (WHERE at >= date_trunc('day', now())) AS day_usd,
      sum(cost_usd) AS month_usd,
      count(*) FILTER (WHERE at >= date_trunc('day', now()))::int AS day_calls,
      count(*) FILTER (WHERE at >= date_trunc('day', now()) AND cost_usd IS NULL AND ok)::int AS unpriced_day
    FROM ai_runs WHERE task LIKE $1 AND at >= date_trunc('month', now())`, [`${prefix}%`])).rows[0]!;
  return { dayUsd: Number(r.day_usd ?? 0), monthUsd: Number(r.month_usd ?? 0), dayCalls: r.day_calls, unpricedDay: r.unpriced_day };
}
/** Throws BudgetExceeded when a limit is reached, or when the next call would be to a model without a price while a
 *  money limit is set (otherwise spend could not be controlled). */
export async function budgetGate(db: Db, s: NewsSettings, model: string | null) {
  const sp = await newsSpend(db);
  const b = s.budget;
  if (b.maxCallsPerDay != null && sp.dayCalls >= b.maxCallsPerDay) throw new BudgetExceeded(`${sp.dayCalls} calls today (limit ${b.maxCallsPerDay})`);
  if (b.dailyUsd != null && sp.dayUsd >= b.dailyUsd) throw new BudgetExceeded(`$${sp.dayUsd.toFixed(2)} today (limit $${b.dailyUsd})`);
  if (b.monthlyUsd != null && sp.monthUsd >= b.monthlyUsd) throw new BudgetExceeded(`$${sp.monthUsd.toFixed(2)} this month (limit $${b.monthlyUsd})`);
  if (b.dailyUsd != null || b.monthlyUsd != null) {
    // Every model that may be called needs a price, the backup provider's too when it is allowed.
    const prices = await aiPrices(db);
    const fallback = s.models.fallback ? (process.env.ANTHROPIC_MODEL || 'claude-opus-5-5') : null;
    for (const m of [model, fallback]) if (m && costOf(prices, m, 1, 1) == null)
      throw new BudgetExceeded(`no price is set for ${m}, so its cost cannot be kept within the limit. Add its price under AI costs.`);
  }
  return sp;
}
