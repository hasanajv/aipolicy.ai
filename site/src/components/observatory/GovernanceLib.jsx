// Shared pieces of the AI Governance Implementation Observatory pages (listed, migration 146). Values are shown as words and
// numbers with their sources — never as colours, bars or a scale — and a missing-data state as its label, never 0 or "no".
import T from '../../content/governance-implementation.json';
import { safeUrl, fill } from './lib.js';

const J = T.jurisdiction;
export const Link = ({ u, t }) => (safeUrl(u) ? <a href={safeUrl(u)} rel="noopener noreferrer">{t || u}</a> : (t ? <span>{t}</span> : null));
export const StatusTag = ({ i }) => <span class="hb-dev">{i.status === 'approved' ? T.common.approvedIndicator : T.common.draftIndicator}</span>;

/** One observation: the value (or its missing-data state), period, source, evidence, who coded it. */
export function Observation({ o }) {
  return (
    <div>
      <p><strong>{o.value_label}</strong>{o.period ? ` · ${o.period}` : ''}{o.as_of ? ` · ${fill(J.asOf, { date: o.as_of })}` : ''}</p>
      {o.source && <p><small><Link u={o.source.url} t={o.source.title} />{o.source.publisher ? ` — ${o.source.publisher}` : ''}</small></p>}
      {o.evidence_quote && <blockquote><small>{o.evidence_quote}</small></blockquote>}
      {o.evidence_records?.length > 0 && <details><summary><small>{J.evidence} ({o.evidence_records.length})</small></summary>
        <ul>{o.evidence_records.map((r) => <li><small>{r.page ? <a href={r.page}>{r.title}</a> : r.title}{r.official_url ? <> · <Link u={r.official_url} t={J.officialSource} /></> : null}{r.entries_held != null ? ` · ${r.entries_held}` : ''}</small></li>)}</ul></details>}
      {o.search_note && <p><small>{o.search_note} {o.searched_on ? fill(J.searched, { date: o.searched_on }) : ''}</small></p>}
      {o.coding_note && o.value_status !== 'not_collected' && <p><small>{o.coding_note}</small></p>}
      {o.origin && <p><small>{o.origin === 'derived_from_platform_data' ? J.derived : J.coded}{o.confirmed_on ? ` · ${o.confirmed_on}` : ''}</small></p>}
    </div>
  );
}
