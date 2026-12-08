// Backfill of AI Incident Map cases (IM-, im_cases; Track B1 of docs/prompts/DATASET-EXCELLENCE-PLAN.md).
//
// planIncidentFill is pure: given the case as stored and the checked lines (check_result pass or verified_via_proxy),
// it decides what may be filled under the map's own rules (docs/codebooks/incident-map.md):
//   - six fields only: the brief fields region, city and investigation_date (migration 191; public only behind
//     `publication.incident_brief_fields_public`), and developer, place and outcome;
//   - a field is filled only when it is empty; a filled field is NEVER overwritten (conflict, for an editor);
//   - investigation_date is YYYY, YYYY-MM or YYYY-MM-DD;
//   - a value that itself says it is not in the source (e.g. "(… not listed in the source)") is not a sourced value and
//     is blocked for an editor, whatever the check said;
//   - place never brings a point: lat/lon stay as they are (a point is set by an editor).
// applyIncidentFill writes the plan through the map's own path (setFields, im_history with a new record version,
// im_changes "updated" for a public field of a published case), marks the fields as edited so the snapshot import never
// overwrites them, and checks that the stored values equal the lines.
import type { Db } from '../../db.js';
import { FIELD_LABELS } from '../../incidents/constants.js';
import { PUBLIC_FIELDS, addChange, addHistory, caseAfter, guardPublished, loadCase, setFields, type FieldDiff } from '../../incidents/store.js';

export interface ImLine { id: string; record_id: string; field: string; value: unknown; quote: string; source_url: string; check_result: string }
export interface ImPlan { fields: Record<string, string>; filled: { line: ImLine; value: string }[]; conflicts: { line: ImLine; existing: unknown }[]; blocked: { line: ImLine; rule: string }[] }

export const IM_FIELDS: Record<string, true> = { region: true, city: true, investigation_date: true, developer: true, place: true, outcome: true };
export const IM_LABELS: Record<string, string> = { ...FIELD_LABELS, region: 'Region', city: 'City', investigation_date: 'Date the investigation opened' };
const isEmpty = (v: unknown) => v == null || (typeof v === 'string' && v.trim() === '');
const PARTIAL_DATE = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/;
const NOT_FROM_SOURCE = /\bnot (listed|stated|named|given|mentioned) (in|by) the source/i;

export function planIncidentFill(cur: Record<string, any>, lines: ImLine[]): ImPlan {
  const plan: ImPlan = { fields: {}, filled: [], conflicts: [], blocked: [] };
  for (const l of lines) {
    const f = l.field;
    if (!IM_FIELDS[f]) { plan.blocked.push({ line: l, rule: `field ${f} is not filled by this importer` }); continue; }
    const value = String(l.value ?? '').trim();
    if (!value) { plan.blocked.push({ line: l, rule: 'no value' }); continue; }
    if (f === 'investigation_date' && !PARTIAL_DATE.test(value)) { plan.blocked.push({ line: l, rule: 'a date is YYYY, YYYY-MM or YYYY-MM-DD' }); continue; }
    if (NOT_FROM_SOURCE.test(value)) { plan.blocked.push({ line: l, rule: 'im_value_from_source: the value itself says part of it is not in the source; an editor decides what the source supports' }); continue; }
    const existing = f in plan.fields ? plan.fields[f] : cur[f];
    if (!isEmpty(existing)) { plan.conflicts.push({ line: l, existing }); continue; }
    plan.fields[f] = value;
    plan.filled.push({ line: l, value });
  }
  return plan;
}

/** Writes the plan for one case (a new version through the map's own path). Null when the case does not exist. */
export async function applyIncidentFill(db: Db, id: string, lines: ImLine[], actor: string, note: string): Promise<ImPlan | null> {
  await db.query(`SELECT 1 FROM im_cases WHERE id = $1 FOR UPDATE`, [id]);
  const cur = await loadCase(db, id);
  if (!cur) return null;
  const plan = planIncidentFill(cur, lines);
  if (!plan.filled.length) return plan;
  // filling an empty field cannot open a checklist item of a published case; the guard is kept as the map's own rule
  guardPublished(cur, caseAfter(cur, plan.fields), {});
  const diff: FieldDiff[] = Object.entries(plan.fields).map(([field, to]) => ({ field, from: cur[field] ?? null, to }));
  const edited = [...new Set([...(cur.edited_fields ?? []), ...Object.keys(plan.fields)])];
  await db.query(`UPDATE im_cases SET edited_fields = $2::text[], edited_at = now(), edited_by = $3 WHERE id = $1`, [id, edited, actor]);
  await setFields(db, id, plan.fields);
  // the WHERE of setFields does not repeat the emptiness test, so the row is checked under its lock (FOR UPDATE above)
  await addHistory(db, id, actor, 'backfilled', diff, note);
  const pub = Object.keys(plan.fields).filter((f) => PUBLIC_FIELDS.includes(f));
  if (cur.state === 'published' && pub.length) {
    await addChange(db, id, 'updated', `Added from the source (not yet reviewed by a person): ${pub.map((f) => (IM_LABELS[f] ?? f).toLowerCase()).join(', ')}.`, actor);
  }
  const after = (await db.query<Record<string, unknown>>(`SELECT * FROM im_cases WHERE id = $1`, [id])).rows[0]!;
  for (const [k, v] of Object.entries(plan.fields)) if (String(after[k] ?? '') !== v) throw new Error(`${id}.${k}: the stored value differs from the line after the write`);
  return plan;
}
