import { useState, useMemo } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Search, Icon, Dialog, Field, fmtDateTime, ago, toast, errText } from '../../ui.jsx';

// Automation control centre (M4.2, brief §14.4): every automated job in one list, with its last and next run, counts,
// errors, retries and AI cost; a page per job with its run history and logs; and the controls (admins only).
// Analysts and editors see the jobs of their own areas, read-only.
export const RUN_STATUS = {
  succeeded: ['ok', 'Finished'], running: ['work', 'Running'], queued: ['info', 'Queued'], waiting: ['info', 'Waiting for a person'], partial: ['work', 'Finished with errors'],
  failed: ['new', 'Failed'], interrupted: ['new', 'Stopped'], dead: ['new', 'Dead letter'], discarded: ['off', 'Discarded'], paused: ['off', 'Paused'], cancelled: ['off', 'Cancelled'], never: ['off', 'Not run yet'],
};
const SOURCE = { code: 'Set in the code', setting: 'A setting', queue: 'Queued by other jobs', manual: 'Started by hand' };
const KIND = { worker: 'Scheduled job', queue: 'Queue job type', manual: 'Started by hand' };
const TABLE = { job_runs: 'Worker run', intel_jobs: 'Queue job', intel_verification_runs: 'Verification run', algo_runs: 'Register refresh', im_runs: 'Incident Map check', newsletter_editions: 'Newsletter edition', experiment_ai_runs: 'Benchmark run' };
const n = (x) => (x == null ? '—' : Number(x).toLocaleString('en-GB'));
const usd = (x) => (x ? `$${Number(x).toFixed(Number(x) < 1 ? 4 : 2)}` : '$0');
const dur = (s) => (s == null ? '—' : s < 60 ? `${s} s` : s < 3600 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} h`);
export const RunPill = ({ s }) => <span class={`pill pill--${RUN_STATUS[s]?.[0] ?? 'off'}`}>{RUN_STATUS[s]?.[1] ?? s}</span>;
const jobHref = (j) => `#/jobs/${j.kind}/${encodeURIComponent(j.name)}`;
const runHref = (r) => `#/jobs/run/${r.source_table}/${encodeURIComponent(r.run_id)}`;

function Controls({ job, reload, compact }) {
  const [busy, setBusy] = useState('');
  const act = async (what, method, path, body, done) => {
    setBusy(what);
    const r = await api(method, path, body);
    setBusy('');
    if (!r.ok) return toast(r.data?.message || errText(r), 'bad');
    toast(done(r.data));
    reload();
  };
  const base = `/jobs/job/${job.kind}/${encodeURIComponent(job.name)}`;
  if (!job.controls.run && !job.controls.pause && !job.controls.retry) return null;
  return (
    <div class="row" style="gap:6px; flex-wrap:wrap">
      {job.controls.run && <Button size="sm" loading={busy === 'run'} onClick={() => act('run', 'POST', `${base}/run`, undefined, (d) => d.message)}>Run now</Button>}
      {job.controls.pause && <Button size="sm" variant="ghost" loading={busy === 'pause'} onClick={() => act('pause', 'PUT', `${base}/pause`, { paused: !job.paused }, () => (job.paused ? 'Resumed' : 'Paused: it will not start until resumed'))}>{job.paused ? 'Resume' : 'Pause'}</Button>}
      {!compact && job.controls.retry && <Button size="sm" variant="ghost" loading={busy === 'retry'} onClick={() => act('retry', 'POST', `${base}/retry-failed`, {}, (d) => d.message)}>Retry failed</Button>}
    </div>
  );
}

function JobsTable({ jobs, reload }) {
  return (
    <div class="table-wrap" tabIndex={0} role="region" aria-label="Automated jobs — scroll sideways for more">
      <table class="t"><thead><tr><th>Job</th><th>Dataset</th><th>Schedule</th><th>Last run</th><th>Duration</th><th>Processed</th><th>Created</th><th>Updated</th><th>Rejected</th><th>Errors</th><th>Retries</th><th>Cost (30 d)</th><th><span class="sr">Actions</span></th></tr></thead>
        <tbody>{jobs.map((j) => <tr>
          <td style="min-width:240px"><a href={jobHref(j)}><strong>{j.label}</strong></a>
            <div class="muted" style="font-size:12.5px"><code>{j.name}</code> · {KIND[j.kind]} · class {j.class}{j.paused && <> · <span class="pill pill--off">Paused</span></>}</div>
            {j.attention && <div style="font-size:12.5px; color:var(--red-dark)"><Icon name="alert" size={13} /> {j.attention_reason}</div>}</td>
          <td>{j.dataset_label}</td>
          <td style="min-width:200px; font-size:13px">{j.schedule}<div class="muted" style="font-size:12.5px">{j.paused ? 'Paused' : j.next_run ? `Next: ${fmtDateTime(j.next_run)}` : ''}</div></td>
          <td style="min-width:140px">{j.last ? <><RunPill s={j.last.status} /><div class="muted" style="font-size:12.5px">{ago(j.last.at)}</div></> : <RunPill s="never" />}
            {j.last_tick && j.last_tick.status !== 'succeeded' && <div class="muted" style="font-size:12.5px">worker: {RUN_STATUS[j.last_tick.status]?.[1] ?? j.last_tick.status}</div>}</td>
          <td>{dur(j.last?.duration_s)}</td>
          <td>{n(j.last?.processed)}</td><td>{n(j.last?.created)}</td><td>{n(j.last?.updated)}</td><td>{n(j.last?.rejected)}</td>
          <td>{j.last ? n(j.last.errors) : '—'}{j.dead > 0 && <div class="muted" style="font-size:12.5px">{j.dead} dead</div>}</td>
          <td>{j.last ? n(j.last.retries) : '—'}</td>
          <td>{usd(j.cost_30d_usd)}</td>
          <td><Controls job={j} reload={reload} compact /></td>
        </tr>)}</tbody></table>
    </div>
  );
}

function DeadLetter({ canControl }) {
  const { data, loading, reload } = useLoad('/jobs/dead-letter');
  const [discard, setDiscard] = useState(null);
  const [note, setNote] = useState('');
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data) return <div class="card"><Empty title="Could not load" /></div>;
  const retry = async (d) => { const r = await api('POST', `/jobs/queue/${d.id}/retry`); if (!r.ok) return toast(r.data?.message || errText(r), 'bad'); toast('Queued again'); reload(); };
  const doDiscard = async () => { const r = await api('POST', `/jobs/queue/${discard.id}/discard`, { note }); if (!r.ok) return toast(r.data?.message || errText(r), 'bad'); toast('Discarded'); setDiscard(null); setNote(''); reload(); };
  return <div class="card">
    <div class="card__head"><h2>Dead letter</h2></div>
    <p class="card__pad muted" style="margin:0">Queue jobs that failed after their last attempt, or with an error a retry cannot fix. Each keeps its last error until a person retries it or discards it with a note. {data.by_class.length > 0 && <>By kind of error: {data.by_class.map((c) => `${c.class.replace(/_/g, ' ')} ${c.n}`).join(' · ')}.</>}</p>
    {!data.items.length ? <Empty title="Nothing in the dead letter" text="Every queue job finished or is still being retried." /> :
      <div class="table-wrap" tabIndex={0} role="region" aria-label="Dead letter">
        <table class="t"><thead><tr><th>Job</th><th>Type</th><th>Last error</th><th>Attempts</th><th>Since</th>{canControl && <th><span class="sr">Actions</span></th>}</tr></thead>
          <tbody>{data.items.map((d) => <tr>
            <td><a href={`#/jobs/run/intel_jobs/${d.id}`}>#{d.id}</a><div class="muted" style="font-size:12.5px">{d.idempotency_key || d.source_id || d.document_id || ''}</div></td>
            <td><a href={`#/jobs/queue/${d.type}`}><code>{d.type}</code></a></td>
            <td style="max-width:420px">{d.error}<div class="muted" style="font-size:12.5px">{(d.last_error_class || 'bug').replace(/_/g, ' ')}</div></td>
            <td>{d.attempts} of {d.max_attempts}</td><td>{ago(d.dead_at)}</td>
            {canControl && <td><div class="row" style="gap:6px; flex-wrap:nowrap"><Button size="sm" onClick={() => retry(d)}>Retry</Button><Button size="sm" variant="ghost" onClick={() => setDiscard(d)}>Discard…</Button></div></td>}
          </tr>)}</tbody></table>
      </div>}
    <Dialog open={!!discard} title={`Discard job #${discard?.id ?? ''}`} onClose={() => setDiscard(null)}
      footer={<><Button variant="ghost" onClick={() => setDiscard(null)}>Cancel</Button><Button variant="primary" disabled={note.trim().length < 3} onClick={doDiscard}>Discard</Button></>}>
      <p class="muted" style="margin-top:0">The job leaves the dead letter and stays in the history with your note. The same work can be queued again later.</p>
      <Field label="Why is it discarded?"><textarea class="input" rows={3} value={note} onInput={(e) => setNote(e.currentTarget.value)} /></Field>
    </Dialog>
  </div>;
}

function Concurrency({ canControl }) {
  const { data, loading, reload } = useLoad('/jobs/concurrency');
  const [key, setKey] = useState(''), [max, setMax] = useState('2');
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data) return <div class="card"><Empty title="Could not load" /></div>;
  const save = async (k, m) => { const r = await api('PUT', '/jobs/concurrency', { key: k, max_running: m }); if (!r.ok) return toast(r.data?.message || errText(r), 'bad'); toast('Saved'); setKey(''); reload(); };
  return <div class="card">
    <div class="card__head"><h2>Limits per source or host</h2></div>
    <p class="card__pad muted" style="margin:0">{data.note}</p>
    {!data.items.length ? <Empty title="No source or host keys yet" text="Jobs that name a source or host appear here once they are queued." /> :
      <div class="table-wrap" tabIndex={0} role="region" aria-label="Concurrency limits">
        <table class="t"><thead><tr><th>Source or host</th><th>At once</th><th>Running</th><th>Queued</th><th>Dead</th>{canControl && <th><span class="sr">Actions</span></th>}</tr></thead>
          <tbody>{data.items.map((k) => <tr><td><code>{k.key}</code>{k.note && <div class="muted" style="font-size:12.5px">{k.note}</div>}</td><td>{k.max_running}{!k.configured && <span class="muted"> (default)</span>}</td><td>{k.running}</td><td>{k.queued}</td><td>{k.dead}</td>
            {canControl && <td>{k.configured && <Button size="sm" variant="ghost" onClick={() => save(k.key, null)}>Back to default</Button>}</td>}</tr>)}</tbody></table>
      </div>}
    {canControl && <div class="card__pad row" style="gap:10px; align-items:flex-end; flex-wrap:wrap">
      <label class="field" style="margin:0"><span>Key</span><input class="input" value={key} placeholder="host:example.org" onInput={(e) => setKey(e.currentTarget.value)} style="width:260px" /></label>
      <label class="field" style="margin:0"><span>Jobs at once</span><input class="input" type="number" min="1" max="50" value={max} onInput={(e) => setMax(e.currentTarget.value)} style="width:110px" /></label>
      <Button disabled={!key.trim()} onClick={() => save(key.trim(), Math.max(1, Math.min(50, Number(max) || 1)))}>Set limit</Button>
    </div>}
  </div>;
}

export default function Jobs() {
  const { data, loading, reload } = useLoad('/jobs');
  const [tab, setTab] = useState('jobs');
  const [q, setQ] = useState(''), [dataset, setDataset] = useState(''), [show, setShow] = useState(''), [kind, setKind] = useState('');
  const rows = useMemo(() => (data?.jobs ?? []).filter((j) => (!dataset || j.dataset_label === dataset) && (!kind || j.kind === kind)
    && (!show || (show === 'attention' ? j.attention : show === 'running' ? j.last?.status === 'running' || j.running > 0 || j.lock_until : show === 'paused' ? j.paused : true))
    && (!q || `${j.label} ${j.name}`.toLowerCase().includes(q.toLowerCase()))), [data, q, dataset, show, kind]);
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data) return <div class="card"><Empty title="Could not load" /></div>;
  const datasets = [...new Set(data.jobs.map((j) => j.dataset_label))].sort();
  const t = data.totals;
  return <>
    <PageHeader title="Jobs" sub="Every automated job in one place: what ran, when, with what result, and what runs next. No job fails silently: a failed run is counted on Home under “Needs you now”."
      actions={<Button onClick={reload}><Icon name="refresh" size={15} />Refresh</Button>} />
    {!data.can_control && <div class="notice" style="margin-bottom:14px"><Icon name="lock" size={18} /><span>You can see the jobs of your own areas. Starting, pausing and retrying jobs, and changing schedules, is for admins.</span></div>}
    <div class="grid grid--4" style="margin-bottom:14px">
      <button type="button" class="card card__pad stat" style="text-align:left" onClick={() => { setTab('jobs'); setShow(''); }}><span>Jobs</span><strong>{t.jobs}</strong></button>
      <button type="button" class="card card__pad stat" style="text-align:left" onClick={() => { setTab('jobs'); setShow('attention'); }}><span>Need attention</span><strong>{t.attention}</strong></button>
      <button type="button" class="card card__pad stat" style="text-align:left" onClick={() => setTab('dead')}><span>In the dead letter</span><strong>{t.dead_letter}</strong></button>
      <button type="button" class="card card__pad stat" style="text-align:left" onClick={() => { setTab('jobs'); setShow('paused'); }}><span>Paused</span><strong>{t.paused}</strong></button>
    </div>
    <div class="tabs" role="tablist">{[['jobs', 'Jobs'], ['dead', `Dead letter (${t.dead_letter})`], ['limits', 'Limits per source']].map(([id, l]) => <button type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{l}</button>)}</div>
    {tab === 'jobs' && <div class="card">
      <div class="toolbar card__pad">
        <Search value={q} onInput={setQ} placeholder="Job name" />
        <select class="select" style="width:auto" aria-label="Dataset" value={dataset} onChange={(e) => setDataset(e.currentTarget.value)}><option value="">All datasets</option>{datasets.map((d) => <option>{d}</option>)}</select>
        <select class="select" style="width:auto" aria-label="Kind of job" value={kind} onChange={(e) => setKind(e.currentTarget.value)}><option value="">All kinds</option>{Object.entries(KIND).map(([k, l]) => <option value={k}>{l}</option>)}</select>
        <div class="chips" role="group" aria-label="Show">{[['', 'All'], ['attention', 'Need attention'], ['running', 'Running'], ['paused', 'Paused']].map(([v, l]) => <button type="button" class="chip" aria-pressed={show === v} onClick={() => setShow(v)}>{l}</button>)}</div>
      </div>
      {!rows.length ? <Empty title="No job matches" /> : <JobsTable jobs={rows} reload={reload} />}
      <p class="card__pad muted" style="margin:0; font-size:13px">{data.note}</p>
    </div>}
    {tab === 'dead' && <DeadLetter canControl={data.can_control} />}
    {tab === 'limits' && <Concurrency canControl={data.can_control} />}
  </>;
}

function Schedule({ job, setting, reload }) {
  const [day, setDay] = useState(String(setting?.day ?? 1)), [hour, setHour] = useState(String(setting?.hour ?? 0)), [enabled, setEnabled] = useState(setting?.enabled ?? true);
  // aipolicy Monthly (kind 'newsletter'): drafted after each monthly update; optionally also on a day of the month.
  const [after, setAfter] = useState(setting?.afterMonthlyUpdate ?? true), [monthDay, setMonthDay] = useState(setting?.monthDay == null ? '' : String(setting.monthDay)), [at, setAt] = useState(setting?.prepareAt ?? '05:00');
  const save = async () => {
    const body = setting.kind === 'newsletter' ? { afterMonthlyUpdate: after, monthDay: monthDay === '' ? null : Number(monthDay), prepareAt: at } : { day: Number(day), hour: Number(hour), enabled };
    const r = await api('PUT', `/jobs/job/${job.kind}/${encodeURIComponent(job.name)}/schedule`, body);
    if (!r.ok) return toast(r.data?.message || errText(r), 'bad');
    toast('Schedule saved'); reload();
  };
  return <section class="card"><div class="card__head"><h2>Schedule</h2></div>
    <div class="card__pad stack">
      <p style="margin:0">{job.schedule}</p>
      <p class="muted" style="margin:0; font-size:13px">{job.paused ? 'Paused: it does not start until resumed.' : job.next_run ? `Next run: ${fmtDateTime(job.next_run)} (UTC times in the schedule).` : 'No next run is planned.'}</p>
      {job.schedule_note && <div class="notice"><Icon name="info" size={18} /><span>{job.schedule_note}</span></div>}
      {setting && <p class="muted" style="margin:0; font-size:13px">{setting.note}</p>}
      {setting && job.schedule_editable && (setting.kind === 'newsletter'
        ? <div class="row" style="gap:10px; align-items:flex-end; flex-wrap:wrap">
          <label class="row" style="gap:6px"><input type="checkbox" checked={after} onChange={(e) => setAfter(e.currentTarget.checked)} /> Draft after each monthly update</label>
          <label class="field" style="margin:0"><span>Also on day of the month (optional)</span><input class="input" type="number" min="1" max="28" value={monthDay} onInput={(e) => setMonthDay(e.currentTarget.value)} style="width:110px" /></label>
          <label class="field" style="margin:0"><span>Preparation time (UTC)</span><input class="input" type="time" value={at} onInput={(e) => setAt(e.currentTarget.value)} /></label>
          <Button onClick={save}>Save schedule</Button></div>
        : <div class="row" style="gap:10px; align-items:flex-end; flex-wrap:wrap">
          <label class="field" style="margin:0"><span>Day of the month</span><input class="input" type="number" min="1" max="28" value={day} onInput={(e) => setDay(e.currentTarget.value)} style="width:110px" /></label>
          <label class="field" style="margin:0"><span>Hour (UTC)</span><input class="input" type="number" min="0" max="23" value={hour} onInput={(e) => setHour(e.currentTarget.value)} style="width:110px" /></label>
          <label class="row" style="gap:6px"><input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.currentTarget.checked)} /> Runs every month</label>
          <Button onClick={save}>Save schedule</Button></div>)}
    </div></section>;
}

export function JobDetail({ kind, name }) {
  const [status, setStatus] = useState('');
  const { data, loading, reload } = useLoad(`/jobs/job/${kind}/${encodeURIComponent(name)}${status ? `?status=${status}` : ''}`);
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data) return <><PageHeader back={{ href: '#/jobs', label: 'Automation' }} title="Job not found" /><div class="card"><Empty title="This job does not exist, or it is not part of your role." /></div></>;
  const j = data.job, l = j.last;
  return <div class="stack">
    <PageHeader back={{ href: '#/jobs', label: 'Automation' }} title={j.label} sub={<><code>{j.name}</code> · {KIND[j.kind]} · {j.dataset_label} · automation class {j.class}</>}
      actions={<><Controls job={j} reload={reload} /><Button onClick={reload}><Icon name="refresh" size={15} />Refresh</Button></>} />
    {j.attention && <div class="notice notice--red"><Icon name="alert" size={18} /><span>{j.attention_reason}{l?.error ? `: ${l.error}` : ''}</span></div>}
    <div class="grid grid--4">
      <div class="card card__pad stat"><span>Last run</span><strong>{l ? <RunPill s={l.status} /> : <RunPill s="never" />}</strong><small class="muted">{l ? `${fmtDateTime(l.at)} · ${dur(l.duration_s)}` : ''}</small></div>
      <div class="card card__pad stat"><span>Next run</span><strong style="font-size:15px">{j.paused ? 'Paused' : j.next_run ? fmtDateTime(j.next_run) : '—'}</strong><small class="muted">{SOURCE[j.schedule_source]}</small></div>
      <div class="card card__pad stat"><span>Runs in 7 days</span><strong>{n(j.runs_7d)}</strong><small class="muted">{n(j.failed_7d)} failed{j.dead ? ` · ${j.dead} in the dead letter` : ''}</small></div>
      <div class="card card__pad stat"><span>AI cost, 30 days</span><strong>{usd(j.cost_30d_usd)}</strong><small class="muted">{j.lock_until ? `Running: lock until ${fmtDateTime(j.lock_until)}` : j.queued ? `${j.queued} queued` : 'Not running'}</small></div>
    </div>
    <Schedule job={j} setting={data.schedule_setting} reload={reload} />
    <section class="card"><div class="card__head"><h2>Run history</h2>
      <div class="chips" role="group" aria-label="Status">{[['', 'All'], ['failed', 'Failed'], ['partial', 'With errors'], ['running', 'Running']].map(([v, lab]) => <button type="button" class="chip" aria-pressed={status === v} onClick={() => setStatus(v)}>{lab}</button>)}</div></div>
      {!data.history.items.length ? <Empty title="No runs recorded" text={j.kind === 'queue' ? 'No job of this type has been queued yet.' : 'This job has not run on this server yet.'} /> :
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Run history">
          <table class="t"><thead><tr><th>Run</th><th>Status</th><th>Started</th><th>Duration</th><th>Processed</th><th>Created</th><th>Updated</th><th>Rejected</th><th>Errors</th><th>Retries</th><th>Cost</th><th>By</th></tr></thead>
            <tbody>{data.history.items.map((r) => <tr>
              <td><a href={runHref(r)}>{TABLE[r.source_table] ?? r.source_table}</a><div class="muted" style="font-size:12.5px">{r.period || `#${r.run_id.slice(0, 12)}`}</div></td>
              <td><RunPill s={r.status} />{r.error && <div class="muted" style="font-size:12.5px; max-width:320px">{r.error.slice(0, 140)}</div>}</td>
              <td>{fmtDateTime(r.started_at ?? r.at)}</td><td>{dur(r.duration_s)}</td>
              <td>{n(r.processed)}</td><td>{n(r.created)}</td><td>{n(r.updated)}</td><td>{n(r.rejected)}</td><td>{n(r.errors)}</td><td>{n(r.retries)}</td><td>{usd(r.cost_usd)}</td><td>{r.triggered_by || 'scheduler'}</td>
            </tr>)}</tbody></table>
        </div>}
    </section>
    {j.kind === 'queue' && data.dead_letter.length > 0 && <section class="card"><div class="card__head"><h2>In the dead letter ({data.dead_letter.length})</h2></div>
      <ul class="card__pad" style="margin:0; padding-left:34px">{data.dead_letter.map((d) => <li><a href={`#/jobs/run/intel_jobs/${d.id}`}>#{d.id}</a> · {d.error} <span class="muted">({(d.last_error_class || 'bug').replace(/_/g, ' ')}, {ago(d.dead_at)})</span></li>)}</ul></section>}
  </div>;
}

export function RunDetail({ table, id }) {
  const { data, loading, reload } = useLoad(`/jobs/runs/${table}/${encodeURIComponent(id)}`);
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data) return <><PageHeader back={{ href: '#/jobs', label: 'Automation' }} title="Run not found" /><div class="card"><Empty title="This run does not exist, or it is not part of your role." /></div></>;
  const r = data.run, d = data.detail || {};
  const figures = [['Processed', r.processed], ['Created', r.created], ['Updated', r.updated], ['Rejected', r.rejected], ['Errors', r.errors], ['Retries', r.retries]];
  return <div class="stack">
    <PageHeader back={{ href: `#/jobs/${data.job.kind}/${encodeURIComponent(data.job.name)}`, label: data.job.label }} title={`${TABLE[r.source_table] ?? r.source_table} ${r.period ? r.period : `#${r.run_id}`}`}
      sub={<><RunPill s={r.status} /> · started {fmtDateTime(r.started_at ?? r.at)} · {dur(r.duration_s)} · by {r.triggered_by || 'scheduler'} · cost {usd(r.cost_usd)}</>}
      actions={<Button onClick={reload}><Icon name="refresh" size={15} />Refresh</Button>} />
    {r.error && <div class={`notice ${['failed', 'dead', 'interrupted'].includes(r.status) ? 'notice--red' : 'notice--warn'}`}><Icon name="alert" size={18} /><span>{r.error}{d.last_error_class ? ` (${d.last_error_class.replace(/_/g, ' ')})` : ''}</span></div>}
    {d.discarded_at && <div class="notice"><Icon name="info" size={18} /><span>Discarded by {d.discarded_by} on {fmtDateTime(d.discarded_at)}: {d.discard_note}</span></div>}
    <div class="grid grid--4">{figures.map(([k, v]) => <div class="card card__pad stat"><span>{k}</span><strong>{n(v)}</strong></div>)}</div>
    {!!data.links.length && <section class="card"><div class="card__head"><h2>Affected records</h2></div>
      <ul class="card__pad" style="margin:0; padding-left:34px">{data.links.map((x) => <li><a href={x.href}>{x.label}</a></li>)}</ul></section>}
    {!!data.parts.length && <section class="card"><div class="card__head"><h2>Per source</h2></div>
      <div class="table-wrap" tabIndex={0} role="region" aria-label="Per source"><table class="t"><thead><tr><th>Source</th><th>Status</th><th>Figures</th><th>Error</th></tr></thead>
        <tbody>{data.parts.map((p) => <tr><td><code>{p.name}</code></td><td><RunPill s={p.status === 'ok' ? 'succeeded' : p.status} /></td><td style="font-size:13px">{Object.entries(p.figures || {}).filter(([, v]) => v != null).map(([k, v]) => `${k} ${n(v)}`).join(' · ')}</td><td style="font-size:13px">{p.error || ''}</td></tr>)}</tbody></table></div></section>}
    {r.source_table === 'intel_jobs' && <section class="card"><div class="card__head"><h2>Queue details</h2></div>
      <div class="table-wrap" tabIndex={0} role="region" aria-label="Queue details"><table class="t t--mini"><tbody>
        {[['Type', d.type], ['Queue', d.queue], ['Idempotency key', d.idempotency_key], ['Source or host limit key', d.concurrency_key], ['Attempts', `${d.attempts} of ${d.max_attempts}`], ['Next attempt', r.status === 'queued' ? fmtDateTime(d.run_after) : null],
          ['Lease until', fmtDateTime(d.locked_until)], ['Last heartbeat', fmtDateTime(d.heartbeat_at)], ['In the dead letter since', d.dead_at ? fmtDateTime(d.dead_at) : null], ['Payload', d.payload && Object.keys(d.payload).length ? JSON.stringify(d.payload) : null]]
          .filter(([, v]) => v != null && v !== '—').map(([k, v]) => <tr><th scope="row" style="text-transform:none; letter-spacing:0">{k}</th><td><code style="white-space:pre-wrap">{v}</code></td></tr>)}
      </tbody></table></div></section>}
    {d.stats && Object.keys(d.stats).length > 0 && <section class="card"><details class="card__pad"><summary>Recorded figures</summary><pre style="white-space:pre-wrap; font-size:12.5px; margin:10px 0 0">{JSON.stringify(d.stats, null, 1)}</pre></details></section>}
    <section class="card"><div class="card__head"><h2>Log</h2></div>
      {!data.logs.length ? <p class="card__pad muted" style="margin:0">Nothing logged for this run. The figures above are what the run recorded.</p> :
        <ol class="ih-log">{data.logs.map((x) => <li class={`ih-log--${x.level}`}><time>{fmtDateTime(x.at)}</time><span class="tag">{x.level}</span><span>{x.message}</span></li>)}</ol>}</section>
  </div>;
}
