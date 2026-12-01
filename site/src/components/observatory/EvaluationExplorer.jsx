// AI System Evaluation & Audit Database — the database page (Dec 2026; listed by the owner 18 Nov 2026, evening;
// migration 130): at-a-glance header, its charts (kinds of evaluation, independence of the evaluator, where the evaluated
// systems are used, evaluations over time) and the explorer (dbviz/ObsDatabase.jsx). Reads /v1/evaluations/stats and
// /records, published only. Every row shows the evaluator's independence in words ("self-reported by the developer",
// "independence not stated"); results are never shown side by side (incompatible metrics are never compared).
import T from '../../content/evaluations.json';
import ObsDatabase, { fieldOf, countryItems, yearsOf } from '../dbviz/ObsDatabase.jsx';
import { Panel, Bars, SegBar, YearColumns, CountMap } from '../dbviz/Charts.jsx';
import { W, CAT, NEUTRAL, num, fill, fmtDate } from '../dbviz/lib.js';

const E = T.explorer, C = T.common, V = W.evaluations, CH = W.chart;
const period = (r) => (r.tested_status === 'stated' ? [r.tested_from, r.tested_to].filter(Boolean).join(' – ') : r.date ? fmtDate(r.date) : C.notStatedScope);
// Independence in a fixed colour per value: stated independent / commissioned / with the developer / self-reported / not stated.
const IND_COL = { independent_stated: CAT[0], commissioned: CAT[1], joint_with_developer: CAT[2], self_reported_by_developer: CAT[3], not_stated: NEUTRAL };
const muted = (code) => /not_stated|^other$/.test(code);

function charts({ stats, pick, active }) {
  const ty = fieldOf(stats, 'evaluation_type'), ind = fieldOf(stats, 'independence'), av = fieldOf(stats, 'report_availability'), sk = fieldOf(stats, 'system_kind');
  const years = yearsOf(stats, 'evaluation_type');
  const dated = stats.by_year.reduce((n, y) => n + y.n, 0);
  const typeItems = (ty?.values ?? []).filter((v) => v.n).sort((a, b) => b.n - a.n).map((v) => ({ ...v, muted: muted(v.code) }));
  const indParts = (ind?.values ?? []).map((v, i) => ({ ...v, color: IND_COL[v.code] ?? CAT[i % CAT.length], note: v.code === 'self_reported_by_developer' ? C.selfReportNote : null }));
  const typeSegs = (ty?.values ?? []).filter((v) => v.n).map((v, i) => ({ code: v.code, label: v.label, color: muted(v.code) ? NEUTRAL : CAT[i % CAT.length] }));
  return (
    <>
      <div class="dv-row dv-row--2">
        <Panel id="ev-type" title={V.byType} sub={V.byTypeSub} method={`${V.method} ${C.scopeNote}`} table={{ head: [E.filters.type, CH.count], rows: (ty?.values ?? []).map((v) => [v.label, v.n]) }}>
          <Bars items={typeItems} total={stats.total} onPick={(c) => pick('evaluation_type', c)} active={active('evaluation_type')} />
        </Panel>
        <Panel id="ev-ind" title={V.independence} sub={V.independenceSub} method={`${V.method} ${C.independenceNote ?? ''}`} table={{ head: [E.filters.independence, CH.count], rows: (ind?.values ?? []).map((v) => [v.label, v.n]) }}>
          <SegBar parts={indParts} onPick={(c) => pick('independence', c)} />
          {av && <><h4 class="dv-h4">{E.filters.availability}</h4><SegBar parts={av.values.map((v, i) => ({ ...v, color: muted(v.code) ? NEUTRAL : CAT[i % CAT.length] }))} onPick={(c) => pick('report_availability', c)} /></>}
        </Panel>
      </div>
      <div class="dv-row dv-row--map">
        <Panel id="ev-map" title={V.countries} sub={V.countriesSub} method={`${CH.absenceNote} ${CH.coverageNote}`} table={{ head: [CH.country, CH.count], rows: stats.by_country.map((c) => [c.label, c.n]) }}>
          <CountMap items={countryItems(stats)} onPick={(c) => pick('country', c)} active={active('country')} />
        </Panel>
        <Panel id="ev-years" title={V.timeline} sub={V.timelineSub} method={`${V.method} ${CH.coverageNote}`}
          table={{ head: [CH.year, ...typeSegs.map((s) => s.label)], rows: years.map((y) => [String(y.year), ...typeSegs.map((s) => y.parts[s.code] ?? 0)]) }}>
          {dated >= 5 ? <YearColumns years={years} segs={typeSegs} /> : <p class="dv-sub">{fill(CH.fewDated, { n: num(dated), total: num(stats.total) })}</p>}
          {sk && <><h4 class="dv-h4">{V.kind}</h4><Bars items={sk.values.filter((v) => v.n)} total={stats.total} onPick={(c) => pick('system_kind', c)} active={active('system_kind')} /></>}
        </Panel>
      </div>
    </>
  );
}

const indChip = (r) => {
  const label = r.independence_label ?? r.labels?.independence;
  return label ? { label, tone: r.independence === 'independent_stated' ? 'ok' : r.independence === 'self_reported_by_developer' ? 'warn' : 'plain', note: r.independence === 'self_reported_by_developer' ? C.selfReportNote : null } : null;
};
const CFG = {
  dataset: 'evaluations', api: '/v1/evaluations', base: '/evaluations/', T, dated: true,
  standingNote: E.standingNote, tableNote: C.scopeNote,
  filters: [{ name: 'evaluation_type', label: E.filters.type }, { name: 'independence', label: E.filters.independence }, { name: 'report_availability', label: E.filters.availability }, { name: 'system_kind', label: T.record.fields.systemKind }],
  columns: [
    { label: E.columns.evaluation },
    { label: E.columns.type, when: (has) => has('evaluation_type'), cell: (r) => r.evaluation_type_label },
    { label: E.columns.system, when: (has) => has('system_name'), cell: (r) => r.system_name },
    { label: E.columns.evaluator, when: (has) => has('evaluator_name'), cell: (r) => r.evaluator_name },
    { label: E.columns.independence, cell: (r) => { const c = indChip(r); return c && <><span class={`dv-chip dv-chip--${c.tone}`}>{c.label}</span>{c.note && <div class="dv-rows__note">{c.note}</div>}</>; } },
    { label: E.columns.tested, cell: period },
    { label: E.columns.country, cell: (r) => r.country_name },
  ],
  chips: (r) => [indChip(r), r.labels?.evaluation_type && { label: r.labels.evaluation_type }].filter(Boolean),
  facts: (r) => [[T.record.fields.system, r.system_name], [T.record.fields.systemKind, r.labels?.system_kind], [T.record.fields.deployer, r.deployer_name], [T.record.fields.evaluator, r.evaluator_name],
    [T.record.fields.independence, r.labels?.independence], [T.record.fields.availability, r.labels?.report_availability], [T.record.fields.published, r.date && fmtDate(r.date)], [T.record.fields.statusAsOf, r.status_as_of && fmtDate(r.status_as_of)]],
  charts,
};
export default function EvaluationExplorer() { return <ObsDatabase cfg={CFG} />; }
