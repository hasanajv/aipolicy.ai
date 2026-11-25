// DORMANT (database removed 24 Nov 2026, migration 256; kept with the Procurement code, imported by no page).
// AI Procurement & Vendor Database — explorer. Reads /v1/procurement/records (published only):
// search, filters (stage, technology, sector, use of the system, country), facets with counts, pagination. Every row
// shows its stage in words; a tender carries "not an award", every row without evidence of use "not a deployment".
import { useState } from 'preact/hooks';
import T from '../../content/procurement.json';
import { useApi, fill } from './lib.js';
import UseData from './UseData.jsx';

const E = T.explorer, C = T.common;
const money = (r) => (r.value_amount == null ? '—' : `${new Intl.NumberFormat('en', { maximumFractionDigits: 0 }).format(r.value_amount)} ${r.value_currency ?? ''}${r.value_type_label ? ` (${r.value_type_label})` : ''}`);
export default function ProcurementExplorer() {
  const init = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
  const [f, setF] = useState({ q: init.get('q') ?? '', procurement_stage: '', technology: '', sector: '', deployment_status: '', country: '', page: 1 });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, String(v)])).toString();
  const exportQs = new URLSearchParams(Object.entries(f).filter(([k, v]) => k !== 'page' && v !== '' && v != null).map(([k, v]) => [k, String(v)])).toString();
  const { data, error, loading } = useApi(`/v1/procurement/records?${qs}`);
  const set = (k, v) => setF({ ...f, [k]: v, page: k === 'page' ? v : 1 });
  // The completeness rule: the API leaves out the facets and list fields filled for too few published records (none while
  // nothing is published); a filter without a facet and a column no listed record has are not shown.
  const has = (k) => !data?.items?.length || data.items.some((r) => k in r);
  const facet = (name, label) => data && !data.facets?.[name] ? null : (
    <label class="hb-field"><span>{label}</span>
      <select value={f[name]} onChange={(e) => set(name, e.currentTarget.value)}>
        <option value="">{E.filters.all}</option>
        {(data?.facets?.[name] ?? []).map((x) => <option value={x.code}>{x.label} ({x.n})</option>)}
      </select></label>);
  return (
    <div>
      <p class="hb-lede" role="note">{E.standingNote}</p>
      <form class="hb-filters" role="search" aria-label={E.searchLabel} onSubmit={(e) => e.preventDefault()}>
        <label class="hb-field"><span>{E.searchLabel}</span><input type="search" value={f.q} placeholder={E.searchPlaceholder} onInput={(e) => set('q', e.currentTarget.value)} /></label>
        {facet('procurement_stage', E.filters.stage)}{facet('technology', E.filters.technology)}{facet('sector', E.filters.sector)}{facet('deployment_status', E.filters.use)}{facet('country', E.filters.country)}
      </form>
      {error === 'offline' || (error && !loading) ? <p>{C.offline}</p> : !data ? <p aria-busy="true">…</p> : !data.total ? <p class="hb-empty" data-empty>{C.empty}</p> : (
        <>
          <p>{fill(E.count, { n: data.total })}</p>
          <div class="hb-table-wrap"><table class="hb-table hb-table--stack">
            <thead><tr><th>{E.columns.procurement}</th><th>{E.columns.stage}</th>{has('authority_name') && <th>{E.columns.authority}</th>}{has('supplier_name') && <th>{E.columns.supplier}</th>}{has('value_amount') && <th>{E.columns.value}</th>}<th>{E.columns.country}</th><th>{E.columns.date}</th></tr></thead>
            <tbody>{data.items.map((r) => (
              <tr><th><a href={`/procurement/record/?id=${r.id}`}>{r.title}</a></th>
                <td>{r.procurement_stage_label}{['planning', 'tender'].includes(r.procurement_stage) && <div><small>{C.tenderNote}</small></div>}{r.deployment_status !== 'evidenced' && <div><small>{C.deploymentNote}</small></div>}</td>
                {has('authority_name') && <td>{r.authority_name}</td>}{has('supplier_name') && <td>{r.supplier_name ?? '—'}</td>}{has('value_amount') && <td>{money(r)}</td>}<td>{r.country_name}</td><td>{r.date ?? '—'}</td></tr>))}</tbody></table></div>
          {data.pages > 1 && <p><button type="button" disabled={data.page <= 1} onClick={() => set('page', data.page - 1)}>←</button> {data.page} / {data.pages} <button type="button" disabled={data.page >= data.pages} onClick={() => set('page', data.page + 1)}>→</button></p>}
        </>)}
      <UseData T={T} api="/v1/procurement" base="/procurement/" qs={exportQs} />
    </div>
  );
}
