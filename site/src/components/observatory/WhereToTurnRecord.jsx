// Where to turn — one route — /where-to-turn/record/?id=WT-…, published only. Who to contact, the law it rests on (in
// the law's own words), how to complain; every field as its source states it, or "not stated" (which never means no).
// The approval basis (not yet reviewed by a person, under decision P) is stated from the common record layer
// (GET /v1/records/where-to-turn/:id/meta), never assumed. Always with the standing note: not legal advice.
import RecordFrame from '../dbviz/RecordFrame.jsx';
import T from '../../content/where-to-turn.json';
import { useApi, pageParam, safeUrl } from './lib.js';

const R = T.record, F = R.fields, C = T.common;
const Row = ({ k, v, a }) => <div data-anchor={a}><dt>{k}</dt><dd>{v == null || v === '' || (Array.isArray(v) && !v.length) ? <span class="dv-muted">{C.notStated}</span> : Array.isArray(v) ? v.join('; ') : v}</dd></div>;
const Link = ({ u, t }) => (safeUrl(u) ? <a href={safeUrl(u)} rel="noopener noreferrer">{t ?? u}</a> : null);
export default function WhereToTurnRecord({ id: given, initial } = {}) {
  const id = pageParam(given, 'id');
  const { data: r, error } = useApi(id ? `/v1/where-to-turn/records/${encodeURIComponent(id)}` : null, initial);
  const { data: meta } = useApi(id ? `/v1/records/where-to-turn/${encodeURIComponent(id)}/meta` : null);
  if (!id || [400, 404, 410].includes(error)) return <p class="hb-empty" data-empty data-not-found>{C.missing} <a href="/where-to-turn/">{C.toList} →</a></p>;
  if (error) return <p role="alert">{C.offline}</p>;
  if (!r) return <p aria-busy="true">…</p>;
  if (typeof document !== 'undefined') document.title = `${r.title} — ${C.titleSuffix}`;
  const L = r.labels ?? {};
  const k = meta?.record, basis = k?.provenance?.approval_basis, hr = k?.verification?.human_review;
  const notReviewed = basis === 'owner_decision' || hr === 'bulk_published_no_individual_review';
  return (
    <RecordFrame r={r} T={T} dataset="where-to-turn" base="/where-to-turn/" chips={[L.authority_type && { label: L.authority_type }, r.country_name && { label: r.country_name }, notReviewed && { label: C.notReviewed, tone: 'pending' }].filter(Boolean)} notes={[C.standingNote, C.notStatedNote]}>
      <h3>{R.authorityHead}</h3>
      <dl class="hb-kv">
        <Row k={F.authority} v={r.authority_name} />
        {r.authority_name_original && r.authority_name_original !== r.authority_name && <Row k={F.authorityOriginal} v={r.authority_name_original} />}
        {safeUrl(r.authority_website) && <div><dt>{F.website}</dt><dd><Link u={r.authority_website} /></dd></div>}
        <Row k={F.type} v={L.authority_type} />
        {r.subnational_unit && <Row k={F.unit} v={r.subnational_unit} />}
        <Row k={F.covers} v={r.what_it_covers} />
      </dl>
      <h3>{R.lawHead}</h3>
      <dl class="hb-kv">
        <Row k={F.right} v={r.legal_basis_right} /><Row k={F.law} v={r.legal_basis_law} /><Row k={F.article} v={r.legal_basis_article} />
        {r.legal_basis_quote && <div><dt>{F.lawQuote}</dt><dd><blockquote>{r.legal_basis_quote}</blockquote></dd></div>}
      </dl>
      <h3>{R.howHead}</h3>
      <dl class="hb-kv">
        <Row k={F.channel} v={r.channel} />
        {safeUrl(r.complaint_page_url) && <div><dt>{F.complaintPage}</dt><dd><Link u={r.complaint_page_url} /></dd></div>}
        <Row k={F.languages} v={r.languages_accepted} /><Row k={F.cost} v={r.cost} /><Row k={F.deadline} v={r.deadline_to_complain} />
        <Row k={F.lawyer} v={r.lawyer_needed} /><Row k={F.outcomes} v={r.possible_outcomes} /><Row k={F.statusAsOf} v={r.date_retrieved} a="date" />
      </dl>
    </RecordFrame>
  );
}
