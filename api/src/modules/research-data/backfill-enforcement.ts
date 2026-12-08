// Backfill of Enforcement & Litigation records (EN-, enf_actions; Track B1 of docs/prompts/DATASET-EXCELLENCE-PLAN.md).
//
// planEnforcementFill is pure: given the record as stored and the checked lines (check_result pass or
// verified_via_proxy), it decides what may be filled under the dataset's own rules (modules/datasets/enforcement,
// migration 067):
//   - a field is filled only when it is empty; a filled field is NEVER overwritten (conflict, for an editor);
//   - dates are YYYY, YYYY-MM or YYYY-MM-DD (a year read from a docket number keeps its basis in the provenance);
//     a decision date is never earlier than the opening date;
//   - the decision fields (decided_on, sanction_type, appeal_status) only for a matter that was decided (the
//     completeness rule of the definition); codes only from the dataset's vocabularies;
//   - "Decision or judgment" means no pending appeal: an appeal coded "lodged" on such a record is held for an editor;
//   - an amount is never filled here: it goes with its currency and the rule that only a decided or paid amount is a
//     sanction, so an editor sets both;
//   - a line the independent check asked to settle before import (hold_reason, e.g. a coding to harmonise) is held;
//   - a date that would change a main date (date_key) already recorded is a conflict for an editor.
// applyEnforcementFill writes the plan through applyCheckCorrections (a new record version, the public change log;
// normalise derives the main date from the decision or opening date, reported as derived) and checks the stored values.
import type { Db } from '../../db.js';
import type { FullRecord } from '../observatory/types.js';
import { APPEAL_STATUS, DECIDED, ENFORCEMENT, SANCTION_TYPE } from '../datasets/enforcement/definition.js';
import { applyCheckCorrections, loadRecord } from '../observatory/store.js';

export interface EnLine {
  id: string; record_id: string; field: string; value: unknown; quote: string; source_url: string; check_result: string; hold_reason?: string | null;
}
export interface EnPlan {
  fields: Record<string, unknown>;
  filled: { line: EnLine; value: string }[]; conflicts: { line: EnLine; existing: unknown }[]; blocked: { line: EnLine; rule: string }[];
  derived: { field: string; from: unknown; to: unknown }[];
}

const isEmpty = (v: unknown) => v == null || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && !v.length);
const DATES = new Set(['opened_on', 'decided_on']);
const DECISION_FIELDS = new Set(['decided_on', 'sanction_type', 'appeal_status']);
export const EN_FIELDS: Record<string, true> = { opened_on: true, decided_on: true, sanction_type: true, appeal_status: true, legal_frameworks: true, sanction_amount: true };
const PARTIAL_DATE = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/;
const day = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : v);
/** A list value as stored and as written in the provenance (one item per line of the source's citation). */
const listOf = (v: unknown): string[] | null => (Array.isArray(v) && v.every((x) => typeof x === 'string' && x.trim()) ? v.map((x: string) => x.trim()) : null);
export const enValueText = (field: string, v: unknown) => (field === 'legal_frameworks' && Array.isArray(v) ? v.join('; ') : String(v).trim());

export function planEnforcementFill(cur: FullRecord & Record<string, any>, lines: EnLine[]): EnPlan {
  const plan: EnPlan = { fields: {}, filled: [], conflicts: [], blocked: [], derived: [] };
  const now = (k: string) => (k in plan.fields ? plan.fields[k] : day(cur[k]));
  const status = String(cur.procedural_status ?? '');
  // the opening date first, so a decision date can be compared with it
  const rank = (f: string) => (f === 'opened_on' ? 0 : 1);
  for (const l of [...lines].sort((a, b) => rank(a.field) - rank(b.field))) {
    const f = l.field;
    if (!EN_FIELDS[f]) { plan.blocked.push({ line: l, rule: `field ${f} is not filled by this importer` }); continue; }
    if (l.hold_reason) { plan.blocked.push({ line: l, rule: `held by the independent check: ${l.hold_reason}` }); continue; }
    if (f === 'sanction_amount') { plan.blocked.push({ line: l, rule: 'an amount is recorded only with its currency and only where it was decided or paid (definition rule "sanction"); an editor sets both' }); continue; }
    if (DECISION_FIELDS.has(f) && !DECIDED.includes(status)) { plan.blocked.push({ line: l, rule: `${f} is shown only for a matter with a decision; the procedural status is ${status || 'empty'}` }); continue; }
    let value: unknown;
    if (f === 'legal_frameworks') {
      const list = listOf(l.value);
      if (!list) { plan.blocked.push({ line: l, rule: 'a legal framework value is a list of the laws as the source cites them' }); continue; }
      value = list;
    } else {
      value = String(l.value).trim();
      if (DATES.has(f) && !PARTIAL_DATE.test(value as string)) { plan.blocked.push({ line: l, rule: 'a date is YYYY, YYYY-MM or YYYY-MM-DD' }); continue; }
      if (f === 'sanction_type' && !((value as string) in SANCTION_TYPE)) { plan.blocked.push({ line: l, rule: `not a sanction code: ${value}` }); continue; }
      if (f === 'appeal_status' && !((value as string) in APPEAL_STATUS)) { plan.blocked.push({ line: l, rule: `not an appeal code: ${value}` }); continue; }
      if (f === 'appeal_status' && value === 'lodged' && status === 'final_decision') { plan.blocked.push({ line: l, rule: 'appeal_pending: "Decision or judgment" means no pending appeal; an editor sets the status to "under appeal" or corrects the appeal' }); continue; }
      if (f === 'decided_on' && !isEmpty(now('opened_on'))) {
        const o = String(now('opened_on')); const d = value as string; const n = Math.min(o.length, d.length);
        if (d.slice(0, n) < o.slice(0, n)) { plan.blocked.push({ line: l, rule: `the decision date ${d} is earlier than the opening date ${o}` }); continue; }
      }
    }
    const existing = now(f);
    if (!isEmpty(existing)) { plan.conflicts.push({ line: l, existing }); continue; }
    // the main date follows from the decision date, else the opening date (normalise): a date that would replace a
    // main date already recorded is a conflict for an editor, never a silent change of a filled field
    if (DATES.has(f) && !isEmpty(cur.date_key)) {
      const key = String((f === 'decided_on' ? value : now('decided_on')) ?? (f === 'opened_on' ? value : now('opened_on')) ?? '');
      if (key && key !== String(day(cur.date_key))) { plan.conflicts.push({ line: l, existing: `main date (date_key) ${String(day(cur.date_key))} would become ${key}` }); continue; }
    }
    plan.fields[f] = value;
    plan.filled.push({ line: l, value: enValueText(f, value) });
  }
  return plan;
}

/** Writes the plan for one record (a new version through the dataset's own path). Null when the record does not exist. */
export async function applyEnforcementFill(db: Db, id: string, lines: EnLine[], actor: string, note: string): Promise<EnPlan | null> {
  const cur = await loadRecord(db, ENFORCEMENT, id) as (FullRecord & Record<string, any>) | null;
  if (!cur) return null;
  const plan = planEnforcementFill(cur, lines);
  if (!plan.filled.length) return plan;
  await applyCheckCorrections(db, ENFORCEMENT, id, { fields: plan.fields }, actor, note, { allowPublished: true });
  const after = await loadRecord(db, ENFORCEMENT, id) as FullRecord & Record<string, any>;
  for (const [k, v] of Object.entries(plan.fields)) {
    if (enValueText(k, day(after[k])) !== enValueText(k, v)) throw new Error(`${id}.${k}: the stored value differs from the line after the write (${JSON.stringify(after[k]).slice(0, 80)})`);
  }
  // fields derived by the dataset's own rule (the main date from the decision or opening date) are reported
  for (const k of ['date_key', 'finding', 'final_status']) if (String(day(cur[k]) ?? '') !== String(day(after[k]) ?? '')) plan.derived.push({ field: k, from: day(cur[k]) ?? null, to: day(after[k]) ?? null });
  return plan;
}
