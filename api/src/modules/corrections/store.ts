// Corrections and organisation responses (M7.5; docs/CORRECTIONS.md; migration 185).
//
//   request    received from the public (or recorded by a person) → reviewed in the unified review list → decided by a
//              person, always with a reason (corr_decisions keeps every step). Minimal personal data, optional, erased
//              by the retention schedule. Never public.
//   entry      the public, dated correction history of a record. A person writes it (usually after correcting the record
//              in the dataset's own screen, which writes the record version the entry points to) and publishes it. A
//              published entry never changes; it can only be withdrawn with a public note (DB trigger).
//   response   an organisation's response, reviewed by a person and published next to the record only with the
//              organisation's consent (DB constraint); a shortened text carries a public note.
//
// SQL only (R4). Nothing here publishes on its own: every public item has a person's name and time.
//
// Policy approved by the owner on 24 Nov 2026 (approval pack A4.1; migration 201; docs/CORRECTIONS.md §10): an answer
// due date per request (10 working days; 3 for an organisation's response about an Incident Map case or an enforcement
// record — set by the database); a high-impact entry is published only by a second person; one appeal (second review)
// within 30 days of the decision, decided by another person; a response is published only after its identity is checked.
import crypto from 'node:crypto';
import type { Db } from '../../db.js';
import { isPublic, resolveSubject, type Subject } from './subjects.js';

export const REQUEST_KINDS = { correction: 'Correction of a published record', organisation_response: 'Response of an organisation named in a record' } as const;
export const OPEN = ['received', 'in_review', 'needs_information'] as const;
export const STATUS_LABELS: Record<string, string> = {
  received: 'Received', in_review: 'In review', needs_information: 'Waiting for information', accepted: 'Accepted: the record is corrected', partly_accepted: 'Partly accepted',
  rejected: 'Not accepted', published: 'Response published', declined: 'Response not published', duplicate: 'Duplicate of another request', spam: 'Spam', withdrawn: 'Withdrawn by the requester',
};
const DECISIONS: Record<keyof typeof REQUEST_KINDS, string[]> = {
  correction: ['in_review', 'needs_information', 'accepted', 'partly_accepted', 'rejected', 'duplicate', 'spam', 'withdrawn'],
  organisation_response: ['in_review', 'needs_information', 'declined', 'duplicate', 'spam', 'withdrawn'],   // 'published' only by publishing the response
};
export const ENTRY_KINDS = { correction: 'Correction', clarification: 'Clarification', update: 'Update' } as const;
/** Datasets whose corrections are proposed as high-impact (findings about named organisations; brief §18 class C). */
export const HIGH_IMPACT_DATASETS = ['incident-map', 'enforcement'] as const;
export const APPEAL_DAYS = 30;

export class CorrectionError extends Error {
  constructor(public readonly code: string, message: string, public readonly status = 400) { super(message); }
}
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());
const day = (v: unknown) => (v == null ? null : (v instanceof Date ? v.toISOString() : String(v)).slice(0, 10));
const newId = () => `CR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
const norm = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

export interface RequestInput {
  kind: keyof typeof REQUEST_KINDS; dataset: string; record_id: string; subject_type?: string; part?: string | null; message: string; source_url?: string | null;
  organisation?: string | null; name?: string | null; email?: string | null; role?: string | null; consent_publish?: boolean;
}

/**
 * Store a request about a public record. Returns null when the record is not public (the route answers 404). A repeat
 * of the same message about the same record within 24 hours is not stored twice (the first request's id is returned).
 */
export async function createRequest(db: Db, secret: string | Buffer, input: RequestInput, origin: { kind: 'public' } | { kind: 'staff'; by: string }) {
  const subject = await resolveSubject(db, input.dataset, input.record_id, input.subject_type);
  if (!subject) return null;
  if (input.kind === 'organisation_response' && !input.organisation?.trim()) throw new CorrectionError('organisation_required', 'An organisation response names the organisation.');
  const fingerprint = crypto.createHmac('sha256', secret).update(`corr|${subject.subject_type}|${subject.subject_id}|${input.kind}|${norm(input.message)}`).digest('hex');
  const repeat = (await db.query<{ id: string }>(`SELECT id FROM corr_requests WHERE fingerprint = $1 AND created_at > now() - interval '24 hours' ORDER BY created_at LIMIT 1`, [fingerprint])).rows[0];
  if (repeat) return { id: repeat.id, subject, repeat: true };
  const id = newId();
  const consent = input.kind === 'organisation_response' && input.consent_publish === true;
  await db.query(`INSERT INTO corr_requests (id, kind, dataset, subject_type, subject_id, subject_title, part, message, source_url, organisation, requester_name, requester_email, requester_role,
      consent_publish, consent_at, origin, recorded_by, fingerprint)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,CASE WHEN $14 THEN now() END,$15,$16,$17)`,
    [id, input.kind, subject.dataset, subject.subject_type, subject.subject_id, subject.title, input.part?.trim() || null, input.message.trim(), input.source_url?.trim() || null,
      input.organisation?.trim() || null, input.name?.trim() || null, input.email?.trim().toLowerCase() || null, input.role?.trim() || null, consent,
      origin.kind, origin.kind === 'staff' ? origin.by : null, fingerprint]);
  await db.query(`INSERT INTO corr_decisions (request_id, from_status, to_status, reason, by_name) VALUES ($1, NULL, 'received', $2, $3)`,
    [id, origin.kind === 'staff' ? 'Recorded by a person (received another way)' : 'Received through the public form', origin.kind === 'staff' ? origin.by : 'public form']);
  return { id, subject, repeat: false };
}

export interface Staff { id?: string | null; name: string }

/** A person's decision on a request, with the reason (required). Reopening a decided request is a decision too. */
export async function decideRequest(db: Db, id: string, to: string, reason: string, by: Staff, extra: { duplicate_of?: string | null; assignee?: string | null } = {}) {
  return db.transaction(async (tx) => {
    const r = (await tx.query<any>(`SELECT * FROM corr_requests WHERE id = $1 FOR UPDATE`, [id])).rows[0];
    if (!r) throw new CorrectionError('not_found', 'No such request.', 404);
    const allowed = DECISIONS[r.kind as keyof typeof REQUEST_KINDS];
    if (!allowed.includes(to)) throw new CorrectionError('invalid_decision', `A ${r.kind.replace('_', ' ')} cannot be set to "${to}".`);
    if (!reason?.trim() || reason.trim().length < 5) throw new CorrectionError('reason_required', 'Every decision needs a reason (at least 5 characters).');
    if (r.status === to) throw new CorrectionError('unchanged', 'The request already has this status.', 409);
    if (r.status === 'published') throw new CorrectionError('published', 'The response is published: withdraw it first.', 409);
    const appealOpen = r.appeal_requested_at && !r.appeal_decided_at;
    if (appealOpen && to !== 'in_review' && to !== 'needs_information' && r.appeal_original_decider && r.appeal_original_decider === by.name)
      throw new CorrectionError('second_person_required', 'An appeal is decided by another person than the one who took the first decision.', 409);
    if (to === 'duplicate') {
      const of = extra.duplicate_of && (await tx.query(`SELECT 1 FROM corr_requests WHERE id = $1 AND id <> $2`, [extra.duplicate_of, id])).rows.length;
      if (!of) throw new CorrectionError('duplicate_of_required', 'Name the request this one duplicates.');
    }
    const decided = !['in_review'].includes(to);
    await tx.query(`UPDATE corr_requests SET status = $2, decision_reason = CASE WHEN $3 THEN $4 ELSE decision_reason END, decided_by = CASE WHEN $3 THEN $5 ELSE decided_by END,
        decided_at = CASE WHEN $3 THEN now() ELSE decided_at END, duplicate_of = $6, assignee = coalesce($7, assignee),
        appeal_decided_at = CASE WHEN $8 THEN now() ELSE appeal_decided_at END, updated_at = now() WHERE id = $1`,
      [id, to, decided, reason.trim(), by.name, to === 'duplicate' ? extra.duplicate_of : null, extra.assignee ?? null, !!appealOpen && decided && to !== 'needs_information']);
    await tx.query(`INSERT INTO corr_decisions (request_id, from_status, to_status, reason, by_id, by_name) VALUES ($1,$2,$3,$4,$5,$6)`, [id, r.status, to, reason.trim(), by.id ?? null, by.name]);
    return { id, from: r.status, to };
  });
}

/**
 * One appeal (second review) of a decided request, within 30 days of the decision (owner policy, 24 Nov 2026). Recorded
 * by a person when the requester asks (by reply or by e-mail with the reference); the request goes back to review and
 * its next decision must be taken by another person than the one who decided it first.
 */
export async function appealRequest(db: Db, id: string, note: string, by: Staff) {
  return db.transaction(async (tx) => {
    const r = (await tx.query<any>(`SELECT *, decided_at < now() - make_interval(days => ${APPEAL_DAYS}) AS too_late FROM corr_requests WHERE id = $1 FOR UPDATE`, [id])).rows[0];
    if (!r) throw new CorrectionError('not_found', 'No such request.', 404);
    if (r.appeal_requested_at) throw new CorrectionError('already_appealed', 'A request can be appealed once.', 409);
    if ((OPEN as readonly string[]).includes(r.status) || !r.decided_at) throw new CorrectionError('not_decided', 'Only a decided request can be appealed.', 409);
    if (['spam', 'duplicate', 'withdrawn'].includes(r.status)) throw new CorrectionError('not_appealable', `A request decided as "${STATUS_LABELS[r.status]}" is not appealed.`, 409);
    if (r.too_late) throw new CorrectionError('appeal_too_late', `An appeal is possible within ${APPEAL_DAYS} days of the decision.`, 409);
    if (!note?.trim() || note.trim().length < 5) throw new CorrectionError('note_required', 'Say what the requester asks to be reviewed (at least 5 characters).');
    if (r.status === 'published') throw new CorrectionError('published', 'The response is published: withdraw it first.', 409);
    await tx.query(`UPDATE corr_requests SET status = 'in_review', appeal_requested_at = now(), appeal_note = $2, appeal_original_decider = decided_by, updated_at = now() WHERE id = $1`, [id, note.trim()]);
    await tx.query(`INSERT INTO corr_decisions (request_id, from_status, to_status, reason, by_id, by_name) VALUES ($1,$2,'in_review',$3,$4,$5)`, [id, r.status, `Appeal (second review): ${note.trim()}`, by.id ?? null, by.name]);
    return { id, from: r.status, to: 'in_review' };
  });
}

/** Checks a record version exists for the subject in its own version table. */
async function versionExists(db: Db, s: Pick<Subject, 'subject_type' | 'subject_id' | 'version_source'>, v: number) {
  if (s.version_source === 'rec_versions') return (await db.query(`SELECT 1 FROM rec_versions WHERE subject_type = $1 AND subject_id = $2 AND version = $3`, [s.subject_type, s.subject_id, v])).rows.length > 0;
  if (s.version_source === 'news_story_versions') return (await db.query(`SELECT 1 FROM news_story_versions WHERE story_id::text = $1 AND version = $2`, [s.subject_id, v])).rows.length > 0;
  if (s.version_source === 'gov_indicator_versions') return (await db.query(`SELECT 1 FROM gov_indicator_versions WHERE indicator_id = $1 AND version = $2`, [s.subject_id, v])).rows.length > 0;
  return false;
}

export interface EntryInput { kind: keyof typeof ENTRY_KINDS; entry_date: string; summary: string; fields?: string[]; version?: number | null; request_id?: string | null; high_impact?: boolean }

/** A draft public correction entry for a public record (published separately, by a person). */
export async function createEntry(db: Db, dataset: string, recordId: string, subjectType: string | undefined, e: EntryInput, by: Staff) {
  const s = await resolveSubject(db, dataset, recordId, subjectType);
  if (!s) throw new CorrectionError('not_public', 'Corrections are written for public records only.', 404);
  if (EMAIL.test(e.summary)) throw new CorrectionError('personal_data', 'Remove the e-mail address: a public correction names no requester.');
  if (e.version != null) {
    if (!s.version_source) throw new CorrectionError('no_versions', 'This record has no version history to point to.');
    if (!(await versionExists(db, s, e.version))) throw new CorrectionError('unknown_version', `Version ${e.version} of this record does not exist.`);
  }
  if (e.request_id && !(await db.query(`SELECT 1 FROM corr_requests WHERE id = $1 AND subject_type = $2 AND subject_id = $3`, [e.request_id, s.subject_type, s.subject_id])).rows.length)
    throw new CorrectionError('request_mismatch', 'The request is about another record.');
  // High impact: as the person says; when not said, proposed for Incident Map and enforcement records.
  const high = e.high_impact ?? (HIGH_IMPACT_DATASETS as readonly string[]).includes(s.dataset);
  const r = (await db.query<{ id: string }>(`INSERT INTO corr_entries (dataset, subject_type, subject_id, kind, entry_date, summary, fields, version, version_source, request_id, created_by, high_impact)
    VALUES ($1,$2,$3,$4,$5,$6,$7::text[],$8,$9,$10,$11,$12) RETURNING id::text`,
    [s.dataset, s.subject_type, s.subject_id, e.kind, e.entry_date, e.summary.trim(), (e.fields ?? []).map((f) => f.trim()).filter(Boolean), e.version ?? null, e.version == null ? null : s.version_source, e.request_id ?? null, by.name, high])).rows[0]!;
  return { id: r.id, subject: s };
}

export async function updateDraftEntry(db: Db, id: string, e: Partial<EntryInput>) {
  const cur = (await db.query<any>(`SELECT * FROM corr_entries WHERE id = $1`, [id])).rows[0];
  if (!cur) throw new CorrectionError('not_found', 'No such entry.', 404);
  if (cur.state !== 'draft') throw new CorrectionError('published', 'A published entry is never edited; withdraw it with a note and write a new one.', 409);
  if (e.summary && EMAIL.test(e.summary)) throw new CorrectionError('personal_data', 'Remove the e-mail address: a public correction names no requester.');
  if (e.version != null && !(await versionExists(db, { subject_type: cur.subject_type, subject_id: cur.subject_id, version_source: cur.version_source ?? (cur.subject_type === 'news_stories' ? 'news_story_versions' : cur.subject_type === 'gov_indicators' ? 'gov_indicator_versions' : 'rec_versions') }, e.version)))
    throw new CorrectionError('unknown_version', `Version ${e.version} of this record does not exist.`);
  const vs = e.version === undefined ? cur.version_source : e.version === null ? null : (cur.version_source ?? (cur.subject_type === 'news_stories' ? 'news_story_versions' : cur.subject_type === 'gov_indicators' ? 'gov_indicator_versions' : 'rec_versions'));
  await db.query(`UPDATE corr_entries SET kind = coalesce($2, kind), entry_date = coalesce($3::date, entry_date), summary = coalesce($4, summary), fields = coalesce($5::text[], fields),
      version = CASE WHEN $6 THEN $7 ELSE version END, version_source = $8, high_impact = coalesce($9, high_impact), updated_at = now() WHERE id = $1`,
    [id, e.kind ?? null, e.entry_date ?? null, e.summary?.trim() ?? null, e.fields ?? null, e.version !== undefined, e.version ?? null, vs, e.high_impact ?? null]);
}

/** A person publishes a draft entry: from now on it is part of the record's public history. */
export async function publishEntry(db: Db, id: string, by: Staff) {
  const cur = (await db.query<any>(`SELECT * FROM corr_entries WHERE id = $1`, [id])).rows[0];
  if (!cur) throw new CorrectionError('not_found', 'No such entry.', 404);
  if (cur.state !== 'draft') throw new CorrectionError('wrong_state', `The entry is ${cur.state}.`, 409);
  if (!(await isPublic(db, cur))) throw new CorrectionError('not_public', 'The record is not public: its correction history is not shown, so nothing is published.', 409);
  if (cur.high_impact && cur.created_by === by.name) throw new CorrectionError('second_person_required', 'A high-impact correction is published by a second person, not by the person who wrote it.', 409);
  await db.query(`UPDATE corr_entries SET state = 'published', published_by = $2, published_at = now(), updated_at = now() WHERE id = $1`, [id, by.name]);
}
export async function withdrawEntry(db: Db, id: string, note: string, by: Staff) {
  const cur = (await db.query<any>(`SELECT state FROM corr_entries WHERE id = $1`, [id])).rows[0];
  if (!cur) throw new CorrectionError('not_found', 'No such entry.', 404);
  if (cur.state !== 'published') throw new CorrectionError('wrong_state', 'Only a published entry is withdrawn (a draft is deleted).', 409);
  if (!note?.trim() || note.trim().length < 5) throw new CorrectionError('note_required', 'A withdrawal carries a public note (at least 5 characters).');
  await db.query(`UPDATE corr_entries SET state = 'withdrawn', withdrawn_by = $2, withdrawn_at = now(), withdrawal_note = $3, updated_at = now() WHERE id = $1`, [id, by.name, note.trim()]);
}
export async function deleteDraftEntry(db: Db, id: string) {
  const n = (await db.query(`DELETE FROM corr_entries WHERE id = $1 AND state = 'draft' RETURNING id`, [id])).rows.length;
  if (!n) throw new CorrectionError('not_draft', 'Only a draft is deleted; a published entry is withdrawn with a note.', 409);
}

export interface ResponseDraft { public_text?: string; edit_note?: string | null; source_url?: string | null; entity_id?: string | null; review_note?: string | null;
  /** Internal: how a person checked that the response comes from the organisation (required before publication). */
  identity_check?: string | null }

/** Prepare an organisation's response for publication (text as received unless a person shortens it with a note). */
export async function draftResponse(db: Db, requestId: string, d: ResponseDraft, by: Staff) {
  const r = (await db.query<any>(`SELECT * FROM corr_requests WHERE id = $1`, [requestId])).rows[0];
  if (!r || r.kind !== 'organisation_response') throw new CorrectionError('not_found', 'No such organisation response.', 404);
  if (!r.message) throw new CorrectionError('erased', 'The text of this request was erased.', 409);
  const text = (d.public_text ?? r.message).trim();
  if (EMAIL.test(text)) throw new CorrectionError('personal_data', 'Remove e-mail addresses from the text to be published (ask the organisation if needed).');
  if (text !== r.message.trim() && !(d.edit_note?.trim() && d.edit_note.trim().length >= 5)) throw new CorrectionError('edit_note_required', 'A text that differs from the one received carries a public note saying why (for example "Shortened with the organisation\'s agreement").');
  const cur = (await db.query<any>(`SELECT id, state FROM corr_responses WHERE request_id = $1`, [requestId])).rows[0];
  if (cur && cur.state !== 'draft') throw new CorrectionError('published', 'The response is published: withdraw it first.', 409);
  const vals = [requestId, r.dataset, r.subject_type, r.subject_id, r.organisation, d.entity_id ?? null, r.message.trim(), text, text === r.message.trim() ? null : d.edit_note!.trim(),
    d.source_url ?? r.source_url ?? null, day(r.created_at), r.consent_publish, d.review_note ?? null, by.name, d.identity_check?.trim() || null];
  if (cur) await db.query(`UPDATE corr_responses SET entity_id = $2, public_text = $3, edit_note = $4, source_url = $5, consent_publish = $6, review_note = $7,
      identity_check = coalesce($8, identity_check), updated_at = now() WHERE request_id = $1`, [vals[0], vals[5], vals[7], vals[8], vals[9], vals[11], vals[12], vals[14]]);
  else await db.query(`INSERT INTO corr_responses (request_id, dataset, subject_type, subject_id, organisation, entity_id, response_text, public_text, edit_note, source_url, received_on, consent_publish, review_note, created_by, identity_check)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`, vals);
  return (await db.query<any>(`SELECT id::text FROM corr_responses WHERE request_id = $1`, [requestId])).rows[0].id as string;
}

/** A person publishes the response next to the record: only with consent, only while the record is public. */
export async function publishResponse(db: Db, requestId: string, reason: string, by: Staff) {
  return db.transaction(async (tx) => {
    const r = (await tx.query<any>(`SELECT * FROM corr_requests WHERE id = $1 FOR UPDATE`, [requestId])).rows[0];
    const resp = (await tx.query<any>(`SELECT * FROM corr_responses WHERE request_id = $1`, [requestId])).rows[0];
    if (!r || !resp) throw new CorrectionError('not_found', 'Prepare the response first.', 404);
    if (resp.state !== 'draft') throw new CorrectionError('wrong_state', `The response is ${resp.state}.`, 409);
    if (!r.consent_publish || !resp.consent_publish) throw new CorrectionError('no_consent', 'The organisation has not agreed to publication: nothing is published without its consent.', 409);
    if (!resp.identity_check) throw new CorrectionError('identity_not_checked', 'Record how the response was checked to come from the organisation before publishing it.', 409);
    if (r.appeal_requested_at && !r.appeal_decided_at && r.appeal_original_decider === by.name) throw new CorrectionError('second_person_required', 'An appeal is decided by another person than the one who took the first decision.', 409);
    if (!(await isPublic(tx, r))) throw new CorrectionError('not_public', 'The record is not public.', 409);
    if (!reason?.trim() || reason.trim().length < 5) throw new CorrectionError('reason_required', 'Every decision needs a reason (at least 5 characters).');
    await tx.query(`UPDATE corr_responses SET state = 'published', published_by = $2, published_at = now(), updated_at = now() WHERE request_id = $1`, [requestId, by.name]);
    await tx.query(`UPDATE corr_requests SET status = 'published', decision_reason = $2, decided_by = $3, decided_at = now(),
        appeal_decided_at = CASE WHEN appeal_requested_at IS NOT NULL AND appeal_decided_at IS NULL THEN now() ELSE appeal_decided_at END, updated_at = now() WHERE id = $1`, [requestId, reason.trim(), by.name]);
    await tx.query(`INSERT INTO corr_decisions (request_id, from_status, to_status, reason, by_id, by_name) VALUES ($1,$2,'published',$3,$4,$5)`, [requestId, r.status, reason.trim(), by.id ?? null, by.name]);
  });
}
export async function withdrawResponse(db: Db, requestId: string, note: string, by: Staff) {
  return db.transaction(async (tx) => {
    const resp = (await tx.query<any>(`SELECT state FROM corr_responses WHERE request_id = $1`, [requestId])).rows[0];
    if (!resp || resp.state !== 'published') throw new CorrectionError('wrong_state', 'Only a published response is withdrawn.', 409);
    if (!note?.trim() || note.trim().length < 5) throw new CorrectionError('note_required', 'A withdrawal carries a public note (at least 5 characters).');
    await tx.query(`UPDATE corr_responses SET state = 'withdrawn', withdrawn_by = $2, withdrawn_at = now(), withdrawal_note = $3, updated_at = now() WHERE request_id = $1`, [requestId, by.name, note.trim()]);
    await tx.query(`UPDATE corr_requests SET status = 'withdrawn', decision_reason = $2, decided_by = $3, decided_at = now(), updated_at = now() WHERE id = $1`, [requestId, `Published response withdrawn: ${note.trim()}`, by.name]);
    await tx.query(`INSERT INTO corr_decisions (request_id, from_status, to_status, reason, by_id, by_name) VALUES ($1,'published','withdrawn',$2,$3,$4)`, [requestId, note.trim(), by.id ?? null, by.name]);
  });
}

// ------------------------------------------------------------------ public reading
const publicEntry = (e: any) => ({ date: day(e.date), kind: e.kind, kind_label: (ENTRY_KINDS as Record<string, string>)[e.kind] ?? e.kind, text: e.text, fields: e.fields ?? [],
  record_version: e.version ?? null, published_at: iso(e.published_at),
  ...(e.state === 'withdrawn' ? { withdrawn: { on: day(e.withdrawn_at), note: e.withdrawal_note } } : {}) });
const publicResponse = (r: any) => ({ organisation: r.organisation, text: r.public_text, edit_note: r.edit_note, source_url: r.source_url, received_on: day(r.received_on), published_at: iso(r.published_at),
  ...(r.state === 'withdrawn' ? { withdrawn: { on: day(r.withdrawn_at), note: r.withdrawal_note } } : {}) });

/** The public history of one record (null when the record is not public): published corrections and responses only. */
export async function publicHistory(db: Db, dataset: string, recordId: string) {
  const s = await resolveSubject(db, dataset, recordId);
  if (!s) return null;
  const entries = (await db.query<any>(`SELECT * FROM corr_public_history WHERE subject_type = $1 AND subject_id = $2 ORDER BY date DESC, published_at DESC`, [s.subject_type, s.subject_id])).rows;
  const responses = (await db.query<any>(`SELECT * FROM corr_responses WHERE subject_type = $1 AND subject_id = $2 AND state IN ('published','withdrawn') ORDER BY published_at DESC`, [s.subject_type, s.subject_id])).rows;
  return { dataset: s.dataset, record: { id: dataset === 'news' ? recordId : s.subject_id, title: s.title, page_url: s.page_url },
    corrections: entries.map(publicEntry), responses: responses.map(publicResponse) };
}

/** Published entries across the datasets, newest first (records still public only). */
export async function recentPublic(db: Db, o: { since?: string | null; until?: string | null; dataset?: string | null; limit?: number } = {}) {
  const rows = (await db.query<any>(`SELECT h.*, coalesce(r.slug, h.subject_id) AS public_id FROM corr_public_history h LEFT JOIN news_stories r ON h.subject_type = 'news_stories' AND r.id::text = h.subject_id
    WHERE h.state = 'published' AND ($1::date IS NULL OR h.date >= $1::date) AND ($2::date IS NULL OR h.date <= $2::date) AND ($3::text IS NULL OR h.dataset = $3)
    ORDER BY h.date DESC, h.published_at DESC LIMIT $4`, [o.since ?? null, o.until ?? null, o.dataset ?? null, Math.min(Math.max(o.limit ?? 50, 1), 200) * 2])).rows;
  const out = [];
  for (const r of rows) {
    if (out.length >= (o.limit ?? 50)) break;
    const s = await resolveSubject(db, r.dataset, r.public_id);
    if (!s || s.subject_id !== r.subject_id) continue;
    out.push({ dataset: r.dataset, record: { id: r.public_id, title: s.title, page_url: s.page_url, country: s.country }, ...publicEntry(r) });
  }
  return out;
}

// ------------------------------------------------------------------ retention (docs/CORRECTIONS.md §5)
/** Contact details go 90 days after a decision (36 months for a request never decided); spam is emptied after 30 days. */
export async function correctionsRetention(db: Db) {
  const n = async (sql: string) => (await db.query(sql)).rows.length;
  return {
    correctionContactsErased: await n(`UPDATE corr_requests SET requester_name = NULL, requester_email = NULL, requester_role = NULL, contact_erased_at = now(), updated_at = now()
      WHERE contact_erased_at IS NULL AND (requester_name IS NOT NULL OR requester_email IS NOT NULL OR requester_role IS NOT NULL)
        AND ((status NOT IN ('received','in_review','needs_information') AND decided_at < now() - interval '90 days') OR created_at < now() - interval '36 months') RETURNING id`),
    correctionSpamErased: await n(`UPDATE corr_requests SET message = NULL, source_url = NULL, part = NULL, organisation = CASE WHEN kind = 'organisation_response' THEN '(erased)' ELSE NULL END,
        requester_name = NULL, requester_email = NULL, requester_role = NULL, content_erased_at = now(), contact_erased_at = coalesce(contact_erased_at, now()), updated_at = now()
      WHERE status = 'spam' AND content_erased_at IS NULL AND decided_at < now() - interval '30 days' RETURNING id`),
  };
}
