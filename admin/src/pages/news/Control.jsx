// AIPolicy News → Live control centre: the newsroom's job queue as it runs. Buttons only queue background jobs;
// the worker runs them (crawls, assessment cycles, writing). Updates every 4 seconds while this tab is visible.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Dialog, toast, ago, fmtDateTime } from '../../ui.jsx';
import { Pill, JOB, JOB_TYPE, KIND, Select, num, dur, statLine, msg, usePoll } from './common.jsx';
import { DEMO } from 'backend';

export default function Control() {
  const [status, setStatus] = useState('');
  const { data, loading, reload } = useLoad(`/news/jobs${status ? `?status=${status}` : ''}`);
  usePoll(reload, 4000);
  const [busy, setBusy] = useState('');
  const [country, setCountry] = useState('');
  const [pick, setPick] = useState(false);
  const [open, setOpen] = useState(null);
  const run = async (body, label) => {
    setBusy(label);
    const r = await api('POST', '/news/jobs', body);
    setBusy('');
    if (!r.ok) return toast(msg(r), 'bad');
    const d = r.data;
    toast(DEMO ? 'Demo: nothing was crawled — the job list is sample data'
      : d.crawls != null ? `${d.crawls} crawl${d.crawls === 1 ? '' : 's'} queued${d.cycle ? ', then an assessment cycle' : ''} — the worker starts them within minutes`
      : d.cycle != null ? (d.cycle ? 'Assessment cycle queued' : 'A cycle is already queued') : d.discover != null ? (d.discover ? 'Source discovery queued' : 'Already queued')
      : d.status ? `Daily briefing: ${d.status}` : d.skipped ? `Daily briefing not made: ${d.skipped}` : 'Queued');
    reload();
  };
  const post = async (path, body, ok) => { const r = await api('POST', path, body); if (!r.ok) return toast(msg(r), 'bad'); toast(typeof ok === 'function' ? ok(r.data) : ok); reload(); };
  const counts = data?.counts ?? {};
  return (
    <div class="stack">
      <PageHeader title="Live control centre" sub="Every crawl, assessment cycle and article is a background job in this queue. Jobs retry on temporary errors, can be cancelled, and never run inside a web request."
        actions={<Button onClick={reload}><Icon name="refresh" size={15} />Refresh</Button>} />
      <section class="card"><div class="card__head"><h2>Newsroom</h2>{data && <span class={`pill pill--${data.paused ? 'off' : 'ok'}`}>{data.paused ? 'Paused' : 'Running'}</span>}</div>
        <div class="card__pad stack" style="gap:12px">
          <p class="muted" style="margin:0; font-size:13.5px">Last 24 hours: {['running', 'queued', 'succeeded', 'failed', 'cancelled'].map((k) => `${JOB[k][1].toLowerCase()} ${num(counts[k] ?? 0)}`).join(' · ')}. The worker checks for due sources every 10 minutes and runs an assessment cycle at most every 20 minutes.</p>
          <div class="row">
            <Button variant="primary" loading={busy === 'due'} onClick={() => run({ action: 'crawl_due' }, 'due')}>Incremental update (sources that are due)</Button>
            <Button loading={busy === 'all'} onClick={() => run({ action: 'crawl_all' }, 'all')}>Crawl all sources now</Button>
            <Button onClick={() => setPick(true)}>Crawl selected sources…</Button>
            <Button loading={busy === 'cycle'} onClick={() => run({ action: 'cycle' }, 'cycle')}>Run assessment and selection</Button>
            <Button loading={busy === 'disc'} onClick={() => run({ action: 'discover' }, 'disc')}>Discover new sources</Button>
            <Button loading={busy === 'brief'} onClick={() => run({ action: 'daily_briefing' }, 'brief')}>Make today’s Daily Briefing</Button>
          </div>
          <div class="row" style="align-items:flex-end">
            <label class="field" style="max-width:220px"><span>Crawl one country</span><input class="input" value={country} maxLength={3} placeholder="e.g. DE, EU, INT" onInput={(e) => setCountry(e.currentTarget.value.toUpperCase())} /></label>
            <Button disabled={!/^([A-Z]{2}|EU|INT)$/.test(country)} loading={busy === 'country'} onClick={() => run({ action: 'crawl_country', country }, 'country')}>Crawl its sources</Button>
            <span style="flex:1" />
            {data?.paused ? <Button variant="primary" onClick={() => post('/news/crawler', { paused: false }, 'Newsroom running again')}>Resume</Button>
              : <Button onClick={() => post('/news/crawler', { paused: true }, 'Newsroom paused: queued jobs wait')}>Pause</Button>}
            <Button variant="ghost" onClick={() => post('/news/jobs/stop', {}, (d) => `${d.cancelled} queued job${d.cancelled === 1 ? '' : 's'} cancelled`)}>Stop queued jobs</Button>
            <Button variant="ghost" onClick={() => post('/news/jobs/retry-failed', {}, (d) => `${d.restarted} failed job${d.restarted === 1 ? '' : 's'} queued again`)}>Restart failed (7 days)</Button>
          </div>
        </div></section>
      <div class="toolbar" style="margin:0"><Select label="Status" value={status} onChange={setStatus} options={JOB} /></div>
      <div class="card">
        {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="list" title="No jobs" text="Queued, running and finished jobs appear here." /> :
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Newsroom jobs">
            <table class="t"><thead><tr><th>Job</th><th>What</th><th>Country</th><th>Method</th><th>Status</th><th>Started</th><th>Duration</th><th>Result</th><th><span class="sr">Actions</span></th></tr></thead>
              <tbody>{data.items.map((j) => <tr class={j.status === 'running' ? 'nw-running' : ''}>
                <td><button type="button" class="linkbtn" onClick={() => setOpen(j.id)}>#{j.id}</button><div class="muted" style="font-size:12px">{j.requested_by}</div></td>
                <td>{JOB_TYPE[j.type] ?? j.type}<div class="muted" style="font-size:12px; max-width:280px">{j.source?.name ?? j.story?.headline ?? ''}</div></td>
                <td class="muted">{j.source?.country ?? '—'}</td>
                <td class="muted" style="font-size:12.5px">{j.source ? KIND[j.source.method] ?? j.source.method : '—'}</td>
                <td><Pill map={JOB} v={j.status} />{j.attempts > 1 && <div class="muted" style="font-size:12px">attempt {j.attempts}/{j.max_attempts}</div>}</td>
                <td class="muted" title={fmtDateTime(j.started_at)}>{j.started_at ? ago(j.started_at) : j.status === 'queued' ? `due ${ago(j.run_after)}` : '—'}</td>
                <td class="muted">{dur(j.duration_ms)}</td>
                <td style="font-size:12.5px; max-width:320px">{j.error ? <span class="err-text">{j.error}</span> : statLine(j.stats) || j.last_log || '—'}</td>
                <td>{['queued', 'running'].includes(j.status) && <Button size="sm" variant="ghost" onClick={() => post(`/news/jobs/${j.id}/cancel`, {}, 'Cancelled')}>Cancel</Button>}</td>
              </tr>)}</tbody></table>
          </div>}
      </div>
      <JobLog id={open} onClose={() => setOpen(null)} />
      <PickSources open={pick} onClose={() => setPick(false)} onRun={(ids) => { setPick(false); run({ action: 'crawl_sources', source_ids: ids }, 'pick'); }} />
    </div>
  );
}

function JobLog({ id, onClose }) {
  const { data } = useLoad(id ? `/news/jobs/${id}` : null);
  return <Dialog open={!!id} wide title={`Job #${id}`} onClose={onClose}>
    {!data ? <Loading rows={3} /> : <div class="stack" style="gap:10px">
      <p class="muted" style="margin:0; font-size:13px">{JOB_TYPE[data.job.type] ?? data.job.type} · {JOB[data.job.status]?.[1] ?? data.job.status} · created {fmtDateTime(data.job.created_at)}{data.job.error ? ` · ${data.job.error}` : ''}</p>
      {!data.logs.length ? <p class="muted" style="margin:0">No log lines yet.</p> :
        <ul class="ih-log">{data.logs.map((l) => <li class={l.level === 'error' ? 'ih-log--error' : ''}><time>{fmtDateTime(l.at)}</time><span>{l.level}</span><span style="overflow-wrap:anywhere">{l.message}</span></li>)}</ul>}
    </div>}
  </Dialog>;
}

function PickSources({ open, onClose, onRun }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState([]);
  const { data } = useLoad(open ? `/news/sources${q ? `?q=${encodeURIComponent(q)}` : ''}` : null);
  const toggle = (id) => setSel(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]);
  return <Dialog open={open} wide title="Crawl selected sources" onClose={onClose}
    footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!sel.length} onClick={() => onRun(sel)}>Queue {sel.length || ''} crawl{sel.length === 1 ? '' : 's'}</Button></>}>
    <input class="input" type="search" placeholder="Search sources" value={q} onInput={(e) => setQ(e.currentTarget.value)} aria-label="Search sources" />
    <div style="max-height:360px; overflow:auto; margin-top:10px">
      {(data?.items ?? []).map((s) => <label class="row" style="padding:6px 0; border-bottom:1px solid var(--rule-2)"><input type="checkbox" checked={sel.includes(s.id)} onChange={() => toggle(s.id)} />{s.name}<span class="muted" style="font-size:12px">{s.country ?? ''} · {KIND[s.kind] ?? s.kind}</span></label>)}
    </div>
  </Dialog>;
}
