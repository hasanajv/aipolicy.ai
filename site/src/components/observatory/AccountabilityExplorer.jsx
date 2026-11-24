// AI Accountability & Remedy Observatory — explorer (listed, owner 18 Nov 2026, evening; migration 141). Reads /v1/accountability/records (published only):
// search, filters (kind of mechanism, kind of institution, legal basis, practical availability, country), facets with counts,
// pagination. Every row shows the legal basis and the practical availability as two separate columns; the standing note says
// that this is not legal advice and that a right in law is not evidence of practice.
import { useState } from 'preact/hooks';
import T from '../../content/accountability.json';
import { useApi, fill } from './lib.js';
import UseData from './UseData.jsx';

const E = T.explorer, C = T.common;
export default function AccountabilityExplorer() {
  const init = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
  const [f, setF] = useState({ q: init.get('q') ?? '', mechanism_type: '', institution_kind: '', legal_basis_status: '', practical_status: '', country: '', page: 1 });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, String(v)])).toString();
  const exportQs = new URLSearchParams(Object.entries(f).filter(([k, v]) => k !== 'page' && v !== '' && v != null).map(([k, v]) => [k, String(v)])).toString();
  const { data, error, loading } = useApi(`/v1/accountability/records?${qs}`);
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
        {facet('mechanism_type', E.filters.type)}{facet('institution_kind', E.filters.institution)}{facet('legal_basis_status', E.filters.legal)}{facet('practical_status', E.filters.practical)}{facet('country', E.filters.country)}
      </form>
      {error === 'offline' || (error && !loading) ? <p>{C.offline}</p> : !data ? <p aria-busy="true">…</p> : !data.total ? <p class="hb-empty" data-empty>{C.empty}</p> : (
        <>
          <p>{fill(E.count, { n: data.total })}</p>
          <div class="hb-table-wrap"><table class="hb-table hb-table--stack">
            <thead><tr><th>{E.columns.record}</th>{has('mechanism_type') && <th>{E.columns.type}</th>}{has('institution_status') && <th>{E.columns.institution}</th>}{has('legal_basis_status') && <th>{E.columns.legal}</th>}{has('practical_status') && <th>{E.columns.practical}</th>}<th>{E.columns.country}</th></tr></thead>
            <tbody>{data.items.map((r) => (
              <tr><th><a href={`/accountability/record/?id=${r.id}`}>{r.title}</a></th>
                {has('mechanism_type') && <td>{r.mechanism_type_label}</td>}{has('institution_status') && <td>{r.institution_status === 'named' ? r.institution_name : r.institution_kind_label}</td>}
                {has('legal_basis_status') && <td>{r.legal_basis_status_label}{r.legal_basis_provision ? ` · ${r.legal_basis_provision}` : ''}</td>}{has('practical_status') && <td>{r.practical_status_label}</td>}<td>{r.country_name}</td></tr>))}</tbody></table></div>
          <p><small>{C.standingNote}</small></p>
          {data.pages > 1 && <p><button type="button" disabled={data.page <= 1} onClick={() => set('page', data.page - 1)}>←</button> {data.page} / {data.pages} <button type="button" disabled={data.page >= data.pages} onClick={() => set('page', data.page + 1)}>→</button></p>}
        </>)}
      <UseData T={T} api="/v1/accountability" base="/accountability/" qs={exportQs} />
    </div>
  );
}
