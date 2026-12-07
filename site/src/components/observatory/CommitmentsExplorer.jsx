// Commitments Tracker — the tracker page (Monday prompt of 7 Dec 2026, Phase 2 B): its charts (status, topics) and the
// explorer (dbviz/ObsDatabase.jsx). Reads /v1/commitments-tracker/stats and /records, published only. The status is the
// public one: a "not kept" not yet accepted by a person is served as "not yet assessed" by the API itself.
import T from '../../content/commitments-tracker.json';
import ObsDatabase, { fieldOf } from '../dbviz/ObsDatabase.jsx';
import { Panel, Bars } from '../dbviz/Charts.jsx';
import { W, fmtDate } from '../dbviz/lib.js';

const E = T.explorer, C = T.common, V = E.charts, CH = W.chart;
const t = (f) => ({ head: [f?.label ?? '', CH.count], rows: (f?.values ?? []).map((v) => [v.label, v.n]) });

function charts({ stats, pick, active }) {
  const st = fieldOf(stats, 'status'), tp = fieldOf(stats, 'topic');
  return (
    <div class="dv-row">
      <Panel id="ct-status" title={V.status} sub={V.statusSub} method={`${V.method} ${C.standingNote}`} table={t(st)}>
        <Bars items={(st?.values ?? []).filter((v) => v.n).sort((a, b) => b.n - a.n)} total={stats.total} onPick={(c) => pick('status', c)} active={active('status')} />
      </Panel>
      <Panel id="ct-topic" title={V.topic} sub={V.topicSub} method={V.method} table={t(tp)}>
        <Bars items={(tp?.values ?? []).filter((v) => v.n).sort((a, b) => b.n - a.n)} total={stats.total} onPick={(c) => pick('topic', c)} active={active('topic')} />
      </Panel>
    </div>
  );
}

const F = T.record.fields;
export const CFG = {
  dataset: 'commitments-tracker', api: '/v1/commitments-tracker', base: '/observatories/frontier-ai-commitments/commitments/', T, dated: true,
  standingNote: E.standingNote, tableNote: C.standingNote,
  filters: [{ name: 'status', label: E.filters.status }, { name: 'topic', label: E.filters.topic }, { name: 'organisation_type', label: E.filters.orgType }, { name: 'instrument_type', label: E.filters.instrumentType }],
  columns: [
    { label: E.columns.organisation, cell: (r) => r.organisation_name && <div class="dv-rows__sub">{r.organisation_name}</div> },
    { label: E.columns.status, when: (has) => has('status'), cell: (r) => r.labels?.status ?? r.status },
    { label: E.columns.checkBy, when: (has) => has('check_by_date'), cell: (r) => (r.check_by_date ? fmtDate(r.check_by_date) : C.noneStated) },
  ],
  chips: (r) => [r.labels?.status && { label: r.labels.status }, r.labels?.topic && { label: r.labels.topic }].filter(Boolean),
  facts: (r) => [[F.organisation, r.organisation_name], [F.instrument, r.instrument_name], [F.status, r.labels?.status], [F.topic, r.labels?.topic],
    [F.checkBy, r.check_by_date ? fmtDate(r.check_by_date) : C.noneStated], [F.assessed, r.date_assessed && fmtDate(r.date_assessed)]],
  charts,
};
export default function CommitmentsExplorer() { return <ObsDatabase cfg={CFG} />; }
