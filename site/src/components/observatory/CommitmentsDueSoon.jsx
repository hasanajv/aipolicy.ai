// Commitments Tracker — "Due soon" and "Recently checked" (Monday prompt of 7 Dec 2026, Phase 10 A), from records only:
// GET /v1/commitments-tracker/due-soon (published promises, public status: a "not kept" not yet accepted by a person shows
// as "not yet assessed"). Nothing is shown while the API is not reachable. Same rules for every organisation.
import T from '../../content/debates.json';
import { useApi } from './lib.js';
import { fmtDate } from '../dbviz/lib.js';

const D = T.commitments;
const BASE = '/observatories/frontier-ai-commitments/commitments/';
const day = (d) => (d ? (/^\d{4}-\d{2}-\d{2}$/.test(d) ? fmtDate(d) : d) : '');

function List({ items, kind }) {
  if (!items?.length) return <p class="dv-muted">{D.none}</p>;
  return (
    <ul class="ct-due" data-due={kind}>
      {items.map((r) => (
        <li key={r.id}>
          <a href={`${BASE}record/?id=${encodeURIComponent(r.id)}`}>{r.organisation_name}: {r.promise_summary || r.instrument_name}</a>
          <span class="dv-muted"> · {r.status_label}{kind === 'due' ? ` · ${D.checkBy} ${day(r.check_by_date)}${r.overdue ? ` (${D.overdue})` : ''}` : ` · ${D.assessed} ${day(r.date_assessed)}`}{r.extended_to ? ` · ${D.extendedTo} ${day(r.extended_to)}` : ''}</span>
        </li>
      ))}
    </ul>
  );
}

export default function CommitmentsDueSoon() {
  const { data, error } = useApi('/v1/commitments-tracker/due-soon');
  if (error || !data) return null;
  return (
    <div class="dv-row" data-commitments-due>
      <section class="hb-section">
        <h2 class="hb-h2">{D.dueSoon}</h2>
        <p class="hb-sub">{D.dueSoonNote}</p>
        <List items={data.due} kind="due" />
      </section>
      <section class="hb-section">
        <h2 class="hb-h2">{D.recent}</h2>
        <p class="hb-sub">{D.recentNote}</p>
        <List items={data.recent} kind="recent" />
      </section>
    </div>
  );
}
