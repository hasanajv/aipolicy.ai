// "Over time" (Monday prompt of 7 Dec 2026, Phase 4 item 5): the monthly series of a database or observatory, read from
// /v1/series/<key>. The API returns only series with at least 3 monthly points, so this section renders nothing until
// then (only show what operates). Each series is its own small chart: months on one axis, one hue (CAT[0]), no legend;
// every value is labelled on its column and repeated in the table view; a CSV download of all series. The kind of each
// series is named: (a) "When it happened" or (b) "What our record shows each month".
import { useRef } from 'preact/hooks';
import { W, CAT, num, compact, fill, useJson, useWidth } from './lib.js';
import { API_BASE } from '../../lib/api.js';
import { Panel } from './Charts.jsx';

const T = W.overTime;
const WINDOW = 36;   // the chart shows the latest 36 months; the table view and the CSV hold every month
/** Every month from the first to the last point; a month without a record counts 0 (the series count published records). */
function continuous(points) {
  if (!points.length) return [];
  const by = new Map(points.map((p) => [p.period, p.value]));
  const [y0, m0] = points[0].period.split('-').map(Number), [y1, m1] = points[points.length - 1].period.split('-').map(Number);
  const out = [];
  for (let y = y0, m = m0; y < y1 || (y === y1 && m <= m1); m === 12 ? (y++, m = 1) : m++) { const k = `${y}-${String(m).padStart(2, '0')}`; out.push({ period: k, value: by.get(k) ?? 0 }); }
  return out;
}
const monthName = (p) => { const [y, m] = String(p).split('-').map(Number); return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }); };

export function MonthColumns({ points, unit, height = 200 }) {
  const ref = useRef(null);
  const w = useWidth(ref, 560);
  const top = Math.max(1, ...points.map((p) => p.value));
  const step = top <= 4 ? 1 : 10 ** Math.floor(Math.log10(top / 2));
  const max = Math.ceil(top / step / 2) * step * 2 || 1;   // a round maximum, so the middle grid line is a round value too
  const padL = 40, padR = 8, padT = 10, padB = 26, ih = height - padT - padB, iw = Math.max(40, w - padL - padR);
  const band = iw / Math.max(1, points.length), bw = Math.min(28, Math.max(2, band * 0.62));
  const y = (v) => padT + ih - (v / max) * ih;
  const ticks = [0, max / 2, max];
  // month labels: evenly spaced, never closer than ~70px; the last month is always labelled, the one before it is dropped if too close
  const every = Math.max(1, Math.ceil(70 / band));
  const n = points.length;
  const labelled = (i) => i === 0 || i === n - 1 || (i % every === 0 && i * band >= 80 && (n - 1 - i) * band >= 80);
  return (
    <div ref={ref} class="dv-cols">
      <svg width={w} height={height} viewBox={`0 0 ${w} ${height}`} role="img" aria-label={`${unit}: ${points.map((p) => `${monthName(p.period)} ${num(p.value)}`).join('; ')}`}>
        {ticks.map((t) => <g><line x1={padL} x2={w - padR} y1={y(t)} y2={y(t)} class="dv-grid" /><text x={padL - 6} y={y(t) + 4} class="dv-axis" text-anchor="end">{compact(t)}</text></g>)}
        {points.map((p, i) => {
          const cx = padL + band * i + band / 2, t = y(p.value), h = Math.max(0, padT + ih - t);
          const anchor = i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle';
          const lx = i === 0 ? padL : i === points.length - 1 ? w - padR : cx;
          return (
            <g>
              {p.value > 0 && <rect x={cx - bw / 2} y={t} width={bw} height={h} rx={h > 4 && bw > 6 ? 2 : 0} fill={CAT[0]}><title>{`${monthName(p.period)}: ${num(p.value)}`}</title></rect>}
              {labelled(i) && <text x={lx} y={height - 8} class="dv-axis" text-anchor={anchor}>{monthName(p.period)}</text>}
            </g>
          );
        })}
        <line x1={padL} x2={w - padR} y1={padT + ih} y2={padT + ih} class="dv-base" />
      </svg>
    </div>
  );
}

/** <OverTime dataset="enforcement" />: nothing at all until a series has 3 monthly points. */
export default function OverTime({ dataset }) {
  const { data } = useJson(dataset ? `/v1/series/${dataset}` : null);
  if (!data?.series?.length) return null;
  const unitOf = (s) => (s.breakdown === 'currency' ? s.breakdown_value : s.unit === 'records' ? W.chart.records : s.unit);
  return (
    <section class="dv-overtime" aria-labelledby={`ot-${dataset}`} data-over-time={dataset}>
      <h2 class="dv-h" id={`ot-${dataset}`}>{T.title}</h2>
      <p class="dv-sub">{T.intro}</p>
      <div class="dv-grid2">
        {data.series.map((s, i) => {
          const all = continuous(s.points), shown = all.slice(-WINDOW);
          const title = s.breakdown === 'currency' ? fill(T.currencyTitle, { label: s.label, currency: s.breakdown_value }) : s.breakdown !== 'total' ? `${s.label}: ${s.breakdown_value}` : s.label;
          return (
            <Panel id={`ot-${dataset}-${i}`} title={title} tag={s.kind_label}
              embed={{ id: `ot.${dataset}.${s.measure}.${s.kind}${s.breakdown === 'currency' ? `.${s.breakdown_value}` : ''}`, title, dataset: data.name, dataDate: all[all.length - 1].period, fixedAvailable: s.kind === 'b' }}
              table={{ head: [T.month, unitOf(s)], rows: all.map((p) => [monthName(p.period), p.value]) }}
              method={`${s.kind_note} ${T.method}`} foot={all.length > WINDOW ? <p class="dv-sub">{fill(T.window, { n: WINDOW, from: monthName(all[0].period) })}</p> : null}>
              <MonthColumns points={shown} unit={unitOf(s)} />
            </Panel>
          );
        })}
      </div>
      {data.notes?.length > 0 && <ul class="dv-sub">{data.notes.map((n) => <li>{n.text}</li>)}</ul>}
      {data.not_counted?.length > 0 && <p class="dv-sub">{data.not_counted.join(' ')}</p>}
      <p class="dv-sub" data-no-print><a href={`${API_BASE}/v1/series/${dataset}.csv`} download>{T.csv}</a></p>
    </section>
  );
}
