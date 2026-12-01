// AI Law Provision Matrix — THE LEDGER of answers (S2; docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md §2.1–2.5).
// Package P1 (the stub of P0 filled). The signatures are the contract with store.ts (updateCell and decideCells write
// through publishVersion), the admin router (P4), the public router routes/law-provisions-history.ts
// (P3) and, through the public JSON types at the end of this file, the site components HistoryStrip.jsx and
// TextChanges.jsx (P5).
//
// What the database already keeps (migration 367; rely on it):
//   * lpm_cell_versions_guard — the kind fits (correction / codebook_change keep the text version; correction keeps the
//     codebook version; codebook_change changes it; text_change moves to a later text of the same law); a published row
//     never changes except superseded_at/superseded_by (once) and state → 'withdrawn' with its note; the AI-check account
//     approves a first_coding only, once per text version, while its first release is open, never a run item; the
//     monthly gate by run stamp (target 'law-text-versions');
//   * lpm_cv_correction_is_logged — a published correction has its corr_entries row (CLAUDE.md rule 7);
//   * lpm_cells_mirror (deferred, while lpm_settings.ledger_mirror is on) — a published cell points to a published ledger
//     row with the same content hash. P1 switches it on (UPDATE lpm_settings SET ledger_mirror = true) once store.ts
//     writes the ledger; the database refuses the switch while any published cell is unmirrored.
// publishVersion therefore writes, in ONE transaction: the ledger row → superseded_* of the previous row → (current
// text only) lpm_cells content + current_version_id → lpm_cell_history action 'version_published' → (correction) the
// corr_entries row first.
// Decision D5: approver names never leave the admin; the public types below carry basis and date only.
import type { Db } from '../../../db.js';
import { jobStamp } from '../../jobs/context.js';
import { gateVerdict } from '../../publishing/monthly-gate.js';
import { LpmError, cellProblems, cellTrail, syncCodebook, type Actor } from './store.js';
import { CURRENT_CODEBOOK, codebook, type CellValue } from './codebook.js';
import { setCurrentTextVersionTx, type Stage, type Standing, type StandingReason, type TextForm } from './text-versions.js';

export const CHANGE_KINDS = ['first_coding', 'text_change', 'correction', 'codebook_change'] as const;
export type ChangeKind = (typeof CHANGE_KINDS)[number];
export const VERSION_STATES = ['candidate', 'published', 'rejected', 'withdrawn'] as const;
export type VersionState = (typeof VERSION_STATES)[number];
export const APPROVAL_BASES = ['person_review', 'owner_decision_batch', 'first_release_ai_checked', 'migration_carry_over'] as const;
export type ApprovalBasis = (typeof APPROVAL_BASES)[number];
/** The classes of diffTextVersions (§2.4). Names of what differs; there is no class or label for direction. */
export const DIFF_CLASSES = ['answer_differs', 'recorded_values_differ', 'same_answer_other_words', 'unchanged', 'not_comparable'] as const;
export type DiffClass = (typeof DIFF_CLASSES)[number];

/** The content of one answer (the columns lpm_content_hash covers, plus the evidence stamp). */
export interface AnswerContent {
  value: CellValue; structured?: Record<string, unknown>; articles?: string | null; quote?: string | null; quote_language?: string | null; quote_translation?: string | null;
  source_url: string; note?: string | null; coded_on: string; coder: string; second_pass?: 'agree' | 'changed' | null;
  text_file_sha256?: string | null; quote_check?: 'pass' | 'fail' | 'not_checked'; retrieved_at?: string | null;
}
export interface ProposeVersionInput extends AnswerContent {
  law_id: string; provision_key: string; codebook_version: number; text_version_id: string;
  change_kind: ChangeKind;
  prev_version_id?: string | null;           // required for every kind but first_coding (the database refuses otherwise)
  carried_forward?: boolean;                 // text_change only, set by the importer's program check, never by hand
  change_reason?: string | null;             // required for correction and codebook_change
  run_id?: number | null; collector_job_id?: number | null;
}
export interface VersionRow extends ProposeVersionInput {
  id: string; version_no: number; cell_id: string | null; content_hash: string; state: VersionState;
  approval_basis: ApprovalBasis; approval_ref: string | null; approved_by_staff: string | null; approved_by_name: string | null; approved_at: string | null;
  review_note: string | null; published_at: string | null; superseded_at: string | null; superseded_by: string | null;
  correction_entry_id: string | null; reconstructed: boolean; created_at: string;
}
/** Public id of a ledger row: lpm:<law>/<provision>@<text-slug>#<version_no> (also the pid in aip_verdicts). */
export const versionPid = (v: { law_id: string; provision_key: string; text_version_id: string; version_no: number }) =>
  `lpm:${v.law_id}/${v.provision_key}@${v.text_version_id.slice(v.text_version_id.indexOf('@') + 1)}#${v.version_no}`;

const V_COLS = `v.id::text AS id, v.law_id, v.provision_key, v.codebook_version, v.text_version_id, v.cell_id::text AS cell_id, v.version_no, v.change_kind, v.prev_version_id::text AS prev_version_id,
  v.carried_forward, v.value, v.structured, v.articles, v.quote, v.quote_language, v.quote_translation, v.source_url, v.note, to_char(v.coded_on, 'YYYY-MM-DD') AS coded_on, v.coder, v.second_pass,
  v.content_hash, v.text_file_sha256, v.quote_check, v.retrieved_at, v.change_reason, v.correction_entry_id::text AS correction_entry_id, v.state, v.approval_basis, v.approval_ref,
  v.approved_by_staff::text AS approved_by_staff, v.approved_by_name, v.approved_at, v.review_note, v.published_at, v.superseded_at, v.superseded_by::text AS superseded_by, v.reconstructed,
  v.run_id::int AS run_id, v.collector_job_id::int AS collector_job_id, v.created_at`;
const ID = /^\d{1,18}$/;

async function versionRow(db: Pick<Db, 'query'>, id: string): Promise<VersionRow | null> {
  return ((await db.query<VersionRow>(`SELECT ${V_COLS} FROM lpm_cell_versions v WHERE v.id = $1::bigint`, [id])).rows[0] as VersionRow | undefined) ?? null;
}

/** Creates a CANDIDATE ledger row inside an open transaction (store.ts and the importer use it so). */
export async function proposeVersionTx(tx: Db, input: ProposeVersionInput, actor: Actor): Promise<VersionRow> {
  const i = input ?? ({} as ProposeVersionInput);
  if (!(CHANGE_KINDS as readonly string[]).includes(i.change_kind)) throw new LpmError('invalid', `change_kind is one of ${CHANGE_KINDS.join(', ')}.`);
  const cb = codebook(i.codebook_version);
  const p = cb?.provisions.find((x) => x.key === i.provision_key);
  if (!p) throw new LpmError('invalid', `Unknown question ${i.provision_key} in codebook version ${i.codebook_version}.`);
  const tv = (await tx.query<{ law_id: string; seq: number; is_current: boolean; source_url: string; cur_seq: number | null }>(`SELECT t.law_id, t.seq, t.is_current, t.source_url,
      (SELECT c.seq FROM lpm_text_versions c WHERE c.law_id = t.law_id AND c.is_current) AS cur_seq FROM lpm_text_versions t WHERE t.id = $1`, [i.text_version_id])).rows[0];
  if (!tv || tv.law_id !== i.law_id) throw new LpmError('invalid', `Text version ${i.text_version_id} is not a text of ${i.law_id}.`);
  const content = { value: i.value, structured: i.structured ?? {}, articles: i.articles ?? null, quote: i.quote ?? null, quote_language: i.quote ? (i.quote_language ?? null) : null, quote_translation: i.quote ? (i.quote_translation ?? null) : null,
    source_url: i.source_url || tv.source_url, coded_on: i.coded_on, coder: i.coder, note: i.note ?? null, second_pass: i.second_pass ?? null };
  const problems = cellProblems(content, p);
  if ((i.change_kind === 'correction' || i.change_kind === 'codebook_change') && !String(i.change_reason ?? '').trim()) problems.push('A correction and a redefined question need their reason.');
  if (problems.length) throw new LpmError('invalid', problems.join(' '));
  // The answer of the current text, or of a LATER text that will become current, belongs to the cell; an earlier text's does not.
  const cell = tv.is_current || tv.cur_seq == null || tv.seq > tv.cur_seq
    ? (await tx.query<{ id: string }>(`SELECT id::text AS id FROM lpm_cells WHERE law_id = $1 AND provision_key = $2`, [i.law_id, i.provision_key])).rows[0]?.id ?? null : null;
  const stamp = jobStamp();
  const r = await tx.query<{ id: string }>(`INSERT INTO lpm_cell_versions (law_id, provision_key, codebook_version, text_version_id, cell_id, change_kind, prev_version_id, carried_forward, value, structured, articles, quote,
      quote_language, quote_translation, source_url, note, coded_on, coder, second_pass, text_file_sha256, quote_check, retrieved_at, change_reason, state, run_id, collector_job_id, created_by_kind)
    VALUES ($1,$2,$3,$4,$5::bigint,$6,$7::bigint,$8,$9,$10::jsonb,$11,$12,$13,$14,$15,$16,$17::date,$18,$19,$20,$21,$22::timestamptz,$23,'candidate',$24,$25,$26) RETURNING id::text AS id`,
    [i.law_id, i.provision_key, i.codebook_version, i.text_version_id, cell, i.change_kind, i.prev_version_id ?? null, i.carried_forward === true, content.value, JSON.stringify(content.structured), content.articles,
      content.quote, content.quote_language, content.quote_translation, content.source_url, content.note, content.coded_on, content.coder, content.second_pass, i.text_file_sha256 ?? null,
      i.quote_check ?? 'not_checked', i.retrieved_at ?? null, i.change_reason?.trim() || null, i.run_id ?? stamp.runId, i.collector_job_id ?? stamp.jobId, actor.kind === 'person' ? 'person' : 'system']);
  return (await versionRow(tx, r.rows[0]!.id))!;
}

/** Creates a CANDIDATE ledger row. Nothing public changes. */
export async function proposeVersion(db: Db, input: ProposeVersionInput, actor: Actor): Promise<VersionRow> {
  return db.transaction((tx) => proposeVersionTx(tx, input, actor));
}

const CELL_FROM_VERSION = `value = v.value, structured = v.structured, articles = v.articles, quote = v.quote, quote_language = v.quote_language, quote_translation = v.quote_translation,
  source_url = v.source_url, note = v.note, coded_on = v.coded_on, coder = v.coder, second_pass = v.second_pass, codebook_version = v.codebook_version, state = 'published',
  approved_by_staff = v.approved_by_staff, approved_by_name = v.approved_by_name, approved_at = v.approved_at, approval_basis = v.approval_basis, approval_ref = v.approval_ref, review_note = v.review_note,
  current_version_id = v.id, text_version_id = v.text_version_id, retrieved_at = v.retrieved_at, text_file_sha256 = v.text_file_sha256, updated_at = now(),
  version = c.version + CASE WHEN lpm_content_hash(c.value, c.structured, c.articles, c.quote, c.quote_translation, c.note, c.source_url) = v.content_hash THEN 0 ELSE 1 END`;

export interface PublishOptions { basis?: ApprovalBasis; approvalRef?: string; correction?: { summary: string }; reviewNote?: string;
  /** store.decideCells writes its own trail line ('approved'); everything else gets 'version_published'. */
  trail?: boolean }

/** publishVersion inside an open transaction (store.ts calls it so, with the cell locked). */
export async function publishVersionsTx(tx: Db, ids: string[], actor: Actor, o: PublishOptions = {}): Promise<{ published: string[]; refused: { id: string; reason: string }[] }> {
  const ai = actor.kind === 'ai_check';
  if (!actor.staffId || (actor.kind !== 'person' && !ai)) throw new LpmError('person_required', 'A signed-in person (or the AI-check account, for a first release) approves an answer.', 403);
  const basis: ApprovalBasis = o.basis ?? (ai ? 'first_release_ai_checked' : 'person_review');
  if (ai && (basis !== 'first_release_ai_checked' || !o.approvalRef?.trim())) throw new LpmError('person_required', 'The AI-check account approves a first release only, naming the verdicts it rests on.', 403);
  if (!ai && basis !== 'person_review') throw new LpmError('invalid', 'A person approves on the basis person_review.');
  const published: string[] = [], refused: { id: string; reason: string }[] = [];
  const textChanges = new Set<string>();
  for (const id of [...new Set(ids.map(String))]) {
    if (!ID.test(id)) { refused.push({ id, reason: 'not an answer version' }); continue; }
    const v = (await tx.query<VersionRow & { is_current: boolean; cell_text: string | null }>(`SELECT ${V_COLS}, t.is_current, c.text_version_id AS cell_text FROM lpm_cell_versions v JOIN lpm_text_versions t ON t.id = v.text_version_id
        LEFT JOIN lpm_cells c ON c.id = v.cell_id WHERE v.id = $1::bigint FOR UPDATE OF v`, [id])).rows[0];
    if (!v) { refused.push({ id, reason: 'not found' }); continue; }
    if (v.state !== 'candidate') { refused.push({ id, reason: `it is ${v.state}` }); continue; }
    const gate = v.run_id != null ? await gateVerdict(tx, 'law-text-versions', id) : null;
    if (gate) { refused.push({ id, reason: 'run' in gate ? `it came in with monthly update ${gate.run}; it waits for the owner's approval of that update` : 'its run stamp is missing' }); continue; }
    let entry: string | null = null;
    if (v.change_kind === 'correction') {
      // content rule 7: a correction is public, in the corrections log, with its reason
      const summary = (o.correction?.summary ?? v.change_reason ?? '').trim();
      if (summary.length < 5) { refused.push({ id, reason: 'a correction needs its public summary (what was wrong and what changed)' }); continue; }
      const prev = v.prev_version_id ? await versionRow(tx, v.prev_version_id) : null;
      const fields = prev ? (['value', 'structured', 'articles', 'quote', 'quote_translation', 'note', 'source_url'] as const).filter((k) => JSON.stringify(prev[k] ?? null) !== JSON.stringify(v[k] ?? null)) : [];
      entry = (await tx.query<{ id: string }>(`INSERT INTO corr_entries (dataset, subject_type, subject_id, kind, entry_date, summary, fields, origin, state, created_by, published_by, published_at)
        VALUES ('law-provision-matrix', 'lpm_cell', $1, 'correction', current_date, $2, $3::text[], 'staff', 'published', $4, $4, now()) RETURNING id::text AS id`,
        [`${v.law_id}/${v.provision_key}`, summary.slice(0, 1000), fields, actor.name])).rows[0]!.id;
    }
    await tx.query(`UPDATE lpm_cell_versions SET state = 'published', approval_basis = $2, approval_ref = $3, approved_by_staff = $4::uuid, approved_by_name = $5, approved_at = now(), published_at = now(),
        review_note = coalesce(NULLIF($6, ''), review_note), correction_entry_id = coalesce($7::bigint, correction_entry_id) WHERE id = $1::bigint`,
      [id, basis, o.approvalRef?.trim() || null, actor.staffId, actor.name, o.reviewNote?.trim() ?? '', entry]);
    // the version it follows on the same text is no longer the current one
    if ((v.change_kind === 'correction' || v.change_kind === 'codebook_change') && v.prev_version_id)
      await tx.query(`UPDATE lpm_cell_versions SET superseded_at = now(), superseded_by = $1::bigint WHERE id = $2::bigint AND state = 'published' AND superseded_at IS NULL`, [id, v.prev_version_id]);
    if (v.is_current && v.cell_id) {
      if (v.change_kind === 'text_change' && v.prev_version_id)
        await tx.query(`UPDATE lpm_cell_versions SET superseded_at = now(), superseded_by = $1::bigint WHERE id = $2::bigint AND state = 'published' AND superseded_at IS NULL`, [id, v.prev_version_id]);
      await tx.query(`UPDATE lpm_cells c SET ${CELL_FROM_VERSION} FROM lpm_cell_versions v WHERE v.id = $1::bigint AND c.id = $2::bigint`, [id, v.cell_id]);
      if (o.trail !== false) await cellTrail(tx, v.cell_id, actor, 'version_published', [], `${v.change_kind}${v.change_reason ? `: ${v.change_reason}` : ''}`);
    } else if (v.change_kind === 'text_change' && v.cell_id) textChanges.add(v.text_version_id);
    await tx.query(`UPDATE lpm_text_versions SET state = 'published' WHERE id = $1 AND state <> 'published'`, [v.text_version_id]);
    published.push(id);
  }
  // The last answer of a text change approved: the new text becomes the law's current text (design §2.6 step 5). Not before
  // every published answer of the law has its answer on the new text, and no candidate of the new text waits.
  for (const tvId of textChanges) {
    const open = (await tx.query<{ n: number }>(`SELECT (SELECT count(*)::int FROM lpm_cell_versions WHERE text_version_id = $1 AND state = 'candidate')
        + (SELECT count(*)::int FROM lpm_cells c JOIN lpm_text_versions t ON t.id = $1 WHERE c.law_id = t.law_id AND c.state = 'published'
             AND NOT EXISTS (SELECT 1 FROM lpm_cell_versions v WHERE v.text_version_id = $1 AND v.provision_key = c.provision_key AND v.state = 'published')) AS n`, [tvId])).rows[0]!.n;
    if (open === 0) await setCurrentTextVersionTx(tx, tvId, actor);
  }
  return { published, refused };
}

/**
 * Approves and publishes candidate ledger rows (see the header for what one transaction writes). `basis` defaults to
 * 'person_review'; 'first_release_ai_checked' needs the AI-check actor and `approvalRef` (the verdicts). A correction
 * needs `correction` (the public corrections-log entry is created here).
 */
export async function publishVersion(db: Db, ids: string[], actor: Actor,
  o: { basis?: ApprovalBasis; approvalRef?: string; correction?: { summary: string }; reviewNote?: string } = {}): Promise<{ published: string[]; refused: { id: string; reason: string }[] }> {
  return db.transaction((tx) => publishVersionsTx(tx, ids, actor, o));
}

/** Rejects candidates (reason required) or withdraws published rows (reason required; the cell is then unpublished). */
export async function decideVersions(db: Db, ids: string[], decision: 'reject' | 'withdraw', actor: Actor, reason: string): Promise<{ done: string[]; refused: { id: string; reason: string }[] }> {
  if (actor.kind !== 'person' || !actor.staffId) throw new LpmError('person_required', 'Only a signed-in person may reject or withdraw an answer version.', 403);
  if (decision !== 'reject' && decision !== 'withdraw') throw new LpmError('invalid', 'decision is reject or withdraw.');
  const why = String(reason ?? '').trim();
  if (!why) throw new LpmError('reason_required', 'A reason is required.');
  return db.transaction(async (tx) => {
    const done: string[] = [], refused: { id: string; reason: string }[] = [];
    for (const id of [...new Set(ids.map(String))]) {
      if (!ID.test(id)) { refused.push({ id, reason: 'not an answer version' }); continue; }
      const v = (await tx.query<{ state: string; cell_id: string | null; current: boolean }>(`SELECT v.state, v.cell_id::text AS cell_id, (c.current_version_id = v.id) AS current FROM lpm_cell_versions v
          LEFT JOIN lpm_cells c ON c.id = v.cell_id WHERE v.id = $1::bigint FOR UPDATE OF v`, [id])).rows[0];
      const from = decision === 'reject' ? 'candidate' : 'published';
      if (!v || v.state !== from) { refused.push({ id, reason: v ? `it is ${v.state}` : 'not found' }); continue; }
      await tx.query(`UPDATE lpm_cell_versions SET state = $2, review_note = $3 WHERE id = $1::bigint`, [id, decision === 'reject' ? 'rejected' : 'withdrawn', why]);
      if (decision === 'withdraw' && v.current && v.cell_id) {
        await tx.query(`UPDATE lpm_cells SET state = 'unpublished', review_note = $2, updated_at = now() WHERE id = $1::bigint`, [v.cell_id, why]);
        await cellTrail(tx, v.cell_id, actor, 'unpublished', [], why);
      }
      done.push(id);
    }
    return { done, refused };
  });
}

/** Every version of one answer across text versions, oldest first (admin: all states; public: `publishedOnly`). */
export async function cellTimeline(db: Pick<Db, 'query'>, lawId: string, provisionKey: string, o: { publishedOnly?: boolean } = {}): Promise<(VersionRow & { text_seq: number })[]> {
  return (await db.query<any>(`SELECT ${V_COLS}, t.seq AS text_seq FROM lpm_cell_versions v JOIN lpm_text_versions t ON t.id = v.text_version_id
    WHERE v.law_id = $1 AND v.provision_key = $2 ${o.publishedOnly ? `AND v.state = 'published'` : ''} ORDER BY t.seq, v.version_no`, [lawId, provisionKey])).rows;
}

// ------------------------------------------------------------------ public shapes (D5: basis and date, never a name)

const day = (d: unknown) => (d == null ? null : d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10));
/** A text version as the public sees it. */
export function textVersionOut(t: any): TextVersionOut {
  return { id: t.id, slug: String(t.id).slice(String(t.id).indexOf('@') + 1), seq: t.seq, stage: t.stage, text_form: t.text_form ?? null, standing: t.standing, standing_reason: t.standing_reason ?? null,
    standing_quote: t.standing_quote ?? null, standing_url: t.standing_url ?? null, official_ref: t.official_ref ?? null, amending_act: t.amending_act ?? null,
    text_date: t.text_date ?? null, text_date_precision: t.text_date_precision ?? null, effective_from: t.effective_from ?? null, effective_from_precision: t.effective_from_precision ?? null,
    effective_to: t.effective_to ?? null, effective_to_precision: t.effective_to_precision ?? null, source_url: t.source_url, coded_on: day(t.coded_on), is_current: t.is_current === true };
}
/** One published answer version as the public sees it. */
export function historyOut(v: any, t: { id: string; stage: Stage; standing: Standing; text_date: string | null }): HistoryVersionOut {
  return { pid: versionPid(v), version_no: v.version_no, text_version: { id: t.id, stage: t.stage, standing: t.standing, text_date: t.text_date ?? null },
    change_kind: v.change_kind, carried_forward: v.carried_forward === true, change_reason: v.change_kind === 'correction' || v.change_kind === 'codebook_change' ? v.change_reason ?? null : null,
    value: v.value, structured: v.structured ?? {}, articles: v.articles ?? null, quote: v.quote ?? null, quote_language: v.quote_language ?? null, quote_translation: v.quote_translation ?? null,
    working_translation_not_official: !!v.quote_translation, source_url: v.source_url, coded_on: day(v.coded_on)!, codebook_version: v.codebook_version,
    approval_basis: v.approval_basis, approved_on: day(v.approved_at), published_on: day(v.published_at)!, superseded_on: day(v.superseded_at) };
}

const canon = (x: unknown): string => JSON.stringify(x ?? {}, (_k, y) => (y && typeof y === 'object' && !Array.isArray(y) ? Object.fromEntries(Object.entries(y).sort(([a], [b]) => a.localeCompare(b))) : y));
/** The class of one question between two answers (§2.4; no AI; names what differs, never a direction). */
export function diffClass(a: Pick<VersionRow, 'value' | 'structured' | 'articles' | 'quote' | 'content_hash'> | null, b: (Pick<VersionRow, 'value' | 'structured' | 'articles' | 'quote' | 'content_hash'> & { carried_forward?: boolean }) | null, sameDefinition = true): DiffClass {
  if (!a || !b || !sameDefinition) return 'not_comparable';
  if (b.carried_forward || a.content_hash === b.content_hash) return 'unchanged';
  if (a.value !== b.value) return 'answer_differs';
  if (canon(a.structured) !== canon(b.structured)) return 'recorded_values_differ';
  if ((a.articles ?? '') !== (b.articles ?? '') || (a.quote ?? '') !== (b.quote ?? '')) return 'same_answer_other_words';
  return 'unchanged';
}

/** "What changed in the text" between two text versions of a law (no AI; §2.4). Corrections are listed apart, never as a change. */
export async function diffTextVersions(db: Db, lawId: string, fromTextVersionId: string, toTextVersionId: string): Promise<LawChangesOut> {
  await syncCodebook(db);
  const tvs = (await db.query<any>(`SELECT * FROM lpm_text_versions WHERE law_id = $1 AND id = ANY($2::text[])`, [lawId, [fromTextVersionId, toTextVersionId]])).rows;
  const A = tvs.find((t) => t.id === fromTextVersionId), B = tvs.find((t) => t.id === toTextVersionId);
  if (!A || !B || A.id === B.id) throw new LpmError('not_found', 'Two different text versions of this law are needed.', 404);
  // the latest published answer of each question on each text (a correction of a text replaces its earlier reading there)
  const latest = async (tv: string) => new Map((await db.query<any>(`SELECT DISTINCT ON (v.provision_key) ${V_COLS} FROM lpm_cell_versions v WHERE v.text_version_id = $1 AND v.state = 'published'
      ORDER BY v.provision_key, v.version_no DESC`, [tv])).rows.map((r) => [r.provision_key as string, r]));
  const [ma, mb] = [await latest(A.id), await latest(B.id)];
  const defs = new Map((await db.query<{ codebook_version: number; key: string; d: string }>(`SELECT codebook_version, key, md5(question || '|' || definition) AS d FROM lpm_provisions`)).rows.map((r) => [`${r.codebook_version}/${r.key}`, r.d]));
  const corr = (await db.query<any>(`SELECT ${V_COLS} FROM lpm_cell_versions v WHERE v.law_id = $1 AND v.change_kind = 'correction' AND v.state = 'published' ORDER BY v.published_at`, [lawId])).rows;
  const tvOf = new Map((await db.query<any>(`SELECT id, stage, standing, text_date FROM lpm_text_versions WHERE law_id = $1`, [lawId])).rows.map((t) => [t.id as string, t]));
  const counts = Object.fromEntries(DIFF_CLASSES.map((c) => [c, 0])) as Record<DiffClass, number>;
  const labels = new Map(CURRENT_CODEBOOK.provisions.map((p) => [p.key, p.label]));
  const keys = [...CURRENT_CODEBOOK.provisions.map((p) => p.key), ...[...new Set([...ma.keys(), ...mb.keys()])].filter((k) => !labels.has(k)).sort()];
  const questions = keys.filter((k) => ma.has(k) || mb.has(k)).map((k) => {
    const a = ma.get(k) ?? null, b = mb.get(k) ?? null;
    const same = !a || !b || a.codebook_version === b.codebook_version || defs.get(`${a.codebook_version}/${k}`) === defs.get(`${b.codebook_version}/${k}`);
    const cls = diffClass(a, b, same);
    counts[cls]++;
    const fixes = corr.filter((c) => c.provision_key === k && (c.text_version_id === A.id || c.text_version_id === B.id));
    return { provision: k, label: labels.get(k) ?? k, class: cls, from: a ? historyOut(a, tvOf.get(A.id)) : null, to: b ? historyOut(b, tvOf.get(B.id)) : null, corrected_on: fixes.length ? day(fixes.at(-1).published_at) : null };
  });
  return { law: lawId, from: textVersionOut(A), to: textVersionOut(B), counts, questions, corrections: corr.map((c) => historyOut(c, tvOf.get(c.text_version_id))) };
}

/** The answers as aipolicy published them on `date` (axis 'answer_date'), or of the text in effect on `date` (axis 'text_date'). */
export async function asOf(db: Pick<Db, 'query'>, date: string, axis: 'answer_date' | 'text_date', f: { laws?: string[]; provisions?: string[] } = {}): Promise<VersionRow[]> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) throw new LpmError('invalid', 'as_of is a date YYYY-MM-DD.');
  const p: unknown[] = [date];
  let where = '';
  if (f.laws) { p.push(f.laws); where += ` AND v.law_id = ANY($${p.length}::text[])`; }
  if (f.provisions) { p.push(f.provisions); where += ` AND v.provision_key = ANY($${p.length}::text[])`; }
  if (axis === 'answer_date') {
    // what the matrix showed at the end of that day: answers of the law's text of the day (cell_id set), published by
    // then and not yet superseded; a withdrawn answer is left out (when it was withdrawn is not recorded)
    return (await db.query<VersionRow>(`SELECT DISTINCT ON (v.law_id, v.provision_key) ${V_COLS} FROM lpm_cell_versions v
      WHERE v.cell_id IS NOT NULL AND v.state = 'published' AND v.published_at < ($1::date + 1) AND (v.superseded_at IS NULL OR v.superseded_at >= ($1::date + 1)) ${where}
      ORDER BY v.law_id, v.provision_key, v.published_at DESC, v.id DESC`, p)).rows;
  }
  // the text in effect on that day (standing 'law' only), then its latest published answer
  return (await db.query<VersionRow>(`SELECT DISTINCT ON (v.law_id, v.provision_key) ${V_COLS} FROM lpm_cell_versions v JOIN lpm_text_versions t ON t.id = v.text_version_id
    WHERE v.state = 'published' AND t.standing = 'law' AND aip_partial_date_cmp(t.effective_from, $1) <= 0 AND (t.effective_to IS NULL OR aip_partial_date_cmp(t.effective_to, $1) >= 0) ${where}
    ORDER BY v.law_id, v.provision_key, t.seq DESC, v.version_no DESC`, p)).rows;
}

// ------------------------------------------------------------------ public JSON (routes/law-provisions-history.ts, P3 → site, P5)
// Every response also carries { wording: 'draft', notice: NOTICE (store.ts), note: 'aipolicy shows what each text says. It does not rate a change.' }.

/** GET /v1/law-provisions/laws/{id}/text-versions → { law, text_versions: TextVersionOut[], links: LawLinkOut[], … } */
export interface TextVersionOut {
  id: string; slug: string; seq: number; stage: Stage; text_form: TextForm | null; standing: Standing; standing_reason: StandingReason | null;
  standing_quote: string | null; standing_url: string | null; official_ref: string | null; amending_act: string | null;
  text_date: string | null; text_date_precision: 'year' | 'month' | 'day' | null;
  effective_from: string | null; effective_from_precision: 'year' | 'month' | 'day' | null; effective_to: string | null; effective_to_precision: 'year' | 'month' | 'day' | null;
  source_url: string; coded_on: string | null; is_current: boolean;
}
export interface LawLinkOut { from_law: string; to_law: string; relation: 'repealed_and_reenacted_by' | 'replaced_by' | 'followed_by_same_subject'; basis: 'stated_in_the_later_text' | 'stated_in_official_record' | 'aipolicy_grouping'; quote: string | null; source_url: string | null }
/** GET /laws/{id}/provisions/{key}/history → { law, provision, versions: HistoryVersionOut[] } (published only). */
export interface HistoryVersionOut {
  pid: string; version_no: number; text_version: { id: string; stage: Stage; standing: Standing; text_date: string | null };
  change_kind: ChangeKind; carried_forward: boolean; change_reason: string | null;   // change_reason public for corrections
  value: CellValue; structured: Record<string, unknown>; articles: string | null; quote: string | null; quote_language: string | null; quote_translation: string | null;
  working_translation_not_official: boolean; source_url: string; coded_on: string; codebook_version: number;
  approval_basis: ApprovalBasis; approved_on: string | null; published_on: string; superseded_on: string | null;   // D5: no approver name
}
/** GET /laws/{id}/changes?from=&to= */
export interface LawChangesOut {
  law: string; from: TextVersionOut; to: TextVersionOut;
  counts: Record<DiffClass, number>;
  questions: { provision: string; label: string; class: DiffClass; from: HistoryVersionOut | null; to: HistoryVersionOut | null; corrected_on: string | null }[];
  corrections: HistoryVersionOut[];        // corrections by aipolicy to this law, set apart (never in `questions` as a change)
}
/** GET /changes?since= → { since, changes: ChangeOut[] } (text_change and correction rows only). */
export interface ChangeOut extends HistoryVersionOut { law: string; law_title: string; provision: string }
/** The header of GET /history.csv (one row per published version; §2.10). */
export const HISTORY_CSV_COLUMNS = ['law', 'law_title', 'jurisdiction', 'scope_type', 'matrix_role', 'text_version', 'text_stage', 'text_form', 'text_standing', 'text_standing_reason',
  'text_official_ref', 'text_date', 'text_effective_from', 'text_effective_to', 'provision', 'provision_label', 'version_no', 'change_kind', 'carried_forward', 'value', 'articles', 'quote',
  'quote_language', 'working_translation_not_official', 'structured_values', 'coder_note', 'source_url', 'coded_on', 'codebook_version', 'approval_basis', 'approved_on', 'published_on',
  'superseded_on', 'is_current_answer', 'change_reason'] as const;
