// Standards Implementation Tracker — the database page (Dec 2026): at-a-glance header, its charts (kinds of standard
// named, AI-specific or general, access to the text, kind of evidence, what the sources state, where the evidence comes
// from) and the explorer (dbviz/ObsDatabase.jsx). Reads /v1/standards-implementation/stats and /records, published only.
// A standard's publication is not its adoption; no record shows that anyone complies with a standard.
import T from '../../content/standards-implementation.json';
import ObsDatabase, { fieldOf, countryItems } from '../dbviz/ObsDatabase.jsx';
import { Panel, Bars, SegBar, CountMap } from '../dbviz/Charts.jsx';
import { W, CAT, NEUTRAL } from '../dbviz/lib.js';
import { fmtDate } from '../dbviz/lib.js';

const E = T.explorer, C = T.common, V = W.standards, CH = W.chart;
const muted = (code) => /not_stated|not_determined|^other$/.test(code);
const colours = (values) => values.map((v, i) => ({ ...v, color: muted(v.code) ? NEUTRAL : CAT[i % CAT.length] }));

function charts({ stats, pick, active }) {
  const kind = fieldOf(stats, 'standard_kind'), scope = fieldOf(stats, 'standard_scope'), access = fieldOf(stats, 'text_access'), ev = fieldOf(stats, 'evidence_type'), ad = fieldOf(stats, 'adoption_status');
  const t = (f) => ({ head: [f?.label ?? '', CH.count], rows: (f?.values ?? []).map((v) => [v.label, v.n]) });
  const onlyUndetermined = ad && ad.values.every((v) => v.code === 'not_determined' || !v.n);
  return (
    <>
      <div class="dv-row dv-row--2">
        <Panel id="st-kind" title={V.byKind} sub={V.byKindSub} method={V.method} table={t(kind)}>
          <Bars items={(kind?.values ?? []).filter((v) => v.n).sort((a, b) => b.n - a.n).map((v) => ({ ...v, muted: muted(v.code) }))} total={stats.total} onPick={(c) => pick('standard_kind', c)} active={active('standard_kind')} />
        </Panel>
        <Panel id="st-split" title={V.scope} method={V.method} table={{ head: [scope?.label ?? '', CH.count], rows: [...(scope?.values ?? []), ...(access?.values ?? [])].map((v) => [v.label, v.n]) }}>
          <SegBar parts={colours(scope?.values ?? [])} onPick={(c) => pick('standard_scope', c)} />
          <h4 class="dv-h4">{V.access}</h4>
          <SegBar parts={colours(access?.values ?? [])} onPick={(c) => pick('text_access', c)} />
        </Panel>
      </div>
      <div class="dv-row dv-row--map">
        <Panel id="st-map" title={V.countries} method={`${CH.absenceNote} ${CH.coverageNote}`} table={{ head: [CH.country, CH.count], rows: stats.by_country.map((c) => [c.label, c.n]) }}>
          <CountMap items={countryItems(stats)} onPick={(c) => pick('country', c)} active={active('country')} />
        </Panel>
        <Panel id="st-ev" title={V.evidence} sub={V.evidenceSub} method={V.method} table={t(ev)}
          foot={ad && <><h4 class="dv-h4">{V.claims}</h4>{onlyUndetermined ? <p class="dv-sub">{V.claimsSub}</p> : <Bars items={ad.values.filter((v) => v.n)} total={stats.total} onPick={(c) => pick('adoption_status', c)} active={active('adoption_status')} />}</>}>
          <Bars items={(ev?.values ?? []).filter((v) => v.n).map((v) => ({ ...v, muted: muted(v.code) }))} total={stats.total} onPick={(c) => pick('evidence_type', c)} active={active('evidence_type')} />
        </Panel>
      </div>
    </>
  );
}

const CFG = {
  dataset: 'standards-implementation', api: '/v1/standards-implementation', base: '/rules-in-practice/standards/', method: '/standards-implementation/methodology/', recordHref: (id) => `/standards-implementation/record/?id=${encodeURIComponent(id)}`, T, dated: true,
  standingNote: E.standingNote, tableNote: C.standingNote,
  filters: [{ name: 'standard_kind', label: E.filters.kind }, { name: 'standard_scope', label: E.filters.scope }, { name: 'evidence_type', label: E.filters.type }, { name: 'adoption_status', label: E.filters.status }, { name: 'text_access', label: T.record.fields.textAccess }, { name: 'version_status', label: T.record.fields.version }],
  columns: [
    { label: E.columns.record },
    { label: E.columns.standard, when: (has) => has('standard_reference'), cell: (r) => r.standard_reference },
    { label: E.columns.version, cell: (r) => (r.version_status === 'stated' ? r.standard_version : <span class="dv-muted">{C.notStatedVersion}</span>) },
    { label: E.columns.type, when: (has) => has('evidence_type'), cell: (r) => r.evidence_type_label },
    { label: E.columns.status, cell: (r) => <span class={`dv-chip dv-chip--${r.adoption_status === 'not_determined' ? 'plain' : 'ok'}`}>{r.adoption_status_label}</span> },
    { label: E.columns.body, when: (has) => has('organisation_name'), cell: (r) => r.organisation_name },
    { label: E.columns.country, cell: (r) => r.country_name },
  ],
  chips: (r) => [r.labels?.adoption_status && { label: r.labels.adoption_status }, r.labels?.standard_scope && { label: r.labels.standard_scope }].filter(Boolean),
  facts: (r) => [[T.record.fields.standard, r.standard_reference], [T.record.fields.standardTitle, r.standard_title], [T.record.fields.standardBody, r.standard_body], [T.record.fields.version, r.version_status === 'stated' ? r.standard_version : C.notStatedVersion],
    [T.record.fields.kind, r.labels?.standard_kind], [T.record.fields.textAccess, r.labels?.text_access], [T.record.fields.type, r.labels?.evidence_type], [T.record.fields.organisation, r.organisation_name], [T.record.fields.system, r.system_name],
    [T.record.fields.words, r.evidence_text], [T.record.fields.statusAsOf, r.status_as_of && fmtDate(r.status_as_of)]],
  charts,
};
export default function StandardsExplorer() { return <ObsDatabase cfg={CFG} />; }
