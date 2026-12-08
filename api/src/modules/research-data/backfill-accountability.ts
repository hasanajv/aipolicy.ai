// Backfill of Accountability & Remedy records (AM-, acc_mechanisms; Track B1 of docs/prompts/DATASET-EXCELLENCE-PLAN.md).
//
// planAccountabilityFill is pure: given the record as stored and the checked lines (check_result pass or
// verified_via_proxy), it decides what may be filled under the dataset's own rules (modules/datasets/accountability):
//   - a field is filled only when it is empty ("not_stated" in formal_status is the missing-value answer); a filled field
//     is NEVER overwritten (conflict, for an editor);
//   - a content text ("<key>_text") is filled with its status "stated" and its source, the evidence of use with its status
//     and source, a named institution with its status and source, a named law with the status "named" and its source;
//     these companions are only set where they are empty and are reported as derived;
//   - an instrument date ("event.<type>") is added as an event of that type only when the record has none of that type;
//   - the main date (date_key) is never the day a source was read (definition.ts, final audit 26 Nov 2026): such a line
//     is blocked;
//   - a remedy type only with a stated "Remedies and possible outcomes"; a number of uses, its unit and period only from
//     the same source as the record's evidence of use (the rule "evidence of use only with its source and period");
//   - a law named only on the page cited for the practice is not made the legal basis (acc_practice_separate_from_law);
//   - every source a filled value comes from is cited on the record (added as a supporting source when missing).
// applyAccountabilityFill writes the plan through applyCheckCorrections (a new record version, the public change log)
// and checks that the stored values equal the lines.
import type { Db } from '../../db.js';
import type { FullRecord, ObsEvent, ObsSource } from '../observatory/types.js';
import { ACCOUNTABILITY, CONTENTS, EVENT_TYPES, REMEDY_TYPES } from '../datasets/accountability/definition.js';
import { applyCheckCorrections, loadRecord } from '../observatory/store.js';

export interface AccLine {
  id: string; record_id: string; field: string; value: unknown; quote: string; source_url: string;
  translation?: string | { text?: string } | null; language?: string | null; check_result: string;
}
export interface AccPlan {
  fields: Record<string, unknown>; events: ObsEvent[] | null; sources: ObsSource[] | null;
  filled: { line: AccLine; value: string }[]; conflicts: { line: AccLine; existing: unknown }[]; blocked: { line: AccLine; rule: string }[];
  derived: { field: string; from: unknown; to: unknown }[];
}

const isEmpty = (v: unknown) => v == null || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && !v.length);
/** Missing-value answers of a field that a sourced value may replace. */
const EMPTY_ANSWERS: Record<string, string[]> = {
  formal_status: ['not_stated'], institution_status: ['not_stated'], legal_basis_status: ['not_checked'], use_status: ['not_stated'],
  ...Object.fromEntries(CONTENTS.map((c) => [`${c.key}_status`, ['not_stated']])),
};
const open = (field: string, v: unknown) => isEmpty(v) || (EMPTY_ANSWERS[field]?.includes(String(v)) ?? false);
const TEXTS = new Set(CONTENTS.map((c) => `${c.key}_text`));
const USE_DETAIL = new Set(['use_count', 'use_unit', 'use_period_from', 'use_period_to']);
const PLAIN = new Set(['jurisdiction', 'legal_basis_provision', 'formal_status', 'formal_status_source', 'use_text', 'use_source', 'institution_name', 'legal_basis_instrument', 'remedy_types', ...TEXTS, ...USE_DETAIL]);
export const ACC_FIELDS: Record<string, true> = Object.fromEntries([...PLAIN, 'date_key', ...Object.keys(EVENT_TYPES).map((t) => `event.${t}`)].map((f) => [f, true]));
const PARTIAL_DATE = /^\d{4}(-\d{2}(-\d{2})?)?$/;

/** The kind of a source first cited by a backfilled value: by the address of an official text, or by the field it supports. */
export function sourceTypeOf(url: string, field: string): string {
  if (/publications\.europa\.eu\/resource\/celex|eur-lex\.europa\.eu|sso\.agc\.gov\.sg\/Act|legisquebec\.gouv\.qc\.ca|\/regulations\/pdf\/|legislation\.gov\.uk|wetten\.overheid\.nl|legifrance\.gouv\.fr|normattiva\.it/i.test(url)) return 'official_legal_text';
  if (/officielebekendmakingen\.nl|gazette|journal-officiel|gazzettaufficiale/i.test(url)) return 'official_gazette';
  if (USE_DETAIL.has(field) || field === 'use_text' || field === 'use_source') return 'annual_report';
  return 'institution_page';
}
const translationOf = (t: AccLine['translation']) => (t == null ? null : typeof t === 'string' ? t : t.text ?? null);
const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
/** The order lines are planned in: texts and sources before what depends on them (remedy types, numbers of uses). */
const rank = (f: string) => (f === 'remedy_types' || USE_DETAIL.has(f) ? 2 : f === 'use_source' || f === 'use_text' ? 1 : 0);

export function planAccountabilityFill(cur: FullRecord & Record<string, any>, input: AccLine[]): AccPlan {
  const lines = [...input].sort((a, b) => rank(a.field) - rank(b.field));
  const plan: AccPlan = { fields: {}, events: null, sources: null, filled: [], conflicts: [], blocked: [], derived: [] };
  const now = (k: string) => (k in plan.fields ? plan.fields[k] : cur[k]);
  const events: ObsEvent[] = (cur.events ?? []).map((e) => ({ ...e }));
  const sources: ObsSource[] = (cur.sources ?? []).map((s) => ({ ...s }));
  let eventsChanged = false, sourcesChanged = false;
  const cite = (l: AccLine) => {
    let i = sources.findIndex((s) => s.url === l.source_url);
    if (i < 0) {
      sources.push({ url: l.source_url, source_type: sourceTypeOf(l.source_url, l.field), role: 'supporting', language: l.language ?? null } as ObsSource);
      i = sources.length - 1; sourcesChanged = true;
    }
    return i;
  };
  const companion = (k: string, v: unknown) => {
    if (!open(k, now(k))) return;
    plan.derived.push({ field: k, from: cur[k] ?? null, to: v });
    plan.fields[k] = v;
  };
  // the evidence of use the record will carry (existing, or filled by a passed line of this batch)
  const useSourceLine = lines.find((l) => l.field === 'use_source');
  const useTextLine = lines.find((l) => l.field === 'use_text');
  const finalUseSource = !isEmpty(cur.use_source) ? String(cur.use_source) : useSourceLine && useTextLine && open('use_text', cur.use_text) ? String(useSourceLine.value) : null;

  for (const l of lines) {
    const f = l.field;
    if (f === 'date_key') { plan.blocked.push({ line: l, rule: 'acc_main_date_not_check_day: the main date of a mechanism is never the day a source was read (definition.ts, final audit 26 Nov 2026); the dates of the instrument are its events' }); continue; }
    if (f.startsWith('event.')) {
      const type = f.slice(6);
      if (!(type in EVENT_TYPES)) { plan.blocked.push({ line: l, rule: `unknown event type ${type}` }); continue; }
      const value = String(l.value);
      if (!PARTIAL_DATE.test(value)) { plan.blocked.push({ line: l, rule: 'an event date is YYYY, YYYY-MM or YYYY-MM-DD' }); continue; }
      const same = events.find((e) => e.event_type === type);
      if (same) { plan.conflicts.push({ line: l, existing: `${type} ${same.date ?? '(no date)'}` }); continue; }
      const idx = cite(l);
      const said = translationOf(l.translation) ?? l.quote;
      events.push({ date: value, event_type: type, description: short(`${EVENT_TYPES[type]!.label} (the source states: "${short(said, 300)}")`, 600), source_index: idx });
      eventsChanged = true;
      plan.filled.push({ line: l, value });
      continue;
    }
    if (!PLAIN.has(f)) { plan.blocked.push({ line: l, rule: `field ${f} is not filled by this importer` }); continue; }
    const value: unknown = f === 'use_count' ? Number(l.value) : f === 'remedy_types' ? (Array.isArray(l.value) ? l.value.map(String) : [String(l.value)]) : String(l.value);
    if (f === 'use_count' && !Number.isFinite(value as number)) { plan.blocked.push({ line: l, rule: 'use_count is not a number' }); continue; }
    if (f === 'remedy_types') {
      const bad = (value as string[]).filter((c) => !(c in REMEDY_TYPES));
      if (bad.length) { plan.blocked.push({ line: l, rule: `not a remedy type code: ${bad.join(', ')}` }); continue; }
      if (now('remedies_status') !== 'stated') { plan.blocked.push({ line: l, rule: 'remedy types only when "Remedies and possible outcomes" is stated' }); continue; }
    }
    if (USE_DETAIL.has(f) && (!finalUseSource || finalUseSource !== l.source_url)) {
      plan.blocked.push({ line: l, rule: `evidence of use only with its source: the record's evidence of use ${finalUseSource ? `comes from ${finalUseSource}` : 'has no checked source'}, this value from ${l.source_url}` });
      continue;
    }
    // the law is not evidence of practice (constraint acc_practice_separate_from_law): a law named only on the page that
    // documents the practice does not become the record's legal basis; an editor cites the official text
    if (f === 'legal_basis_instrument' && open('legal_basis_source', now('legal_basis_source')) && l.source_url === now('practical_source')) {
      plan.blocked.push({ line: l, rule: 'acc_practice_separate_from_law: the law is named on the page cited for the practical availability; its source must be the official text' });
      continue;
    }
    const existing = now(f);
    const same = JSON.stringify(existing) === JSON.stringify(value);
    if (!open(f, existing) && !(f in plan.fields && same)) { plan.conflicts.push({ line: l, existing }); continue; }
    plan.fields[f] = value;
    plan.derived = plan.derived.filter((x) => x.field !== f);   // a companion later given by its own line is a filled value
    cite(l);
    if (TEXTS.has(f)) { const key = f.slice(0, -5); companion(`${key}_status`, 'stated'); companion(`${key}_source`, l.source_url); }
    if (f === 'use_text') { companion('use_status', 'stated'); companion('use_source', l.source_url); }
    if (f === 'institution_name') { companion('institution_status', 'named'); companion('institution_source', l.source_url); }
    if (f === 'legal_basis_instrument') { companion('legal_basis_status', 'named'); companion('legal_basis_source', l.source_url); }
    if (f === 'formal_status') companion('formal_status_source', l.source_url);
    plan.filled.push({ line: l, value: Array.isArray(value) ? value.join(', ') : String(value) });
  }
  if (eventsChanged) plan.events = events;
  if (sourcesChanged) plan.sources = sources;
  return plan;
}

/** Writes the plan for one record (a new version through the dataset's own path). Null when the record does not exist. */
export async function applyAccountabilityFill(db: Db, id: string, lines: AccLine[], actor: string, note: string): Promise<AccPlan | null> {
  const cur = await loadRecord(db, ACCOUNTABILITY, id) as (FullRecord & Record<string, any>) | null;
  if (!cur) return null;
  const plan = planAccountabilityFill(cur, lines);
  if (!plan.filled.length) return plan;
  await applyCheckCorrections(db, ACCOUNTABILITY, id, { fields: plan.fields, ...(plan.sources ? { sources: plan.sources } : {}), ...(plan.events ? { events: plan.events } : {}) }, actor, note, { allowPublished: true });
  const after = await loadRecord(db, ACCOUNTABILITY, id) as FullRecord & Record<string, any>;
  for (const [k, v] of Object.entries(plan.fields)) {
    if (JSON.stringify(after[k] ?? null) !== JSON.stringify(v)) throw new Error(`${id}.${k}: the stored value differs from the line after the write (${JSON.stringify(after[k]).slice(0, 80)})`);
  }
  for (const f of plan.filled.filter((x) => x.line.field.startsWith('event.'))) {
    if (!after.events.some((e: ObsEvent) => e.event_type === f.line.field.slice(6) && e.date === f.value)) throw new Error(`${id}.${f.line.field}: the event was not stored`);
  }
  return plan;
}
