// AI Governance Implementation Observatory — entrance (DRAFT page, unlisted). Layers, dimensions, counts and the
// jurisdictions in scope listed BY NAME (never ordered or coloured by any value).
import { useState } from 'preact/hooks';
import T from '../../content/governance-implementation.json';
import { useApi, fill } from './lib.js';

const H = T.home, C = T.common;
export default function GovernanceHome() {
  const { data: meta, error } = useApi('/v1/governance-implementation/meta');
  const { data: js } = useApi('/v1/governance-implementation/jurisdictions');
  const [q, setQ] = useState('');
  if (error) return <p>{C.offline}</p>;
  if (!meta) return <p aria-busy="true">…</p>;
  const list = (js?.items ?? []).filter((j) => !q || j.name.toLowerCase().includes(q.toLowerCase()) || j.code.toLowerCase() === q.toLowerCase());
  return (
    <div>
      <p>{fill(H.counts, { approved: meta.counts.indicators_approved, draft: meta.counts.indicators_draft, obs: meta.counts.public_observations })}</p>
      <section class="hb-card" style="margin-bottom:16px"><h2>{H.layersTitle}</h2>
        <dl class="hb-kv">{meta.layers.map((l) => <div><dt>{l.label}</dt><dd>{l.definition}</dd></div>)}</dl></section>
      <section class="hb-card" style="margin-bottom:16px"><h2>{H.dimensionsTitle}</h2>
        <dl class="hb-kv">{meta.dimensions.map((d) => <div><dt><a href={`/governance-implementation/codebook/?dimension=${d.id}`}>{d.label}</a></dt><dd>{d.definition}</dd></div>)}</dl></section>
      <section class="hb-card"><h2>{H.jurisdictionsTitle}</h2>
        <p><small>{H.jurisdictionsNote}</small></p>
        <label class="hb-field"><span>{H.search}</span><input type="search" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label>
        <ul style="columns:14rem;padding-left:1.2em">{list.map((j) => <li><a href={`/governance-implementation/jurisdiction/?code=${j.code}`}>{j.name}</a>{j.has_public_observations ? <small> · {H.hasObservations}</small> : null}</li>)}</ul>
      </section>
    </div>
  );
}
