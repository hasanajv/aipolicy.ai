// aipolicy Monthly (formerly the Weekly) — the public gate, extended to every dataset (M7.7; docs/AIPOLICY-MONTHLY.md §3a).
//
// The confidentiality classes (confidential.ts) decide what may be considered. This gate checks, for every candidate,
// that the record it stands for IS STILL PUBLIC in its own dataset, by that dataset's own public rule — at collection
// (before selection), at approval and again right before any send. A candidate that stopped being public (unpublished,
// withdrawn, hidden, merged, dataset no longer listed) is excluded; if it was already in the approved text, approval is
// refused and sending is held back with the reason. Unknown kinds of reference fail closed. The Bias Registry contributes
// its published aggregate figures only (registry:pulse:<id> of a live pulse) — any other Registry reference is refused.
import type { Db } from '../db.js';
import { resolveSubject } from '../modules/corrections/subjects.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const one = async (db: Db, sql: string, p: unknown[]) => (await db.query(sql, p)).rows.length > 0;

/** Is the record behind a newsletter reference public right now? `period` serves the grouped Register references. */
export async function stillPublic(db: Db, ref: string, period?: { start: string; end: string }): Promise<boolean> {
  const [kind, ...rest] = ref.split(':');
  const id = rest.join(':');
  switch (kind) {
    case 'news': return UUID.test(id) && one(db, `SELECT 1 FROM news_stories WHERE id::text = $1 AND status = 'published'`, [id]);
    case 'hub_dev': return one(db, `SELECT 1 FROM intel_public_developments WHERE id::text = $1 AND state = 'published'`, [id]);
    case 'hub_record': return UUID.test(id) && one(db, `SELECT 1 FROM intel_records WHERE id::text = $1 AND state = 'published' AND deleted_at IS NULL AND merged_into IS NULL`, [id]);
    case 'milestone': return one(db, `SELECT 1 FROM intel_milestones m JOIN intel_records r ON r.id = m.record_id WHERE m.id::text = $1 AND m.state = 'published' AND r.state = 'published' AND r.deleted_at IS NULL`, [id]);
    case 'research': return one(db, `SELECT 1 FROM research_outputs WHERE id::text = $1 AND classification IN ('public','public_with_approval')`, [id]);
    case 'study': return one(db, `SELECT 1 FROM experiments WHERE id::text = $1 AND ((status = 'live' AND launched_at IS NOT NULL) OR results_published_at IS NOT NULL)`, [id]);
    case 'registry': {
      const m = /^pulse:(.+)$/.exec(id);
      return !!m && one(db, `SELECT 1 FROM registry_pulse WHERE id::text = $1 AND (data->>'live')::boolean IS TRUE`, [m[1]]);
    }
    // Monthly (245): the figures of a database, counted live under its own public rule — public while the database is listed.
    case 'figures': return /^[a-z-]{2,60}$/.test(id) && id !== 'bias-registry' && listed(db, id);
    case 'correction': return (await one(db, `SELECT 1 FROM corr_public_history WHERE entry_id = $1 AND state = 'published'`, [id]))
      && !!(await subjectOfEntry(db, id));
    case 'dataset': {
      const [dataset, ...r] = id.split(':');
      const rid = r.join(':');
      if (!dataset || !rid) return false;
      if (dataset === 'algorithm-register' && rid.startsWith('group:')) {
        if (!period) return false;
        const country = rid.slice(6);
        return (await listed(db, dataset)) && one(db, `SELECT 1 FROM algo_systems r WHERE r.hidden_at IS NULL AND r.withdrawn_at IS NULL AND coalesce(r.jurisdiction, 'none') = $1
          AND r.created_at >= $2::date AND r.created_at < $3::date + 1`, [country, period.start, period.end]);
      }
      return !!(await resolveSubject(db, dataset, rid));
    }
    default: return false;   // fail closed
  }
}
const listed = async (db: Db, dataset: string) => one(db, `SELECT 1 FROM ds_datasets WHERE id = $1 AND public AND status <> 'planned'`, [dataset]);
async function subjectOfEntry(db: Db, entryId: string) {
  const e = (await db.query<any>(`SELECT h.dataset, h.subject_type, h.subject_id FROM corr_public_history h WHERE h.entry_id = $1`, [entryId])).rows[0];
  return e ? resolveSubject(db, e.dataset, e.subject_id, e.subject_type) : null;
}

export interface GateResult { stage: string; at: string; checked: number; removed: { ref: string; title: string; included: boolean }[] }

/**
 * Check every eligible candidate of an edition. Those no longer public become ineligible and are taken out of the
 * selection. Returns what was removed; `included: true` means the item was in the selection (the written text may cite it).
 */
export async function publicGate(db: Db, editionId: string, stage: 'collection' | 'approval' | 'sending'): Promise<GateResult> {
  const ed = (await db.query<any>(`SELECT period_start, period_end FROM newsletter_editions WHERE id = $1`, [editionId])).rows[0];
  const d = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v)).slice(0, 10);
  const period = ed ? { start: d(ed.period_start), end: d(ed.period_end) } : undefined;
  const cands = (await db.query<any>(`SELECT ref, title, classification, included FROM newsletter_candidates WHERE edition_id = $1 AND (eligible OR included)`, [editionId])).rows;
  const removed: GateResult['removed'] = [];
  for (const c of cands) {
    if (await stillPublic(db, c.ref, period)) continue;
    removed.push({ ref: c.ref, title: c.classification === 'public' ? c.title : `(${c.classification} record)`, included: !!c.included });
    await db.query(`UPDATE newsletter_candidates SET eligible = false, included = false, eligibility_reason = $3, reason = $3 WHERE edition_id = $1 AND ref = $2`,
      [editionId, c.ref, `No longer public in its dataset (checked at ${stage}): excluded`]);
  }
  const result: GateResult = { stage, at: new Date().toISOString(), checked: cands.length, removed };
  await db.query(`UPDATE newsletter_editions SET public_gate = $2::jsonb WHERE id = $1`, [editionId, JSON.stringify(result)]);
  return result;
}
