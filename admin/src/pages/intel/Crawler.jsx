// Intelligence Hub → Crawler control centre: the job queue, what runs now, and controls to start, pause or retry work.
// Nothing runs inside the browser or the web server: buttons queue jobs; the worker picks them up within minutes.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Pager, toast, errText, ago, fmtDateTime } from '../../ui.jsx';
import { Pill, JOB, JOB_TYPE, Select, num, hashQuery } from './common.jsx';

const statLine = (s) => Object.entries(s || {}).filter(([, v]) => typeof v === 'number' && v > 0).map(([k, v]) => `${k.replace(/_/g, ' ')} ${v}`).join(' · ');

export default function Crawler({ me }) {
  const [f, setF] = useState({ status: hashQuery().get('status') ?? '', type: '', page: 1 });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v !== '' && v !== 1)).toString();
  const { data, loading, reload } = useLoad(`/intel/jobs${qs ? `?${qs}` : ''}`);
  const { data: c, reload: reloadC } = useLoad('/intel/crawler');
  const { data: countries } = useLoad('/intel/countries');
  const [country, setCountry] = useState('');
  const [busy, setBusy] = useState('');
  const admin = me.role === 'admin';
  const refresh = () => { reload(); reloadC(); };
  const queue = async (body, label) => {
    setBusy(label);
    const r = await api('POST', '/intel/jobs', body);
    setBusy('');
    if (!r.ok) return toast(r.data?.message || errText(r), 'bad');
    toast(r.data.queued ? `${r.data.queued} job${r.data.queued === 1 ? '' : 's'} queued — the worker starts them within a few minutes` : 'Already queued — nothing new added');
    refresh();
  };
  const act = async (id, action) => { const r = await api('POST', `/intel/jobs/${id}/${action}`); if (!r.ok) return toast(errText(r), 'bad'); toast({ cancel: 'Cancelled', pause: 'Paused', resume: 'Back in the queue', retry: 'Queued again' }[action]); refresh(); };
  const pause = async (paused) => { setBusy('pause'); const r = await api('POST', '/intel/crawler', { paused }); setBusy(''); if (!r.ok) return toast(errText(r), 'bad'); toast(paused ? 'Crawler paused' : 'Crawler running again'); refresh(); };
  const retryFailed = async () => { const r = await api('POST', '/intel/jobs/retry-failed'); if (!r.ok) return toast(errText(r), 'bad'); toast(`${r.data.retried} failed job${r.data.retried === 1 ? '' : 's'} queued again`); refresh(); };
  const set = (p) => setF({ ...f, page: 1, ...p });
  return (
    <div class="stack">
      <PageHeader title="Crawler" sub="Every crawl and every document the pipeline processes is a job in this queue. Jobs run in the background worker, retry on temporary errors, and never inside a web request."
        actions={<Button onClick={refresh}><Icon name="refresh" size={15} />Refresh</Button>} />
      <section class="card"><div class="card__head"><h2>Crawler status</h2>{c && <span class={`pill pill--${c.paused ? 'off' : 'ok'}`}>{c.paused ? 'Paused' : 'Running'}</span>}</div>
        <div class="card__pad stack" style="gap:12px">
          {c && <p class="muted" style="margin:0; font-size:13.5px">Queue now: {c.queue.length ? c.queue.map((x) => `${JOB_TYPE[x.type] ?? x.type} — ${x.status} ${x.n}`).join(' · ') : 'empty'}.
            Worker last ran {c.worker?.hub ? ago(c.worker.hub) : 'never (is the worker service running?)'}; scheduler {c.worker?.['hub-schedule'] ? ago(c.worker['hub-schedule']) : 'not yet'}.</p>}
          <div class="row">
            {admin ? (c?.paused ? <Button variant="primary" loading={busy === 'pause'} onClick={() => pause(false)}>Resume crawler</Button> : <Button loading={busy === 'pause'} onClick={() => pause(true)}>Pause crawler</Button>)
              : <span class="muted" style="font-size:13px">Only admins can pause or resume the whole crawler.</span>}
            <Button loading={busy === 'inc'} onClick={() => queue({ type: 'incremental' }, 'inc')}>Incremental update of all sources</Button>
            <Button loading={busy === 'full'} onClick={() => queue({ type: 'full_discovery' }, 'full')}>Full discovery (re-read everything)</Button>
            <Button loading={busy === 'recheck'} onClick={() => queue({ type: 'recheck' }, 'recheck')}>Re-check official pages of published records</Button>
            <Button onClick={() => queue({ type: 'coverage' }, 'cov')}>Coverage snapshot</Button>
            <Button variant="ghost" onClick={retryFailed}>Retry failed jobs (7 days)</Button>
          </div>
          <div class="row" style="align-items:flex-end">
            <label class="field" style="max-width:280px"><span>Crawl one country</span>
              <select class="select" value={country} onChange={(e) => setCountry(e.currentTarget.value)}><option value="">Choose a country…</option>{(countries?.items ?? []).map((x) => <option value={x.code}>{x.name} ({x.sources} sources)</option>)}</select></label>
            <Button disabled={!country} loading={busy === 'country'} onClick={() => queue({ type: 'crawl_country', country }, 'country')}>Crawl its sources</Button>
            <Button variant="ghost" disabled={!country} onClick={() => queue({ type: 'crawl_country', country, mode: 'full' }, 'country')}>Full crawl</Button>
          </div>
          <p class="muted" style="margin:0; font-size:12.5px">To crawl one source or an institution’s website, open it under Sources. Schedules (how often each source is read) and priorities are set per source. Incremental crawls skip unchanged pages (ETag, Last-Modified, same text); a full crawl reads everything again.</p>
        </div></section>
      <div class="toolbar" style="margin:0">
        <Select label="Status" value={f.status} onChange={(v) => set({ status: v })} options={JOB} />
        <Select label="Type" value={f.type} onChange={(v) => set({ type: v })} options={JOB_TYPE} />
      </div>
      <div class="card">
        {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="list" title="No jobs" text="Queued, running and finished jobs appear here." /> : <>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Jobs">
            <table class="t"><thead><tr><th>Job</th><th>What</th><th>Status</th><th>Started</th><th>Duration</th><th>Result</th><th><span class="sr">Actions</span></th></tr></thead>
              <tbody>{data.items.map((j) => <tr>
                <td><a href={`#/hub/jobs/${j.id}`}>#{j.id}</a><div class="muted" style="font-size:12px">{j.requested_by}</div></td>
                <td>{JOB_TYPE[j.type] ?? j.type}{j.mode === 'full' ? ' (full)' : ''}<div class="muted" style="font-size:12px; max-width:280px">{j.source ?? j.document ?? j.country ?? ''}{j.country && j.source ? ` · ${j.country}` : ''}</div></td>
                <td><Pill map={JOB} v={j.status} />{j.attempts > 1 && <div class="muted" style="font-size:12px">attempt {j.attempts}/{j.max_attempts}</div>}</td>
                <td class="muted">{j.started_at ? ago(j.started_at) : j.status === 'queued' ? `due ${ago(j.run_after)}` : '—'}</td>
                <td class="muted">{j.seconds != null ? `${j.seconds} s` : '—'}</td>
                <td style="font-size:12.5px; max-width:300px">{j.error ? <span class="err-text">{j.error}</span> : statLine(j.stats) || '—'}</td>
                <td><div class="row" style="gap:6px; flex-wrap:nowrap">
                  {['queued', 'running', 'paused'].includes(j.status) && <Button size="sm" variant="ghost" onClick={() => act(j.id, 'cancel')}>Cancel</Button>}
                  {j.status === 'queued' && <Button size="sm" variant="ghost" onClick={() => act(j.id, 'pause')}>Pause</Button>}
                  {j.status === 'paused' && <Button size="sm" onClick={() => act(j.id, 'resume')}>Resume</Button>}
                  {['failed', 'cancelled'].includes(j.status) && <Button size="sm" onClick={() => act(j.id, 'retry')}>Retry</Button>}
                </div></td>
              </tr>)}</tbody></table>
          </div>
          <Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={(p) => setF({ ...f, page: p })} />
        </>}
      </div>
    </div>
  );
}

export function JobDetail({ id }) {
  const { data, loading, reload } = useLoad(`/intel/jobs/${id}`);
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data) return <><PageHeader title="Job not found" /><div class="card"><Empty title="Check the address, or go back to the list." /></div></>;
  const j = data.job;
  return (
    <div class="stack">
      <PageHeader back={{ href: '#/hub/crawler', label: 'Crawler' }} title={`Job #${j.id}: ${JOB_TYPE[j.type] ?? j.type}`} sub={j.source ? `Source: ${j.source}` : j.document_id ? 'One document' : j.country ? `Country: ${j.country}` : null}
        actions={<Button onClick={reload}><Icon name="refresh" size={15} />Refresh</Button>} />
      <div class="grid grid--4">
        <div class="card card__pad stat"><span>Status</span><strong><Pill map={JOB} v={j.status} /></strong><small class="muted">attempt {j.attempts} of {j.max_attempts}</small></div>
        <div class="card card__pad stat"><span>Started</span><strong style="font-size:15px">{fmtDateTime(j.started_at)}</strong><small class="muted">queued {fmtDateTime(j.created_at)} by {j.requested_by}</small></div>
        <div class="card card__pad stat"><span>Finished</span><strong style="font-size:15px">{fmtDateTime(j.finished_at)}</strong><small class="muted">{j.mode} mode · priority {j.priority}</small></div>
      </div>
      {j.error && <div class="notice notice--red"><Icon name="alert" size={18} /><span>{j.error}</span></div>}
      <section class="card"><div class="card__head"><h2>Result</h2></div>
        {Object.keys(j.stats || {}).length ? <div class="table-wrap" tabIndex={0} role="region" aria-label="Job result"><table class="t t--mini"><tbody>{Object.entries(j.stats).map(([k, v]) => <tr><th scope="row" style="text-transform:none; letter-spacing:0">{k.replace(/_/g, ' ')}</th><td>{typeof v === 'object' ? JSON.stringify(v) : num(v)}</td></tr>)}</tbody></table></div>
          : <p class="card__pad muted" style="margin:0">No result yet.</p>}</section>
      <section class="card"><div class="card__head"><h2>Log</h2></div>
        {!data.logs.length ? <p class="card__pad muted" style="margin:0">Nothing logged yet.</p> :
          <ol class="ih-log">{data.logs.map((l) => <li class={`ih-log--${l.level}`}><time>{fmtDateTime(l.at)}</time><span class="tag">{l.level}</span><span>{l.message}</span></li>)}</ol>}</section>
      {j.document_id && <p><a href={`#/hub/documents/${j.document_id}`}>Open the document →</a></p>}
      {j.source_id && <p><a href={`#/hub/sources/${encodeURIComponent(j.source_id)}`}>Open the source →</a></p>}
    </div>
  );
}
