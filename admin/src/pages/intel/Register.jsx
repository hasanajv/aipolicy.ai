// Intelligence Hub → Algorithm Register: status of the Hub's second database (algorithmic and AI systems that public
// bodies have declared in official registers) and its monthly refresh. The refresh downloads the official sources
// again and compares them with the database: no AI. "Run refresh now" only queues the work; the worker carries it out.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Dialog, toast, errText, ago, fmtDateTime } from '../../ui.jsx';
import { num } from './common.jsx';
import { RegisterSystems, RunChanges, RegisterCodingReview } from './RegisterAdmin.jsx';

const RUN = { queued: ['info', 'Queued'], running: ['work', 'Running'], completed: ['ok', 'Completed'], partial: ['new', 'Partial'], failed: ['bad', 'Failed'] };
const SRC = { ok: ['ok', 'Refreshed'], failed: ['bad', 'Failed'], carried_forward: ['off', 'Carried forward'], baseline: ['info', 'As imported'] };
const MODE = { automatic: ['ok', 'Automatic'], manual: ['off', 'Manual'] };
const TRIGGER = { scheduled: 'schedule', manual: 'admin panel', command_line: 'command line' };
const Pill = ({ map, v }) => { const m = map[v] ?? ['off', v ?? '—']; return <span class={`pill pill--${m[0]}`}>{m[1]}</span>; };
const Stat = ({ label, value, sub, warn }) => <div class="card card__pad stat"><span>{label}</span><strong class={warn ? 'is-red' : ''}>{typeof value === 'number' ? num(value) : value ?? '—'}</strong>{sub && <small class="muted">{sub}</small>}</div>;

export default function Register() {
  const { data: d, loading, reload } = useLoad('/intel/register');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [switchOff, setSwitchOff] = useState(null);   // the source whose automatic refresh is about to be switched off
  const [changesOf, setChangesOf] = useState(null);
  const [runLog, setRunLog] = useState(null);
  if (loading && !d) return <div class="card"><Loading rows={8} /></div>;
  if (!d) return <div class="card"><Empty title="Could not load the Algorithm Register" /></div>;
  if (!d.imported) return <div class="stack"><PageHeader title="Algorithm Register" sub="The Hub's second database: algorithmic and AI systems that public bodies have declared in official registers and inventories." />
    <div class="card"><Empty icon="list" title="Not imported on this server yet" text="Load the snapshot once with the first data load (deploy/first-data.sh), or run: npm run register:import-snapshot" /></div></div>;

  const c = d.counts, s = d.schedule, live = d.current, last = d.last_run;
  const workerSeen = d.worker.last_tick && Date.now() - new Date(d.worker.last_tick).getTime() < 5 * 60_000;
  const run = async () => {
    setBusy(true);
    const r = await api('POST', '/intel/register/refresh', {});
    setBusy(false); setConfirm(false);
    if (!r.ok) return toast(r.data?.message || errText(r), 'bad');
    toast(r.data.created ? 'Refresh queued — the worker starts it within a minute' : 'A refresh is already waiting or running');
    reload();
  };
  const shown = live ?? last;
  const toggleSource = async (x) => {
    const off = x.refresh_enabled !== false;
    setBusy(true);
    const r = await api('PUT', `/intel/register/sources/${x.id}`, { refresh_enabled: !off });
    setBusy(false);
    if (!r.ok) return toast(`Nothing was changed. ${r.data?.message || errText(r)}`, 'bad');
    toast(off ? `Automatic refresh switched off for “${x.name}”. Its entries stay public and are carried forward.` : `Automatic refresh switched on for “${x.name}”. The next monthly refresh downloads it again.`);
    reload();
  };
  const openLog = async (id) => { const r = await api('GET', `/intel/register/runs/${id}`); if (r.ok) setRunLog(r.data); else toast(errText(r), 'bad'); };

  return (
    <div class="stack">
      <PageHeader title="Algorithm Register" sub="The Hub's second database: algorithmic and AI systems that public bodies have declared in official registers and inventories. Once a month the official sources are downloaded again and compared with the database. No AI is used."
        actions={<><Button onClick={reload}><Icon name="refresh" size={15} />Refresh</Button>{!live && <Button variant="primary" onClick={() => setConfirm(true)}>Run refresh now</Button>}</>} />

      {!workerSeen && <div class="notice notice--warn" role="status"><Icon name="alert" size={18} /><span><strong>The worker has not reported in the last five minutes.</strong> The refresh is carried out by the worker service (not by a system cron). {d.worker.last_tick ? `It last ran ${ago(d.worker.last_tick)}.` : 'It has never run against this database.'} Until it runs, a queued refresh waits.</span></div>}
      {d.worker.job_paused && <div class="notice notice--warn" role="status"><Icon name="alert" size={18} /><span><strong>The register's monthly job is paused</strong> under AI &amp; automation. A queued refresh waits until it is resumed there.</span></div>}

      <div class="grid grid--4">
        <Stat label="Systems in the register" value={c.systems} sub={`${num(c.official_entries)} official register entries · ${num(c.countries)} countries`} />
        <Stat label="Snapshot" value={d.snapshot.id} sub={`${d.snapshot.kind === 'baseline' ? 'baseline import' : 'monthly refresh'} · data as of ${fmtDateTime(d.snapshot.data_as_of)}`} />
        <Stat label="Next scheduled refresh" value={s.next_scheduled ? fmtDateTime(s.next_scheduled) : 'Switched off'} sub={s.next_scheduled ? `day ${s.day}, ${String(s.hour_utc).padStart(2, '0')}:00 UTC · same clock as the Hub monthly run` : 'The Hub monthly schedule is off'} />
        <Stat label="Withdrawn · hidden" value={`${num(c.withdrawn)} · ${num(c.hidden ?? 0)}`} sub="withdrawn by their source (kept, marked) · hidden by an admin" />
      </div>

      <section class="card"><div class="card__head"><h2>How the register is kept current</h2></div>
        <div class="card__pad stack" style="gap:10px">
          <p class="muted" style="margin:0; font-size:13.5px"><strong>{num(c.automatic_sources)} sources</strong> ({num(c.automatic_rows)} systems) are downloaded again automatically each month from their official address.
            {' '}<strong>{num(c.manual_sources)} sources</strong> ({num(c.manual_rows)} systems) have no automatic download (PDF reports, web pages that need a browser): they are carried forward as last retrieved, and the public pages show that date.</p>
          <p class="muted" style="margin:0; font-size:13.5px">A system that is new in a source is recorded as new; one whose published fields changed is recorded with the old and new value; one that is no longer in its source is kept and marked withdrawn.
            If a source cannot be retrieved, or suddenly returns far fewer rows, its rows stay as they were and the failure is listed below. The schedule is the Hub's (Monthly run → Change schedule).</p>
        </div></section>

      {!shown ? <div class="card"><Empty icon="list" title="No refresh has run yet" text="The first refresh runs on the scheduled day, or when you press Run refresh now. Until then the register is the imported snapshot." /></div> : <>
        <section class="card"><div class="card__head"><h2>{live ? 'Current refresh' : 'Last refresh'}{shown.snapshot ? `: snapshot ${shown.snapshot}` : ''}</h2><Pill map={RUN} v={shown.status} /></div>
          <div class="card__pad stack" style="gap:12px">
            <p class="muted" style="margin:0; font-size:13.5px">Asked for {fmtDateTime(shown.requested_at)} by {shown.requested_by} ({TRIGGER[shown.trigger] ?? shown.trigger}){shown.started_at ? ` · started ${fmtDateTime(shown.started_at)}` : ' · waiting for the worker'}{shown.finished_at ? ` · finished ${fmtDateTime(shown.finished_at)}` : ''}.
              {shown.only_sources?.length ? ` Sources: ${shown.only_sources.join(', ')}.` : ''}</p>
            {shown.error && <div class="notice notice--red"><Icon name="alert" size={18} /><span>{shown.error}</span></div>}
          </div></section>

        {shown.finished_at && <div class="grid grid--4">
          <Stat label="Sources refreshed" value={shown.stats.ok ?? 0} sub={`${num(shown.stats.failed ?? 0)} failed · ${num(shown.stats.carried_forward ?? 0)} carried forward`} warn={(shown.stats.failed ?? 0) > 0} />
          <Stat label="New systems" value={shown.stats.new ?? 0} sub="not in the source last time" />
          <Stat label="Changed systems" value={shown.stats.changed ?? 0} sub="old and new value kept" />
          <Stat label="Withdrawn systems" value={shown.stats.withdrawn ?? 0} sub="no longer in their source" />
        </div>}

        {shown.sources?.length > 0 && <section class="card"><div class="card__head"><h2>This refresh, source by source</h2></div>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="This refresh, source by source">
            <table class="t"><thead><tr><th>Source</th><th>Result</th><th>Rows retrieved</th><th>New</th><th>Changed</th><th>Withdrawn</th><th>Notes</th></tr></thead>
              <tbody>{shown.sources.map((x) => <tr>
                <td><strong>{x.source_id}</strong></td>
                <td><Pill map={SRC} v={x.status} /></td>
                <td>{x.status === 'ok' ? `${num(x.rows)} (register held ${num(x.in_register)})` : '—'}</td>
                <td>{x.status === 'ok' ? num(x.new) : '—'}</td><td>{x.status === 'ok' ? num(x.changed) : '—'}</td><td>{x.status === 'ok' ? num(x.withdrawn) : '—'}</td>
                <td style="font-size:12.5px; max-width:360px">{x.error && <div class="err-text">{x.error}</div>}{Object.keys(x.changed_fields ?? {}).length > 0 && <div class="muted">fields that changed: {Object.entries(x.changed_fields).map(([f, n]) => `${f} (${n})`).join(', ')}</div>}</td>
              </tr>)}</tbody></table></div></section>}

        {shown.log?.length > 0 && <section class="card"><div class="card__head"><h2>Run log</h2></div>
          <div class="card__pad" style="font-size:12.5px; max-height:260px; overflow:auto">{shown.log.map((l) => <div class={l.level === 'error' ? 'err-text' : 'muted'}>{fmtDateTime(l.at)} · {l.message}</div>)}</div></section>}
      </>}

      <section class="card"><div class="card__head"><h2>Sources in the register</h2><span class="muted" style="font-size:13px">{num(c.sources)} sources</span></div>
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Sources in the register">
          <table class="t"><thead><tr><th>Source</th><th>Country</th><th>Systems</th><th>Monthly update</th><th>Last retrieved</th><th>Last result</th><th></th></tr></thead>
            <tbody>{d.sources.map((x) => <tr>
              <td><strong>{x.name}</strong><div class="muted" style="font-size:12px">{x.id} · {x.kind_label}</div></td>
              <td>{x.country}</td>
              <td>{num(x.rows)}</td>
              <td>{x.mode === 'automatic' && x.refresh_enabled === false ? <span class="pill pill--new">Automatic: switched off</span> : <Pill map={MODE} v={x.mode} />}</td>
              <td>{x.last_refreshed ? <>{fmtDateTime(x.last_refreshed)}<div class="muted" style="font-size:12px">{ago(x.last_refreshed)}</div></> : '—'}</td>
              <td><Pill map={SRC} v={x.status} />{x.error && <div class="err-text" style="font-size:12px; max-width:320px">{x.error}</div>}</td>
              <td style="text-align:right; white-space:nowrap">{x.mode === 'automatic' && <Button size="sm" onClick={() => (x.refresh_enabled === false ? toggleSource(x) : setSwitchOff(x))}>{x.refresh_enabled === false ? 'Switch refresh on' : 'Switch refresh off'}</Button>}</td>
            </tr>)}</tbody></table></div></section>

      <RegisterSystems onChange={reload} />
      <RegisterCodingReview />

      {d.runs.length > 0 && <section class="card"><div class="card__head"><h2>Earlier refreshes</h2></div>
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Earlier refreshes">
          <table class="t"><thead><tr><th>Asked for</th><th>By</th><th>Status</th><th>Snapshot</th><th>New</th><th>Changed</th><th>Withdrawn</th><th>Sources failed</th><th></th></tr></thead>
            <tbody>{d.runs.map((r) => <tr>
              <td>{fmtDateTime(r.requested_at)}</td><td>{r.requested_by}<div class="muted" style="font-size:12px">{TRIGGER[r.trigger] ?? r.trigger}</div></td><td><Pill map={RUN} v={r.status} /></td><td>{r.snapshot ?? '—'}</td>
              <td>{num(r.stats.new ?? 0)}</td><td>{num(r.stats.changed ?? 0)}</td><td>{num(r.stats.withdrawn ?? 0)}</td><td class={(r.stats.failed ?? 0) > 0 ? 'err-text' : ''}>{num(r.stats.failed ?? 0)}</td>
              <td style="text-align:right; white-space:nowrap"><div class="row" style="justify-content:flex-end">{r.snapshot && <Button size="sm" onClick={() => setChangesOf(r)}>Changes</Button>}<Button size="sm" onClick={() => openLog(r.id)}>Log</Button></div></td>
            </tr>)}</tbody></table></div></section>}

      <Dialog wide open={!!changesOf} title={changesOf ? `What refresh ${changesOf.snapshot} changed` : ''} onClose={() => setChangesOf(null)} footer={<Button variant="primary" onClick={() => setChangesOf(null)}>Close</Button>}>
        {changesOf && <RunChanges key={changesOf.id} runId={changesOf.id} />}
      </Dialog>
      <Dialog wide open={!!runLog} title={runLog ? `Run log${runLog.snapshot ? `: snapshot ${runLog.snapshot}` : ''}` : ''} onClose={() => setRunLog(null)} footer={<Button variant="primary" onClick={() => setRunLog(null)}>Close</Button>}>
        {runLog && <div style="font-size:12.5px; max-height:420px; overflow:auto">{runLog.error && <div class="err-text">{runLog.error}</div>}{runLog.log.length === 0 && <span class="muted">This run has no log lines{runLog.status === 'queued' ? ' yet: it is waiting for the worker' : ''}.</span>}
          {runLog.log.map((l) => <div class={l.level === 'error' ? 'err-text' : 'muted'}>{fmtDateTime(l.at)} · {l.message}</div>)}</div>}
      </Dialog>
 <Dialog open={!!switchOff} title="Switch the automatic refresh of this source off?" onClose={() => setSwitchOff(null)}
        footer={<><Button variant="ghost" onClick={() => setSwitchOff(null)}>Cancel</Button><Button variant="red" loading={busy} onClick={async () => { await toggleSource(switchOff); setSwitchOff(null); }}>Switch refresh off</Button></>}>
        {switchOff && <div class="stack" style="gap:10px"><p style="margin:0"><strong>{switchOff.name}</strong> ({num(switchOff.rows)} {switchOff.rows === 1 ? 'entry' : 'entries'})</p>
          <p style="margin:0">The monthly refresh will no longer download this source. Its entries stay public exactly as they are today and are carried forward from month to month: new, changed and withdrawn systems of this source are no longer noticed until you switch the refresh on again.</p>
          <p class="muted" style="margin:0; font-size:13px">The switch is recorded in the activity log with your name.</p></div>}
      </Dialog>
      <Dialog open={confirm} title="Run the refresh now?" onClose={() => setConfirm(false)}
        footer={<><Button variant="ghost" onClick={() => setConfirm(false)}>Cancel</Button><Button variant="primary" loading={busy} onClick={run}>Queue the refresh</Button></>}>
        <p style="margin:0">The {num(c.automatic_sources)} sources with an automatic download are retrieved again from their official addresses and compared with the register. It takes several minutes and is carried out by the worker, not by this page.
          New, changed and withdrawn systems appear on the public changes page under a new snapshot. No AI is used and nothing is deleted.</p>
      </Dialog>
    </div>
  );
}
