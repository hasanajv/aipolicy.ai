// The ONE place that builds the status sentence of a duty on the state (design docs/architecture/DESIGN-OVER-TIME-AND-
// STATE-DUTIES.md §3.7 and §7; lead decisions of release 1), so the wording cannot drift between the deadlines page, the
// law page, the strips and the history. Every other component calls statusSentence() or <StatusLine>; none writes a status
// in its own words. Templates: content/state-duties.json `status` (DRAFT).
//   done                         "Done on [date]"                     · no established date: "Done (date not established)"
//   done_after_deadline          "Done on [date], after the deadline of [date]"
//   partly                       "Partly done: [which part]"
//   as_reported_by_commission    "As reported by the European Commission on [date]" (the Commission's page date; else the day it was read)
//   no_official_notice_found     "No official notice found as of [date]." · deadline passed: "The deadline of [date] has passed. No official notice found as of [date]."
//   not_yet_due                  "Not yet due ([deadline])" · no due date: "Every year; no due date stated" or "No due date stated in the text"
//   not_assessed                 "Not yet checked by aipolicy."
// Dates are written at their own precision (a month-only date stays a month). Words that judge a government never
// appear (api/test/state-duties-wording.test.ts); the absence sentence always carries its "as of" date.
import T from '../../content/state-duties.json';

const S = T.status;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const fill = (t, o) => String(t ?? '').replace(/\{(\w+)\}/g, (_, k) => String(o[k] ?? ''));

/** A date at its own precision: "2025", "August 2025", "2 August 2025". */
export function fmtPartial(d) {
  if (!d) return '';
  const s = String(d).slice(0, 10);
  const [y, m, day] = s.split('-');
  if (!m) return y;
  if (!day) return `${MONTHS[Number(m) - 1]} ${y}`;
  return `${Number(day)} ${MONTHS[Number(m) - 1]} ${y}`;
}
/** An ISO 8601 period in words ("P1Y" → "year"). */
export const periodWords = (p) => T.periods[p] ?? String(p ?? '').replace(/^P/, '').toLowerCase();

/** The status sentence of one unit's delivery line (DeliveryOut of the API) under its duty (DutyOut.deadline). */
export function statusSentence(u, deadline) {
  const date = fmtPartial(u.delivered_on), due = fmtPartial(u.due_on), asOf = fmtPartial(u.as_of);
  switch (u.status) {
    case 'done': return u.date_not_established || !u.delivered_on ? S.doneNoDate : fill(S.done, { date });
    case 'done_after_deadline': return fill(S.doneAfter, { date, due });
    case 'partly': return fill(S.partly, { part: u.part_note ?? '' });
    case 'as_reported_by_commission': {
      const on = u.evidence?.page_dated || u.delivered_on;
      return on ? fill(S.commission, { date: fmtPartial(on) }) : fill(S.commissionRead, { date: fmtPartial(u.evidence?.retrieved_at ?? u.as_of) });
    }
    case 'no_official_notice_found': return u.deadline_passed && u.due_on ? fill(S.absencePassed, { due, date: asOf }) : fill(S.absence, { date: asOf });
    case 'not_yet_due':
      if (u.due_on) return fill(S.notYetDue, { due });
      return deadline?.recurrence ? fill(S.recurringNoDate, { period: periodWords(deadline.recurrence) }) : S.noDate;
    default: return S.notAssessed;
  }
}

/** The deadline as the text sets it: a date; the rule and the date computed by aipolicy; a period; none. */
export function deadlineSentence(deadline, D = T.deadline) {
  if (!deadline) return '';
  const date = fmtPartial(deadline.on);
  switch (deadline.kind) {
    case 'absolute': return fill(D.absolute, { date });
    case 'relative': return deadline.on ? fill(D.relative, { rule: deadline.rule_text ?? '', date }) : fill(D.relativeNoDate, { rule: deadline.rule_text ?? '' });
    case 'recurring': return fill(D.recurring, { date, period: periodWords(deadline.recurrence) });
    default: return deadline.recurrence ? fill(D.noneStatedRecurring, { period: periodWords(deadline.recurrence) }) : D.noneStated;
  }
}

/** The status chip's short label (counts and filters): never a sentence about a government. */
export const statusChip = (code) => S.chips[code] ?? S.chips.not_assessed;

export default function StatusLine({ u, deadline, withSource = true }) {
  const ev = withSource && u.evidence;
  const full = statusSentence(u, deadline);
  const sentence = ev ? full.replace(/[.\s]+$/, '') : full;   // "…, [source]" without a stray full stop
  return (
    <span class={`sd-status sd-status--${u.status}`}>
      <span class="sd-status__s">{sentence}</span>
      {ev && <>{', '}<a href={ev.url} target="_blank" rel="noopener noreferrer">{ev.publisher || ev.title || new URL(ev.url).host}</a>{ev.page_dated ? <span class="sd-status__m"> ({fill(T.law.pageDated, { date: fmtPartial(ev.page_dated) })})</span> : null}</>}
      {u.possibly_outdated && u.as_of && <span class="sd-status__m sd-status__old"> {fill(S.outdated, { date: fmtPartial(u.as_of) })}</span>}
    </span>
  );
}
