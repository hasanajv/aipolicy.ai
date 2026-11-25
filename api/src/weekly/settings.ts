// aipolicy Monthly settings (settings table, keys "newsletter.*"), edited in the admin panel's newsletter centre.
// The schedule is monthly (owner, 24 Nov 2026; migration 245): a draft after each monthly update run, optionally also a
// preparation on a fixed day of the month. Editions made before the change stay weekly in the archive.
import type { Db } from '../db.js';
import { costOf } from '../ai/llm.js';
import { aiPrices, BudgetExceeded } from '../news/config.js';

export interface WeeklySettings {
  weights: Record<'global' | 'policy' | 'research' | 'society' | 'novelty' | 'international' | 'evidence', number>;
  schedule: {
    cadence: 'monthly';
    /** Draft an edition automatically when a monthly update run finishes (default on). */
    afterMonthlyUpdate: boolean;
    /** Also prepare on this day of the month at prepareAt (UTC), for the period since the previous monthly edition; null = off. */
    monthDay: number | null;
    prepareAt: string; sendAt: string; targetPages: number; language: string; notify: boolean;
    /** Send the automatically drafted edition by itself after the review window (owner decision of 25 Nov 2026: "100% automated"). */
    autoSend: boolean;
    /** Hours after the draft is ready during which the owner can open, edit, pause or cancel it (default 48). */
    reviewHours: number;
    /** Day of the month (1–28) on which it is sent at sendAt (UTC); null = the first sendAt after the review window. */
    sendDay: number | null;
  };
  models: { select: string | null; write: string | null; complex: string | null; maxCalls: number; maxOutputTokens: number; fallback: boolean };
  budget: { perEditionUsd: number | null; monthlyUsd: number | null };
}
export const WEEKLY_DEFAULTS: WeeklySettings = {
  weights: { global: 20, policy: 20, research: 15, society: 15, novelty: 10, international: 10, evidence: 10 },
  schedule: { cadence: 'monthly', afterMonthlyUpdate: true, monthDay: null, prepareAt: '05:00', sendAt: '08:00', targetPages: 4, language: 'en', notify: true, autoSend: true, reviewHours: 48, sendDay: null },
  models: { select: 'gpt-5-mini', write: 'gpt-5-mini', complex: null, maxCalls: 6, maxOutputTokens: 14000, fallback: false },
  budget: { perEditionUsd: 2, monthlyUsd: 10 },
};
const KEYS = Object.keys(WEEKLY_DEFAULTS) as (keyof WeeklySettings)[];

export async function weeklySettings(db: Db): Promise<WeeklySettings> {
  const rows = (await db.query<{ key: string; value: any }>(`SELECT key, value FROM settings WHERE key = ANY($1::text[])`, [KEYS.map((k) => `newsletter.${k}`)])).rows;
  const out: any = {};
  for (const k of KEYS) out[k] = { ...(WEEKLY_DEFAULTS[k] as object), ...(rows.find((r) => r.key === `newsletter.${k}`)?.value ?? {}) };
  // A schedule stored before the monthly change (weekday, windowDays) reads as the monthly default.
  const sc = out.schedule;
  out.schedule = { cadence: 'monthly', afterMonthlyUpdate: typeof sc.afterMonthlyUpdate === 'boolean' ? sc.afterMonthlyUpdate : true,
    monthDay: Number.isInteger(sc.monthDay) && sc.monthDay >= 1 && sc.monthDay <= 28 ? sc.monthDay : null,
    prepareAt: sc.prepareAt, sendAt: /^\d{2}:\d{2}$/.test(sc.sendAt ?? '') ? sc.sendAt : '08:00', targetPages: sc.targetPages, language: sc.language, notify: sc.notify,
    autoSend: typeof sc.autoSend === 'boolean' ? sc.autoSend : true,
    reviewHours: Number.isFinite(Number(sc.reviewHours)) && Number(sc.reviewHours) >= 1 && Number(sc.reviewHours) <= 720 ? Math.round(Number(sc.reviewHours)) : 48,
    sendDay: Number.isInteger(sc.sendDay) && sc.sendDay >= 1 && sc.sendDay <= 28 ? sc.sendDay : null };
  return out;
}
export async function setWeeklySetting<K extends keyof WeeklySettings>(db: Db, key: K, value: WeeklySettings[K], by: string) {
  await db.query(`INSERT INTO settings (key, value, updated_by, updated_at) VALUES ($1,$2::jsonb,$3,now()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
    [`newsletter.${key}`, JSON.stringify(value), by]);
}

/** Cost control before each newsletter call: calls per edition, spend per edition and per month, priced models only. */
export async function weeklyGate(db: Db, s: WeeklySettings, editionId: string, model: string | null) {
  const r = (await db.query<any>(`SELECT count(*) FILTER (WHERE ref = $1)::int AS calls, coalesce(sum(cost_usd) FILTER (WHERE ref = $1), 0)::float AS edition_usd,
      coalesce(sum(cost_usd) FILTER (WHERE at >= date_trunc('month', now())), 0)::float AS month_usd FROM ai_runs WHERE task LIKE 'weekly.%'`, [editionId])).rows[0];
  if (r.calls >= s.models.maxCalls) throw new BudgetExceeded(`${r.calls} AI calls for this edition (limit ${s.models.maxCalls})`);
  if (s.budget.perEditionUsd != null && r.edition_usd >= s.budget.perEditionUsd) throw new BudgetExceeded(`$${r.edition_usd.toFixed(2)} spent on this edition (limit $${s.budget.perEditionUsd})`);
  if (s.budget.monthlyUsd != null && r.month_usd >= s.budget.monthlyUsd) throw new BudgetExceeded(`$${r.month_usd.toFixed(2)} spent on the newsletter this month (limit $${s.budget.monthlyUsd})`);
  if ((s.budget.perEditionUsd != null || s.budget.monthlyUsd != null) && model && costOf(await aiPrices(db), model, 1, 1) == null) throw new BudgetExceeded(`no price is set for ${model}`);
}
