// AI Impact Assessment Registry — explorer (listed, owner 18 Nov 2026, evening). Reads /v1/impact-assessments/records (published only):
// search, filters (kind, legal framework, completion, availability, country), facets with counts, pagination. Every row
// shows its completion and availability in words; a row not stated as completed carries "not stated as completed".
import { useState } from 'preact/hooks';
import T from '../../content/impact-assessments.json';
import { useApi, fill } from './lib.js';
import UseData from './UseData.jsx';

const E = T.explorer, C = T.common;
export default function ImpactAssessmentExplorer() {
  const init = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
  const [f, setF] = useState({ q: init.get('q') ?? '', assessment_type: '', legal_framework: '', completion_status: '', document_availability: '', country: '', page: 1 });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, String(v)])).toString();
  const exportQs = new URLSearchParams(Object.entries(f).filter(([k, v]) => k !== 'page' && v !== '' && v != null).map(([k, v]) => [k, String(v)])).toString();
  const { data, error, loading } = useApi(`/v1/impact-assessments/records?${qs}`);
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
        {facet('assessment_type', E.filters.type)}{facet('legal_framework', E.filters.framework)}{facet('completion_status', E.filters.completion)}{facet('document_availability', E.filters.availability)}{facet('country', E.filters.country)}
      </form>
      {error === 'offline' || (error && !loading) ? <p>{C.offline}</p> : !data ? <p aria-busy="true">…</p> : !data.total ? <p class="hb-empty" data-empty>{C.empty}</p> : (
        <>
          <p>{fill(E.count, { n: data.total })}</p>
          <div class="hb-table-wrap"><table class="hb-table hb-table--stack">
            <thead><tr><th>{E.columns.assessment}</th>{has('assessment_type') && <th>{E.columns.type}</th>}{has('authority_name') && <th>{E.columns.organisation}</th>}<th>{E.columns.completion}</th>{has('document_availability') && <th>{E.columns.availability}</th>}<th>{E.columns.country}</th><th>{E.columns.date}</th></tr></thead>
            <tbody>{data.items.map((r) => (
              <tr><th><a href={`/impact-assessments/record/?id=${r.id}`}>{r.title}</a></th>
                {has('assessment_type') && <td>{r.assessment_type_label}</td>}{has('authority_name') && <td>{r.authority_name}</td>}
                <td>{r.completion_status_label}{r.completion_status !== 'completed' && <div><small>{C.notCompletedNote}</small></div>}</td>
                {has('document_availability') && <td>{r.document_availability_label}</td>}<td>{r.country_name}</td><td>{r.date ?? '—'}</td></tr>))}</tbody></table></div>
          {data.pages > 1 && <p><button type="button" disabled={data.page <= 1} onClick={() => set('page', data.page - 1)}>←</button> {data.page} / {data.pages} <button type="button" disabled={data.page >= data.pages} onClick={() => set('page', data.page + 1)}>→</button></p>}
        </>)}
      <UseData T={T} api="/v1/impact-assessments" base="/impact-assessments/" qs={exportQs} />
    </div>
  );
}
