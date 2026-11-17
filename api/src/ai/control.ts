// The owner's master control over AI spending, set in the admin panel (Settings → AI & automation):
//   - paused: no AI call is made anywhere (news writing, Hub extraction and verification, summaries, benchmarks).
//     Everything else keeps working: sources are still read, reports, studies, the Hub and the site are unaffected,
//     and the work that needs AI simply waits.
//   - dailyUsd: one ceiling for ALL AI spending per day (UTC), on top of the per-area limits. null = no ceiling.
// Stored in settings('ai.control'). When nothing is stored, `paused` follows AI_START_PAUSED (a new server starts
// paused, so nothing is spent until the owner switches AI on).
import type { Db } from '../db.js';

export interface AiControl { paused: boolean; dailyUsd: number | null }
export const DEFAULT_DAILY_USD = 5;

let cache: { at: number; db: Db; value: AiControl } | null = null;
export const clearAiControlCache = () => { cache = null; };

export async function readAiControl(db: Db, startPaused: boolean, fresh = false): Promise<AiControl> {
  if (!fresh && cache && cache.db === db && Date.now() - cache.at < 15_000) return cache.value;
  const v = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'ai.control'`)).rows[0]?.value;
  const value: AiControl = {
    paused: typeof v?.paused === 'boolean' ? v.paused : startPaused,
    dailyUsd: v && 'dailyUsd' in v ? (v.dailyUsd == null ? null : Math.max(0, Number(v.dailyUsd) || 0)) : DEFAULT_DAILY_USD,
  };
  cache = { at: Date.now(), db, value };
  return value;
}

export async function writeAiControl(db: Db, value: AiControl, by: string): Promise<AiControl> {
  const clean: AiControl = { paused: !!value.paused, dailyUsd: value.dailyUsd == null ? null : Math.max(0, Math.min(1000, Number(value.dailyUsd) || 0)) };
  await db.query(`INSERT INTO settings (key, value, updated_by, updated_at) VALUES ('ai.control', $1::jsonb, $2, now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`, [JSON.stringify(clean), by]);
  clearAiControlCache();
  return clean;
}

/** All AI spending recorded today (UTC), in US dollars. */
export async function aiSpentToday(db: Db): Promise<number> {
  return Number((await db.query<{ usd: string | null }>(`SELECT sum(cost_usd) AS usd FROM ai_runs WHERE at >= date_trunc('day', now())`)).rows[0]?.usd ?? 0);
}
