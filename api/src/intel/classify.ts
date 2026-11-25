// Law & Standards: ONE definition of how a published record is counted (final audit, 26 Nov 2026).
//
// Before this file the landing statistics, the dashboard, the countries index, the country profile and the comparison
// each spelled out their own rule, and the figures drifted apart (drafts 26 against 28, a bill without a status counted
// as a policy and as "proposed", the by-year chart counting on a date the public cannot see). Every public view now
// takes its rule from here, in SQL (aggregates) or in JavaScript (lists), and test/public-figures.test.ts checks that
// the views agree with each other on the same data.
//
// Rules that hold everywhere:
//   * a record without a recorded status is "not recorded": never in force, never a draft, never guidance or a policy;
//   * a draft, a bill or a withdrawn proposal is not law: it is never shown as binding;
//   * a window of "the last N days" is measured on the date of the event, never on the day we recorded it.
import { LEGAL_STATUSES } from './taxonomy.js';

export const PUB = `r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL`;
const statusesOf = (g: string) => Object.entries(LEGAL_STATUSES).filter(([, v]) => v.group === g).map(([k]) => k);
export const PRE = statusesOf('pre'), ADOPTED_ONLY = statusesOf('adopted'), APPLIES = statusesOf('applies'), ENDED = statusesOf('ended');
/** Legal record types that are never counted as law in force: proposals, and soft instruments. */
export const SOFT_LEGAL = ['draft', 'bill', 'government_proposal', 'guidance', 'code_of_practice', 'standard'];
export const sqlIn = (a: readonly string[]) => a.map((x) => `'${x}'`).join(',');

// ---------------------------------------------------------------- the three headline counts (SQL over alias r)
/** "Laws and regulations in force": a binding law-type legal record whose recorded status is an in-force status. */
export const LAW_IN_FORCE = `(r.kind = 'legal' AND coalesce(r.subtype, '') NOT IN (${sqlIn(SOFT_LEGAL)}) AND r.binding IS NOT FALSE AND r.status IN (${sqlIn(APPLIES)}))`;
/** "Drafts": a legal record whose recorded status is before adoption. Not law. */
export const DRAFT = `(r.kind = 'legal' AND r.status IN (${sqlIn(PRE)}))`;
/** "Strategies and policies": a policy record, at any recorded status. */
export const POLICY = `(r.kind = 'policy')`;

// ---------------------------------------------------------------- the same rules for one record (lists and profiles)
export type RecordClass = 'in_force' | 'adopted' | 'pipeline' | 'ended' | 'guidance' | 'not_recorded' | 'other';
type Classified = { kind: string; subtype?: string | null; status?: string | null; binding?: boolean | null };
/** Where a record is listed and counted. `in_force` is LAW_IN_FORCE and `pipeline` is DRAFT, record by record. */
export function recordClass(r: Classified): RecordClass {
  if (r.kind === 'policy' || r.kind === 'research') return 'guidance';
  if (r.kind !== 'legal') return 'other';
  if (!r.status) return 'not_recorded';
  if (PRE.includes(r.status)) return 'pipeline';
  if (ENDED.includes(r.status)) return 'ended';
  const hard = r.binding !== false && !SOFT_LEGAL.includes(r.subtype ?? '');
  if (hard && APPLIES.includes(r.status)) return 'in_force';
  if (hard && ADOPTED_ONLY.includes(r.status)) return 'adopted';
  return 'guidance';   // non-binding instruments, standards and codes of practice that are adopted or in force
}
/** The stage of a legal instrument of any type, from its recorded status alone. */
export const legalStage = (status: string | null | undefined): 'pre' | 'adopted' | 'applies' | 'ended' | 'not_recorded' => (status ? LEGAL_STATUSES[status]?.group ?? 'not_recorded' : 'not_recorded');

/** "Binding" states that law exists: it is given only for an instrument that was adopted (in force or not, or since
 *  repealed or superseded). A proposal recorded as binding would bind if it were adopted, and is marked as that;
 *  a withdrawn proposal or a legal record without a status says nothing about binding force. */
export function publicBinding(r: Classified): { binding: boolean | null; binding_if_adopted: boolean } {
  const stage = legalStage(r.status);
  const law = r.kind !== 'legal' || stage === 'adopted' || stage === 'applies' || r.status === 'repealed' || r.status === 'superseded';
  if (law || r.binding !== true) return { binding: r.binding ?? null, binding_if_adopted: false };
  return { binding: null, binding_if_adopted: stage === 'pre' };
}

// ---------------------------------------------------------------- dates
/** The year of the earliest recorded milestone among the given date columns (YYYY, YYYY-MM or YYYY-MM-DD); NULL when none is recorded. */
export const earliestYear = (cols: string[]) => `(SELECT min(left(x, 4)) FROM unnest(ARRAY[${cols.join(', ')}]) x WHERE x ~ '^[0-9]{4}')`;
/** A development whose EVENT took place in the last `days` days (alias d). The day we recorded it (published_on) is not
 *  the day it happened: a development without an event date is in no window. */
export const eventWithin = (days: number) => `(d.event_on >= to_char(now() - interval '${Math.floor(days)} days', 'YYYY-MM-DD') AND d.event_on <= to_char(now(), 'YYYY-MM-DD'))`;

/** An EU act that applies directly in the member states is a regulation; a directive or a decision is not. The record is
 *  typed as a regulation, or its title cites it the way the Official Journal does ("Regulation (EU) 2024/1689"). */
export const isEuRegulation = (r: { subtype?: string | null; title: string }) => r.subtype === 'regulation' || /\b(Regulation|Directive|Decision) \((?:EU|EC|EEC)\)/.exec(r.title)?.[1] === 'Regulation';
