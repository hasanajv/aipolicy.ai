// Attempts of the collectors that run as per-source queue jobs (M4.5 Register refresh, M4.6 Incident Map intake and
// link check): one src_attempts row per attempt, opened before the first request and closed with its outcome, so the
// source registry shows every try (retries included) with its job. The generic connector runner
// (modules/connectors/registry.ts) writes the same table the same way.
import type { Db } from '../../db.js';

export async function startAttempt(db: Db, a: { source_id: string; job_id?: number | null; url?: string | null; actor: string }): Promise<number> {
  return (await db.query<{ id: number }>(`INSERT INTO src_attempts (source_id, kind, job_id, url, actor) VALUES ($1,'collection',$2,$3,$4) RETURNING id::int AS id`,
    [a.source_id, a.job_id ?? null, a.url ?? null, a.actor])).rows[0]!.id;
}

export interface AttemptOutcome { ok: boolean; http_status?: number | null; error_class?: string | null; message?: string | null; content_type?: string | null; bytes?: number | null; ms?: number | null;
  found?: number | null; new_docs?: number | null; changed?: number | null }
export async function finishAttempt(db: Db, id: number, o: AttemptOutcome) {
  await db.query(`UPDATE src_attempts SET finished_at = now(), ok = $2, http_status = $3, error_class = $4, message = $5, content_type = $6, bytes = $7, ms = $8, found = $9, new_docs = $10, changed = $11 WHERE id = $1`,
    [id, o.ok, o.http_status ?? null, o.ok ? null : o.error_class ?? null, o.message?.slice(0, 500) ?? null, o.content_type?.slice(0, 120) ?? null, o.bytes ?? null, o.ms ?? null,
      o.ok ? o.found ?? null : null, o.new_docs ?? null, o.changed ?? null]);
}
