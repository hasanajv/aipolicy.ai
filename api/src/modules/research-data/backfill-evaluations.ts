// Backfill of Evaluation & Audit records (EV-, evo_evaluations; Track B1 of docs/prompts/DATASET-EXCELLENCE-PLAN.md).
//
// planEvaluationFill is pure: given the record as stored and the checked lines (check_result pass or
// verified_via_proxy), it decides what may be filled under the dataset's own rules (modules/datasets/evaluations,
// migration 120):
//   - a field is filled only when it is empty ("not_stated" in a status or in independence is the missing-value answer
//     a sourced value may replace); a filled field is NEVER overwritten (conflict, for an editor);
//   - a content text ("<key>_text") is filled with its status "stated" and its source; a version tested with
//     version_status "stated" and its source; a test date with tested_status "stated" and its source; a developer with
//     its source; an independence code with its source and the quotation as the text the source states. These
//     companions are set only where they are empty and are reported as derived;
//   - a pass/fail, score or rating (outcome_stated) is never imported: the database records one only with the basis
//     "as stated in the report (checked by a person)" (evo_outcome_never_inferred), and a backfilled value is not yet
//     reviewed by a person. Such a line is blocked and waits for an editor;
//   - results and findings only once the record answers the scope (version, configuration, test date: stated or not
//     stated; evo_result_bound_to_scope); otherwise blocked;
//   - a test date only from the source the record's test period already cites (or with none cited yet);
//   - a developer named the same as the evaluator only where the record is labelled a self-report (evo_self_report_labelled);
//   - every source a filled value comes from is cited on the record (added as a supporting source when missing).
// applyEvaluationFill writes the plan through applyCheckCorrections (a new record version, the public change log) and
// checks that the stored values equal the lines.
import type { Db } from '../../db.js';
import type { FullRecord, ObsSource } from '../observatory/types.js';
import { CONTENTS, EVALUATIONS, INDEPENDENCE } from '../datasets/evaluations/definition.js';
import { applyCheckCorrections, loadRecord } from '../observatory/store.js';

export interface EvLine {
  id: string; record_id: string; field: string; value: unknown; quote: string; source_url: string;
  translation?: string | { text?: string } | null; language?: string | null; check_result: string;
}
export interface EvPlan {
  fields: Record<string, unknown>; sources: ObsSource[] | null;
  filled: { line: EvLine; value: string }[]; conflicts: { line: EvLine; existing: unknown }[]; blocked: { line: EvLine; rule: string }[];
  derived: { field: string; from: unknown; to: unknown }[];
}

const isEmpty = (v: unknown) => v == null || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && !v.length);
const TEXTS = new Set(CONTENTS.map((c) => `${c.key}_text`));
const SCOPE_TEXT: Record<string, string> = { version_tested: 'version', configuration_tested: 'configuration' };
const DATES = new Set(['tested_from', 'tested_to', 'published_on']);
/** Missing-value answers a sourced value may replace. */
const EMPTY_ANSWERS: Record<string, string[]> = {
  independence: ['not_stated'], version_status: ['not_stated'], configuration_status: ['not_stated'], tested_status: ['not_stated'],
  ...Object.fromEntries(CONTENTS.map((c) => [`${c.key}_status`, ['not_stated']])),
};
const open = (field: string, v: unknown) => isEmpty(v) || (EMPTY_ANSWERS[field]?.includes(String(v)) ?? false);
export const EV_FIELDS: Record<string, true> = Object.fromEntries(
  [...TEXTS, ...Object.keys(SCOPE_TEXT), ...DATES, 'developer_name', 'independence', 'outcome_stated'].map((f) => [f, true]));
const PARTIAL_DATE = /^\d{4}(-\d{2}(-\d{2})?)?$/;
const fold = (s: unknown) => String(s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** The kind of a source first cited by a backfilled value, by its address. */
export function evSourceTypeOf(url: string): string {
  if (/algoritmes\.overheid\.nl|open\.canada\.ca\/data\/(dataset|api)/i.test(url) && !/\.pdf($|\?)/i.test(url)) return 'official_register';
  if (/aiverifyfoundation\.sg\/ai-assurance\/case-studies\/?$/i.test(url)) return 'authority_publication';
  return 'evaluation_report';
}

export function planEvaluationFill(cur: FullRecord & Record<string, any>, lines: EvLine[]): EvPlan {
  const plan: EvPlan = { fields: {}, sources: null, filled: [], conflicts: [], blocked: [], derived: [] };
  const now = (k: string) => (k in plan.fields ? plan.fields[k] : cur[k]);
  const sources: ObsSource[] = (cur.sources ?? []).map((s) => ({ ...s }));
  let sourcesChanged = false;
  const cite = (l: EvLine) => {
    if (sources.some((s) => s.url === l.source_url)) return;
    sources.push({ url: l.source_url, source_type: evSourceTypeOf(l.source_url), role: 'supporting', language: l.language ?? null } as ObsSource);
    sourcesChanged = true;
  };
  const companion = (k: string, v: unknown) => {
    if (!open(k, now(k))) return;
    plan.derived.push({ field: k, from: cur[k] ?? null, to: v });
    plan.fields[k] = v;
  };
  // scope answers first (version, test date), then the texts that depend on them
  const rank = (f: string) => (f === 'results_text' || f === 'findings_text' ? 1 : 0);
  for (const l of [...lines].sort((a, b) => rank(a.field) - rank(b.field))) {
    const f = l.field;
    if (!EV_FIELDS[f]) { plan.blocked.push({ line: l, rule: `field ${f} is not filled by this importer` }); continue; }
    if (f === 'outcome_stated') {
      plan.blocked.push({ line: l, rule: 'evo_outcome_never_inferred: a pass/fail, score or rating is recorded only "as stated in the report (checked by a person)"; a backfilled value is not yet reviewed by a person, so an editor confirms it in the report first' });
      continue;
    }
    const value = String(l.value).trim();
    if (DATES.has(f) && !PARTIAL_DATE.test(value)) { plan.blocked.push({ line: l, rule: 'a date is YYYY, YYYY-MM or YYYY-MM-DD' }); continue; }
    if (f === 'independence' && !(value in INDEPENDENCE)) { plan.blocked.push({ line: l, rule: `not an independence code: ${value}` }); continue; }
    if (f === 'independence' && value === 'not_stated') { plan.blocked.push({ line: l, rule: 'not_stated is the missing-value answer, not a value' }); continue; }
    if ((f === 'results_text' || f === 'findings_text') && ['version_status', 'configuration_status', 'tested_status'].some((k) => isEmpty(now(k)))) {
      const open3 = ['version_status', 'configuration_status', 'tested_status'].filter((k) => isEmpty(now(k))).map((k) => (k === 'tested_status' ? 'test date' : k.replace('_status', '')));
      plan.blocked.push({ line: l, rule: `evo_result_bound_to_scope: a result or finding is recorded only once the record says, for the version, configuration and test date, what the report states or that it does not state it (unanswered: ${open3.join(', ')})` });
      continue;
    }
    if ((f === 'tested_from' || f === 'tested_to') && !isEmpty(now('tested_source')) && now('tested_source') !== l.source_url) {
      plan.blocked.push({ line: l, rule: `one test period, one source: the record's test period cites ${String(now('tested_source'))}, this date comes from ${l.source_url}` });
      continue;
    }
    if (f === 'developer_name' && fold(value) === fold(now('evaluator_name')) && now('independence') !== 'self_reported_by_developer') {
      plan.blocked.push({ line: l, rule: 'evo_self_report_labelled: the developer named is the evaluator, so the record must be labelled a self-report; an editor decides' });
      continue;
    }
    const existing = now(f);
    if (!open(f, existing)) { plan.conflicts.push({ line: l, existing }); continue; }
    if (f in SCOPE_TEXT && !open(`${SCOPE_TEXT[f]}_status`, now(`${SCOPE_TEXT[f]}_status`))) { plan.conflicts.push({ line: l, existing: `${SCOPE_TEXT[f]}_status ${String(now(`${SCOPE_TEXT[f]}_status`))}` }); continue; }
    if (TEXTS.has(f) && !open(`${f.slice(0, -5)}_status`, now(`${f.slice(0, -5)}_status`))) { plan.conflicts.push({ line: l, existing: `${f.slice(0, -5)}_status ${String(now(`${f.slice(0, -5)}_status`))}` }); continue; }
    plan.fields[f] = value;
    plan.derived = plan.derived.filter((x) => x.field !== f);
    cite(l);
    if (TEXTS.has(f)) { const key = f.slice(0, -5); companion(`${key}_status`, 'stated'); companion(`${key}_source`, l.source_url); }
    if (f in SCOPE_TEXT) { const key = SCOPE_TEXT[f]!; companion(`${key}_status`, 'stated'); companion(`${key}_source`, l.source_url); }
    if (f === 'tested_from' || f === 'tested_to') { companion('tested_status', 'stated'); companion('tested_source', l.source_url); }
    if (f === 'developer_name') companion('developer_source', l.source_url);
    if (f === 'independence') { companion('independence_source', l.source_url); companion('independence_text', l.quote); }
    plan.filled.push({ line: l, value });
  }
  if (sourcesChanged) plan.sources = sources;
  return plan;
}

/** Writes the plan for one record (a new version through the dataset's own path). Null when the record does not exist. */
export async function applyEvaluationFill(db: Db, id: string, lines: EvLine[], actor: string, note: string): Promise<EvPlan | null> {
  const cur = await loadRecord(db, EVALUATIONS, id) as (FullRecord & Record<string, any>) | null;
  if (!cur) return null;
  const plan = planEvaluationFill(cur, lines);
  if (!plan.filled.length) return plan;
  await applyCheckCorrections(db, EVALUATIONS, id, { fields: plan.fields, ...(plan.sources ? { sources: plan.sources } : {}) }, actor, note, { allowPublished: true });
  const after = await loadRecord(db, EVALUATIONS, id) as FullRecord & Record<string, any>;
  const day = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : v);
  for (const [k, v] of Object.entries(plan.fields)) {
    if (String(day(after[k]) ?? '') !== String(v)) throw new Error(`${id}.${k}: the stored value differs from the line after the write (${JSON.stringify(after[k]).slice(0, 80)})`);
  }
  // fields derived by the dataset's own rule (date_key from the test date or the publication date) are reported
  if (String(day(cur.date_key) ?? '') !== String(day(after.date_key) ?? '')) plan.derived.push({ field: 'date_key', from: day(cur.date_key) ?? null, to: day(after.date_key) ?? null });
  return plan;
}
