// Standards Implementation Tracker — explorer (listed, owner 18 Nov 2026, evening; migration 136). Reads /v1/standards-implementation/records (published
// only): search, filters (kind of evidence, what the source states, recognition in law, AI-specific or general, country),
// facets with counts, pagination. Every row names the version its source states ("version not stated by the source") and
// the body that states it; the standing note says that a publication is not an adoption and that nothing is shown to comply.
import { useState } from 'preact/hooks';
import T from '../../content/standards-implementation.json';
import { useApi, fill } from './lib.js';
import UseData from './UseData.jsx';

const E = T.explorer, C = T.common;
export default function StandardsExplorer() {
  const init = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
  const [f, setF] = useState({ q: init.get('q') ?? '', evidence_type: '', adoption_status: '', recognition_kind: '', standard_scope: '', country: '', page: 1 });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, String(v)])).toString();
  const exportQs = new URLSearchParams(Object.entries(f).filter(([k, v]) => k !== 'page' && v !== '' && v != null).map(([k, v]) => [k, String(v)])).toString();
  const { data, error, loading } = useApi(`/v1/standards-implementation/records?${qs}`);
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
        {facet('evidence_type', E.filters.type)}{facet('adoption_status', E.filters.status)}{facet('recognition_kind', E.filters.recognition)}{facet('standard_scope', E.filters.scope)}{facet('country', E.filters.country)}
      </form>
      {error === 'offline' || (error && !loading) ? <p>{C.offline}</p> : !data ? <p aria-busy="true">…</p> : !data.total ? <p class="hb-empty" data-empty>{C.empty}</p> : (
        <>
          <p>{fill(E.count, { n: data.total })}</p>
          <div class="hb-table-wrap"><table class="hb-table hb-table--stack">
            <thead><tr><th>{E.columns.record}</th>{has('standard_reference') && <th>{E.columns.standard}</th>}<th>{E.columns.version}</th>{has('evidence_type') && <th>{E.columns.type}</th>}<th>{E.columns.status}</th>{has('adopting_body_name') && <th>{E.columns.body}</th>}<th>{E.columns.country}</th></tr></thead>
            <tbody>{data.items.map((r) => (
              <tr><th><a href={`/standards-implementation/record/?id=${r.id}`}>{r.title}</a></th>
                {has('standard_reference') && <td>{r.standard_reference}</td>}<td>{r.version_status === 'stated' ? r.standard_version : C.notStatedVersion}</td>
                {has('evidence_type') && <td>{r.evidence_type_label}</td>}<td>{r.adoption_status_label}</td>{has('adopting_body_name') && <td>{r.adopting_body_name}</td>}<td>{r.country_name}</td></tr>))}</tbody></table></div>
          <p><small>{C.standingNote}</small></p>
          {data.pages > 1 && <p><button type="button" disabled={data.page <= 1} onClick={() => set('page', data.page - 1)}>←</button> {data.page} / {data.pages} <button type="button" disabled={data.page >= data.pages} onClick={() => set('page', data.page + 1)}>→</button></p>}
        </>)}
      <UseData T={T} api="/v1/standards-implementation" base="/standards-implementation/" qs={exportQs} />
    </div>
  );
}
