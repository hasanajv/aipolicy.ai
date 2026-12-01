// The monthly cycle's settings (aipolicy 2.0 Phase 4, WP4.2; docs/AUTOMATION.md §3): settings 'automation.cycle'
// (migration 296). Off by default: the owner turns the schedule on. AI is not switched on by anything here.
import type { Db } from '../../db.js';

/** The worker job that advances the monthly cycle. It lives here (a module without run-time imports) and not in
 *  jobs/monthly-update-cycle.ts: worker.ts uses the name while it loads, and worker.ts and the cycle import each other
 *  through the admin routes — started from the cycle's own command line (`npm run monthly:cycle`), the name was read
 *  before the cycle module had finished loading ("Cannot access 'CYCLE_JOB' before initialization"; found by the release
 *  verification of 1 Dec 2026). */
export const CYCLE_JOB = 'monthly-cycle';

export interface CycleSettings { enabled: boolean; day: number; hour: number; minute: number; rebuildHookUrl: string }
export const DEFAULT_CYCLE: CycleSettings = { enabled: false, day: 1, hour: 2, minute: 0, rebuildHookUrl: '' };

const int = (v: unknown, lo: number, hi: number, d: number) => { const x = Math.floor(Number(v)); return Number.isFinite(x) && x >= lo && x <= hi ? x : d; };
/** Only an https address (no credentials in it) is kept as the rebuild hook; anything else reads as empty (no call). */
export function cleanHook(v: unknown): string {
  if (typeof v !== 'string' || !v.trim()) return '';
  try { const u = new URL(v.trim()); return u.protocol === 'https:' && !u.username && !u.password && u.toString().length <= 500 ? u.toString() : ''; } catch { return ''; }
}
export function cleanCycle(v: any): CycleSettings {
  return { enabled: v?.enabled === true, day: int(v?.day, 1, 28, 1), hour: int(v?.hour, 0, 23, 2), minute: int(v?.minute, 0, 59, 0), rebuildHookUrl: cleanHook(v?.rebuildHookUrl) };
}
export async function readCycleSettings(db: Db): Promise<CycleSettings> {
  const v = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'automation.cycle'`).catch(() => ({ rows: [] as any[] }))).rows[0]?.value;
  return cleanCycle(v ?? DEFAULT_CYCLE);
}
export async function writeCycleSettings(db: Db, next: CycleSettings, by: string): Promise<CycleSettings> {
  const clean = cleanCycle(next);
  await db.query(`INSERT INTO settings (key, value, updated_by, updated_at) VALUES ('automation.cycle', $1::jsonb, $2, now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`, [JSON.stringify(clean), by]);
  return clean;
}

/** This month's start time of the scheduled cycle (UTC). */
export const startOf = (s: CycleSettings, year: number, month: number) => new Date(Date.UTC(year, month, s.day, s.hour, s.minute));

/** When the next scheduled cycle starts (null while the schedule is off). `ranThisMonth`: the month's cycle already ran. */
export function nextCycleAt(s: CycleSettings, now: Date, ranThisMonth: boolean): Date | null {
  if (!s.enabled) return null;
  const here = startOf(s, now.getUTCFullYear(), now.getUTCMonth());
  if (!ranThisMonth) return here.getTime() > now.getTime() ? here : now;
  return startOf(s, now.getUTCFullYear(), now.getUTCMonth() + 1);
}
