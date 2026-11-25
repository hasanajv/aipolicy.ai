// Sources & datasets → Source health (M6.4): per source and per dataset — last attempt, success rate over 30 days,
// consecutive failures, robots.txt / terms / licence state, the network circuit breaker, sources waiting for a key
// (e.g. SAM.gov) and why a source is not collected. Read live from the registry and its attempts (GET /source-health).
import { useState } from 'preact/hooks';
import { useLoad, PageHeader, Loading, Empty, Pager, Search, useDebounced, ago, hashQuery } from '../../ui.jsx';
import { Select, num } from '../intel/common.jsx';

const TONE = { failing: 'new', waiting_for_key: 'work', never: 'work', overdue: 'work', ok: 'ok', not_collected: 'off', manual: 'off', off: 'off' };
const pct = (r) => (r == null ? '—' : `${Math.round(r * 100)} %`);
const STATE = { refused: 'refused', refused_last_attempt: 'refused (last attempt)', recorded: 'recorded', not_recorded: 'not recorded' };

/** `dataset`: shown inside a database workspace, limited to that database from the start. */
export default function SourceHealth({ dataset, embedded } = {}) {
  const hq = hashQuery();
  const [f, setF] = useState({ q: '', dataset: dataset ?? hq.get('dataset') ?? '', health: hq.get('health') ?? '', access: '', key: hq.get('key') ?? '', sort: '', page: 1 });
  const q = useDebounced(f.q);
  const qs = new URLSearchParams(Object.entries({ ...f, q }).filter(([, v]) => v !== '' && v !== 1)).toString();
  const { data, loading } = useLoad(`/source-health${qs ? `?${qs}` : ''}`);
  const set = (p) => setF({ ...f, page: 1, ...p });
  const datasets = Object.fromEntries((data?.datasets ?? []).map((d) => [d.dataset, d.name]));
  return (
    <div class="stack">
      <PageHeader title={embedded ? "Sources of this database and their health" : "Source health"} sub={`Every registered source with its last attempt, its success rate over 30 days and why it is or is not collected. Read from the source registry ${data ? ago(data.generated_at) : ''}. Nothing is estimated.`} />
      {data && <div class="grid grid--4">
        {['failing', 'waiting_for_key', 'never', 'ok'].map((k) => <a class="card card__pad stat stat--link" href="#/source-health" onClick={(e) => { e.preventDefault(); set({ health: f.health === k ? '' : k }); }}>
          <span>{data.states[k]}</span><strong class={k === 'failing' && data.summary[k] ? 'is-red' : ''}>{num(data.summary[k])}</strong></a>)}
      </div>}
      {data && <p class="muted" style="margin:0; font-size:13px">Also: {num(data.summary.overdue)} overdue · {num(data.summary.not_collected)} not collected · {num(data.summary.manual)} read by a person · {num(data.summary.off)} switched off.
        {data.keys.length > 0 && <> Keys: {data.keys.map((k) => `${k.label} ${k.available ? 'available' : 'not stored yet'}`).join(' · ')}.</>}</p>}

      {data && <section class="card"><div class="card__head"><h2>By dataset</h2></div>
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Source health by dataset"><table class="t"><thead><tr><th>Dataset</th><th>Sources</th><th>Healthy</th><th>Failing</th><th>No success yet</th><th>Waiting for a key</th><th>Not collected</th><th>Attempts 30 d (success)</th><th>Last attempt</th><th>Last success</th><th>Breaker</th></tr></thead>
          <tbody>{data.datasets.map((d) => <tr>
            <td><a href={d.link} onClick={(e) => { e.preventDefault(); set({ dataset: d.dataset }); }}><strong>{d.name}</strong></a></td>
            <td>{num(d.sources)}</td><td>{num(d.ok)}</td><td class={d.failing ? 'err-text' : ''}>{num(d.failing)}</td><td>{num(d.never)}</td><td>{num(d.waiting_for_key)}</td><td>{num(d.not_collected)}</td>
            <td>{num(d.attempts_30d)} ({pct(d.success_rate_30d)})</td><td class="muted">{d.last_attempt_at ? ago(d.last_attempt_at) : '—'}</td><td class="muted">{d.last_success_at ? ago(d.last_success_at) : '—'}</td>
            <td>{d.breaker === 'tripped' ? <span class="pill pill--new">tripped</span> : d.breaker === 'closed' ? 'closed' : <span class="muted">per source</span>}</td>
          </tr>)}</tbody></table></div></section>}

      <div class="toolbar" style="margin:0">
        <Search value={f.q} onInput={(v) => set({ q: v })} placeholder="Name, ID, institution or address" />
        <Select label="Dataset" value={f.dataset} onChange={(v) => set({ dataset: v })} options={datasets} />
        <Select label="Health" value={f.health} onChange={(v) => set({ health: v })} options={data?.states ?? {}} />
        <Select label="Access" value={f.access} onChange={(v) => set({ access: v })} options={{ not_collected: 'Not collected (any reason)', public: 'Public', free_registration: 'Free registration or key' }} />
        <Select label="Key" value={f.key} onChange={(v) => set({ key: v })} options={{ waiting: 'Waiting for a key or account' }} />
        <Select label="Sort" value={f.sort} onChange={(v) => set({ sort: v })} all="Most urgent first" options={{ rate: 'Success rate (lowest first)', last_attempt: 'Last attempt', name: 'Name' }} />
      </div>

      <div class="card">
        {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="globe" title="No source matches" text="Change the filters." /> : <>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Sources by health">
            <table class="t"><thead><tr><th>Source</th><th>Health</th><th>Last attempt · success</th><th>30 days</th><th>Failures in a row</th><th>robots.txt · terms · licence</th><th>Breaker</th><th>Why not collected</th></tr></thead>
              <tbody>{data.items.map((x) => <tr>
                <td><a href={x.link}><strong>{x.name}</strong></a><div class="muted" style="font-size:12px">{x.id} · {x.country ?? 'no country'} · {x.datasets.map((d) => datasets[d] ?? d).join(', ')}</div></td>
                <td><span class={`pill pill--${TONE[x.health] ?? 'off'}`}>{x.health_label}</span>{x.last_error && <div class="err-text" style="font-size:12px" title={x.last_error}>{x.last_error.slice(0, 80)}</div>}</td>
                <td class="muted" style="font-size:13px">{x.last_attempt_at ? ago(x.last_attempt_at) : x.last_collection_at ? ago(x.last_collection_at) : 'never'} · {x.last_success_at ? ago(x.last_success_at) : 'never'}</td>
                <td style="font-size:13px">{x.attempts_30d ? `${x.ok_30d}/${x.attempts_30d} (${pct(x.success_rate_30d)})` : <span class="muted">no attempt</span>}{x.reliability != null && <div class="muted" style="font-size:12px">reliability {pct(x.reliability)}</div>}</td>
                <td class={x.consecutive_failures ? 'err-text' : ''}>{num(x.consecutive_failures)}</td>
                <td style="font-size:12.5px"><span title={x.robots.note ?? ''}>{STATE[x.robots.state]}</span> · <span title={x.terms.note ?? ''}>{STATE[x.terms.state]}</span> · {x.licence.licence ?? 'not recorded'}</td>
                <td style="font-size:12.5px" title={x.breaker.label}>{x.breaker.state === 'tripped' ? <span class="pill pill--new">tripped</span> : x.breaker.state === 'closed' ? 'closed' : <span class="muted">per source</span>}</td>
                <td style="font-size:12.5px; max-width:320px">{x.not_collected_reason ?? <span class="muted">—</span>}</td>
              </tr>)}</tbody></table>
          </div>
          <Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={(p) => setF({ ...f, page: p })} />
        </>}
      </div>
      {data && <p class="muted" style="font-size:12.5px; margin:0">Network circuit breaker: {data.network.rule} It applies to the Register refresh, the Incident Map link check and the Law & Standards verification; other collections run one queue job per source, and their failures count on the source itself.</p>}
    </div>
  );
}
