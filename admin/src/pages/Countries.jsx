import { useState, useMemo } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Search, Icon, fmtDate, ago, toast, errText } from '../ui.jsx';

// The country database: every UN member state plus Taiwan, Palestine, the Holy See, the EU and international bodies.
// Coverage is shown honestly: a country with no instruments yet is "not yet covered", never "no AI policy".
const REGIONS = ['Africa', 'Americas', 'Asia', 'Europe', 'Oceania', 'Global'];

export default function Countries() {
  const { data, loading } = useLoad('/policy/countries');
  const [q, setQ] = useState('');
  const [region, setRegion] = useState('');
  const [only, setOnly] = useState('');
  const rows = useMemo(() => (data?.items ?? []).filter((c) => (!region || c.region === region) && (!q || c.name.toLowerCase().includes(q.toLowerCase()) || c.code === q.toUpperCase())
    && (only !== 'covered' || c.published) && (only !== 'gaps' || !c.published) && (only !== 'pending' || c.pending)), [data, q, region, only]);
  const t = data?.items ?? [];
  const covered = t.filter((c) => c.published).length;
  return <>
    <PageHeader title="Country database" sub="Every country’s AI laws, strategies, guidance and enforcement, kept current by the daily country pass and your approvals." />
    <div class="grid grid--4" style="margin-bottom:16px">
      <div class="card card__pad stat"><span>Countries and blocs</span><strong>{t.length}</strong></div>
      <div class="card card__pad stat"><span>With published instruments</span><strong>{covered}</strong></div>
      <div class="card card__pad stat"><span>Instruments published</span><strong>{t.reduce((a, c) => a + c.published, 0)}</strong></div>
      <div class="card card__pad stat"><span>Proposals waiting</span><strong>{t.reduce((a, c) => a + c.pending, 0)}</strong></div>
    </div>
    <div class="toolbar">
      <Search value={q} onInput={setQ} placeholder="Country or code" />
      <select class="select" style="width:auto" aria-label="Region" value={region} onChange={(e) => setRegion(e.currentTarget.value)}><option value="">All regions</option>{REGIONS.map((r) => <option>{r}</option>)}</select>
      <div class="chips" role="group" aria-label="Show">{[['', 'All'], ['covered', 'Covered'], ['gaps', 'Not yet covered'], ['pending', 'Waiting for review']].map(([v, l]) => <button type="button" class="chip" aria-pressed={only === v} onClick={() => setOnly(v)}>{l}</button>)}</div>
    </div>
    <div class="card">
      {loading && !data ? <Loading /> : !rows.length ? <Empty icon="globe" title="No countries match" /> :
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Countries — scroll sideways for more">
          <table class="t">
            <thead><tr><th>Country</th><th>Region</th><th>Published</th><th>In force</th><th>Waiting</th><th>Sources</th><th>Last change</th></tr></thead>
            <tbody>{rows.map((c) => <tr>
              <td><a href={`#/countries/${c.code}`}><strong>{c.name}</strong></a> <span class="muted">{c.code}</span></td>
              <td>{c.region}</td>
              <td>{c.published || <span class="muted">Not yet covered</span>}</td>
              <td>{c.in_force || '—'}</td>
              <td>{c.pending ? <a class="pill pill--new" href={`#/policy`}>{c.pending}</a> : '—'}</td>
              <td>{c.sources || <span class="muted">Discovery search</span>}</td>
              <td>{c.last_update ? ago(c.last_update) : '—'}</td>
            </tr>)}</tbody>
          </table>
        </div>}
    </div>
  </>;
}

export function Country({ code }) {
  const { data, loading, reload } = useLoad(`/policy/countries/${code}`);
  const [busy, setBusy] = useState(false);
  const check = async () => {
    setBusy(true);
    const r = await api('POST', '/policy/run', { country: code });
    setBusy(false);
    if (!r.ok) return toast(errText(r), 'bad');
    toast(r.data.proposals ? `${r.data.proposals} new proposal${r.data.proposals === 1 ? '' : 's'} on the Policy desk` : r.data.waiting ? 'No AI provider configured; items are waiting' : 'Nothing new found');
    reload();
  };
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data) return <div class="card"><Empty title="Country not found" /></div>;
  const { country, documents, sources } = data;
  return <>
    <PageHeader back={{ href: '#/countries', label: 'Country database' }} title={country.name} sub={`${country.region}${country.subregion ? ' · ' + country.subregion : ''}`}
      actions={<Button loading={busy} onClick={check}><Icon name="refresh" size={16} />Check for updates now</Button>} />
    <div class="split">
      <div class="card">
        <div class="card__head"><h2>Instruments ({documents.length})</h2></div>
        {!documents.length ? <Empty icon="book" title="Not yet covered" text="Nothing approved for this country yet. Proposals appear on the Policy desk." /> :
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Instruments">
            <table class="t"><thead><tr><th>Instrument</th><th>Type</th><th>Stage</th><th>Next milestone</th><th>Verified</th></tr></thead>
              <tbody>{documents.map((d) => <tr>
                <td><a href={`#/hub/${d.id}`}><strong>{d.title}</strong></a>{!d.published && <> <span class="pill pill--off">Draft</span></>}{d.authority && <div class="muted" style="font-size:13px">{d.authority}</div>}</td>
                <td>{d.doc_type}{d.binding === true ? ' · binding' : d.binding === false ? ' · non-binding' : ''}</td>
                <td>{d.stage}</td>
                <td>{d.next_milestone ? <>{d.next_milestone}<div class="muted" style="font-size:13px">{d.next_milestone_on}</div></> : '—'}</td>
                <td>{d.last_verified_at ? ago(d.last_verified_at) : '—'}</td>
              </tr>)}</tbody></table>
          </div>}
      </div>
      <div class="card">
        <div class="card__head"><h2>Sources for this country</h2></div>
        <div class="card__pad">
          {!sources.length ? <p class="muted" style="margin:0">No dedicated source yet. The daily discovery search covers this country through world press (GDELT); add the government’s or regulator’s newsroom under <a href="#/automation">AI &amp; automation</a>.</p> :
            <ul style="padding-left:18px; margin:0">{sources.map((s) => <li style="margin-bottom:6px"><strong>{s.name}</strong> <span class="muted" style="font-size:13px">· {s.category} · {s.active ? (s.last_fetched_at ? `checked ${ago(s.last_fetched_at)}` : 'not yet checked') : 'off'}</span></li>)}</ul>}
        </div>
      </div>
    </div>
  </>;
}
