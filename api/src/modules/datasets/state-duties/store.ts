// Duties on the state — DUTIES and their ledger (S3; docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md §3.3–3.4).
// Package P7. The admin router (api/src/admin/state-duties.ts) and the public router (api/src/routes/state-duties.ts) call
// these; modules/publishing/monthly-gate.ts PUBLISH_PATHS names decideDuties and publishDutyVersion as the publication
// paths of sd_duties and sd_duty_versions.
//
// What the database already keeps (migrations 369 and 372; relied on here, never re-implemented):
//   * sd_duties: id SD-<law>-<nnn> naming its law; article, quotation (≤ 600) and a deadline that fits its kind;
//     `none_stated` with or without a recurrence; the law must be in sd_law_scope; the text version must be the law's;
//   * sd_duties_guard / sd_ledger_guard: the AI-check account approves a first coding only, never a run item, only while
//     the law's first release is open (sd_law_scope); the monthly gate (target 'state-duties'); ledgers never change
//     after publication except superseded_* and → 'withdrawn' with a note; a published correction has its corr_entries row;
//   * no delete on any sd_ table; every foreign key ON DELETE RESTRICT.
// Module rule R1: never import modules/datasets/law-provisions; lpm_* is read in SQL only (text versions, the anchor's
// ledger row, the law's names).
import type { Db } from '../../../db.js';
import { comparePartialDates, deadlinePassed, dutyProblems, type DutyChangeKind, type DutyInput } from './codebook.js';

/** Who acts (the same shape as the matrix's Actor; kept here because of rule R1). */
/** Who acts. 'owner_decision': a recorded owner decision (e.g. owner decision 17 of 8 Dec 2026, independent judges), no staff
 *  account; its approvals carry the basis 'owner_decision_batch' and must name their reference (migration 393). */
export interface SdActor { kind: 'person' | 'system' | 'ai_check' | 'owner_decision'; name: string; staffId?: string }
export type DutyDecision = 'approve' | 'reject' | 'unpublish';

/** The release file of a first release or a later one (api/data/state-duties/release-<n>/duties.json + delivery.json). */
export interface StateDutiesRelease { release: string; codebook_version: number; coded_on: string; coder: string; laws: { law_id: string; first_release?: boolean }[]; duties: DutyInput[] }
export interface ImportReport {
  laws_in_scope_added: number; duties_added: number; duties_unchanged: number; units_added: number; problems: { id: string; problem: string }[];
  /** duties already in the database whose coded fields differ from the file: never overwritten (a person corrects with a version) */
  differs?: string[];
  /** what the importer filled in from the database (lead decision 9) */
  resolved?: { text_version: number; anchor_version: number; anchor_missing: string[]; addressee_entity: number };
  rejected_in_file?: string[];
}

/** The notice every public answer carries. */
export const NOTICE = 'Information, not legal advice. aipolicy records what the text of a law requires of a government and what official sources show; it does not judge.';

/** The coded fields of a duty, as kept in its ledger (sd_duty_versions.content) and mirrored on the head row. */
const CONTENT_FIELDS = ['duty_type', 'addressee_as_written', 'addressee_kind', 'addressee_group', 'addressee_entity_id', 'what', 'articles', 'quote', 'quote_language', 'quote_translation', 'source_url',
  'deadline_kind', 'deadline_on', 'deadline_on_basis', 'deadline_computed', 'deadline_rule_text', 'deadline_anchor', 'deadline_offset', 'deadline_anchor_version_id', 'deadline_articles', 'deadline_quote', 'recurrence', 'note'] as const;
type ContentField = (typeof CONTENT_FIELDS)[number];
const contentOf = (r: Record<string, any>) => Object.fromEntries(CONTENT_FIELDS.map((k) => [k, r[k] === undefined ? null : k === 'deadline_anchor_version_id' && r[k] != null ? Number(r[k]) : r[k]]));

const errMsg = (e: unknown) => String((e as Error)?.message ?? e).replace(/^error: /, '').slice(0, 400);

/** The law's current text version (lpm_text_versions, read in SQL: rule R1). */
async function currentTextVersion(db: Pick<Db, 'query'>, lawId: string): Promise<string | null> {
  return (await db.query<{ id: string }>(`SELECT id FROM lpm_text_versions WHERE law_id = $1 AND is_current ORDER BY seq DESC LIMIT 1`, [lawId])).rows[0]?.id ?? null;
}
/** The published, current ledger row of the matrix answer an anchor date is read from (entry into force, …). */
async function anchorVersion(db: Pick<Db, 'query'>, lawId: string, provision: string): Promise<number | null> {
  const r = (await db.query<{ id: string }>(`SELECT id::text AS id FROM lpm_cell_versions WHERE law_id = $1 AND provision_key = $2 AND state = 'published' AND superseded_at IS NULL ORDER BY id DESC LIMIT 1`, [lawId, provision])).rows[0];
  return r ? Number(r.id) : null;
}
/** Known short names of addressees, per the law's jurisdiction (an exact match on the canonical entity is required). */
const ADDRESSEE_ALIASES: Record<string, Record<string, string>> = { EU: { commission: 'european commission', 'ai office': 'european ai office' } };
async function addresseeEntity(db: Pick<Db, 'query'>, addressee: string, lawId: string): Promise<string | null> {
  const country = (await db.query<{ country: string | null }>(`SELECT r.country FROM lpm_laws l LEFT JOIN intel_records r ON r.id = l.record_id WHERE l.id = $1`, [lawId])).rows[0]?.country ?? null;
  if (!country) return null;
  const bare = addressee.trim().replace(/^the\s+/i, '').toLowerCase();
  const names = [...new Set([addressee.trim().toLowerCase(), bare, ADDRESSEE_ALIASES[country]?.[bare]].filter(Boolean) as string[])];
  const rows = (await db.query<{ id: string }>(`SELECT id FROM ent_entities WHERE merged_into IS NULL AND lower(name) = ANY($1::text[]) AND (jurisdiction = $2 OR country = $2) ORDER BY id`, [names, country])).rows;
  return rows.length === 1 ? rows[0]!.id : null;
}

/**
 * Loads a release as CANDIDATES (lead decision 9: fills text_version_id = the law's current text, deadline_anchor_version_id
 * = the published ledger row of the matrix answer the anchor date was read from, addressee_entity_id when the addressee
 * is a known entity). Adds sd_law_scope rows. Idempotent; refuses the whole file when one duty has a problem. A duty the
 * file marks rejected (with its reason) is stored as rejected, so its id is kept and never published.
 */
export async function importDuties(db: Db, rel: StateDutiesRelease, actor: SdActor, o: { runId?: number | null } = {}): Promise<ImportReport> {
  const problems: { id: string; problem: string }[] = [];
  const lawIds = new Set(rel.laws.map((l) => l.law_id));
  for (const d of rel.duties) {
    for (const p of dutyProblems(d)) problems.push({ id: d.id, problem: p });
    if (!lawIds.has(d.law_id)) problems.push({ id: d.id, problem: `law ${d.law_id} is not listed in the release` });
    if (d.state === 'rejected' && !(d.review_note ?? '').trim()) problems.push({ id: d.id, problem: 'a rejected duty carries its reason (review_note)' });
  }
  const tv = new Map<string, string>();
  for (const l of rel.laws) {
    if (!(await db.query(`SELECT 1 FROM lpm_laws WHERE id = $1`, [l.law_id])).rows.length) { problems.push({ id: l.law_id, problem: 'the law is not in the AI Law Provision Matrix (lpm_laws)' }); continue; }
    const t = await currentTextVersion(db, l.law_id);
    if (!t) problems.push({ id: l.law_id, problem: 'the law has no current text version (lpm_text_versions): run the text-versions-backfill step first' });
    else tv.set(l.law_id, t);
  }
  const report: ImportReport = { laws_in_scope_added: 0, duties_added: 0, duties_unchanged: 0, units_added: 0, problems, differs: [],
    resolved: { text_version: 0, anchor_version: 0, anchor_missing: [], addressee_entity: 0 }, rejected_in_file: rel.duties.filter((d) => d.state === 'rejected').map((d) => d.id) };
  if (problems.length) return report;
  await db.transaction(async (tx) => {
    for (const l of rel.laws) {
      const r = await tx.query(`INSERT INTO sd_law_scope (law_id, note) VALUES ($1, $2) ON CONFLICT (law_id) DO NOTHING RETURNING law_id`, [l.law_id, `Added by the state-duties release ${rel.release}.`]);
      report.laws_in_scope_added += r.rows.length;
    }
    for (const d of rel.duties) {
      const text_version_id = d.text_version_id ?? tv.get(d.law_id)!;
      if (!d.text_version_id) report.resolved!.text_version++;
      let anchor = d.deadline_anchor_version_id != null ? Number(d.deadline_anchor_version_id) : null;
      if (anchor == null && d.deadline_anchor_provision) {
        anchor = await anchorVersion(tx, d.law_id, d.deadline_anchor_provision);
        if (anchor != null) report.resolved!.anchor_version++; else report.resolved!.anchor_missing.push(d.id);
      }
      let entity = d.addressee_entity_id ?? null;
      if (!entity) { entity = await addresseeEntity(tx, d.addressee_as_written, d.law_id); if (entity) report.resolved!.addressee_entity++; }
      const row = { ...d, text_version_id, deadline_anchor_version_id: anchor, addressee_entity_id: entity };
      const existing = (await tx.query<any>(`SELECT * FROM sd_duties WHERE id = $1`, [d.id])).rows[0];
      if (existing) {
        const a = contentOf(existing), b = contentOf(row);
        // the resolved columns may have been filled later by a person; only the coded fields are compared
        for (const k of ['deadline_anchor_version_id', 'addressee_entity_id'] as const) { a[k] = null; b[k] = null; }
        if (JSON.stringify(a) === JSON.stringify(b)) report.duties_unchanged++; else report.differs!.push(d.id);
      } else {
        const rejected = d.state === 'rejected';
        await tx.query(`INSERT INTO sd_duties (id, law_id, text_version_id, codebook_version, duty_type, addressee_as_written, addressee_kind, addressee_group, addressee_entity_id, what, articles, quote, quote_language, quote_translation,
            source_url, deadline_kind, deadline_on, deadline_on_basis, deadline_computed, deadline_rule_text, deadline_anchor, deadline_offset, deadline_anchor_version_id, deadline_articles, deadline_quote, recurrence, note,
            coded_on, coder, retrieved_at, text_file_sha256, quote_check, state, review_note, recheck, recheck_reason, run_id, created_by_kind)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35,$36,$37,$38)`,
          [d.id, d.law_id, text_version_id, rel.codebook_version, d.duty_type, d.addressee_as_written, d.addressee_kind, d.addressee_group ?? null, entity, d.what, d.articles, d.quote, d.quote_language ?? null, d.quote_translation ?? null,
            d.source_url, d.deadline_kind, d.deadline_on ?? null, d.deadline_on ? (d.deadline_on_basis ?? 'stated_in_document') : null, d.deadline_computed === true, d.deadline_rule_text ?? null, d.deadline_anchor ?? null, d.deadline_offset ?? null,
            anchor, d.deadline_articles ?? null, d.deadline_quote ?? null, d.recurrence ?? null, d.note ?? null,
            d.coded_on ?? rel.coded_on, d.coder ?? rel.coder, d.retrieved_at ?? rel.coded_on, d.text_file_sha256 ?? null, d.quote_check ?? 'not_checked', rejected ? 'rejected' : 'candidate', rejected ? d.review_note : null,
            d.recheck === true, d.recheck_reason ?? null, o.runId ?? null, d.created_by_kind ?? (actor.kind === 'person' ? 'person' : 'ai_model')]);
        report.duties_added++;
      }
      for (const u of d.units ?? []) {
        const r = await tx.query(`INSERT INTO sd_units (duty_id, unit_code, unit_name, jurisdiction, country, tracked) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (duty_id, unit_code) DO NOTHING RETURNING unit_code`,
          [d.id, u.unit_code, u.unit_name, u.jurisdiction, u.country ?? null, u.tracked !== false]);
        report.units_added += r.rows.length;
      }
    }
  });
  return report;
}

export const approverOf = (actor: SdActor) => ({ basis: actor.kind === 'ai_check' ? 'first_release_ai_checked' : actor.kind === 'owner_decision' ? 'owner_decision_batch' : 'person_review',
  staff: actor.kind === 'owner_decision' ? null : actor.staffId ?? null, name: actor.name });
/** An approval names its account, or (owner decision, migration 393) the decision and the reference it rests on. */
export function assertApprover(a: ReturnType<typeof approverOf>, ref: string | null | undefined) {
  if (a.basis === 'owner_decision_batch') { if (!a.name?.trim() || !ref?.trim()) throw new Error('an approval by owner decision names the decision and its reference'); return; }
  if (!a.staff) throw new Error('an approval names the approving account');
}

/** Approves (with its first ledger row), rejects (reason) or unpublishes (reason) duties. AI-check: first release only. */
export async function decideDuties(db: Db, ids: string[], decision: DutyDecision, actor: SdActor, reason?: string, o: { approvalRef?: string; approvalRefs?: Record<string, string>; reviewNotes?: Record<string, string> } = {}): Promise<{ done: string[]; refused: { id: string; reason: string }[] }> {
  const done: string[] = [], refused: { id: string; reason: string }[] = [];
  const a = approverOf(actor);
  for (const id of [...new Set(ids)]) {
    try {
      await db.transaction(async (tx) => {
        const d = (await tx.query<any>(`SELECT * FROM sd_duties WHERE id = $1 FOR UPDATE`, [id])).rows[0];
        if (!d) throw new Error('no such duty');
        if (decision === 'approve') {
          if (d.state !== 'candidate') throw new Error(`the duty is ${d.state}; only a candidate is approved`);
          if (d.quote_check === 'fail') throw new Error('the quotation failed the program check');
          const ref = o.approvalRefs?.[id] ?? o.approvalRef ?? null;
          assertApprover(a, ref);
          if (actor.kind === 'ai_check' && !ref) throw new Error('an AI-checked approval names the verdicts it rests on');
          const v = (await tx.query<{ id: string }>(`INSERT INTO sd_duty_versions (duty_id, law_id, text_version_id, codebook_version, change_kind, content, deadline_on, deadline_on_basis, state, approval_basis, approval_ref,
              approved_by_staff, approved_by_name, approved_at, published_at, run_id, collector_job_id, created_by_kind)
            VALUES ($1,$2,$3,$4,'first_coding',$5::jsonb,$6,$7,'published',$8,$9,$10,$11,now(),now(),$12,$13,$14) RETURNING id::text AS id`,
            [id, d.law_id, d.text_version_id, d.codebook_version, JSON.stringify(contentOf(d)), d.deadline_on, d.deadline_on_basis, a.basis, ref, a.staff, a.name, d.run_id, d.collector_job_id, d.created_by_kind])).rows[0]!;
          await tx.query(`UPDATE sd_duties SET state = 'published', approval_basis = $2, approval_ref = $3, approved_by_staff = $4, approved_by_name = $5, approved_at = now(), current_version_id = $6,
              review_note = coalesce($7, review_note) WHERE id = $1`, [id, a.basis, ref, a.staff, a.name, v.id, o.reviewNotes?.[id] ?? null]);
        } else if (decision === 'reject') {
          if (!reason?.trim()) throw new Error('a rejection gives its reason');
          if (d.state !== 'candidate') throw new Error(`the duty is ${d.state}; only a candidate is rejected (a published duty is unpublished)`);
          await tx.query(`UPDATE sd_duties SET state = 'rejected', review_note = $2 WHERE id = $1`, [id, reason.trim()]);
        } else {
          if (!reason?.trim()) throw new Error('unpublishing gives its reason');
          if (d.state !== 'published') throw new Error(`the duty is ${d.state}; only a published duty is unpublished`);
          await tx.query(`UPDATE sd_duty_versions SET state = 'withdrawn', review_note = $2 WHERE id = $1 AND state = 'published'`, [d.current_version_id, reason.trim()]);
          await tx.query(`UPDATE sd_duties SET state = 'unpublished', review_note = $2 WHERE id = $1`, [id, reason.trim()]);
        }
      });
      done.push(id);
    } catch (e) { refused.push({ id, reason: errMsg(e) }); }
  }
  return { done, refused };
}

const PATCHABLE: readonly (ContentField | 'text_version_id' | 'codebook_version' | 'recheck' | 'recheck_reason')[] = [...CONTENT_FIELDS, 'text_version_id', 'codebook_version', 'recheck', 'recheck_reason'];

/** Edits a duty. A published duty is changed only through a new ledger row of the given kind, with its reason. */
export async function updateDuty(db: Db, id: string, patch: Partial<DutyInput> & { codebook_version?: number; recheck?: boolean; recheck_reason?: string | null }, actor: SdActor, o: { kind?: DutyChangeKind; reason?: string } = {}): Promise<{ id: string; version: number; version_id: string | null }> {
  return db.transaction(async (tx) => {
    const d = (await tx.query<any>(`SELECT * FROM sd_duties WHERE id = $1 FOR UPDATE`, [id])).rows[0];
    if (!d) throw new SdError('not_found', 'No such duty.', 404);
    const clean = Object.fromEntries(Object.entries(patch).filter(([k, v]) => (PATCHABLE as readonly string[]).includes(k) && v !== undefined)) as Record<string, any>;
    const merged = { ...d, ...clean };
    const units = (await tx.query<any>(`SELECT unit_code, unit_name, jurisdiction FROM sd_units WHERE duty_id = $1`, [id])).rows;
    const probs = dutyProblems({ ...merged, id, law_id: d.law_id, units } as DutyInput);
    if (probs.length) throw new SdError('invalid', probs.join('; '), 400);
    if (d.state === 'candidate') {
      const keys = Object.keys(clean);
      if (keys.length) await tx.query(`UPDATE sd_duties SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')} WHERE id = $1`, [id, ...keys.map((k) => clean[k])]);
      return { id, version: d.version, version_id: null };
    }
    if (d.state !== 'published') throw new SdError('invalid', `the duty is ${d.state}; it is not edited`, 400);
    const kind = o.kind;
    if (!kind || kind === 'first_coding') throw new SdError('kind_required', 'A change of a published duty names its kind: correction, text_change or codebook_change.', 400);
    if ((kind === 'correction' || kind === 'codebook_change') && !o.reason?.trim()) throw new SdError('reason_required', 'A correction or a codebook change gives its reason.', 400);
    const contentKeys = Object.keys(clean).filter((k) => (CONTENT_FIELDS as readonly string[]).includes(k) || k === 'text_version_id' || k === 'codebook_version');
    if (!contentKeys.length) throw new SdError('invalid', 'Nothing in the coded fields changes.', 400);
    const v = (await tx.query<{ id: string }>(`INSERT INTO sd_duty_versions (duty_id, law_id, text_version_id, codebook_version, change_kind, prev_version_id, content, deadline_on, deadline_on_basis, change_reason, state, created_by_kind)
      VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,'candidate',$11) RETURNING id::text AS id`,
      [id, d.law_id, merged.text_version_id, merged.codebook_version, kind, d.current_version_id, JSON.stringify(contentOf(merged)), merged.deadline_on ?? null, merged.deadline_on ? merged.deadline_on_basis : null, o.reason?.trim() || null,
        actor.kind === 'person' ? 'person' : actor.kind === 'ai_check' ? 'ai_model' : 'system'])).rows[0]!;
    if (clean.recheck !== undefined || clean.recheck_reason !== undefined) await tx.query(`UPDATE sd_duties SET recheck = coalesce($2, recheck), recheck_reason = $3 WHERE id = $1`, [id, clean.recheck ?? null, clean.recheck_reason ?? null]);
    return { id, version: d.version, version_id: v.id };
  });
}

/** A public correction entry (corrections history of the row; design §3.4). */
export async function correctionEntry(tx: Pick<Db, 'query'>, subjectType: 'sd_duty' | 'sd_delivery', subjectId: string, summary: string, by: string): Promise<number> {
  return Number((await tx.query<{ id: string }>(`INSERT INTO corr_entries (dataset, subject_type, subject_id, kind, entry_date, summary, origin, state, created_by, published_by, published_at)
    VALUES ('state-duties',$1,$2,'correction',current_date,$3,'staff','published',$4,$4,now()) RETURNING id::text AS id`, [subjectType, subjectId, summary.trim().slice(0, 1000), by])).rows[0]!.id);
}

/** Publishes candidate duty versions (ledger) and mirrors the head row, in one transaction. */
export async function publishDutyVersion(db: Db, versionIds: string[], actor: SdActor, o: { correction?: { summary: string }; approvalRef?: string } = {}): Promise<{ published: string[]; refused: { id: string; reason: string }[] }> {
  const published: string[] = [], refused: { id: string; reason: string }[] = [];
  const a = approverOf(actor);
  for (const vid of [...new Set(versionIds.map(String))]) {
    try {
      await db.transaction(async (tx) => {
        const v = (await tx.query<any>(`SELECT * FROM sd_duty_versions WHERE id = $1::bigint FOR UPDATE`, [vid])).rows[0];
        if (!v) throw new Error('no such version');
        if (v.state !== 'candidate') throw new Error(`the version is ${v.state}`);
        assertApprover(a, o.approvalRef);
        const d = (await tx.query<any>(`SELECT * FROM sd_duties WHERE id = $1 FOR UPDATE`, [v.duty_id])).rows[0];
        if (d.state !== 'published') throw new Error(`the duty is ${d.state}; a version is published on a published duty`);
        if (String(v.prev_version_id) !== String(d.current_version_id)) throw new Error('the version does not follow the published version (a newer one was published)');
        let corr: number | null = null;
        if (v.change_kind === 'correction') corr = await correctionEntry(tx, 'sd_duty', v.duty_id, o.correction?.summary ?? v.change_reason, a.name);
        await tx.query(`UPDATE sd_duty_versions SET state = 'published', approval_basis = $2, approved_by_staff = $3, approved_by_name = $4, approved_at = now(), published_at = now(), correction_entry_id = $5,
            approval_ref = coalesce($6, approval_ref) WHERE id = $1::bigint`,
          [vid, a.basis, a.staff, a.name, corr, o.approvalRef ?? null]);
        await tx.query(`UPDATE sd_duty_versions SET superseded_at = now(), superseded_by = $2::bigint WHERE id = $1`, [d.current_version_id, vid]);
        const c = v.content as Record<string, any>;
        await tx.query(`UPDATE sd_duties SET ${CONTENT_FIELDS.map((k, i) => `${k} = $${i + 2}`).join(', ')}, text_version_id = $${CONTENT_FIELDS.length + 2}, codebook_version = $${CONTENT_FIELDS.length + 3},
            version = version + 1, current_version_id = $${CONTENT_FIELDS.length + 4}::bigint, approved_by_staff = $${CONTENT_FIELDS.length + 5}, approved_by_name = $${CONTENT_FIELDS.length + 6}, approved_at = now(), approval_basis = $${CONTENT_FIELDS.length + 7},
            approval_ref = $${CONTENT_FIELDS.length + 8} WHERE id = $1`,
          [v.duty_id, ...CONTENT_FIELDS.map((k) => c[k] ?? (k === 'deadline_computed' ? false : null)), v.text_version_id, v.codebook_version, vid, a.staff, a.name, a.basis, o.approvalRef ?? null]);
      });
      published.push(vid);
    } catch (e) { refused.push({ id: vid, reason: errMsg(e) }); }
  }
  return { published, refused };
}

/** Closes the first release of a law's state duties, once (sd_law_scope). */
export async function closeFirstRelease(db: Db, lawId: string, by: string): Promise<void> {
  await db.query(`UPDATE sd_law_scope SET first_release_open = false, first_release_closed_at = now(), first_release_closed_by = $2 WHERE law_id = $1 AND first_release_open`, [lawId, by]);
}

/** The queue lanes of the monthly check (design §3.8): leads, as-of renewals, blocked units. */
export const QUEUE_SQL = {
  // a possible notice from a monthly run, not dismissed by a person, with no change of the record since
  leads: `SELECT s.* FROM sd_searches s JOIN sd_delivery x ON x.id = s.delivery_id
     WHERE s.result = 'possible_notice' AND s.run_id IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM admin_audit a WHERE a.action = 'sd_lead_dismissed' AND a.target = 'sd_searches:' || s.id::text)
       AND NOT EXISTS (SELECT 1 FROM sd_delivery_versions v WHERE v.delivery_id = s.delivery_id AND v.created_at > s.created_at AND v.change_kind <> 'as_of_renewal')
       AND x.updated_at <= s.created_at + interval '1 minute'`,
  renewals: `SELECT v.* FROM sd_delivery_versions v WHERE v.state = 'candidate' AND v.change_kind = 'as_of_renewal'`,
  // the latest monthly search of a unit found a required place unreachable, and no candidate waits for it
  blocked: `SELECT DISTINCT ON (s.delivery_id) s.* FROM sd_searches s JOIN sd_search_places p ON p.id = s.place_id
     WHERE s.result = 'unreachable' AND s.run_id IS NOT NULL AND p.required
       AND s.searched_on = (SELECT max(searched_on) FROM sd_searches z WHERE z.delivery_id = s.delivery_id AND z.run_id IS NOT NULL)
       AND NOT EXISTS (SELECT 1 FROM sd_delivery_versions v WHERE v.delivery_id = s.delivery_id AND v.state = 'candidate')
     ORDER BY s.delivery_id, s.id DESC`,
};

/** Admin overview: laws in scope, duties and delivery counts per state and status, queues. */
export async function adminOverview(db: Db): Promise<{ laws: { law_id: string; duties: number; published: number; first_release_open: boolean }[]; delivery: Record<string, number>; queue: { leads: number; renewals: number; blocked: number } }> {
  const laws = (await db.query<any>(`SELECT s.law_id, s.first_release_open, l.short_name, l.jurisdiction,
      (SELECT count(*)::int FROM sd_duties d WHERE d.law_id = s.law_id) AS duties,
      (SELECT count(*)::int FROM sd_duties d WHERE d.law_id = s.law_id AND d.state = 'published') AS published,
      (SELECT count(*)::int FROM sd_duties d WHERE d.law_id = s.law_id AND d.state = 'candidate') AS candidates,
      (SELECT count(*)::int FROM sd_duties d WHERE d.law_id = s.law_id AND d.state = 'rejected') AS rejected,
      (SELECT count(*)::int FROM sd_duty_versions v WHERE v.law_id = s.law_id AND v.state = 'candidate') AS versions_waiting,
      (SELECT count(*)::int FROM sd_delivery x JOIN sd_duties d ON d.id = x.duty_id WHERE d.law_id = s.law_id AND x.state = 'candidate') AS delivery_candidates
    FROM sd_law_scope s JOIN lpm_laws l ON l.id = s.law_id ORDER BY l.position NULLS LAST, s.law_id`)).rows;
  const delivery: Record<string, number> = {};
  for (const r of (await db.query<{ state: string; status: string; n: number }>(`SELECT state, status, count(*)::int AS n FROM sd_delivery GROUP BY 1, 2`)).rows) delivery[`${r.state}.${r.status}`] = r.n;
  const n = async (sql: string) => (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM (${sql}) q`)).rows[0]!.n;
  return { laws, delivery, queue: { leads: await n(QUEUE_SQL.leads), renewals: await n(QUEUE_SQL.renewals), blocked: await n(QUEUE_SQL.blocked) } };
}

// ------------------------------------------------------------------ reading a law's duties (public and admin)
/** How long a delivery record's "as of" date stands before it is "possibly outdated": the target's interval plus its grace. */
export async function possiblyOutdatedAfterDays(db: Pick<Db, 'query'>): Promise<number> {
  const t = (await db.query<{ f: string; sla: number }>(`SELECT default_frequency AS f, sla_days AS sla FROM aip_targets WHERE id = 'state-duties'`)).rows[0];
  const days: Record<string, number> = { daily: 1, weekly: 7, fortnightly: 14, monthly: 31, quarterly: 92, yearly: 366 };
  return (days[t?.f ?? 'monthly'] ?? 31) + Number(t?.sla ?? 10);
}

const isoDay = (d: Date) => d.toISOString().slice(0, 10);
const dayOf = (v: unknown) => (v == null ? null : v instanceof Date ? isoDay(v) : String(v).slice(0, 10));

/** The public shape of one unit's delivery line (api/src/routes/state-duties.ts DeliveryOut). */
export function deliveryOut(x: any, u: any, places: any[], today: string, outdatedDays: number) {
  const status = x?.status ?? 'not_assessed';
  const due = x?.due_on ?? u.deadline_on ?? null;
  const asOf = dayOf(x?.as_of);
  const evid = x && ['done', 'done_after_deadline', 'partly', 'as_reported_by_commission'].includes(status) && x.evidence_url
    ? { url: x.evidence_url, title: x.evidence_title ?? null, publisher: x.evidence_publisher ?? null, kind: x.evidence_kind, quote: x.evidence_quote, language: x.evidence_language ?? null,
        translation: x.evidence_translation ?? null, page_dated: x.evidence_date ?? null, retrieved_at: x.evidence_retrieved_at instanceof Date ? x.evidence_retrieved_at.toISOString() : x.evidence_retrieved_at }
    : null;
  return {
    delivery_id: x?.id != null ? String(x.id) : null, unit_code: u.unit_code, unit_name: u.unit_name, tracked: u.tracked !== false, period: x?.period ?? 'once',
    due_on: due, due_on_precision: due ? (due.length === 4 ? 'year' : due.length === 7 ? 'month' : 'day') : null, deadline_passed: deadlinePassed(due, today),
    status, delivered_on: x?.delivered_on ?? null, delivered_on_precision: x?.delivered_on ? (x.delivered_on.length === 4 ? 'year' : x.delivered_on.length === 7 ? 'month' : 'day') : null,
    date_not_established: x?.delivered_on_not_established === true, date_note: evid ? (x.delivered_on_note ?? null) : null,
    evidence: evid, part_note: status === 'partly' ? (x.part_note ?? null) : null, as_of: asOf,
    possibly_outdated: !!asOf && !['not_assessed', 'not_yet_due'].includes(status) && (Date.parse(today) - Date.parse(asOf)) / 86_400_000 > outdatedDays,
    places_searched: status === 'no_official_notice_found' ? places : [],
  };
}

/** The public shape of one duty (api/src/routes/state-duties.ts DutyOut) with its units. */
export function dutyOut(d: any, units: any[]) {
  return {
    id: d.id, law: d.law_id, text_version: d.text_version_id, duty_type: d.duty_type, addressee_as_written: d.addressee_as_written, addressee_kind: d.addressee_kind, addressee_group: d.addressee_group ?? null,
    what: d.what, articles: d.articles, quote: d.quote, quote_language: d.quote_language ?? null, quote_translation: d.quote_translation ?? null,
    translation_status: d.quote_translation ? 'aipolicy working translation, not official' : null, source_url: d.source_url, note: d.note ?? null,
    deadline: { kind: d.deadline_kind, on: d.deadline_on ?? null, precision: d.deadline_on_precision ?? null, computed_by_aipolicy: d.deadline_computed === true, rule_text: d.deadline_rule_text ?? null,
      recurrence: d.recurrence ?? null, quote: d.deadline_quote ?? null, articles: d.deadline_articles ?? null },
    version: d.version, approval_basis: d.approval_basis ?? null, published_on: dayOf(d.first_published_at),
    units,
  };
}

/** Places searched on a record's "as of" day: the latest search of each place that day (public: place, name, address, result). */
async function placesSearched(db: Pick<Db, 'query'>, ids: string[]) {
  const out = new Map<string, any[]>();
  if (!ids.length) return out;
  const rows = (await db.query<any>(`SELECT DISTINCT ON (s.delivery_id, s.place_id) s.delivery_id::text AS delivery_id, s.place_id, p.name, p.body, p.url, p.kind, p.required, s.searched_on::text AS searched_on, s.result
      FROM sd_searches s JOIN sd_delivery x ON x.id = s.delivery_id JOIN sd_search_places p ON p.id = s.place_id
     WHERE s.delivery_id = ANY($1::bigint[]) AND s.searched_on = x.as_of ORDER BY s.delivery_id, s.place_id, s.id DESC`, [ids])).rows;
  for (const r of rows) {
    const l = out.get(r.delivery_id) ?? [];
    l.push({ place: r.place_id, name: r.name, body: r.body, url: r.url, kind: r.kind, required: r.required, searched_on: r.searched_on, result: r.result });
    out.set(r.delivery_id, l);
  }
  return out;
}

/** One law's duties (admin: all states, with candidates and reviews; public: published duties and published delivery only). */
export async function lawDuties(db: Db, lawId: string, o: { publishedOnly?: boolean; today?: string; dutyIds?: string[] } = {}): Promise<any[]> {
  const pub = o.publishedOnly === true;
  const today = o.today ?? isoDay(new Date());
  const duties = (await db.query<any>(`SELECT * FROM sd_duties WHERE law_id = $1 ${pub ? `AND state = 'published'` : ''} ${o.dutyIds ? 'AND id = ANY($2::text[])' : ''} ORDER BY id`, o.dutyIds ? [lawId, o.dutyIds] : [lawId])).rows;
  if (!duties.length) return [];
  const ids = duties.map((d) => d.id);
  const units = (await db.query<any>(`SELECT u.*, c.name AS country_name FROM sd_units u LEFT JOIN countries c ON c.code = u.country WHERE u.duty_id = ANY($1::text[]) ORDER BY u.duty_id, (u.unit_code = 'self') DESC, u.unit_name`, [ids])).rows;
  const delivery = (await db.query<any>(`SELECT * FROM sd_delivery WHERE duty_id = ANY($1::text[]) ${pub ? `AND state = 'published'` : ''} ORDER BY duty_id, unit_code, period`, [ids])).rows;
  const places = await placesSearched(db, delivery.filter((x) => x.status === 'no_official_notice_found').map((x) => String(x.id)));
  const outdated = await possiblyOutdatedAfterDays(db);
  const versions = pub ? [] : (await db.query<any>(`SELECT v.id::text AS id, v.delivery_id::text AS delivery_id, v.version_no, v.change_kind, v.status, v.as_of::text AS as_of, v.state, v.run_id, v.created_at
      FROM sd_delivery_versions v JOIN sd_delivery x ON x.id = v.delivery_id WHERE x.duty_id = ANY($1::text[]) AND v.state = 'candidate' ORDER BY v.id`, [ids])).rows;
  const dutyVersions = pub ? [] : (await db.query<any>(`SELECT id::text AS id, duty_id, version_no, change_kind, change_reason, state, created_at FROM sd_duty_versions WHERE duty_id = ANY($1::text[]) AND state = 'candidate' ORDER BY id`, [ids])).rows;
  return duties.map((d) => {
    const us = units.filter((u) => u.duty_id === d.id).flatMap((u) => {
      const recs = delivery.filter((x) => x.duty_id === d.id && x.unit_code === u.unit_code);
      const base = { ...u, deadline_on: d.deadline_kind === 'none_stated' ? null : d.deadline_on };
      const lines = (recs.length ? recs : [null]).map((x) => {
        const line: any = deliveryOut(x, base, x ? places.get(String(x.id)) ?? [] : [], today, outdated);
        if (!pub) Object.assign(line, { state: x?.state ?? null, origin: x?.origin ?? null, approval_basis: x?.approval_basis ?? null, review_note: x?.review_note ?? null, version: x?.version ?? null,
          candidate_versions: x ? versions.filter((v) => v.delivery_id === String(x.id)) : [] });
        return line;
      });
      return lines;
    });
    const out: any = dutyOut(d, us);
    if (!pub) Object.assign(out, { state: d.state, review_note: d.review_note, recheck: d.recheck, recheck_reason: d.recheck_reason, quote_check: d.quote_check, approved_at: d.approved_at, created_by_kind: d.created_by_kind,
      addressee_entity_id: d.addressee_entity_id, deadline_anchor_version_id: d.deadline_anchor_version_id, deadline_offset: d.deadline_offset, deadline_anchor: d.deadline_anchor,
      deadline_on_basis: d.deadline_on_basis, candidate_versions: dutyVersions.filter((v) => v.duty_id === d.id) });
    return out;
  });
}

/** Counts of the public deadline rows by the groups of the deadlines page (method §7: units, never duties; not assessed apart). */
export function deadlineGroups(rows: { status: string; due_on: string | null }[], today: string, withinDays = 90) {
  const end = isoDay(new Date(Date.parse(today) + withinDays * 86_400_000));
  const g = { due_soon: 0, deadline_passed: 0, done: 0, not_assessed: 0 };
  for (const r of rows) {
    if (r.status === 'not_assessed') { g.not_assessed++; continue; }
    if (r.status === 'done' || r.status === 'done_after_deadline') { g.done++; continue; }
    if (deadlinePassed(r.due_on, today)) g.deadline_passed++;
    else if (r.status === 'not_yet_due' && r.due_on && comparePartialDates(r.due_on, end)! <= 0) g.due_soon++;
  }
  return g;
}

export class SdError extends Error {
  constructor(readonly code: string, message: string, readonly status = 400) { super(message); }
}
