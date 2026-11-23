// M4.7 AI operations: every AI OUTPUT that is meant to become part of a record (an extraction, a draft, a suggested
// code) is kept here, apart from the record (migration 192). The output is never edited and nothing is ever written
// into a record from here: a person accepts or rejects the operation with a reason, and the dataset's own reviewed flow
// (a proposal in Verify, an Incident Map case in review, a Register coding decision) is what changes a record.
// Nothing calls recordAiOperation while AI is paused.
import type { Db } from '../db.js';

export interface AiOperationInput {
  task: string; dataset?: string | null; subject_type?: string | null; subject_id?: string | null; field?: string | null;
  output: unknown; prompt_version?: string | null; provider?: string | null; model?: string | null; ai_run_id?: number | null; cost_usd?: number | null;
}
export async function recordAiOperation(db: Db, o: AiOperationInput): Promise<number> {
  return Number((await db.query<{ id: string }>(`INSERT INTO ai_operations (task, dataset, subject_type, subject_id, field, output, prompt_version, provider, model, ai_run_id, cost_usd)
    VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,$11) RETURNING id`, [o.task, o.dataset ?? null, o.subject_type ?? null, o.subject_id ?? null, o.field ?? null, JSON.stringify(o.output ?? null),
    o.prompt_version ?? null, o.provider ?? null, o.model ?? null, o.ai_run_id ?? null, o.cost_usd ?? null])).rows[0]!.id);
}

/** A person's decision on an open operation. Returns false when it is not open (decisions are final). */
export async function decideAiOperation(db: Db, id: number, decision: 'accepted' | 'rejected', note: string, by: string): Promise<boolean> {
  return (await db.query(`UPDATE ai_operations SET state = $2, decided_by = $3, decided_at = now(), decision_note = $4 WHERE id = $1 AND state = 'suggested' RETURNING id`,
    [id, decision, by, note.trim()])).rows.length === 1;
}

export async function listAiOperations(db: Db, q: { state?: string; task?: string; limit?: number }) {
  const w: string[] = ['true'], p: unknown[] = [];
  if (q.state && ['suggested', 'accepted', 'rejected', 'superseded'].includes(q.state)) { p.push(q.state); w.push(`state = $${p.length}`); }
  if (q.task && /^[a-z0-9_.]{2,80}$/.test(q.task)) { p.push(q.task); w.push(`(task = $${p.length} OR task LIKE $${p.length} || '.%')`); }
  p.push(Math.max(1, Math.min(200, q.limit ?? 50)));
  const items = (await db.query<any>(`SELECT id::int AS id, task, dataset, subject_type, subject_id, field, output, prompt_version, provider, model, cost_usd, state, decided_by, decided_at, decision_note, created_at
    FROM ai_operations WHERE ${w.join(' AND ')} ORDER BY created_at DESC, id DESC LIMIT $${p.length}`, p)).rows
    .map((r) => ({ ...r, cost_usd: r.cost_usd == null ? null : Number(r.cost_usd), decided_at: r.decided_at ? new Date(r.decided_at).toISOString() : null, created_at: new Date(r.created_at).toISOString() }));
  const counts = (await db.query<any>(`SELECT state, count(*)::int AS n FROM ai_operations GROUP BY state`)).rows;
  return { items, counts: Object.fromEntries(counts.map((c) => [c.state, c.n])) };
}
