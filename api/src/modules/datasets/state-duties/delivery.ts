// Duties on the state — DELIVERY records and their time series (S3; docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md
// §3.2–3.6). Package P7 (P8 calls proposeAsOfRenewal / recordSearch from the monthly check; P9 calls the rest from the
// admin and public routers). modules/publishing/monthly-gate.ts PUBLISH_PATHS names decideDelivery and
// publishDeliveryVersion as the publication paths of sd_delivery and sd_delivery_versions.
//
// What the database already keeps (migrations 369 and 372; relied on here):
//   * sd_delivery_evidenced — done / done_after_deadline / partly / as_reported_by_commission need the official address,
//     its words, the kind of official source and the retrieval time, and a delivery date with its basis OR the basis
//     `not_established` (delivered_on NULL; the flag delivered_on_not_established follows it). evidence_date is the date
//     of the page ("page dated …"), never the delivery date;
//   * sd_commission_report_fits — as_reported_by_commission only on an EU institution's page;
//   * sd_after_deadline_fits — done_after_deadline only with an ESTABLISHED delivery date after the due date at the
//     precision of both; `done` never with a delivery date after it;
//   * sd_absence_listed (at commit) — no_official_notice_found only when, on its "as of" day, every required place of the
//     unit (sd_search_places, incl. places scoped by duty_ids and 'each …' group places) was read with nothing found;
//   * the first-release guard, the monthly gate (target 'state-duties', item = the delivery record id), append-only ledger.
// A government's response is a LEAD: it never sets a status by itself (design §3.6). Nothing in this file is called by
// the corrections module; a status changes only through setDelivery by a reviewer who has read an official source.
import type { Db } from '../../../db.js';
import { EVIDENCED_STATUSES, type DeliveryChangeKind, type DeliveryOrigin, type DeliveryStatus, type EvidenceKind, type SearchResult } from './codebook.js';
import { correctionEntry, SdError, type SdActor } from './store.js';

export interface DeliveryEvidence {
  evidence_url: string; evidence_title?: string | null; evidence_publisher?: string | null; evidence_kind: EvidenceKind;
  evidence_quote: string; evidence_language?: string | null; evidence_translation?: string | null;
  evidence_date?: string | null; evidence_date_basis?: string | null;           // the page's own date, nullable
  evidence_retrieved_at: string; evidence_sha256?: string | null;
}
export interface DeliveryInput {
  duty_id: string; unit_code: string; period?: string;                          // 'once' or the period's due date
  status: DeliveryStatus;
  due_on?: string | null; due_on_basis?: string | null;
  delivered_on?: string | null; delivered_on_basis?: string | null;             // basis 'not_established' with delivered_on NULL: "Done (date not established)"
  delivered_on_note?: string | null; part_note?: string | null;
  evidence?: DeliveryEvidence | null;
  as_of?: string | null;
  origin?: DeliveryOrigin;
  note?: string | null;
}
export interface DeliveryVersionRow { id: string; delivery_id: string; version_no: number; change_kind: DeliveryChangeKind; status: DeliveryStatus; as_of: string | null; state: 'candidate' | 'published' | 'rejected' | 'withdrawn'; published_at: string | null; superseded_at: string | null }

const errMsg = (e: unknown) => String((e as Error)?.message ?? e).replace(/^error: /, '').slice(0, 400);
const approverOf = (actor: SdActor) => ({ basis: actor.kind === 'ai_check' ? 'first_release_ai_checked' : 'person_review', staff: actor.staffId ?? null, name: actor.name });

/** The record's fields as written to sd_delivery and to each of its versions (the same columns in both). */
const FIELDS = ['due_on', 'due_on_basis', 'status', 'delivered_on', 'delivered_on_basis', 'delivered_on_not_established', 'delivered_on_note', 'evidence_url', 'evidence_title', 'evidence_publisher', 'evidence_kind',
  'evidence_quote', 'evidence_language', 'evidence_translation', 'evidence_date', 'evidence_date_basis', 'evidence_retrieved_at', 'evidence_sha256', 'part_note', 'as_of'] as const;
type Fields = Record<(typeof FIELDS)[number], any>;

/** The record's fields from an input. A status that claims nothing carries no evidence (the "no claim" rule of release 1). */
export function fieldsOf(i: DeliveryInput, base: Partial<Fields> = {}): Fields {
  const evidenced = (EVIDENCED_STATUSES as readonly string[]).includes(i.status);
  const e = evidenced ? i.evidence ?? null : null;
  const notEst = evidenced && (i.delivered_on_basis === 'not_established' || (!i.delivered_on && !!e));
  return {
    due_on: i.due_on !== undefined ? i.due_on : base.due_on ?? null,
    due_on_basis: i.due_on !== undefined ? (i.due_on ? i.due_on_basis ?? 'stated_in_document' : null) : base.due_on_basis ?? null,
    status: i.status,
    delivered_on: evidenced ? i.delivered_on ?? null : null,
    delivered_on_basis: evidenced ? (notEst ? 'not_established' : i.delivered_on ? i.delivered_on_basis ?? 'stated_in_document' : null) : null,
    delivered_on_not_established: notEst,
    delivered_on_note: evidenced ? i.delivered_on_note ?? null : null,
    evidence_url: e?.evidence_url ?? null, evidence_title: e?.evidence_title ?? null, evidence_publisher: e?.evidence_publisher ?? null, evidence_kind: e?.evidence_kind ?? null,
    evidence_quote: e?.evidence_quote ?? null, evidence_language: e?.evidence_language ?? null, evidence_translation: e?.evidence_translation ?? null,
    evidence_date: e?.evidence_date ?? null, evidence_date_basis: e?.evidence_date ? e.evidence_date_basis ?? 'stated_in_document' : null,
    evidence_retrieved_at: e?.evidence_retrieved_at ?? null, evidence_sha256: e?.evidence_sha256 ?? null,
    part_note: i.status === 'partly' ? i.part_note ?? null : null,
    as_of: i.as_of ?? (i.status === 'not_yet_due' || i.status === 'not_assessed' ? null : new Date().toISOString().slice(0, 10)),
  };
}

async function insertVersion(tx: Pick<Db, 'query'>, deliveryId: string, f: Fields, o: { kind: DeliveryChangeKind; prev: string | null; reason?: string | null; state: 'candidate' | 'published'; actor?: ReturnType<typeof approverOf>; ref?: string | null;
  runId?: number | null; collectorJobId?: number | null; origin: string }): Promise<string> {
  const cols = [...FIELDS, 'delivery_id', 'change_kind', 'prev_version_id', 'change_reason', 'state', 'approval_basis', 'approval_ref', 'approved_by_staff', 'approved_by_name', 'approved_at', 'published_at', 'run_id', 'collector_job_id', 'origin'];
  const pub = o.state === 'published';
  const vals = [...FIELDS.map((k) => f[k]), deliveryId, o.kind, o.prev, o.reason ?? null, o.state, o.actor?.basis ?? 'person_review', o.ref ?? null, pub ? o.actor?.staff : null, pub ? o.actor?.name : null,
    pub ? new Date().toISOString() : null, pub ? new Date().toISOString() : null, o.runId ?? null, o.collectorJobId ?? null, o.origin];
  return (await tx.query<{ id: string }>(`INSERT INTO sd_delivery_versions (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(',')}) RETURNING id::text AS id`, vals)).rows[0]!.id;
}

/** Creates or changes a delivery record. On a published record: a candidate version (kind status_change or correction). */
export async function setDelivery(db: Db, input: DeliveryInput, actor: SdActor, o: { kind?: DeliveryChangeKind; reason?: string; runId?: number | null } = {}): Promise<{ delivery_id: string; version_id: string | null }> {
  const period = input.period ?? 'once';
  return db.transaction(async (tx) => {
    const unit = (await tx.query(`SELECT 1 FROM sd_units WHERE duty_id = $1 AND unit_code = $2`, [input.duty_id, input.unit_code])).rows[0];
    if (!unit) throw new SdError('not_found', 'No such duty and unit.', 404);
    const x = (await tx.query<any>(`SELECT * FROM sd_delivery WHERE duty_id = $1 AND unit_code = $2 AND period = $3 FOR UPDATE`, [input.duty_id, input.unit_code, period])).rows[0];
    const origin = input.origin ?? (actor.kind === 'person' ? 'person' : actor.kind === 'ai_check' ? 'ai_research' : 'collector');
    if (!x) {
      const due = input.due_on !== undefined ? input.due_on
        : (await tx.query<{ d: string | null }>(`SELECT CASE WHEN $2 = 'once' THEN deadline_on ELSE $2 END AS d FROM sd_duties WHERE id = $1 AND deadline_kind <> 'none_stated'`, [input.duty_id, period])).rows[0]?.d ?? null;
      const f = fieldsOf({ ...input, due_on: due });
      const cols = [...FIELDS, 'duty_id', 'unit_code', 'period', 'state', 'run_id', 'origin', 'review_note'];
      const vals = [...FIELDS.map((k) => f[k]), input.duty_id, input.unit_code, period, 'candidate', o.runId ?? null, origin, input.note ?? null];
      const id = (await tx.query<{ id: string }>(`INSERT INTO sd_delivery (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(',')}) RETURNING id::text AS id`, vals)).rows[0]!.id;
      return { delivery_id: id, version_id: null };
    }
    const f = fieldsOf(input, x);
    if (x.state === 'candidate') {
      await tx.query(`UPDATE sd_delivery SET ${FIELDS.map((k, i) => `${k} = $${i + 2}`).join(', ')}, origin = $${FIELDS.length + 2}, review_note = coalesce($${FIELDS.length + 3}, review_note) WHERE id = $1`,
        [x.id, ...FIELDS.map((k) => f[k]), origin, input.note ?? null]);
      return { delivery_id: String(x.id), version_id: null };
    }
    if (x.state !== 'published') throw new SdError('invalid', `The record is ${x.state}; it is not changed.`, 400);
    const kind = o.kind ?? 'status_change';
    if (kind === 'first_record') throw new SdError('invalid', 'A published record changes with a status change, an as-of renewal or a correction.', 400);
    if (kind === 'correction' && !o.reason?.trim()) throw new SdError('reason_required', 'A correction gives its reason.', 400);
    const vid = await insertVersion(tx, String(x.id), f, { kind, prev: x.current_version_id ? String(x.current_version_id) : null, reason: o.reason ?? null, state: 'candidate', runId: o.runId ?? null, origin });
    return { delivery_id: String(x.id), version_id: vid };
  });
}

/** Approves / rejects / unpublishes delivery records (head rows). An approval writes the record's first version. */
export async function decideDelivery(db: Db, ids: string[], decision: 'approve' | 'reject' | 'unpublish', actor: SdActor, reason?: string, o: { approvalRef?: string; approvalRefs?: Record<string, string>; reviewNotes?: Record<string, string> } = {}): Promise<{ done: string[]; refused: { id: string; reason: string }[] }> {
  const done: string[] = [], refused: { id: string; reason: string }[] = [];
  const a = approverOf(actor);
  for (const id of [...new Set(ids.map(String))]) {
    try {
      await db.transaction(async (tx) => {
        const x = (await tx.query<any>(`SELECT x.*, d.state AS duty_state FROM sd_delivery x JOIN sd_duties d ON d.id = x.duty_id WHERE x.id = $1::bigint FOR UPDATE OF x`, [id])).rows[0];
        if (!x) throw new Error('no such delivery record');
        if (decision === 'approve') {
          if (x.state !== 'candidate') throw new Error(`the record is ${x.state}; only a candidate is approved`);
          if (x.duty_state !== 'published') throw new Error(`its duty is ${x.duty_state}; a delivery record is published with a published duty`);
          if (!a.staff) throw new Error('an approval names the approving account');
          const ref = o.approvalRefs?.[id] ?? o.approvalRef ?? null;
          if (actor.kind === 'ai_check' && !ref) throw new Error('an AI-checked approval names the verdicts it rests on');
          const vid = await insertVersion(tx, id, x, { kind: 'first_record', prev: null, state: 'published', actor: a, ref, runId: x.run_id, collectorJobId: x.collector_job_id, origin: x.origin });
          await tx.query(`UPDATE sd_delivery SET state = 'published', approval_basis = $2, approval_ref = $3, approved_by_staff = $4, approved_by_name = $5, approved_at = now(), current_version_id = $6::bigint,
              review_note = CASE WHEN $7::text IS NULL THEN review_note ELSE concat_ws(' ', review_note, $7::text) END WHERE id = $1::bigint`, [id, a.basis, ref, a.staff, a.name, vid, o.reviewNotes?.[id] ?? null]);
        } else if (decision === 'reject') {
          if (!reason?.trim()) throw new Error('a rejection gives its reason');
          if (x.state !== 'candidate') throw new Error(`the record is ${x.state}; only a candidate is rejected`);
          await tx.query(`UPDATE sd_delivery SET state = 'rejected', review_note = $2 WHERE id = $1::bigint`, [id, reason.trim()]);
        } else {
          if (!reason?.trim()) throw new Error('unpublishing gives its reason');
          if (x.state !== 'published') throw new Error(`the record is ${x.state}; only a published record is unpublished`);
          await tx.query(`UPDATE sd_delivery_versions SET state = 'withdrawn', review_note = $2 WHERE id = $1 AND state = 'published'`, [x.current_version_id, reason.trim()]);
          await tx.query(`UPDATE sd_delivery SET state = 'unpublished', review_note = $2 WHERE id = $1::bigint`, [id, reason.trim()]);
        }
      });
      done.push(id);
    } catch (e) { refused.push({ id, reason: errMsg(e) }); }
  }
  return { done, refused };
}

/** Publishes candidate delivery versions and mirrors the head row, in one transaction (bulk: as-of renewals after a sample). */
export async function publishDeliveryVersion(db: Db, versionIds: string[], actor: SdActor, o: { correction?: { summary: string } } = {}): Promise<{ published: string[]; refused: { id: string; reason: string }[] }> {
  const published: string[] = [], refused: { id: string; reason: string }[] = [];
  const a = approverOf(actor);
  for (const vid of [...new Set(versionIds.map(String))]) {
    try {
      await db.transaction(async (tx) => {
        const v = (await tx.query<any>(`SELECT * FROM sd_delivery_versions WHERE id = $1::bigint FOR UPDATE`, [vid])).rows[0];
        if (!v) throw new Error('no such version');
        if (v.state !== 'candidate') throw new Error(`the version is ${v.state}`);
        if (!a.staff) throw new Error('an approval names the approving account');
        const x = (await tx.query<any>(`SELECT * FROM sd_delivery WHERE id = $1 FOR UPDATE`, [v.delivery_id])).rows[0];
        if (x.state !== 'published') throw new Error(`the record is ${x.state}; a version is published on a published record`);
        if (String(v.prev_version_id) !== String(x.current_version_id)) throw new Error('the version does not follow the published version (a newer one was published)');
        let corr: number | null = null;
        if (v.change_kind === 'correction') corr = await correctionEntry(tx, 'sd_delivery', String(v.delivery_id), o.correction?.summary ?? v.change_reason, a.name);
        await tx.query(`UPDATE sd_delivery_versions SET state = 'published', approval_basis = $2, approved_by_staff = $3, approved_by_name = $4, approved_at = now(), published_at = now(), correction_entry_id = $5 WHERE id = $1::bigint`,
          [vid, a.basis, a.staff, a.name, corr]);
        await tx.query(`UPDATE sd_delivery_versions SET superseded_at = now(), superseded_by = $2::bigint WHERE id = $1`, [x.current_version_id, vid]);
        await tx.query(`UPDATE sd_delivery SET ${FIELDS.map((k, i) => `${k} = $${i + 2}`).join(', ')}, version = version + 1, current_version_id = $${FIELDS.length + 2}::bigint,
            approval_basis = $${FIELDS.length + 3}, approved_by_staff = $${FIELDS.length + 4}, approved_by_name = $${FIELDS.length + 5}, approved_at = now(), approval_ref = NULL WHERE id = $1`,
          [x.id, ...FIELDS.map((k) => v[k]), vid, a.basis, a.staff, a.name]);
      });
      published.push(vid);
    } catch (e) { refused.push({ id: vid, reason: errMsg(e) }); }
  }
  return { published, refused };
}

/** Rejects candidate versions (a lead read and not taken, a renewal not approved), with the reason. */
export async function rejectDeliveryVersions(db: Db, versionIds: string[], actor: SdActor, reason: string): Promise<{ done: string[]; refused: { id: string; reason: string }[] }> {
  const done: string[] = [], refused: { id: string; reason: string }[] = [];
  for (const vid of [...new Set(versionIds.map(String))]) {
    if (!reason?.trim()) { refused.push({ id: vid, reason: 'a rejection gives its reason' }); continue; }
    const r = await db.query(`UPDATE sd_delivery_versions SET state = 'rejected', review_note = $2 WHERE id = $1::bigint AND state = 'candidate' RETURNING id`, [vid, `${reason.trim()} (${actor.name})`]).catch((e) => e as Error);
    if (r instanceof Error) refused.push({ id: vid, reason: errMsg(r) }); else if (!r.rows.length) refused.push({ id: vid, reason: 'not a candidate version' }); else done.push(vid);
  }
  return { done, refused };
}

/**
 * A candidate that says "no official notice found as of [asOf]" (the monthly check read every required place today and
 * found nothing). On a record that already says so it only moves "as of" (as_of_renewal); on a record that was "not yet
 * due" or "not yet checked" it is a status change — still a candidate for a person. The searches of that day must be
 * written first (the database refuses the candidate otherwise, at commit).
 */
export async function proposeAsOfRenewal(db: Db, deliveryId: string, asOf: string, o: { runId: number; collectorJobId?: number | null }): Promise<DeliveryVersionRow> {
  return db.transaction(async (tx) => {
    const x = (await tx.query<any>(`SELECT * FROM sd_delivery WHERE id = $1::bigint FOR UPDATE`, [deliveryId])).rows[0];
    if (!x) throw new SdError('not_found', 'No such delivery record.', 404);
    if (x.state !== 'published') throw new SdError('not_published', 'The record is not published yet; a person decides it first.', 409);
    if (!['no_official_notice_found', 'not_yet_due', 'not_assessed'].includes(x.status)) throw new SdError('invalid', `The record says ${x.status}; the program never replaces it with an absence.`, 409);
    const same = (await tx.query<any>(`SELECT * FROM sd_delivery_versions WHERE delivery_id = $1 AND state = 'candidate' AND status = 'no_official_notice_found' AND as_of = $2::date ORDER BY id DESC LIMIT 1`, [deliveryId, asOf])).rows[0];
    const id = same ? String(same.id) : await insertVersion(tx, deliveryId, { ...fieldsOf({ duty_id: x.duty_id, unit_code: x.unit_code, status: 'no_official_notice_found', as_of: asOf }, x) },
      { kind: x.status === 'no_official_notice_found' ? 'as_of_renewal' : 'status_change', prev: x.current_version_id ? String(x.current_version_id) : null, state: 'candidate', runId: o.runId, collectorJobId: o.collectorJobId ?? null, origin: 'collector' });
    return (await tx.query<any>(`SELECT id::text AS id, delivery_id::text AS delivery_id, version_no, change_kind, status, as_of::text AS as_of, state, published_at, superseded_at FROM sd_delivery_versions WHERE id = $1::bigint`, [id])).rows[0];
  });
}

/** Writes one sd_searches row (append-only). */
export async function recordSearch(db: Pick<Db, 'query'>, s: { delivery_id: string; place_id: string; searched_on: string; terms: string[]; result: SearchResult; http_status?: number | null; page_sha256?: string | null; hit_passage?: string | null; run_id?: number | null; collector_job_id?: number | null; retrieved_at?: string | null }): Promise<{ id: string }> {
  return (await db.query<{ id: string }>(`INSERT INTO sd_searches (delivery_id, place_id, searched_on, terms, result, http_status, retrieved_at, page_sha256, hit_passage, run_id, collector_job_id)
    VALUES ($1::bigint,$2,$3,$4::text[],$5,$6,coalesce($7::timestamptz, now()),$8,$9,$10,$11) RETURNING id::text AS id`,
    [s.delivery_id, s.place_id, s.searched_on, s.terms ?? [], s.result, s.http_status ?? null, s.retrieved_at ?? null, s.page_sha256 ?? null, s.hit_passage ? s.hit_passage.slice(0, 1500) : null, s.run_id ?? null, s.collector_job_id ?? null])).rows[0]!;
}

/** The time series of one delivery record (published versions; admin: all). */
export async function deliveryHistory(db: Pick<Db, 'query'>, deliveryId: string, o: { publishedOnly?: boolean } = {}): Promise<(DeliveryVersionRow & Record<string, unknown>)[]> {
  return (await db.query<any>(`SELECT id::text AS id, delivery_id::text AS delivery_id, version_no, change_kind, status, due_on, delivered_on, delivered_on_not_established, delivered_on_note, evidence_url, evidence_title, evidence_publisher,
      evidence_kind, evidence_quote, evidence_language, evidence_translation, evidence_date, evidence_retrieved_at, part_note, as_of::text AS as_of, change_reason, state, approval_basis,
      published_at, superseded_at, origin, run_id ${o.publishedOnly ? '' : ', approved_by_name, review_note, created_at'}
    FROM sd_delivery_versions WHERE delivery_id = $1::bigint ${o.publishedOnly ? `AND state IN ('published','withdrawn')` : ''} ORDER BY version_no`, [deliveryId])).rows;
}

// ------------------------------------------------------------------ the release file (api/data/state-duties/release-<n>/delivery.json)
/** One row of a release's delivery file, as the content run wrote it. */
export interface DeliveryFileRow {
  id: string; duty_id: string; unit_code: string; period: string; due_on: string | null; status: DeliveryStatus;
  delivered_on: string | null; delivered_on_basis: string | null; evidence_url: string | null; evidence_title: string | null; evidence_publisher: string | null; evidence_kind: EvidenceKind | null;
  evidence_quote: string | null; evidence_language: string | null; evidence_translation: string | null; evidence_date: string | null; evidence_retrieved_at: string | null; evidence_sha256: string | null;
  part_note: string | null; note: string | null; research_note?: string | null; as_of: string | null; state: 'candidate' | 'rejected'; review_note?: string | null; needs_person_review?: boolean;
  searches: { place_id: string; searched_on: string; terms: string[]; result: SearchResult; http_status: string | number | null; retrieved_at: string | null; page_sha256: string | null; hit_passage: string | null; note?: string | null }[];
}
export interface DeliveryImportReport { rows: number; added: number; unchanged: number; searches_added: number; rejected_in_file: string[]; absence_refused: { row: string; delivery_id: string; problem: string }[]; problems: { row: string; problem: string }[]; ids: Record<string, string> }

/** How a delivery date was read, from the coder's sentence (the sentence itself is kept as delivered_on_note). */
export function dateBasisOf(text: string | null | undefined): string {
  const t = (text ?? '').toLowerCase();
  if (/file name|address of the file|creation date/.test(t)) return 'file_name';
  if (/news item|press release|announcement|publication date|published|"publication/.test(t)) return 'publication_metadata';
  return 'stated_in_document';
}

/**
 * Loads a release's delivery rows and their searches as CANDIDATES. Idempotent (a record of the same duty, unit and
 * period is never written twice; its searches are not added again). A "no official notice found" row that the database's
 * absence rule refuses (a required place with a possible notice, even one the coder read and set aside) is loaded as
 * "not yet checked by aipolicy" with the reason in its review note: the program never says absence the rule does not allow.
 */
export async function importDelivery(db: Db, rows: DeliveryFileRow[], o: { origin?: DeliveryOrigin } = {}): Promise<DeliveryImportReport> {
  const rep: DeliveryImportReport = { rows: rows.length, added: 0, unchanged: 0, searches_added: 0, rejected_in_file: [], absence_refused: [], problems: [], ids: {} };
  for (const r of rows) {
    try {
      await db.transaction(async (tx) => {
        const old = (await tx.query<{ id: string }>(`SELECT id::text AS id FROM sd_delivery WHERE duty_id = $1 AND unit_code = $2 AND period = $3`, [r.duty_id, r.unit_code, r.period])).rows[0];
        if (old) { rep.unchanged++; rep.ids[r.id] = old.id; return; }
        const duty = (await tx.query<any>(`SELECT deadline_kind, deadline_on FROM sd_duties WHERE id = $1`, [r.duty_id])).rows[0];
        if (!duty) throw new Error(`duty ${r.duty_id} is not loaded`);
        const due = r.due_on ?? (r.period !== 'once' ? r.period : duty.deadline_kind === 'none_stated' ? null : duty.deadline_on);
        const basisText = r.delivered_on_basis;
        const evidenced = (EVIDENCED_STATUSES as readonly string[]).includes(r.status);
        const notes = [r.note && `Release note: ${r.note}`, r.research_note && `Research note: ${r.research_note}`].filter(Boolean).join(' ');
        const absence = r.status === 'no_official_notice_found';
        const f = fieldsOf({
          duty_id: r.duty_id, unit_code: r.unit_code, period: r.period, status: absence ? 'not_assessed' : r.status, due_on: due, due_on_basis: 'stated_in_document',
          delivered_on: r.delivered_on, delivered_on_basis: basisText === 'not_established' || (evidenced && !r.delivered_on) ? 'not_established' : r.delivered_on ? dateBasisOf(basisText) : null,
          delivered_on_note: basisText && basisText !== 'not_established' ? basisText : null, part_note: r.part_note,
          evidence: evidenced && r.evidence_url ? { evidence_url: r.evidence_url, evidence_title: r.evidence_title, evidence_publisher: r.evidence_publisher, evidence_kind: r.evidence_kind!, evidence_quote: r.evidence_quote!,
            evidence_language: r.evidence_language, evidence_translation: r.evidence_translation, evidence_date: r.evidence_date, evidence_retrieved_at: r.evidence_retrieved_at!, evidence_sha256: r.evidence_sha256 } : null,
          as_of: r.as_of,
        });
        if (absence) f.as_of = r.as_of;
        const rejected = r.state === 'rejected';
        const cols = [...FIELDS, 'duty_id', 'unit_code', 'period', 'state', 'origin', 'review_note'];
        const review = [rejected ? r.review_note : null, notes || null, r.needs_person_review ? 'Flagged in the release file for a person\'s read (needs_person_review).' : null].filter(Boolean).join(' ') || null;
        const vals = [...FIELDS.map((k) => f[k]), r.duty_id, r.unit_code, r.period, rejected ? 'rejected' : 'candidate', o.origin ?? 'ai_research', review];
        const id = (await tx.query<{ id: string }>(`INSERT INTO sd_delivery (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(',')}) RETURNING id::text AS id`, vals)).rows[0]!.id;
        for (const s of r.searches ?? []) {
          await recordSearch(tx, { delivery_id: id, place_id: s.place_id, searched_on: s.searched_on, terms: s.terms ?? [], result: s.result, http_status: s.http_status == null || s.http_status === '' ? null : Number(s.http_status) || null,
            page_sha256: s.page_sha256, hit_passage: s.hit_passage, retrieved_at: s.retrieved_at });
          rep.searches_added++;
        }
        if (absence && !rejected) {
          const why = (await tx.query<{ p: string | null }>(`SELECT sd_absence_problem($1::bigint, $2::date) AS p`, [id, r.as_of])).rows[0]!.p;
          if (why) {
            rep.absence_refused.push({ row: r.id, delivery_id: id, problem: why });
            await tx.query(`UPDATE sd_delivery SET review_note = concat_ws(' ', $2::text, review_note) WHERE id = $1::bigint`, [id,
              `The release file says "no official notice found as of ${r.as_of}"; the database's absence rule does not allow it (${why}). Loaded as not yet checked; a person reads the places again and sets the status.`]);
          } else await tx.query(`UPDATE sd_delivery SET status = 'no_official_notice_found' WHERE id = $1::bigint`, [id]);
        }
        if (rejected) rep.rejected_in_file.push(r.id);
        rep.added++; rep.ids[r.id] = id;
      });
    } catch (e) { rep.problems.push({ row: r.id, problem: errMsg(e) }); }
  }
  return rep;
}
