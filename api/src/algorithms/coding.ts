// M2.10 Algorithm Register provenance values (migration 193; docs/ALGORITHM-REGISTER.md "Provenance values").
//
// The derived codes keep their stored basis (source_field, rule, not_coded). A person may confirm or correct one coded
// field of one entry: that is recorded in algo_coding_confirmations (who, when, note, the entry's compared content) and
// read through the view algo_coding_provenance as basis `human_confirmed`. The entry itself is never edited and the
// monthly refresh is unchanged; a confirmation stops applying when the entry's content changes (shown as stale).
// `ai_suggested` exists in the vocabulary for AI suggestions kept apart in ai_operations: none is made (AI is off), and
// a suggestion is never shown as a statement of the source.
//
// Since 24 Nov 2026 (owner: "Hide until a person checks"; migration 205) a keyword-rule code of policy area, function or
// role in decisions is public only once a person has confirmed it here: `reviewList` is the admin's list of those codes.
// A confirmation stays current while the entry's compared content OR the source's own text (algo_source_hash) is the
// one confirmed, so re-deriving the codes with corrected rules does not undo a person's check.
// `applyCodingConfirmations` records the corrections of the source audit of 24 Nov 2026
// (api/data/algorithm-register/coding-confirmations-2026-11-24.json) through confirmCoding after every snapshot import,
// so a fresh import keeps them; it never overrides a later decision of a person.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { POLICY_AREAS, FUNCTIONS, TECHNOLOGIES, AUTOMATION_LEVELS, countryName, labelOf } from './constants.js';

export const PROVENANCE_VALUES = ['source_field', 'rule', 'not_coded', 'extracted', 'ai_suggested', 'human_confirmed'] as const;
/** Admin labels (internal wording). Public labels: site/src/content/drafts/public-fields.json (approved 24 Nov 2026, A5.1). */
export const PROVENANCE_ADMIN_LABELS: Record<(typeof PROVENANCE_VALUES)[number], string> = {
  source_field: 'Mapped from the source’s own category', rule: 'Keyword rule on the source text', not_coded: 'Not coded',
  extracted: 'Extracted from a structured source field', ai_suggested: 'Suggested by AI (a suggestion, not a source statement)', human_confirmed: 'Confirmed by a person',
};
export const CODED_FIELDS: Record<string, { basis: string; codes: Record<string, unknown> }> = {
  policy_area: { basis: 'policy_area_basis', codes: POLICY_AREAS }, function: { basis: 'function_basis', codes: FUNCTIONS },
  technology: { basis: 'technology_basis', codes: TECHNOLOGIES }, automation_level: { basis: 'automation_basis', codes: AUTOMATION_LEVELS },
};
const err = (code: string, message: string, status = 400) => Object.assign(new Error(message), { code, status });

export async function confirmCoding(db: Db, systemId: string, field: string, code: string, note: string, by: string) {
  const f = CODED_FIELDS[field];
  if (!f) throw err('invalid_field', 'Only policy area, function, technology and role in decisions can be confirmed.');
  // "Not stated" / "not coded" may be confirmed too (24 Nov 2026): a person records that the register states no value, which
  // replaces a keyword-rule code. Each field accepts only its own empty code (role and technology: not_stated; policy area and function: not_coded).
  if (!Object.prototype.hasOwnProperty.call(f.codes, code)) throw err('invalid_code', `Not a code of ${field}.`);
  if (!note || note.trim().length < 3) throw err('note_required', 'A note is required.');
  return db.transaction(async (tx) => {
    const s = (await tx.query<any>(`SELECT id, content_hash, algo_source_hash(algo_systems) AS source_hash, ${field} AS code, ${f.basis} AS basis FROM algo_systems WHERE id = $1`, [systemId])).rows[0];
    if (!s) throw err('not_found', 'No such entry.', 404);
    await tx.query(`UPDATE algo_coding_confirmations SET superseded_at = now() WHERE system_id = $1 AND field = $2 AND superseded_at IS NULL`, [systemId, field]);
    const id = (await tx.query<{ id: string }>(`INSERT INTO algo_coding_confirmations (system_id, field, code, previous_code, previous_basis, note, content_hash, source_hash, confirmed_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [systemId, field, code, s.code, s.basis, note.trim(), s.content_hash, s.source_hash, by])).rows[0]!.id;
    return { id: Number(id), system_id: systemId, field, code, previous: { code: s.code, basis: s.basis } };
  });
}

export async function codingProvenance(db: Db, systemId: string) {
  const rows = (await db.query<any>(`SELECT field, stored_code, stored_basis, confirmed_code, confirmed_by, confirmed_at, confirmation_note, confirmation_stale, code, basis FROM algo_coding_provenance WHERE system_id = $1 ORDER BY field`, [systemId])).rows;
  return rows.map((r) => ({ ...r, confirmed_at: r.confirmed_at ? new Date(r.confirmed_at).toISOString() : null, basis_label: PROVENANCE_ADMIN_LABELS[r.basis as keyof typeof PROVENANCE_ADMIN_LABELS] ?? r.basis }));
}

export async function provenanceTotals(db: Db) {
  const rows = (await db.query<any>(`SELECT field, basis, count(*)::int AS n FROM algo_coding_provenance GROUP BY 1, 2 ORDER BY 1, 2`)).rows;
  const out: Record<string, Record<string, number>> = {};
  for (const r of rows) (out[r.field] ??= {})[r.basis] = r.n;
  return { by_field: out, labels: PROVENANCE_ADMIN_LABELS, ai_suggestions: Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ai_operations WHERE task LIKE 'register.%'`)).rows[0]!.n) };
}

// ---------------------------------------------------------------- the admin's review list (24 Nov 2026)
/** The fields whose keyword-rule codes are withheld from the public until a person checks them. */
export const REVIEW_FIELDS = ['policy_area', 'function', 'automation_level'] as const;
const REVIEW_PAGE = 25;
const clipText = (v: string | null, n: number) => (v == null ? null : Array.from(v).length > n ? `${Array.from(v).slice(0, n).join('')} […]` : v);
const likeOf = (q: string) => `%${q.toLowerCase().replace(/[%_\\]/g, (m) => '\\' + m)}%`;

/**
 * Codes of one field that are not public because no person has checked them (stored basis rule or ai_suggested and no
 * current confirmation), with a confirmation that went stale shown as such. Public entries first; `q` searches the
 * name, the body and the id; `source` keeps one source.
 */
export async function reviewList(db: Db, o: { field?: string; source?: string; q?: string; page?: number } = {}) {
  const field = (REVIEW_FIELDS as readonly string[]).includes(o.field ?? '') ? o.field! : 'automation_level';
  const f = CODED_FIELDS[field]!;
  const pub = field === 'automation_level' ? 'automation_basis' : `${field}_basis`;
  const params: unknown[] = [field];
  const where = [`pc.${pub} = 'not_checked'`];
  if (o.source && /^[a-z0-9-]{2,60}$/.test(o.source)) { params.push(o.source); where.push(`s.source_id = $${params.length}`); }
  const q = o.q?.trim().slice(0, 120);
  if (q) { params.push(likeOf(q)); where.push(`(lower(s.name_original) LIKE $${params.length} OR lower(s.public_body) LIKE $${params.length} OR lower(s.id) LIKE $${params.length})`); }
  const from = `FROM algo_systems s JOIN algo_public_coding pc ON pc.system_id = s.id JOIN algo_sources src ON src.id = s.source_id
    LEFT JOIN algo_coding_confirmations c ON c.system_id = s.id AND c.field = $1 AND c.superseded_at IS NULL WHERE ${where.join(' AND ')}`;
  const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n ${from}`, params)).rows[0]!.n;
  const page = Math.min(Math.max(1, Math.floor(o.page ?? 1)), Math.max(1, Math.ceil(total / REVIEW_PAGE)));
  const rows = (await db.query<any>(`SELECT s.id, s.name_original, s.public_body, s.jurisdiction, s.source_id, src.name AS source_name, s.entry_url, s.language, s.description_original, s.human_oversight_original,
      s.src_category, s.${field} AS code, s.${f.basis} AS basis, s.hidden_at, s.withdrawn_at, c.code AS stale_code, c.confirmed_by AS stale_by, c.confirmed_at AS stale_at
    ${from} ORDER BY (s.hidden_at IS NULL AND s.withdrawn_at IS NULL) DESC, s.source_id, s.id LIMIT ${REVIEW_PAGE} OFFSET ${(page - 1) * REVIEW_PAGE}`, params)).rows;
  const counts = (await db.query<any>(`SELECT count(*) FILTER (WHERE pc.policy_area_basis = 'not_checked')::int AS policy_area, count(*) FILTER (WHERE pc.function_basis = 'not_checked')::int AS function,
      count(*) FILTER (WHERE pc.automation_basis = 'not_checked')::int AS automation_level FROM algo_systems s JOIN algo_public_coding pc ON pc.system_id = s.id`)).rows[0];
  // The field's empty code ("not stated" / "not coded") is offered last: the register states no value.
  const options = (codes: Record<string, unknown>) => Object.entries(codes).sort(([a], [b]) => Number(['not_coded', 'not_stated'].includes(a)) - Number(['not_coded', 'not_stated'].includes(b)))
    .map(([code, label]) => ({ code, label: String(label) }));
  return {
    field, total, page, pageSize: REVIEW_PAGE, pages: Math.ceil(total / REVIEW_PAGE), to_check: counts,
    codes: Object.fromEntries(REVIEW_FIELDS.map((k) => [k, options(CODED_FIELDS[k]!.codes)])),
    items: rows.map((r) => ({ id: r.id, name: r.name_original, public_body: r.public_body, country: r.jurisdiction, country_name: countryName(r.jurisdiction), source_id: r.source_id, source_name: r.source_name,
      entry_url: r.entry_url, language: r.language, description: clipText(r.description_original, 1200), human_oversight: clipText(r.human_oversight_original, 600), src_category: r.src_category,
      code: r.code, label: labelOf(f.codes as Record<string, string>, r.code), basis: r.basis, public: !r.hidden_at && !r.withdrawn_at,
      stale_confirmation: r.stale_code ? { code: r.stale_code, by: r.stale_by, at: r.stale_at ? new Date(r.stale_at).toISOString() : null } : null })),
  };
}

// ---------------------------------------------------------------- recorded corrections, applied after an import
export const CODING_CONFIRMATIONS_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../data/algorithm-register/coding-confirmations-2026-11-24.json');
interface ConfirmationFile { confirmed_by: string; replaces_confirmations_by?: string[]; note_prefix: string; items: { id: string; field: string; code: string; evidence: string }[] }

/**
 * Records each confirmation of the file through confirmCoding: an item is skipped when its entry is not in the register,
 * when the current confirmation already has the file's code and note, or when anyone other than the file's author (or
 * the earlier authors it names in `replaces_confirmations_by`) has ever confirmed that entry and field — a person's
 * decision is never overridden. An earlier confirmation by the file's own authors with another code or note is
 * superseded (the revised audit values replace the first ones). Returns what was done.
 */
export async function applyCodingConfirmations(db: Db, file = CODING_CONFIRMATIONS_FILE) {
  const out = { applied: 0, already: 0, kept_person: 0, missing: [] as string[] };
  if (!fs.existsSync(file)) return out;
  const data = JSON.parse(fs.readFileSync(file, 'utf8')) as ConfirmationFile;
  const ours = [data.confirmed_by, ...(data.replaces_confirmations_by ?? [])];
  for (const it of data.items) {
    if (!(await db.query(`SELECT 1 FROM algo_systems WHERE id = $1`, [it.id])).rows.length) { out.missing.push(it.id); continue; }
    const note = `${data.note_prefix}${it.evidence}`;
    const seen = (await db.query<{ confirmed_by: string; code: string; note: string; current: boolean }>(`SELECT confirmed_by, code, note, superseded_at IS NULL AS current
      FROM algo_coding_confirmations WHERE system_id = $1 AND field = $2`, [it.id, it.field])).rows;
    if (seen.some((c) => !ours.includes(c.confirmed_by))) { out.kept_person++; continue; }
    if (seen.some((c) => c.current && c.confirmed_by === data.confirmed_by && c.code === it.code && c.note === note)) { out.already++; continue; }
    await confirmCoding(db, it.id, it.field, it.code, note, data.confirmed_by);
    out.applied++;
  }
  return out;
}
