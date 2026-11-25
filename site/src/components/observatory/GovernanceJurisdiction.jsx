// AI Governance Implementation Observatory — one jurisdiction (listed, migration 146; noindex, record-like; ?code=XX). Each APPROVED indicator on
// its own, grouped by dimension, with its value and source or its missing-data state ("not collected" by default). No
// total, no score, no comparison across indicators or jurisdictions, no colour scale.
import T from '../../content/governance-implementation.json';
import { useApi, pageParam, fill } from './lib.js';
import { Observation } from './GovernanceLib.jsx';

const J = T.jurisdiction, C = T.common;
export default function GovernanceJurisdiction({ code: given, initial } = {}) {
  const code = pageParam(given, 'code');
  const { data, error } = useApi(code ? `/v1/governance-implementation/jurisdictions/${encodeURIComponent(code)}` : null, initial);
  // No code, or nothing public for it (404): a calm message with the list; a network error keeps the retry message.
  if (!code || [400, 404, 410].includes(error)) return <p class="hb-empty" data-empty data-not-found>{C.missingJurisdiction} <a href="/governance-implementation/">{C.toList} →</a></p>;
  if (error) return <p role="alert">{C.offline}</p>;
  if (!data) return <p aria-busy="true">…</p>;
  if (typeof document !== 'undefined') document.title = `${data.jurisdiction.name} — ${C.titleSuffix}`;
  return (
    <article>
      <h2>{data.jurisdiction.name}</h2>
      {!data.groups.length && <p class="hb-empty">{J.noApproved}</p>}
      {data.groups.map((g) => (
        <section class="hb-card" style="margin-bottom:16px"><h3>{g.dimension_label}</h3>
          <dl class="hb-kv">{g.indicators.map((x) => (
            <div><dt><a href={`/governance-implementation/indicator/?id=${x.indicator.id}`}>{x.indicator.name}</a><br /><small>{x.indicator.layer_label} · {x.indicator.unit}</small></dt>
              <dd>{x.observations.map((o) => <Observation o={o} />)}</dd></div>))}</dl>
        </section>))}
      {data.indicators_awaiting_approval > 0 && <p><small>{fill(J.awaiting, { n: data.indicators_awaiting_approval })}</small></p>}
    </article>
  );
}
