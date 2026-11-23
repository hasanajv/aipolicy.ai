// AI Governance Implementation Observatory — the indicator codebook (listed, migration 146; indexed). Every field of every indicator,
// filtered by dimension, layer and status; each labelled draft (awaiting a researcher's approval) or approved.
import { useState } from 'preact/hooks';
import T from '../../content/governance-implementation.json';
import { useApi, fill } from './lib.js';
import { StatusTag } from './GovernanceLib.jsx';

const K = T.codebook, F = K.fields, C = T.common;
const Row = ({ k, v }) => (v == null || v === '' ? null : <div><dt>{k}</dt><dd>{v}</dd></div>);
export default function GovernanceCodebook() {
  const init = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
  const [f, setF] = useState({ dimension: init.get('dimension') ?? '', layer: '', status: '' });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  const { data: meta } = useApi('/v1/governance-implementation/meta');
  const { data, error } = useApi(`/v1/governance-implementation/indicators?${qs}`);
  const sel = (name, label, opts) => (
    <label class="hb-field"><span>{label}</span>
      <select value={f[name]} onChange={(e) => setF({ ...f, [name]: e.currentTarget.value })}>
        <option value="">{K.filters.all}</option>{opts.map(([v, l]) => <option value={v}>{l}</option>)}
      </select></label>);
  return (
    <div>
      <form class="hb-filters" onSubmit={(e) => e.preventDefault()}>
        {sel('dimension', K.filters.dimension, (meta?.dimensions ?? []).map((d) => [d.id, d.label]))}
        {sel('layer', K.filters.layer, (meta?.layers ?? []).map((l) => [l.id, l.label]))}
        {sel('status', K.filters.status, [['draft', C.draftIndicator], ['approved', C.approvedIndicator]])}
      </form>
      {error ? <p>{C.offline}</p> : !data ? <p aria-busy="true">…</p> : (
        <>
          <p>{fill(K.count, { n: data.total })}</p>
          {data.items.map((i) => (
            <section class="hb-card" style="margin-bottom:16px" id={i.id}>
              <h2>{i.name} <small>({i.id})</small></h2>
              <p><StatusTag i={i} /> · {i.dimension_label} · {i.layer_label} · {F.version} {i.version}</p>
              <dl class="hb-kv">
                <Row k={F.concept} v={i.concept} /><Row k={F.operational_definition} v={i.operational_definition} /><Row k={F.unit} v={i.unit} />
                {i.allowed_values?.length > 0 && <div><dt>{F.values}</dt><dd><ul>{i.allowed_values.map((a) => <li><strong>{a.label}</strong>: {a.definition}</li>)}</ul></dd></div>}
                <Row k={F.source} v={i.source} /><Row k={F.coding_rules} v={i.coding_rules} /><Row k={F.evidence_requirements} v={i.evidence_requirements} />
                <Row k={F.missing_data_treatment} v={i.missing_data_treatment} /><Row k={F.update_frequency} v={i.update_frequency} /><Row k={F.limitations} v={i.limitations} />
                <Row k={F.derived} v={i.derived_from_platform_data} />
                {i.approval && <Row k={F.approval} v={fill(K.approvedOn, { date: i.approval.approved_on, version: i.approval.version, ref: i.approval.methodology_ref })} />}
              </dl>
              <p><a href={`/governance-implementation/indicator/?id=${i.id}`}>{K.viewValues}</a></p>
            </section>))}
        </>)}
    </div>
  );
}
