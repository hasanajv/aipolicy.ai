// Threshold values of the AI Law Provision Matrix (migration 355; docs/LAW-PROVISION-MATRIX.md §11): the figures behind the
// provision `systemic_risk_threshold` — value as written, power of ten, unit, what it triggers, article, the instrument's words,
// status with its own source — attached to the Law & Standards record of the instrument (or, while the instrument is still a
// Law & Standards candidate, to that candidate). Moved here from the AI Geopolitics observatory by the dividing rule (owner,
// 1 Dec 2026): a governance instrument lives in a database once; the observatory shows these values only as a view.
// A value is published only by a person, and only once its instrument is a Law & Standards record.
import type { Db } from '../../../db.js';
import { LpmError, type Actor } from './store.js';
import { gateVerdict } from '../../publishing/monthly-gate.js';

export async function thresholdValues(db: Db, o: { state?: string } = {}) {
  await resolveProposals(db);
  const rows = (await db.query<any>(`SELECT v.id::int AS id, v.title, v.jurisdiction, v.value_text, v.value_log10, v.unit, v.article, v.quote, v.source_url, v.status, v.status_quote, v.status_url, v.state,
      v.record_id::text AS record_id, v.proposal_id::text AS proposal_id, v.law_id, v.verification, v.review_note, v.approved_by_name, v.approved_at, v.origin,
      r.title AS record_title, r.state AS record_state, p.status AS proposal_status
    FROM lpm_threshold_values v LEFT JOIN intel_records r ON r.id = v.record_id LEFT JOIN intel_proposals p ON p.id = v.proposal_id
    ${o.state ? 'WHERE v.state = $1' : ''} ORDER BY v.jurisdiction, v.value_log10 DESC, v.id`, o.state ? [o.state] : [])).rows;
  return { items: rows, note: 'Threshold values of the provision "Threshold for the most capable models". A value attached to a Law & Standards candidate is approved once the candidate has become a record (verification queue).' };
}

/** A value attached to a proposal follows it to the record the proposal created (applyProposal stores the evidence with both ids). */
export async function resolveProposals(db: Db) {
  await db.query(`UPDATE lpm_threshold_values v SET record_id = e.record_id, law_id = coalesce(v.law_id, (SELECT l.id FROM lpm_laws l WHERE l.record_id = e.record_id)), updated_at = now()
    FROM (SELECT DISTINCT ON (proposal_id) proposal_id, record_id FROM intel_evidence WHERE proposal_id IS NOT NULL AND record_id IS NOT NULL ORDER BY proposal_id, id) e
    WHERE v.record_id IS NULL AND v.proposal_id = e.proposal_id`);
}

export async function decideThresholdValues(db: Db, ids: (string | number)[], decision: 'approve' | 'reject' | 'unpublish', actor: Actor, reason?: string) {
  if (actor.kind !== 'person' || !actor.staffId) throw new LpmError('person_required', 'A person decides threshold values.', 403);
  if (decision !== 'approve' && (!reason || reason.trim().length < 3)) throw new LpmError('reason_required', 'A rejection or withdrawal needs a reason (at least 3 characters).', 400);
  await resolveProposals(db);
  let done = 0; const refused: { id: string | number; reason: string }[] = [];
  for (const id of ids) {
    const v = (await db.query<any>(`SELECT v.id, v.record_id, v.state, r.state AS record_state FROM lpm_threshold_values v LEFT JOIN intel_records r ON r.id = v.record_id WHERE v.id = $1`, [Number(id)])).rows[0];
    if (!v) { refused.push({ id, reason: 'not found' }); continue; }
    if (decision === 'approve') {
      if (!v.record_id) { refused.push({ id, reason: 'the instrument is still a Law & Standards candidate: approve it in the verification queue first' }); continue; }
      const g = await gateVerdict(db, 'law-thresholds', v.id);   // the run stamp (migration 358)
      if (g) { refused.push({ id, reason: 'run' in g ? `came in with monthly update #${g.run}: the owner approves that update first` : 'collected outside a monthly update: adopt it into an update first' }); continue; }
      await db.query(`UPDATE lpm_threshold_values SET state = 'published', approved_by_staff = $2, approved_by_name = $3, approved_at = now(), review_note = $4, updated_at = now() WHERE id = $1`, [v.id, actor.staffId, actor.name, reason ?? null]);
    } else {
      await db.query(`UPDATE lpm_threshold_values SET state = $2, review_note = $3, updated_at = now() WHERE id = $1`, [v.id, decision === 'reject' ? 'rejected' : 'unpublished', reason]);
    }
    done++;
  }
  return { done, refused };
}
