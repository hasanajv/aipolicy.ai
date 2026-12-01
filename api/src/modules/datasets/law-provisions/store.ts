// AI Law Provision Matrix — storage, review and public reads (docs/LAW-PROVISION-MATRIX.md; migrations 341, 342).
//
// The matrix attaches to Law & Standards records: a law's title, status, dates and official address are read live from
// intel_records, never copied. A law is public only while its Law & Standards record is public, and only its
// approved cells are shown. Every write leaves a history line with the cell as it stood.
import crypto from 'node:crypto';
import type { Db } from '../../../db.js';
import { checkLawQuotes, type TextStyle } from './quote-check.js';
import { CODEBOOKS, CURRENT_CODEBOOK, QUOTE_MAX, STALE_AFTER_DAYS, THEMES, VALUES, VALUE_KEYS, codebook, type CellValue, type Codebook } from './codebook.js';

export class LpmError extends Error {
  constructor(public code: string, message: string, public status: 400 | 403 | 404 | 409 = 400) { super(message); }
}
export interface Actor { kind: 'person' | 'system'; name: string; staffId?: string }

export const NOTICE = 'Information, not legal advice. Each cell records what the official text says, as read on the coding date; it is not an assessment of how a law applies to any person or case.';
const EVIDENCE = ['present', 'partial'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// ---------- codebook ----------

const hashOf = (c: Codebook) => crypto.createHash('sha256').update(JSON.stringify(c.provisions)).digest('hex');

/** Writes the codebook versions the code knows into the database (idempotent). A released version whose content
 *  differs from the stored one is refused: a change of meaning must be a new version. */
export async function syncCodebook(db: Db): Promise<void> {
  const stored = new Map((await db.query<{ version: number; content_hash: string }>(`SELECT version, content_hash FROM lpm_codebooks`)).rows.map((r) => [r.version, r.content_hash]));
  for (const c of CODEBOOKS) {
    const h = hashOf(c);
    if (stored.has(c.version)) {
      if (stored.get(c.version) !== h) throw new Error(`law-provisions: codebook version ${c.version} differs from the released one stored in the database; add a new version instead of editing it`);
      continue;
    }
    await db.transaction(async (tx) => {
      await tx.query(`INSERT INTO lpm_codebooks (version, title, released_on, notes, content_hash) VALUES ($1,$2,$3,$4,$5)`, [c.version, c.title, c.released_on, c.notes, h]);
      for (const [i, p] of c.provisions.entries()) {
        await tx.query(`INSERT INTO lpm_provisions (codebook_version, key, theme, position, label, question, definition, structured, depends_on) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9)`,
          [c.version, p.key, p.theme, i + 1, p.label, p.question, p.definition, JSON.stringify(p.structured ?? []), p.depends_on ?? null]);
      }
    });
  }
}

/** Problems of a codebook as written (empty = sound). Used by the test and by the admin page. */
export function codebookProblems(c: Codebook): string[] {
  const out: string[] = [];
  const keys = new Set<string>();
  const themes = new Set<string>(THEMES.map((t) => t.key));
  for (const p of c.provisions) {
    if (keys.has(p.key)) out.push(`duplicate key ${p.key}`);
    keys.add(p.key);
    if (!/^[a-z][a-z0-9_]{2,40}$/.test(p.key)) out.push(`bad key ${p.key}`);
    if (!themes.has(p.theme)) out.push(`${p.key}: unknown theme ${p.theme}`);
    if (!p.label.trim() || !p.question.trim().endsWith('?') || p.definition.trim().length < 40) out.push(`${p.key}: label, question (ending in "?") and a definition of at least 40 characters are required`);
    const f = new Set<string>();
    for (const s of p.structured ?? []) { if (f.has(s.key)) out.push(`${p.key}: duplicate structured field ${s.key}`); f.add(s.key); }
  }
  for (const p of c.provisions) if (p.depends_on && !keys.has(p.depends_on)) out.push(`${p.key}: depends on unknown provision ${p.depends_on}`);
  // provisions of a theme stay together, in the order of THEMES
  const order = c.provisions.map((p) => THEMES.findIndex((t) => t.key === p.theme));
  if (order.some((v, i) => i > 0 && v < order[i - 1]!)) out.push('provisions are not grouped by theme in theme order');
  return out;
}

// ---------- validation of one cell ----------

export interface CellInput {
  value: CellValue; structured?: Record<string, unknown> | null; articles?: string | null; quote?: string | null; quote_language?: string | null; quote_translation?: string | null;
  source_url: string; coded_on: string; coder: string; note?: string | null; second_pass?: 'agree' | 'changed' | null;
}
const blank = (v: unknown) => typeof v !== 'string' || v.trim() === '';

/** The rules of a cell in words (the database keeps the same rules as constraints). */
export function cellProblems(c: CellInput, provision: { key: string; structured?: { key: string }[]; depends_on?: string | null }): string[] {
  const out: string[] = [];
  if (!VALUE_KEYS.includes(c.value)) out.push('The value must be one of: ' + VALUE_KEYS.join(', ') + '.');
  if (EVIDENCE.includes(c.value) && (blank(c.articles) || blank(c.quote))) out.push('"Present" and "partly" need the article and an exact quotation from the official text.');
  if (!blank(c.quote) && blank(c.articles)) out.push('A quotation needs its article or section.');
  if (!EVIDENCE.includes(c.value) && blank(c.note)) out.push('This value needs a note: what was looked for and not found, or why the text is unclear.');
  if (typeof c.quote === 'string' && c.quote.length > QUOTE_MAX) out.push(`The quotation is limited to ${QUOTE_MAX} characters.`);
  if (!blank(c.quote) && (c.quote_language ?? 'en') !== 'en' && blank(c.quote_translation)) out.push('A quotation that is not in English needs a working translation.');
  if (blank(c.source_url) || !/^https:\/\//.test(c.source_url)) out.push('The address of the official text (https) is required.');
  if (!DATE.test(c.coded_on ?? '')) out.push('The coding date (YYYY-MM-DD) is required.');
  if (blank(c.coder)) out.push('The coder is required.');
  if (c.value === 'not_applicable' && !provision.depends_on) out.push('"Not applicable" is only used for a provision that depends on another (see the codebook).');
  const allowed = new Set((provision.structured ?? []).map((s) => s.key));
  for (const k of Object.keys(c.structured ?? {})) if (!allowed.has(k)) out.push(`Structured value "${k}" is not defined for this provision.`);
  return out;
}

// ---------- the Law & Standards record behind a law ----------

/** The record's legal fields as one string: when it changes, the cells are due for a re-check (migration 342 flags them). */
const FINGERPRINT = `md5(concat_ws('|', r.title, r.status, r.binding::text, r.adopted_on, r.published_on, r.in_force_on, r.applicable_on, r.enforcement_on, r.ends_on, r.official_url, r.gazette_ref))`;
const RECORD_PUBLIC = `r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL`;
const LAW_COLS = `l.id, l.record_id, r.public_key AS record_key, r.title, r.original_title, r.country, r.status, r.binding, r.adopted_on, r.in_force_on, r.applicable_on, r.official_url,
  l.short_name, l.jurisdiction, l.text_version, l.language, l.language_note, l.source_url, l.source_note, l.codebook_version, to_char(l.coded_on, 'YYYY-MM-DD') AS coded_on, l.position`;

// ---------- import of a coded release ----------

export interface ReleaseLaw {
  law: { key: string; record_id?: string; record_id_prefix?: string; record_key?: string; short: string; jurisdiction: string; text_version: string; language: string; language_note?: string; source_url: string; source_note?: string;
    /** The saved official texts (api/data/law-provisions/texts/) and how they are cut into articles: with these, every quotation must sit inside its cited article. */
    text_style?: TextStyle; texts?: string[] };
  cells: { provision: string; value: CellValue; articles?: string; quote?: string; note?: string; structured?: Record<string, unknown> | null; translation?: string; second_pass?: 'agree' | 'changed' }[];
}
export interface Release { release: string; codebook_version: number; coded_on: string; coder: string; laws: ReleaseLaw[];
  /** "law/provision" keys changed after the independent check: first-release approval needs them re-checked. */
  changed_since_independent_check?: string[] }
export const TEXTS_DIR = new URL('../../../../data/law-provisions/texts/', import.meta.url);
/** Quotations of a release that do not sit inside their cited article (laws without saved texts are not checked). */
export function releaseQuoteProblems(rel: Release, dir: URL | string = TEXTS_DIR) {
  return rel.laws.flatMap((L) => (L.law.text_style && L.law.texts?.length ? checkLawQuotes({ key: L.law.key, style: L.law.text_style, files: L.law.texts }, L.cells, dir) : []));
}

/**
 * Imports a coded release as CANDIDATES. A law that is not in Law & Standards is skipped and reported (the matrix
 * never creates a law record); a cell that already exists is never overwritten (a person may have changed it).
 */
export async function importRelease(db: Db, rel: Release, actor: Actor = { kind: 'system', name: `import ${rel.release}` }) {
  await syncCodebook(db);
  const cb = codebook(rel.codebook_version);
  if (!cb) throw new LpmError('unknown_codebook', `codebook version ${rel.codebook_version} is not known`);
  const byKey = new Map(cb.provisions.map((p) => [p.key, p]));
  const report = { laws_added: 0, laws_existing: 0, laws_skipped: [] as { law: string; reason: string }[], cells_added: 0, cells_existing: 0, cells_refused: [] as { law: string; provision: string; problems: string[] }[] };
  const misplaced = new Map(releaseQuoteProblems(rel).map((x) => [`${x.law}/${x.provision}`, x.problem]));
  for (const [i, L] of rel.laws.entries()) {
    const l = L.law;
    const rec = (await db.query<{ id: string }>(
      l.record_id ? `SELECT id FROM intel_records WHERE id = $1::uuid AND deleted_at IS NULL AND merged_into IS NULL`
        : `SELECT id FROM intel_records WHERE (left(id::text, 8) = $1 OR public_key = $2) AND deleted_at IS NULL AND merged_into IS NULL`,
      l.record_id ? [l.record_id] : [l.record_id_prefix ?? '', l.record_key ?? ''])).rows;
    if (rec.length !== 1) { report.laws_skipped.push({ law: l.key, reason: 'its Law & Standards record was not found (the matrix never creates a law record)' }); continue; }
    await db.transaction(async (tx) => {
      const had = (await tx.query(`SELECT 1 FROM lpm_laws WHERE id = $1`, [l.key])).rows.length > 0;
      if (!had) {
        await tx.query(`INSERT INTO lpm_laws (id, record_id, short_name, jurisdiction, text_version, language, language_note, source_url, source_note, codebook_version, coded_on, coder, position, record_fingerprint)
          SELECT $1, r.id, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, ${FINGERPRINT} FROM intel_records r WHERE r.id = $2::uuid`,
          [l.key, rec[0]!.id, l.short, l.jurisdiction, l.text_version, l.language, l.language_note ?? null, l.source_url, l.source_note ?? null, cb.version, rel.coded_on, rel.coder, (i + 1) * 10]);
        report.laws_added++;
      } else report.laws_existing++;
      for (const c of L.cells) {
        const p = byKey.get(c.provision);
        const input: CellInput = { value: c.value, structured: c.structured ?? {}, articles: c.articles || null, quote: c.quote || null, quote_language: c.quote ? l.language : null,
          quote_translation: c.translation || null, source_url: l.source_url, coded_on: rel.coded_on, coder: rel.coder, note: c.note || null, second_pass: c.second_pass ?? null };
        const problems = p ? cellProblems(input, p) : ['unknown provision'];
        if (misplaced.has(`${l.key}/${c.provision}`)) problems.push(`Quotation check: ${misplaced.get(`${l.key}/${c.provision}`)}.`);
        if (problems.length) { report.cells_refused.push({ law: l.key, provision: c.provision, problems }); continue; }
        const ins = await tx.query<{ id: string }>(`INSERT INTO lpm_cells (law_id, codebook_version, provision_key, value, structured, articles, quote, quote_language, quote_translation, source_url, coded_on, coder, note, second_pass, created_by_kind)
          VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) ON CONFLICT (law_id, provision_key) DO NOTHING RETURNING id`,
          [l.key, cb.version, c.provision, input.value, JSON.stringify(input.structured ?? {}), input.articles, input.quote, input.quote_language, input.quote_translation, input.source_url, input.coded_on, input.coder, input.note,
            input.second_pass, actor.kind]);
        if (!ins.rows.length) { report.cells_existing++; continue; }
        report.cells_added++;
        await trail(tx, ins.rows[0]!.id, actor, 'imported', [], `release ${rel.release}`);
      }
    });
  }
  return report;
}

// ---------- history ----------

const CELL_SNAP = `jsonb_build_object('value', c.value, 'structured', c.structured, 'articles', c.articles, 'quote', c.quote, 'quote_language', c.quote_language, 'quote_translation', c.quote_translation,
  'source_url', c.source_url, 'coded_on', to_char(c.coded_on, 'YYYY-MM-DD'), 'coder', c.coder, 'note', c.note, 'state', c.state, 'review_note', c.review_note, 'recheck', c.recheck)`;

async function trail(db: Db, cellId: string | number, actor: Actor, action: string, fields: { field: string; from: unknown; to: unknown }[], note?: string | null) {
  await db.query(`INSERT INTO lpm_cell_history (cell_id, version, actor, actor_kind, action, fields, snapshot, note)
    SELECT c.id, c.version, $2, $3, $4, $5::jsonb, ${CELL_SNAP}, $6 FROM lpm_cells c WHERE c.id = $1`, [cellId, actor.name, actor.kind, action, JSON.stringify(fields), note ?? null]);
}

export async function cellHistory(db: Db, cellId: string) {
  return (await db.query(`SELECT id, version, at, actor, actor_kind, action, fields, note FROM lpm_cell_history WHERE cell_id = $1 ORDER BY id DESC LIMIT 200`, [cellId])).rows;
}

// ---------- admin: overview, cells, edits, decisions ----------

const STALE = `(c.state = 'published' AND c.coded_on < current_date - ${STALE_AFTER_DAYS})`;

export async function adminOverview(db: Db) {
  await syncCodebook(db);
  const laws = (await db.query<any>(`SELECT ${LAW_COLS}, l.coder, l.recheck_reason, l.recheck_at, (${RECORD_PUBLIC}) AS record_public, r.state AS record_state,
      (l.record_fingerprint IS DISTINCT FROM ${FINGERPRINT}) AS record_changed,
      (SELECT jsonb_build_object('total', count(*)::int, 'candidate', count(*) FILTER (WHERE c.state = 'candidate')::int, 'published', count(*) FILTER (WHERE c.state = 'published')::int,
         'rejected', count(*) FILTER (WHERE c.state = 'rejected')::int, 'unpublished', count(*) FILTER (WHERE c.state = 'unpublished')::int,
         'recheck', count(*) FILTER (WHERE c.recheck)::int, 'stale', count(*) FILTER (WHERE ${STALE})::int, 'quoted', count(*) FILTER (WHERE coalesce(c.quote, '') <> '')::int,
         'second_pass_changed', count(*) FILTER (WHERE c.second_pass = 'changed')::int)
       FROM lpm_cells c WHERE c.law_id = l.id) AS cells
    FROM lpm_laws l JOIN intel_records r ON r.id = l.record_id ORDER BY l.position, l.id`)).rows;
  const provisions = CURRENT_CODEBOOK.provisions.length;
  const settings = (await db.query<{ public_api: boolean }>(`SELECT public_api FROM lpm_settings`)).rows[0];
  const sum = (k: string) => laws.reduce((n, l) => n + Number(l.cells?.[k] ?? 0), 0);
  return {
    codebook: { version: CURRENT_CODEBOOK.version, title: CURRENT_CODEBOOK.title, released_on: CURRENT_CODEBOOK.released_on, notes: CURRENT_CODEBOOK.notes, provisions: CURRENT_CODEBOOK.provisions, themes: THEMES, values: VALUES,
      problems: codebookProblems(CURRENT_CODEBOOK) },
    laws: laws.map((l) => ({ ...l, expected: provisions, missing: provisions - Number(l.cells?.total ?? 0) })),
    totals: { laws: laws.length, provisions, cells: sum('total'), candidate: sum('candidate'), published: sum('published'), rejected: sum('rejected'), unpublished: sum('unpublished'), recheck: sum('recheck'), stale: sum('stale'),
      quoted: sum('quoted'), expected: laws.length * provisions },
    public_api: settings?.public_api !== false, stale_after_days: STALE_AFTER_DAYS, quote_max: QUOTE_MAX, notice: NOTICE,
  };
}

const ADMIN_CELL = `c.id, c.law_id, c.provision_key, c.codebook_version, c.value, c.structured, c.articles, c.quote, c.quote_language, c.quote_translation, c.source_url, to_char(c.coded_on, 'YYYY-MM-DD') AS coded_on,
  c.coder, c.note, c.second_pass, c.state, c.review_note, c.approved_by_name, c.approved_at, c.recheck, c.recheck_reason, c.recheck_at, c.version, c.created_by_kind, c.updated_at, ${STALE} AS stale`;

export async function adminLaw(db: Db, lawId: string) {
  const law = (await db.query<any>(`SELECT ${LAW_COLS}, l.coder, l.recheck_reason, l.recheck_at, (${RECORD_PUBLIC}) AS record_public, r.state AS record_state FROM lpm_laws l JOIN intel_records r ON r.id = l.record_id WHERE l.id = $1`, [lawId])).rows[0];
  if (!law) throw new LpmError('not_found', 'No such law in the matrix.', 404);
  const cells = (await db.query<any>(`SELECT ${ADMIN_CELL} FROM lpm_cells c JOIN lpm_provisions p ON p.codebook_version = c.codebook_version AND p.key = c.provision_key WHERE c.law_id = $1 ORDER BY p.position`, [lawId])).rows;
  return { law, cells };
}

const EDITABLE = ['value', 'structured', 'articles', 'quote', 'quote_language', 'quote_translation', 'source_url', 'coded_on', 'note'] as const;

/** A person corrects a cell. A published cell stays published under the editor's own name (the editor approves what they wrote). */
export async function updateCell(db: Db, cellId: string, patch: Record<string, unknown>, actor: Actor, reason?: string) {
  if (actor.kind !== 'person' || !actor.staffId) throw new LpmError('person_required', 'Only a signed-in person may change a cell.', 403);
  return db.transaction(async (tx) => {
    const cur = (await tx.query<any>(`SELECT ${ADMIN_CELL} FROM lpm_cells c WHERE c.id = $1 FOR UPDATE`, [cellId])).rows[0];
    if (!cur) throw new LpmError('not_found', 'No such cell.', 404);
    const cb = codebook(cur.codebook_version)!;
    const p = cb.provisions.find((x) => x.key === cur.provision_key)!;
    const next: Record<string, unknown> = {};
    for (const k of EDITABLE) next[k] = k in patch ? (typeof patch[k] === 'string' ? (patch[k] as string).trim() || null : patch[k]) : cur[k];
    if (next.structured == null || typeof next.structured !== 'object' || Array.isArray(next.structured)) next.structured = {};
    if (!next.quote) { next.quote_language = null; next.quote_translation = null; }
    const problems = cellProblems({ ...(next as any), coder: cur.coder }, p);
    if (problems.length) throw new LpmError('invalid', problems.join(' '));
    const fields = EDITABLE.filter((k) => JSON.stringify(next[k] ?? null) !== JSON.stringify(cur[k] ?? null)).map((k) => ({ field: k, from: cur[k] ?? null, to: next[k] ?? null }));
    if (!fields.length) return { changed: false, cell: cur };
    await tx.query(`UPDATE lpm_cells SET value = $2, structured = $3::jsonb, articles = $4, quote = $5, quote_language = $6, quote_translation = $7, source_url = $8, coded_on = $9, note = $10, coder = $11,
        second_pass = NULL, version = version + 1, updated_at = now(),
        approved_by_staff = CASE WHEN state = 'published' THEN $12::uuid ELSE approved_by_staff END, approved_by_name = CASE WHEN state = 'published' THEN $11 ELSE approved_by_name END,
        approved_at = CASE WHEN state = 'published' THEN now() ELSE approved_at END
      WHERE id = $1`, [cellId, next.value, JSON.stringify(next.structured), next.articles, next.quote, next.quote_language, next.quote_translation, next.source_url, next.coded_on, next.note, actor.name, actor.staffId]);
    await trail(tx, cellId, actor, 'edited', fields, reason);
    return { changed: true, cell: (await tx.query<any>(`SELECT ${ADMIN_CELL} FROM lpm_cells c WHERE c.id = $1`, [cellId])).rows[0] };
  });
}

export type Decision = 'approve' | 'reject' | 'unpublish' | 'reopen' | 'recheck_done';
const FROM: Record<Decision, string[]> = { approve: ['candidate'], reject: ['candidate'], unpublish: ['published'], reopen: ['rejected', 'unpublished'], recheck_done: ['candidate', 'published'] };

/**
 * A person's decision on one or more cells. Approval publishes; rejection and unpublishing need a reason;
 * "recheck_done" records that the person read the cell against the current text and clears the flag.
 */
export async function decideCells(db: Db, ids: (string | number)[], decision: Decision, actor: Actor, reason?: string) {
  if (actor.kind !== 'person' || !actor.staffId) throw new LpmError('person_required', 'Only a signed-in person may approve, reject or re-check a cell.', 403);
  if (!FROM[decision]) throw new LpmError('invalid', 'Unknown decision.');
  const why = (reason ?? '').trim();
  if ((decision === 'reject' || decision === 'unpublish') && !why) throw new LpmError('reason_required', 'A reason is required.');
  const list = [...new Set(ids.map(String))].filter((x) => /^\d+$/.test(x));
  if (!list.length) throw new LpmError('invalid', 'No cells given.');
  return db.transaction(async (tx) => {
    const rows = (await tx.query<{ id: string; state: string; recheck: boolean; law_id: string }>(`SELECT id::text, state, recheck, law_id FROM lpm_cells WHERE id = ANY($1::bigint[]) FOR UPDATE`, [list])).rows;
    const ok = rows.filter((r) => FROM[decision].includes(r.state) && (decision !== 'recheck_done' || r.recheck));
    const skipped = list.length - ok.length;
    for (const r of ok) {
      if (decision === 'approve') await tx.query(`UPDATE lpm_cells SET state = 'published', approved_by_staff = $2::uuid, approved_by_name = $3, approved_at = now(), review_note = NULLIF($4, ''), updated_at = now() WHERE id = $1`, [r.id, actor.staffId, actor.name, why]);
      else if (decision === 'reject') await tx.query(`UPDATE lpm_cells SET state = 'rejected', review_note = $2, updated_at = now() WHERE id = $1`, [r.id, why]);
      else if (decision === 'unpublish') await tx.query(`UPDATE lpm_cells SET state = 'unpublished', review_note = $2, updated_at = now() WHERE id = $1`, [r.id, why]);
      else if (decision === 'reopen') await tx.query(`UPDATE lpm_cells SET state = 'candidate', approved_by_staff = NULL, approved_by_name = NULL, approved_at = NULL, updated_at = now() WHERE id = $1`, [r.id]);
      else await tx.query(`UPDATE lpm_cells SET recheck = false, recheck_reason = NULL, recheck_at = NULL, updated_at = now() WHERE id = $1`, [r.id]);
      await trail(tx, r.id, actor, { approve: 'approved', reject: 'rejected', unpublish: 'unpublished', reopen: 'reopened', recheck_done: 'recheck_cleared' }[decision], [], why || null);
    }
    if (decision === 'recheck_done') {
      // A law with no flagged cell left takes the record's current fields as its new baseline.
      await tx.query(`UPDATE lpm_laws l SET recheck_reason = NULL, recheck_at = NULL, updated_at = now(), record_fingerprint = (SELECT ${FINGERPRINT} FROM intel_records r WHERE r.id = l.record_id)
        WHERE l.id = ANY($1::text[]) AND NOT EXISTS (SELECT 1 FROM lpm_cells c WHERE c.law_id = l.id AND c.recheck)`, [[...new Set(ok.map((r) => r.law_id))]]);
    }
    return { done: ok.length, skipped };
  });
}

export async function setPublicApi(db: Db, on: boolean, by: string) {
  await db.query(`UPDATE lpm_settings SET public_api = $1, updated_by = $2, updated_at = now()`, [on, by]);
}
export async function publicApiOn(db: Db) {
  return (await db.query<{ public_api: boolean }>(`SELECT public_api FROM lpm_settings`)).rows[0]?.public_api !== false;
}

// ---------- public reads: approved cells of laws whose record is public ----------

const PUBLIC_CELL = `c.law_id, c.provision_key, c.value, c.structured, c.articles, c.quote, c.quote_language, c.quote_translation, c.source_url, to_char(c.coded_on, 'YYYY-MM-DD') AS coded_on, c.note,
  c.version, c.recheck AS under_recheck, to_char(c.approved_at, 'YYYY-MM-DD') AS approved_on, c.codebook_version`;

export async function publicLaws(db: Db) {
  return (await db.query<any>(`SELECT ${LAW_COLS}, (SELECT count(*)::int FROM lpm_cells c WHERE c.law_id = l.id AND c.state = 'published') AS cells_published
    FROM lpm_laws l JOIN intel_records r ON r.id = l.record_id
    WHERE ${RECORD_PUBLIC} AND EXISTS (SELECT 1 FROM lpm_cells c WHERE c.law_id = l.id AND c.state = 'published') ORDER BY l.position, l.id`)).rows;
}

export async function publicCells(db: Db, f: { laws?: string[]; provisions?: string[] } = {}) {
  const params: unknown[] = [];
  let where = `c.state = 'published' AND ${RECORD_PUBLIC}`;
  if (f.laws) { params.push(f.laws); where += ` AND c.law_id = ANY($${params.length}::text[])`; }
  if (f.provisions) { params.push(f.provisions); where += ` AND c.provision_key = ANY($${params.length}::text[])`; }
  return (await db.query<any>(`SELECT ${PUBLIC_CELL} FROM lpm_cells c JOIN lpm_laws l ON l.id = c.law_id JOIN intel_records r ON r.id = l.record_id
    JOIN lpm_provisions p ON p.codebook_version = c.codebook_version AND p.key = c.provision_key WHERE ${where} ORDER BY l.position, l.id, p.position`, params)).rows;
}

/** A law of the matrix by its key, by the id of its Law & Standards record, or by that record's public key. */
export async function resolveLaw(db: Db, ref: string): Promise<string | null> {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ref);
  const r = (await db.query<{ id: string }>(`SELECT l.id FROM lpm_laws l JOIN intel_records r ON r.id = l.record_id WHERE l.id = $1 OR r.public_key = $1 ${uuid ? 'OR r.id = $1::uuid' : ''} LIMIT 1`, [ref])).rows[0];
  return r?.id ?? null;
}

export const publicCodebook = () => ({ version: CURRENT_CODEBOOK.version, title: CURRENT_CODEBOOK.title, released_on: CURRENT_CODEBOOK.released_on, notes: CURRENT_CODEBOOK.notes, themes: THEMES, values: VALUES,
  provisions: CURRENT_CODEBOOK.provisions.map((p, i) => ({ ...p, position: i + 1 })), quote_max: QUOTE_MAX });
