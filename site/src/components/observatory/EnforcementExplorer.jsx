// AI Enforcement & Litigation Tracker — explorer (DRAFT page, unlisted). Reads /v1/enforcement/records (published only):
// search, filters (procedural status, finding, type, country), facets with counts, pagination. Every row shows its
// procedural status in words; an action that is not decided carries the note "not a finding of wrongdoing".
import { useState } from 'preact/hooks';
import T from '../../content/enforcement.json';
import { useApi, fill, NOT_FINAL } from './lib.js';
import { API_BASE } from '../../lib/api.js';

const E = T.explorer, C = T.common;
export default function EnforcementExplorer() {
  const init = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
  const [f, setF] = useState({ q: init.get('q') ?? '', procedural_status: '', finding: '', action_type: '', country: '', page: 1 });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, String(v)])).toString();
  const { data, error, loading } = useApi(`/v1/enforcement/records?${qs}`);
  const set = (k, v) => setF({ ...f, [k]: v, page: k === 'page' ? v : 1 });
  const facet = (name, label) => (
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
        {facet('procedural_status', E.filters.status)}{facet('finding', E.filters.finding)}{facet('action_type', E.filters.type)}{facet('country', E.filters.country)}
      </form>
      {error === 'offline' || (error && !loading) ? <p>{C.offline}</p> : !data ? <p aria-busy="true">…</p> : !data.total ? <p>{C.empty}</p> : (
        <>
          <p>{fill(E.count, { n: data.total })} · <a href={`${API_BASE}/v1/enforcement/export.csv`}>{E.download}</a></p>
          <div class="hb-table-wrap"><table class="hb-table hb-table--stack">
            <thead><tr><th>{E.columns.action}</th><th>{E.columns.status}</th><th>{E.columns.authority}</th><th>{E.columns.country}</th><th>{E.columns.date}</th></tr></thead>
            <tbody>{data.items.map((r) => (
              <tr><th><a href={`/enforcement/record/?id=${r.id}`}>{r.title}</a>{r.respondent_name && <div>{r.respondent_name}</div>}</th>
                <td>{r.procedural_status_label}{NOT_FINAL.includes(r.procedural_status) && <div><small>{C.notAFinding}</small></div>}{r.procedural_status === 'settled' && <div><small>{C.settledNote}</small></div>}</td>
                <td>{r.authority_name}</td><td>{r.country_name}</td><td>{r.date ?? '—'}</td></tr>))}</tbody></table></div>
          {data.pages > 1 && <p><button type="button" disabled={data.page <= 1} onClick={() => set('page', data.page - 1)}>←</button> {data.page} / {data.pages} <button type="button" disabled={data.page >= data.pages} onClick={() => set('page', data.page + 1)}>→</button></p>}
        </>)}
    </div>
  );
}
