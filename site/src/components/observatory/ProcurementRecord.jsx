// Public AI Procurement Database — one record — /public-procurement/record/?id=PP-…, published only. Who bought what, for
// how much as stated, by which procedure, with the official notice and the words that make it count as AI. Every field as
// the notice states it, or "not stated". The plain summary is ours and marked. The approval basis (not yet reviewed by a
// person, decision P) is stated from the common record layer, never assumed. The Register link is shown only when the same
// system is in the Global Algorithm Register; its absence says nothing (the internal "not found" lead is never served).
import RecordFrame from '../dbviz/RecordFrame.jsx';
import T from '../../content/public-procurement.json';
import { useApi, pageParam, safeUrl } from './lib.js';
import { money } from './ProcurementExplorer.jsx';

const R = T.record, F = R.fields, C = T.common;
const Row = ({ k, v, a }) => <div data-anchor={a}><dt>{k}</dt><dd>{v == null || v === '' || (Array.isArray(v) && !v.length) ? <span class="dv-muted">{C.notStated}</span> : Array.isArray(v) ? v.join('; ') : v}</dd></div>;
const Link = ({ u, t }) => (safeUrl(u) ? <a href={safeUrl(u)} rel="noopener noreferrer">{t ?? u}</a> : null);
export default function ProcurementRecord({ id: given, initial } = {}) {
  const id = pageParam(given, 'id');
  const { data: r, error } = useApi(id ? `/v1/public-procurement/records/${encodeURIComponent(id)}` : null, initial);
  const { data: meta } = useApi(id ? `/v1/records/public-procurement/${encodeURIComponent(id)}/meta` : null);
  if (!id || [400, 404, 410].includes(error)) return <p class="hb-empty" data-empty data-not-found>{C.missing} <a href="/public-procurement/">{C.toList} →</a></p>;
  if (error) return <p role="alert">{C.offline}</p>;
  if (!r) return <p aria-busy="true">…</p>;
  if (typeof document !== 'undefined') document.title = `${r.title} — ${C.titleSuffix}`;
  const L = r.labels ?? {};
  const k = meta?.record, basis = k?.provenance?.approval_basis, hr = k?.verification?.human_review;
  const notReviewed = basis === 'owner_decision' || hr === 'bulk_published_no_individual_review';
  const period = [r.contract_start, r.contract_end].filter(Boolean).join(' – ') || r.contract_period;
  return (
    <RecordFrame r={r} T={T} dataset="public-procurement" base="/public-procurement/" chips={[L.notice_kind && { label: L.notice_kind }, r.country_name && { label: r.country_name }, notReviewed && { label: C.notReviewed, tone: 'pending' }].filter(Boolean)} notes={[C.standingNote, C.notStatedNote]}>
      <h3>{R.buyerHead}</h3>
      <dl class="hb-kv">
        <Row k={F.buyer} v={r.buyer_name} /><Row k={F.level} v={L.buyer_level} />
        {r.buyer_level_stated && <Row k={F.levelStated} v={r.buyer_level_stated} />}
      </dl>
      <h3>{R.whatHead}</h3>
      <dl class="hb-kv">
        <div><dt>{F.purpose}</dt><dd>{r.purpose_quote ? <blockquote>{r.purpose_quote}</blockquote> : <span class="dv-muted">{C.notStated}</span>}</dd></div>
        {r.purpose_summary && <Row k={F.summary} v={`${r.purpose_summary} (${C.summaryMark})`} />}
        <div><dt>{F.whyAi}</dt><dd>{r.why_ai_quote ? <blockquote>{r.why_ai_quote}</blockquote> : <span class="dv-muted">{C.notStated}</span>}</dd></div>
        <Row k={F.suppliers} v={r.suppliers} />
      </dl>
      <h3>{R.moneyHead}</h3>
      <dl class="hb-kv">
        <Row k={F.value} v={r.value_amount == null ? null : money(r)} /><Row k={F.valueLabel} v={r.value_label} /><Row k={F.procedure} v={r.procedure_type} />
        <Row k={F.noticeDate} v={r.notice_date} a="date" /><Row k={F.awardDate} v={r.award_date} /><Row k={F.period} v={period} />
      </dl>
      <h3>{R.idHead}</h3>
      <dl class="hb-kv">
        <Row k={F.portal} v={L.portal} /><Row k={F.noticeId} v={r.notice_id} />
        {safeUrl(r.notice_url) && <div><dt>{F.notice}</dt><dd><Link u={r.notice_url} /></dd></div>}
        <Row k={F.codes} v={r.classification_codes} />
        {Array.isArray(r.related_notice_ids) && r.related_notice_ids.length > 0 && <Row k={F.related} v={r.related_notice_ids} />}
        {r.search_rules_version && <div><dt>{F.rules}</dt><dd><a href="/public-procurement/methodology/#rules">{r.search_rules_version}</a></dd></div>}
        <Row k={F.statusAsOf} v={r.date_retrieved} />
      </dl>
      {r.register_entry_id && <>
        <h3>{R.registerHead}</h3>
        <p><a href={`/intelligence-hub/algorithm-register/system/?id=${encodeURIComponent(r.register_entry_id)}`}>{R.registerLink} →</a></p>
      </>}
    </RecordFrame>
  );
}
