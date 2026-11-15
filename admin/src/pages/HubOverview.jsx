import { useState, useMemo } from 'preact/hooks';
import { useLoad, PageHeader, Loading, Empty, Search, Icon, ago, fmtDate } from '../ui.jsx';

// Intelligence Hub at a glance: how much of the world the country database covers, what waits for review,
// what changed recently, and every policy source the daily country pass reads.
const HEALTH = { ok: ['ok', 'Working'], unverified: ['work', 'Not yet checked'], failing: ['off', 'Failing'], off: ['off', 'Switched off'] };
const REGION = (r) => (r === 'Global' ? 'International' : r);

export default function HubOverview() {
  const { data, loading } = useLoad('/policy/overview');
  const [q, setQ] = useState('');
  const [health, setHealth] = useState('');
  const sources = useMemo(() => (data?.sources ?? []).filter((s) => (!health || s.health === health) && (!q || `${s.name} ${s.country || ''}`.toLowerCase().includes(q.toLowerCase()))), [data, q, health]);
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data) return <div class="card"><Empty title="Could not load the Intelligence Hub" /></div>;
  const c = data.coverage;
  const max = Math.max(1, ...data.byRegion.map((r) => r.countries));
  return <>
    <PageHeader title="Overview & sources" sub="Where the country database stands today, and every source the daily country pass reads." />
    <div class="grid grid--4" style="margin-bottom:16px">
      <div class="card card__pad stat"><span>Countries with entries</span><strong>{c.covered}<small class="muted" style="font-size:14px"> / {c.countries}</small></strong></div>
      <div class="card card__pad stat"><span>Published instruments</span><strong>{c.instruments}</strong><small class="muted">{c.in_force} in force · {c.binding} binding</small></div>
      <a class="card card__pad stat" href="#/policy"><span>Proposals to review</span><strong>{c.waiting}</strong><small class="muted">{c.waiting_official} need an official source</small></a>
      <a class="card card__pad stat" href="#/monitor"><span>Raw crawler finds</span><strong>{c.crawler_finds}</strong><small class="muted">not yet sorted</small></a>
    </div>
    <div class="split" style="margin-bottom:16px">
      <div class="card card__pad">
        <h2 class="nr-h">Coverage by region</h2>
        <ul class="nr-bars hub-cov">{data.byRegion.map((r) => <li><span>{REGION(r.region)}</span>
          <i style={`--w:${(r.countries / max) * 100}%`} class="hub-cov__all"><i style={`--w:${r.countries ? (r.covered / r.countries) * 100 : 0}%`} /></i>
          <b>{r.covered}/{r.countries}</b></li>)}</ul>
        <p class="muted" style="font-size:12.5px; margin:10px 0 0">Dark: countries with at least one published entry. Light: countries not yet covered. A country without entries is shown on the website as “not yet covered”, never as having no AI rules.</p>
      </div>
      <div class="card card__pad">
        <h2 class="nr-h">The daily country pass</h2>
        <dl class="kv">
          <div><dt>Last run</dt><dd>{data.lastRun ? `${ago(data.lastRun.started_at)}${data.lastRun.ok === false ? ' · failed' : ''}` : 'Not run yet'}</dd></div>
          <div><dt>Schedule</dt><dd>Every day at 02:15 UTC</dd></div>
          <div><dt>Policy sources</dt><dd>{data.sources.length} · {data.sources.filter((s) => s.health === 'ok').length} working</dd></div>
          <div><dt>Country searches</dt><dd>{data.searches.n} countries · {data.searches.ok} answered last time</dd></div>
          <div><dt>Instruments by stage</dt><dd>{data.byStage.map((s) => `${s.k} ${s.n}`).join(' · ') || '—'}</dd></div>
        </dl>
      </div>
    </div>
    <div class="card" style="margin-bottom:16px">
      <div class="card__head"><h2>Recent changes to the database</h2></div>
      {!data.recent.length ? <Empty icon="book" title="No changes yet" text="Approved proposals appear here." /> :
        <ol class="nr-order">{data.recent.map((e) => <li><span class="nr-order__n">{e.country}</span><div style="flex:1; min-width:0"><a href={`#/hub/${e.id}`}><strong>{e.title}</strong></a>
          <div class="muted" style="font-size:12.5px">{e.action === 'stage' ? `Moved to ${e.to_stage}` : e.action === 'created' ? 'Added' : e.action} · {e.actor} · {fmtDate(e.at)}</div></div></li>)}</ol>}
    </div>
    <div class="card card__pad stack">
      <h2 class="nr-h" style="margin:0">Policy sources ({data.sources.length})</h2>
      <p class="muted" style="margin:0; font-size:13.5px">Governments, regulators, parliaments, courts, multilateral and standards bodies, plus one world-press search per country. Add or switch off sources under AI Policy News → Sources or Settings → AI &amp; automation.</p>
      <div class="toolbar" style="margin:0">
        <Search value={q} onInput={setQ} placeholder="Source or country" />
        <div class="chips" role="group" aria-label="Status">{[['', 'All'], ...Object.entries(HEALTH).map(([k, v]) => [k, v[1]])].map(([v, l]) => <button type="button" class="chip" aria-pressed={health === v} onClick={() => setHealth(v)}>{l}</button>)}</div>
      </div>
      <div class="table-wrap" tabIndex={0} role="region" aria-label="Policy sources — scroll sideways for more">
        <table class="t"><thead><tr><th>Source</th><th>Kind</th><th>Where</th><th>Status</th><th>Items (7 days)</th></tr></thead>
          <tbody>{sources.map((s) => <tr>
            <td><a href={s.newsroom_url || s.homepage} target="_blank" rel="noopener noreferrer"><strong>{s.name}</strong></a></td>
            <td>{s.category}</td><td>{s.country || '—'} <span class="muted">{REGION(s.region)}</span></td>
            <td><span class={`pill pill--${HEALTH[s.health][0]}`}>{HEALTH[s.health][1]}</span>{s.last_error && <div class="muted" style="font-size:12px">{s.last_error.slice(0, 70)}</div>}</td>
            <td>{s.items_7d}</td>
          </tr>)}</tbody></table>
      </div>
    </div>
  </>;
}
