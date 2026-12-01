// AI Enforcement & Litigation Tracker — the database page (Dec 2026): at-a-glance header, its charts (where the actions
// are, decisions by kind of authority and procedural status, actions over time, sanctions with an amount per currency,
// kinds of sanction) and the explorer (dbviz/ObsDatabase.jsx). Reads /v1/enforcement/stats and /records, published only.
// Every row and preview shows its procedural status in words; a matter that is not decided carries "not a finding of
// wrongdoing", a settlement "not a finding of wrongdoing". Currencies are never converted or added together.
import T from '../../content/enforcement.json';
import { NOT_FINAL } from './lib.js';
import ObsDatabase, { fieldOf, cross, countryItems, yearsOf } from '../dbviz/ObsDatabase.jsx';
import { Panel, Bars, StackRows, YearColumns, CountMap, Amounts } from '../dbviz/Charts.jsx';
import { W, CAT, NEUTRAL, num, fill, fmtDate } from '../dbviz/lib.js';

const E = T.explorer, C = T.common, V = W.enforcement, CH = W.chart;
// Procedural status in six groups, fixed colours: what has been decided is kept apart from what is alleged.
const GROUPS = [
  { code: 'pending', codes: ['investigation', 'complaint', 'preliminary_finding'], label: V.notFinal, color: CAT[1], note: C.notAFinding },
  { code: 'final_decision', codes: ['final_decision'], color: CAT[0] },
  { code: 'under_appeal', codes: ['under_appeal'], color: CAT[2], note: C.notAFinding },
  { code: 'settled', codes: ['settled'], color: CAT[4], note: C.settledNote },
  { code: 'overturned', codes: ['overturned'], color: CAT[3] },
  { code: 'closed_without_finding', codes: ['closed_without_finding'], color: NEUTRAL },
];
const ACTION_COL = { regulatory: CAT[0], litigation: CAT[2], other: NEUTRAL };
const sanction = (r) => (r.sanction_amount != null ? `${new Intl.NumberFormat('en', { maximumFractionDigits: 0 }).format(r.sanction_amount)} ${r.sanction_currency ?? ''}`.trim() : null);
const statusChips = (r) => {
  const label = r.procedural_status_label ?? r.labels?.procedural_status;
  const out = [{ label, tone: NOT_FINAL.includes(r.procedural_status) ? 'pending' : r.procedural_status === 'final_decision' ? 'ok' : 'plain', note: NOT_FINAL.includes(r.procedural_status) ? C.notAFinding : r.procedural_status === 'settled' ? C.settledNote : null }];
  const type = r.action_type_label ?? r.labels?.action_type;
  if (type) out.push({ label: type });
  return out;
};

function charts({ stats, pick, active }) {
  const ps = fieldOf(stats, 'procedural_status'), at = fieldOf(stats, 'action_type'), sk = fieldOf(stats, 'sanction_type');
  const label = (f, code) => f?.values.find((v) => v.code === code)?.label ?? code;
  const groups = GROUPS.map((g) => ({ ...g, label: g.label ?? label(ps, g.code) }));
  const x = cross(stats, 'action_type', 'procedural_status');
  const rows = (at?.values ?? []).filter((v) => v.n).map((v) => ({ code: v.code, label: v.label, parts: Object.fromEntries(groups.map((g) => [g.code, g.codes.reduce((n, c) => n + (x[v.code]?.[c] ?? 0), 0)])) }));
  const years = yearsOf(stats, 'action_type');
  const dated = years.reduce((n, y) => n + Object.values(y.parts).reduce((a, b) => a + b, 0), 0);
  const actionSegs = (at?.values ?? []).map((v) => ({ code: v.code, label: v.label, color: ACTION_COL[v.code] ?? NEUTRAL }));
  const amounts = stats.amounts?.items ?? [];
  const sanctions = (sk?.values ?? []).filter((v) => v.n);
  return (
    <>
      <div class="dv-row dv-row--map">
        <Panel id="en-map" title={V.map} sub={V.mapSub} method={`${CH.absenceNote} ${CH.coverageNote}`} wide
          table={{ head: [CH.country, CH.count], rows: stats.by_country.map((c) => [c.label, c.n]) }}>
          <CountMap items={countryItems(stats)} onPick={(c) => pick('country', c)} active={active('country')} />
        </Panel>
        <Panel id="en-countries" title={V.countries} sub={V.countriesSub}>
          <Bars items={countryItems(stats)} total={stats.total} onPick={(c) => pick('country', c)} active={active('country')} limit={10} />
        </Panel>
      </div>
      <div class="dv-row">
        <Panel id="en-status" title={V.byType} sub={V.byTypeSub} method={V.byTypeMethod} wide
          table={{ head: [E.filters.type, ...(ps?.values ?? []).map((v) => v.label), CH.total], rows: rows.map((r) => [r.label, ...(ps?.values ?? []).map((v) => x[r.code]?.[v.code] ?? 0), Object.values(x[r.code] ?? {}).reduce((a, b) => a + b, 0)]) }}>
          <StackRows rows={rows} segs={groups} onPick={(row, seg) => { pick('action_type', [row]); pick('procedural_status', groups.find((g) => g.code === seg)?.codes ?? []); }} />
        </Panel>
      </div>
      <div class="dv-row dv-row--2">
        <Panel id="en-years" title={V.timeline} sub={V.timelineSub} method={`${V.timelineMethod} ${CH.coverageNote}`}
          table={{ head: [CH.year, ...actionSegs.map((s) => s.label), CH.total], rows: years.map((y) => [String(y.year), ...actionSegs.map((s) => y.parts[s.code] ?? 0), Object.values(y.parts).reduce((a, b) => a + b, 0)]) }}
          foot={stats.date?.undated ? <p class="dv-sub dv-sub--small dv-undated">{fill(CH.undatedNote, { n: num(stats.date.undated), total: num(stats.total) })}</p> : null}>
          {dated >= 3 ? <YearColumns years={years} segs={actionSegs} /> : <p class="dv-sub">{fill(CH.fewDated, { n: dated, total: stats.total })}</p>}
        </Panel>
        <Panel id="en-sanctions" title={V.sanctions} sub={V.sanctionsSub} method={V.sanctionsMethod}
          table={{ head: [sk?.label ?? '', CH.count], rows: sanctions.map((v) => [v.label, v.n]) }}>
          <Bars items={sanctions} onPick={(c) => pick('sanction_type', c)} active={active('sanction_type')} />
        </Panel>
      </div>
      {amounts.length > 0 && (
        <div class="dv-row">
          <Panel id="en-fines" title={V.fines} sub={V.finesSub} method={V.finesMethod} wide
            table={{ head: [CH.year, V.currency, V.withAmount, V.sum], rows: amounts.map((a) => [a.year == null ? V.finesUndated : String(a.year), a.currency, a.n, num(a.sum)]) }}>
            <Amounts items={amounts} undatedLabel={V.finesUndated} countLabel={V.finesCount} largestLabel={V.finesLargest} undatedLine={V.finesUndatedLine} />
          </Panel>
        </div>
      )}
    </>
  );
}

const CFG = {
  dataset: 'enforcement', api: '/v1/enforcement', base: '/enforcement/', T, dated: true,
  standingNote: E.standingNote,
  filters: [{ name: 'procedural_status', label: E.filters.status }, { name: 'action_type', label: E.filters.type }, { name: 'sanction_type', label: T.record.fields.sanction }],
  columns: [
    { label: E.columns.action, cell: (r) => r.respondent_name && <div class="dv-rows__sub">{r.respondent_name}</div> },
    { label: E.columns.status, cell: (r) => <><span class={`dv-chip dv-chip--${NOT_FINAL.includes(r.procedural_status) ? 'pending' : r.procedural_status === 'final_decision' ? 'ok' : 'plain'}`}>{r.procedural_status_label}</span>
      {NOT_FINAL.includes(r.procedural_status) && <div class="dv-rows__note">{C.notAFinding}</div>}{r.procedural_status === 'settled' && <div class="dv-rows__note">{C.settledNote}</div>}</> },
    { label: E.columns.authority, when: (has) => has('authority_name'), cell: (r) => r.authority_name },
    // Sanction column (usability review 1 Dec 2026, fix 16): the kind of sanction or measure and, where recorded, the amount
    // in its own currency (never converted). Label: the record page's approved "Sanction or measure". Filter: sanction_type above.
    { label: T.record.fields.sanction, when: (has) => has('sanction_type'), cell: (r) => (r.sanction_type_label || r.sanction_amount != null) && <>{r.sanction_type_label}{r.sanction_amount != null && <div class="dv-rows__sub">{sanction(r)}</div>}</> },
    { label: E.columns.country, cell: (r) => r.country_name },
    { label: E.columns.date, cell: (r) => (r.date ? fmtDate(r.date) : '—') },
  ],
  chips: statusChips,
  facts: (r) => [[T.record.fields.authority, r.authority_name], [T.record.fields.respondent, r.respondent_name], [T.record.fields.system, r.ai_system_name], [T.record.fields.framework, r.legal_frameworks],
    [T.record.fields.statusAsOf, r.status_as_of && fmtDate(r.status_as_of)], [T.record.fields.finding, r.labels?.finding], [T.record.fields.decided, r.decided_on && fmtDate(r.decided_on)], [T.record.fields.sanction, sanction(r) ?? r.labels?.sanction_type],
    [T.record.fields.reference, r.case_reference], [T.record.fields.position, r.respondent_position]],
  charts,
};
export default function EnforcementExplorer() { return <ObsDatabase cfg={CFG} />; }
