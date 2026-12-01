// The figure frame: a numbered chart with its headline number, and Chart / Table / Method as layers of one frame
// ("method one layer down"). Wraps any chart: the SVG strings of charts.js, or an existing chart component.
//   <Figure no="Fig. 1" kicker="Frontier AI & Models" title="Which developers publish open weights?"
//     headline={{ value: '7 of 11', text: 'developers with at least one open-weight release' }}
//     legend={[{ label: 'Open weights', color: 'var(--c1)' }]}
//     tabs={{ chart: 'Chart', table: 'Table', method: 'Method' }}
//     chart={<Chart svg={hbars(rows, series)} />} table={<DataTable … />} method={<MethodSheet rows={[…]} />}
//     foot="6 of 11 developers shown" more={{ href, label }} />
// Without `tabs` only the chart is shown (small multiples). Without JavaScript the tabs are hidden and chart, table
// and method follow one another. A figure never shows sample data in a production build.
import '../../styles/ds.css';

export function Headline({ value, text }) {
  return <div class="ds-headline"><b>{value}</b>{text && <span>{text}</span>}</div>;
}
export function Legend({ items }) {
  return <ul class="ds-legend">{items.map((l) => <li><i style={`background:${l.color}${l.round ? ';border-radius:50%' : ''}`} aria-hidden="true"></i>{l.label}</li>)}</ul>;
}
/** A chart drawn as an SVG string at build time or in an island (charts.js). */
export function Chart({ svg, class: cls = '' }) {
  return <div class={`ds-chart${cls ? ` ${cls}` : ''}`} dangerouslySetInnerHTML={{ __html: svg }} />;
}
export function DataTable({ head, rows, caption }) {
  return (
    <div class="ds-scroll" tabIndex={0} role="region" aria-label={caption}>
      <table class="ds-table">
        {caption && <caption class="ds-sr">{caption}</caption>}
        <thead><tr>{head.map((h) => <th scope="col" class={h.n ? 'n' : undefined}>{h.label ?? h}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr>{r.map((c, i) => (i === 0 ? <th scope="row">{c}</th> : <td class={head[i]?.n ? 'n' : undefined}>{c}</td>))}</tr>)}</tbody>
      </table>
    </div>
  );
}
/** The method of a figure as ruled paper: rows of { k, v } (Sources, Inclusion rule, Counted how, Not measured …). */
export function MethodSheet({ rows }) {
  return <div class="ds-method"><dl>{rows.map((r) => <><dt>{r.k}</dt><dd>{r.v}</dd></>)}</dl></div>;
}

export function Figure({ no, kicker, title, sub, headline, legend, chart, table, method, tabs, foot, more, as: H = 'h3', reveal = false, children, class: cls = '', ...rest }) {
  const layered = tabs && (table || method);
  const keys = layered ? ['chart', ...(table ? ['table'] : []), ...(method ? ['method'] : [])] : [];
  return (
    <figure class={`ds-figure${cls ? ` ${cls}` : ''}`} data-ds-layers data-ds-reveal={reveal ? '' : undefined} data-no-justify {...rest}>
      {(no || kicker) && <p class="ds-figure__no"><span>{[no, kicker].filter(Boolean).join(' · ')}</span></p>}
      {title && <H class="ds-figure__title">{title}</H>}
      {sub && <p class="ds-figure__sub">{sub}</p>}
      {headline && <Headline {...headline} />}
      {layered ? (
        <>
          <div class="ds-layer" data-k="chart">{legend && <Legend items={legend} />}{chart}</div>
          {table && <div class="ds-layer" data-k="table" hidden>{table}</div>}
          {method && <div class="ds-layer" data-k="method" hidden>{method}</div>}
        </>
      ) : <>{legend && <Legend items={legend} />}{chart}</>}
      {children}
      {(foot || more || layered) && (
        <figcaption class="ds-figure__foot">
          {foot && <span>{foot}</span>}
          {layered && <div class="ds-ftabs" role="tablist" data-ds-tabs>{keys.map((k, i) => <button type="button" role="tab" data-k={k} aria-selected={i === 0 ? 'true' : 'false'} tabIndex={i === 0 ? 0 : -1}>{tabs[k]}</button>)}</div>}
          {more && <a href={more.href}>{more.label} →</a>}
        </figcaption>
      )}
    </figure>
  );
}
export default Figure;
