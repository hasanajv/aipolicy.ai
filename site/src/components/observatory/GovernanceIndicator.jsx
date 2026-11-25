// AI Governance Implementation Observatory — one indicator (listed, migration 146; noindex, record-like; ?id=GOV-…). The codebook entry, its
// versions and researcher decisions, and its values per jurisdiction listed BY NAME (no order by value, no colour scale).
import T from '../../content/governance-implementation.json';
import { useApi, pageParam } from './lib.js';
import { Observation, StatusTag } from './GovernanceLib.jsx';

const I = T.indicator, C = T.common, F = T.codebook.fields;
export default function GovernanceIndicator({ id: given, initial } = {}) {
  const id = pageParam(given, 'id');
  const { data, error } = useApi(id ? `/v1/governance-implementation/indicators/${encodeURIComponent(id)}` : null, initial);
  // No id, or the indicator is not public (404): a calm message with the codebook; a network error keeps the retry message.
  if (!id || [400, 404, 410].includes(error)) return <p class="hb-empty" data-empty data-not-found>{C.missingIndicator} <a href="/governance-implementation/codebook/">{C.codebookLink} →</a></p>;
  if (error) return <p role="alert">{C.offline}</p>;
  if (!data) return <p aria-busy="true">…</p>;
  const i = data.indicator;
  if (typeof document !== 'undefined') document.title = `${i.name} — ${C.titleSuffix}`;
  return (
    <article>
      <h2>{i.name} <small>({i.id})</small></h2>
      <p><StatusTag i={i} /> · {i.dimension_label} · {i.layer_label}</p>
      <dl class="hb-kv"><div><dt>{F.operational_definition}</dt><dd>{i.operational_definition}</dd></div><div><dt>{F.unit}</dt><dd>{i.unit}</dd></div>
        <div><dt>{F.coding_rules}</dt><dd>{i.coding_rules}</dd></div><div><dt>{F.limitations}</dt><dd>{i.limitations}</dd></div></dl>
      <p><a href={`/governance-implementation/codebook/#${i.id}`}>{C.codebookLink}</a></p>
      {i.status !== 'approved' ? <p class="hb-card" role="note">{I.noValues}</p> : !data.observations.length ? <p class="hb-empty">{I.noObservations}</p> : (
        <div class="hb-table-wrap"><table class="hb-table hb-table--stack">
          <thead><tr><th>{I.columns.jurisdiction}</th><th>{I.columns.value}</th></tr></thead>
          <tbody>{data.observations.map((o) => <tr><th><a href={`/governance-implementation/jurisdiction/?code=${o.jurisdiction}`}>{o.jurisdiction_name}</a></th><td><Observation o={o} /></td></tr>)}</tbody>
        </table></div>)}
      <section class="hb-card" style="margin-top:16px"><h3>{I.history}</h3>
        <ul>{data.decisions.map((d) => <li>{d.decided_on}: {I.decision[d.decision]} (version {d.version}) — {d.methodology_ref}</li>)}
          {data.versions.map((v) => <li>{v.saved_on}: version {v.version}{v.change_note ? ` — ${v.change_note}` : ''}</li>)}</ul></section>
    </article>
  );
}
