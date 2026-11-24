// Sources & datasets → Datasets: the dataset metadata registry (read-only). What GET /v1/datasets publishes for each
// dataset, plus the planned observatories, which are registered but never listed publicly and have no counts.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, fmtDateTime, toast, errText } from '../../ui.jsx';
import { num } from '../intel/common.jsx';

const STATUS = { in_development: ['work', 'In development'], planned: ['off', 'Planned'], retired: ['off', 'Retired'] };
const KIND = { database: 'Database', observatory: 'Observatory', registry_aggregate: 'Aggregates only', publication: 'Publication' };

export default function Datasets() {
  const { data, loading } = useLoad('/datasets');
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data) return <div class="card"><Empty title="The dataset registry could not be loaded" /></div>;
  const live = data.items.filter((d) => d.status !== 'planned'), planned = data.items.filter((d) => d.status === 'planned');
  return (
    <div class="stack">
      <PageHeader title="Datasets and snapshots" sub="Every dataset and observatory with the metadata the public API publishes (GET /v1/datasets). Record counts are read live from each dataset’s own tables. Planned observatories are registered here only: they are not listed publicly and have no counts." />
      <div class="grid grid--2">{live.map((d) => <Card d={d} />)}</div>
      <Snapshots />
      <section class="card"><div class="card__head"><h2>Planned observatories</h2><span class="muted">{planned.length}</span></div>
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Planned observatories"><table class="t"><thead><tr><th>No.</th><th>Observatory</th><th>Scope (internal note)</th><th>Rule</th></tr></thead>
          <tbody>{planned.map((d) => <tr><td>{d.number}</td><td><strong>{d.name}</strong><div class="muted" style="font-size:12px">{d.id} · not public</div></td><td style="font-size:13px">{d.description}</td><td class="muted" style="font-size:13px">{d.limitations.join(' ')}</td></tr>)}</tbody></table></div>
      </section>
    </div>
  );
}

function Card({ d }) {
  const [tone, label] = STATUS[d.status] ?? ['off', d.status];
  return (
    <section class="card card__pad stack" style="gap:8px">
      <div class="row" style="justify-content:space-between; gap:8px; flex-wrap:wrap"><h2 class="nr-h" style="margin:0">{d.number ? `${d.number}. ` : ''}{d.name}</h2>
        <span><span class={`pill pill--${tone}`}>{label}</span> <span class="pill pill--off">{KIND[d.kind] ?? d.kind}</span> <span class={`pill pill--${d.public ? 'ok' : 'off'}`}>{d.public ? 'Listed publicly' : 'Not listed publicly'}</span></span></div>
      {d.description && <p style="margin:0; font-size:14px">{d.description}</p>}
      <dl class="kv">
        <div><dt>Records now</dt><dd>{d.records ? Object.entries(d.records).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v == null ? 'not shown' : num(v)}`).join(' · ') : '—'}
          {d.records_withheld && <div class="muted" style="font-size:12px">Withheld until {d.records_withheld.threshold} reports qualify (publication threshold).</div>}</dd></div>
        <div><dt>Version · data as of</dt><dd>{d.version ?? '—'} · {d.data_as_of ? d.data_as_of.slice(0, 10) : '—'}</dd></div>
        <div><dt>Updates</dt><dd>{d.update.frequency ?? '—'}{d.update.next_update ? ` · next ${d.update.next_update.slice(0, 10)}` : ''}</dd></div>
        {d.coverage && <div><dt>Coverage</dt><dd>{d.coverage}</dd></div>}
        <div><dt>Licence</dt><dd>{d.licence ? <>{d.licence.url ? <a href={d.licence.url} target="_blank" rel="noopener license">{d.licence.name ?? d.licence.id}</a> : (d.licence.name ?? d.licence.id)} <code>{d.licence.id}</code>{d.licence.scope && <div class="muted" style="font-size:12px">{d.licence.scope}</div>}</> : <span class="muted">none recorded</span>}</dd></div>
        <div><dt>Citation</dt><dd>{d.citation?.text ?? <span class="muted">none yet</span>}</dd></div>
        <div><dt>Methodology</dt><dd>{d.methodology_url ?? '—'}</dd></div>
        <div><dt>Version comes from</dt><dd><code>{d.version_source ?? '—'}</code></dd></div>
      </dl>
      {d.limitations.length > 0 && <details><summary>Limitations ({d.limitations.length})</summary><ul style="margin:6px 0 0; padding-left:18px; font-size:13px">{d.limitations.map((l) => <li>{l}</li>)}</ul></details>}
    </section>
  );
}

// M8.5: versioned snapshots of the published records (docs/API.md §6). Permanent once taken; public at /v1/datasets/<id>/snapshots.
function Snapshots() {
  const { data, loading, reload } = useLoad('/datasets/snapshots');
  const [busy, setBusy] = useState('');
  const take = async (id) => {
    setBusy(id);
    const r = await api('POST', '/datasets/snapshots', { dataset: id });
    setBusy('');
    if (!r.ok) return toast(errText(r), 'error');
    toast(r.data.created ? `Snapshot ${r.data.snapshot.version} taken.` : 'Nothing changed since the latest snapshot: no new version.');
    reload();
  };
  return (
    <section class="card"><div class="card__head"><h2>Snapshots</h2><span class="muted">{data?.items?.length ?? 0}</span></div>
      <div class="card__pad stack" style="gap:8px">
        <p class="muted" style="margin:0">A snapshot records which published records a dataset held at one moment (identifier and latest public change of each), its counts, the date of the data and the version of its data dictionary, with a SHA-256 checksum of the manifest. It is public, permanent and cannot be changed. Taking one when nothing changed returns the latest.</p>
        {loading && !data ? <Loading rows={3} /> : !data ? <Empty title="Snapshots could not be loaded" /> : <>
          <div class="row" style="gap:6px; flex-wrap:wrap">{data.datasets.map((d) => <Button size="sm" loading={busy === d.id} onClick={() => take(d.id)}>Snapshot: {d.name}</Button>)}</div>
          {data.items.length > 0 && <div class="table-wrap" tabIndex={0} role="region" aria-label="Snapshots"><table class="t"><thead><tr><th>Dataset</th><th>Version</th><th>Taken</th><th>Counts</th><th>Checksum</th><th>By</th></tr></thead>
            <tbody>{data.items.map((s) => <tr><td>{s.dataset}</td><td><code>{s.version}</code></td><td class="muted">{fmtDateTime(s.created_at)}</td><td style="font-size:13px">{Object.entries(s.row_counts).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v ?? '—'}`).join(' · ')}</td><td><code style="font-size:11px">{s.checksum.slice(0, 23)}…</code></td><td class="muted">{s.created_by}</td></tr>)}</tbody></table></div>}
        </>}
      </div>
    </section>
  );
}
