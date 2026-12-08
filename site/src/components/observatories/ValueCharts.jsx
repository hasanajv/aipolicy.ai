// The chart forms of the AI Risk Intelligence and AI Socioeconomic Impact observatories (step 2; docs/OBSERVATORIES.md
// §29–§30), drawn from the API's written rules — nothing is computed, estimated, combined or ranked here.
//   * LevelMatrix — the risk register's category × evidence level matrix: each level its own colour AND its own mark
//     (documented: solid, potential: outlined, speculative: hatched), so a speculative scenario never looks like a fact;
//     each row links to the register filtered to that category.
//   * LinesChart  — published values over periods (official statistics): one panel per indicator, every country a quiet
//     line, the EU-27 aggregate in ink, the country the reader picks in teal; values as published, gaps left as gaps.
//   * PointsChart — published survey results: one panel per question, one row per country in alphabetical order, a dot per
//     answer on a 0–100 % scale; results of different questions are never set side by side.
// Each has a table view, a legend for ≥ 2 series and hover/focus details. Colours (validated with the dataviz validator on
// white, 1 Dec 2026): #00707B, #B47A12, #3B66B0 — worst adjacent CVD ΔE 16.1, normal ΔE 23.2, contrast ≥ 3:1 (the brand
// teal sits below the chroma floor, as in §22: labels, marks and tables carry identity, never colour alone).
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { num } from '../arms/obs/data.js';
import W from '../../content/arms/observatories.json';
import './value-charts.css';

const V = W.valueCharts ?? {};
export const LEVEL = {
  documented_events: { color: '#00707B', mark: 'solid' },
  potential_risk: { color: '#B47A12', mark: 'outline' },
  speculative_scenario: { color: '#3B66B0', mark: 'hatch' },
};
export const isLevelMatrix = (c) => c.kind === 'matrix' && !Array.isArray(c.series) && (c.columns ?? []).length > 0 && c.columns.every((x) => x.key in LEVEL);
export const isValueChart = (c) => c.kind === 'lines' || c.kind === 'points' || isLevelMatrix(c);
export const valueTotal = (c) => (c.kind === 'lines' ? (c.groups ?? []).reduce((a, g) => a + g.lines.length, 0) : c.kind === 'points' ? (c.groups ?? []).reduce((a, g) => a + g.rows.length, 0) : (c.cells ?? []).length);
const fill = (s, o) => String(s ?? '').replace(/\{(\w+)\}/g, (_, k) => (o[k] ?? ''));

function useWidth(min = 300) {
  const ref = useRef(null);
  const [w, setW] = useState(680);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(min, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}
const niceMax = (v) => { for (const m of [5, 10, 20, 25, 40, 50, 60, 80, 100]) if (v <= m) return m; return Math.ceil(v / 50) * 50; };

/** A level's swatch: solid, outlined or hatched (never colour alone). */
export function LevelKey({ k, size = 12 }) {
  const l = LEVEL[k] ?? { color: '#8C8577', mark: 'solid' };
  return <span class={`vc-key vc-key--${l.mark}`} style={`--c:${l.color};width:${size}px;height:${size}px`} aria-hidden="true" />;
}

// ------------------------------------------------------------------ risk register matrix
function LevelMatrix({ chart, table }) {
  const [tip, setTip] = useState(null);
  const cell = (r, c) => chart.cells.find((x) => x.row === r && x.column === c)?.n ?? 0;
  const max = Math.max(1, ...chart.cells.map((x) => x.n));
  const href = (r) => `?t=register&category=${encodeURIComponent(r.key)}#trackers`;
  if (table) return (
    <div class="obs-table-wrap"><table class="obs-table obs-table--compact"><caption class="visually-hidden">{chart.label}</caption>
      <thead><tr><th scope="col">{V.category}</th>{chart.columns.map((c) => <th scope="col" class="obs-num">{c.label}</th>)}<th scope="col" class="obs-num">{V.total}</th></tr></thead>
      <tbody>{chart.rows.map((r) => <tr><th scope="row">{r.label}</th>{chart.columns.map((c) => <td class="obs-num">{num(cell(r.key, c.key))}</td>)}<td class="obs-num">{num(r.total)}</td></tr>)}</tbody></table></div>);
  return (
    <div class="vc-lm" onMouseLeave={() => setTip(null)}>
      <ul class="vc-legend">{chart.columns.map((c) => <li title={c.definition ?? undefined}><LevelKey k={c.key} />{c.label}</li>)}</ul>
      <div class="vc-lm__wrap">
        <table class="vc-lm__table">
          <caption class="visually-hidden">{chart.label}</caption>
          <thead><tr><th scope="col"><span class="visually-hidden">{V.category}</span></th>{chart.columns.map((c) => <th scope="col" title={c.definition ?? c.label}><span class="vc-lm__col"><LevelKey k={c.key} size={10} /><span>{String(c.label).split(' ')[0]}<span class="vc-lm__rest"> {String(c.label).split(' ').slice(1).join(' ')}</span></span></span></th>)}</tr></thead>
          <tbody>{chart.rows.map((r) => (
            <tr class={r.total ? '' : 'is-empty'}>
              <th scope="row"><a href={href(r)} class="vc-lm__row">{r.label}</a><span class="vc-lm__n">{r.total === 1 ? V.statement : r.total ? fill(V.statements, { n: num(r.total) }) : V.noStatement}</span></th>
              {chart.columns.map((c) => {
                const n = cell(r.key, c.key), l = LEVEL[c.key];
                const text = `${r.label} · ${c.label}: ${n === 1 ? V.statement : fill(V.statements, { n: num(n) })}`;
                const show = () => setTip(text);
                return (
                  <td class="vc-lm__cell" tabindex="0" aria-label={text} onMouseEnter={show} onFocus={show} onBlur={() => setTip(null)}>
                    {n ? <span class={`vc-lm__bar vc-key--${l.mark}`} style={`--c:${l.color};width:${Math.max(18, (n / max) * 100)}%`}><span class="vc-lm__v">{num(n)}</span></span> : <span class="vc-lm__zero" aria-hidden="true">·</span>}
                  </td>
                );
              })}
            </tr>
          ))}</tbody>
        </table>
      </div>
      <p class="vc-tip" role="status">{tip ?? V.matrixHint}</p>
    </div>
  );
}

// ------------------------------------------------------------------ published values over periods
const REF = 'EU27_2020';
function LinesChart({ chart, table }) {
  const [gi, setGi] = useState(0);
  const g = chart.groups[Math.min(gi, chart.groups.length - 1)];
  const choices = useMemo(() => [...new Set(chart.groups.flatMap((x) => x.lines.map((l) => `${l.key}|${l.label}`)))].map((s) => s.split('|')).filter(([k]) => k !== REF).sort((a, b) => a[1].localeCompare(b[1])), [chart]);
  const [pick, setPick] = useState(() => (choices.find(([k]) => k === 'DE') ?? choices[0] ?? [''])[0]);
  const [hover, setHover] = useState(null);
  const [ref, W0] = useWidth(300);
  if (!g) return null;
  const periods = g.periods;
  const vals = g.lines.flatMap((l) => l.points.map((p) => p.value)).filter((v) => v != null);
  const max = niceMax(Math.max(5, ...vals));
  const Wd = W0, H = Math.round(Math.min(320, Math.max(220, Wd * 0.42))), L = 36, R = 96, T = 12, B = 26;
  const x = (i) => L + (periods.length < 2 ? (Wd - L - R) / 2 : ((Wd - L - R) * i) / (periods.length - 1));
  const y = (v) => T + (H - T - B) * (1 - v / max);
  const path = (l) => { let d = '', on = false; l.points.forEach((p) => { const i = periods.indexOf(p.period); if (p.value == null || i < 0) { on = false; return; } d += `${on ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)} `; on = true; }); return d; };
  const refL = g.lines.find((l) => l.key === REF), sel = g.lines.find((l) => l.key === pick), hov = hover ? g.lines.find((l) => l.key === hover) : null;
  const last = (l) => [...l.points].reverse().find((p) => p.value != null);
  const label = (l, cls) => { const p = last(l); if (!p) return null; const i = periods.indexOf(p.period); return <text x={x(i) + 8} y={y(p.value) + 4} class={`vc-lab ${cls}`}>{l.label.length > 14 ? `${l.label.slice(0, 13)}…` : l.label} {p.text}</text>; };
  const ticks = [0, max / 2, max];
  if (table) return (
    <div class="obs-table-wrap"><table class="obs-table obs-table--compact"><caption class="visually-hidden">{g.label}</caption>
      <thead><tr><th scope="col">{V.country}</th>{periods.map((p) => <th scope="col" class="obs-num">{p}</th>)}</tr></thead>
      <tbody>{g.lines.map((l) => <tr><th scope="row">{l.label}</th>{periods.map((p) => <td class="obs-num">{l.points.find((q) => q.period === p)?.text ?? '—'}</td>)}</tr>)}</tbody></table></div>);
  return (
    <div class="vc-lines">
      {chart.groups.length > 1 && <div class="vc-tabs" role="group" aria-label={V.indicator}>{chart.groups.map((x0, i) => <button type="button" class="vc-tab" aria-pressed={i === gi} onClick={() => setGi(i)}>{x0.label}</button>)}</div>}
      <div class="vc-lines__bar">
        <p class="vc-unit">{g.unit}{g.definition ? <span class="vc-def"> · {g.definition}</span> : null}</p>
        <label class="vc-pick"><span>{V.follow}</span>
          <select value={pick} onChange={(e) => setPick(e.currentTarget.value)}>{choices.map(([k, n]) => <option value={k}>{n}</option>)}</select></label>
      </div>
      <ul class="vc-legend">
        <li><span class="vc-line vc-line--ref" aria-hidden="true" />{refL?.label ?? 'EU-27'}</li>
        <li><span class="vc-line vc-line--sel" aria-hidden="true" />{sel?.label ?? '—'}</li>
        <li><span class="vc-line vc-line--bg" aria-hidden="true" />{fill(V.others, { n: num(Math.max(0, g.lines.length - 2)) })}</li>
      </ul>
      <div class="vc-plot" ref={ref} onMouseLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${Wd} ${H}`} role="img" aria-label={`${g.label}: ${g.lines.length} ${V.country}`}>
          {ticks.map((t) => <g><line x1={L} x2={Wd - R} y1={y(t)} y2={y(t)} class="obs-gridline" /><text x={L - 6} y={y(t) + 4} class="obs-axis" text-anchor="end">{num(t)}</text></g>)}
          {periods.map((p, i) => <text x={x(i)} y={H - 8} class="obs-axis" text-anchor="middle">{p}</text>)}
          {g.lines.filter((l) => l !== refL && l !== sel).map((l) => <path d={path(l)} class={`vc-bg${hover === l.key ? ' is-hover' : ''}`} onMouseEnter={() => setHover(l.key)} onClick={() => setPick(l.key)}><title>{l.label}</title></path>)}
          {refL && <path d={path(refL)} class="vc-ref" />}
          {sel && <path d={path(sel)} class="vc-sel" />}
          {[refL, sel].filter(Boolean).flatMap((l) => l.points.filter((p) => p.value != null).map((p) => <circle cx={x(periods.indexOf(p.period))} cy={y(p.value)} r="4" class={l === sel ? 'vc-dot vc-dot--sel' : 'vc-dot vc-dot--ref'}><title>{`${l.label}, ${p.period}: ${p.text}`}</title></circle>))}
          {refL && label(refL, 'vc-lab--ref')}
          {sel && label(sel, 'vc-lab--sel')}
        </svg>
      </div>
      <p class="vc-tip" role="status">{hov ? `${hov.label}: ${hov.points.map((p) => `${p.period} ${p.text ?? '—'}`).join(' · ')}` : V.linesHint}</p>
    </div>
  );
}

// ------------------------------------------------------------------ published survey results
const ANSWER_COLOR = ['#B47A12', '#00707B', '#3B66B0'];
function PointsChart({ chart, table }) {
  const [gi, setGi] = useState(0);
  const [tip, setTip] = useState(null);
  const g = chart.groups[Math.min(gi, chart.groups.length - 1)];
  if (!g) return null;
  const present = chart.series.filter((s) => g.rows.some((r) => r.points.some((p) => p.series === s.key)));
  const color = (k) => ANSWER_COLOR[chart.series.findIndex((s) => s.key === k) % ANSWER_COLOR.length];
  if (table) return (
    <div class="obs-table-wrap"><table class="obs-table obs-table--compact"><caption class="visually-hidden">{g.label}</caption>
      <thead><tr><th scope="col">{V.country}</th>{present.map((s) => <th scope="col" class="obs-num">{s.label}</th>)}</tr></thead>
      <tbody>{g.rows.map((r) => <tr><th scope="row">{r.label}</th>{present.map((s) => <td class="obs-num">{r.points.find((p) => p.series === s.key)?.text ?? '—'}</td>)}</tr>)}</tbody></table></div>);
  return (
    <div class="vc-points" onMouseLeave={() => setTip(null)}>
      {chart.groups.length > 1 && <div class="vc-tabs" role="group" aria-label={V.question}>{chart.groups.map((x0, i) => <button type="button" class="vc-tab" aria-pressed={i === gi} onClick={() => setGi(i)}>{x0.label}</button>)}</div>}
      {g.definition && <p class="vc-wording">“{g.definition}”</p>}
      {present.length > 1 && <ul class="vc-legend">{present.map((s) => <li><span class="vc-dotkey" style={`background:${color(s.key)}`} aria-hidden="true" />{s.label}</li>)}</ul>}
      <div class="vc-pts" role="list">
        <div class="vc-pts__axis" aria-hidden="true"><span /><span class="vc-pts__scale">{[0, 25, 50, 75, 100].map((t) => <i style={`left:${t}%`}>{t}%</i>)}</span></div>
        {g.rows.map((r) => {
          const vs = r.points.filter((p) => p.value != null).map((p) => p.value);
          const lo = Math.min(...vs), hi = Math.max(...vs);
          return (
            <div class="vc-pts__row" role="listitem">
              <span class="vc-pts__name">{r.label}</span>
              <span class="vc-pts__track">
                {[25, 50, 75].map((t) => <i class="vc-pts__grid" style={`left:${t}%`} aria-hidden="true" />)}
                {vs.length > 1 && <span class="vc-pts__span" style={`left:${lo}%;width:${hi - lo}%`} aria-hidden="true" />}
                {r.points.filter((p) => p.value != null).map((p) => {
                  const text = `${r.label} — ${chart.series.find((s) => s.key === p.series)?.label ?? p.series}: ${p.text}`;
                  return <span class="vc-pts__dot" tabindex="0" role="img" style={`left:${p.value}%;background:${color(p.series)}`} aria-label={text} onMouseEnter={() => setTip(text)} onFocus={() => setTip(text)} onBlur={() => setTip(null)} />;
                })}
              </span>
            </div>
          );
        })}
      </div>
      <p class="vc-tip" role="status">{tip ?? V.pointsHint}</p>
    </div>
  );
}

export function ValueBody({ chart, table }) {
  if (chart.kind === 'lines') return <LinesChart chart={chart} table={table} />;
  if (chart.kind === 'points') return <PointsChart chart={chart} table={table} />;
  return <LevelMatrix chart={chart} table={table} />;
}
