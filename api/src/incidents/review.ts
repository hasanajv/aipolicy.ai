// Periodic review of Incident Map cases (M2.1; migration 072). Internal record-keeping only: nothing here changes what
// the public sees, and nothing is ever published, unpublished or edited.
//
//   next review   (the last time a person marked the case reviewed, else its first publication, else its creation)
//                 + the review interval of its status group: settings "incidents.settings".reviewMonths, editable by
//                 admins (defaults: alleged or pending 6 months, established 12, reported 12, not upheld 24; a case
//                 without a status group uses the "reported" interval)
//   last checked  the latest link check of any of its sources (monthly check, "Check links now")
//   overdue       a PUBLISHED case whose next review date has passed. Overdue cases become review tasks (rev_tasks queue
//                 incident_review_due, mirrored by review-sync) and appear in the data quality report ("review_overdue").
// refreshReviewSchedule() is idempotent and touches only the rows whose derived values change.
import type { Db } from '../db.js';
import { addHistory, incidentSettings } from './store.js';

export async function refreshReviewSchedule(db: Db, o: { now?: Date; caseId?: string | null; history?: boolean } = {}) {
  const s = await incidentSettings(db);
  const m = s.reviewMonths;
  const now = (o.now ?? new Date()).toISOString();
  const rows = (await db.query<{ id: string; review_overdue: boolean; was_overdue: boolean }>(`
    WITH calc AS (
      SELECT c.id, c.review_overdue AS was_overdue,
        coalesce(c.last_reviewed_at, c.first_published_at, c.created_at) + make_interval(months => CASE c.status_group
          WHEN 'alleged_or_pending' THEN $1::int WHEN 'established' THEN $2::int WHEN 'not_upheld' THEN $4::int ELSE $3::int END) AS next_review_at,
        (SELECT max(x.last_checked) FROM im_sources x WHERE x.case_id = c.id) AS last_checked_at
      FROM im_cases c WHERE ($6::text IS NULL OR c.id = $6))
    UPDATE im_cases c SET next_review_at = k.next_review_at, last_checked_at = k.last_checked_at,
      review_overdue = (c.state = 'published' AND k.next_review_at < $5::timestamptz)
    FROM calc k WHERE k.id = c.id AND (c.next_review_at IS DISTINCT FROM k.next_review_at OR c.last_checked_at IS DISTINCT FROM k.last_checked_at
      OR c.review_overdue IS DISTINCT FROM (c.state = 'published' AND k.next_review_at < $5::timestamptz))
    RETURNING c.id, c.review_overdue, k.was_overdue`, [m.alleged_or_pending, m.established, m.reported, m.not_upheld, now, o.caseId ?? null])).rows;
  let flagged = 0;
  for (const r of rows) if (r.review_overdue && !r.was_overdue) {
    flagged++;
    if (o.history !== false) await addHistory(db, r.id, 'review schedule', 'flag', [], 'Periodic review due: the review interval of this case\'s status group has passed. Check the sources and the status, then mark the case reviewed.');
  }
  return { updated: rows.length, newly_overdue: flagged, overdue: (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM im_cases WHERE review_overdue`)).rows[0]!.n };
}

/** A person marks a case reviewed: the next review moves on by the interval of its status group. */
export async function markReviewed(db: Db, id: string, by: string, note?: string | null, now = new Date()) {
  await db.query(`UPDATE im_cases SET last_reviewed_at = $2, last_reviewed_by = $3 WHERE id = $1`, [id, now.toISOString(), by]);
  await refreshReviewSchedule(db, { now, caseId: id, history: false });
  await addHistory(db, id, by, 'reviewed', [], note?.trim() ? `Periodic review: ${note.trim().slice(0, 1500)}` : 'Periodic review done.');
  return (await db.query<any>(`SELECT reviewer, last_reviewed_at, last_reviewed_by, next_review_at, review_overdue FROM im_cases WHERE id = $1`, [id])).rows[0];
}

/** Assign (or clear) the reviewer of a case. */
export async function setReviewer(db: Db, id: string, reviewer: string | null, by: string) {
  const cur = (await db.query<{ reviewer: string | null }>(`SELECT reviewer FROM im_cases WHERE id = $1`, [id])).rows[0];
  if (!cur || (cur.reviewer ?? null) === reviewer) return false;
  await db.query(`UPDATE im_cases SET reviewer = $2 WHERE id = $1`, [id, reviewer]);
  await addHistory(db, id, by, 'reviewer', [{ field: 'reviewer', from: cur.reviewer ?? null, to: reviewer }], reviewer ? `Reviewer: ${reviewer}` : 'Reviewer removed.');
  return true;
}
