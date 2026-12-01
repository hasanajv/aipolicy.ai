// AI Law Provision Matrix, changes over time (S2): THE ONE IMPORTER of coded answers of a text version
// (docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md §2.6 "From task to published versions", §2.7). Package P1.
// Every coded answer of a text version enters here — a back-coded earlier text (Wave A–D files,
// e.g. api/data/law-provisions/text-versions/wave-a-final/*.json), a monthly re-code by the coding job, or a person's
// coding in the diff screen — always as CANDIDATE ledger rows (versions.ts proposeVersion), stamped with the run when a
// run brought them. The importer marks carried_forward BY PROGRAM: the answer is identical to the previous text's
// published answer and the quotation is found again inside the cited article of the new text (quote-check.ts over
// text-versions.ts textFiles). Nothing is published here; no AI.
//
// The release step `text-versions-import` (jobs/data-release.ts) reads the final files of a back-coding wave, checks
// their sha256 against the manifest, imports them, and — only with --confirm-approvals — approves them on the basis
// first_release_ai_checked under the AI-check account (owner decision D1: a back-coded earlier text is released like a
// first release, once per text version), then closes each text version's first release. Only then, and only when the
// manifest says so, the public history switch (lpm_settings.public_api_history) is turned on.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Db } from '../db.js';
import { LpmError, cellProblems, syncCodebook, type Actor } from '../modules/datasets/law-provisions/store.js';
import type { AnswerContent } from '../modules/datasets/law-provisions/versions.js';
import { proposeVersionTx, publishVersion } from '../modules/datasets/law-provisions/versions.js';
import { closeFirstRelease, textFiles } from '../modules/datasets/law-provisions/text-versions.js';
import { checkQuotesInTexts, type TextStyle } from '../modules/datasets/law-provisions/quote-check.js';
import { codebook } from '../modules/datasets/law-provisions/codebook.js';

/** One file of coded answers of ONE text version (the shape of a release file's law entry, keyed by text version). */
export interface TextVersionCoding {
  text_version_id: string;                  // `<law>@<slug>`, registered before (text-versions.ts registerTextVersion or the seed)
  codebook_version: number;
  coded_on: string; coder: string;
  change_kind: 'first_coding' | 'text_change';   // first_coding for a back-coded text; text_change for a newer text of a coded law
  /** The article-cutting style of the saved texts, when the text version does not name one. */
  text_style?: string | null;
  answers: ({ provision: string } & Omit<AnswerContent, 'coded_on' | 'coder' | 'source_url'> & { source_url?: string })[];
}
export interface ImportTextVersionReport { text_version_id: string; candidates: number; carried_forward: number; differs: number; quote_problems: { provision: string; problem: string }[]; skipped_existing: number;
  refused?: { provision: string; problems: string[] }[]; ids?: string[] }

const canon = (x: unknown): string => JSON.stringify(x ?? {}, (_k, y) => (y && typeof y === 'object' && !Array.isArray(y) ? Object.fromEntries(Object.entries(y).sort(([a], [b]) => a.localeCompare(b))) : y));

/** Validates and imports one coded text version as candidates. Idempotent per (text version, provision, content). */
export async function importTextVersion(db: Db, coding: TextVersionCoding, actor: Actor, o: { runId?: number | null; taskId?: string | null } = {}): Promise<ImportTextVersionReport> {
  if (!coding || typeof coding.text_version_id !== 'string' || !Array.isArray(coding.answers)) throw new LpmError('invalid', 'A coding names its text version and lists its answers.');
  if (coding.change_kind !== 'first_coding' && coding.change_kind !== 'text_change') throw new LpmError('invalid', 'change_kind is first_coding (an earlier text) or text_change (a newer text).');
  await syncCodebook(db);
  const cb = codebook(coding.codebook_version);
  if (!cb) throw new LpmError('unknown_codebook', `codebook version ${coding.codebook_version} is not known`);
  const tv = (await db.query<{ id: string; law_id: string; seq: number; is_current: boolean; source_url: string; language: string; text_style: string | null; state: string }>(
    `SELECT id, law_id, seq, is_current, source_url, language, text_style, state FROM lpm_text_versions WHERE id = $1`, [coding.text_version_id])).rows[0];
  if (!tv) throw new LpmError('not_found', `Text version ${coding.text_version_id} is not registered (the seed or "Register new text version" first).`, 404);
  const report: ImportTextVersionReport = { text_version_id: tv.id, candidates: 0, carried_forward: 0, differs: 0, quote_problems: [], skipped_existing: 0, refused: [], ids: [] };
  // the quotation check reads the saved texts of THIS text version (repository or evidence storage, sha256 checked)
  const files = await textFiles(db, tv.id);
  const style = (tv.text_style ?? coding.text_style ?? null) as TextStyle | null;
  const checkable = !!style && files.length > 0;
  const qp = checkable ? checkQuotesInTexts({ key: tv.law_id, style: style! }, files.map((f) => ({ name: f.file_name, text: f.text })), coding.answers) : [];
  const bad = new Map(qp.map((x) => [x.provision, x.problem]));
  report.quote_problems = qp.map((x) => ({ provision: x.provision, problem: x.problem }));
  // the previous text's published answer of each question (a text change follows it)
  const prevOf = coding.change_kind === 'text_change' ? new Map((await db.query<any>(`SELECT DISTINCT ON (v.provision_key) v.id::text AS id, v.provision_key, v.value, v.structured, v.articles, v.quote, v.quote_translation
      FROM lpm_cell_versions v JOIN lpm_text_versions t ON t.id = v.text_version_id WHERE v.law_id = $1 AND t.seq < $2 AND v.state = 'published' AND v.cell_id IS NOT NULL
      ORDER BY v.provision_key, t.seq DESC, v.version_no DESC`, [tv.law_id, tv.seq])).rows.map((r) => [r.provision_key as string, r])) : new Map<string, any>();
  await db.transaction(async (tx) => {
    for (const a of coding.answers) {
      const p = cb.provisions.find((x) => x.key === a.provision);
      const content = { value: a.value, structured: a.structured ?? {}, articles: a.articles || null, quote: a.quote || null, quote_language: a.quote ? (a.quote_language ?? tv.language) : null,
        quote_translation: a.quote ? (a.quote_translation || null) : null, source_url: a.source_url || tv.source_url, note: a.note || null, coded_on: coding.coded_on, coder: coding.coder, second_pass: a.second_pass ?? null };
      const problems = p ? cellProblems(content, p) : [`unknown question ${a.provision}`];
      if (bad.has(a.provision)) problems.push(`Quotation check: ${bad.get(a.provision)}.`);
      if (problems.length) { report.refused!.push({ provision: a.provision, problems }); continue; }
      const same = (await tx.query(`SELECT 1 FROM lpm_cell_versions WHERE text_version_id = $1 AND provision_key = $2 AND state IN ('candidate','published')
          AND content_hash = lpm_content_hash($3, $4::jsonb, $5, $6, $7, $8, $9)`,
        [tv.id, a.provision, content.value, JSON.stringify(content.structured), content.articles, content.quote, content.quote_translation, content.note, content.source_url])).rows.length > 0;
      if (same) { report.skipped_existing++; continue; }
      const prev = prevOf.get(a.provision) ?? null;
      if (coding.change_kind === 'text_change' && !prev) { report.refused!.push({ provision: a.provision, problems: ['no published answer on an earlier text of this law: a text change follows one (code it as a first coding)'] }); continue; }
      // carried forward BY PROGRAM: identical answer, and the quotation found again inside its cited article of the new text
      const identical = !!prev && prev.value === content.value && canon(prev.structured) === canon(content.structured) && (prev.articles ?? null) === content.articles && (prev.quote ?? null) === content.quote
        && (prev.quote_translation ?? null) === content.quote_translation;
      const carried = identical && (!content.quote || checkable);
      const v = await proposeVersionTx(tx, { law_id: tv.law_id, provision_key: a.provision, codebook_version: coding.codebook_version, text_version_id: tv.id, change_kind: coding.change_kind,
        prev_version_id: prev?.id ?? null, carried_forward: carried, ...content, text_file_sha256: files[0]?.sha256 ?? null,
        quote_check: content.quote ? (checkable ? 'pass' : 'not_checked') : 'not_checked', retrieved_at: null, run_id: o.runId ?? null }, actor);
      report.candidates++; report.ids!.push(v.id);
      if (carried) report.carried_forward++; else if (prev) report.differs++;
    }
    await tx.query(`UPDATE lpm_text_versions SET state = 'coded', codebook_version = coalesce(codebook_version, $2), coded_on = coalesce(coded_on, $3::date), coded_on_basis = coalesce(coded_on_basis, 'person_entered'),
        coder = coalesce(coder, $4) WHERE id = $1 AND state IN ('planned','text_saved')`, [tv.id, coding.codebook_version, coding.coded_on, coding.coder]);
    if (o.taskId) await tx.query(`UPDATE lpm_recode_tasks SET status = 'in_review', to_text_version_id = coalesce(to_text_version_id, $2), updated_at = now() WHERE id = $1::bigint AND status IN ('open','text_confirmed','awaiting_coding','coded')`, [o.taskId, tv.id]);
  });
  return report;
}

// ------------------------------------------------------------------ the release step `text-versions-import`

const sha256 = (f: string) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

/** A final file of a back-coding wave (wave-a-final/<law>__<slug>.json) as a coding of its text version. Only answers
 *  whose status is "final" are read. */
export function codingFromWaveFile(f: any): TextVersionCoding {
  return { text_version_id: f.text_version_id, codebook_version: Number(f.codebook_version), coded_on: f.coded_on, coder: f.coder, change_kind: 'first_coding', text_style: f.law?.text_style ?? null,
    answers: (f.cells ?? f.answers ?? []).filter((c: any) => (c.status ?? 'final') === 'final').map((c: any) => ({ provision: c.provision, value: c.value, articles: c.articles ?? null, quote: c.quote ?? null,
      quote_language: c.quote ? (c.quote_language ?? f.law?.language ?? 'en') : null, quote_translation: c.translation ?? c.quote_translation ?? null, note: c.note ?? null, structured: c.structured ?? {},
      second_pass: c.second_pass === 'agree' || c.second_pass === 'changed' ? c.second_pass : null, source_url: f.law?.source_url })) };
}

export interface TextVersionsImportStep { files: { file: string; sha256?: string }[]; independent_check?: { file: string; sha256?: string }; public_history_on?: boolean; by?: string; site_switch_file?: string }

/**
 * The release step: import every file, then (with `confirm`) approve on the AI-checked basis and close each text
 * version's first release; then switch the public history on when the manifest asks for it. Without `confirm` it is a
 * dry run of the approvals (the import itself only adds candidates, nothing public).
 */
export async function runTextVersionsImport(db: Db, step: TextVersionsImportStep, o: { confirm: boolean; resolve: (p: string) => string; release: string }) {
  const actor: Actor = { kind: 'system', name: `data release ${o.release}` };
  const chk = step.independent_check ? o.resolve(step.independent_check.file) : null;
  if (chk && step.independent_check?.sha256 && sha256(chk) !== step.independent_check.sha256) throw new Error(`${step.independent_check.file} differs from the manifest (sha256)`);
  const out: any[] = [];
  for (const spec of step.files) {
    const file = o.resolve(spec.file);
    const h = sha256(file);
    if (spec.sha256 && h !== spec.sha256) throw new Error(`${spec.file} differs from the manifest (sha256)`);
    const f = JSON.parse(fs.readFileSync(file, 'utf8'));
    const coding = codingFromWaveFile(f);
    const known = (await db.query<{ id: string; first_release_open: boolean }>(`SELECT id, first_release_open FROM lpm_text_versions WHERE id = $1`, [coding.text_version_id])).rows[0];
    if (!known) {
      const law = (await db.query(`SELECT 1 FROM lpm_laws WHERE id = $1`, [f.law_id ?? coding.text_version_id.split('@')[0]])).rows.length > 0;
      out.push({ file: spec.file, text_version: coding.text_version_id, skipped: law ? 'the text version is not registered (text-versions-backfill first)'
        : 'its law is not in the matrix (a history-only law needs its Law & Standards record first; the matrix never creates one)' });
      continue;
    }
    const imp = await importTextVersion(db, coding, actor);
    const cand = (await db.query<{ id: string }>(`SELECT id::text AS id FROM lpm_cell_versions WHERE text_version_id = $1 AND state = 'candidate' AND run_id IS NULL AND quote_check <> 'fail' ORDER BY provision_key`, [coding.text_version_id])).rows.map((r) => r.id);
    const row: any = { file: spec.file, sha256: h, text_version: coding.text_version_id, answers_in_file: coding.answers.length, ...imp, ids: undefined, candidates_waiting: cand.length };
    if (!o.confirm) { row.would_approve = known.first_release_open ? cand.length : 0; row.approval = 'dry run: approved only with --confirm-approvals'; out.push(row); continue; }
    if (!known.first_release_open) { row.approval = 'the first release of this text version is closed: a person approves every answer'; out.push(row); continue; }
    if (cand.length) {
      const { aiCheckAccount } = await import('../modules/verification/ai-check-account.js');
      const ai = await aiCheckAccount(db);
      const ref = `${path.basename(path.dirname(file))}/${path.basename(file)} sha256:${h}${chk ? `; independent check ${path.basename(path.dirname(chk))}/${path.basename(chk)} sha256:${sha256(chk)}` : ''}`;
      const r = await publishVersion(db, cand, { kind: 'ai_check', name: ai.name, staffId: ai.id }, { basis: 'first_release_ai_checked', approvalRef: ref });
      row.approved = r.published.length; row.approval_refused = r.refused;
    } else row.approved = 0;
    const left = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM lpm_cell_versions WHERE text_version_id = $1 AND state = 'candidate'`, [coding.text_version_id])).rows[0]!.n;
    // the first release closes only when EVERY answer of the file is published: an answer the importer refused (e.g. a
    // structured field the codebook does not define) can still be corrected in the file and released once, on D1
    const pub = (await db.query<{ n: number }>(`SELECT count(DISTINCT provision_key)::int AS n FROM lpm_cell_versions WHERE text_version_id = $1 AND state = 'published'`, [coding.text_version_id])).rows[0]!.n;
    if (left === 0 && !(imp.refused ?? []).length && pub >= coding.answers.length) { await closeFirstRelease(db, coding.text_version_id, actor.name); row.first_release_closed = true; }
    else { row.first_release_closed = false; row.first_release_open_because = `${coding.answers.length - pub} answer(s) of the file not published (see refused); the first release of this text stays open for them`; }
    out.push(row);
  }
  let history: { public_api_history: boolean; changed: boolean; reason?: string } | null = null;
  if (step.public_history_on) {
    const published = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM lpm_cell_versions v JOIN lpm_text_versions t ON t.id = v.text_version_id WHERE v.state = 'published' AND NOT t.is_current`)).rows[0]!.n;
    const cur = (await db.query<{ on: boolean }>(`SELECT public_api_history AS on FROM lpm_settings WHERE id`)).rows[0]?.on === true;
    if (cur) history = { public_api_history: true, changed: false };
    else if (!o.confirm) history = { public_api_history: false, changed: false, reason: 'dry run: switched on only with --confirm-approvals' };
    else if (!published) history = { public_api_history: false, changed: false, reason: 'no answer of an earlier text is published yet (content rule 1: what cannot operate is not shown)' };
    else {
      await db.query(`UPDATE lpm_settings SET public_api_history = true, updated_by = $1, updated_at = now() WHERE id`, [actor.name]);
      await db.query(`INSERT INTO admin_audit (actor_id, actor_name, action, target, detail) VALUES (NULL, $1, $2, 'lpm_settings', $3::jsonb)`,
        [actor.name, 'AI Law Provision Matrix: public history switched on (first back-coded texts published)', JSON.stringify({ earlier_text_answers_published: published })]);
      history = { public_api_history: true, changed: true };
    }
  }
  const site = o.confirm ? await writeHistorySiteSwitch(db, step.site_switch_file ? o.resolve(step.site_switch_file) : HISTORY_SITE_SWITCH) : { skipped: 'dry run: the site switch file is written only with --confirm-approvals' };
  return { files: out, history, site_switch: site };
}

/** The site's switch file of the history (feature provisionHistory, onWhenData). */
export const HISTORY_SITE_SWITCH = new URL('../../../site/src/content/law-provisions-history-live.json', import.meta.url).pathname;

/**
 * Writes the site's switch file: the laws whose history is public (answers of an earlier text published, law public in
 * the matrix) while lpm_settings.public_api_history is on; an empty list while it is off. The site shows the history
 * exactly then (content rule 1). Also `npm run provisions:history-site-switch` after the owner switches it in the admin.
 */
export async function writeHistorySiteSwitch(db: Db, file: string = HISTORY_SITE_SWITCH) {
  const on = (await db.query<{ on: boolean }>(`SELECT (public_api AND public_api_history) AS on FROM lpm_settings WHERE id`)).rows[0]?.on === true;
  const laws = on ? (await db.query<{ law_id: string; short_name: string; jurisdiction: string; texts: number }>(`SELECT l.id AS law_id, l.short_name, l.jurisdiction,
      count(DISTINCT v.text_version_id)::int AS texts FROM lpm_laws l JOIN intel_records r ON r.id = l.record_id JOIN lpm_cell_versions v ON v.law_id = l.id AND v.state = 'published'
    WHERE r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL AND l.matrix_role = 'current'
    GROUP BY l.id, l.short_name, l.jurisdiction, l.position HAVING count(DISTINCT v.text_version_id) > 1 ORDER BY l.position, l.id`)).rows : [];
  const body = { _note: 'Written by the data-release step text-versions-import (api/src/jobs/law-text-version-import.ts) from the database: the laws of the AI Law Provision Matrix whose answers are published for more than one text, while the public history is switched on (lpm_settings.public_api_history); empty while it is off. features.json "provisionHistory" is on exactly while this list has an entry (onWhenData). Do not edit by hand.', laws };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(body, null, 1) + '\n');
  return { file, public_history: on, laws: laws.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith('--'));
  if (args.includes('--site-switch')) {
    const { loadConfig } = await import('../config.js');
    const { openDb } = await import('../open-db.js');
    const db = await openDb(loadConfig().databaseUrl);
    try { console.log(JSON.stringify(await writeHistorySiteSwitch(db, file ? path.resolve(file) : undefined))); } finally { await db.close(); }
    process.exit(0);
  }
  if (!file) { console.error('usage: tsx src/jobs/law-text-version-import.ts <coded text version.json>  (imports candidates; nothing is approved)'); process.exit(2); }
  const { loadConfig } = await import('../config.js');
  const { openDb } = await import('../open-db.js');
  const db = await openDb(loadConfig().databaseUrl);
  let code = 0;
  try {
    const f = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));
    console.log(JSON.stringify(await importTextVersion(db, f.answers ? f : codingFromWaveFile(f), { kind: 'system', name: 'npm run provisions:import-text-version' }), null, 1));
  } catch (e) { console.error((e as Error).message); code = 1; } finally { await db.close(); }
  process.exit(code);
}
