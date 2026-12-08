// "In numbers" (Monday prompt of 7 Dec 2026, Phase 8 A; docs/IN-NUMBERS.md): the 3–6 figures and 2–4 charts that answer
// a database's or observatory's key question, read from /v1/numbers/<key> when the page opens (computed by the API from
// the published records; nothing here holds a number). Honesty rules kept on the page: every figure says what it counts
// and the data date; a percentage only from a base of 20 (else "7 of 12"), always with n; money per currency; the
// awaiting-review note above 10%; "complete back to" or "not complete yet" on counts by year; what is not counted, and why.
// Charts follow the platform's chart rules (Charts.jsx): one axis, one hue for a single series, CAT in fixed order for
// parts of a whole (colour follows the value), legends, tooltips, a table view and a CSV download of every chart.
// Nothing at all is rendered while the API is unreachable or the block is empty (only show what operates).
import { W, CAT, NEUTRAL, num, fill, fmtDate, useJson } from './lib.js';
import { API_BASE } from '../../lib/api.js';
import { Panel, Bars, SegBar, YearColumns } from './Charts.jsx';
import N from '../../content/in-numbers.json';

const unitOf = (u) => N.units[u] ?? u;
/** A figure's value as text: counts and money as numbers, a share as "62%" (n ≥ 20) or "7 of 12". A number never breaks
 *  inside a digit group (span.dv-in__v, nowrap); a currency code goes on its own line under the amount. */
function FigValue({ f }) {
  const of = fill(N.of, { n: num(f.n), base: num(f.base) });
  if (f.kind === 'share') return f.pct != null && f.n ? <><span class="dv-in__v">{f.pct}%</span><small>{of}</small></> : <span class="dv-in__v">{of}</span>;
  if (f.currency) return <><span class="dv-in__v">{num(f.value)}</span><small class="dv-in__cur">{f.currency}</small></>;
  return <span class="dv-in__v">{num(f.value)}</span>;
}
/** dd attributes: long numbers get a smaller size; a share of 0 is shown in the small style, never as a large "0%". */
const figAttrs = (f) => {
  const text = f.kind === 'share' ? (f.pct != null ? `${f.pct}%` : '') : num(f.value);
  return { 'data-long': text.length > 9 ? '' : undefined, 'data-zero': f.kind === 'share' && !f.n ? '' : undefined };
};
/** Codes drawn in the muted colour and sorted to the end: they say what is not known, not a finding. */
const MUTED = new Set(['not_recorded', 'not_coded', 'not_stated', 'unknown', 'other']);
/** Codes for which the alert red is right in a part-of-a-whole bar (ended or negative states). */
const RED_OK = new Set(['ended', 'repealed', 'overturned']);
// Segment order without red (red is kept for the codes in RED_OK). Phase 5 colour-blind check (docs/DESIGN-REVIEW-MONDAY.md):
// green before purple, so no two neighbouring segments are hard to tell apart with protanopia, deuteranopia or
// tritanopia (smallest neighbour distance CIEDE2000 13.0, was 3.4 for blue next to purple).
const CAT_NO_RED = [CAT[0], CAT[1], CAT[2], CAT[5], CAT[4]];

function ChartBody({ ch }) {
  const marked = ch.rows.map((r) => ({ ...r, label: r.label ?? r.code, muted: MUTED.has(r.code) }));
  const rows = ch.form === 'years' ? marked : [...marked.filter((r) => !r.muted), ...marked.filter((r) => r.muted)];
  if (ch.form === 'years') {
    if (!rows.length) return <p class="dv-sub">{W.chart.none}</p>;
    return <YearColumns years={rows.map((r) => ({ year: Number(r.code), parts: { n: r.n } }))} segs={[{ code: 'n', label: unitOf(ch.unit), color: CAT[0] }]} unit={unitOf(ch.unit)} />;
  }
  if (ch.form === 'seg' && ch.percent) {
    let k = 0;
    const parts = rows.map((r) => ({ ...r, color: r.muted ? NEUTRAL : RED_OK.has(r.code) ? CAT[3] : (k < CAT_NO_RED.length ? CAT_NO_RED[k++] : NEUTRAL) }));
    return <SegBar parts={parts} unit={unitOf(ch.unit)} />;
  }
  if (ch.form === 'table') {   // a table is the panel's body, not a disclosure under an empty chart area
    const extra = ch.columns ?? [];
    return (
      <div class="dv-tablewrap" tabindex="0" role="region" aria-label={ch.title}>
        <table class="dv-table">
          <caption class="visually-hidden">{ch.title}</caption>
          <thead><tr>{[N.category, unitOf(ch.unit), ...extra.map((x) => x.label)].map((h, i) => <th scope="col" class={i ? 'n' : ''}>{h}</th>)}</tr></thead>
          <tbody>{ch.rows.map((r) => <tr><th scope="row">{r.label ?? r.code}</th><td class="n">{num(r.n)}</td>{extra.map((x) => <td class="n">{typeof r.extra?.[x.key] === 'number' ? num(r.extra[x.key]) : (r.extra?.[x.key] ?? '')}</td>)}</tr>)}</tbody>
        </table>
      </div>
    );
  }
  // bars (and a part-of-a-whole below 20 records: counts only, no percentages)
  return <Bars items={rows} limit={8} total={ch.percent && ch.form !== 'seg' ? ch.base : undefined} unit={unitOf(ch.unit)} />;
}

// `omit`: ids of figures and charts the same page already shows (layout decision A of 8 Dec 2026, docs/DESIGN-REVIEW-MONDAY.md):
// the page's summary strip gives the published records and the jurisdictions, some explorers draw the same chart; they are
// not repeated here. The block stays in its place on the page, after the records (decision: the record list comes first).
export default function InNumbers({ dataset, compact = false, omit = [] }) {
  const { data: raw, loading } = useJson(dataset ? `/v1/numbers/${dataset}` : null);
  const skip = new Set(omit);
  const b = raw && skip.size ? { ...raw, figures: (raw.figures ?? []).filter((f) => !skip.has(f.id)), charts: (raw.charts ?? []).filter((c) => !skip.has(c.id)) } : raw;
  // While the API answers, a quiet skeleton of the figure strip holds the space (no layout jump); it collapses if empty.
  if (!b && loading) return <div class="dv-in dv-in--loading" aria-hidden="true"><div class="dv-in__skel" /></div>;
  if (!b || (!b.figures?.length && !b.charts?.length) || !b.base?.records) return null;
  const date = fmtDate(b.as_of);
  const hasYears = b.charts.some((c) => c.form === 'years');
  const cbt = b.complete_back_to;
  return (
    <section class={`dv-in${compact ? ' dv-in--compact' : ''}`} aria-labelledby={`in-${dataset}`} data-in-numbers={dataset}>
      <h2 class="dv-h" id={`in-${dataset}`}>{N.title}</h2>
      <p class="dv-sub">{fill(N.asOf, { date })}</p>
      {b.base.awaiting_note && <p class="dv-sub dv-in__note">{fill(N.awaiting, { n: num(b.base.awaiting_review), total: num(b.base.records), pct: Math.round(b.base.awaiting_share * 100) })}</p>}
      <dl class="dv-in__figs">
        {b.figures.map((f) => (
          <div data-figure={f.id}>
            <dt>{f.label}</dt>
            <dd {...figAttrs(f)}><FigValue f={f} /></dd>
            {f.base != null && f.kind !== 'share' && <dd class="dv-in__n">{fill(N.base, { n: num(f.base) })}</dd>}
            {f.note && <dd class="dv-in__fnote">{f.note}</dd>}
          </div>
        ))}
      </dl>
      {hasYears && cbt && <p class="dv-sub dv-sub--small">{cbt.date ? fill(N.completeBackTo, { date: fmtDate(cbt.date) }) : N.notComplete}</p>}
      <div class="dv-grid2">
        {b.charts.filter((ch) => ch.rows.length || ch.undated).map((ch) => {
          const pid = `in-${dataset}-${ch.id}`;
          const extra = ch.columns ?? [];
          const head = [ch.form === 'years' ? N.year : N.category, unitOf(ch.unit), ...extra.map((x) => x.label)];
          const rows = ch.rows.map((r) => [r.label ?? r.code, r.n, ...extra.map((x) => r.extra?.[x.key] ?? '')]);
          const notes = [ch.note, ch.multi ? N.multi : null, ch.undated ? fill(N.undated, { n: num(ch.undated) }) : null, ch.form !== 'table' && !ch.percent && ch.base ? N.shareRule : null].filter(Boolean).join(' ');
          return (
            <Panel id={pid} title={ch.title} sub={`${fill(N.base, { n: num(ch.base) })} · ${date}`}
              table={ch.form === 'table' ? undefined : { head, rows }}
              method={fill(N.method, { extra: notes })}
              embed={ch.form !== 'table' ? { id: `in.${dataset}.${ch.id}`, title: ch.title, dataset: b.name, dataDate: b.as_of.slice(0, 7), fixedAvailable: false } : undefined}
              csv={{ href: `${API_BASE}/v1/numbers/${dataset}/${ch.id}.csv`, label: N.csv }}>
              <ChartBody ch={ch} />
            </Panel>
          );
        })}
      </div>
      {b.not_counted?.length > 0 && (
        <details class="dv-more"><summary>{N.notCounted}</summary><ul class="dv-sub">{b.not_counted.map((t) => <li>{t}</li>)}</ul></details>
      )}
    </section>
  );
}
