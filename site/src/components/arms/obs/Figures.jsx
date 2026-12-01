// A key question of an observatory as a numbered figure (design pass, 1 Dec 2026; design/design-pass/observatory.html):
// the headline number computed by its written rule, the chart with at most two drawn annotations, and Chart / Table /
// Method as layers of one frame (ds Figure: "method one layer down"). Data: the same GET /summary and /indicators as
// before; nothing is computed here beyond what the API serves. A question without published data is not shown.
//   * `bars` and single-series `columns` charts are drawn with the design system's chart primitives (ds/charts.js), at
//     the width they are shown at, so no label is under 12 px;
//   * every other chart keeps its own drawing (obs/Charts.jsx, observatories/*Charts.jsx) inside the same frame.
// Annotations come from the data, never from taste: "Not stated" where a chart has such a value, and "First items" on
// the first month that holds an item. On narrow screens they are listed under the chart instead of drawn.
// Wording: content/arms/observatories.json → figures (DRAFT).
import { useEffect, useRef, useState } from 'preact/hooks';
import { Figure, Chart, Legend, MethodSheet } from '../../ds/Figure.jsx';
import { hbars, cols } from '../../ds/charts.js';
import { ChartBody, Legend as ChartLegend, chartTotal, colorOf, dbHref, shortName, trimmed } from './Charts.jsx';
import { dateText, monthShort, monthText, num, rangeText, fill } from './data.js';
import { isStep2Chart } from '../../observatories/Step2Charts.jsx';
import { isValueChart } from '../../observatories/ValueCharts.jsx';

const strip = (s) => String(s ?? '').replace(/^DRAFT — /, '');
const pad = (n) => String(n).padStart(2, '0');
/** Breaks a sentence into lines of about `n` characters for an annotation inside a drawing. */
const wrap = (t, n = 28) => { const out = []; let line = ''; for (const w of String(t).split(' ')) { if (line && (line + ' ' + w).length > n) { out.push(line); line = w; } else line = line ? `${line} ${w}` : w; } if (line) out.push(line); return out; };

function useWidth(initial = 720) {
  const ref = useRef(null);
  const [w, setW] = useState(initial);
  useEffect(() => {
    const el = ref.current; if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el); return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/** The headline of a figure, from a headline of the API: { value, text } (the number as a count, a share or a name). */
export function headlineOf(h, O) {
  if (!h) return null;
  const Q = O.questions;
  if (h.kind === 'share' || (h.kind === 'distinct' && h.of_distinct)) return { value: fill(Q.of, { value: num(h.value), of: num(h.of) }), text: h.label };
  if (h.kind === 'rising') return h.insufficient ? { value: Q.notYet, text: h.label } : { value: num(h.value), text: h.label };
  if (h.kind === 'next') return h.text ? { value: String(h.text).split(' — ')[0], text: `${h.label}${h.date ? ` · ${rangeText(h.date, h.end_date)}` : ''}` } : null;
  if (h.kind === 'top') return h.text ? { value: h.text, text: `${h.label} (${num(h.value)} ${fill(Q.of, { value: '', of: num(h.of) }).trim()})` } : null;
  return h.value ? { value: num(h.value), text: h.label } : null;
}
/** A further figure of the same question, as one line. */
function FactLine({ h, O }) {
  const x = headlineOf(h, O);
  if (!x) return null;
  return <li><b>{x.value}</b> {x.text}{h.kind === 'rising' && !h.insufficient && h.values?.length > 0 && <span class="obs-fig__pairs"> {h.values.map((v) => `${v.label} ${num(v.before)} → ${num(v.recent)}`).join(' · ')}</span>}{h.insufficient && h.note && <span class="obs-fig__pairs"> {h.note}</span>}</li>;
}

/** The annotations of a chart, from its data (at most two): [{ key, text, row?, at?, col? }]. */
function annotationsOf(chart, t, O) {
  const A = O.figures.ann, out = [];
  if (chart.kind === 'bars') {
    const i = chart.bars.findIndex((b) => b.key === 'not_stated' ? b.total > 0 : b.parts?.some((p) => p.key === 'not_stated' && p.n > 0));
    if (i >= 0) out.push({ ...A.notStated, row: i, at: chart.bars[i].total });
  } else if (chart.kind === 'columns' && t && chart.series.length === 1) {
    const i = t.series[0].points.findIndex((p) => p.n > 0);
    const before = (chart.months ?? []).indexOf(t.months[i]);
    if (i > 0 && before > 0 && !chart.outside_window) out.push({ ...A.firstItems, col: i });
  } else if ((chart.series ?? []).some((s) => s.key === 'not_stated' && (s.points ?? []).some((p) => p.n > 0))) out.push({ ...A.notStated });
  return out.slice(0, 2);
}

/** One chart inside the figure's chart layer: drawn with the ds primitives where they fit, else its own drawing. */
function FigureChart({ chart, O }) {
  const [ref, W] = useWidth();
  const wide = W >= 700, fs = W < 520 ? 13 : 12.5;
  const t = chart.months && chart.series?.[0]?.points ? trimmed(chart) : null;
  const anns = annotationsOf(chart, t, O);
  let body, drawn = false;
  if (chart.kind === 'bars' && !isStep2Chart(chart) && !isValueChart(chart)) {
    const series = chart.series.map((s, i) => ({ name: s.label, color: colorOf(s.key, i) }));
    const rows = chart.bars.map((b) => ({ label: shortName(b.label), vals: chart.series.map((s) => (b.key === 'not_stated' ? 0 : b.parts.find((p) => p.key === s.key)?.n ?? 0)), _ns: b.key === 'not_stated' ? b.total : 0 }));
    // a "Not stated" bar is one muted part, whatever its parts
    const ns = rows.some((r) => r._ns);
    const S = ns ? [...series, { name: chart.bars.find((b) => b.key === 'not_stated')?.label ?? 'Not stated', color: '#8C8577' }] : series;
    const R = rows.map((r) => ({ label: r.label, vals: ns ? [...r.vals, r._ns] : r.vals }));
    const max = Math.max(1, ...chart.bars.map((b) => b.total));
    const lw = Math.min(wide ? 200 : 128, Math.max(80, Math.max(...R.map((r) => r.label.length)) * fs * 0.56 + 16));
    const ann = wide ? anns.filter((a) => a.row != null).map((a) => ({ row: a.row, at: a.at, key: a.key.toUpperCase(), text: wrap(a.text), x: W - 205 })) : [];
    drawn = ann.length > 0;
    body = <>{S.length > 1 && <Legend items={S.filter((x, j) => R.some((r) => r.vals[j] > 0)).map((x) => ({ label: x.name, color: x.color }))} />}<Chart svg={hbars(R, S, { W, labelW: lw, fs, right: ann.length ? 290 : 44, max, ticks: [0, max], bh: 15, gap: 10, label: chart.label, ann })} /></>;
  } else if (chart.kind === 'columns' && t && chart.series.length === 1 && !isStep2Chart(chart) && !isValueChart(chart)) {
    const pts = t.series[0].points, max = Math.max(4, ...pts.map((p) => p.n));
    const every = Math.max(1, Math.ceil(52 / ((W - 48) / pts.length)));
    const a = wide ? anns.find((x) => x.col != null) : null;
    const room = a ? (W - 48) * (a.col + 0.5) / pts.length : 0;   // the note is drawn left of its column: it needs room there
    drawn = !!a && room > 260;
    const data = pts.map((p, i) => ({ label: monthShort(t.months[i]), tip: monthText(t.months[i]), v: p.n, mark: drawn && i === a.col, ann: drawn && i === a.col ? { key: a.key.toUpperCase(), text: wrap(a.text, 30) } : undefined }));
    body = <Chart svg={cols(data, { W, H: 220, fs, max, ticks: [0, max], every, annX: Math.max(8, 36 + room - 250), annW: 200, label: `${chart.label}: ${pts.map((p, i) => `${monthText(t.months[i])} ${p.n}`).join(', ')}` })} />;
  } else {
    body = <><ChartLegend chart={chart} /><ChartBody chart={chart} O={O} compact /></>;
  }
  return (
    <div class="obs-fig__chart" ref={ref} data-chart={chart.id}>
      {body}
      {anns.length > 0 && <ul class={`obs-fig__anns${drawn ? ' ds-sr' : ''}`} aria-label={O.figures.notes}>{anns.map((a) => <li><b>{a.key}</b> {a.text}</li>)}</ul>}
    </div>
  );
}

/** One key question as a figure. `n`: the figure's number on the page; `qn`: the question's number. */
export function QuestionFigure({ q, n, qn, heads, charts, O, overview, preview, loading }) {
  const hs = (q.headlines ?? []).map((id) => heads[id]).filter(Boolean);
  const cs = (q.charts ?? []).map((id) => charts[id]).filter((c) => c && chartTotal(c) > 0);
  const lines = hs.map((h) => ({ h, x: headlineOf(h, O) })).filter((z) => z.x);
  const first = lines.find((z) => z.h.kind !== 'top' && z.h.kind !== 'next' && !(z.h.kind === 'rising' && z.h.insufficient)) ?? null;
  const rest = hs.filter((h) => h !== first?.h);
  const last = overview?.collection?.last_successful;
  const method = [
    { k: O.figures.rule, v: strip(q.method) },
    ...hs.map((h) => ({ k: O.figures.figure, v: `${h.label}: ${strip(h.basis)}` })),
    ...cs.map((c) => ({ k: O.figures.counted, v: strip(c.rule) })),
    ...cs.flatMap((c) => [c.note, c.counting_note].filter(Boolean).map((v) => ({ k: O.figures.readWith, v: strip(v) }))),
    ...(last ? [{ k: O.figures.updated, v: fill(O.figures.updatedText, { date: dateText(last.slice(0, 10)) }) }] : []),
  ];
  const notes = cs.flatMap((c) => [c.outside_window > 0 && fill(O.indicators.outside, { n: num(c.outside_window), months: num(c.months?.length ?? 12) }), c.undated > 0 && fill(O.indicators.undated, { n: num(c.undated) })]).filter(Boolean);
  const link = cs.find((c) => c.link)?.link;
  const period = (c) => (c.link?.period && c.months?.length ? { from: c.months[0], to: c.months.at(-1) } : {});
  return (
    <li class="obs-fig" id={`q-${q.id}`}>
      <Figure no={fill(O.figures.no, { n, q: pad(qn) })} title={strip(q.question)} as="h3" headline={first?.x} tabs={O.figures.tabs}
        chart={<>
          {rest.length > 0 && <ul class="obs-fig__facts" aria-label={O.figures.more}>{rest.map((h) => <FactLine h={h} O={O} />)}</ul>}
          {cs.map((c) => <FigureChart chart={c} O={O} />)}
          {!cs.length && q.charts?.length > 0 && loading && <p class="obs-small" aria-busy="true">{O.loading}</p>}
          {!q.charts?.length && <p class="obs-small">{O.questions.noChart}</p>}
        </>}
        table={cs.length > 0 ? <>{cs.map((c) => <div class="obs-fig__table">{cs.length > 1 && <p class="obs-fig__tcap">{c.label}</p>}<ChartBody chart={c} O={O} table /></div>)}</> : undefined}
        method={<MethodSheet rows={method} />}
        foot={<>{notes.join(' ')}{preview && <span class="obs-chart__preview"> {O.preview.banner}</span>}</>}
        more={link ? { href: dbHref(link, period(cs.find((c) => c.link))), label: link.label } : undefined} />
    </li>
  );
}
