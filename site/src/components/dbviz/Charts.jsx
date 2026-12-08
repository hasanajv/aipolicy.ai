// The database pages' charts (Dec 2026), in plain SVG and HTML: no chart library. Rules followed (dataviz skill):
// one axis per chart; categorical colours in a fixed order that follows the value, never its rank (CAT in lib.js,
// validated); a single series in one hue with no legend; a legend for two or more series; thin marks with a 2px surface
// gap; a tooltip on hover AND on keyboard focus that never gates a value (every chart has a table view); colour is never
// the only carrier of meaning (labels, legends, the table). Text uses the site's text inks, never the series colour.
import '../../styles/dbviz.css';
import { useMemo, useRef, useState, useEffect } from 'preact/hooks';
import { W, CAT, NEUTRAL, RAMP, S0, num, compact, pct, pctText, fill, useWidth } from './lib.js';
import EmbedButton from '../embeds/EmbedButton.jsx';   // Phase 9 B: charts others can embed (feature chartEmbeds)
import { on as featureOn } from '../../lib/features.js';

const C = W.chart;

// ------------------------------------------------------------------ panel: title, chart, table view, method note
/** `embed` ({ id, title, dataset, dataDate, fixedAvailable }): an Embed button under the chart while chartEmbeds is on. */
/** `csv` ({ href, label }): a download link in the footer row, styled like the other footer items. */
export function Panel({ id, title, sub, method, table, children, wide = false, tag, foot, embed, csv }) {
  return (
    <section class={`dv-panel${wide ? ' dv-panel--wide' : ''}`} aria-labelledby={id} data-chart={id}>
      <header class="dv-panel__head">
        <h3 class="dv-h" id={id}>{title}</h3>
        {tag && <span class="dv-tag">{tag}</span>}
      </header>
      {sub && <p class="dv-sub">{sub}</p>}
      <div class="dv-panel__body">{children}</div>
      {foot}
      {(table || method || csv) && (
        <div class="dv-panel__foot" data-no-print>
          {table && <TableView title={title} {...table} />}
          {method && <details class="dv-more"><summary>{C.method}</summary><p>{method}</p></details>}
          {csv && <a class="dv-csv" href={csv.href} download>{csv.label}</a>}
        </div>
      )}
      {embed && featureOn('chartEmbeds') && <EmbedButton embed={embed} />}
    </section>
  );
}
/** The table twin of a chart (WCAG-clean equivalent). head: column labels; rows: arrays (first cell is the row header). */
export function TableView({ title, head, rows, open = false }) {
  return (
    <details class="dv-more dv-more--table" open={open}>
      <summary>{C.table}</summary>
      <div class="dv-tablewrap" tabindex="0" role="region" aria-label={title}>
        <table class="dv-table">
          <caption class="visually-hidden">{title}</caption>
          <thead><tr>{head.map((h, i) => <th scope="col" class={i ? 'n' : ''}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((r) => <tr>{r.map((c, i) => (i ? <td class="n">{typeof c === 'number' ? num(c) : c}</td> : <th scope="row">{c}</th>))}</tr>)}</tbody>
        </table>
      </div>
    </details>
  );
}

// ------------------------------------------------------------------ tooltip (hover and keyboard focus)
function useTip() {
  const box = useRef(null);
  const [tip, setTip] = useState(null);
  const at = (e, content) => {
    if (!box.current) return;
    const b = box.current.getBoundingClientRect();
    let x, y;
    if (e.type === 'focus' || e.clientX == null) { const r = e.currentTarget.getBoundingClientRect(); x = r.left + r.width / 2 - b.left; y = r.top - b.top; }
    else { x = e.clientX - b.left; y = e.clientY - b.top; }
    setTip({ x, y, w: b.width, content });
  };
  const hide = () => setTip(null);
  const el = tip ? (
    <div class="dv-tip" role="presentation" aria-hidden="true" style={`left:${Math.max(4, Math.min(tip.x + 14, tip.w - 236))}px;top:${Math.max(0, tip.y + 14)}px`}>{tip.content}</div>
  ) : null;
  return { box, at, hide, el };
}
/** Tooltip content: values lead, labels follow; series keyed with a short stroke of their colour. */
const TipBody = ({ title, rows, note }) => (
  <>
    {title && <div class="dv-tip__t">{title}</div>}
    {rows.map((r) => <div class="dv-tip__r">{r.color && <i style={`background:${r.color}`} />}<b>{r.value}</b><span>{r.label}</span></div>)}
    {note && <div class="dv-tip__n">{note}</div>}
  </>
);

export function Legend({ items }) {
  return <ul class="dv-legend" aria-label={W.chart.segLegend}>{items.map((s) => <li><i style={`background:${s.color}`} aria-hidden="true" />{s.label}{s.n != null && <span class="dv-legend__n"> {num(s.n)}</span>}</li>)}</ul>;
}

// ------------------------------------------------------------------ ranked horizontal bars (one series, one hue)
/** items: [{code, label, n}] in the order given (ranked by the caller, or a natural order). onPick(code): filter. */
export function Bars({ items, total, onPick, active = [], color = CAT[0], max: maxIn, limit = 12, unit = C.records }) {
  const [all, setAll] = useState(false);
  const max = maxIn ?? Math.max(1, ...items.map((x) => x.n));
  const shown = all ? items : items.slice(0, limit);
  const tip = useTip();
  return (
    <div class="dv-rel" ref={tip.box} onMouseLeave={tip.hide}>
      <ul class="dv-bars">
        {shown.map((x) => {
          const on = active.includes(x.code);
          const body = <TipBody title={x.label} rows={[{ value: num(x.n), label: total ? `${unit} · ${pctText(x.n, total)}% ${C.share}` : unit }]} note={x.note} />;
          const inner = (<>
            <span class="dv-bars__l">{x.label}</span>
            <span class="dv-bars__t" aria-hidden="true"><i style={`width:${x.n ? Math.max(1.5, (x.n / max) * 100) : 0}%;background:${x.muted ? NEUTRAL : color}`} /></span>
            <span class="dv-bars__v">{num(x.n)}{total ? <small> {pctText(x.n, total)}%</small> : null}</span>
          </>);
          return (
            <li class={on ? 'is-on' : ''}>
              {onPick && x.code != null && x.n > 0
                ? <button type="button" class="dv-bars__row" aria-pressed={on ? 'true' : 'false'} onClick={() => onPick(x.code)}
                    onPointerMove={(e) => e.pointerType === 'mouse' && tip.at(e, body)} onFocus={(e) => tip.at(e, body)} onBlur={tip.hide}>{inner}</button>
                : <div class="dv-bars__row" onPointerMove={(e) => e.pointerType === 'mouse' && tip.at(e, body)}>{inner}</div>}
            </li>
          );
        })}
      </ul>
      {items.length > limit && <button type="button" class="dv-link" onClick={() => setAll(!all)}>{all ? W.explorer.less : fill(W.explorer.more, { n: items.length - limit })}</button>}
      {tip.el}
    </div>
  );
}

// ------------------------------------------------------------------ stacked horizontal bars (rows × parts)
/** rows: [{code, label, parts: {seg: n}}]; segs: [{code, label, color}] in fixed order. Absolute lengths on one scale. */
export function StackRows({ rows, segs, onPick, unit = C.records }) {
  const max = Math.max(1, ...rows.map((r) => segs.reduce((n, s) => n + (r.parts[s.code] ?? 0), 0)));
  const tip = useTip();
  const used = segs.filter((s) => rows.some((r) => r.parts[s.code]));
  return (
    <div class="dv-rel" ref={tip.box} onMouseLeave={tip.hide}>
      <Legend items={used} />
      <ul class="dv-stack">
        {rows.map((r) => {
          const tot = segs.reduce((n, s) => n + (r.parts[s.code] ?? 0), 0);
          const rowTip = <TipBody title={`${r.label} — ${num(tot)} ${unit}`} rows={used.filter((s) => r.parts[s.code]).map((s) => ({ color: s.color, value: num(r.parts[s.code]), label: s.label }))} />;
          return (
            <li>
              <span class="dv-stack__l">{r.label}</span>
              <span class="dv-stack__t" style={`width:${(tot / max) * 100}%`}>
                {segs.map((s) => {
                  const v = r.parts[s.code] ?? 0;
                  if (!v) return null;
                  const t = <TipBody title={r.label} rows={[{ color: s.color, value: num(v), label: s.label }]} note={s.note} />;
                  return <button type="button" class="dv-stack__seg" style={`flex:${v} 1 0;background:${s.color}`} aria-label={`${r.label}, ${s.label}: ${num(v)}`}
                    onClick={onPick ? () => onPick(r.code, s.code) : undefined} tabindex={onPick ? 0 : -1}
                    onPointerMove={(e) => e.pointerType === 'mouse' && tip.at(e, t)} onFocus={(e) => tip.at(e, t)} onBlur={tip.hide} />;
                })}
              </span>
              <span class="dv-stack__v" onPointerMove={(e) => e.pointerType === 'mouse' && tip.at(e, rowTip)}>{num(tot)}</span>
            </li>
          );
        })}
      </ul>
      {tip.el}
    </div>
  );
}

// ------------------------------------------------------------------ tall segmented bar (one whole, ≤ 6 parts)
// Phase 5 accessibility check: the % label inside a part is white where white reaches 4.5:1 on that colour, else ink (black on the mid teal, where neither does).
const lum = (hex) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '')); if (!m) return null; const v = parseInt(m[1], 16);
  return [v >> 16, (v >> 8) & 255, v & 255].map((c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((t, c, i) => t + c * [0.2126, 0.7152, 0.0722][i], 0); };
const segInk = (color) => { const L = lum(color); if (L == null || 1.05 / (L + 0.05) >= 4.5) return '#fff'; return (L + 0.05) / (lum('#161A22') + 0.05) >= 4.5 ? '#161A22' : '#000'; };
export function SegBar({ parts, onPick, unit = C.records }) {
  const total = parts.reduce((n, p) => n + p.n, 0);
  const tip = useTip();
  const ref = useRef(null);
  const w = useWidth(ref, 480);
  if (!total) return <p class="dv-sub">{C.none}</p>;
  return (
    <div class="dv-rel" ref={tip.box} onMouseLeave={tip.hide}>
      {/* Phase 5 accessibility check: a group (not an image) because its parts can take focus; each part names itself */}
      <div class="dv-seg" ref={ref} role="group" aria-label={parts.filter((p) => p.n).map((p) => `${p.label}: ${num(p.n)} (${pctText(p.n, total)}%)`).join('; ')}>
        {parts.filter((p) => p.n).map((p) => {
          const share = pct(p.n, total), px = (p.n / total) * w;
          const label = `${share}%`;
          const fits = px > label.length * 8 + 14;
          const t = <TipBody title={p.label} rows={[{ color: p.color, value: `${num(p.n)} ${unit}`, label: `${share}% ${C.share}` }]} note={p.note} />;
          return <span class={`dv-seg__p${onPick ? ' is-btn' : ''}`} style={`flex:${p.n} 1 0;background:${p.color};color:${p.ink ?? segInk(p.color)}`} tabindex="0" role={onPick ? 'button' : 'img'}
            aria-label={`${p.label}: ${num(p.n)} (${share}%)`} onClick={onPick ? () => onPick(p.code) : undefined} onKeyDown={onPick ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onPick(p.code)) : undefined}
            onPointerMove={(e) => e.pointerType === 'mouse' && tip.at(e, t)} onFocus={(e) => tip.at(e, t)} onBlur={tip.hide}>{fits ? label : ''}</span>;
        })}
      </div>
      <ul class="dv-legend dv-legend--rows">{parts.map((p) => <li class={p.n ? '' : 'is-zero'}><i style={`background:${p.color}`} aria-hidden="true" />{p.label}<span class="dv-legend__n">{num(p.n)}</span></li>)}</ul>
      {tip.el}
    </div>
  );
}

// ------------------------------------------------------------------ stacked columns by year (one axis)
const niceMax = (v) => { if (v <= 5) return Math.max(1, Math.ceil(v)); const p = 10 ** Math.floor(Math.log10(v)); const m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; };
/** years: [{year, parts:{seg:n}}]; segs fixed order. Missing years between the first and last are drawn as zero. */
export function YearColumns({ years, segs, height = 220, onPick, unit = C.records }) {
  const ref = useRef(null);
  const w = useWidth(ref, 640);
  const tip = useTip();
  const [hot, setHot] = useState(null);
  const ys = useMemo(() => {
    if (!years.length) return [];
    const lo = Math.min(...years.map((y) => y.year)), hi = Math.max(...years.map((y) => y.year));
    const by = new Map(years.map((y) => [y.year, y]));
    return Array.from({ length: hi - lo + 1 }, (_, i) => by.get(lo + i) ?? { year: lo + i, parts: {} });
  }, [years]);
  const tot = (y) => segs.reduce((n, s) => n + (y.parts[s.code] ?? 0), 0);
  const max = niceMax(Math.max(1, ...ys.map(tot)));
  const ticks = [0, max / 2, max].map((t) => Math.round(t * 10) / 10);
  // Phase 8 B #3: the left padding follows the longest axis label (about 7 px a character), so "1,000" is never cut
  const padL = Math.max(34, Math.max(...ticks.map((t) => compact(t).length)) * 7 + 8), padR = 6, padT = 10, padB = 26, ih = height - padT - padB, iw = Math.max(40, w - padL - padR);
  const band = iw / Math.max(1, ys.length), bw = Math.min(24, Math.max(3, band * 0.66));
  const y = (v) => padT + ih - (v / max) * ih;
  const every = Math.ceil(ys.length / Math.max(2, Math.floor(iw / 44)));
  // year labels: every n-th and the last; a label that would start under 28 px after the previous one is dropped
  // (the last year wins over the one before it)
  const labelled = useMemo(() => {
    const want = ys.map((_, i) => i % every === 0 || i === ys.length - 1);
    const out = new Set(); let prev = -Infinity;
    const idx = want.map((on, i) => (on ? i : -1)).filter((i) => i >= 0);
    idx.forEach((i, k) => {
      const x = band * i;
      if (x - prev >= 28 + 14) { out.add(i); prev = x; }
      else if (k === idx.length - 1) { out.delete(idx[k - 1]); out.add(i); prev = x; }
    });
    return out;
  }, [ys, every, band]);
  const used = segs.filter((s) => ys.some((yy) => yy.parts[s.code]));
  return (
    <div class="dv-rel" ref={tip.box} onMouseLeave={() => { tip.hide(); setHot(null); }}>
      {used.length > 1 && <Legend items={used} />}
      <div ref={ref} class="dv-cols">
        <svg width={w} height={height} viewBox={`0 0 ${w} ${height}`} role="group" aria-label={unit}>
          {ticks.map((t) => <g><line x1={padL} x2={w - padR} y1={y(t)} y2={y(t)} class="dv-grid" /><text x={padL - 6} y={y(t) + 4} class="dv-axis" text-anchor="end">{compact(t)}</text></g>)}
          {ys.map((yy, i) => {
            const cx = padL + band * i + band / 2;
            let acc = 0;
            const t = tot(yy);
            const body = <TipBody title={`${yy.year} — ${num(t)} ${unit}`} rows={used.filter((s) => yy.parts[s.code]).map((s) => ({ color: s.color, value: num(yy.parts[s.code]), label: s.label }))} />;
            const visible = segs.filter((s) => yy.parts[s.code]);
            return (
              <g class={hot === i ? 'is-hot' : ''}>
                {visible.map((s, k) => {
                  const v = yy.parts[s.code];
                  const y1 = y(acc + v), y0 = y(acc); acc += v;
                  const top = k === visible.length - 1;
                  const h = Math.max(0, y0 - y1 - (k > 0 ? 2 : 0));
                  return top && h > 4
                    ? <path d={`M${cx - bw / 2},${y1 + h}V${y1 + 3}q0,-3 3,-3h${bw - 6}q3,0 3,3V${y1 + h}Z`} fill={s.color} />
                    : <rect x={cx - bw / 2} y={y1} width={bw} height={h} fill={s.color} />;
                })}
                {labelled.has(i) && <text x={cx + 15 > w ? w - 1 : cx} y={height - 8} class="dv-axis" text-anchor={cx + 15 > w ? 'end' : 'middle'}>{yy.year}</text>}
                <rect x={cx - band / 2} y={padT} width={band} height={ih} fill="transparent" tabindex={t ? 0 : -1} class="dv-hit" role={t ? (onPick ? 'button' : 'img') : 'presentation'} aria-label={t ? `${yy.year}: ${num(t)}` : undefined}
                  onPointerMove={(e) => { setHot(i); tip.at(e, body); }} onFocus={(e) => { setHot(i); tip.at(e, body); }} onBlur={() => { setHot(null); tip.hide(); }}
                  onClick={onPick && t ? () => onPick(yy.year) : undefined}
                  onKeyDown={onPick && t ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(yy.year); } } : undefined} />
              </g>
            );
          })}
          <line x1={padL} x2={w - padR} y1={y(0)} y2={y(0)} class="dv-base" />
        </svg>
      </div>
      {tip.el}
    </div>
  );
}

// ------------------------------------------------------------------ choropleth (counts per jurisdiction, ordinal teal)
let shapesPromise = null;
/** Up to four classes from the data itself (1 … max), integer breaks, never a class without a value. */
function binsOf(values) {
  const v = values.filter((x) => x > 0).sort((a, b) => a - b);
  if (!v.length) return [];
  const max = v[v.length - 1];
  if (max <= 4) return Array.from({ length: max }, (_, i) => [i + 1, i + 1 === max ? null : i + 1]);
  const q = (p) => v[Math.min(v.length - 1, Math.floor(p * v.length))];
  const cuts = [...new Set([1, q(0.5) + 1, q(0.8) + 1, q(0.95) + 1].map((x) => Math.max(1, Math.round(x))))].filter((x, i, a) => i === 0 || x > a[i - 1]).slice(0, 4);
  return cuts.map((c, i) => [c, i === cuts.length - 1 ? null : cuts[i + 1] - 1]);
}
const binLabel = ([a, b]) => (b == null ? `${num(a)}+` : a === b ? num(a) : `${num(a)}–${num(b)}`);
export function CountMap({ items, onPick, active = [], label = C.mapLabel, legend = C.mapLegend, binary = null, hint = C.mapHint }) {
  const [shapes, setShapes] = useState(null);
  const [sel, setSel] = useState(null);
  const tip = useTip();
  useEffect(() => { shapesPromise ??= fetch('/intelligence-hub/map.json').then((r) => r.json()).catch(() => null); shapesPromise.then(setShapes); }, []);
  const by = useMemo(() => new Map(items.map((f) => [f.code, f])), [items]);
  const bins = useMemo(() => (binary ? [] : binsOf(items.map((f) => f.n))), [items]);
  const ramp = bins.length <= 2 ? [RAMP[1], RAMP[3]] : bins.length === 3 ? [RAMP[0], RAMP[2], RAMP[3]] : RAMP;
  const colour = (f) => {
    if (!f || !f.n) return S0;
    if (binary) return RAMP[2];
    const i = bins.findIndex(([a, b]) => f.n >= a && (b == null || f.n <= b));
    return ramp[Math.max(0, i)];
  };
  const onMap = useMemo(() => (shapes ? items.filter((f) => f.n && shapes.shapes.some((s) => s.c === f.code)) : []), [items, shapes]);
  const offMap = useMemo(() => (shapes ? items.filter((f) => f.n && !shapes.shapes.some((s) => s.c === f.code)) : []), [items, shapes]);
  const text = (f) => (binary ? (f.n ? binary.yes : binary.no) : `${num(f.n)} ${f.n === 1 ? C.record : C.records}`);
  const pick = (code) => onPick && by.get(code)?.n && onPick(code);
  const key = (e) => {
    if (!onMap.length) return;
    const i = onMap.findIndex((f) => f.code === sel);
    const go = (j) => { e.preventDefault(); const f = onMap[(j + onMap.length) % onMap.length]; setSel(f.code); };
    if (['ArrowRight', 'ArrowDown'].includes(e.key)) go(i + 1);
    else if (['ArrowLeft', 'ArrowUp'].includes(e.key)) go(i - 1);
    else if (e.key === 'Enter' && sel) pick(sel);
    else if (e.key === 'Escape') setSel(null);
  };
  const picked = sel ? by.get(sel) : null;
  return (
    <div class="dv-rel dv-map" ref={tip.box} onMouseLeave={tip.hide}>
      {shapes ? (
        <svg viewBox={`0 0 ${shapes.w} ${shapes.h}`} role="group" tabindex="0" aria-label={`${label}. ${C.mapKeys}`} onKeyDown={key}>
          {shapes.shapes.map((s) => {
            const f = by.get(s.c);
            return <path d={s.d} fill={colour(f)} class={`${f?.n ? 'has' : ''} ${sel === s.c || active.includes(s.c) ? 'is-sel' : ''}`} data-code={s.c}
              onPointerMove={(e) => e.pointerType === 'mouse' && f && tip.at(e, <TipBody title={f.label} rows={[{ value: text(f), label: '' }]} />)}
              onClick={() => pick(s.c)}><title>{f ? `${f.label}: ${text(f)}` : ''}</title></path>;
          })}
        </svg>
      ) : <div class="dv-map__ph" aria-hidden="true" />}
      <p class="dv-map__sel" role="status">{picked ? <><strong>{picked.label}</strong> — {text(picked)}</> : onPick && hint ? <span class="dv-muted">{hint}</span> : null}</p>
      <ul class="dv-legend" aria-label={legend}>
        <li class="dv-legend__t">{legend}</li>
        {binary ? <li><i style={`background:${RAMP[2]}`} aria-hidden="true" />{binary.yes}</li> : bins.map((b, i) => <li><i style={`background:${ramp[i]}`} aria-hidden="true" />{binLabel(b)}</li>)}
        <li><i style={`background:${S0}`} aria-hidden="true" />{binary ? binary.no : C.mapNone}</li>
      </ul>
      {!!offMap.length && <p class="dv-sub dv-sub--small">{C.mapOff} {offMap.map((f, i) => <>{i > 0 && ', '}{onPick ? <button type="button" class="dv-link" onClick={() => pick(f.code)}>{f.label}</button> : f.label} ({binary ? text(f) : num(f.n)})</>)}.</p>}
      {tip.el}
    </div>
  );
}

// ------------------------------------------------------------------ treemap (squarified; one hue, sized by count)
function squarify(items, x, y, w, h) {
  const out = [];
  const total = items.reduce((n, i) => n + i.n, 0);
  if (!total) return out;
  const scale = (w * h) / total;
  let rest = items.map((i) => ({ ...i, a: i.n * scale }));
  let bx = x, by = y, bw = w, bh = h;
  const worst = (row, side) => { const s = row.reduce((n, r) => n + r.a, 0); const mx = Math.max(...row.map((r) => r.a)), mn = Math.min(...row.map((r) => r.a)); return Math.max((side * side * mx) / (s * s), (s * s) / (side * side * mn)); };
  while (rest.length) {
    const side = Math.min(bw, bh);
    let row = [rest[0]], i = 1;
    while (i < rest.length && worst([...row, rest[i]], side) <= worst(row, side)) { row.push(rest[i]); i++; }
    rest = rest.slice(i);
    const s = row.reduce((n, r) => n + r.a, 0);
    if (bw >= bh) { const cw = s / bh; let cy = by; for (const r of row) { const ch = r.a / cw; out.push({ ...r, x: bx, y: cy, w: cw, h: ch }); cy += ch; } bx += cw; bw -= cw; }
    else { const ch = s / bw; let cx = bx; for (const r of row) { const cw = r.a / ch; out.push({ ...r, x: cx, y: by, w: cw, h: ch }); cx += cw; } by += ch; bh -= ch; }
  }
  return out;
}
export function Treemap({ items, height = 360, color = RAMP[2], onPick, unit = C.records }) {
  const ref = useRef(null);
  const w = useWidth(ref, 640);
  const tip = useTip();
  const h = w < 520 ? Math.round(height * 1.25) : height;
  const total = items.reduce((n, i) => n + i.n, 0);
  const cells = useMemo(() => squarify([...items].filter((i) => i.n > 0).sort((a, b) => b.n - a.n), 0, 0, w, h), [items, w, h]);
  return (
    <div class="dv-rel" ref={tip.box} onMouseLeave={tip.hide}>
      <div ref={ref} class="dv-tree">
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="group" aria-label={unit}>
          {cells.map((c) => {
            // One series, one hue: the 2px surface gap separates the cells (no ramp on nominal categories).
            const fillc = color, dark = true;
            const t = <TipBody title={c.label} rows={[{ color: fillc, value: num(c.n), label: `${unit} · ${pctText(c.n, total)}% ${C.share}` }]} />;
            const fitsName = c.w > 70 && c.h > 34, fitsNum = c.w > 44 && c.h > 20;
            const name = c.label.length * 6.6 > c.w - 12 ? `${c.label.slice(0, Math.max(3, Math.floor((c.w - 16) / 6.6)))}…` : c.label;
            return (
              <g class="dv-tree__c" tabindex="0" role={onPick ? 'button' : undefined} aria-label={`${c.label}: ${num(c.n)}`}
                onPointerMove={(e) => e.pointerType === 'mouse' && tip.at(e, t)} onFocus={(e) => tip.at(e, t)} onBlur={tip.hide}
                onClick={onPick ? () => onPick(c.code) : undefined} onKeyDown={onPick ? (e) => e.key === 'Enter' && onPick(c.code) : undefined}>
                <rect x={c.x + 1} y={c.y + 1} width={Math.max(0, c.w - 2)} height={Math.max(0, c.h - 2)} fill={fillc} rx="2" />
                {fitsName && <text x={c.x + 9} y={c.y + 19} class="dv-tree__name" fill={dark ? '#fff' : '#161A22'}>{name}</text>}
                {fitsNum && <text x={c.x + 9} y={c.y + (fitsName ? 37 : 16)} class="dv-tree__num" fill={dark ? '#fff' : '#161A22'}>{compact(c.n)}</text>}
              </g>
            );
          })}
        </svg>
      </div>
      {tip.el}
    </div>
  );
}

// ------------------------------------------------------------------ heat grid (rows × columns, sequential teal)
export function Heat({ rows, cols, value, unit = C.count, rowHead, onPick }) {
  const tip = useTip();
  const max = Math.max(1, ...rows.flatMap((r) => cols.map((c) => value(r, c))));
  const step = (v) => (!v ? S0 : RAMP[Math.min(3, Math.floor((v / max) * 4 - 1e-9))]);
  const ink = (v) => (v && v / max > 0.5 ? '#fff' : '#161A22');
  return (
    <div class="dv-rel" ref={tip.box} onMouseLeave={tip.hide}>
      <div class="dv-heatwrap">
        <table class="dv-heat">
          <thead><tr><th scope="col">{rowHead}</th>{cols.map((c) => <th scope="col">{c.label}</th>)}</tr></thead>
          <tbody>{rows.map((r) => (
            <tr><th scope="row">{r.label}</th>{cols.map((c) => {
              const v = value(r, c);
              const t = <TipBody title={`${r.label} · ${c.label}`} rows={[{ value: num(v), label: unit }]} />;
              return <td style={`background:${step(v)};color:${ink(v)}`} tabindex={v ? 0 : -1} aria-label={`${r.label}, ${c.label}: ${num(v)}`}
                onPointerMove={(e) => e.pointerType === 'mouse' && tip.at(e, t)} onFocus={(e) => tip.at(e, t)} onBlur={tip.hide}
                onClick={onPick && v ? () => onPick(r.code, c.code) : undefined}>{v ? compact(v) : ''}</td>;
            })}</tr>))}</tbody>
        </table>
      </div>
      <ul class="dv-legend"><li class="dv-legend__t">{unit}</li>
        {[0, 1, 2, 3].map((i) => <li><i style={`background:${RAMP[i]}`} aria-hidden="true" />{i === 3 ? `${compact(Math.ceil((max * 3) / 4))}+` : `${compact(Math.ceil((max * i) / 4) || 1)}–${compact(Math.floor((max * (i + 1)) / 4))}`}</li>)}
        <li><i style={`background:${S0}`} aria-hidden="true" />0</li></ul>
      {tip.el}
    </div>
  );
}

// ------------------------------------------------------------------ amounts per currency (small multiples, never converted)
/** items: [{year|null, currency, n, sum, max}]. One card per currency, its own scale (separate charts, not two axes):
 *  columns for the dated years (the tallest labelled, every value in the tooltip and the table), and the amounts without a
 *  public date as a line of text — they belong to no year and are never drawn as one. */
export function Amounts({ items, undatedLabel, countLabel, largestLabel, undatedLine }) {
  const tip = useTip();
  const byCur = useMemo(() => {
    const m = new Map();
    for (const r of items) (m.get(r.currency) ?? m.set(r.currency, []).get(r.currency)).push(r);
    return [...m.entries()].map(([cur, rs]) => ({ cur, rs, n: rs.reduce((a, r) => a + r.n, 0), max: Math.max(...rs.map((r) => r.max)) })).sort((a, b) => b.n - a.n || a.cur.localeCompare(b.cur));
  }, [items]);
  const fmt = (cur, v) => { try { return new Intl.NumberFormat('en', { style: 'currency', currency: cur, notation: v >= 1e5 ? 'compact' : 'standard', maximumFractionDigits: v >= 1e5 ? 1 : 0 }).format(v); } catch { return `${compact(v)} ${cur}`; } };
  return (
    <div class="dv-multi dv-rel" ref={tip.box} onMouseLeave={tip.hide}>
      {byCur.map(({ cur, rs, n, max }) => {
        const dated = rs.filter((r) => r.year != null).sort((a, b) => a.year - b.year), und = rs.find((r) => r.year == null);
        const top = Math.max(1, ...dated.map((b) => b.sum));
        const peak = dated.reduce((p, b) => (b.sum > (p?.sum ?? -1) ? b : p), null);
        return (
          <figure class="dv-mini">
            <figcaption><b>{cur}</b><span>{fill(countLabel, { n })} · {fill(largestLabel, { amount: fmt(cur, max) })}</span></figcaption>
            {dated.length > 0 && <ul class="dv-mini__bars">{dated.map((b) => {
              const t = <TipBody title={`${cur} · ${b.year}`} rows={[{ value: fmt(cur, b.sum), label: `${num(b.n)} ${b.n === 1 ? C.record : C.records}` }]} />;
              return (
                <li tabindex="0" aria-label={`${b.year}: ${fmt(cur, b.sum)} (${b.n})`} onPointerMove={(e) => e.pointerType === 'mouse' && tip.at(e, t)} onFocus={(e) => tip.at(e, t)} onBlur={tip.hide}>
                  <span class="dv-mini__v">{b === peak ? fmt(cur, b.sum) : ''}</span>
                  <span class="dv-mini__t"><i style={`height:${Math.max(2, (b.sum / top) * 100)}%`} /></span>
                  <span class="dv-mini__k">{b.year}</span>
                </li>);
            })}</ul>}
            {und && <p class={`dv-mini__und${dated.length ? '' : ' is-only'}`}><b>{fmt(cur, und.sum)}</b> {fill(undatedLine, { n: num(und.n) })}</p>}
          </figure>
        );
      })}
      {tip.el}
    </div>
  );
}
