// Changes over time (S2), package P0: the schema of migrations 367 and 368 (docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md
// §2.2–2.3). Both engines. The store tests of package P1 (law-text-versions, law-cell-versions, law-versions-backfill,
// law-versions-gate) build on these rules; here only what the DATABASE keeps:
//   * text versions: one current text per law; "never law" needs its reason and the official words, and can never be the
//     current text of a law counted in the matrix; the first release of a text version closes once; no delete;
//   * the ledger: the kind of a change fits (a correction keeps the text version, a text change moves to a later one); a
//     published row never changes; the AI-check account approves a first coding only, once per text version, never a
//     run item; a run-stamped version waits for the owner's approval of the run; a published correction is logged;
//   * the mirror: it can be switched on only when it holds; then a writer that skips the ledger fails at commit;
//   * the data move: text versions from a seed read at release time, one ledger row per published state, backups in
//     `archive`, the equality check, idempotent.
import crypto from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { CURRENT_CODEBOOK } from '../src/modules/datasets/law-provisions/codebook.js';
import { decideCells, importRelease, updateCell, type Release } from '../src/modules/datasets/law-provisions/store.js';
import { aiCheckAccount } from '../src/modules/verification/ai-check-account.js';
import { backfillTextVersions, readTextVersionSeed, TextVersionSeedError } from '../src/jobs/law-text-versions-backfill.js';
import { GATE_TABLES, PUBLISH_PATHS, gateVerdict } from '../src/modules/publishing/monthly-gate.js';
import { runItems } from '../src/jobs/monthly-update-approve.js';

type Ctx = Awaited<ReturnType<typeof setup>>;
const q = (ctx: Ctx, sql: string, p: unknown[] = []) => ctx.db.query<any>(sql, p);
const hex = () => crypto.randomBytes(4).toString('hex');
const KEYS = CURRENT_CODEBOOK.provisions.map((p) => p.key);
const P1 = KEYS[0]!, P2 = KEYS[1]!;

async function person(ctx: Ctx) {
  const id = (await q(ctx, `INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,'Test Reviewer','super_admin','x',false) RETURNING id`, [`r-${hex()}@staff.test`])).rows[0].id as string;
  return { kind: 'person' as const, name: 'Test Reviewer', staffId: id };
}
async function run(ctx: Ctx) {
  return (await q(ctx, `INSERT INTO mu_runs (status, requested_by, requested_at, started_at, finished_at, ai_paused) VALUES ('completed','Test', now(), now(), now(), true) RETURNING id::int AS id`)).rows[0].id as number;
}
/** A coded law with every answer "absent" (candidates). */
async function law(ctx: Ctx, key = `test-act-${hex()}`) {
  const rec = (await q(ctx, `INSERT INTO intel_records (kind, subtype, country, title, status, binding, state, published_at, in_force_on, official_url)
    VALUES ('legal','law','NL',$1,'in_force',true,'published', now(), '2026-01-01', 'https://law.example.org/act') RETURNING id`, [`Test Act ${key}`])).rows[0].id as string;
  const rel: Release = { release: 'test', codebook_version: CURRENT_CODEBOOK.version, coded_on: '2026-12-01', coder: 'Test coder',
    laws: [{ law: { key, record_id: rec, short: 'Test Act', jurisdiction: 'Netherlands', text_version: 'As enacted', language: 'en', source_url: 'https://law.example.org/act' },
      cells: KEYS.map((k) => ({ provision: k, value: 'absent' as const, note: 'Not found in the text.' })) }] };
  expect((await importRelease(ctx.db, rel)).cells_added).toBe(KEYS.length);
  return key;
}
const TV = { stage: 'adopted', text_form: 'official_journal', standing: 'law', language: 'en', source_url: 'https://law.example.org/act' };
async function textVersion(ctx: Ctx, lawId: string, slug: string, seq: number, o: Record<string, unknown> = {}) {
  const v = { ...TV, ...o } as Record<string, unknown>;
  const id = `${lawId}@${slug}`;
  await q(ctx, `INSERT INTO lpm_text_versions (id, law_id, seq, stage, text_form, standing, standing_reason, standing_quote, standing_url, standing_retrieved_at, amending_act, text_date, text_date_basis, language, source_url, retrieved_at, is_current)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15, now(), $16)`,
    [id, lawId, seq, v.stage, v.text_form, v.standing, v.standing_reason ?? null, v.standing_quote ?? null, v.standing_url ?? null, v.standing_reason ? new Date().toISOString() : null, v.amending_act ?? null,
      v.text_date ?? null, v.text_date ? (v.text_date_basis ?? 'stated_in_document') : null, v.language, v.source_url, v.is_current ?? false]);
  return id;
}
const VETO = { standing: 'never_law', standing_reason: 'vetoed', standing_quote: 'I am returning the bill without my signature.', standing_url: 'https://gov.example.org/veto', stage: 'draft', text_form: 'bill_print' };
/** A ledger row (candidate unless told otherwise). */
async function version(ctx: Ctx, lawId: string, tv: string, o: Record<string, unknown> = {}) {
  const v = { provision_key: P1, change_kind: 'first_coding', value: 'absent', note: 'Not found in the text.', state: 'candidate', codebook_version: CURRENT_CODEBOOK.version, ...o } as Record<string, any>;
  return (await q(ctx, `INSERT INTO lpm_cell_versions (law_id, provision_key, codebook_version, text_version_id, cell_id, change_kind, prev_version_id, carried_forward, value, articles, quote, source_url, note, coded_on, coder, change_reason,
      correction_entry_id, state, approval_basis, approval_ref, approved_by_staff, approved_by_name, approved_at, review_note, run_id)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'https://law.example.org/act',$12,'2026-12-01','Test coder',$13,$14,$15,$16,$17,$18,$19,$20,$21,$22) RETURNING id::int AS id`,
    [lawId, v.provision_key, v.codebook_version, tv, v.cell_id ?? null, v.change_kind, v.prev_version_id ?? null, v.carried_forward ?? false, v.value, v.articles ?? null, v.quote ?? null, v.note, v.change_reason ?? null,
      v.correction_entry_id ?? null, v.state, v.approval_basis ?? 'person_review', v.approval_ref ?? null, v.approved_by_staff ?? null, v.approved_by_staff ? 'Approver' : null, v.approved_by_staff ? new Date().toISOString() : null,
      v.review_note ?? null, v.run_id ?? null])).rows[0].id as number;
}
const publishedBy = (staffId: string, o: Record<string, unknown> = {}) => ({ state: 'published', approved_by_staff: staffId, ...o });
async function corrEntry(ctx: Ctx, subject: string) {
  return (await q(ctx, `INSERT INTO corr_entries (dataset, subject_type, subject_id, kind, entry_date, summary, created_by) VALUES ('law-provision-matrix','lpm_cell',$1,'correction', current_date, 'The answer was corrected after a second reading.', 'Test Reviewer') RETURNING id::int AS id`, [subject])).rows[0].id as number;
}

describe('S2 text versions (migration 367)', () => {
  it('keeps one current text per law, partial dates with a generated precision, and the identity of a text version', async () => {
    const ctx = await setup();
    const l = await law(ctx);
    const a = await textVersion(ctx, l, '2024-oj', 10, { is_current: true, text_date: '2024-07' });
    expect((await q(ctx, `SELECT text_date, text_date_precision, text_date_basis::text AS basis, first_release_open, state FROM lpm_text_versions WHERE id = $1`, [a])).rows[0])
      .toEqual({ text_date: '2024-07', text_date_precision: 'month', basis: 'stated_in_document', first_release_open: true, state: 'planned' });
    await expect(textVersion(ctx, l, '2026-consolidated', 20, { is_current: true, stage: 'amended', amending_act: 'Regulation 2026/1' })).rejects.toThrow(/lpm_text_versions_one_current/);
    const b = await textVersion(ctx, l, '2026-consolidated', 20, { stage: 'amended', amending_act: 'Regulation 2026/1' });
    await expect(textVersion(ctx, l, 'again', 20)).rejects.toThrow(/lpm_text_versions_law_id_seq_key/);
    await expect(textVersion(ctx, l, 'no-act', 30, { stage: 'amended' })).rejects.toThrow(/lpm_text_versions_amended_names_the_act/);
    await expect(q(ctx, `UPDATE lpm_text_versions SET text_date = '2026-13-01' WHERE id = $1`, [b])).rejects.toThrow(/aip_partial_date/);
    await expect(q(ctx, `UPDATE lpm_text_versions SET effective_from = '2026-08-02' WHERE id = $1`, [b])).rejects.toThrow(/lpm_text_versions_date_bases/);
    await expect(q(ctx, `INSERT INTO lpm_text_versions (id, law_id, seq, stage, standing, language, source_url, retrieved_at) VALUES ('another-law@x', $1, 40, 'adopted', 'law', 'en', 'https://law.example.org/act', now())`, [l])).rejects.toThrow(/lpm_text_versions_id_names_the_law/);
    await expect(q(ctx, `UPDATE lpm_text_versions SET id = $2 WHERE id = $1`, [b, `${l}@renamed`])).rejects.toThrow(/text_version_identity/);
    // the current text moves in one transaction: the old one first
    await ctx.db.transaction(async (tx) => {
      await tx.query(`UPDATE lpm_text_versions SET is_current = false WHERE id = $1`, [a]);
      await tx.query(`UPDATE lpm_text_versions SET is_current = true WHERE id = $1`, [b]);
    });
    expect((await q(ctx, `SELECT text_version_id, standing, is_current FROM lpm_text_validity WHERE law_id = $1 ORDER BY seq`, [l])).rows).toEqual([
      { text_version_id: a, standing: 'law', is_current: false }, { text_version_id: b, standing: 'law', is_current: true }]);
    // no row is ever deleted
    await expect(q(ctx, `DELETE FROM lpm_text_versions WHERE id = $1`, [a])).rejects.toThrow(/no_delete/);
  });

  it('"never law" needs its reason and the official words, and is never the current text of a law counted in the matrix', async () => {
    const ctx = await setup();
    const l = await law(ctx);
    await expect(textVersion(ctx, l, 'vetoed', 10, { standing: 'never_law', stage: 'draft', text_form: 'bill_print' })).rejects.toThrow(/lpm_text_versions_standing_reason_fits/);
    await expect(textVersion(ctx, l, 'vetoed', 10, { ...VETO, standing_quote: null })).rejects.toThrow(/lpm_text_versions_standing_sourced/);
    await expect(textVersion(ctx, l, 'vetoed', 10, { ...VETO, standing_reason: 'repealed_before_application' })).rejects.toThrow(/lpm_text_versions_standing_reason_fits/);
    await expect(textVersion(ctx, l, 'reason-on-a-law', 10, { standing_reason: 'vetoed', standing_quote: 'x', standing_url: 'https://gov.example.org/v' })).rejects.toThrow(/lpm_text_versions_standing_reason_fits/);
    // a counted law: the vetoed text may be stored, never as the current text
    await expect(textVersion(ctx, l, 'vetoed', 10, { ...VETO, is_current: true })).rejects.toThrow(/never_law_not_current/);
    const veto = await textVersion(ctx, l, 'vetoed', 10, VETO);
    await expect(q(ctx, `UPDATE lpm_text_versions SET is_current = true WHERE id = $1`, [veto])).rejects.toThrow(/never_law_not_current/);
    // a law coded for history only may have it as its current text; it then cannot be counted in the matrix
    await q(ctx, `UPDATE lpm_laws SET matrix_role = 'history_only' WHERE id = $1`, [l]);
    await q(ctx, `UPDATE lpm_text_versions SET is_current = true WHERE id = $1`, [veto]);
    await expect(q(ctx, `UPDATE lpm_laws SET matrix_role = 'current' WHERE id = $1`, [l])).rejects.toThrow(/never_law_not_current/);
    await expect(q(ctx, `UPDATE lpm_laws SET matrix_role = 'archived' WHERE id = $1`, [l])).rejects.toThrow(/lpm_laws_matrix_role_check/);
  });

  it('closes the first release of a text version once (decision D1)', async () => {
    const ctx = await setup();
    const l = await law(ctx);
    const tv = await textVersion(ctx, l, 'as-enacted', 10, { is_current: true });
    await q(ctx, `UPDATE lpm_text_versions SET first_release_open = false, first_release_closed_by = 'test' WHERE id = $1`, [tv]);
    expect((await q(ctx, `SELECT first_release_closed_at IS NOT NULL AS at, first_release_closed_by AS by FROM lpm_text_versions WHERE id = $1`, [tv])).rows[0]).toEqual({ at: true, by: 'test' });
    await expect(q(ctx, `UPDATE lpm_text_versions SET first_release_open = true WHERE id = $1`, [tv])).rejects.toThrow(/first_release_closed/);
  });
});

describe('S2 ledger of answers (migration 367)', () => {
  it('refuses a kind that does not fit: a correction keeps the text version, a text change moves to a later text', async () => {
    const ctx = await setup();
    const l = await law(ctx), who = await person(ctx);
    const t1 = await textVersion(ctx, l, 'as-enacted', 10), t2 = await textVersion(ctx, l, 'amended', 20, { stage: 'amended', amending_act: 'Amending Act 2026', is_current: true });
    const v1 = await version(ctx, l, t1, publishedBy(who.staffId));
    expect((await q(ctx, `SELECT version_no, content_hash IS NOT NULL AS hashed, published_at IS NOT NULL AS published, coded_on_precision FROM lpm_cell_versions WHERE id = $1`, [v1])).rows[0])
      .toEqual({ version_no: 1, hashed: true, published: true, coded_on_precision: 'day' });
    // a first coding follows nothing; every other kind follows a version
    await expect(version(ctx, l, t1, { change_kind: 'first_coding', prev_version_id: v1 })).rejects.toThrow(/lpm_cv_first_has_no_previous/);
    await expect(version(ctx, l, t1, { change_kind: 'correction', change_reason: 'A reason.' })).rejects.toThrow(/lpm_cv_first_has_no_previous/);
    // a correction that changes the text version is refused; so is a text change that does not
    await expect(version(ctx, l, t2, { change_kind: 'correction', prev_version_id: v1, change_reason: 'A reason.' })).rejects.toThrow(/kind_fits: a correction keeps the text version/);
    await expect(version(ctx, l, t1, { change_kind: 'text_change', prev_version_id: v1 })).rejects.toThrow(/kind_fits: a text_change moves to a later text version/);
    await expect(version(ctx, l, t1, { change_kind: 'correction', prev_version_id: v1 })).rejects.toThrow(/lpm_cv_reason_required/);
    await expect(version(ctx, l, t1, { change_kind: 'codebook_change', prev_version_id: v1, change_reason: 'Question redefined.' })).rejects.toThrow(/kind_fits: a codebook_change needs another codebook version/);
    await expect(version(ctx, l, t1, { change_kind: 'correction', prev_version_id: v1, change_reason: 'A reason.', codebook_version: CURRENT_CODEBOOK.version - 1 })).rejects.toThrow(/kind_fits: a correction keeps the codebook version/);
    await expect(version(ctx, l, t1, { change_kind: 'correction', prev_version_id: v1, change_reason: 'A reason.', carried_forward: true })).rejects.toThrow(/lpm_cv_carried_forward_is_a_text_change/);
    // a version of another question cannot be followed
    await expect(version(ctx, l, t1, { provision_key: P2, change_kind: 'correction', prev_version_id: v1, change_reason: 'A reason.' })).rejects.toThrow(/kind_fits: answer version .* follows a version of another law or question/);
    // what fits
    const c = await version(ctx, l, t1, { change_kind: 'correction', prev_version_id: v1, change_reason: 'The article was misread.' });
    const t = await version(ctx, l, t2, { change_kind: 'text_change', prev_version_id: v1, carried_forward: true });
    expect((await q(ctx, `SELECT id::int AS id, version_no FROM lpm_cell_versions WHERE id = ANY($1::bigint[]) ORDER BY id`, [[c, t]])).rows).toEqual([{ id: c, version_no: 2 }, { id: t, version_no: 1 }]);
    // an earlier text is not a "later text"
    await expect(version(ctx, l, t1, { change_kind: 'text_change', prev_version_id: t })).rejects.toThrow(/kind_fits: a text_change moves to a later text version/);
    // the same evidence rules as a cell
    await expect(version(ctx, l, t1, { provision_key: P2, value: 'present', note: null })).rejects.toThrow(/lpm_cv_evidence_required/);
    // a text version of another law
    const other = await law(ctx);
    await expect(version(ctx, other, t1)).rejects.toThrow(/lpm_cell_versions_text_version_id_law_id_fkey|foreign key/);
  });

  it('never changes a published answer: only the superseded stamp, once, and a withdrawal with its note', async () => {
    const ctx = await setup();
    const l = await law(ctx), who = await person(ctx);
    const t1 = await textVersion(ctx, l, 'as-enacted', 10, { is_current: true });
    const cand = await version(ctx, l, t1);
    await q(ctx, `UPDATE lpm_cell_versions SET note = 'Looked for in Articles 1 to 9; not found.' WHERE id = $1`, [cand]);   // a candidate may still be edited
    await expect(q(ctx, `UPDATE lpm_cell_versions SET state = 'published' WHERE id = $1`, [cand])).rejects.toThrow(/lpm_cv_published_by_an_approving_account/);
    await q(ctx, `UPDATE lpm_cell_versions SET state = 'published', approved_by_staff = $2, approved_by_name = 'Test Reviewer', approved_at = now() WHERE id = $1`, [cand, who.staffId]);
    for (const sql of [`UPDATE lpm_cell_versions SET value = 'unclear' WHERE id = $1`, `UPDATE lpm_cell_versions SET note = 'Rewritten.' WHERE id = $1`, `UPDATE lpm_cell_versions SET approved_at = now() + interval '1 day' WHERE id = $1`,
      `UPDATE lpm_cell_versions SET change_kind = 'correction', change_reason = 'x' WHERE id = $1`, `UPDATE lpm_cell_versions SET state = 'candidate' WHERE id = $1`, `UPDATE lpm_cell_versions SET review_note = 'A note.' WHERE id = $1`])
      await expect(q(ctx, sql, [cand]), sql).rejects.toThrow(/ledger_immutable/);
    await expect(q(ctx, `UPDATE lpm_cell_versions SET text_version_id = $2 WHERE id = $1`, [cand, `${l}@other`])).rejects.toThrow(/ledger_identity/);
    await expect(q(ctx, `DELETE FROM lpm_cell_versions WHERE id = $1`, [cand])).rejects.toThrow(/no_delete/);
    // a published correction is in the public corrections log (content rule 7)
    await expect(version(ctx, l, t1, publishedBy(who.staffId, { change_kind: 'correction', prev_version_id: cand, change_reason: 'The article was misread.' }))).rejects.toThrow(/lpm_cv_correction_is_logged/);
    const next = await version(ctx, l, t1, publishedBy(who.staffId, { change_kind: 'correction', prev_version_id: cand, change_reason: 'The article was misread.', correction_entry_id: await corrEntry(ctx, `${l}/${P1}`) }));
    await expect(q(ctx, `UPDATE lpm_cell_versions SET superseded_at = now() WHERE id = $1`, [cand])).rejects.toThrow(/lpm_cv_superseded_pair/);
    await q(ctx, `UPDATE lpm_cell_versions SET superseded_at = now(), superseded_by = $2 WHERE id = $1`, [cand, next]);
    await expect(q(ctx, `UPDATE lpm_cell_versions SET superseded_at = now() + interval '1 day' WHERE id = $1`, [cand])).rejects.toThrow(/ledger_immutable/);
    // withdrawn, with a note; nothing afterwards
    await expect(q(ctx, `UPDATE lpm_cell_versions SET state = 'withdrawn' WHERE id = $1`, [next])).rejects.toThrow(/lpm_cv_rejected_with_reason/);
    await q(ctx, `UPDATE lpm_cell_versions SET state = 'withdrawn', review_note = 'Withdrawn: the text version was registered by mistake.' WHERE id = $1`, [next]);
    await expect(q(ctx, `UPDATE lpm_cell_versions SET state = 'published' WHERE id = $1`, [next])).rejects.toThrow(/ledger_immutable/);
    // signals are append-only; tasks: one open task per law, "no text change" with a person's reason
    const task = (await q(ctx, `INSERT INTO lpm_recode_tasks (law_id, from_text_version_id) VALUES ($1,$2) RETURNING id::int AS id`, [l, t1])).rows[0].id;
    await expect(q(ctx, `INSERT INTO lpm_recode_tasks (law_id) VALUES ($1)`, [l])).rejects.toThrow(/lpm_recode_tasks_one_open/);
    await expect(q(ctx, `UPDATE lpm_recode_tasks SET status = 'no_text_change' WHERE id = $1`, [task])).rejects.toThrow(/lpm_recode_tasks_no_change_reasoned/);
    const sig = (await q(ctx, `INSERT INTO lpm_text_signals (law_id, text_version_id, kind, detail) VALUES ($1,$2,'file_hash_changed','The page changed.') RETURNING id::int AS id`, [l, t1])).rows[0].id;
    await q(ctx, `UPDATE lpm_text_signals SET task_id = $2 WHERE id = $1`, [sig, task]);
    await expect(q(ctx, `UPDATE lpm_text_signals SET detail = 'Rewritten.' WHERE id = $1`, [sig])).rejects.toThrow(/append_only/);
    await expect(q(ctx, `DELETE FROM lpm_text_signals WHERE id = $1`, [sig])).rejects.toThrow(/no_delete/);
    await q(ctx, `UPDATE lpm_recode_tasks SET status = 'no_text_change', decided_by_staff = $2, decided_at = now(), decision_note = 'Layout only.' WHERE id = $1`, [task, who.staffId]);
    await q(ctx, `INSERT INTO lpm_recode_tasks (law_id) VALUES ($1)`, [l]);
  });

  it('lets the AI-check account approve a first coding only, once per text version, never a run item (decision D1)', async () => {
    const ctx = await setup();
    const l = await law(ctx), who = await person(ctx), ai = await aiCheckAccount(ctx.db);
    const t1 = await textVersion(ctx, l, '2021-proposal', 10, { stage: 'draft', text_form: 'bill_print', standing: 'draft_of_adopted_law' });
    const t2 = await textVersion(ctx, l, 'as-enacted', 20, { is_current: true });
    const AI = { state: 'published', approved_by_staff: ai.id, approval_basis: 'first_release_ai_checked', approval_ref: 'aip_verdicts: campaign 7' };
    // a back-coded earlier text is released like a first release
    const first = await version(ctx, l, t1, AI);
    expect((await q(ctx, `SELECT state, approval_basis FROM lpm_cell_versions WHERE id = $1`, [first])).rows[0]).toEqual({ state: 'published', approval_basis: 'first_release_ai_checked' });
    await expect(version(ctx, l, t1, { ...AI, provision_key: P2, approval_ref: null })).rejects.toThrow(/lpm_cv_published_by_an_approving_account|name the verdicts/);
    // never with a person's basis, never a correction or a text change, never a run item, never a second time
    await expect(version(ctx, l, t1, { ...AI, provision_key: P2, approval_basis: 'person_review' })).rejects.toThrow(/the AI-check account approves nothing but first-release items/);
    await expect(version(ctx, l, t1, { ...AI, change_kind: 'correction', prev_version_id: first, change_reason: 'A reason.', correction_entry_id: await corrEntry(ctx, `${l}/${P1}`) })).rejects.toThrow(/approves a first coding only; a correction is approved by a person/);
    await expect(version(ctx, l, t2, { ...AI, change_kind: 'text_change', prev_version_id: first })).rejects.toThrow(/approves a first coding only; a text_change is approved by a person/);
    const r = await run(ctx);
    await expect(version(ctx, l, t1, { ...AI, provision_key: P2, run_id: r })).rejects.toThrow(/came in with monthly update/);
    await expect(version(ctx, l, t1, { ...AI, approved_by_staff: who.staffId, provision_key: P2 })).rejects.toThrow(/the AI-checked basis needs the AI-check account/);
    // once the first release of the text version is closed, a person approves
    await q(ctx, `UPDATE lpm_text_versions SET first_release_open = false, first_release_closed_by = 'test' WHERE id = $1`, [t1]);
    await expect(version(ctx, l, t1, { ...AI, provision_key: P2 })).rejects.toThrow(/the first release of text version .* is closed; a person approves/);
    await version(ctx, l, t1, publishedBy(who.staffId, { provision_key: P2 }));
    // the other text version still has its own first release
    await version(ctx, l, t2, { ...AI, provision_key: P2 });
    // a link between two laws is a person's statement, with the words of an official text unless it is aipolicy's grouping
    const l2 = await law(ctx);
    const link = (o: Record<string, unknown>) => q(ctx, `INSERT INTO lpm_law_links (from_law_id, to_law_id, relation, basis, quote, source_url, retrieved_at, state, approved_by_staff, approved_at, approval_basis, approval_ref)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id::int AS id`, [l, l2, o.relation ?? 'replaced_by', o.basis, o.quote ?? null, o.quote ? 'https://law.example.org/later' : null, o.quote ? new Date().toISOString() : null,
      o.state ?? 'candidate', o.staff ?? null, o.staff ? new Date().toISOString() : null, o.approval_basis ?? 'person_review', o.ref ?? null]);
    await expect(link({ basis: 'stated_in_the_later_text' })).rejects.toThrow(/lpm_law_links_stated_is_quoted/);
    await expect(link({ basis: 'aipolicy_grouping', relation: 'followed_by_same_subject', state: 'published', staff: ai.id, approval_basis: 'first_release_ai_checked', ref: 'x' })).rejects.toThrow(/published by a person, never by the AI-check account/);
    await link({ basis: 'aipolicy_grouping', relation: 'followed_by_same_subject', state: 'published', staff: who.staffId });
    await link({ basis: 'stated_in_the_later_text', quote: 'This Act repeals and replaces the earlier Act.', state: 'published', staff: who.staffId });
  });

  it('holds a run-stamped version until the owner approved the run (gate by stamp), and lists it for the approval', async () => {
    const ctx = await setup();
    const l = await law(ctx), who = await person(ctx);
    const t1 = await textVersion(ctx, l, 'as-enacted', 10, { is_current: true });
    const r = await run(ctx);
    const v = await version(ctx, l, t1, { run_id: r });
    expect(GATE_TABLES['law-text-versions']).toMatchObject({ table: 'lpm_cell_versions' });
    expect(PUBLISH_PATHS.find((p) => p.table === 'lpm_cell_versions')).toMatchObject({ trigger: 'lpm_cell_versions_guard' });
    expect(await gateVerdict(ctx.db, 'law-text-versions', v)).toEqual({ run: r });
    expect(await runItems(ctx.db, r, 'law-text-versions')).toEqual([String(v)]);
    const publish = () => q(ctx, `UPDATE lpm_cell_versions SET state = 'published', approved_by_staff = $2, approved_by_name = 'Test Reviewer', approved_at = now() WHERE id = $1`, [v, who.staffId]);
    await expect(publish()).rejects.toThrow(/monthly_approval_required/);
    await expect(q(ctx, `UPDATE lpm_cell_versions SET run_id = NULL WHERE id = $1`, [v])).rejects.toThrow(/run_stamp_frozen/);
    await q(ctx, `INSERT INTO mu_dataset_approvals (run_id, dataset, decision, staff_id, staff_name, staff_role) VALUES ($1,'law-text-versions','approved',$2,'Test Owner','super_admin')`, [r, who.staffId]);
    expect(await gateVerdict(ctx.db, 'law-text-versions', v)).toBeNull();
    await publish();
    expect(await runItems(ctx.db, r, 'law-text-versions')).toEqual([]);
  });
});

describe('S2 data move and mirror (migration 368)', () => {
  /** A law with one answer approved and then corrected by a person, one approved, one unpublished again; the rest candidates. */
  async function movedLaw(ctx: Ctx) {
    const l = await law(ctx), who = await person(ctx);
    const ids = (await q(ctx, `SELECT id::text AS id, provision_key FROM lpm_cells WHERE law_id = $1 ORDER BY id`, [l])).rows as { id: string; provision_key: string }[];
    const [a, b, c] = ids;
    await decideCells(ctx.db, [a!.id, b!.id, c!.id], 'approve', who);
    await updateCell(ctx.db, a!.id, { note: 'Looked for in Articles 1 to 12; not found.' }, who, 'The first note named the wrong articles.');
    await decideCells(ctx.db, [c!.id], 'unpublish', who, 'Published by mistake.');
    return { l, who, a: a!, b: b!, c: c!, cells: ids.length };
  }

  it('waits for the seed, refuses a faulty one, and writes nothing in either case', async () => {
    const ctx = await setup();
    const { l } = await movedLaw(ctx);
    await expect(backfillTextVersions(ctx.db, { seedFile: '/nonexistent/seed.json' })).rejects.toThrow(TextVersionSeedError);
    const bad = readTextVersionSeed([{ law: l, slug: 'As Enacted', stage: 'final', text_form: 'pdf', text_date: '12 July 2024' }, { law: l, slug: 'x2', stage: 'amended', text_form: 'gazette' }]);
    expect(bad.problems.join(' | ')).toMatch(/slug is lower-case/);
    expect(bad.problems.join(' | ')).toMatch(/stage is one of/);
    expect(bad.problems.join(' | ')).toMatch(/text_form is one of/);
    expect(bad.problems.join(' | ')).toMatch(/text_date is YYYY/);
    expect(bad.problems.join(' | ')).toMatch(/names its amending act/);
    expect(bad.problems.join(' | ')).toMatch(/exactly one must say "current": true/);
    await expect(backfillTextVersions(ctx.db, { seed: [{ law: l, slug: 'as-enacted', stage: 'adopted', text_form: 'pdf' }] })).rejects.toThrow(/problem/);
    expect((await q(ctx, `SELECT count(*)::int AS n FROM lpm_text_versions`)).rows[0].n).toBe(0);
    expect((await q(ctx, `SELECT count(*)::int AS n FROM lpm_cell_versions`)).rows[0].n).toBe(0);
    expect(readTextVersionSeed({ versions: [{ law_id: l, slug: 'as-enacted', stage: 'adopted', text_form: 'gazette' }] })).toMatchObject({ problems: [], entries: [{ law: l, slug: 'as-enacted' }] });
  });

  it('moves every published state into the ledger, with backups in archive, the equality check, and nothing on a second run', async () => {
    const ctx = await setup();
    const { l, who, a, b, c, cells } = await movedLaw(ctx);
    const unseeded = await law(ctx);   // a law the seed does not know
    const before = (await q(ctx, `SELECT (SELECT count(*)::int FROM lpm_cells) AS cells, (SELECT count(*)::int FROM lpm_cell_history) AS history, (SELECT count(*)::int FROM lpm_laws) AS laws`)).rows[0];
    const snapshot = (await q(ctx, `SELECT id::text AS id, value, note, state, version, approved_at, approval_basis FROM lpm_cells ORDER BY id`)).rows;
    // the mirror cannot be switched on before the move
    await expect(q(ctx, `UPDATE lpm_settings SET ledger_mirror = true`)).rejects.toThrow(/ledger_mirror: 2 published cell\(s\) have no matching ledger row yet/);

    const seed = [
      { law: l, slug: '2024-proposal', stage: 'draft', text_form: 'bill_print', standing: 'draft_of_adopted_law', text_date: '2024', text_date_basis: 'stated_in_document', source_url: 'https://law.example.org/proposal' },
      { law: l, slug: '2026-as-enacted', current: true, stage: 'adopted', text_form: 'official_journal', official_ref: 'Stb. 2026, 1', text_date: '2026-01-01', text_date_basis: 'publication_metadata',
        effective_from: '2026-01-01', effective_from_basis: 'stated_in_document', next_change_on: '2027-01-01', next_change_on_basis: 'stated_in_document', next_change_note: 'An amendment already enacted applies from this day.',
        amendment_check_on: '2026-12-01', amendment_check_result: 'complete', files: [{ file_name: 'test-act.txt', sha256: 'a'.repeat(64), bytes: 1200 }] },
      { law: 'not-in-the-matrix', slug: 'as-enacted', stage: 'adopted', text_form: 'gazette' },
    ];
    const report = await backfillTextVersions(ctx.db, { seed, by: 'test' }) as any;
    expect(report).toMatchObject({ check: 'ok', laws: before.laws, cells: before.cells, history_lines: before.history, text_versions_added: 3, text_files_added: 1, laws_not_in_seed: [unseeded], seed_laws_not_in_matrix: ['not-in-the-matrix'],
      ledger_current_rows: 2, ledger_reconstructed_rows: 2, ledger_withdrawn: 1, history_states_not_rebuilt: 0, published_cells: 2, published_cells_in_ledger: 2 });

    // text versions: the seed's rows, exactly one current; the law's own first release is carried over (closed: it has published answers… only by its job, so still as the law says)
    const tvs = (await q(ctx, `SELECT id, seq, stage, standing, is_current, state, text_date_precision, retrieved_at_estimated, first_release_open FROM lpm_text_versions WHERE law_id = $1 ORDER BY seq`, [l])).rows;
    const lawOpen = (await q(ctx, `SELECT first_release_open FROM lpm_laws WHERE id = $1`, [l])).rows[0].first_release_open;
    expect(tvs).toEqual([
      { id: `${l}@2024-proposal`, seq: 10, stage: 'draft', standing: 'draft_of_adopted_law', is_current: false, state: 'planned', text_date_precision: 'year', retrieved_at_estimated: true, first_release_open: true },
      { id: `${l}@2026-as-enacted`, seq: 20, stage: 'adopted', standing: 'law', is_current: true, state: 'published', text_date_precision: 'day', retrieved_at_estimated: true, first_release_open: lawOpen }]);
    // a law missing from the seed: nothing is guessed; a default row and a task for a person
    expect((await q(ctx, `SELECT id, stage, text_form, amendment_check_result, is_current FROM lpm_text_versions WHERE law_id = $1`, [unseeded])).rows).toEqual([
      { id: `${unseeded}@as-coded`, stage: 'adopted', text_form: null, amendment_check_result: 'not_completed', is_current: true }]);
    expect((await q(ctx, `SELECT t.status, s.kind FROM lpm_recode_tasks t JOIN lpm_text_signals s ON s.task_id = t.id WHERE t.law_id = $1`, [unseeded])).rows).toEqual([{ status: 'open', kind: 'manual' }]);

    // the ledger of the corrected answer: the first published state (rebuilt from the trail), then the current one
    const cur = `${l}@2026-as-enacted`;
    const la = (await q(ctx, `SELECT version_no, change_kind, state, reconstructed, approval_basis, change_reason, note, superseded_by IS NOT NULL AS superseded, text_version_id, approved_by_staff::text AS staff
      FROM lpm_cell_versions WHERE cell_id = $1 ORDER BY version_no`, [a.id])).rows;
    expect(la).toEqual([
      { version_no: 1, change_kind: 'first_coding', state: 'published', reconstructed: true, approval_basis: 'migration_carry_over', change_reason: null, note: 'Not found in the text.', superseded: true, text_version_id: cur, staff: null },
      { version_no: 2, change_kind: 'correction', state: 'published', reconstructed: false, approval_basis: 'person_review', change_reason: 'The first note named the wrong articles.', note: 'Looked for in Articles 1 to 12; not found.', superseded: false, text_version_id: cur, staff: who.staffId }]);
    expect((await q(ctx, `SELECT version_no, change_kind, reconstructed FROM lpm_cell_versions WHERE cell_id = $1`, [b.id])).rows).toEqual([{ version_no: 1, change_kind: 'first_coding', reconstructed: false }]);
    // published once, unpublished now: its last published state is withdrawn, with the cell's reason; the cell has no current row
    expect((await q(ctx, `SELECT state, review_note, reconstructed FROM lpm_cell_versions WHERE cell_id = $1`, [c.id])).rows).toEqual([{ state: 'withdrawn', review_note: 'Published by mistake.', reconstructed: true }]);
    // pointers: every cell names its text; published cells point to a published row with the same content
    expect((await q(ctx, `SELECT count(*)::int AS n FROM lpm_cells WHERE law_id = $1 AND text_version_id = $2`, [l, cur])).rows[0].n).toBe(cells);
    expect((await q(ctx, `SELECT count(*)::int AS n FROM lpm_cells WHERE current_version_id IS NOT NULL`)).rows[0].n).toBe(2);
    expect((await q(ctx, `SELECT count(*)::int AS n FROM lpm_cells_unmirrored()`)).rows[0].n).toBe(0);
    // no existing value changed; nothing removed
    expect((await q(ctx, `SELECT id::text AS id, value, note, state, version, approved_at, approval_basis FROM lpm_cells ORDER BY id`)).rows).toEqual(snapshot);
    expect((await q(ctx, `SELECT (SELECT count(*)::int FROM lpm_cells) AS cells, (SELECT count(*)::int FROM lpm_cell_history) AS history, (SELECT count(*)::int FROM lpm_laws) AS laws`)).rows[0]).toEqual(before);
    // backups and the move ledger live in `archive`
    expect((await q(ctx, `SELECT (SELECT count(*)::int FROM archive.lpm_cells_backup_368) AS cells, (SELECT count(*)::int FROM archive.lpm_cell_history_backup_368) AS history, (SELECT count(*)::int FROM archive.lpm_laws_backup_368) AS laws`)).rows[0]).toEqual(before);
    expect((await q(ctx, `SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public' AND table_name LIKE '%backup_368'`)).rows[0].n).toBe(0);
    expect((await q(ctx, `SELECT target_table, count(*)::int AS n FROM archive.lpm_versions_move_368 WHERE target_table IS NOT NULL GROUP BY 1 ORDER BY 1`)).rows).toEqual([{ target_table: 'lpm_cell_versions', n: 5 }, { target_table: 'lpm_text_versions', n: 3 }]);

    // idempotent
    const again = await backfillTextVersions(ctx.db, { seed, by: 'test' }) as any;
    expect(again).toMatchObject({ check: 'ok', text_versions_added: 0, text_files_added: 0, ledger_current_rows: 0, ledger_reconstructed_rows: 0, ledger_withdrawn: 0, cells_pointed_to_their_text: 0 });
    expect((await q(ctx, `SELECT count(*)::int AS n FROM lpm_cell_versions`)).rows[0].n).toBe(4);

    // THE MIRROR: the move switched it on (package P1), and it is not switched off again
    expect(report.ledger_mirror).toBe(true);
    expect((await q(ctx, `SELECT ledger_mirror FROM lpm_settings`)).rows[0].ledger_mirror).toBe(true);
    await expect(q(ctx, `UPDATE lpm_settings SET ledger_mirror = false`)).rejects.toThrow(/not switched off/);
    // a writer that forgets the ledger fails at commit (and nothing is written)
    await expect(q(ctx, `UPDATE lpm_cells SET note = 'Changed behind the ledger.' WHERE id = $1`, [b.id])).rejects.toThrow(/ledger_mirror: published cell .* content differs from its ledger row/);
    expect((await q(ctx, `SELECT note FROM lpm_cells WHERE id = $1`, [b.id])).rows[0].note).toBe('Not found in the text.');
    // a writer that goes through the ledger passes: a correction with its log entry, then the cell and its pointer, in one transaction
    const entry = await corrEntry(ctx, `${l}/${b.provision_key}`);
    await ctx.db.transaction(async (tx) => {
      const prev = (await tx.query<{ v: string }>(`SELECT current_version_id::text AS v FROM lpm_cells WHERE id = $1`, [b.id])).rows[0]!.v;
      const nv = (await tx.query<{ id: string }>(`INSERT INTO lpm_cell_versions (law_id, provision_key, codebook_version, text_version_id, cell_id, change_kind, prev_version_id, value, source_url, note, coded_on, coder, change_reason, correction_entry_id,
          state, approved_by_staff, approved_by_name, approved_at)
        SELECT law_id, provision_key, codebook_version, text_version_id, id, 'correction', $2::bigint, value, source_url, 'Looked for in the whole text; not found.', coded_on, coder, 'The note was too short.', $3, 'published', $4::uuid, 'Test Reviewer', now()
          FROM lpm_cells WHERE id = $1 RETURNING id::text AS id`, [b.id, prev, entry, who.staffId])).rows[0]!.id;
      await tx.query(`UPDATE lpm_cell_versions SET superseded_at = now(), superseded_by = $2 WHERE id = $1`, [prev, nv]);
      await tx.query(`UPDATE lpm_cells SET note = 'Looked for in the whole text; not found.', version = version + 1, current_version_id = $2 WHERE id = $1`, [b.id, nv]);
    });
    expect((await q(ctx, `SELECT c.note, v.change_kind, v.version_no FROM lpm_cells c JOIN lpm_cell_versions v ON v.id = c.current_version_id WHERE c.id = $1`, [b.id])).rows[0])
      .toEqual({ note: 'Looked for in the whole text; not found.', change_kind: 'correction', version_no: 2 });
    // the store writes through the ledger itself (package P1): a person's change of a published answer is a correction with
    // its reason and its corrections-log entry; the approval of a candidate is a first coding
    await expect(updateCell(ctx.db, b.id, { note: 'Changed through the store.' }, who)).rejects.toThrow(/reason/);
    expect(await updateCell(ctx.db, b.id, { note: 'Changed through the store.' }, who, 'The note named the wrong part.')).toMatchObject({ changed: true, correction: true });
    expect((await q(ctx, `SELECT c.note, v.change_kind, v.version_no, v.change_reason, e.state AS entry FROM lpm_cells c JOIN lpm_cell_versions v ON v.id = c.current_version_id JOIN corr_entries e ON e.id = v.correction_entry_id WHERE c.id = $1`, [b.id])).rows[0])
      .toEqual({ note: 'Changed through the store.', change_kind: 'correction', version_no: 3, change_reason: 'The note named the wrong part.', entry: 'published' });
    const d = (await q(ctx, `SELECT id::text AS id FROM lpm_cells WHERE law_id = $1 AND state = 'candidate' ORDER BY id LIMIT 1`, [l])).rows[0].id;
    expect(await decideCells(ctx.db, [d], 'approve', who)).toMatchObject({ done: 1 });
    expect((await q(ctx, `SELECT v.change_kind, v.state, v.text_version_id FROM lpm_cells c JOIN lpm_cell_versions v ON v.id = c.current_version_id WHERE c.id = $1`, [d])).rows[0])
      .toEqual({ change_kind: 'first_coding', state: 'published', text_version_id: cur });
    expect((await q(ctx, `SELECT count(*)::int AS n FROM lpm_cells_unmirrored()`)).rows[0].n).toBe(0);
  });
});
