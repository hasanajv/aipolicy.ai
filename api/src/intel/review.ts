// Law & Standards: the editor's primary-source review of bulk-published records (M2.6; docs/LAW-REVIEW.md;
// migration 060_law_review.sql).
//
// The 366 records published in bulk from the November 2026 research snapshot are reviewed one by one, over time:
//   worklist        bulk-published records in the brief's order (binding law in force, adopted not in force, drafts,
//                   strategies, then the rest), with progress (reviewed / total);
//   review screen   the record's fields and claims (ev_claims: the stored verification checks and evidence) next to the
//                   official text the platform retrieved (doc_versions, stored text only: nothing is fetched here);
//   per claim       supported / partly supported / not supported / cannot find (history kept);
//   quotation       an exact passage selected in the stored text, with its character range: checked against the stored
//                   text by the server, kept in law_review_quotes and added as Law & Standards evidence (intel_evidence);
//   correction      a field correction becomes an intel_proposals row decided in Verify (the existing proposal flow);
//                   the record is never overwritten from here;
//   status note     the brief's legal-status vocabulary where the native status is ambiguous (internal review note;
//                   the public status mapping is M2.5);
//   checklist       official source found → retrieved → metadata compared → provisions → quotations → currency → status;
//   mark reviewed   law_reviews.state = 'reviewed', a record version (M1.11), the M1.9 human-review dimension becomes
//                   "individually reviewed" (date public, name internal), and the public record page switches to the
//                   approved editor wording for this record only.
// Every action is written to the activity log by the admin route (admin/law-review.ts).
import type { Db } from '../db.js';
import { EDITABLE, setEditorReview } from './records.js';
import { statusesFor, type Kind } from './taxonomy.js';
import { readStoredText } from '../modules/evidence/sync.js';
import { refreshRecordVerification } from '../modules/evidence/verification.js';

export const PRIORITY_GROUPS: Record<number, string> = {
  1: 'Binding law in force', 2: 'Adopted, not yet in force', 3: 'Drafts and proposals', 4: 'Strategies and policies', 5: 'Other instruments (non-binding, ended, no status)',
};
export const CHECKLIST = [
  ['official_source', 'Official source found', 'The record cites a source on an official site of the issuing body, gazette or legislature.'],
  ['retrieved', 'Official text retrieved and read', 'The platform holds a readable text of that source (shown on the right).'],
  ['metadata', 'Title, number, date and issuer compared', 'The recorded title, number, dates and issuing body match the official text.'],
  ['provisions', 'Relevant provisions identified', 'The provisions the record relies on are found in the text.'],
  ['quotations', 'Exact quotations recorded', 'The key claims carry an exact quotation from the stored text.'],
  ['currency', 'Currency checked', 'No later amendment, repeal, replacement or lapse contradicts the recorded state.'],
  ['status', 'Legal status confirmed', 'The legal status is stated by the official text or mapped in a review note.'],
] as const;
export const CHECK_VALUES = { done: 'Done', not_applicable: 'Not applicable', problem: 'Problem found' } as const;
export const DECISIONS = { supported: 'Supported', partly_supported: 'Partly supported', not_supported: 'Not supported', cannot_find: 'Cannot find in the text' } as const;
export type Decision = keyof typeof DECISIONS;
/** The brief's legal-status vocabulary (brief §4, dataset 3). Internal review notes only (public mapping: M2.5). */
export const BRIEF_STATUSES = {
  in_force: 'In force', adopted_not_in_force: 'Adopted, not in force', draft_proposal: 'Draft / proposal', repealed: 'Repealed', superseded: 'Superseded', expired: 'Expired',
  withdrawn: 'Withdrawn', guidance: 'Guidance', standard: 'Standard', strategy_policy: 'Strategy / policy',
} as const;
export type BriefStatus = keyof typeof BRIEF_STATUSES;

const err = (code: string, message: string) => Object.assign(new Error(message), { code });
const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
const today = () => new Date().toISOString().slice(0, 10);
const past = (d: unknown) => typeof d === 'string' && d.length >= 4 && d <= today();

/**
 * Suggest the brief's status from the native one, and say when the native status is ambiguous (the editor then records
 * the mapping). Pure; tested per native value.
 */
export function suggestBriefStatus(r: { kind: string; subtype?: string | null; status?: string | null; binding?: boolean | null; in_force_on?: string | null; ends_on?: string | null }): { suggested: BriefStatus | null; ambiguous: boolean; reasons: string[] } {
  const s = r.status ?? null, reasons: string[] = [];
  const nonBindingType = ['guidance', 'code_of_practice'].includes(r.subtype ?? '');
  if (!s) return { suggested: null, ambiguous: ['legal', 'agreement', 'policy'].includes(r.kind), reasons: ['No status is recorded'] };
  if (['repealed', 'superseded', 'withdrawn', 'expired'].includes(s)) return { suggested: s as BriefStatus, ambiguous: false, reasons: [] };
  // Never law (statuses added 1 Dec 2026, lead decision D7): the brief's own list has no such status, so nothing is decided
  // here — "withdrawn" is offered as the nearest and a person records the mapping.
  if (['vetoed', 'rejected', 'lapsed'].includes(s)) return { suggested: 'withdrawn', ambiguous: true, reasons: [`Recorded "${s}": the brief has no status for a bill that was vetoed, rejected or lapsed`] };
  if (r.kind === 'legal') {
    if (r.subtype === 'standard') return { suggested: 'standard', ambiguous: false, reasons: [] };
    if (nonBindingType) return { suggested: 'guidance', ambiguous: false, reasons: [] };
    if (['in_force', 'partially_applicable', 'fully_applicable', 'amended'].includes(s)) {
      if (r.binding === false) return { suggested: 'guidance', ambiguous: true, reasons: ['Recorded in force but not legally binding'] };
      if (r.ends_on && past(r.ends_on)) return { suggested: 'in_force', ambiguous: true, reasons: [`An end date (${r.ends_on}) has passed`] };
      return { suggested: 'in_force', ambiguous: false, reasons: [] };
    }
    if (['adopted', 'published'].includes(s)) {
      if (past(r.in_force_on)) return { suggested: 'in_force', ambiguous: true, reasons: [`Recorded "${s}" with an entry-into-force date in the past (${r.in_force_on})`] };
      if (!r.in_force_on) reasons.push('No entry-into-force date is recorded');
      return { suggested: 'adopted_not_in_force', ambiguous: !r.in_force_on, reasons };
    }
    return { suggested: 'draft_proposal', ambiguous: false, reasons: [] };
  }
  if (r.kind === 'agreement') {
    if (r.binding === false || r.binding == null) return { suggested: 'guidance', ambiguous: true, reasons: [r.binding === false ? 'An international instrument recorded as not legally binding (guidance, or a strategy or policy?)' : 'Bindingness not recorded'] };
    if (s === 'in_force') return { suggested: 'in_force', ambiguous: false, reasons: [] };
    if (s === 'negotiation') return { suggested: 'draft_proposal', ambiguous: false, reasons: [] };
    if (past(r.in_force_on)) return { suggested: 'in_force', ambiguous: true, reasons: [`Recorded "${s}" with an entry-into-force date in the past (${r.in_force_on})`] };
    return { suggested: 'adopted_not_in_force', ambiguous: false, reasons: [] };
  }
  if (r.kind === 'policy' || r.kind === 'research') {
    if (s === 'in_preparation' || s === 'announced' || s === 'under_consultation') return { suggested: 'strategy_policy', ambiguous: true, reasons: ['A strategy or policy that is not adopted yet (draft, or strategy?)'] };
    return { suggested: 'strategy_policy', ambiguous: false, reasons: [] };
  }
  if (r.kind === 'consultation') return { suggested: 'draft_proposal', ambiguous: true, reasons: ['A consultation is not an instrument; map it if it concerns a draft'] };
  return { suggested: null, ambiguous: false, reasons: ['Not a legal instrument (no legal status to map)'] };
}

/** Add a review row for every bulk-published record that has none (idempotent; the migration seeded the existing ones). */
export async function ensureLawReviews(db: Db) {
  return (await db.query(`INSERT INTO law_reviews (record_id, bulk_published_by, bulk_published_at)
    SELECT r.id, r.verified_by, r.published_at FROM intel_records r WHERE r.deleted_at IS NULL AND r.verified_by ILIKE 'snapshot%' AND r.verified_by ILIKE '%publication'
    ON CONFLICT (record_id) DO NOTHING RETURNING record_id`)).rows.length;
}

export async function progress(db: Db) {
  const r = (await db.query<any>(`SELECT count(*)::int AS total, count(*) FILTER (WHERE state = 'reviewed')::int AS reviewed, count(*) FILTER (WHERE state = 'in_progress')::int AS in_progress,
    count(*) FILTER (WHERE state = 'not_started')::int AS not_started FROM law_review_worklist`)).rows[0];
  const groups = (await db.query<any>(`SELECT priority_group AS g, count(*)::int AS total, count(*) FILTER (WHERE state = 'reviewed')::int AS reviewed FROM law_review_worklist GROUP BY 1 ORDER BY 1`)).rows;
  return { ...r, groups: groups.map((g) => ({ group: g.g, label: PRIORITY_GROUPS[g.g], total: g.total, reviewed: g.reviewed })) };
}

export async function worklist(db: Db, q: Record<string, string | undefined>) {
  await ensureLawReviews(db);
  const params: unknown[] = [];
  const w = ['true'];
  if (q.state && ['not_started', 'in_progress', 'reviewed'].includes(q.state)) { params.push(q.state); w.push(`w.state = $${params.length}`); }
  else if (q.state !== 'all') w.push(`w.state <> 'reviewed'`);
  if (q.group && /^[1-5]$/.test(q.group)) { params.push(Number(q.group)); w.push(`w.priority_group = $${params.length}`); }
  if (q.country && /^([A-Z]{2}|EU|INT)$/.test(q.country)) { params.push(q.country); w.push(`w.country = $${params.length}`); }
  if (q.q && q.q.trim().length >= 2) { params.push(`%${q.q.trim().slice(0, 80).replace(/[%_\\]/g, (m) => '\\' + m)}%`); w.push(`(w.title ILIKE $${params.length} OR w.original_title ILIKE $${params.length})`); }
  const PAGE = 50, page = Math.max(1, Math.min(100, Number(q.page) || 1));
  const where = w.join(' AND ');
  const total = Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM law_review_worklist w WHERE ${where}`, params)).rows[0]!.n);
  // Within a group: records not confirmed against a primary source first, then by country and title.
  const rows = (await db.query<any>(`SELECT w.*, co.name AS country_name,
      (SELECT count(*)::int FROM ev_claims c WHERE c.subject_type = 'intel_records' AND c.subject_id = w.record_id::text AND c.superseded_at IS NULL AND c.legacy_missing_at IS NULL) AS claims,
      (SELECT count(*)::int FROM law_review_claims d WHERE d.record_id = w.record_id AND d.superseded_at IS NULL) AS decided,
      (SELECT count(*)::int FROM intel_proposals p WHERE p.target_id = w.record_id AND p.status IN ('pending','needs_research')) AS pending_proposals
    FROM law_review_worklist w LEFT JOIN countries co ON co.code = w.country WHERE ${where}
    ORDER BY w.priority_group, CASE WHEN w.verification_outcome IN ('verified_primary','verified_multiple') THEN 1 ELSE 0 END, w.country NULLS LAST, w.title, w.record_id
    LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`, params)).rows;
  return {
    items: rows.map((r) => ({ id: r.record_id, title: r.title, original_title: r.original_title, country: r.country, country_name: r.country_name, kind: r.kind, subtype: r.subtype, status: r.status, binding: r.binding,
      priority_group: r.priority_group, priority_label: PRIORITY_GROUPS[r.priority_group], state: r.state, verification_outcome: r.verification_outcome, reviewed_at: iso(r.reviewed_at), started_at: iso(r.started_at),
      claims: r.claims, decided: r.decided, pending_proposals: r.pending_proposals })),
    total, page, pageSize: PAGE, progress: await progress(db), groups: PRIORITY_GROUPS,
  };
}

async function reviewRow(db: Db, id: string) {
  const lr = (await db.query<any>(`SELECT lr.*, r.state AS record_state, r.deleted_at, r.merged_into FROM law_reviews lr JOIN intel_records r ON r.id = lr.record_id WHERE lr.record_id = $1`, [id])).rows[0];
  if (!lr) throw err('not_found', 'This record was not bulk-published, or does not exist: it has no primary-source review.');
  return lr;
}
async function requireOpen(db: Db, id: string) {
  const lr = await reviewRow(db, id);
  if (lr.record_state !== 'published' || lr.deleted_at || lr.merged_into) throw err('not_published', 'The record is not published (any more); its review is closed.');
  if (lr.state === 'reviewed') throw err('reviewed', 'This record is already marked reviewed. An administrator can reopen the review.');
  return lr;
}
/** The first action on a record starts its review. */
async function touch(db: Db, id: string, actor: string) {
  await db.query(`UPDATE law_reviews SET state = CASE WHEN state = 'not_started' THEN 'in_progress' ELSE state END, started_at = coalesce(started_at, now()), started_by = coalesce(started_by, $2), updated_at = now() WHERE record_id = $1`, [id, actor]);
}

/** Everything the side-by-side screen shows. Internal (admin): stored texts and names of staff appear here only. */
export async function reviewDetail(db: Db, id: string) {
  await ensureLawReviews(db);
  const lr = await reviewRow(db, id);
  const rec = (await db.query<any>(`SELECT r.*, c.name AS country_name, i.name AS institution_name FROM intel_records r LEFT JOIN countries c ON c.code = r.country LEFT JOIN intel_institutions i ON i.id = r.institution_id WHERE r.id = $1`, [id])).rows[0];
  delete rec.search;
  const claims = (await db.query<any>(`SELECT c.id, c.field, c.claim_text, c.value, c.quote, c.page, c.section, c.location, c.url, c.method, c.method_note, c.source_accessibility, c.source_authority, c.retrieval, c.claim_support,
      c.claim_support_method, c.quote_found, c.value_in_text, c.human_review, c.native, c.origin_table, c.origin_id, c.origin_part, c.document_id, c.version_id, c.passage_id,
      p.char_start, p.char_end, p.located_by, d.title AS document_title, d.url AS document_url
    FROM ev_claims c LEFT JOIN doc_passages p ON p.id = c.passage_id LEFT JOIN doc_documents d ON d.id = c.document_id
    WHERE c.subject_type = 'intel_records' AND c.subject_id = $1 AND c.superseded_at IS NULL AND c.legacy_missing_at IS NULL
    ORDER BY c.version_id NULLS LAST, (c.field = 'record') DESC, c.field, c.id`, [id])).rows;
  const decisions = (await db.query<any>(`SELECT * FROM law_review_claims WHERE record_id = $1 ORDER BY decided_at DESC, id DESC`, [id])).rows;
  const current = new Map(decisions.filter((d) => !d.superseded_at).map((d) => [`${d.origin_table}|${d.origin_id}|${d.origin_part}`, d]));
  const versionIds = [...new Set(claims.map((c) => c.version_id).filter(Boolean).map(Number))];
  const documents = versionIds.length ? (await db.query<any>(`SELECT v.id AS version_id, v.document_id, d.url, d.title, v.final_url, v.retrieved_at, v.retrieved_by, v.http_status, v.access, v.mime, v.bytes, v.checksum_sha256, v.text_path IS NOT NULL AS has_text,
      v.text_chars, v.page_title, v.language, (SELECT min(c.source_authority) FROM ev_claims c WHERE c.version_id = v.id AND c.subject_id = $2) AS authority
    FROM doc_versions v JOIN doc_documents d ON d.id = v.document_id WHERE v.id = ANY($1::bigint[]) ORDER BY (v.text_path IS NOT NULL) DESC, v.retrieved_at DESC NULLS LAST`, [versionIds, id])).rows : [];
  const quotes = (await db.query<any>(`SELECT q.*, d.url AS document_url FROM law_review_quotes q JOIN doc_documents d ON d.id = q.document_id WHERE q.record_id = $1 ORDER BY q.added_at DESC`, [id])).rows;
  const corrections = (await db.query<any>(`SELECT x.*, p.status AS proposal_status, p.reviewer AS decided_by, p.decided_at FROM law_review_corrections x JOIN intel_proposals p ON p.id = x.proposal_id WHERE x.record_id = $1 ORDER BY x.created_at DESC`, [id])).rows;
  const pending = (await db.query<any>(`SELECT id, action, status, review_reasons, created_at FROM intel_proposals WHERE target_id = $1 AND status IN ('pending','needs_research') ORDER BY created_at`, [id])).rows;
  const statusMap = suggestBriefStatus(rec);
  const fields = Object.fromEntries(EDITABLE.filter((k) => rec[k] != null && !(Array.isArray(rec[k]) && !rec[k].length)).map((k) => [k, rec[k]]));
  return {
    record: { id: rec.id, title: rec.title, original_title: rec.original_title, country: rec.country, country_name: rec.country_name, institution_name: rec.institution_name, kind: rec.kind, subtype: rec.subtype,
      status: rec.status, state: rec.state, version: rec.version, verification_outcome: rec.verification_outcome, verification_at: iso(rec.verification_at), last_verified_at: iso(rec.last_verified_at), official_url: rec.official_url, fields },
    review: { state: lr.state, priority_group: Number((await db.query<{ g: number }>(`SELECT aip_law_review_group($1, $2, $3, $4) AS g`, [rec.kind, rec.subtype, rec.status, rec.binding])).rows[0]!.g),
      bulk_published_by: lr.bulk_published_by, bulk_published_at: iso(lr.bulk_published_at), started_at: iso(lr.started_at), started_by: lr.started_by, reviewed_at: iso(lr.reviewed_at), reviewed_by: lr.reviewed_by,
      review_note: lr.review_note, reopened_at: iso(lr.reopened_at), reopened_by: lr.reopened_by, reopen_reason: lr.reopen_reason, checklist: lr.checklist ?? {},
      brief_status: lr.brief_status, brief_status_note: lr.brief_status_note, brief_status_by: lr.brief_status_by, brief_status_at: iso(lr.brief_status_at) },
    status_mapping: { native: rec.status, native_label: rec.status ? (statusesFor(rec.kind as Kind) as Record<string, string>)[rec.status] ?? rec.status : null, ...statusMap },
    claims: claims.map((c) => ({ ...c, id: Number(c.id), version_id: c.version_id == null ? null : Number(c.version_id), passage_id: c.passage_id == null ? null : Number(c.passage_id),
      decision: (() => { const d = current.get(`${c.origin_table}|${c.origin_id}|${c.origin_part}`); return d ? { decision: d.decision, note: d.note, quote_id: d.quote_id == null ? null : Number(d.quote_id), by: d.decided_by, at: iso(d.decided_at) } : null; })() })),
    decisions: decisions.map((d) => ({ id: Number(d.id), field: d.field, decision: d.decision, note: d.note, by: d.decided_by, at: iso(d.decided_at), superseded: !!d.superseded_at })),
    documents: documents.map((d) => ({ ...d, version_id: Number(d.version_id), retrieved_at: iso(d.retrieved_at), bytes: d.bytes == null ? null : Number(d.bytes) })),
    quotes: quotes.map((q) => ({ id: Number(q.id), version_id: Number(q.version_id), document_url: q.document_url, char_start: q.char_start, char_end: q.char_end, text: q.text, page: q.page, section: q.section, field: q.field,
      evidence_id: q.evidence_id == null ? null : Number(q.evidence_id), by: q.added_by, at: iso(q.added_at), withdrawn_at: iso(q.withdrawn_at) })),
    corrections: corrections.map((x) => ({ id: Number(x.id), proposal_id: x.proposal_id, field: x.field, from: x.from_value, to: x.to_value, reason: x.reason, by: x.created_by, at: iso(x.created_at), proposal_status: x.proposal_status, decided_by: x.decided_by, decided_at: iso(x.decided_at) })),
    pending_proposals: pending.map((p) => ({ ...p, created_at: iso(p.created_at) })),
    options: { checklist: CHECKLIST.map(([id, label, help]) => ({ id, label, help })), check_values: CHECK_VALUES, decisions: DECISIONS, brief_statuses: BRIEF_STATUSES, groups: PRIORITY_GROUPS, editable: EDITABLE,
      statuses: statusesFor(rec.kind as Kind) },
    blockers: blockersOf(lr, statusMap, pending.length, corrections),
  };
}

/** What still stands between this record and "mark reviewed" (also enforced by markReviewed). */
function blockersOf(lr: any, statusMap: ReturnType<typeof suggestBriefStatus>, pending: number, corrections: any[]) {
  const out: string[] = [];
  const cl = lr.checklist ?? {};
  const open = CHECKLIST.filter(([k]) => !cl[k]?.value).map(([, label]) => label);
  if (open.length) out.push(`Checklist steps not answered: ${open.join(', ')}`);
  const problems = CHECKLIST.filter(([k]) => cl[k]?.value === 'problem');
  if (problems.length && !corrections.length) out.push('A checklist step records a problem: propose a correction for it first');
  if (pending) out.push(`${pending} proposal(s) for this record are waiting in Verify: decide them first`);
  if (statusMap.ambiguous && !lr.brief_status) out.push('The legal status is ambiguous: record the status mapping (review note)');
  return out;
}

export async function setChecklist(db: Db, id: string, step: string, value: keyof typeof CHECK_VALUES | 'open', note: string | null, actor: string) {
  await requireOpen(db, id);
  if (!CHECKLIST.some(([k]) => k === step)) throw err('invalid', 'Unknown checklist step');
  await touch(db, id, actor);
  if (value === 'open') await db.query(`UPDATE law_reviews SET checklist = checklist - $2, updated_at = now() WHERE record_id = $1`, [id, step]);
  else await db.query(`UPDATE law_reviews SET checklist = jsonb_set(checklist, ARRAY[$2], $3::jsonb), updated_at = now() WHERE record_id = $1`,
    [id, step, JSON.stringify({ value, note: note || null, by: actor, at: new Date().toISOString() })]);
}

export async function decideClaim(db: Db, id: string, b: { origin_table: string; origin_id: string; origin_part?: string; decision: Decision; note?: string | null; quote_id?: number | null }, actor: string) {
  await requireOpen(db, id);
  const claim = (await db.query<any>(`SELECT id, field FROM ev_claims WHERE subject_type = 'intel_records' AND subject_id = $1 AND origin_table = $2 AND origin_id = $3 AND origin_part = $4 AND superseded_at IS NULL`,
    [id, b.origin_table, b.origin_id, b.origin_part ?? ''])).rows[0];
  if (!claim) throw err('not_found', 'That claim does not belong to this record');
  if (b.quote_id != null && !(await db.query(`SELECT 1 FROM law_review_quotes WHERE id = $1 AND record_id = $2 AND withdrawn_at IS NULL`, [b.quote_id, id])).rows.length) throw err('invalid', 'Unknown quotation');
  if ((b.decision === 'not_supported' || b.decision === 'partly_supported') && !(b.note ?? '').trim()) throw err('note_required', 'Say briefly what the text does not support.');
  await touch(db, id, actor);
  await db.query(`UPDATE law_review_claims SET superseded_at = now() WHERE record_id = $1 AND origin_table = $2 AND origin_id = $3 AND origin_part = $4 AND superseded_at IS NULL`, [id, b.origin_table, b.origin_id, b.origin_part ?? '']);
  const { rows } = await db.query<{ id: number }>(`INSERT INTO law_review_claims (record_id, claim_id, origin_table, origin_id, origin_part, field, decision, note, quote_id, decided_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
    [id, claim.id, b.origin_table, b.origin_id, b.origin_part ?? '', claim.field, b.decision, b.note?.trim() || null, b.quote_id ?? null, actor]);
  return { id: Number(rows[0]!.id), field: claim.field };
}

/** The stored text of a retrieval this record's claims rest on (never another file, never fetched). */
export async function storedText(db: Db, id: string, versionId: number) {
  await reviewRow(db, id);
  const v = (await db.query<any>(`SELECT v.id, v.document_id, v.text_path, v.checksum_sha256, v.retrieved_at, v.final_url, d.url, d.title, v.page_title FROM doc_versions v JOIN doc_documents d ON d.id = v.document_id
    WHERE v.id = $1 AND EXISTS (SELECT 1 FROM ev_claims c WHERE c.version_id = v.id AND c.subject_type = 'intel_records' AND c.subject_id = $2)`, [versionId, id])).rows[0];
  if (!v) throw err('not_found', 'This retrieval is not one of the record\'s sources');
  const text = readStoredText(v.text_path);
  const passages = (await db.query<any>(`SELECT p.id, p.char_start, p.char_end, p.located_by, p.origin_table FROM doc_passages p WHERE p.version_id = $1 AND p.char_start IS NOT NULL ORDER BY p.char_start`, [versionId])).rows;
  const quotes = (await db.query<any>(`SELECT id, char_start, char_end, field FROM law_review_quotes WHERE version_id = $1 AND record_id = $2 AND withdrawn_at IS NULL ORDER BY char_start`, [versionId, id])).rows;
  return { version_id: Number(v.id), document_id: v.document_id, url: v.url, final_url: v.final_url, title: v.title ?? v.page_title, retrieved_at: iso(v.retrieved_at), sha256: v.checksum_sha256,
    available: text != null, chars: text?.length ?? 0, text, passages: passages.map((p) => ({ ...p, id: Number(p.id) })), quotes: quotes.map((q) => ({ ...q, id: Number(q.id) })) };
}

const TIER_GRADE: Record<string, string> = { tier1_official_primary: 'A', tier2_igo: 'B', tier3_reputable_secondary: 'C', tier4_other: 'E' };
const MAX_QUOTE = 2000;

/**
 * An exact quotation the editor selected in the stored text. The server cuts the text at the given range and refuses
 * anything that is not exactly the selected text (no quotation can be typed in by hand).
 */
export async function addQuote(db: Db, id: string, b: { version_id: number; char_start: number; char_end: number; text: string; field: string; page?: number | null; section?: string | null }, actor: string) {
  await requireOpen(db, id);
  if (b.field !== 'record' && !(EDITABLE as readonly string[]).includes(b.field)) throw err('invalid', 'Unknown field');
  const st = await storedText(db, id, b.version_id);
  if (!st.text) throw err('no_text', 'No stored text for this retrieval');
  if (!(b.char_end > b.char_start) || b.char_start < 0 || b.char_end > st.text.length) throw err('invalid', 'The selection is outside the stored text');
  if (b.char_end - b.char_start > MAX_QUOTE) throw err('too_long', `A quotation can be at most ${MAX_QUOTE} characters.`);
  const slice = st.text.slice(b.char_start, b.char_end);
  if (slice !== b.text || !slice.trim()) throw err('selection_mismatch', 'The quotation is not exactly the stored text at that place. Select it again in the text.');
  await touch(db, id, actor);
  const rec = (await db.query<any>(`SELECT * FROM intel_records WHERE id = $1`, [id])).rows[0];
  const authority = (await db.query<{ a: string | null }>(`SELECT min(source_authority) AS a FROM ev_claims WHERE version_id = $1 AND subject_id = $2`, [b.version_id, id])).rows[0]?.a ?? null;
  const claimValue = b.field === 'record' ? null : rec[b.field] == null ? null : Array.isArray(rec[b.field]) ? rec[b.field].join(', ') : String(rec[b.field]);
  // As Law & Standards evidence (the table the public record page reads), checked by the program and by a person.
  const ev = await db.query<{ id: number }>(`INSERT INTO intel_evidence (record_id, field, claim, quote, url, source_title, grade, retrieved_at, page, section, doc_hash, quote_found, human_verified, verified_by)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,true,true,$12) RETURNING id`,
    [id, b.field, claimValue, slice, st.final_url ?? st.url, st.title ?? null, authority ? TIER_GRADE[authority] ?? null : null, st.retrieved_at, b.page ?? null, b.section ?? null, st.sha256 ?? null, actor]);
  const { rows } = await db.query<{ id: number }>(`INSERT INTO law_review_quotes (record_id, document_id, version_id, char_start, char_end, text, text_sha256, page, section, field, evidence_id, added_by)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
    [id, st.document_id, b.version_id, b.char_start, b.char_end, slice, st.sha256 ?? null, b.page ?? null, b.section ?? null, b.field, ev.rows[0]!.id, actor]);
  return { id: Number(rows[0]!.id), evidence_id: Number(ev.rows[0]!.id) };
}

export async function withdrawQuote(db: Db, id: string, quoteId: number, actor: string) {
  await requireOpen(db, id);
  const q = (await db.query<any>(`SELECT * FROM law_review_quotes WHERE id = $1 AND record_id = $2 AND withdrawn_at IS NULL`, [quoteId, id])).rows[0];
  if (!q) throw err('not_found', 'Unknown quotation');
  await db.query(`UPDATE law_review_quotes SET withdrawn_at = now(), withdrawn_by = $2 WHERE id = $1`, [quoteId, actor]);
  if (q.evidence_id) await db.query(`DELETE FROM intel_evidence WHERE id = $1`, [q.evidence_id]);
}

const DATE_FIELD = /_on$/;
/** A field correction: a proposal decided in Verify (existing flow, versioned there). Never written to the record here. */
export async function proposeCorrection(db: Db, id: string, b: { field: string; value: unknown; reason: string; quote_id?: number | null }, actor: string) {
  await requireOpen(db, id);
  if (!(EDITABLE as readonly string[]).includes(b.field) || b.field === 'kind') throw err('invalid', 'This field cannot be corrected here');
  const rec = (await db.query<any>(`SELECT * FROM intel_records WHERE id = $1`, [id])).rows[0];
  let value = b.value === '' ? null : b.value;
  if (b.field === 'status' && value != null && !(statusesFor(rec.kind as Kind) as Record<string, string>)[String(value)]) throw err('invalid', 'Not a status of this kind of record');
  if (DATE_FIELD.test(b.field) && value != null && !/^\d{4}(-\d{2}(-\d{2})?)?$/.test(String(value))) throw err('invalid', 'A date is written YYYY, YYYY-MM or YYYY-MM-DD');
  if (b.field === 'binding' && value != null && typeof value !== 'boolean') value = value === 'true' ? true : value === 'false' ? false : (() => { throw err('invalid', 'Binding is yes or no'); })();
  if (['regulated_entities', 'technologies', 'sectors', 'themes', 'tags'].includes(b.field) && value != null && !Array.isArray(value)) value = String(value).split(',').map((x) => x.trim()).filter(Boolean);
  if (JSON.stringify(rec[b.field] ?? null) === JSON.stringify(value ?? null)) throw err('unchanged', 'That is already the recorded value');
  let evidence: any[] = [];
  if (b.quote_id != null) {
    const q = (await db.query<any>(`SELECT q.*, d.url FROM law_review_quotes q JOIN doc_documents d ON d.id = q.document_id WHERE q.id = $1 AND q.record_id = $2 AND q.withdrawn_at IS NULL`, [b.quote_id, id])).rows[0];
    if (!q) throw err('invalid', 'Unknown quotation');
    evidence = [{ url: q.url, field: b.field, claim: value == null ? null : String(value), quote: q.text, page: q.page, section: q.section, doc_hash: q.text_sha256, quote_found: true }];
  }
  await touch(db, id, actor);
  const legal = b.field === 'status' || DATE_FIELD.test(b.field) || b.field === 'binding';
  const reasons = ['Correction from the primary-source review', ...(b.field === 'status' ? ['Change of status'] : DATE_FIELD.test(b.field) || b.field === 'binding' ? ['Change to legal dates or bindingness'] : [])];
  const { rows } = await db.query<{ id: string }>(`INSERT INTO intel_proposals (target_type, action, target_id, country, kind, title, fields, previous, evidence, confidence, impact, review_reasons, extras)
    VALUES ('record','update',$1,$2,$3,$4,$5::jsonb,$6::jsonb,$7::jsonb,'medium',$8,$9,$10::jsonb) RETURNING id`,
    [id, rec.country, rec.kind, rec.title, JSON.stringify({ [b.field]: value }), JSON.stringify({ [b.field]: rec[b.field] ?? null }), JSON.stringify(evidence), legal ? 'high' : 'normal', reasons,
      JSON.stringify({ law_review: { by: actor, reason: b.reason, quote_id: b.quote_id ?? null } })]);
  await db.query(`INSERT INTO law_review_corrections (record_id, proposal_id, field, from_value, to_value, reason, quote_id, created_by) VALUES ($1,$2,$3,$4::jsonb,$5::jsonb,$6,$7,$8)`,
    [id, rows[0]!.id, b.field, JSON.stringify(rec[b.field] ?? null), JSON.stringify(value ?? null), b.reason, b.quote_id ?? null, actor]);
  return { proposal_id: rows[0]!.id };
}

export async function setStatusNote(db: Db, id: string, b: { brief_status: BriefStatus; note: string }, actor: string) {
  await requireOpen(db, id);
  await touch(db, id, actor);
  await db.query(`UPDATE law_reviews SET brief_status = $2, brief_status_note = $3, brief_status_by = $4, brief_status_at = now(), updated_at = now() WHERE record_id = $1`, [id, b.brief_status, b.note.trim(), actor]);
}

/** Mark reviewed: the editor stands behind this record. One transaction. */
export async function markReviewed(outer: Db, id: string, b: { note?: string | null }, actor: string) {
  return outer.transaction(async (db) => {
    await db.query(`SELECT 1 FROM law_reviews WHERE record_id = $1 FOR UPDATE`, [id]);
    const lr = await requireOpen(db, id);
    const rec = (await db.query<any>(`SELECT * FROM intel_records WHERE id = $1`, [id])).rows[0];
    const pending = Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM intel_proposals WHERE target_id = $1 AND status IN ('pending','needs_research')`, [id])).rows[0]!.n);
    const corrections = (await db.query(`SELECT 1 FROM law_review_corrections WHERE record_id = $1`, [id])).rows;
    const blockers = blockersOf(lr, suggestBriefStatus(rec), pending, corrections);
    if (blockers.length) throw Object.assign(err('not_ready', blockers.join('. ')), { blockers });
    const version = await setEditorReview(db, id, { actor, verifiedBy: actor, verification: 'human', reason: 'Reviewed by an editor against the primary source',
      from: 'bulk-published, not individually reviewed', to: 'reviewed by an editor' });
    await db.query(`UPDATE law_reviews SET state = 'reviewed', reviewed_at = now(), reviewed_by = $2, review_note = $3, reviewed_version = $4, updated_at = now() WHERE record_id = $1`, [id, actor, b.note?.trim() || null, version]);
    await refreshRecordVerification(db, 'intel_records', id);
    return { version, reviewed_at: new Date().toISOString() };
  });
}

/** Reopen (administrators): the record goes back to the bulk-publication wording until it is reviewed again. */
export async function reopenReview(outer: Db, id: string, reason: string, actor: string) {
  return outer.transaction(async (db) => {
    const lr = await reviewRow(db, id);
    if (lr.state !== 'reviewed') throw err('not_reviewed', 'This review is not closed');
    const rec = (await db.query<any>(`SELECT verification FROM intel_records WHERE id = $1`, [id])).rows[0];
    await setEditorReview(db, id, { actor, verifiedBy: lr.bulk_published_by, verification: rec.verification ?? 'human', reason: 'Editor review reopened',
      from: 'reviewed by an editor', to: 'bulk-published, not individually reviewed' });
    await db.query(`UPDATE law_reviews SET state = 'in_progress', reviewed_at = NULL, reviewed_by = NULL, reviewed_version = NULL, reopened_at = now(), reopened_by = $2, reopen_reason = $3, updated_at = now() WHERE record_id = $1`, [id, actor, reason]);
    await refreshRecordVerification(db, 'intel_records', id);
  });
}

/** For the public record page: is this record still shown as bulk-published, and when was it reviewed (date only)? */
export async function publicReviewState(db: Db, id: string): Promise<{ bulk: boolean; reviewed_on: string | null } | null> {
  const lr = (await db.query<any>(`SELECT state, reviewed_at FROM law_reviews WHERE record_id = $1`, [id])).rows[0];
  if (!lr) return null;
  return { bulk: lr.state !== 'reviewed', reviewed_on: lr.state === 'reviewed' ? iso(lr.reviewed_at)!.slice(0, 10) : null };
}
