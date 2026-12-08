// Public AI Procurement Database — the database page (Monday prompt of 7 Dec 2026, Phase 2 C): its charts (where the buyers
// are, awards and tenders) and the explorer (dbviz/ObsDatabase.jsx). Reads /v1/public-procurement/stats and /records,
// published only. Values are shown as stated and never added up (different kinds of value, different currencies).
import T from '../../content/public-procurement.json';
import ObsDatabase, { fieldOf, countryItems } from '../dbviz/ObsDatabase.jsx';
import { Panel, Bars, CountMap } from '../dbviz/Charts.jsx';
import { W, fmtDate } from '../dbviz/lib.js';

const E = T.explorer, C = T.common, V = E.charts, CH = W.chart;
const t = (f) => ({ head: [f?.label ?? '', CH.count], rows: (f?.values ?? []).map((v) => [v.label, v.n]) });
/** The value exactly as stated: amount and currency, or "not stated". */
export const money = (r) => (r.value_amount == null ? C.notStated : `${Number(r.value_amount).toLocaleString('en-GB')}${r.value_currency ? ` ${r.value_currency}` : ''}`);

function charts({ stats, pick, active }) {
  const kind = fieldOf(stats, 'notice_kind');
  // Phase 8 B #29: no chart of a single category (one bar at 100%); the summary strip already gives the count
  const kinds = (kind?.values ?? []).filter((v) => v.n).length;
  return (
    <div class={kinds > 1 ? 'dv-row dv-row--map' : 'dv-row'}>
      <Panel id="pp-map" title={V.map} sub={V.mapSub} method={`${CH.absenceNote} ${CH.coverageNote}`} table={{ head: [CH.country, CH.count], rows: stats.by_country.map((c) => [c.label, c.n]) }}>
        <CountMap items={countryItems(stats)} onPick={(c) => pick('country', c)} active={active('country')} />
      </Panel>
      {kinds > 1 && <Panel id="pp-kind" title={V.byKind} sub={V.byKindSub} method={`${V.method} ${C.standingNote}`} table={t(kind)}>
        <Bars items={(kind?.values ?? []).filter((v) => v.n).sort((a, b) => b.n - a.n)} total={stats.total} onPick={(c) => pick('notice_kind', c)} active={active('notice_kind')} />
      </Panel>}
    </div>
  );
}

const F = T.record.fields;
const CFG = {
  dataset: 'public-procurement', api: '/v1/public-procurement', base: '/public-procurement/', T, dated: true,
  standingNote: E.standingNote, tableNote: C.standingNote,
  filters: [{ name: 'notice_kind', label: E.filters.kind }, { name: 'portal', label: E.filters.portal }, { name: 'buyer_level', label: E.filters.level }],
  columns: [
    { label: E.columns.buyer, cell: (r) => r.buyer_name && <div class="dv-rows__sub">{r.buyer_name}</div> },
    { label: E.columns.kind, when: (has) => has('notice_kind'), cell: (r) => r.labels?.notice_kind ?? r.notice_kind_label },
    { label: E.columns.suppliers, cell: (r) => (Array.isArray(r.suppliers) && r.suppliers.length ? r.suppliers.join('; ') : C.notStated) },
    { label: E.columns.value, cell: (r) => money(r) },
    { label: E.columns.date, cell: (r) => (r.notice_date ? fmtDate(r.notice_date) : C.notStated) },
    { label: E.columns.country, cell: (r) => r.country_name },
  ],
  chips: (r) => [r.labels?.notice_kind && { label: r.labels.notice_kind }].filter(Boolean),
  facts: (r) => [[F.buyer, r.buyer_name], [F.kind, r.labels?.notice_kind], [F.suppliers, (r.suppliers ?? []).join('; ')], [F.value, money(r)], [F.noticeDate, r.notice_date && fmtDate(r.notice_date)], [F.noticeId, r.notice_id]],
  charts,
};
export default function ProcurementExplorer() { return <ObsDatabase cfg={CFG} />; }
