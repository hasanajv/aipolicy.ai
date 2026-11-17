// Shared labels and small parts of the Incident Map pages.
export const num = (n) => (typeof n === 'number' ? n.toLocaleString('en-GB') : n ?? '—');
export const STATE = { candidate: ['off', 'Candidate'], in_review: ['work', 'In review'], published: ['ok', 'Published'], rejected: ['bad', 'Rejected'], unpublished: ['new', 'Unpublished'] };
export const GROUP = { established: ['ok', 'Established'], alleged_or_pending: ['work', 'Alleged or pending'], reported: ['info', 'Reported'] };
export const RUN = { queued: ['info', 'Queued'], running: ['work', 'Running'], completed: ['ok', 'Completed'], partial: ['new', 'Partial'], failed: ['bad', 'Failed'] };
export const GRADE = { A: ['ok', 'A'], B: ['info', 'B'], C: ['off', 'C'] };
export const Pill = ({ map, v, title }) => { const m = map[v] ?? ['off', v ?? '—']; return <span class={`pill pill--${m[0]}`} title={title}>{m[1]}</span>; };
export const Stat = ({ label, value, sub, warn }) => <div class="card card__pad stat"><span>{label}</span><strong class={warn ? 'is-red' : ''}>{typeof value === 'number' ? num(value) : value ?? '—'}</strong>{sub && <small class="muted">{sub}</small>}</div>;
export const IM_ERRORS = {
  checklist_open: 'The checklist has open items.', wrong_state: 'That step is not possible in the case’s current state. Reload the page.', key_taken: 'Another case already uses that key.',
  reason_required: 'Please write a short reason. It is kept in the case’s history.', use_status_change: 'Change the legal status with “Change legal status”, which asks for its source.',
  was_published: 'A case that was public is unpublished, not deleted.', already_there: 'That address is already in the list.', nothing_pending: 'There is nothing to apply any more.', not_found: 'Not found. It may have been removed.',
  invalid: 'Please check the fields: a value is not in the expected form.',
};
