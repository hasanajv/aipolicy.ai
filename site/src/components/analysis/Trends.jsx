// Trends (/research/trends/?j=&group=&series=): published records per year, one small chart per kind of record
// (GET /v1/analysis/trends). Chart rules (dataviz skill): one series per chart, so one hue (#008C99, the Hub's chart
// colour, checked against the paper surface) and no legend; columns ≤ 24px with a 4px rounded top, square at the
// baseline; hairline baseline and one recessive gridline at a clean maximum; the current (partial) year drawn as an
// outline with the word "partial"; values on hover and keyboard focus (the column is the target) and in a table view.
// Each chart has its own scale: charts are never compared by height. The coverage caveat comes first and repeats under
// every chart. The address holds the selection.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Figure, DataTable, MethodSheet } from '../ds/Figure.jsx';
import { A, C, FG, useWidth, fmtDate, fill, num, NAME, useAnalysis, useJurisdictions, Status, Provenance, readQuery, writeQuery, codesFrom, Picker, Chips } from './lib.jsx';

const K = A.trends;
const INK = '#008C99';
/** A clean axis maximum: 1, 2, 5 × 10^k at or above the largest value. */
const niceMax = (m) => { if (m <= 5) return Math.max(1, m); const p = 10 ** Math.floor(Math.log10(m)); return [1, 2, 2.5, 5, 10].map((x) => x * p).find((x) => x >= m); };

function Chart({ s, years }) {
  const [tip, setTip] = useState(null);
  const by = new Map(s.points.map((p) => [p.year, p]));
  const max = niceMax(Math.max(0, ...s.points.map((p) => p.n)));
  // Drawn at the width it is shown at, so the axis labels keep the label floor (12 px; 13 px on phones).
  const [ref, W] = useWidth(), H = W < 420 ? 160 : 180, L = 38, R = 8, T = 14, B = 26;
  const band = (W - L - R) / Math.max(1, years.length), bw = Math.min(24, Math.max(3, band - 4));
  const x = (i) => L + i * band + (band - bw) / 2, y = (n) => T + (H - T - B) * (1 - n / max);
  const labelEvery = Math.ceil(years.length / Math.max(2, Math.floor((W - L - R) / 62)));
  return (
    <div class="an-chart" ref={ref}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${s.label}: ${s.points.map((p) => `${p.year} ${p.n}${p.partial ? ` (${C.partial})` : ''}`).join(', ')}`} onPointerLeave={() => setTip(null)}>
        <defs><pattern id={`hatch-${s.id}`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="5" stroke={INK} stroke-width="1.5" /></pattern></defs>
        <line x1={L} x2={W - R} y1={y(max)} y2={y(max)} stroke="#E4DED0" stroke-width="1" />
        <text x={L - 6} y={y(max) + 4} text-anchor="end" class="an-axis">{num(max)}</text>
        <text x={L - 6} y={y(0) + 4} text-anchor="end" class="an-axis">0</text>
        {years.map((yr, i) => {
          const p = by.get(yr), n = p?.n ?? 0, top = y(n), h = y(0) - top;
          const r = Math.min(4, h / 2, bw / 2);
          const d = n ? `M${x(i)},${y(0)} V${top + r} Q${x(i)},${top} ${x(i) + r},${top} H${x(i) + bw - r} Q${x(i) + bw},${top} ${x(i) + bw},${top + r} V${y(0)} Z` : '';
          const show = () => setTip({ i, yr, n, partial: !!p?.partial });
          return <g>
            {n > 0 && <path d={d} fill={p?.partial ? `url(#hatch-${s.id})` : INK} stroke={p?.partial ? INK : 'none'} stroke-width={p?.partial ? 1.5 : 0} />}
            <rect x={L + i * band} y={T} width={band} height={H - T - B} fill="transparent" tabIndex={0} aria-label={`${yr}: ${num(n)}${p?.partial ? ` (${C.partial})` : ''}`}
              onPointerEnter={show} onFocus={show} onBlur={() => setTip(null)} class="an-hit" />
            {((i % labelEvery === 0 && years.length - 1 - i >= labelEvery) || i === years.length - 1) && <text x={x(i) + bw / 2} y={H - 6} text-anchor="middle" class="an-axis">{yr}</text>}
          </g>;
        })}
        <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} stroke="#C9C2B2" stroke-width="1" />
      </svg>
      {tip && <div class="an-tip" style={`left:${((x(tip.i) + bw / 2) / W) * 100}%`} role="status"><strong>{num(tip.n)}</strong> <span>{tip.yr}{tip.partial ? ` · ${C.partial}` : ''}</span></div>}
    </div>
  );
}

export default function Trends() {
  const [f, setF] = useState(null);
  useEffect(() => { const q = readQuery(); setF({ j: codesFrom(q.j), group: q.group ?? '', series: (q.series ?? '').split(',').filter(Boolean) }); }, []);
  const set = (patch) => { const n = { ...f, ...patch }; setF(n); writeQuery({ j: n.j, group: n.group, series: n.series }); };
  const meta = useJurisdictions();
  const qs = f ? new URLSearchParams(Object.entries({ j: f.j.join(','), group: f.j.length ? '' : f.group }).filter(([, v]) => v)).toString() : null;
  const s = useAnalysis(qs != null ? `/trends${qs ? `?${qs}` : ''}` : null);
  const d = s.data;
  const all = useMemo(() => (d ? Object.values(d.series) : []), [d]);
  const shown = f?.series.length ? all.filter((x) => f.series.includes(x.id)) : all;
  // One year axis for every chart (the span of all shown series), so the same year sits in the same place.
  const years = useMemo(() => {
    const ys = shown.flatMap((x) => x.points.map((p) => p.year));
    if (!ys.length) return [];
    const out = []; for (let y = Math.min(...ys); y <= Math.max(...ys); y++) out.push(y);
    return out;
  }, [shown]);
  if (!f) return null;
  const what = f.j.length ? f.j.map((c) => NAME[c] ?? c).join(', ') : f.group ? meta?.groups?.find((g) => g.code === f.group)?.name ?? f.group : C.all;
  return (
    <div class="an" data-trends>
      <section class="an-panel an-caveat" role="note" aria-labelledby="an-cav-h">
        <h2 class="an-h" id="an-cav-h">{K.caveatTitle}</h2>
        <p class="an-note" style="margin:0">{K.caveat}</p>
      </section>
      <section class="an-panel" aria-labelledby="an-tr-f">
        <h2 class="an-h" id="an-tr-f">{K.selection}: {what}</h2>
        <Chips codes={f.j} label={C.jurisdictions} onRemove={(c) => set({ j: f.j.filter((x) => x !== c) })} />
        <Picker id="tr" taken={f.j} onPick={(c) => set({ j: [...f.j, c].slice(0, 4), group: '' })} />
        <div class="an-row">
          {!!meta?.groups?.length && <label class="an-field"><span>{C.group}</span>
            <select value={f.group} disabled={f.j.length > 0} onChange={(e) => set({ group: e.currentTarget.value })}><option value="">{C.anyGroup}</option>
              {meta.groups.filter((g) => g.members.length).sort((a, b) => a.name.localeCompare(b.name, 'en')).map((g) => <option value={g.code}>{g.name}</option>)}</select></label>}
          {(f.j.length > 0 || f.group) && <button type="button" class="an-linkbtn" onClick={() => set({ j: [], group: '' })}>{C.reset}</button>}
        </div>
        {d && <fieldset class="an-kinds"><legend class="an-field"><span>{K.series}</span></legend>
          {all.map((x) => <button type="button" class="an-btn an-btn--ghost an-btn--sm" aria-pressed={!f.series.length || f.series.includes(x.id) ? 'true' : 'false'}
            onClick={() => { const cur = f.series.length ? f.series : all.map((y) => y.id); const n = cur.includes(x.id) ? cur.filter((y) => y !== x.id) : [...cur, x.id]; set({ series: n.length === all.length || !n.length ? [] : n }); }}>{x.label}</button>)}
        </fieldset>}
      </section>
      <Status s={s}>{d && <>
        <div class="an-multiples">{shown.map((x, i) => {
          const tot = x.points.reduce((a, p) => a + p.n, 0), ys = x.points.map((p) => p.year), y0 = Math.min(...ys), y1 = Math.max(...ys);
          const out = [x.records_without_year ? fill(K.withoutYear, { n: num(x.records_without_year) }) : null, x.records_after_reference_year ? fill(K.afterRef, { n: num(x.records_after_reference_year) }) : null].filter(Boolean).join(' ');
          return (
            <Figure class="an-fig an-series" as="h3" data-series={x.id} no={fill(FG.no, { n: i + 1 })} kicker={K.title} title={x.label} sub={fill(K.yearRule, { rule: x.year })}
              headline={x.points.length ? { value: num(tot), text: y0 === y1 ? fill(FG.trends.headlineOne, { from: y0 }) : fill(FG.trends.headlineText, { from: y0, to: y1 }) } : undefined}
              tabs={x.points.length ? { chart: FG.tabs.chart, table: FG.tabs.table, method: FG.tabs.method } : undefined}
              chart={<>{x.points.length ? <Chart s={x} years={years} /> : <p class="an-empty">{K.empty}</p>}{out && <p class="an-small">{out}</p>}</>}
              table={x.points.length ? <DataTable caption={x.label} head={[C.year, { label: C.records, n: true }]} rows={x.points.map((p) => [`${p.year}${p.partial ? ` (${C.partial})` : ''}`, num(p.n)])} /> : undefined}
              method={x.points.length ? <MethodSheet rows={[{ k: FG.trends.yearUsed, v: x.year }, { k: FG.trends.notInChart, v: out || FG.trends.none }, { k: FG.trends.readWith, v: K.caveat },
                { k: FG.trends.computed, v: fill(C.computed, { date: fmtDate(String(d.computed_at ?? '').slice(0, 10)), version: d.query_version }) }]} /> : undefined} />
          );
        })}</div>
        <p class="an-note">{d.statement}</p>
        <Provenance d={d} />
      </>}</Status>
    </div>
  );
}
