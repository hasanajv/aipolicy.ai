// Intelligence Hub → Monthly run: the control centre of the monthly monitoring cycle.
// A run is one row in the database: country by country it queues source discovery and crawls, rechecks records through
// the verification engine and counts what changed. Buttons here only change that row or queue work; the worker advances
// the run every minute. Candidates the run finds wait under Verify: the run never publishes anything itself.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Dialog, Field, toast, errText, ago, fmtDateTime } from '../../ui.jsx';
import { num } from './common.jsx';

const RUN = { queued: ['info', 'Queued'], running: ['work', 'Running'], paused: ['off', 'Paused'], completed: ['ok', 'Completed'], partial: ['new', 'Partial'], failed: ['bad', 'Failed'], cancelled: ['off', 'Cancelled'] };
const CSTATE = { queued: ['info', 'Queued'], running: ['work', 'Running'], done: ['ok', 'Done'], failed: ['bad', 'Failed'] };
const STAGE = { discovery: 'finding sources', crawl: 'reading sources', verify: 'verifying records' };
const Pill = ({ map, v }) => { const m = map[v] ?? ['off', v ?? '—']; return <span class={`pill pill--${m[0]}`}>{m[1]}</span>; };
const Stat = ({ label, value, sub, warn }) => <div class="card card__pad stat"><span>{label}</span><strong class={warn ? 'is-red' : ''}>{typeof value === 'number' ? num(value) : value ?? '—'}</strong>{sub && <small class="muted">{sub}</small>}</div>;
const usd = (n) => (n == null ? '—' : `$${Number(n).toFixed(2)}`);
const of = (a, b) => `${num(a ?? 0)} of ${num(b ?? 0)}`;

export default function Monthly({ me }) {
  const { data: d, loading, reload } = useLoad('/intel/monthly');
  const { data: countries } = useLoad('/intel/countries');
  const [busy, setBusy] = useState('');
  const [pick, setPick] = useState(null);       // { run, codes: [] } for "recheck selected countries"
  const [sched, setSched] = useState(null);     // settings being edited
  const [confirm, setConfirm] = useState(null); // { title, text, go }
  const admin = me.role === 'admin';
  if (loading && !d) return <div class="card"><Loading rows={8} /></div>;
  if (!d) return <div class="card"><Empty title="Could not load the monthly run" /></div>;

  const act = async (label, method, path, body, done) => {
    setBusy(label);
    const r = await api(method, path, body);
    setBusy('');
    if (!r.ok) return toast(r.data?.message || errText(r), 'bad');
    toast(typeof done === 'function' ? done(r.data) : done);
    reload();
    return r;
  };
  const run = d.current ?? d.last_successful ?? d.runs[0] ?? null;
  const live = d.current;
  const t = run?.stats?.totals ?? {}, cov = run?.stats?.coverage?.internal, ai = run?.stats?.ai;
  const s = d.settings;
  const start = () => setConfirm({ title: `Start the monthly run for ${d.start_now_period}?`, text: `It covers every jurisdiction in scope: for each one it queues source discovery and crawls, then rechecks its records. There is one run per month; if ${d.start_now_period} already has one, that run is shown instead. Nothing is published by the run.`,
    go: () => act('start', 'POST', '/intel/monthly/start', {}, (x) => (x.created ? 'Monthly run started — the worker advances it every minute' : `A run for ${x.run.period} already exists`)) });
  const saveSched = async () => { const r = await act('sched', 'PUT', '/intel/monthly/settings', { enabled: sched.enabled, day: Number(sched.day), hour: Number(sched.hour) }, 'Schedule saved'); if (r) setSched(null); };
  const workerSeen = d.worker.last_tick && Date.now() - new Date(d.worker.last_tick).getTime() < 5 * 60_000;

  return (
    <div class="stack">
      <PageHeader title="Monthly run" sub="Once a month the Hub goes through every jurisdiction: finds and reads its sources, rechecks its records against their sources, and records what changed. Candidates wait for verification; the run publishes nothing itself."
        actions={<><Button onClick={reload}><Icon name="refresh" size={15} />Refresh</Button>{!live && <Button variant="primary" loading={busy === 'start'} onClick={start}>Start now</Button>}</>} />

      {!workerSeen && <div class="notice notice--warn" role="status"><Icon name="alert" size={18} /><span><strong>The worker has not reported in the last five minutes.</strong> The schedule and every run are advanced by the worker service (not by a system cron). {d.worker.last_tick ? `It last ran ${ago(d.worker.last_tick)}.` : 'It has never run against this database.'} Until it runs, nothing starts and nothing moves.</span></div>}
      {d.worker.job_paused && <div class="notice notice--warn" role="status"><Icon name="alert" size={18} /><span><strong>The monthly job is paused</strong> under AI &amp; automation. It will not start or advance a run until it is resumed there.</span></div>}

      <div class="grid grid--4">
        <Stat label="Next scheduled run" value={d.next_scheduled ? fmtDateTime(d.next_scheduled) : 'Switched off'} sub={d.next_scheduled ? `for ${d.next_period} · day ${s.day}, ${String(s.hour).padStart(2, '0')}:00 UTC` : 'Start runs by hand, or switch the schedule on'} />
        <Stat label="Last successful run" value={d.last_successful ? d.last_successful.period : 'None yet'} sub={d.last_successful ? `${RUN[d.last_successful.status]?.[1]} · finished ${ago(d.last_successful.finished_at)}` : 'No monthly run has finished'} />
        <Stat label="Awaiting review" value={d.awaiting_review} sub="candidates under Verify, all runs" />
        <Stat label="Published records" value={d.published_records} sub="in the public database now" />
      </div>

      <section class="card"><div class="card__head"><h2>Schedule</h2><span class={`pill pill--${s.enabled ? 'ok' : 'off'}`}>{s.enabled ? 'On' : 'Off'}</span></div>
        <div class="card__pad stack" style="gap:10px">
          <p class="muted" style="margin:0; font-size:13.5px">On day {s.day} of each month at {String(s.hour).padStart(2, '0')}:00 UTC the run for the month before is started, once. If the worker is down at that moment it starts when the worker is back, for up to {s.catchupDays} days; after that, start it here.
            Up to {s.concurrency} jurisdictions are worked at a time. The automatic schedule has not yet been observed firing on the live server.</p>
          <div class="row">{admin ? <Button onClick={() => setSched({ ...s })}>Change schedule</Button> : <span class="muted" style="font-size:13px">Only admins can change the schedule.</span>}</div>
        </div></section>

      {!run ? <div class="card"><Empty icon="list" title="No monthly run yet" text="The first run starts on the scheduled day, or when you press Start now." /></div> : <>
        <section class="card"><div class="card__head"><h2>{live ? 'Current run' : 'Latest run'}: {run.period}</h2><Pill map={RUN} v={run.status} /></div>
          <div class="card__pad stack" style="gap:12px">
            <p class="muted" style="margin:0; font-size:13.5px">Started {fmtDateTime(run.started_at)} by {run.requested_by}{run.finished_at ? ` · finished ${fmtDateTime(run.finished_at)}` : ''}.
              {' '}Scope: {run.scope?.countries === 'all' ? 'all jurisdictions' : (run.scope?.countries ?? []).join(', ')}.
              {' '}Jurisdictions: {num(run.summary.done)} done, {num(run.summary.running)} running, {num(run.summary.queued)} queued, {num(run.summary.failed)} failed, of {num(run.summary.total)}.</p>
            {run.error && <div class="notice notice--red"><Icon name="alert" size={18} /><span>{run.error}</span></div>}
            <div class="row">
              {run.status === 'running' && <Button loading={busy === 'pause'} onClick={() => act('pause', 'POST', `/intel/monthly/runs/${run.id}/pause`, undefined, 'Paused — queued jobs of this run wait')}>Pause</Button>}
              {run.status === 'paused' && <Button variant="primary" loading={busy === 'resume'} onClick={() => act('resume', 'POST', `/intel/monthly/runs/${run.id}/resume`, undefined, 'Running again')}>Resume</Button>}
              {['running', 'paused', 'queued'].includes(run.status) && <Button variant="ghost" onClick={() => setConfirm({ title: `Cancel the run for ${run.period}?`, text: 'Its queued jobs are cancelled. The run stays in the list as the record of this month; failed or selected countries can still be run again later.', danger: true,
                go: () => act('cancel', 'POST', `/intel/monthly/runs/${run.id}/cancel`, undefined, 'Run cancelled') })}>Cancel</Button>}
              {run.status !== 'paused' && run.summary.failed > 0 && <Button loading={busy === 'retry'} onClick={() => act('retry', 'POST', `/intel/monthly/runs/${run.id}/retry-failed`, undefined, (x) => (x.countries.length ? `${x.countries.length} failed jurisdiction${x.countries.length === 1 ? '' : 's'} queued again` : 'Nothing to retry'))}>Retry failed ({run.summary.failed})</Button>}
              {run.status !== 'paused' && <Button onClick={() => setPick({ run, codes: [] })}>Recheck selected countries</Button>}
              {!['running', 'paused', 'queued'].includes(run.status) && <>
                <Button loading={busy === 'report'} onClick={() => act('report', 'POST', `/intel/monthly/runs/${run.id}/generate/report`, undefined, 'Monthly report written to the archive')}>Generate report</Button>
                <Button loading={busy === 'excel'} onClick={() => act('excel', 'POST', `/intel/monthly/runs/${run.id}/generate/workbook`, undefined, (x) => `Excel and CSV files written (dataset version ${x.dataset_version})`)}>Generate Excel</Button>
                <a class="btn btn--ghost" href="#/hub/archive">Open the archive →</a></>}
            </div>
          </div></section>

        <div class="grid grid--4">
          <Stat label="Sources checked" value={t.sources_checked ?? 0} sub={`${num(t.sources_failed ?? 0)} failed · ${num(t.sources_inaccessible ?? 0)} closed to crawlers (robots.txt)`} warn={(t.sources_failed ?? 0) > 0} />
          <Stat label="New candidates" value={t.new_candidates ?? 0} sub={`${num(t.proposed_updates ?? 0)} proposed updates to records · awaiting verification`} />
          <Stat label="Verified developments" value={cov ? of(cov.verified, cov.denominator) : of(t.verified, t.verification_decisions)} sub={cov ? `records and candidates verified against a source · ${of(cov.not_yet_verified, cov.denominator)} not yet verified` : 'decisions made by this run that verified a record'} />
          <Stat label="Changes" value={(t.record_changes ?? 0) + (t.documents_changed ?? 0)} sub={`${num(t.status_changes ?? 0)} status changes · ${num(t.documents_changed ?? 0)} changed documents`} />
          <Stat label="Awaiting review" value={run.stats?.awaiting_review ?? d.awaiting_review} sub="candidates when the run finished" />
          <Stat label="Failed jobs" value={run.stats?.failed_jobs ?? 0} sub="queue jobs of this run" warn={(run.stats?.failed_jobs ?? 0) > 0} />
          <Stat label="AI cost" value={ai ? usd(ai.cost_usd) : '—'} sub={ai ? `${num(ai.calls)} calls${ai.unpriced_calls ? ` · ${num(ai.unpriced_calls)} without a price, not in the sum` : ''}` : 'counted when the run finishes'} />
          <Stat label="Published by the run" value={t.published_by_automatic_rule ?? 0} sub="only through the automatic rule, if an admin switched it on" />
        </div>

        {run.countries?.length > 0 && <section class="card"><div class="card__head"><h2>{live ? 'Progress by jurisdiction' : 'Jurisdictions that failed'}</h2></div>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Progress by jurisdiction">
            <table class="t"><thead><tr><th>Jurisdiction</th><th>State</th><th>Sources</th><th>New candidates</th><th>Changed</th><th>Verification</th><th>Notes</th></tr></thead>
              <tbody>{run.countries.map((c) => <tr>
                <td><strong>{c.code}</strong>{c.attempts > 1 && <div class="muted" style="font-size:12px">attempt {c.attempts}</div>}</td>
                <td><Pill map={CSTATE} v={c.state} />{c.state === 'running' && <div class="muted" style="font-size:12px">{STAGE[c.stage] ?? c.stage} · since {ago(c.started_at)}</div>}</td>
                <td>{c.counts?.sources_checked != null ? `${num(c.counts.sources_checked)} checked` : c.jobs?.crawl?.length ? `${c.jobs.crawl.length} queued` : '—'}{c.counts?.sources_failed > 0 && <div class="err-text" style="font-size:12px">{c.counts.sources_failed} failed</div>}</td>
                <td>{num(c.counts?.new_candidates)}</td>
                <td>{c.counts?.documents_changed != null ? `${num(c.counts.documents_changed)} documents · ${num(c.counts.status_changes)} status` : '—'}</td>
                <td style="font-size:12.5px; max-width:260px">{c.verification ?? '—'}{c.counts?.verification_decisions > 0 && <div class="muted">{of(c.counts.verified, c.counts.verification_decisions)} decisions verified</div>}</td>
                <td style="font-size:12.5px; max-width:320px">{c.error && <div class="err-text">{c.error}</div>}{(c.failed_sources ?? []).slice(0, 3).map((f) => <div class="muted">{f.name}: {f.error}</div>)}{(c.warnings ?? []).slice(0, 2).map((w) => <div class="muted">{w}</div>)}</td>
              </tr>)}</tbody></table>
          </div></section>}

        {run.log?.length > 0 && <section class="card"><div class="card__head"><h2>Run log</h2></div>
          <ol class="ih-log">{[...run.log].reverse().slice(0, 40).map((l) => <li class={`ih-log--${l.level}`}><time>{fmtDateTime(l.at)}</time><span class="tag">{l.level}</span><span>{l.message}</span></li>)}</ol></section>}
      </>}

      {d.runs.length > 0 && <section class="card"><div class="card__head"><h2>All monthly runs</h2></div>
        <div class="table-wrap" tabIndex={0} role="region" aria-label="All monthly runs">
          <table class="t"><thead><tr><th>Period</th><th>Status</th><th>Started</th><th>Finished</th><th>Jurisdictions</th><th>New candidates</th><th>Dataset version</th></tr></thead>
            <tbody>{d.runs.map((r) => <tr><td><strong>{r.period}</strong><div class="muted" style="font-size:12px">{r.requested_by}</div></td><td><Pill map={RUN} v={r.status} /></td><td class="muted">{fmtDateTime(r.started_at)}</td><td class="muted">{fmtDateTime(r.finished_at)}</td>
              <td>{num(r.summary.done)} done{r.summary.failed ? `, ${r.summary.failed} failed` : ''} of {num(r.summary.total)}</td><td>{num(r.stats?.totals?.new_candidates)}</td><td>{r.stats?.dataset_version ?? '—'}</td></tr>)}</tbody></table>
        </div></section>}

      <Dialog open={!!confirm} title={confirm?.title} onClose={() => setConfirm(null)}
        footer={<><Button onClick={() => setConfirm(null)}>Not now</Button><Button variant={confirm?.danger ? 'danger' : 'primary'} onClick={() => { const go = confirm.go; setConfirm(null); go(); }}>Confirm</Button></>}>
        <p style="margin:0">{confirm?.text}</p>
      </Dialog>

      <Dialog open={!!pick} title={`Recheck selected countries (${pick?.run.period})`} onClose={() => setPick(null)}
        footer={<><Button onClick={() => setPick(null)}>Cancel</Button><Button variant="primary" disabled={!pick?.codes.length} loading={busy === 'recheck'}
          onClick={async () => { const r = await act('recheck', 'POST', `/intel/monthly/runs/${pick.run.id}/recheck`, { countries: pick.codes }, (x) => `${x.countries.length} jurisdiction${x.countries.length === 1 ? '' : 's'} queued again`); if (r) setPick(null); }}>Recheck {pick?.codes.length || ''}</Button></>}>
        <p class="muted" style="margin-top:0; font-size:13.5px">The chosen jurisdictions go through the whole cycle again inside this run: source discovery, crawl, verification. Everything else in the run stays as it is.</p>
        <Field label="Countries" hint="Hold Ctrl or Cmd to choose several.">
          <select class="select" multiple size={12} onChange={(e) => setPick({ ...pick, codes: [...e.currentTarget.selectedOptions].map((o) => o.value) })}>
            {(countries?.items ?? []).map((x) => <option value={x.code} selected={pick?.codes.includes(x.code)}>{x.name} ({x.code})</option>)}</select></Field>
      </Dialog>

      <Dialog open={!!sched} title="Monthly run schedule" onClose={() => setSched(null)}
        footer={<><Button onClick={() => setSched(null)}>Cancel</Button><Button variant="primary" loading={busy === 'sched'} onClick={saveSched}>Save</Button></>}>
        {sched && <div class="stack" style="gap:12px">
          <label class="check"><input type="checkbox" checked={sched.enabled} onChange={(e) => setSched({ ...sched, enabled: e.currentTarget.checked })} /><span>Start the monthly run automatically</span></label>
          <Field label="Day of the month" hint="1 to 28."><input class="input" type="number" min="1" max="28" value={sched.day} onInput={(e) => setSched({ ...sched, day: e.currentTarget.value })} /></Field>
          <Field label="Hour (UTC)" hint="0 to 23."><input class="input" type="number" min="0" max="23" value={sched.hour} onInput={(e) => setSched({ ...sched, hour: e.currentTarget.value })} /></Field>
          <p class="muted" style="margin:0; font-size:13px">The schedule is run by the worker service. It is not a system cron: if the worker is not running, nothing starts.</p>
        </div>}
      </Dialog>
    </div>
  );
}
