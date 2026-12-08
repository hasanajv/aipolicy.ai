// AI Remedy Database — the database page (Dec 2026): at-a-glance header, its charts (where the
// mechanisms are recorded, kinds of mechanism, who handles it, legal basis, practical availability) and the explorer
// (dbviz/ObsDatabase.jsx). Reads /v1/accountability/stats and /records, published only. A right in law is not evidence
// that it is available or effective in practice; the database is not legal advice. Its main date is a date of our own
// work (last verified), so it has no timeline and no year filter.
import T from '../../content/accountability.json';
import ObsDatabase, { fieldOf, countryItems } from '../dbviz/ObsDatabase.jsx';
import { Panel, Bars, SegBar, CountMap } from '../dbviz/Charts.jsx';
import { W, CAT, NEUTRAL, fmtDate } from '../dbviz/lib.js';

const E = T.explorer, C = T.common, V = W.accountability, CH = W.chart;
const muted = (code) => /not_stated|not_named|not_checked|not_assessed|^other$/.test(code);
const colours = (values) => values.map((v, i) => ({ ...v, color: muted(v.code) ? NEUTRAL : CAT[i % CAT.length] }));
const t = (f) => ({ head: [f?.label ?? '', CH.count], rows: (f?.values ?? []).map((v) => [v.label, v.n]) });

function charts({ stats, pick, active }) {
  const mt = fieldOf(stats, 'mechanism_type'), ik = fieldOf(stats, 'institution_kind'), lb = fieldOf(stats, 'legal_basis_status'), ps = fieldOf(stats, 'practical_status');
  return (
    <>
      <div class="dv-row dv-row--map">
        <Panel id="am-map" title={V.map} sub={V.mapSub} method={`${CH.absenceNote} ${CH.coverageNote}`} table={{ head: [CH.country, CH.count], rows: stats.by_country.map((c) => [c.label, c.n]) }}>
          <CountMap items={countryItems(stats)} onPick={(c) => pick('country', c)} active={active('country')} />
        </Panel>
        <Panel id="am-type" title={V.byType} sub={V.byTypeSub} method={`${V.method} ${C.standingNote}`} table={t(mt)}>
          <Bars items={(mt?.values ?? []).filter((v) => v.n).sort((a, b) => b.n - a.n).map((v) => ({ ...v, muted: muted(v.code) }))} total={stats.total} onPick={(c) => pick('mechanism_type', c)} active={active('mechanism_type')} limit={14} />
        </Panel>
      </div>
      <div class="dv-row dv-row--2">
        <Panel id="am-inst" title={V.institution} sub={V.institutionSub} method={V.method} table={t(ik)}>
          <Bars items={(ik?.values ?? []).filter((v) => v.n).sort((a, b) => (muted(a.code) - muted(b.code)) || b.n - a.n).map((v) => ({ ...v, muted: muted(v.code) }))} total={stats.total} onPick={(c) => pick('institution_kind', c)} active={active('institution_kind')} />
        </Panel>
        <Panel id="am-basis" title={V.legal} sub={V.legalSub} method={`${V.method} ${C.lawNotPractice ?? ''}`} table={{ head: [lb?.label ?? '', CH.count], rows: [...(lb?.values ?? []), ...(ps?.values ?? [])].map((v) => [v.label, v.n]) }}>
          <SegBar parts={colours(lb?.values ?? [])} onPick={(c) => pick('legal_basis_status', c)} />
          <h4 class="dv-h4">{V.practical}</h4>
          <p class="dv-sub dv-sub--small" style="margin:0 0 10px">{V.practicalSub}</p>
          <SegBar parts={colours(ps?.values ?? [])} onPick={(c) => pick('practical_status', c)} />
        </Panel>
      </div>
    </>
  );
}

const CFG = {
  dataset: 'accountability', api: '/v1/accountability', base: '/accountability/', T, dated: false,
  standingNote: E.standingNote, tableNote: C.standingNote,
  filters: [{ name: 'mechanism_type', label: E.filters.type }, { name: 'institution_kind', label: E.filters.institution }, { name: 'legal_basis_status', label: E.filters.legal }, { name: 'practical_status', label: E.filters.practical }, { name: 'outcome_type', label: E.filters.outcome }],
  columns: [
    { label: E.columns.record },
    { label: E.columns.type, when: (has) => has('mechanism_type'), cell: (r) => r.mechanism_type_label },
    { label: E.columns.institution, when: (has) => has('institution_status'), cell: (r) => (r.institution_status === 'named' ? r.institution_name : r.institution_kind_label) },
    { label: E.columns.legal, when: (has) => has('legal_basis_status'), cell: (r) => <><span class={`dv-chip dv-chip--${r.legal_basis_status === 'quoted' ? 'ok' : 'plain'}`}>{r.legal_basis_status_label}</span>{r.legal_basis_provision ? <div class="dv-rows__sub">{r.legal_basis_provision}</div> : null}</> },
    { label: E.columns.practical, when: (has) => has('practical_status'), cell: (r) => r.practical_status_label },
    { label: E.columns.outcome, when: (has) => has('outcome_type'), cell: (r) => (r.outcome_type ? <>{r.outcome_type_label ?? T.record.outcome.types[r.outcome_type]}{r.outcome_amount != null ? <div class="dv-rows__sub">{r.outcome_currency} {Number(r.outcome_amount).toLocaleString('en-GB')}</div> : null}</> : null) },
    { label: E.columns.country, cell: (r) => r.country_name },
  ],
  chips: (r) => [r.outcome_type && { label: r.labels?.outcome_type ?? T.record.outcome.types[r.outcome_type], tone: 'ok' }, r.labels?.mechanism_type && { label: r.labels.mechanism_type }, r.labels?.legal_basis_status && { label: r.labels.legal_basis_status, tone: r.legal_basis_status === 'quoted' ? 'ok' : 'plain' }, r.labels?.practical_status && { label: r.labels.practical_status }].filter(Boolean),
  facts: (r) => [[T.record.fields.institution, r.institution_name ?? r.labels?.institution_kind], [T.record.fields.instrument, r.legal_basis_instrument], [T.record.fields.provision, r.legal_basis_provision], [T.record.fields.provisionText, r.legal_basis_text],
    [T.record.fields.legalStatus, r.labels?.legal_basis_status], [T.record.fields.practicalStatus, r.labels?.practical_status], [T.record.fields.statusAsOf, r.status_as_of && fmtDate(r.status_as_of)],
    [T.record.outcome.type, r.outcome_type ? (r.labels?.outcome_type ?? T.record.outcome.types[r.outcome_type]) : null], [T.record.outcome.amount, r.outcome_amount != null ? `${r.outcome_currency} ${Number(r.outcome_amount).toLocaleString('en-GB')}` : null],
    [T.record.outcome.people, r.outcome_people_covered != null ? Number(r.outcome_people_covered).toLocaleString('en-GB') : null], [T.record.outcome.date, r.outcome_date]],
  charts,
};
export default function AccountabilityExplorer() { return <ObsDatabase cfg={CFG} />; }
