// AI System Evaluation & Audit Observatory — explorer (listed, owner 18 Nov 2026, evening; migration 130). Reads /v1/evaluations/records (published
// only): search, filters (kind, category, kind of evaluator, independence, country), facets with counts, pagination. Every
// row shows the evaluator's independence in words ("self-reported by the developer", "independence not stated") and the
// test period; results are never shown side by side (incompatible metrics are never compared).
import { useState } from 'preact/hooks';
import T from '../../content/evaluations.json';
import { useApi, fill } from './lib.js';
import UseData from './UseData.jsx';

const E = T.explorer, C = T.common;
const period = (r) => (r.tested_status === 'stated' ? [r.tested_from, r.tested_to].filter(Boolean).join(' – ') : C.notStatedScope);
export default function EvaluationExplorer() {
  const init = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
  const [f, setF] = useState({ q: init.get('q') ?? '', evaluation_type: '', category: '', evaluator_kind: '', independence: '', country: '', page: 1 });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, String(v)])).toString();
  const exportQs = new URLSearchParams(Object.entries(f).filter(([k, v]) => k !== 'page' && v !== '' && v != null).map(([k, v]) => [k, String(v)])).toString();
  const { data, error, loading } = useApi(`/v1/evaluations/records?${qs}`);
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
        {facet('evaluation_type', E.filters.type)}{facet('category', E.filters.category)}{facet('evaluator_kind', E.filters.evaluator)}{facet('independence', E.filters.independence)}{facet('country', E.filters.country)}
      </form>
      {error === 'offline' || (error && !loading) ? <p>{C.offline}</p> : !data ? <p aria-busy="true">…</p> : !data.total ? <p class="hb-empty" data-empty>{C.empty}</p> : (
        <>
          <p>{fill(E.count, { n: data.total })}</p>
          <div class="hb-table-wrap"><table class="hb-table hb-table--stack">
            <thead><tr><th>{E.columns.evaluation}</th>{has('evaluation_type') && <th>{E.columns.type}</th>}{has('system_name') && <th>{E.columns.system}</th>}{has('evaluator_name') && <th>{E.columns.evaluator}</th>}<th>{E.columns.independence}</th><th>{E.columns.tested}</th><th>{E.columns.country}</th></tr></thead>
            <tbody>{data.items.map((r) => (
              <tr><th><a href={`/evaluations/record/?id=${r.id}`}>{r.title}</a></th>
                {has('evaluation_type') && <td>{r.evaluation_type_label}</td>}{has('system_name') && <td>{r.system_name}</td>}{has('evaluator_name') && <td>{r.evaluator_name}</td>}
                <td>{r.independence_label}{r.independence === 'self_reported_by_developer' && <div><small>{C.selfReportNote}</small></div>}</td>
                <td>{period(r)}</td><td>{r.country_name}</td></tr>))}</tbody></table></div>
          <p><small>{C.scopeNote}</small></p>
          {data.pages > 1 && <p><button type="button" disabled={data.page <= 1} onClick={() => set('page', data.page - 1)}>←</button> {data.page} / {data.pages} <button type="button" disabled={data.page >= data.pages} onClick={() => set('page', data.page + 1)}>→</button></p>}
        </>)}
      <UseData T={T} api="/v1/evaluations" base="/evaluations/" qs={exportQs} />
    </div>
  );
}
