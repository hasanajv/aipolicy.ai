// AI Impact Assessment Registry — the database page (Dec 2026): at-a-glance header, its charts (where the assessments
// come from, kind of assessment by completion, whether the document itself is published, assessments over time) and the
// explorer (dbviz/ObsDatabase.jsx). Reads /v1/impact-assessments/stats and /records, published only. An assessment that is
// not stated as completed says so in words; an assessment is never shown as proof that a system is lawful, safe or fair.
import T from '../../content/impact-assessments.json';
import ObsDatabase, { fieldOf, cross, countryItems, yearsOf } from '../dbviz/ObsDatabase.jsx';
import { Panel, Bars, SegBar, StackRows, YearColumns, CountMap } from '../dbviz/Charts.jsx';
import { W, CAT, NEUTRAL, num, fill, fmtDate } from '../dbviz/lib.js';

const E = T.explorer, C = T.common, V = W.impactAssessments, CH = W.chart;
const muted = (code) => /not_stated|^other$/.test(code);
// Completion in fixed colours: completed / in progress / required / planned; not stated is neutral.
const COMP_COL = { completed: CAT[0], in_progress: CAT[1], required: CAT[2], planned: CAT[4], not_stated: NEUTRAL };

function charts({ stats, pick, active }) {
  const ty = fieldOf(stats, 'assessment_type'), cs = fieldOf(stats, 'completion_status'), av = fieldOf(stats, 'document_availability');
  const x = cross(stats, 'assessment_type', 'completion_status');
  const compSegs = (cs?.values ?? []).map((v, i) => ({ code: v.code, label: v.label, color: COMP_COL[v.code] ?? CAT[i % CAT.length], note: v.code !== 'completed' ? C.notCompletedNote : null }));
  const rows = (ty?.values ?? []).filter((v) => v.n).sort((a, b) => b.n - a.n).map((v) => ({ code: v.code, label: v.label, parts: x[v.code] ?? {} }));
  const typeSegs = (ty?.values ?? []).filter((v) => v.n).map((v, i) => ({ code: v.code, label: v.label, color: muted(v.code) ? NEUTRAL : CAT[i % CAT.length] }));
  const years = yearsOf(stats, 'assessment_type');
  const dated = stats.by_year.reduce((n, y) => n + y.n, 0);
  return (
    <>
      <div class="dv-row dv-row--map">
        <Panel id="ia-map" title={V.map} sub={V.mapSub} method={`${CH.absenceNote} ${CH.coverageNote}`} table={{ head: [CH.country, CH.count], rows: stats.by_country.map((c) => [c.label, c.n]) }}>
          <CountMap items={countryItems(stats)} onPick={(c) => pick('country', c)} active={active('country')} />
        </Panel>
        <Panel id="ia-avail" title={V.availability} sub={V.availabilitySub} method={V.method} table={{ head: [E.filters.availability, CH.count], rows: (av?.values ?? []).map((v) => [v.label, v.n]) }}>
          <SegBar parts={(av?.values ?? []).map((v, i) => ({ ...v, color: muted(v.code) ? NEUTRAL : CAT[i % CAT.length] }))} onPick={(c) => pick('document_availability', c)} />
          <h4 class="dv-h4">{E.filters.country}</h4>
          <Bars items={countryItems(stats)} total={stats.total} onPick={(c) => pick('country', c)} active={active('country')} limit={6} />
        </Panel>
      </div>
      <div class="dv-row">
        <Panel id="ia-type" title={V.byType} sub={V.byTypeSub} method={`${V.method} ${C.notProofNote}`}
          table={{ head: [E.filters.type, ...compSegs.map((s) => s.label), CH.total], rows: rows.map((r) => [r.label, ...compSegs.map((s) => r.parts[s.code] ?? 0), Object.values(r.parts).reduce((a, b) => a + b, 0)]) }}>
          <StackRows rows={rows} segs={compSegs} onPick={(row, seg) => { pick('assessment_type', [row]); pick('completion_status', [seg]); }} />
        </Panel>
      </div>
      <div class="dv-row">
        <Panel id="ia-years" title={V.timeline} sub={V.timelineSub} method={`${V.method} ${CH.coverageNote}`}
          table={{ head: [CH.year, ...typeSegs.map((s) => s.label)], rows: years.map((y) => [String(y.year), ...typeSegs.map((s) => y.parts[s.code] ?? 0)]) }}
          foot={stats.date?.undated ? <p class="dv-sub dv-sub--small dv-undated">{fill(CH.undatedNote, { n: num(stats.date.undated), total: num(stats.total) })}</p> : null}>
          {dated >= 5 ? <YearColumns years={years} segs={typeSegs} /> : <p class="dv-sub">{fill(CH.fewDated, { n: num(dated), total: num(stats.total) })}</p>}
        </Panel>
      </div>
    </>
  );
}

const compChip = (r) => {
  const label = r.completion_status_label ?? r.labels?.completion_status;
  return label ? { label, tone: r.completion_status === 'completed' ? 'ok' : 'pending', note: r.completion_status !== 'completed' ? C.notCompletedNote : null } : null;
};
const CFG = {
  dataset: 'impact-assessments', api: '/v1/impact-assessments', base: '/intelligence-hub/algorithm-register/impact-assessments/', method: '/impact-assessments/methodology/', recordHref: (id) => `/impact-assessments/record/?id=${encodeURIComponent(id)}`, T, dated: true,
  standingNote: E.standingNote, tableNote: C.notProofNote,
  filters: [{ name: 'assessment_type', label: E.filters.type }, { name: 'completion_status', label: E.filters.completion }, { name: 'document_availability', label: E.filters.availability }],
  columns: [
    { label: E.columns.assessment },
    { label: E.columns.type, when: (has) => has('assessment_type'), cell: (r) => r.assessment_type_label },
    { label: E.columns.organisation, when: (has) => has('authority_name'), cell: (r) => r.authority_name },
    { label: E.columns.completion, cell: (r) => { const c = compChip(r); return c && <><span class={`dv-chip dv-chip--${c.tone}`}>{c.label}</span>{c.note && <div class="dv-rows__note">{c.note}</div>}</>; } },
    { label: E.columns.availability, when: (has) => has('document_availability'), cell: (r) => r.document_availability_label },
    { label: E.columns.country, cell: (r) => r.country_name },
    { label: E.columns.date, cell: (r) => (r.date ? fmtDate(r.date) : '—') },
  ],
  chips: (r) => [compChip(r), r.labels?.assessment_type && { label: r.labels.assessment_type }].filter(Boolean),
  facts: (r) => [[T.record.fields.organisation, r.authority_name], [T.record.fields.system, r.ai_system_name], [T.record.fields.type, r.labels?.assessment_type], [T.record.fields.completion, r.labels?.completion_status],
    [T.record.fields.availability, r.labels?.document_availability], [T.record.fields.assessed, r.date && fmtDate(r.date)], [T.record.fields.statusAsOf, r.status_as_of && fmtDate(r.status_as_of)]],
  charts,
};
export default function ImpactAssessmentExplorer() { return <ObsDatabase cfg={CFG} />; }
