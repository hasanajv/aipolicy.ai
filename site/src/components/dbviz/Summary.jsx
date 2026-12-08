// "This database at a glance" (Dec 2026): the same header on every database page — published records, jurisdictions with
// published records, the span of the records' public dates, the date of the data and the next monthly update, and the
// evidence class of the published records. Every figure is live: /v1/datasets/{id} (counts, date of the data, next
// update) and /v1/records/meta (published records per evidence class, Knowledge Engine). The page may pass its own live
// figures (e.g. from /stats with the current filters left out) — never a hard-coded number.
import '../../styles/dbviz.css';
import { W, CAT, NEUTRAL, num, fill, fmtDate, useJson } from './lib.js';

const S = W.summary;
// Fixed slot per class (never by rank): the classes keep their colour on every page.
const EV_COLOUR = { verified: CAT[0], official_unverified: CAT[2], secondary_reporting: CAT[1], research_finding: CAT[4], ai_generated_interpretation: CAT[3], unverified_submission: CAT[5], not_classified: NEUTRAL };
const EV_ORDER = Object.keys(EV_COLOUR);
// The cross-database tools live in Research & Analysis (Compare, Timeline, Trends); a database page links to them with this
// database pre-selected instead of drawing them again. series: /research/trends/?series=…; types: /research/timeline/?types=….
const RESEARCH = {
  enforcement: { series: ['enforcement'], types: ['enforcement_decision', 'enforcement_action'] },
  evaluations: { series: ['evaluations'], types: ['evaluation'] },
  'impact-assessments': { series: ['impact_assessments'], types: ['impact_assessment'] },
  'standards-implementation': { series: ['standards'], types: ['standard'] },
  accountability: { types: ['accountability'] },
  'law-and-standards': { series: ['laws_adopted', 'laws_in_force', 'strategies', 'institutions'], types: ['law_introduced', 'law_adopted', 'law_in_force', 'institution_established'] },
  'incident-map': { series: ['incidents'], types: ['incident'] },
};

/**
 * id: the dataset id (/v1/datasets). total / jurisdictions / span: live figures the page already has (optional).
 * span: { from, to, undated } or null when the database records no public date of its own (noDate).
 * inScope: the number of jurisdictions in scope, when the database states one. evidenceKey: the Knowledge Engine's dataset
 * key (defaults to id). evidenceNote: an extra line under the evidence bar.
 */
export default function DbSummary({ id, total, jurisdictions, jurisdictionsRule = false, span, noDate = false, inScope, evidenceKey, evidenceNote, extra = [], compact = false, recordsLabel }) {
  const ds = useJson(`/v1/datasets/${id}`);
  const ke = useJson('/v1/records/meta');
  const d = ds.data;
  const recs = d?.records ?? {};
  const t = total ?? (d ? Object.values(recs).find((v) => typeof v === 'number') : null);
  const j = jurisdictions ?? recs.jurisdictions ?? recs.countries ?? null;
  // The rule of the figure is stated where the page passes the scaffold's count (main or other jurisdiction: the filter's
  // rule; methodology audit C1). Other databases keep their own stated rule.
  const rule = jurisdictionsRule === true;
  const ev = ke.data?.datasets?.[evidenceKey ?? id];
  const evParts = ev ? EV_ORDER.map((code) => ({ code, label: W.evidenceClasses[code], n: ev.by_class?.[code] ?? 0, color: EV_COLOUR[code] })) : [];
  const evTotal = evParts.reduce((n, p) => n + p.n, 0);
  if (ds.error && ke.error) return <p class="dv-sub" role="status">{S.offline}</p>;
  return (
    <section class={`dv-glance${compact ? ' dv-glance--compact' : ''}`} aria-label={S.label} data-summary={id}>
      <h2 class="visually-hidden">{S.label}</h2>
      <dl class="dv-glance__figs">
        {!compact && <div><dt>{recordsLabel ?? S.records}</dt><dd>{t != null ? num(t) : '…'}</dd></div>}
        {!compact && j !== 0 && <div><dt>{S.jurisdictions}</dt><dd>{j != null ? num(j) : '…'}{inScope ? <small>{fill(S.jurisdictionsNote, { n: num(inScope) })}</small> : null}{rule && S.jurisdictionsRule ? <small class="dv-glance__rule">{S.jurisdictionsRule}</small> : null}</dd></div>}
        {!(compact && span === null) && <div><dt>{S.span}</dt>
          {noDate ? <dd class="dv-glance__txt">{S.spanNone}<small>{S.spanNoneNote}</small></dd>
            : span?.from ? <dd class="dv-glance__txt">{fmtDate(span.from)} – {fmtDate(span.to)}{span.earlier ? <small>{fill(S.spanEarlier, { n: num(span.earlier) })}</small> : null}{span.undated ? <small>{fill(S.spanUndated, { n: num(span.undated) })}</small> : null}</dd>
            : <dd class="dv-glance__txt">{span === undefined ? '…' : S.spanNone}{span?.undated ? <small>{fill(S.spanUndated, { n: num(span.undated) })}</small> : null}</dd>}
        </div>}
        <div><dt>{S.asOf}</dt><dd class="dv-glance__txt">{d?.data_as_of ? fmtDate(d.data_as_of) : '…'}{d?.update?.next_update ? <small>{fill(S.next, { date: fmtDate(d.update.next_update) })}</small> : null}</dd></div>
        {extra.map((x) => <div><dt>{x.label}</dt><dd class={typeof x.value === 'number' ? '' : 'dv-glance__txt'}>{typeof x.value === 'number' ? num(x.value) : x.value}{x.note ? <small>{x.note}</small> : null}</dd></div>)}
      </dl>
      {evTotal > 0 && (
        <div class="dv-glance__ev">
          <p class="dv-glance__evh">{S.evidence} <span class="dv-muted">· {num(evTotal)}</span></p>
          <div class="dv-thin" role="img" aria-label={evParts.filter((p) => p.n).map((p) => `${p.label}: ${num(p.n)}`).join('; ')}>
            {evParts.filter((p) => p.n).map((p) => <i style={`flex:${p.n} 1 0;background:${p.color}`} title={`${p.label}: ${num(p.n)}`} />)}
          </div>
          <ul class="dv-legend dv-legend--inline">{evParts.filter((p) => p.n).map((p) => <li><i style={`background:${p.color}`} aria-hidden="true" />{p.label} <span class="dv-legend__n">{num(p.n)}</span></li>)}</ul>
          <p class="dv-sub dv-sub--small">{S.evidenceNote}{evidenceNote ? ` ${evidenceNote}` : ''}</p>
        </div>
      )}
      <p class="dv-glance__links" data-no-print><span>{W.research.label}</span>
        {RESEARCH[id]?.series && <a href={`/research/trends/?series=${RESEARCH[id].series.join(',')}`}>{W.research.trends} →</a>}
        {RESEARCH[id]?.types && <a href={`/research/timeline/?types=${RESEARCH[id].types.join(',')}`}>{W.research.timeline} →</a>}
        <a href="/research/compare/">{W.research.compare} →</a></p>
    </section>
  );
}
