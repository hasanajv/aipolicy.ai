// M2.10 Algorithm Register provenance values (migration 193; docs/ALGORITHM-REGISTER.md "Provenance values").
//
// The derived codes keep their stored basis (source_field, rule, not_coded). A person may confirm or correct one coded
// field of one entry: that is recorded in algo_coding_confirmations (who, when, note, the entry's compared content) and
// read through the view algo_coding_provenance as basis `human_confirmed`. The entry itself is never edited and the
// monthly refresh is unchanged; a confirmation stops applying when the entry's content changes (shown as stale).
// `ai_suggested` exists in the vocabulary for AI suggestions kept apart in ai_operations: none is made (AI is off), and
// a suggestion is never shown as a statement of the source. Internal only until the owner approves the labels.
import type { Db } from '../db.js';
import { POLICY_AREAS, FUNCTIONS, TECHNOLOGIES, AUTOMATION_LEVELS } from './constants.js';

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
  if (!Object.prototype.hasOwnProperty.call(f.codes, code) || ['not_coded', 'not_stated'].includes(code)) throw err('invalid_code', `Not a code of ${field}.`);
  if (!note || note.trim().length < 3) throw err('note_required', 'A note is required.');
  return db.transaction(async (tx) => {
    const s = (await tx.query<any>(`SELECT id, content_hash, ${field} AS code, ${f.basis} AS basis FROM algo_systems WHERE id = $1`, [systemId])).rows[0];
    if (!s) throw err('not_found', 'No such entry.', 404);
    await tx.query(`UPDATE algo_coding_confirmations SET superseded_at = now() WHERE system_id = $1 AND field = $2 AND superseded_at IS NULL`, [systemId, field]);
    const id = (await tx.query<{ id: string }>(`INSERT INTO algo_coding_confirmations (system_id, field, code, previous_code, previous_basis, note, content_hash, confirmed_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [systemId, field, code, s.code, s.basis, note.trim(), s.content_hash, by])).rows[0]!.id;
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
