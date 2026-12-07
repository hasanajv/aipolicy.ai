// Where to turn — the database page (Monday prompt of 7 Dec 2026, Phase 2 A): its charts (where the routes are, kinds of
// authority) and the explorer (dbviz/ObsDatabase.jsx). Reads /v1/where-to-turn/stats and /records, published only.
// A field the sources do not address reads "not stated" (never "no"); the database is not legal advice.
import T from '../../content/where-to-turn.json';
import ObsDatabase, { fieldOf, countryItems } from '../dbviz/ObsDatabase.jsx';
import { Panel, Bars, CountMap } from '../dbviz/Charts.jsx';
import { W, fmtDate } from '../dbviz/lib.js';

const E = T.explorer, C = T.common, V = E.charts, CH = W.chart;
const t = (f) => ({ head: [f?.label ?? '', CH.count], rows: (f?.values ?? []).map((v) => [v.label, v.n]) });

function charts({ stats, pick, active }) {
  const at = fieldOf(stats, 'authority_type');
  return (
    <div class="dv-row dv-row--map">
      <Panel id="wt-map" title={V.map} sub={V.mapSub} method={`${CH.absenceNote} ${CH.coverageNote}`} table={{ head: [CH.country, CH.count], rows: stats.by_country.map((c) => [c.label, c.n]) }}>
        <CountMap items={countryItems(stats)} onPick={(c) => pick('country', c)} active={active('country')} />
      </Panel>
      <Panel id="wt-type" title={V.byType} sub={V.byTypeSub} method={`${V.method} ${C.standingNote}`} table={t(at)}>
        <Bars items={(at?.values ?? []).filter((v) => v.n).sort((a, b) => b.n - a.n)} total={stats.total} onPick={(c) => pick('authority_type', c)} active={active('authority_type')} />
      </Panel>
    </div>
  );
}

const F = T.record.fields;
const CFG = {
  dataset: 'where-to-turn', api: '/v1/where-to-turn', base: '/where-to-turn/', T, dated: false,
  standingNote: E.standingNote, tableNote: C.standingNote,
  filters: [{ name: 'authority_type', label: E.filters.type }],
  columns: [
    { label: E.columns.route, cell: (r) => r.authority_name && <div class="dv-rows__sub">{r.authority_name}</div> },
    { label: E.columns.type, when: (has) => has('authority_type'), cell: (r) => r.authority_type_label },
    { label: E.columns.cost, when: (has) => has('cost'), cell: (r) => r.cost ?? C.notStated },
    { label: E.columns.country, cell: (r) => [r.country_name, r.subnational_unit].filter(Boolean).join(' · ') },
  ],
  chips: (r) => [r.labels?.authority_type && { label: r.labels.authority_type }].filter(Boolean),
  facts: (r) => [[F.authority, r.authority_name], [F.type, r.labels?.authority_type], [F.law, [r.legal_basis_law, r.legal_basis_article].filter(Boolean).join(', ')], [F.channel, r.channel],
    [F.cost, r.cost], [F.deadline, r.deadline_to_complain], [F.statusAsOf, r.date_retrieved && fmtDate(r.date_retrieved)]],
  charts,
};
export default function WhereToTurnExplorer() { return <ObsDatabase cfg={CFG} />; }
