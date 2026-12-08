// The observatories' indicators & timelines (docs/OBSERVATORIES.md §4). Plain SVG, one axis, thin marks: columns ≤ 24 px
// with 4 px rounded data-ends square at the baseline, a 2 px surface gap between stacked segments, dots with a 2 px surface
// ring; hairline solid gridlines; a legend for two or more series (never colour alone: the legend, the tooltip and the
// table name every series); a table view of every chart. Colours are the site's own (teal #00707B, red #B23B2E, neutral
// #8C8577 for "not stated"), checked with the dataviz palette validator against the white chart surface and the paper
// (CVD ΔE ≥ 10.8, normal-vision ΔE ≥ 17.5, contrast ≥ 3:1). Values come from the API's written rules; nothing is computed
// or ranked here.
import EMPTY from '../../../content/empty-states.json';   // honest empty states (Track A, 8 Dec 2026)
import { useEffect, useRef, useState } from 'preact/hooks';
import { monthShort, monthText, num, dateText, fill } from './data.js';
import { Step2Body, isStep2Chart, step2Total } from '../../observatories/Step2Charts.jsx';
import { STEP2_COLOR } from '../../observatories/step2-palette.js';
import { ValueBody, isValueChart, valueTotal } from '../../observatories/ValueCharts.jsx';   // AI Risk / AI Socioeconomic (step 2, §29–§30)

/** Series colour by the entity, never by its rank (a filter never repaints the survivors). */
const COLOR = { open_weights: '#00707B', closed_weights: '#B23B2E', not_stated: '#8C8577', preprint: '#B23B2E', other: '#00707B', all: '#00707B',
  causal: '#00707B', descriptive: '#B47A12' };   // evidence design (step 2, §30): validated step-2 hues, no brand red as data
export const colorOf = (k, i) => COLOR[k] ?? STEP2_COLOR[k] ?? ['#00707B', '#B23B2E', '#8C8577'][i % 3];
/** A long name on a chart: the part before a parenthesis ("Swiss AI Initiative (EPFL, ETH Zurich)" → "Swiss AI Initiative");
 *  the full name is in the tooltip, the title attribute and the table view. */
/** The database address of a value of a linked chart (owner decision of 1 Dec 2026: the observatory counts, the database lists). */
export const dbHref = (link, params) => { if (!link) return null; const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v != null && v !== '' && v !== 'not_stated' && v !== 'other')).toString(); return `${link.href}${q ? `?${q}` : ''}`; };
const period = (chart) => (chart.link?.period && chart.months?.length ? { from: chart.months[0], to: chart.months.at(-1) } : {});
export const shortName = (s) => String(s ?? '').replace(/\s*\([^)]*\)\s*$/, '').trim() || String(s ?? '');

/** The months worth drawing: from the month before the first one with data (at least `min` months); the table keeps all. */
export function trimmed(chart, min = 6) {
  const has = chart.months.map((_, i) => chart.series.some((s) => (s.points[i]?.n ?? 0) > 0));
  const first = has.indexOf(true);
  const from = first < 0 ? 0 : Math.max(0, Math.min(first - 1, chart.months.length - min));
  return { ...chart, months: chart.months.slice(from), series: chart.series.map((s) => ({ ...s, points: s.points.slice(from) })) };
}

const niceMax = (v) => {
  if (v <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
};
/** A column with a 4 px rounded top and a square base (x, y = top-left; w, h). */
const colPath = (x, y, w, h, round) => {
  const r = round ? Math.min(4, h, w / 2) : 0;
  return `M${x},${y + h} V${y + r} ${r ? `Q${x},${y} ${x + r},${y}` : ''} H${x + w - r} ${r ? `Q${x + w},${y} ${x + w},${y + r}` : ''} V${y + h} Z`;
};

function Tip({ tip }) {
  if (!tip) return null;
  return <div class="obs-tip is-dark" role="status" style={`left:${tip.x}%; top:${tip.y}px`}><strong>{tip.title}</strong>{tip.lines.map((l) => <span>{l}</span>)}</div>;
}

/** Monthly columns, stacked when there are several series. */
function Columns({ chart: full, height = 200 }) {
  const [tip, setTip] = useState(null);
  const chart = trimmed(full);
  // drawn at the container's own width (1 SVG unit = 1 px), so the axis labels keep their size on a phone
  const ref = useRef(null);
  const [W, setW] = useState(520);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = height, L = 34, R = 8, T = 10, B = 26;
  const months = chart.months;
  const totals = months.map((_, i) => chart.series.reduce((a, s) => a + (s.points[i]?.n ?? 0), 0));
  const max = niceMax(Math.max(1, ...totals));
  const band = (W - L - R) / months.length;
  const bw = Math.min(24, band * 0.62);
  const y = (v) => T + (H - T - B) * (1 - v / max);
  const ticks = Number.isInteger(max / 2) ? [0, max / 2, max] : [0, max];
  return (
    <div class="obs-chart__plot obs-chart__plot--fit" ref={ref} onMouseLeave={() => setTip(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${chart.label}: ${months.map((m, i) => `${monthText(m)} ${totals[i]}`).join(', ')}`} preserveAspectRatio="xMidYMid meet">
        {ticks.map((t) => <g><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} class="obs-gridline" /><text x={L - 6} y={y(t) + 4} class="obs-axis" text-anchor="end">{num(t)}</text></g>)}
        {months.map((m, i) => {
          const x = L + band * i + (band - bw) / 2;
          let acc = 0;
          const segs = chart.series.map((s, si) => ({ s, si, n: s.points[i]?.n ?? 0 })).filter((z) => z.n > 0);
          return (
            <g onMouseEnter={() => setTip({ x: Math.min(x / W * 100, 70), y: 8, title: monthText(m), lines: [...segs.map((z) => `${z.s.label}: ${num(z.n)}`), ...(segs.length > 1 ? [`Total: ${num(totals[i])}`] : segs.length ? [] : ['None'])] })}>
              <rect x={L + band * i} y={T} width={band} height={H - T - B} fill="transparent" />
              {segs.map((z, k) => {
                const y0 = y(acc), y1 = y(acc + z.n);
                acc += z.n;
                const top = k === segs.length - 1;
                const h = Math.max(0, y0 - y1 - (k > 0 ? 2 : 0));
                return <path d={colPath(x, y1, bw, h, top)} fill={colorOf(z.s.key, z.si)} />;
              })}
              {(months.length - 1 - i) % Math.max(1, Math.ceil(46 / band)) === 0 && <text x={Math.min(x + bw / 2, W - R - 16)} y={H - 8} class="obs-axis" text-anchor="middle">{monthShort(m)}</text>}
            </g>
          );
        })}
        <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} class="obs-base" />
      </svg>
      <Tip tip={tip} />
    </div>
  );
}

/** One small column chart per value (shared scale, so the panels compare). */
function Multiples({ chart: full }) {
  // the panels with the most items (at most 12), in the order of the taxonomy; every value is in the table view
  const t = trimmed(full);
  const keep = new Set([...t.series].map((s) => [s.key, s.points.reduce((a, p) => a + p.n, 0)]).sort((a, b) => b[1] - a[1]).slice(0, 12).map((x) => x[0]));
  const chart = { ...t, series: t.series.filter((s) => keep.has(s.key)) };
  const hidden = full.series.length - chart.series.length;
  const max = niceMax(Math.max(1, ...chart.series.flatMap((s) => s.points.map((p) => p.n))));
  const W = 200, H = 70, B = 2;
  const band = W / chart.months.length, bw = Math.min(12, band * 0.6);
  return (
    <div>
      <p class="obs-chart__scale">Same scale in every panel: 0 to {num(max)} papers a month.</p>
      <ul class="obs-multiples">
        {chart.series.map((s) => {
          const total = s.points.reduce((a, p) => a + p.n, 0);
          return (
            <li>
              <p class="obs-multiples__label"><span>{chart.link?.param ? <a href={dbHref(chart.link, { [chart.link.param]: s.key, ...period(chart) })}>{s.label}</a> : s.label}</span><span class="obs-num">{num(total)}</span></p>
              <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${s.label}: ${s.points.filter((p) => p.n).map((p) => `${monthText(p.month)} ${p.n}`).join(', ') || 'none'}`}>
                <line x1="0" x2={W} y1={H - B} y2={H - B} class="obs-base" />
                {s.points.map((p, i) => p.n > 0 && <path d={colPath(band * i + (band - bw) / 2, (H - B) * (1 - p.n / max), bw, (H - B) * (p.n / max), true)} fill="#00707B"><title>{`${monthText(p.month)}: ${p.n}`}</title></path>)}
              </svg>
            </li>
          );
        })}
      </ul>
      <p class="obs-chart__axis-note">{monthText(chart.months[0])} – {monthText(chart.months.at(-1))}{hidden > 0 ? ` · ${hidden} more in the table` : ''}</p>
    </div>
  );
}

/** Each item a dot at its date, one row per group, coloured by series. Drawn at the container's own width (1 SVG unit =
 *  1 px) so labels keep their size; dots of one row that would overlap are stacked in lanes above and below the row line
 *  (never hidden), and the row grows to fit them. Hover or focus a dot for the item; the table view lists every dot. */
function Dots({ chart, lead }) {
  const [tip, setTip] = useState(null);
  const ref = useRef(null);
  const [W, setW] = useState(lead ? 960 : 720);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(300, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const rows = chart.groups;
  const longest = Math.max(...rows.map((g) => shortName(g).length), 6);
  const L = Math.min(230, Math.max(80, longest * (lead ? 7.4 : 6.6) + 18), Math.round(W * 0.3)), R = 12, T = 8, B = 30;
  const r = lead && W > 700 ? 6 : W < 520 ? 4 : 5, gap = 2 * r + 3;
  // The window shows the months that hold items (at least six), so recent dots do not crowd one corner.
  const first = chart.points.map((p) => String(p.date).slice(0, 7)).sort()[0] ?? chart.months[0];
  const from = Math.max(0, Math.min(chart.months.indexOf(first) - 1, chart.months.length - 6));
  const months = chart.months.slice(from < 0 ? 0 : from);
  const start = Date.parse(`${months[0]}-01`), endD = new Date(`${months.at(-1)}-01`);
  const end = Date.UTC(endD.getUTCFullYear(), endD.getUTCMonth() + 1, 1);
  const x = (d) => L + (W - L - R) * ((Date.parse(d.length === 7 ? `${d}-15` : d.length === 4 ? `${d}-07-01` : d) - start) / (end - start));
  // lanes: within a row, a dot closer than `gap` px to one already placed in a lane moves to the next lane (0, +1, -1, +2 …)
  const placed = chart.points.map((p) => ({ p, cx: x(p.date) }));
  const lanesOf = new Map();
  const laneOrder = [0, 1, -1, 2, -2, 3, -3];
  const lane = placed.map(({ p, cx }) => {
    const used = lanesOf.get(p.group) ?? [];
    let k = laneOrder.find((l) => !used.some((u) => u.l === l && Math.abs(u.cx - cx) < gap)) ?? 0;
    used.push({ l: k, cx }); lanesOf.set(p.group, used);
    return k;
  });
  const span = new Map(rows.map((g) => { const ls = (lanesOf.get(g) ?? []).map((u) => u.l); return [g, [Math.min(0, ...ls), Math.max(0, ...ls)]]; }));
  const laneH = r * 2 + 2, base = lead ? 30 : 26;
  const rowH = (g) => Math.max(base, (span.get(g)[1] - span.get(g)[0] + 1) * laneH + 8);
  const tops = []; let acc = T;
  for (const g of rows) { tops.push(acc); acc += rowH(g); }
  const H = acc + B;
  const yMid = (gi) => { const g = rows[gi]; const [lo, hi] = span.get(g); return tops[gi] + rowH(g) / 2 - ((hi + lo) / 2) * laneH; };
  const step = Math.max(months.length > 30 ? 6 : months.length > 18 ? 3 : months.length > 9 ? 2 : 1, Math.ceil(52 / Math.max(1, (W - L - R) / months.length)));   // step 2: multi-year windows; never closer than 52 px
  return (
    <div class="obs-chart__plot obs-chart__plot--dots" ref={ref} onMouseLeave={() => setTip(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${chart.label}: ${chart.points.length} items`}>
        {rows.map((g, i) => i % 2 === 1 && <rect x={L} y={tops[i]} width={W - L - R} height={rowH(g)} class="obs-band" />)}
        {months.map((m, i) => (i % step === 0) && <g><line x1={x(`${m}-01`)} x2={x(`${m}-01`)} y1={T} y2={H - B} class="obs-gridline" />
          <text x={x(`${m}-01`) + 3} y={H - 12} class="obs-axis" text-anchor="start">{monthShort(m)}</text></g>)}
        {rows.map((g, i) => <g><text x={L - 10} y={yMid(i) + 4} class="obs-axis obs-axis--row" text-anchor="end"><title>{g}</title>{shortName(g).length > Math.floor((L - 14) / (lead ? 7.4 : 6.6)) ? `${shortName(g).slice(0, Math.floor((L - 14) / (lead ? 7.4 : 6.6)) - 1)}…` : shortName(g)}</text>
          <line x1={L} x2={W - R} y1={yMid(i)} y2={yMid(i)} class="obs-gridline obs-gridline--row" /></g>)}
        {placed.map(({ p, cx }, k) => {
          const gi = rows.indexOf(p.group);
          const si = chart.series.findIndex((s) => s.key === p.series);
          const cy = yMid(gi) + lane[k] * laneH;
          const show = () => setTip({ x: Math.min(cx / W * 100, 72), y: (cy / H) * 100, title: p.title, lines: [dateText(p.date), `${p.group} · ${chart.series[si]?.label ?? 'Not stated'}`] });
          return <g class="obs-dot" tabindex="0" role="img" aria-label={`${p.title}, ${dateText(p.date)}, ${p.group}, ${chart.series[si]?.label ?? 'not stated'}`} onMouseEnter={show} onFocus={show} onBlur={() => setTip(null)}>
            <circle cx={cx} cy={cy} r={r + 5} fill="transparent" />
            <circle cx={cx} cy={cy} r={r} fill={colorOf(p.series ?? 'not_stated', si)} stroke="#FFFFFF" stroke-width="2" /></g>;
        })}
        <line x1={L} x2={W - R} y1={H - B} y2={H - B} class="obs-base" />
      </svg>
      {tip && <div class="obs-tip is-dark" role="status" style={`left:${tip.x}%; top:${tip.y}%`}><strong>{tip.title}</strong>{tip.lines.map((l) => <span>{l}</span>)}</div>}
    </div>
  );
}

/** A count matrix (rows × columns) as a quiet heat table: one teal hue, darker where more of the row's items have the
 *  column's value (the cell's own count is written in it: a small grid read like a table). Never a total across columns. */
const RAMP = ['#F4F1EA', '#D6EBEC', '#A8D2D6', '#5FA8B0', '#00707B'];
const rampStep = (n, total) => (!n ? 0 : Math.min(4, 1 + Math.floor((n / Math.max(1, total)) * 3.999)));
function Matrix({ chart, O }) {
  const [tip, setTip] = useState(null);
  const cell = (r, c) => chart.cells.find((x) => x.row === r && x.column === c)?.n ?? 0;
  const M = O.matrix ?? {};
  return (
    <div class="obs-matrix" onMouseLeave={() => setTip(null)}>
      <div class="obs-matrix__wrap">
        <table class="obs-matrix__table">
          <caption class="visually-hidden">{chart.label}</caption>
          <thead><tr><th scope="col"><span class="visually-hidden">Row</span></th>{chart.columns.map((c) => <th scope="col" title={c.definition ?? c.label}><span>{c.label}</span></th>)}</tr></thead>
          <tbody>{chart.rows.map((r) => (
            <tr><th scope="row" title={r.label}><span class="obs-matrix__name">{shortName(r.label)}</span><span class="obs-matrix__n">{num(r.total)}</span></th>
              {chart.columns.map((c) => { const n = cell(r.key, c.key); const k = rampStep(n, r.total), dark = k >= 3;
                const text = `${r.label} · ${c.label}: ${fill(M.of ?? '{n} of {total}', { n: num(n), total: num(r.total) })}`;
                return <td class={`obs-matrix__cell${dark ? ' is-dark' : ''}${n ? '' : ' is-zero'}`} style={`background:${RAMP[k]}`} tabindex="0" aria-label={text}
                  onMouseEnter={() => setTip({ key: `${r.key}|${c.key}`, text })} onFocus={() => setTip({ key: `${r.key}|${c.key}`, text })} onBlur={() => setTip(null)}>
                  {n ? (chart.link?.param ? <a class="obs-matrix__a" href={dbHref(chart.link, { [chart.link.param]: r.key, [chart.link.columnParam ?? 'column']: c.key })} aria-label={`${text} — ${chart.link.label}`}>{num(n)}</a> : num(n)) : <span aria-hidden="true">·</span>}</td>; })}
            </tr>))}</tbody>
        </table>
      </div>
      <p class="obs-matrix__legend"><span class="obs-matrix__ramp" aria-hidden="true">{RAMP.map((c) => <span style={`background:${c}`} />)}</span>{M.note}</p>
      {tip && <p class="obs-matrix__tip" role="status">{tip.text}</p>}
      {chart.other && <p class="obs-chart__axis-note">{fill(M.other ?? '', { rows: num(chart.other.rows), total: num(chart.other.total) })}</p>}
    </div>
  );
}

/** Horizontal bars (HTML, so they reflow on a phone): one per value, the parts of a bar in series order with a 2 px gap,
 *  a 4 px rounded end, the total at the end of each bar; hover or focus gives the parts. */
function Bars({ chart }) {
  const [tip, setTip] = useState(null);
  const max = Math.max(1, ...chart.bars.map((b) => b.total));
  return (
    <div class="obs-bars" onMouseLeave={() => setTip(null)}>
      <ol class="obs-bars__list">
        {chart.bars.map((b) => {
          const lines = b.parts.filter((p) => p.n > 0).map((p) => `${chart.series.find((s) => s.key === p.key)?.label ?? p.key}: ${num(p.n)}`);
          const show = () => setTip({ key: b.key, title: b.label, lines: chart.series.length > 1 ? lines : [] });
          return (
            <li class="obs-bars__row" tabindex="0" aria-label={`${b.label}: ${num(b.total)}${chart.series.length > 1 ? ` (${lines.join(', ')})` : ''}`} onMouseEnter={show} onFocus={show} onBlur={() => setTip(null)}>
              <span class="obs-bars__label" title={b.label}>{chart.link?.param ? <a href={dbHref(chart.link, { [chart.link.param]: b.key, ...period(chart) })}>{shortName(b.label)}</a> : shortName(b.label)}</span>
              <span class="obs-bars__track">
                <span class="obs-bars__bar" style={`width:${(b.total / max) * 100}%`}>
                  {b.parts.filter((p) => p.n > 0).map((p) => <span class="obs-bars__part" style={`flex:${p.n} 1 0; background:${b.key === 'not_stated' ? '#C9C4B8' : colorOf(p.key, chart.series.findIndex((s) => s.key === p.key))}`} />)}   {/* "Not stated": muted, whatever its parts */}
                </span>
                <span class="obs-bars__n obs-num">{num(b.total)}</span>
              </span>
              {tip?.key === b.key && tip.lines.length > 0 && <span class="obs-bars__tip is-dark" role="status">{tip.lines.join(' · ')}</span>}
            </li>
          );
        })}
      </ol>
      {chart.other && <p class="obs-chart__axis-note">+ {num(chart.other.values)} more values, held by {num(chart.other.total)} items in all (each item counted once; in the table)</p>}
    </div>
  );
}

export function Legend({ chart }) {
  const keys = chart.kind === 'dots' ? chart.series.filter((s) => chart.points.some((p) => (p.series ?? 'not_stated') === s.key)) : chart.series;
  if (chart.kind === 'matrix' || isStep2Chart(chart) || isValueChart(chart)) return null;
  if (chart.kind === 'columns' || chart.kind === 'multiples' || keys.length < 2 || (chart.kind === 'bars' && keys[0]?.key === 'all')) return null;
  return <ul class="obs-legend">{keys.map((s, i) => <li><span class={`obs-legend__key${chart.kind === 'dots' ? ' obs-legend__key--dot' : ''}`} style={`background:${colorOf(s.key, i)}`} aria-hidden="true" />{s.label}</li>)}</ul>;
}

export function ChartTable({ chart, O }) {
  if (chart.kind === 'matrix') return (
    <div class="obs-table-wrap"><table class="obs-table obs-table--compact"><caption class="visually-hidden">{chart.label}</caption>
      <thead><tr><th scope="col">Row</th><th scope="col" class="obs-num">{O.indicators.total}</th>{chart.columns.map((c) => <th scope="col" class="obs-num">{c.label}</th>)}</tr></thead>
      <tbody>{chart.rows.map((r) => <tr><th scope="row">{r.label}</th><td class="obs-num">{num(r.total)}</td>{chart.columns.map((c) => <td class="obs-num">{num(chart.cells.find((x) => x.row === r.key && x.column === c.key)?.n ?? 0)}</td>)}</tr>)}</tbody></table></div>);
  if (chart.kind === 'bars') return (
    <div class="obs-table-wrap"><table class="obs-table obs-table--compact"><caption class="visually-hidden">{chart.label}</caption>
      <thead><tr><th scope="col">Value</th>{chart.series.length > 1 && chart.series.map((s) => <th scope="col" class="obs-num">{s.label}</th>)}<th scope="col" class="obs-num">{O.indicators.total}</th></tr></thead>
      <tbody>{chart.bars.map((b) => <tr><th scope="row">{b.label}</th>{chart.series.length > 1 && b.parts.map((p) => <td class="obs-num">{num(p.n)}</td>)}<td class="obs-num">{num(b.total)}</td></tr>)}
        {chart.other && <tr><th scope="row">Other ({num(chart.other.values)})</th>{chart.series.length > 1 && chart.series.map(() => <td class="obs-num">—</td>)}<td class="obs-num">{num(chart.other.total)}</td></tr>}</tbody></table></div>);
  if (chart.kind === 'dots') return (
    <div class="obs-table-wrap"><table class="obs-table obs-table--compact"><caption class="visually-hidden">{chart.label}</caption>
      <thead><tr><th scope="col">Item</th><th scope="col">Date</th><th scope="col">Row</th><th scope="col">Series</th></tr></thead>
      <tbody>{chart.points.map((p) => <tr><td>{p.title}</td><td>{dateText(p.date)}</td><td>{p.group}</td><td>{chart.series.find((s) => s.key === p.series)?.label ?? 'Not stated'}</td></tr>)}</tbody></table></div>);
  return (
    <div class="obs-table-wrap"><table class="obs-table obs-table--compact"><caption class="visually-hidden">{chart.label}</caption>
      <thead><tr><th scope="col">{O.indicators.month}</th>{chart.series.map((s) => <th scope="col" class="obs-num">{s.label}</th>)}{chart.series.length > 1 && chart.kind !== 'multiples' && <th scope="col" class="obs-num">{O.indicators.total}</th>}</tr></thead>
      <tbody>{chart.months.map((m, i) => <tr><th scope="row">{monthText(m)}</th>{chart.series.map((s) => <td class="obs-num">{num(s.points[i]?.n)}</td>)}
        {chart.series.length > 1 && chart.kind !== 'multiples' && <td class="obs-num">{num(chart.series.reduce((a, s) => a + (s.points[i]?.n ?? 0), 0))}</td>}</tr>)}</tbody></table></div>);
}

export function ChartCard({ chart, O, preview, lead, compact }) {
  const [table, setTable] = useState(false);
  const total = isValueChart(chart) ? valueTotal(chart) : isStep2Chart(chart) ? step2Total(chart) : chart.kind === 'dots' ? chart.points.length : chart.kind === 'bars' ? chart.bars.reduce((a, b) => a + b.total, 0) : chart.kind === 'matrix' ? (chart.rows ?? []).length
    : (chart.series ?? []).reduce((a, s) => a + (s.points ?? []).reduce((b, p) => b + p.n, 0), 0);
  return (
    <figure class={`obs-chart obs-chart--${chart.kind}${lead ? ' obs-chart--lead' : ''}`} data-chart={chart.id} id={lead ? undefined : `chart-${chart.id}`}>
      <figcaption>
        <h3 class="obs-chart__title">{chart.label}</h3>
        <p class="obs-chart__rule">{String(chart.rule).replace(/^DRAFT — /, '')}</p>
        {/* Computed notes served with the chart: the months it covers, how many items are not drawn (a cap), how a list field is counted. */}
        {[chart.note, chart.counting_note].filter(Boolean).map((t) => <p class="obs-chart__rule obs-chart__note">{String(t).replace(/DRAFT — /g, '')}</p>)}
      </figcaption>
      {total === 0 ? <p class="obs-empty-line">{(EMPTY.trackers[chart.tracker] && EMPTY.notes[EMPTY.trackers[chart.tracker]]) || O.indicators.empty}</p> : (
        <>
          <Legend chart={chart} />
          {isValueChart(chart) ? <ValueBody chart={chart} table={table} /> : isStep2Chart(chart) ? <Step2Body chart={chart} table={table} /> : table ? <ChartTable chart={chart} O={O} /> : chart.kind === 'bars' ? <Bars chart={chart} /> : chart.kind === 'multiples' ? <Multiples chart={chart} /> : chart.kind === 'dots' ? <Dots chart={chart} lead={lead} />
            : chart.kind === 'matrix' ? <Matrix chart={chart} O={O} /> : ['columns', 'stacked'].includes(chart.kind) ? <Columns chart={chart} height={compact ? 180 : 220} /> : <p class="obs-small">{O.indicators.empty}</p>}
          <div class="obs-chart__foot">
            {chart.outside_window > 0 && <span>{fill(O.indicators.outside, { n: num(chart.outside_window), months: num(chart.months?.length ?? 12) })}</span>}
            {chart.year_only > 0 && ['columns', 'stacked', 'multiples', 'dots'].includes(chart.kind) && <span>{fill(O.indicators.yearOnly, { n: num(chart.year_only) })}</span>}
            {chart.undated > 0 && <span>{fill(O.indicators.undated, { n: num(chart.undated) })}</span>}
            {preview && <span class="obs-chart__preview">{O.preview.banner}</span>}
            {chart.link && <a class="obs-chart__dblink" href={dbHref(chart.link, period(chart))}>{chart.link.label} →</a>}
            <button type="button" class="obs-linkbtn" aria-pressed={table} onClick={() => setTable(!table)}>{table ? O.indicators.chart : O.indicators.table}</button>
          </div>
        </>
      )}
    </figure>
  );
}

// ---- for the figure frame of the key questions (design pass, 1 Dec 2026; obs/Figures.jsx): the same chart bodies and
// table views as ChartCard, without its own frame, so that a ds Figure can hold Chart / Table / Method as layers.
export const chartTotal = (chart) => (isValueChart(chart) ? valueTotal(chart) : isStep2Chart(chart) ? step2Total(chart) : chart.kind === 'dots' ? chart.points.length : chart.kind === 'bars' ? chart.bars.reduce((a, b) => a + b.total, 0) : chart.kind === 'matrix' ? (chart.rows ?? []).length
  : (chart.series ?? []).reduce((a, s) => a + (s.points ?? []).reduce((b, p) => b + p.n, 0), 0));
/** The drawing of a chart (table = false) or its table view (table = true). */
export function ChartBody({ chart, O, table = false, lead, compact }) {
  if (isValueChart(chart)) return <ValueBody chart={chart} table={table} />;
  if (isStep2Chart(chart)) return <Step2Body chart={chart} table={table} />;
  if (table) return <ChartTable chart={chart} O={O} />;
  return chart.kind === 'bars' ? <Bars chart={chart} /> : chart.kind === 'multiples' ? <Multiples chart={chart} /> : chart.kind === 'dots' ? <Dots chart={chart} lead={lead} />
    : chart.kind === 'matrix' ? <Matrix chart={chart} O={O} /> : ['columns', 'stacked'].includes(chart.kind) ? <Columns chart={chart} height={compact ? 180 : 220} /> : null;
}
