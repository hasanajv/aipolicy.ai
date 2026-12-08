// The step-2 chart forms of the AI Safety and AI Geopolitics observatories (docs/OBSERVATORIES.md §27), drawn from the API's
// written rules; nothing is computed, converted, summed or ranked here.
//   * StatusMatrix — a matrix whose cells carry a STATE (e.g. the evidence of delivery of a developer's promise under an
//     instrument): one labelled pill per item, coloured by its state; empty where the developer made no such promise.
//   * ScaleChart   — legal thresholds on a scale of powers of ten, one row per unit (units never share a row); numbered
//     marks and a key list, so labels never collide at any width.
//   * AmountsChart — announced amounts, one panel per currency (never converted, never added up across panels), one bar
//     per announcement in date order; each panel has its own scale.
// Each has a table view, a legend for ≥ 2 states and hover/focus details. Colours: step2-palette.js (validated).
import { useEffect, useRef, useState } from 'preact/hooks';
import { dateText, num } from '../arms/obs/data.js';
import { step2Color, inkOn } from './step2-palette.js';

/** A filled state, or — for "not yet assessed" — a quiet outline, so the evidenced states carry the weight. */
const QUIET = new Set(['not_assessed']);
const fillStyle = (k) => (QUIET.has(k) ? 'background:transparent;color:#4A4F5C;box-shadow:inset 0 0 0 1px #8C8577' : `background:${step2Color(k)};color:${inkOn(k)}`);
import './step2-charts.css';
import XP from '../../content/explorer.json';
const SF = XP.showFirst;
const strip = (t) => String(t ?? '').replace(/^DRAFT — /, '');
const fill = (t, o) => String(t ?? '').replace(/\{(\w+)\}/g, (_, k) => String(o[k] ?? ''));

/** Is this a chart drawn here (rather than by the shared chart card)? */
export const isStep2Chart = (c) => c.kind === 'scale' || c.kind === 'amounts' || (c.kind === 'matrix' && (Array.isArray(c.series) || c.latest === true));
export const step2Total = (c) => (c.kind === 'matrix' ? c.cells.length : (c.points ?? []).length);
const short = (s) => String(s ?? '').replace(/\s*\([^)]*\)\s*$/, '').trim() || String(s ?? '');

function StateLegend({ series, counts }) {
  if (!series || series.length < 2) return null;
  return (
    <ul class="s2-legend">{series.map((s) => (
      <li title={s.definition ?? undefined}><span class="s2-legend__key" style={fillStyle(s.key)} aria-hidden="true" />{s.label}{counts && <span class="s2-legend__n">{num(counts[s.key] ?? 0)}</span>}</li>
    ))}</ul>
  );
}

// ------------------------------------------------------------------ the state matrix
// Show what exists first (owner, 2 Dec 2026; docs/architecture/DECISIONS.md): by default the rows with the most decided or
// evidenced cells come first, then by the strength of the evidence (Done > done after the date > Partly > the other
// stated states), alphabetical within; rows whose every cell is "not yet assessed" go last, under a quiet separator,
// folded after a few rows. "A–Z" keeps the alphabetical order. "·" (no promise under that instrument) is "not
// applicable", said in the legend.
const STRENGTH = { done: 0, done_after_due: 1, done_after_deadline: 1, partial: 2, partly: 2 };
const EVIDENCED = (k) => !QUIET.has(k);
function rowOrder(chart) {
  const parts = (r) => chart.cells.filter((x) => x.row === r.key).flatMap((x) => x.parts ?? []);
  const info = new Map(chart.rows.map((r) => { const ps = parts(r); const ev = ps.filter((p) => EVIDENCED(p.key));
    return [r.key, { evidenced: ev.reduce((n, p) => n + p.n, 0), best: Math.min(9, ...ev.map((p) => STRENGTH[p.key] ?? 5)), empty: ev.length === 0 }]; }));
  const byEvidence = [...chart.rows].sort((a, b) => { const x = info.get(a.key), y = info.get(b.key);
    return (x.empty - y.empty) || (y.evidenced - x.evidenced) || (x.best - y.best) || String(a.label).localeCompare(String(b.label)); });
  return { byEvidence, info };
}
const FOLD = 3;
function StatusMatrix({ chart, table }) {
  const [tip, setTip] = useState(null);
  const [order, setOrder] = useState('evidence');
  const [all, setAll] = useState(false);
  const label = (k) => chart.series.find((s) => s.key === k)?.label ?? k;
  const cell = (r, c) => chart.cells.find((x) => x.row === r.key && x.column === c.key);
  const counts = {};
  for (const x of chart.cells) for (const p of x.parts ?? []) counts[p.key] = (counts[p.key] ?? 0) + p.n;
  const { byEvidence, info } = rowOrder(chart);
  const rows = order === 'evidence' ? byEvidence : [...chart.rows].sort((a, b) => String(a.label).localeCompare(String(b.label)));
  const full = rows.filter((r) => !info.get(r.key).empty), empty = rows.filter((r) => info.get(r.key).empty);
  // What exists first in the summary too: the evidenced states, then the gap ("5 done · 33 not yet assessed").
  const summary = [...chart.series].sort((a, b) => QUIET.has(a.key) - QUIET.has(b.key)).filter((x) => counts[x.key]).map((x) => `${num(counts[x.key])} ${String(x.label).toLowerCase()}`).join(' · ');
  if (table) return (
    <div class="obs-table-wrap"><table class="obs-table obs-table--compact"><caption class="visually-hidden">{chart.label}</caption>
      <thead><tr><th scope="col">Row</th>{chart.columns.map((c) => <th scope="col">{c.label}</th>)}</tr></thead>
      <tbody>{byEvidence.map((r) => <tr><th scope="row">{r.label}</th>{chart.columns.map((c) => { const x = cell(r, c); return <td>{x ? (x.parts ?? []).map((p) => `${label(p.key)}${p.n > 1 ? ` (${p.n})` : ''}`).join('; ') : SF.notApplicable}</td>; })}</tr>)}</tbody>
    </table><p class="obs-small">{strip(SF.noPromise)}</p></div>);
  const line = (r) => (
            <tr class={info.get(r.key).empty ? 's2-row--empty' : ''}>
              <th scope="row" title={r.label}>{r.label}</th>
              {chart.columns.map((c) => {
                const x = cell(r, c);
                if (!x) return <td class="s2-matrix__none"><span aria-label={`${r.label}, ${c.label}: no promise`}>·</span></td>;
                return (
                  <td>{(x.parts ?? []).map((p) => {
                    const text = `${r.label} — ${c.label}: ${label(p.key)}`;
                    const show = () => setTip(text);
                    return <span class="s2-pill" tabindex="0" style={fillStyle(p.key)} aria-label={text} onMouseEnter={show} onFocus={show} onBlur={() => setTip(null)}>
                      {label(p.key)}{p.n > 1 ? ` ×${p.n}` : ''}</span>;
                  })}</td>
                );
              })}
            </tr>
  );
  const sorted = order === 'evidence';
  const shownEmpty = sorted && !all ? empty.slice(0, FOLD) : empty;
  return (
    <div class="s2-matrix" data-no-justify onMouseLeave={() => setTip(null)}>
      {summary && <p class="s2-summary">{summary}</p>}
      <div class="s2-matrix__bar">
        <StateLegend series={[...chart.series].sort((a, b) => QUIET.has(a.key) - QUIET.has(b.key))} counts={counts} />
        <div class="s2-order" role="group" aria-label={SF.sortLabel}>
          <span class="s2-order__k" aria-hidden="true">{SF.sortLabel}</span>
          <button type="button" aria-pressed={sorted ? 'true' : 'false'} onClick={() => setOrder('evidence')}>{SF.evidenceFirst}</button>
          <button type="button" aria-pressed={sorted ? 'false' : 'true'} onClick={() => setOrder('az')}>{SF.alphabetical}</button>
        </div>
      </div>
      <p class="s2-na">{strip(SF.noPromise)}</p>
      <div class="s2-matrix__wrap">
        <table class="s2-matrix__table">
          <caption class="visually-hidden">{chart.label}</caption>
          <thead><tr><th scope="col"><span class="visually-hidden">Row</span></th>{chart.columns.map((c) => <th scope="col" title={c.definition ?? c.label}>{short(c.label)}</th>)}</tr></thead>
          <tbody>
            {(sorted ? full : rows).map(line)}
            {sorted && empty.length > 0 && <tr class="s2-sep"><th scope="rowgroup" colSpan={chart.columns.length + 1}>{fill(SF.notYet, { n: num(empty.length) })}</th></tr>}
            {sorted && shownEmpty.map(line)}
          </tbody>
        </table>
      </div>
      {sorted && empty.length > FOLD && <p class="s2-more"><button type="button" class="obs-linkbtn" aria-expanded={all ? 'true' : 'false'} onClick={() => setAll(!all)}>{all ? SF.showFewer : fill(SF.showAll, { n: num(empty.length) })}</button></p>}
      <p class="s2-tip" role="status">{tip ?? ' '}</p>
    </div>
  );
}

// ------------------------------------------------------------------ a coverage grid (one item per row: named or not)
function CoverageGrid({ chart, table }) {
  const [tip, setTip] = useState(null);
  const on = (r, c) => chart.cells.some((x) => x.row === r.key && x.column === c.key && x.n > 0);
  if (table) return (
    <div class="obs-table-wrap"><table class="obs-table obs-table--compact"><caption class="visually-hidden">{chart.label}</caption>
      <thead><tr><th scope="col">Row</th>{chart.columns.map((c) => <th scope="col">{c.label}</th>)}</tr></thead>
      <tbody>{chart.rows.map((r) => <tr><th scope="row">{r.label}</th>{chart.columns.map((c) => <td>{on(r, c) ? 'Named' : '—'}</td>)}</tr>)}</tbody>
    </table></div>);
  return (
    <div class="s2-matrix" data-no-justify onMouseLeave={() => setTip(null)}>
      <ul class="s2-legend"><li><span class="s2-dot" aria-hidden="true" />Named in the document's quoted words</li><li><span class="s2-dot s2-dot--off" aria-hidden="true" />Not found in the quoted words</li></ul>
      <div class="s2-matrix__wrap">
        <table class="s2-matrix__table s2-matrix__table--grid">
          <caption class="visually-hidden">{chart.label}</caption>
          <thead><tr><th scope="col"><span class="visually-hidden">Row</span></th>{chart.columns.map((c) => <th scope="col" title={c.definition ?? c.label}>{c.label}</th>)}</tr></thead>
          <tbody>{chart.rows.map((r) => {
            return (
              <tr><th scope="row">{r.label}</th>
                {chart.columns.map((c) => { const yes = on(r, c); const text = `${r.label} — ${c.label}: ${yes ? 'named in the quoted words' : 'not found in the quoted words'}`;
                  return <td class="s2-grid__cell"><span class={`s2-dot${yes ? '' : ' s2-dot--off'}`} tabindex="0" role="img" aria-label={text} onMouseEnter={() => setTip(text)} onFocus={() => setTip(text)} onBlur={() => setTip(null)} /></td>; })}</tr>
            );
          })}</tbody>
        </table>
      </div>
      <p class="s2-tip" role="status">{tip ?? '\u00a0'}</p>
    </div>
  );
}

// ------------------------------------------------------------------ the threshold scale
const sup = (n) => String(n).split('').map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)] ?? d).join('');
const pow = (v) => (Number.isInteger(v) ? `10${sup(v)}` : `10^${v.toFixed(1)}`);

function useWidth(min = 300) {
  const ref = useRef(null);
  const [w, setW] = useState(720);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(min, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function ScaleChart({ chart, table }) {
  const [ref, W] = useWidth();
  const [hi, setHi] = useState(null);
  const sLabel = (k) => chart.series.find((s) => s.key === k)?.label ?? 'Not stated';
  if (table) return (
    <div class="obs-table-wrap"><table class="obs-table obs-table--compact"><caption class="visually-hidden">{chart.label}</caption>
      <thead><tr><th scope="col">Threshold</th><th scope="col">Unit</th><th scope="col">Jurisdiction</th><th scope="col" class="obs-num">Power of ten</th><th scope="col">Standing</th></tr></thead>
      <tbody>{chart.points.map((p) => <tr><td>{p.stated ?? p.title}</td><td>{chart.groups.find((g) => g.key === p.group)?.label}</td><td>{p.place_label ?? '—'}</td><td class="obs-num">{p.value}</td><td>{sLabel(p.series)}</td></tr>)}</tbody>
    </table></div>);
  const vals = chart.points.map((p) => p.value);
  const lo = Math.floor(Math.min(...vals)) - 1, hiV = Math.ceil(Math.max(...vals)) + 1;
  const L = 16, R = 16, axisH = 30;
  const x = (v) => L + ((W - L - R) * (v - lo)) / (hiV - lo);
  const numbered = chart.points.map((p, i) => ({ ...p, n: i + 1 }));
  const rows = chart.groups.map((g) => {
    const pts = numbered.filter((p) => p.group === g.key);
    const stacks = new Map();
    for (const p of pts) { const k = p.value.toFixed(2); stacks.set(k, [...(stacks.get(k) ?? []), p]); }
    const depth = Math.max(1, ...[...stacks.values()].map((s) => s.length));
    return { g, pts, stacks, h: 34 + depth * 26 };
  });
  const H = rows.reduce((a, r) => a + r.h, 0) + axisH;
  let y0 = 0;
  const every = W < 520 ? 2 : 1;
  return (
    <div class="s2-scale" data-no-justify>
      {chart.note && <p class="s2-note" role="note">{String(chart.note).replace(/^DRAFT — /, '')}</p>}
      <StateLegend series={chart.series} />
      <div class="s2-scale__plot" ref={ref}>
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={`${chart.label}: ${numbered.map((p) => `${p.n}. ${p.place_label ?? ''} ${pow(p.value)} ${sLabel(p.series)}`).join('; ')}`}>
          {Array.from({ length: hiV - lo + 1 }, (_, i) => lo + i).map((v, i) => (
            <g><line x1={x(v)} x2={x(v)} y1={0} y2={H - axisH} class="obs-gridline" />
              {i % every === 0 && <text x={x(v)} y={H - 10} class="s2-axis" text-anchor="middle">{pow(v)}</text>}</g>
          ))}
          {rows.map((r) => {
            const top = y0; y0 += r.h;
            return (
              <g>
                <text x={L} y={top + 18} class="s2-row">{r.g.label}</text>
                <line x1={L} x2={W - R} y1={top + r.h - 4} y2={top + r.h - 4} class="obs-base" />
                {[...r.stacks.values()].flatMap((st) => st.map((p, k) => {
                  const cx = x(p.value), cy = top + r.h - 18 - k * 26;
                  const on = hi === p.id;
                  return (
                    <g class={`s2-mark${on ? ' is-on' : ''}`} tabindex="0" aria-label={`${p.n}. ${p.place_label ?? ''}: ${p.stated ?? pow(p.value)} — ${sLabel(p.series)}`}
                      onMouseEnter={() => setHi(p.id)} onMouseLeave={() => setHi(null)} onFocus={() => setHi(p.id)} onBlur={() => setHi(null)}>
                      <circle cx={cx} cy={cy} r={on ? 11 : 10} fill={step2Color(p.series)} stroke="#FFFFFF" stroke-width="2" />
                      <text x={cx} y={cy + 4} text-anchor="middle" class="s2-mark__n" fill={inkOn(p.series)}>{p.n}</text>
                    </g>
                  );
                }))}
              </g>
            );
          })}
        </svg>
      </div>
      <ol class="s2-key">{numbered.map((p) => (
        <li class={hi === p.id ? 'is-on' : ''} onMouseEnter={() => setHi(p.id)} onMouseLeave={() => setHi(null)}>
          <span class="s2-key__n" style={`background:${step2Color(p.series)};color:${inkOn(p.series)}`}>{p.n}</span>
          <span class="s2-key__body"><strong>{p.place_label ?? '—'}</strong> · {p.stated ?? pow(p.value)}<span class="s2-key__meta">{p.title} · {sLabel(p.series)}{p.date ? ` · ${dateText(p.date)}` : ''}</span></span>
        </li>
      ))}</ol>
    </div>
  );
}

// ------------------------------------------------------------------ amounts per currency
const compact = (v) => (v >= 1e12 ? `${+(v / 1e12).toFixed(2)} trillion` : v >= 1e9 ? `${+(v / 1e9).toFixed(2)} billion` : v >= 1e6 ? `${+(v / 1e6).toFixed(2)} million` : num(v));

function AmountsChart({ chart, table }) {
  const [tip, setTip] = useState(null);
  const sLabel = (k) => chart.series.find((s) => s.key === k)?.label ?? 'Not stated';
  if (table) return (
    <div class="obs-table-wrap"><table class="obs-table obs-table--compact"><caption class="visually-hidden">{chart.label}</caption>
      <thead><tr><th scope="col">Currency</th><th scope="col">Announcement</th><th scope="col">Amount as stated</th><th scope="col">Date</th><th scope="col">Type</th></tr></thead>
      <tbody>{chart.points.map((p) => <tr><td>{p.group}</td><td>{p.title}</td><td>{p.stated}</td><td>{dateText(p.date)}</td><td>{sLabel(p.series)}</td></tr>)}</tbody>
    </table></div>);
  return (
    <div class="s2-amounts" data-no-justify onMouseLeave={() => setTip(null)}>
      <StateLegend series={chart.series} />
      <div class="s2-amounts__panels">
        {chart.groups.map((g) => {
          const pts = chart.points.filter((p) => p.group === g.key);
          const max = Math.max(...pts.map((p) => p.value));
          return (
            <section class="s2-panel" aria-label={`${g.label}: ${pts.length} announcement(s)`}>
              <h4 class="s2-panel__cur">{g.label}</h4>
              <p class="s2-panel__note">Own scale, 0 to {compact(max)} {g.key} — not comparable with other panels.</p>
              <ol class="s2-panel__bars">{pts.map((p) => {
                const text = `${p.place_label ?? ''} — ${p.stated} (${g.key}), ${dateText(p.date)}: ${sLabel(p.series)}`;
                const show = () => setTip(text);
                return (
                  <li tabindex="0" aria-label={text} onMouseEnter={show} onFocus={show} onBlur={() => setTip(null)}>
                    <span class="s2-panel__who">{p.place_label ?? '—'}<span class="s2-panel__date">{dateText(p.date)}</span></span>
                    <span class="s2-panel__track"><span class="s2-panel__bar" style={`width:${(p.value / max) * 100}%;background:${step2Color(p.series)}`} /></span>
                    <span class="s2-panel__amt">{p.stated}</span>
                  </li>
                );
              })}</ol>
            </section>
          );
        })}
      </div>
      <p class="s2-tip" role="status">{tip ?? ' '}</p>
    </div>
  );
}

/** The body of a step-2 chart (the shared chart card draws the frame, rule, table toggle and foot). */
export function Step2Body({ chart, table }) {
  if (chart.kind === 'matrix') return Array.isArray(chart.series) ? <StatusMatrix chart={chart} table={table} /> : <CoverageGrid chart={chart} table={table} />;
  if (chart.kind === 'scale') return <ScaleChart chart={chart} table={table} />;
  return <AmountsChart chart={chart} table={table} />;
}
