// DORMANT (database removed 24 Nov 2026, migration 256; kept with the Procurement code, imported by no page).
// AI Procurement & Vendor Database — one record — /procurement/record/?id=PR-…, published only.
// What was bought, at which stage (a tender is not an award), from whom (the supplier is not necessarily the developer),
// for how much (value with its kind), whether its use is evidenced (an award is not a deployment), the clauses the
// documents disclose (quoted, or "not disclosed"), the sources, related records (confirmed only), changes, corrections.
import T from '../../content/procurement.json';
import { useApi, pageParam, safeUrl } from './lib.js';

const R = T.record, F = R.fields, C = T.common;
const CLAUSES = ['oversight', 'audit', 'transparency', 'data_protection', 'accountability'];
const Row = ({ k, v }) => (v == null || v === '' || (Array.isArray(v) && !v.length) ? null : <div><dt>{k}</dt><dd>{Array.isArray(v) ? v.join('; ') : v}</dd></div>);
const Link = ({ u }) => (safeUrl(u) ? <a href={safeUrl(u)} rel="noopener noreferrer">{u}</a> : null);
export default function ProcurementRecord({ id: given, initial } = {}) {
  const id = pageParam(given, 'id');
  const { data: r, error } = useApi(id ? `/v1/procurement/records/${encodeURIComponent(id)}` : null, initial);
  if (!id || error) return <p>{C.offline}</p>;
  if (!r) return <p aria-busy="true">…</p>;
  if (typeof document !== 'undefined') document.title = `${r.title} — ${C.titleSuffix}`;
  const L = r.labels;
  const value = r.value_amount != null ? `${new Intl.NumberFormat('en', { maximumFractionDigits: 2 }).format(r.value_amount)} ${r.value_currency ?? ''} (${L.value_type ?? ''})` : null;
  return (
    <article>
      <h2>{r.title}</h2>
      {['planning', 'tender'].includes(r.procurement_stage) && <p class="hb-card" role="note"><strong>{C.tenderNote}</strong></p>}
      {r.deployment_status !== 'evidenced' && <p class="hb-card" role="note"><strong>{C.deploymentNote}</strong></p>}
      <p>{r.summary}</p>
      <dl class="hb-kv">
        <Row k={F.stage} v={L.procurement_stage} /><Row k={F.tenderStatus} v={L.tender_status} /><Row k={F.contractStatus} v={L.contract_status} /><Row k={F.statusAsOf} v={r.status_as_of} />
        <Row k={F.authority} v={r.authority_name} /><Row k={F.procuring} v={r.procuring_org_name} /><Row k={F.supplier} v={r.supplier_name} /><Row k={F.otherSuppliers} v={r.other_suppliers} />
        <Row k={F.subcontractor} v={r.subcontractor_name} /><Row k={F.system} v={r.ai_system_name} /><Row k={F.technology} v={L.technology} />
        {r.model_developer_name ? <div><dt>{F.developer}</dt><dd>{r.model_developer_name} · <Link u={r.model_developer_source_url} /></dd></div> : <div><dt>{F.developer}</dt><dd>{C.developerNote}</dd></div>}
        <Row k={F.value} v={value} /><Row k={F.method} v={L.procurement_method} /><Row k={F.category} v={L.procurement_category} /><Row k={F.codes} v={r.classification_codes} />
        <Row k={F.published} v={r.tender_published_on} /><Row k={F.deadline} v={r.tender_deadline} /><Row k={F.award} v={r.award_date} /><Row k={F.start} v={r.contract_start} /><Row k={F.end} v={r.contract_end} />
        <Row k={F.duration} v={r.duration} /><Row k={F.renewal} v={r.renewal_options} /><Row k={F.purpose} v={r.purpose} /><Row k={F.sector} v={L.sector} />
        <div><dt>{F.use}</dt><dd>{L.deployment_status}{r.deployment_status === 'evidenced' && <> · <Link u={r.deployment_source_url} /></>}</dd></div>
        <Row k={F.procurementId} v={r.procurement_id} /><Row k={F.contractId} v={r.contract_id} /><Row k={F.description} v={r.description_original} />
      </dl>
      <h3>{R.clauses}</h3>
      <dl class="hb-kv">{CLAUSES.map((c) => <div><dt>{R.clauseNames[c]}</dt><dd>{r[`${c}_clause_status`] === 'disclosed'
        ? <><blockquote>{r[`${c}_clause_text`]}</blockquote><Link u={r[`${c}_clause_source`]} /></> : R.notDisclosed}</dd></div>)}</dl>
      <h3>{R.sources}</h3>
      <ol>{r.sources.map((s) => <li>{safeUrl(s.url) ? <a href={safeUrl(s.url)} rel="noopener noreferrer">{s.title ?? s.url}</a> : s.title}{s.publisher && ` — ${s.publisher}`}{s.date && ` (${s.date})`} · {s.type_label}{s.official && ` · ${R.official}`}{s.licence && <span data-licence>{` · ${R.licence}: ${s.licence}`}</span>}
        {s.quote && <blockquote>{s.quote}</blockquote>}</li>)}</ol>
      {r.events.length > 0 && <><h3>{R.steps}</h3><ul>{r.events.map((e) => <li>{e.date ?? '—'} · {e.type_label}: {e.description}</li>)}</ul></>}
      {r.related.length > 0 && <><h3>{R.related}</h3><ul>{r.related.map((x) => <li>{x.url ? <a href={x.url}>{x.title}</a> : x.title}</li>)}</ul></>}
      {r.changes.length > 0 && <><h3>{R.changes}</h3><ul>{r.changes.map((c) => <li>{c.date?.slice(0, 10)} · {c.change}{c.note ? ` — ${c.note}` : ''}</li>)}</ul></>}
      <p>{R.correction}</p>
    </article>
  );
}
