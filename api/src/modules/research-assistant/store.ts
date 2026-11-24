// "Ask aipolicy": the page switch, the usage counts and the saved research sessions (migration 220;
// docs/RESEARCH-ASSISTANT.md §6). Privacy rule: no question text, filter value, reader or address is ever counted; a
// question is stored only inside a session that a signed-in reader saved, and only that reader can read it.
import type { Db } from '../../db.js';

export const PAGE_SETTING = 'research_assistant.page';
export const USAGE_EVENTS = ['plan', 'results', 'export_csv', 'export_xlsx', 'export_json', 'export_r', 'session_saved', 'session_deleted', 'answer', 'answer_refused'] as const;
export type UsageEvent = (typeof USAGE_EVENTS)[number];
/** The most sessions one reader can keep. */
export const MAX_SESSIONS = 50;

export async function pageVisible(db: Db): Promise<boolean> {
  const v = (await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = $1`, [PAGE_SETTING])).rows[0]?.value;
  return v?.visible !== false;
}
export async function setPageVisible(db: Db, visible: boolean, by: string) {
  await db.query(`INSERT INTO settings (key, value, updated_by, updated_at) VALUES ($1, $2::jsonb, $3, now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`, [PAGE_SETTING, JSON.stringify({ visible }), by]);
}
export async function pageSetting(db: Db) {
  const r = (await db.query<any>(`SELECT value, updated_by, updated_at FROM settings WHERE key = $1`, [PAGE_SETTING])).rows[0];
  return { visible: r?.value?.visible !== false, updated_by: r?.updated_by ?? null, updated_at: r?.updated_at ? new Date(r.updated_at).toISOString() : null };
}

/** Adds one to today's count of an event (row dataset '') and one per dataset it concerned. Counts only. */
export async function countUsage(db: Db, event: UsageEvent, datasets: string[] = []) {
  const ds = ['', ...new Set(datasets.filter(Boolean))];
  for (const d of ds) await db.query(`INSERT INTO ra_usage_daily (day, event, dataset, n) VALUES ((now() AT TIME ZONE 'UTC')::date, $1, $2, 1)
    ON CONFLICT (day, event, dataset) DO UPDATE SET n = ra_usage_daily.n + 1`, [event, d]);
}

/** The admin's overview: counts per day and event, per dataset, and the number of saved sessions (never their content). */
export async function usageOverview(db: Db, days = 30) {
  const d = Math.max(1, Math.min(366, Math.floor(days)));
  const byDay = (await db.query<any>(`SELECT day::text AS day, event, sum(n)::int AS n FROM ra_usage_daily WHERE dataset = '' AND day >= (now() AT TIME ZONE 'UTC')::date - $1::int
    GROUP BY 1, 2 ORDER BY 1 DESC, 2`, [d - 1])).rows;
  const totals = (await db.query<any>(`SELECT event, sum(n)::int AS n FROM ra_usage_daily WHERE day >= (now() AT TIME ZONE 'UTC')::date - $1::int AND dataset = ''
    GROUP BY 1 ORDER BY 1`, [d - 1])).rows;
  const byDataset = (await db.query<any>(`SELECT dataset, event, sum(n)::int AS n FROM ra_usage_daily WHERE dataset <> '' AND day >= (now() AT TIME ZONE 'UTC')::date - $1::int
    GROUP BY 1, 2 ORDER BY 1, 2`, [d - 1])).rows;
  const s = (await db.query<any>(`SELECT count(*)::int AS sessions, count(DISTINCT user_id)::int AS readers FROM ra_sessions`)).rows[0];
  return { days: d, totals, by_day: byDay, by_dataset: byDataset, saved_sessions: Number(s.sessions), readers_with_sessions: Number(s.readers) };
}

// ------------------------------------------------------------------ saved sessions (a reader's own)
export interface SessionInput { title: string; statement: string | null; choices: Record<string, unknown> }
const row = (r: any) => ({ id: r.id, title: r.title, statement: r.statement ?? null, choices: r.choices ?? {}, created_at: new Date(r.created_at).toISOString(), updated_at: new Date(r.updated_at).toISOString() });

export async function listSessions(db: Db, userId: string) {
  return (await db.query<any>(`SELECT * FROM ra_sessions WHERE user_id = $1 ORDER BY updated_at DESC, id LIMIT $2`, [userId, MAX_SESSIONS])).rows.map(row);
}
export async function getSession(db: Db, userId: string, id: string) {
  const r = (await db.query<any>(`SELECT * FROM ra_sessions WHERE user_id = $1 AND id::text = $2`, [userId, id])).rows[0];
  return r ? row(r) : null;
}
/** Saves a new session, or replaces one of the reader's own (`id`). Null: the reader already keeps the most allowed. */
export async function saveSession(db: Db, userId: string, s: SessionInput, id?: string) {
  if (id) {
    const r = (await db.query<any>(`UPDATE ra_sessions SET title = $3, statement = $4, choices = $5::jsonb, updated_at = now() WHERE user_id = $1 AND id::text = $2 RETURNING *`,
      [userId, id, s.title, s.statement, JSON.stringify(s.choices)])).rows[0];
    return r ? row(r) : undefined;
  }
  const n = Number((await db.query<any>(`SELECT count(*)::int AS n FROM ra_sessions WHERE user_id = $1`, [userId])).rows[0].n);
  if (n >= MAX_SESSIONS) return null;
  return row((await db.query<any>(`INSERT INTO ra_sessions (user_id, title, statement, choices) VALUES ($1,$2,$3,$4::jsonb) RETURNING *`, [userId, s.title, s.statement, JSON.stringify(s.choices)])).rows[0]);
}
export async function deleteSession(db: Db, userId: string, id: string) {
  return (await db.query(`DELETE FROM ra_sessions WHERE user_id = $1 AND id::text = $2 RETURNING id`, [userId, id])).rows.length > 0;
}
