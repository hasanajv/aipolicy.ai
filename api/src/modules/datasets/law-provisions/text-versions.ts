// AI Law Provision Matrix — the TEXT VERSIONS of a law (S2; docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md §2.2,
// §2.4). Package P1 (the stub of P0 filled). The signatures are the contract with the admin router
// (admin/law-provisions-versions.ts, P4), the importer (jobs/law-text-version-import.ts, P1), the text watch (signals.ts,
// P2) and the quote check (quote-check.ts, P1).
//
// What the database already keeps (migration 367; do not re-implement it here, rely on it and test through it):
//   * id `<law>@<slug>`, identity frozen; UNIQUE (law_id, seq); one current text per law (partial unique index);
//   * standing 'never_law' needs a reason in (vetoed, rejected, lapsed, withdrawn), 'enacted_never_applied' the reason
//     'repealed_before_application', and both the official words (standing_quote, standing_url, standing_retrieved_at);
//   * a text whose standing is not 'law' is never the current text of a law with matrix_role 'current';
//   * first_release_open closes once (decision D1: per text version) and is never reopened;
//   * no row of lpm_text_versions / lpm_text_files is ever deleted; every foreign key is ON DELETE RESTRICT.
// Dates are partial (YYYY, YYYY-MM, YYYY-MM-DD; domain aip_partial_date) and each has its aip_date_basis.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../../../db.js';
import { storageRoot } from '../../../core/storage.js';
import { LpmError, cellTrail, type Actor } from './store.js';

export const STAGES = ['draft', 'adopted', 'amended'] as const;
export const TEXT_FORMS = ['official_journal', 'session_law_or_chaptered', 'code_as_published', 'official_consolidation', 'bill_print', 'gazette'] as const;
export const STANDINGS = ['never_law', 'draft_of_adopted_law', 'pending_draft', 'law', 'enacted_never_applied'] as const;
export const STANDING_REASONS = ['vetoed', 'rejected', 'lapsed', 'withdrawn', 'repealed_before_application'] as const;
export type Stage = (typeof STAGES)[number];
export type TextForm = (typeof TEXT_FORMS)[number];
export type Standing = (typeof STANDINGS)[number];
export type StandingReason = (typeof STANDING_REASONS)[number];
/** The values of the enum aip_date_basis (migration 362, and 372: not_established). */
export type DateBasis = 'stated_in_document' | 'official_announcement' | 'publication_metadata' | 'page_modified' | 'repository_created' | 'file_name' | 'registry_entry' | 'person_entered' | 'not_established';

/** One text of one law, as registered (the columns of lpm_text_versions a person or the importer sets). */
export interface TextVersionInput {
  law_id: string;
  slug: string;                              // id becomes `${law_id}@${slug}`
  seq?: number;                              // default: after the law's last text (+10)
  stage: Stage;
  text_form: TextForm;
  standing?: Standing;                       // default 'law'
  standing_reason?: StandingReason | null;
  standing_quote?: string | null; standing_url?: string | null; standing_retrieved_at?: string | null;
  official_ref?: string | null;
  amending_act?: string | null;              // required when stage = 'amended'
  instrument_record_id?: string | null;      // the amending act's Law & Standards record (never a copy of its fields)
  text_date?: string | null; text_date_basis?: DateBasis | null;
  effective_from?: string | null; effective_from_basis?: DateBasis | null;
  effective_to?: string | null; effective_to_basis?: DateBasis | null;
  effective_quote?: string | null; effective_articles?: string | null;
  next_change_on?: string | null; next_change_on_basis?: DateBasis | null; next_change_note?: string | null; next_change_url?: string | null;
  language: string; language_note?: string | null;
  source_url: string; source_note?: string | null;
  text_style?: string | null;                // the article-cutting style of quote-check.ts (TextStyle)
  retrieved_at: string;
  amendment_check_on?: string | null; amendment_check_result?: 'complete' | 'not_completed' | null; amendment_check_note?: string | null;
  run_id?: number | null;                    // set when the monthly cycle registered it (a recode task of that run)
}
export interface TextVersionRow extends Required<Omit<TextVersionInput, 'slug' | 'seq'>> {
  id: string; seq: number; is_current: boolean; state: 'planned' | 'text_saved' | 'coded' | 'published' | 'withheld';
  first_release_open: boolean; first_release_closed_at: string | null;
  text_date_precision: 'year' | 'month' | 'day' | null; effective_from_precision: 'year' | 'month' | 'day' | null; effective_to_precision: 'year' | 'month' | 'day' | null;
  codebook_version: number | null; coded_on: string | null; created_at: string; updated_at: string;
}
/** A saved copy of a text version (lpm_text_files). `storage: 'repo'` = api/data/law-provisions/texts/<file_name>;
 *  `storage: 'evidence'` = the evidence storage of core/storage.ts, by sha256 (a monthly re-code cannot commit a file). */
export interface TextFile { id: string; text_version_id: string; file_name: string; sha256: string; bytes: number; storage: 'repo' | 'evidence'; source_url: string | null; retrieved_at: string; position: number }
/** A text file with its contents, as the quote check and the diff view read it. */
export interface ResolvedTextFile extends TextFile { text: string }

/** The folders that hold texts saved in the repository (`storage: 'repo'`): the matrix's texts, and the texts saved for
 *  back-coding (seed.json names the folder of each file; lpm_text_files keeps only the name, so both are searched). */
export const REPO_TEXT_DIRS = [fileURLToPath(new URL('../../../../data/law-provisions/texts/', import.meta.url)), fileURLToPath(new URL('../../../../data/law-provisions/text-versions/texts/', import.meta.url))];
const evidenceDir = () => path.join(storageRoot(), 'evidence');
const sha = (b: Buffer | string) => crypto.createHash('sha256').update(b).digest('hex');
const SLUG = /^[a-z0-9][a-z0-9.-]{1,59}$/;

const TV_COLS = `t.id, t.law_id, t.seq, t.stage, t.text_form, t.standing, t.standing_reason, t.standing_quote, t.standing_url, t.standing_retrieved_at, t.official_ref, t.amending_act,
  t.instrument_record_id::text AS instrument_record_id, t.text_date, t.text_date_precision, t.text_date_basis::text AS text_date_basis, t.effective_from, t.effective_from_precision,
  t.effective_from_basis::text AS effective_from_basis, t.effective_to, t.effective_to_precision, t.effective_to_basis::text AS effective_to_basis, t.effective_quote, t.effective_articles,
  t.next_change_on, t.next_change_on_basis::text AS next_change_on_basis, t.next_change_note, t.next_change_url, t.language, t.language_note, t.source_url, t.source_note, t.text_style,
  t.retrieved_at, to_char(t.amendment_check_on, 'YYYY-MM-DD') AS amendment_check_on, t.amendment_check_result, t.amendment_check_note, t.codebook_version, to_char(t.coded_on, 'YYYY-MM-DD') AS coded_on,
  t.is_current, t.state, t.first_release_open, t.first_release_closed_at, t.run_id, t.created_at, t.updated_at`;

/** One text version as stored (internal; the public route picks its own fields). */
export async function textVersion(db: Pick<Db, 'query'>, id: string): Promise<TextVersionRow | null> {
  return ((await db.query<TextVersionRow>(`SELECT ${TV_COLS} FROM lpm_text_versions t WHERE t.id = $1`, [id])).rows[0] as TextVersionRow | undefined) ?? null;
}
/** The current text version of a law, or null (a law loaded before the data move of migration 368). */
export async function currentTextVersion(db: Pick<Db, 'query'>, lawId: string): Promise<TextVersionRow | null> {
  return ((await db.query<TextVersionRow>(`SELECT ${TV_COLS} FROM lpm_text_versions t WHERE t.law_id = $1 AND t.is_current`, [lawId])).rows[0] as TextVersionRow | undefined) ?? null;
}

/** Registers a text version (state 'planned', not current). Refuses what the schema refuses, with the database's message. */
export async function registerTextVersion(db: Db, input: TextVersionInput, actor: Actor): Promise<TextVersionRow> {
  if (actor.kind === 'ai_check') throw new LpmError('person_required', 'The AI-check account registers no text version.', 403);
  const i = input ?? ({} as TextVersionInput);
  if (!i.law_id || !SLUG.test(String(i.slug ?? ''))) throw new LpmError('invalid', 'A text version needs its law and a slug of lower-case letters, digits, dots and hyphens (e.g. 2026-07-27-consolidated).');
  if (!i.source_url || !/^https:\/\//.test(i.source_url)) throw new LpmError('invalid', 'The official address of the text (https) is required.');
  if (!i.retrieved_at) throw new LpmError('invalid', 'The date the text was read (retrieved_at) is required.');
  const law = (await db.query<{ id: string }>(`SELECT id FROM lpm_laws WHERE id = $1`, [i.law_id])).rows[0];
  if (!law) throw new LpmError('not_found', 'No such law in the matrix.', 404);
  const id = `${i.law_id}@${i.slug}`;
  const basis = (d: unknown, b: unknown) => (d ? (b ?? 'person_entered') : null);
  await db.query(`INSERT INTO lpm_text_versions (id, law_id, seq, stage, text_form, standing, standing_reason, standing_quote, standing_url, standing_retrieved_at, official_ref, amending_act, instrument_record_id,
      text_date, text_date_basis, effective_from, effective_from_basis, effective_to, effective_to_basis, effective_quote, effective_articles, next_change_on, next_change_on_basis, next_change_note, next_change_url,
      language, language_note, source_url, source_note, text_style, retrieved_at, amendment_check_on, amendment_check_on_basis, amendment_check_result, amendment_check_note, state, run_id, created_by_kind)
    VALUES ($1,$2, coalesce($3::int, (SELECT coalesce(max(seq), 0) + 10 FROM lpm_text_versions WHERE law_id = $2)), $4,$5, coalesce($6,'law'),$7,$8,$9,$10,$11,$12,$13::uuid,
      $14,$15::aip_date_basis,$16,$17::aip_date_basis,$18,$19::aip_date_basis,$20,$21,$22,$23::aip_date_basis,$24,$25,$26,$27,$28,$29,$30,$31::timestamptz,$32::date,
      CASE WHEN $32::date IS NULL THEN NULL ELSE 'person_entered'::aip_date_basis END,$33,$34,'planned',$35,$36)`,
    [id, i.law_id, i.seq ?? null, i.stage, i.text_form, i.standing ?? null, i.standing_reason ?? null, i.standing_quote ?? null, i.standing_url ?? null, i.standing_retrieved_at ?? null, i.official_ref ?? null,
      i.amending_act ?? null, i.instrument_record_id ?? null, i.text_date ?? null, basis(i.text_date, i.text_date_basis), i.effective_from ?? null, basis(i.effective_from, i.effective_from_basis),
      i.effective_to ?? null, basis(i.effective_to, i.effective_to_basis), i.effective_quote ?? null, i.effective_articles ?? null, i.next_change_on ?? null, basis(i.next_change_on, i.next_change_on_basis),
      i.next_change_note ?? null, i.next_change_url ?? null, i.language, i.language_note ?? null, i.source_url, i.source_note ?? null, i.text_style ?? null, i.retrieved_at,
      i.amendment_check_on ?? null, i.amendment_check_result ?? null, i.amendment_check_note ?? null, i.run_id ?? null, actor.kind === 'person' ? 'person' : 'system']);
  return (await textVersion(db, id))!;
}

/** Saves a text file of a text version (repository file or evidence storage) and records its sha256 (state → 'text_saved'). */
export async function addTextFile(db: Db, textVersionId: string, file: { file_name: string; contents: Buffer | string; storage: 'repo' | 'evidence'; source_url?: string | null; retrieved_at: string }, actor: Actor): Promise<TextFile> {
  if (actor.kind === 'ai_check') throw new LpmError('person_required', 'The AI-check account saves no text.', 403);
  const tv = await textVersion(db, textVersionId);
  if (!tv) throw new LpmError('not_found', 'No such text version.', 404);
  const name = path.basename(String(file?.file_name ?? ''));
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.txt$/.test(name)) throw new LpmError('invalid', 'A saved text is a .txt file with a plain name (letters, digits, dots, hyphens).');
  const buf = Buffer.isBuffer(file.contents) ? file.contents : Buffer.from(String(file.contents ?? ''), 'utf8');
  if (!buf.length) throw new LpmError('invalid', 'The saved text is empty.');
  const h = sha(buf);
  if (file.storage === 'repo') {
    // A file in the repository is committed by a person; here it is only recorded, and it must be exactly that file.
    const found = REPO_TEXT_DIRS.map((d) => path.join(d, name)).find((f) => fs.existsSync(f));
    if (!found || sha(fs.readFileSync(found)) !== h) throw new LpmError('invalid', `The repository holds no saved text ${name} with this content (a monthly re-code stores its text in the evidence storage).`);
  } else if (file.storage === 'evidence') {
    fs.mkdirSync(evidenceDir(), { recursive: true });
    const f = path.join(evidenceDir(), `${h}.txt`);
    if (!fs.existsSync(f)) fs.writeFileSync(f, buf);
  } else throw new LpmError('invalid', 'storage is repo or evidence.');
  return db.transaction(async (tx) => {
    const position = (await tx.query<{ n: number }>(`SELECT count(*)::int AS n FROM lpm_text_files WHERE text_version_id = $1`, [textVersionId])).rows[0]!.n;
    await tx.query(`INSERT INTO lpm_text_files (text_version_id, file_name, sha256, bytes, storage, source_url, retrieved_at, position) VALUES ($1,$2,$3,$4,$5,$6,$7::timestamptz,$8) ON CONFLICT (text_version_id, sha256) DO NOTHING`,
      [textVersionId, name, h, buf.length, file.storage, file.source_url ?? null, file.retrieved_at, position]);
    await tx.query(`UPDATE lpm_text_versions SET state = 'text_saved' WHERE id = $1 AND state = 'planned'`, [textVersionId]);
    return (await tx.query<TextFile>(`SELECT id::text AS id, text_version_id, file_name, sha256, bytes, storage, source_url, retrieved_at, position FROM lpm_text_files WHERE text_version_id = $1 AND sha256 = $2`, [textVersionId, h])).rows[0]!;
  });
}

/** Moves the answers of a text change onto the new text, inside an open transaction (see setCurrentTextVersion). */
export async function setCurrentTextVersionTx(tx: Db, textVersionId: string, actor: Actor): Promise<{ cells: number }> {
  const tv = (await tx.query<{ id: string; law_id: string; seq: number; is_current: boolean; standing: string }>(`SELECT id, law_id, seq, is_current, standing FROM lpm_text_versions WHERE id = $1 FOR UPDATE`, [textVersionId])).rows[0];
  if (!tv) throw new LpmError('not_found', 'No such text version.', 404);
  if (tv.is_current) return { cells: 0 };
  const old = (await tx.query<{ id: string; seq: number }>(`SELECT id, seq FROM lpm_text_versions WHERE law_id = $1 AND is_current FOR UPDATE`, [tv.law_id])).rows[0];
  if (old && old.seq > tv.seq) throw new LpmError('invalid', 'An earlier text never becomes the current text again (a correction of the current text is made on that text).');
  if (old) await tx.query(`UPDATE lpm_text_versions SET is_current = false WHERE id = $1`, [old.id]);
  await tx.query(`UPDATE lpm_text_versions SET is_current = true WHERE id = $1`, [tv.id]);
  // lpm_cells mirrors the latest published answer of the new text, question by question
  const rows = (await tx.query<{ id: string; cell_id: string | null; provision_key: string }>(`SELECT DISTINCT ON (v.provision_key) v.id::text AS id, v.cell_id::text AS cell_id, v.provision_key
      FROM lpm_cell_versions v WHERE v.text_version_id = $1 AND v.state = 'published' ORDER BY v.provision_key, v.version_no DESC`, [tv.id])).rows;
  let n = 0;
  for (const r of rows) {
    if (!r.cell_id) continue;
    await tx.query(`UPDATE lpm_cells c SET value = v.value, structured = v.structured, articles = v.articles, quote = v.quote, quote_language = v.quote_language, quote_translation = v.quote_translation,
        source_url = v.source_url, note = v.note, coded_on = v.coded_on, coder = v.coder, second_pass = v.second_pass, codebook_version = v.codebook_version, state = 'published',
        approved_by_staff = v.approved_by_staff, approved_by_name = v.approved_by_name, approved_at = v.approved_at, approval_basis = v.approval_basis, approval_ref = v.approval_ref,
        current_version_id = v.id, text_version_id = v.text_version_id, retrieved_at = v.retrieved_at, text_file_sha256 = v.text_file_sha256,
        recheck = false, recheck_reason = NULL, recheck_at = NULL, version = c.version + 1, updated_at = now()
      FROM lpm_cell_versions v WHERE v.id = $1::bigint AND c.id = $2::bigint`, [r.id, r.cell_id]);
    await cellTrail(tx, r.cell_id, actor, 'version_published', [], `New text: ${tv.id}`);
    // the answer of the old text is no longer the current one
    await tx.query(`UPDATE lpm_cell_versions o SET superseded_at = now(), superseded_by = $1::bigint WHERE o.law_id = $2 AND o.provision_key = $3 AND o.state IN ('published') AND o.superseded_at IS NULL
        AND o.text_version_id <> $4 AND o.cell_id IS NOT NULL`, [r.id, tv.law_id, r.provision_key, tv.id]);
    n++;
  }
  await tx.query(`UPDATE lpm_cells SET text_version_id = $2 WHERE law_id = $1 AND text_version_id IS DISTINCT FROM $2 AND state <> 'published'`, [tv.law_id, tv.id]);
  // the law's recorded text reaches the re-check flags: a law with none left takes the record's fields as its baseline
  await tx.query(`UPDATE lpm_laws l SET recheck_reason = NULL, recheck_at = NULL, updated_at = now() WHERE l.id = $1 AND NOT EXISTS (SELECT 1 FROM lpm_cells c WHERE c.law_id = l.id AND c.recheck)`, [tv.law_id]);
  return { cells: n };
}

/**
 * Makes a text version the current text of its law, in ONE transaction: the old current loses is_current, lpm_cells of
 * the law point to the new text (text_version_id) as their answers are published through versions.ts. Called by
 * versions.publishVersion when the last answer of a text change is approved (design §2.6 step 5), never on its own by a route.
 */
export async function setCurrentTextVersion(db: Db, textVersionId: string, actor: Actor): Promise<void> {
  await db.transaction((tx) => setCurrentTextVersionTx(tx, textVersionId, actor));
}

/** The saved texts of a text version with their contents (the one resolver over `repo` and `evidence`; used by quote-check.ts). */
export async function textFiles(db: Pick<Db, 'query'>, textVersionId: string): Promise<ResolvedTextFile[]> {
  const rows = (await db.query<TextFile>(`SELECT id::text AS id, text_version_id, file_name, sha256, bytes, storage, source_url, retrieved_at, position FROM lpm_text_files WHERE text_version_id = $1 ORDER BY position, id`, [textVersionId])).rows;
  return rows.map((f) => {
    const candidates = f.storage === 'evidence' ? [path.join(evidenceDir(), `${f.sha256}.txt`)] : REPO_TEXT_DIRS.map((d) => path.join(d, f.file_name));
    for (const c of candidates) {
      if (!fs.existsSync(c)) continue;
      const b = fs.readFileSync(c);
      // the file must be the one the row names: a changed file is not the evidence any more
      if (sha(b) === f.sha256) return { ...f, text: b.toString('utf8') };
    }
    throw new LpmError('text_missing', `The saved text ${f.file_name} of ${textVersionId} (sha256 ${f.sha256.slice(0, 12)}…) is not in the ${f.storage === 'evidence' ? 'evidence storage' : 'repository'} with that content.`, 409);
  });
}

/** Closes the first release of a text version (decision D1), once. The database refuses a reopening. */
export async function closeFirstRelease(db: Pick<Db, 'query'>, textVersionId: string, by: string): Promise<void> {
  const r = await db.query(`UPDATE lpm_text_versions SET first_release_open = false, first_release_closed_at = now(), first_release_closed_by = $2 WHERE id = $1 AND first_release_open RETURNING id`, [textVersionId, by]);
  if (!r.rows.length && !(await db.query(`SELECT 1 FROM lpm_text_versions WHERE id = $1`, [textVersionId])).rows.length) throw new LpmError('not_found', 'No such text version.', 404);
}

/** A law's text versions in `seq` order (admin and public; the public route filters what it may show). */
export async function lawTextVersions(db: Pick<Db, 'query'>, lawId: string): Promise<TextVersionRow[]> {
  return (await db.query<TextVersionRow>(`SELECT ${TV_COLS} FROM lpm_text_versions t WHERE t.law_id = $1 ORDER BY t.seq`, [lawId])).rows;
}

/**
 * A law added to the matrix after the data move (store.importRelease, while the ledger is in use) starts with the same
 * default text version the move gives a law missing from its seed: "<law>@as-coded", stage adopted, text form not
 * recorded, amendment check not completed, and an open review task with its signal. Nothing is guessed; a person
 * completes the row. Idempotent.
 */
export async function ensureDefaultTextVersionTx(tx: Db, lawId: string, by: string): Promise<string> {
  const have = (await tx.query<{ id: string }>(`SELECT id FROM lpm_text_versions WHERE law_id = $1 AND is_current`, [lawId])).rows[0];
  if (have) return have.id;
  const tv = `${lawId}@as-coded`;
  await tx.query(`INSERT INTO lpm_text_versions (id, law_id, seq, stage, text_form, standing, language, language_note, source_url, source_note, text_style, retrieved_at, retrieved_at_estimated,
      amendment_check_result, amendment_check_note, codebook_version, coded_on, coded_on_basis, coder, is_current, state, first_release_open)
    SELECT $2, l.id, coalesce((SELECT max(seq) FROM lpm_text_versions WHERE law_id = l.id), 0) + 10, 'adopted', NULL, 'law', l.language, l.language_note, l.source_url, l.source_note, l.text_style, l.coded_on::timestamptz, true,
      'not_completed', 'Registered when the law was imported: stage, text form, official reference and dates are to be completed by a person. Text as described when coded: ' || l.text_version,
      l.codebook_version, l.coded_on, 'person_entered', l.coder, true, 'coded', l.first_release_open FROM lpm_laws l WHERE l.id = $1
    ON CONFLICT (id) DO NOTHING`, [lawId, tv]);
  const task = (await tx.query<{ id: string }>(`INSERT INTO lpm_recode_tasks (law_id, from_text_version_id, status) VALUES ($1, $2, 'open') ON CONFLICT DO NOTHING RETURNING id::text AS id`, [lawId, tv])).rows[0]?.id ?? null;
  await tx.query(`INSERT INTO lpm_text_signals (law_id, text_version_id, kind, detail, evidence, task_id) VALUES ($1, $2, 'manual', $3, $4::jsonb, $5::bigint)`,
    [lawId, tv, 'The law was added to the matrix without a text-version entry: its text version needs a person (stage, text form, official reference, dates, amendment check).', JSON.stringify({ by }), task]);
  await tx.query(`UPDATE lpm_cells SET text_version_id = $2 WHERE law_id = $1 AND text_version_id IS NULL`, [lawId, tv]);
  return tv;
}
