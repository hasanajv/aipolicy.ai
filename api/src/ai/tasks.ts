// M4.7 AI task registry and limits (docs/AI-TASKS.md; migration 192_ai_task_registry.sql).
//
// Every AI call carries a task name (ai.json({ task: 'news.write', … })). The registry `ai_tasks` lets an administrator
// set, per task, what the master control (ai/control.ts: pause, daily and monthly ceiling for ALL AI) cannot:
//   enabled            off → that task is refused with AiUnavailable; every other task (and all class A work) continues
//   openai_model       the OpenAI model for this task (must have a price, like every model)
//   max_output_tokens  a cap on the output tokens a call of this task may ask for
//   daily_usd / monthly_usd / max_calls_per_day   limits of this task alone, on top of the master ceilings
// The master control is applied first and is not changed here: a task limit can only make AI do less, never more.
// A task name matches a row exactly or by a prefix ending at a dot ('intel.embed' covers 'intel.embed.records'); a task
// without a row has no task limit (the master control still applies).
import type { Db } from '../db.js';

export interface AiTask {
  task: string; area: string; label: string; automation_class: string; enabled: boolean; openai_model: string | null; max_output_tokens: number | null;
  daily_usd: number | null; monthly_usd: number | null; max_calls_per_day: number | null; note: string | null; updated_by: string | null; updated_at: string | null;
  /** Migration 274 (docs/COST-CONTROLS.md): the cost ledger, attribution and the budget policy of the task. */
  /** Migration 280: a model assigned by name (any provider; NULL = routing default) and the task's complexity. */
  model: string | null; complexity: 'routine' | 'complex';
  mode: 'A' | 'B' | 'C' | 'manual'; ledger: 'operational' | 'ask'; workflow: string | null; agent: string | null; pillar: string | null; essential: boolean; essential_authorised: boolean; approved_until: string | null;
}
export type AiTaskLimits = Pick<AiTask, 'enabled' | 'openai_model' | 'max_output_tokens' | 'daily_usd' | 'monthly_usd' | 'max_calls_per_day' | 'note'>;
export const TASK_LIMIT_FIELDS = ['enabled', 'openai_model', 'max_output_tokens', 'daily_usd', 'monthly_usd', 'max_calls_per_day', 'note'] as const;

const num = (v: unknown) => (v == null ? null : Number(v));
const row = (r: any): AiTask => ({ task: r.task, area: r.area, label: r.label, automation_class: r.automation_class, enabled: r.enabled, openai_model: r.openai_model ?? null,
  max_output_tokens: num(r.max_output_tokens), daily_usd: num(r.daily_usd), monthly_usd: num(r.monthly_usd), max_calls_per_day: num(r.max_calls_per_day), note: r.note ?? null,
  updated_by: r.updated_by ?? null, updated_at: r.updated_at ? new Date(r.updated_at).toISOString() : null,
  model: r.model ?? null, complexity: r.complexity === 'complex' ? 'complex' : 'routine', mode: r.mode ?? 'manual', ledger: r.ledger === 'ask' ? 'ask' : 'operational', workflow: r.workflow ?? null, agent: r.agent ?? null, pillar: r.pillar ?? null, essential: !!r.essential,
  essential_authorised: !!r.essential_authorised, approved_until: r.approved_until ? new Date(r.approved_until).toISOString() : null });

let cache: { at: number; db: Db; tasks: AiTask[] } | null = null;
export const clearAiTaskCache = () => { cache = null; };

/** All registered tasks (cached 15 s, like the master control). A missing table (older database) reads as none. */
export async function readAiTasks(db: Db, fresh = false): Promise<AiTask[]> {
  if (!fresh && cache && cache.db === db && Date.now() - cache.at < 15_000) return cache.tasks;
  const tasks = (await db.query<any>(`SELECT * FROM ai_tasks ORDER BY area, task`).catch(() => ({ rows: [] as any[] }))).rows.map(row);
  cache = { at: Date.now(), db, tasks };
  return tasks;
}

/** The row that governs a task name: exact match, else the longest prefix ending at a dot. */
export function taskFor(tasks: AiTask[], name: string): AiTask | null {
  let best: AiTask | null = null;
  for (const t of tasks) if ((name === t.task || name.startsWith(t.task + '.')) && (!best || t.task.length > best.task.length)) best = t;
  return best;
}

const likeEscape = (s: string) => s.replace(/[\\%_]/g, (m) => '\\' + m);
/** Spending and calls of one registered task (its own name and every name below it). */
export async function taskUsage(db: Db, task: string) {
  const r = (await db.query<any>(`SELECT
      coalesce(sum(cost_usd) FILTER (WHERE at >= (date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')), 0) AS day_usd,
      coalesce(sum(cost_usd) FILTER (WHERE at >= (date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')), 0) AS month_usd,
      count(*) FILTER (WHERE at >= (date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'))::int AS day_calls
    FROM ai_runs WHERE (task = $1 OR task LIKE $2) AND at >= (date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') - interval '1 day'`, [task, likeEscape(task) + '.%'])).rows[0];
  return { dayUsd: Number(r.day_usd), monthUsd: Number(r.month_usd), dayCalls: Number(r.day_calls) };
}

/** The refusal reason for a task, or null when its own limits allow the call. Never loosens the master control. */
export async function taskRefusal(db: Db, t: AiTask | null): Promise<string | null> {
  if (!t) return null;
  if (!t.enabled) return `The AI task ${t.task} is switched off in the admin (Settings, AI & automation, AI tasks); no AI call was made`;
  if (t.daily_usd == null && t.monthly_usd == null && t.max_calls_per_day == null) return null;
  const u = await taskUsage(db, t.task);
  if (t.max_calls_per_day != null && u.dayCalls >= t.max_calls_per_day) return `The daily call limit of the AI task ${t.task} (${t.max_calls_per_day}) is reached; it resumes tomorrow (UTC)`;
  if (t.daily_usd != null && u.dayUsd >= t.daily_usd) return `The daily limit of the AI task ${t.task} ($${t.daily_usd}) is reached; it resumes tomorrow (UTC)`;
  if (t.monthly_usd != null && u.monthUsd >= t.monthly_usd) return `The monthly limit of the AI task ${t.task} ($${t.monthly_usd}) is reached; it resumes next month (UTC)`;
  return null;
}

/** Change one task's limits (administrators). Writes the history row and returns the task; the master control is untouched. */
export async function writeAiTask(db: Db, task: string, patch: Partial<AiTaskLimits>, reason: string, by: string): Promise<AiTask | null> {
  const out = await db.transaction(async (tx) => {
    const cur = (await tx.query<any>(`SELECT * FROM ai_tasks WHERE task = $1 FOR UPDATE`, [task])).rows[0];
    if (!cur) return null;
    const prev = row(cur);
    const next: AiTaskLimits = { enabled: prev.enabled, openai_model: prev.openai_model, max_output_tokens: prev.max_output_tokens, daily_usd: prev.daily_usd, monthly_usd: prev.monthly_usd,
      max_calls_per_day: prev.max_calls_per_day, note: prev.note };
    for (const k of TASK_LIMIT_FIELDS) if (k in patch) (next as any)[k] = (patch as any)[k];
    await tx.query(`UPDATE ai_tasks SET enabled = $2, openai_model = $3, max_output_tokens = $4, daily_usd = $5, monthly_usd = $6, max_calls_per_day = $7, note = $8, updated_by = $9, updated_at = now() WHERE task = $1`,
      [task, next.enabled, next.openai_model, next.max_output_tokens, next.daily_usd, next.monthly_usd, next.max_calls_per_day, next.note, by]);
    const pick = (t: AiTaskLimits) => Object.fromEntries(TASK_LIMIT_FIELDS.map((k) => [k, (t as any)[k]]));
    await tx.query(`INSERT INTO ai_task_history (task, previous, next, reason, changed_by) VALUES ($1, $2::jsonb, $3::jsonb, $4, $5)`, [task, JSON.stringify(pick(prev)), JSON.stringify(pick(next)), reason.trim(), by]);
    return row((await tx.query<any>(`SELECT * FROM ai_tasks WHERE task = $1`, [task])).rows[0]);
  });
  clearAiTaskCache();
  return out;
}
