// The Research Publications database's written rules, as the API serves them (one source of truth; DRAFT prefix removed).
import { useJson } from '../dbviz/lib.js';
import T from '../../content/research-publications.json';
export default function ResearchPublicationsRules() {
  const m = useJson('/v1/research-publications/methodology');
  if (m.error) return <p class="hb-empty">{T.common.offline}</p>;
  if (!m.data) return <p aria-busy="true">…</p>;
  return <ul>{[...(m.data.rules ?? []).map((r) => r.text), ...(m.data.limitations ?? [])].map((t) => <li>{String(t).replace(/^DRAFT — /, '')}</li>)}</ul>;
}
