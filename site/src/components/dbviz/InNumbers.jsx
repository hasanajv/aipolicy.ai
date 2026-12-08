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
/** A figure's value as text: counts and money as numbers, a share as "62%" (n ≥ 20) or "7 of 12". */
function FigValue({ f }) {
  if (f.kind === 'share') return f.pct != null ? <>{f.pct}%<small>{fill(N.of, { n: num(f.n), base: num(f.base) })}</small></> : <>{fill(N.of, { n: num(f.n), base: num(f.base) })}</>;
  if (f.currency) return <>{num(f.value)} <small class="dv-in__cur">{f.currency}</small></>;
  return <>{num(f.value)}</>;
}

function ChartBody({ ch }) {
  const rows = ch.rows.map((r, i) => ({ ...r, label: r.label ?? r.code, muted: r.code === 'not_recorded' || r.code === 'other' }));
  if (ch.form === 'years') {
    if (!rows.length) return <p class="dv-sub">{W.chart.none}</p>;
    return <YearColumns years={rows.map((r) => ({ year: Number(r.code), parts: { n: r.n } }))} segs={[{ code: 'n', label: unitOf(ch.unit), color: CAT[0] }]} unit={unitOf(ch.unit)} />;
  }
  if (ch.form === 'seg' && ch.percent) {
    let k = 0;
    const parts = rows.map((r) => ({ ...r, color: r.muted ? NEUTRAL : (k < CAT.length ? CAT[k++] : NEUTRAL) }));
    return <SegBar parts={parts} unit={unitOf(ch.unit)} />;
  }
  if (ch.form === 'table') return null;   // the table view below is the chart
  // bars (and a part-of-a-whole below 20 records: counts only, no percentages)
  return <Bars items={rows} total={ch.percent && ch.form !== 'seg' ? ch.base : undefined} unit={unitOf(ch.unit)} />;
}

export default function InNumbers({ dataset, compact = false }) {
  const { data: b } = useJson(dataset ? `/v1/numbers/${dataset}` : null);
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
            <dd><FigValue f={f} /></dd>
            {f.base != null && <dd class="dv-in__n">{fill(N.base, { n: num(f.base) })}</dd>}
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
              table={{ head, rows, open: ch.form === 'table' }}
              method={fill(N.method, { extra: notes })}
              embed={ch.form !== 'table' ? { id: `in.${dataset}.${ch.id}`, title: ch.title, dataset: b.name, dataDate: b.as_of.slice(0, 7), fixedAvailable: false } : undefined}
              foot={<p class="dv-sub dv-sub--small" data-no-print><a href={`${API_BASE}/v1/numbers/${dataset}/${ch.id}.csv`} download>{N.csv}</a></p>}>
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
