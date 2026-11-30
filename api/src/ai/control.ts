// The owner's master control over AI spending, set in the admin panel (Settings → AI & automation):
//   - paused: no AI call is made anywhere (news writing, Hub extraction and verification, Ask, briefings, images,
//     embeddings, aipolicy Monthly, Lab summaries and benchmarks). Everything else keeps working: sources are still read,
//     reports, studies, the Hub and the site are unaffected, and the work that needs AI simply waits.
//   - dailyUsd: one ceiling for ALL AI spending per day (UTC), on top of the per-area limits. null = no ceiling.
//   - monthlyUsd: one ceiling for ALL AI spending in the current calendar month (UTC). null = no ceiling.
//   - askPerDay: the most questions "Ask Intelligence Hub" answers per day, all visitors together. null = the server
//     value INTEL_ASK_DAILY_MAX (default 300).
// Every AI call passes the gate in ai/llm.ts, which applies all of this and refuses a model with no price (a call whose
// cost cannot be counted would slip past both ceilings).
// Stored in settings('ai.control'). At the first start of a server (nothing stored yet) the server, the worker and the
// preview store `paused` from AI_START_PAUSED, which means paused unless it is "0" or "false" (config.ts): a new server
// starts paused, so nothing is spent until the owner switches AI on, and later restarts keep the admin's choice
// whatever AI_START_PAUSED says. Should the row ever be missing, `paused` follows AI_START_PAUSED again.
import type { Db } from '../db.js';

export interface AiControl { paused: boolean; dailyUsd: number | null; monthlyUsd: number | null; askPerDay: number | null }
/** Defaults: the daily ceiling recommended by the AI cost review of 18 Nov 2026 (reports/AI-COST-ESTIMATE-2026-11.md,
 *  section 7); the monthly ceiling is the owner's operational AI cap of 30 Nov 2026 (US$40, replacing 45). Since aipolicy
 *  2.0 Phase 1 both apply to the OPERATIONAL ledger only: Ask aipolicy has its own ledger (ai/budget.ts) and is never
 *  counted here. The monthly ceiling is the cap the operational ledger reserves against (docs/COST-CONTROLS.md). */
export const DEFAULT_DAILY_USD = 1.5;
export const DEFAULT_MONTHLY_USD = 40;

let cache: { at: number; db: Db; value: AiControl } | null = null;
export const clearAiControlCache = () => { cache = null; };

const money = (v: unknown, max: number) => (v == null ? null : Math.max(0, Math.min(max, Number(v) || 0)));
const count = (v: unknown) => (v == null ? null : Math.max(0, Math.min(100_000, Math.floor(Number(v) || 0))));

export async function readAiControl(db: Db, startPaused: boolean, fresh = false): Promise<AiControl> {
  if (!fresh && cache && cache.db === db && Date.now() - cache.at < 15_000) return cache.value;
  const v = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'ai.control'`)).rows[0]?.value;
  const value: AiControl = {
    paused: typeof v?.paused === 'boolean' ? v.paused : startPaused,
    dailyUsd: v && 'dailyUsd' in v ? money(v.dailyUsd, 1000) : DEFAULT_DAILY_USD,
    monthlyUsd: v && 'monthlyUsd' in v ? money(v.monthlyUsd, 10_000) : DEFAULT_MONTHLY_USD,
    askPerDay: v && 'askPerDay' in v ? count(v.askPerDay) : null,
  };
  cache = { at: Date.now(), db, value };
  return value;
}

/**
 * First start: store the master control once (paused from AI_START_PAUSED, the default ceilings), so that the choice
 * made later in the admin panel is what every restart reads. A stored value is never changed here.
 */
export async function ensureAiControl(db: Db, startPaused: boolean): Promise<AiControl> {
  await db.query(`INSERT INTO settings (key, value, updated_by, updated_at) VALUES ('ai.control', $1::jsonb, 'first start (AI_START_PAUSED)', now()) ON CONFLICT (key) DO NOTHING`,
    [JSON.stringify({ paused: !!startPaused, dailyUsd: DEFAULT_DAILY_USD, monthlyUsd: DEFAULT_MONTHLY_USD, askPerDay: null })]);
  clearAiControlCache();
  return readAiControl(db, startPaused, true);
}

/** Saves the control. Fields left out (monthlyUsd, askPerDay from an older admin page) keep their stored value. */
export async function writeAiControl(db: Db, value: Partial<AiControl> & { paused: boolean; dailyUsd: number | null }, by: string): Promise<AiControl> {
  const cur = await readAiControl(db, true, true);
  const clean: AiControl = { paused: !!value.paused, dailyUsd: money(value.dailyUsd, 1000),
    // Never above the owner's operational cap (US$40): raising it needs a code change and a DECISIONS.md entry.
    monthlyUsd: 'monthlyUsd' in value ? money(value.monthlyUsd, 40) : cur.monthlyUsd, askPerDay: 'askPerDay' in value ? count(value.askPerDay) : cur.askPerDay };
  await db.query(`INSERT INTO settings (key, value, updated_by, updated_at) VALUES ('ai.control', $1::jsonb, $2, now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`, [JSON.stringify(clean), by]);
  clearAiControlCache();
  return clean;
}

/** Operational AI spending recorded today (UTC), in US dollars (Ask aipolicy has its own ledger and is not counted). */
export async function aiSpentToday(db: Db): Promise<number> {
  return Number((await db.query<{ usd: string | null }>(`SELECT sum(cost_usd) AS usd FROM ai_runs WHERE ledger = 'operational' AND at >= (date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')`)).rows[0]?.usd ?? 0);
}
/** Operational AI spending recorded in the current calendar month (UTC), in US dollars. */
export async function aiSpentThisMonth(db: Db): Promise<number> {
  return Number((await db.query<{ usd: string | null }>(`SELECT sum(cost_usd) AS usd FROM ai_runs WHERE ledger = 'operational' AND at >= (date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')`)).rows[0]?.usd ?? 0);
}
