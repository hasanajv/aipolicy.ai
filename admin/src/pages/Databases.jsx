// Settings → Databases: updates. The three public databases side by side: what each is, data as of, last run and its
// result, next scheduled run, how it is updated, and "Run now" (queued for the worker). One shared monthly schedule.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Dialog, Field, toast, errText, ago, fmtDateTime, fmtDate } from '../ui.jsx';

const RUN = { queued: ['info', 'Queued'], running: ['work', 'Running'], paused: ['work', 'Paused'], completed: ['ok', 'Completed'], partial: ['new', 'Partial'], failed: ['bad', 'Failed'], cancelled: ['off', 'Cancelled'] };
const DL_NAMES = { intel: 'Global AI Law & Standards Database', algorithms: 'Global Algorithm Register', incidents: 'AI Incident Map' };
const num = (n) => (typeof n === 'number' ? n.toLocaleString('en-GB') : n ?? '—');
const n = (v, one, many) => `${num(v ?? 0)} ${(v ?? 0) === 1 ? one : many}`;
const result = (key, s = {}) => key === 'register' ? `${n(s.ok, 'source', 'sources')} refreshed, ${num(s.failed ?? 0)} failed · ${num(s.new ?? 0)} new, ${num(s.changed ?? 0)} changed, ${num(s.withdrawn ?? 0)} withdrawn`
  : key === 'incidents' ? `${num(s.feeds_ok ?? 0)} of ${n(s.feeds, 'feed', 'feeds')} read · ${n(s.candidates_new, 'new candidate', 'new candidates')} · ${n(s.links_broken, 'broken link', 'broken links')} · ${n(s.status_review_due, 'status review', 'status reviews')} due`
  : null;
/** Why the schedule cannot be saved as typed, in words (null when it can). */
const scheduleProblem = (e) => {
  const day = Number(e.day), hour = Number(e.hour);
  if (String(e.day).trim() === '' || !Number.isInteger(day) || day < 1 || day > 28) return 'The day must be a whole number from 1 to 28. Days 29 to 31 are not offered because not every month has them: a run set for the 31st would be skipped in February, April, June, September and November.';
  if (String(e.hour).trim() === '' || !Number.isInteger(hour) || hour < 0 || hour > 23) return 'The hour must be a whole number from 0 to 23 (UTC).';
  return null;
};

export default function Databases() {
  const { data: d, loading, reload } = useLoad('/automation/databases');
  const [confirm, setConfirm] = useState(null);
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState(false);
  if (loading && !d) return <div class="card"><Loading rows={8} /></div>;
  if (!d) return <div class="card"><Empty title="Could not load the databases" /></div>;
  const s = d.schedule;
  const run = async () => {
    setBusy(true);
    const r = await api('POST', `/automation/databases/${confirm.key}/run`, {});
    setBusy(false); setConfirm(null);
    if (!r.ok) return toast(r.data?.message || errText(r), 'bad');
    toast(r.data.message); reload();
  };
  const saveSchedule = async () => {
    setBusy(true);
    const r = await api('PUT', '/automation/databases/schedule', { enabled: edit.enabled, day: Number(edit.day), hour: Number(edit.hour) });
    setBusy(false);
    if (!r.ok) return toast(errText(r), 'bad');
    toast('Schedule saved'); setEdit(null); reload();
  };
  return (
    <div class="stack">
      <PageHeader title="Databases: updates" sub="The three public databases and how each is kept current. All three follow one monthly schedule; each has its own run, so a problem in one never stops the others."
        actions={<Button onClick={reload}><Icon name="refresh" size={15} />Refresh</Button>} />

      <section class="card"><div class="card__head"><h2>Shared monthly schedule</h2><Button size="sm" onClick={() => setEdit({ enabled: s.enabled, day: s.day, hour: s.hour_utc })}><Icon name="edit" size={14} />Change</Button></div>
        <div class="card__pad"><dl class="kv">
          <div><dt>Runs</dt><dd>{s.enabled ? <>Every month on <strong>day {s.day}</strong> at <strong>{String(s.hour_utc).padStart(2, '0')}:00 UTC</strong></> : <strong class="is-red">Switched off: nothing starts by itself</strong>}</dd></div>
          <div><dt>Next</dt><dd>{s.next_scheduled ? fmtDateTime(s.next_scheduled) : '—'}</dd></div>
        </dl><p class="muted" style="margin:10px 0 0; font-size:13px">{s.note} A single job can be paused under <a href="#/automation">AI &amp; automation</a>.</p></div></section>

      <div class="grid grid--3 db-grid">{d.databases.map((x) => { const seen = x.worker_last_tick && Date.now() - new Date(x.worker_last_tick).getTime() < 5 * 60_000; return (
        <section class="card" style="display:flex; flex-direction:column">
          <div class="card__head" style="align-items:flex-start"><div><div class="muted" style="font-size:12px; font-weight:700; letter-spacing:.06em; text-transform:uppercase">{x.arm}</div><h2 style="margin-top:2px">{x.name}</h2></div></div>
          <div class="card__pad stack" style="gap:12px; flex:1">
            <p style="margin:0; font-size:13.5px">{x.what}</p>
            <div><span class={`pill ${x.mode === 'automatic' ? 'pill--ok' : 'pill--info'}`}>{x.mode_label}</span><p class="muted" style="margin:6px 0 0; font-size:13px">{x.mode_text}</p></div>
            <dl class="kv db-kv">
              <div><dt>Data as of</dt><dd>{x.data_as_of ? fmtDate(x.data_as_of) : x.imported === false ? 'Not imported on this server' : 'Nothing published yet'}</dd></div>
              <div><dt>Now</dt><dd>{x.figures.map((f) => `${num(f.n)} ${f.label}`).join(' · ')}</dd></div>
              <div><dt>Last run</dt><dd>{x.last_run ? <><span class={`pill pill--${(RUN[x.last_run.status] ?? ['off'])[0]}`}>{(RUN[x.last_run.status] ?? [0, x.last_run.status])[1]}</span> {fmtDateTime(x.last_run.finished_at ?? x.last_run.started_at ?? x.last_run.requested_at)}
                <div class="muted" style="font-size:12.5px">{x.last_run.period ? `${x.last_run.period} · ` : ''}asked for by {x.last_run.requested_by}</div>
                {x.last_run.finished_at && result(x.key, x.last_run.stats) && <div class="muted" style="font-size:12.5px">{result(x.key, x.last_run.stats)}</div>}
                {x.last_run.error && <div class="err-text" style="font-size:12.5px">{x.last_run.error}</div>}</> : 'No run yet'}</dd></div>
              <div><dt>Next run</dt><dd>{x.job_paused ? <strong class="is-red">Job paused</strong> : x.next_scheduled ? fmtDateTime(x.next_scheduled) : 'Schedule switched off'}</dd></div>
              <div><dt>Worker</dt><dd class={seen ? '' : 'is-red'}>{x.worker_last_tick ? `last seen ${ago(x.worker_last_tick)}` : 'has not run this job yet'}</dd></div>
            </dl>
            <div class="row" style="margin-top:auto; padding-top:4px"><Button variant="primary" disabled={x.running || x.imported === false} onClick={() => setConfirm(x)}>{x.running ? 'Running or queued' : 'Run now'}</Button><a class="btn btn--secondary" href={x.href}>Open its page</a></div>
          </div>
        </section>); })}</div>

      {d.downloads && <section class="card" data-downloads><div class="card__head"><h2>Downloads in the last {d.downloads.days} days</h2></div>
        <div class="card__pad">
          <p class="muted" style="margin:0 0 10px; font-size:13px">CSV, JSON and Excel files of the three databases need a free reader account. Counts only: who downloaded what is not shown here. {num(d.downloads.total)} downloads by {n(d.downloads.readers, 'reader', 'readers')}.</p>
          {d.downloads.rows.length ? <div class="table-wrap" tabIndex={0} role="region" aria-label="Downloads by database and format"><table class="t"><thead><tr><th scope="col">Database</th><th scope="col">Format</th><th scope="col" style="text-align:right">Downloads</th><th scope="col" style="text-align:right">Readers</th></tr></thead>
            <tbody>{d.downloads.rows.map((r) => <tr><td>{DL_NAMES[r.database] ?? r.database}</td><td>{r.format.toUpperCase()}</td><td style="text-align:right">{num(r.n)}</td><td style="text-align:right">{num(r.readers)}</td></tr>)}</tbody></table></div>
            : <p style="margin:0">No downloads yet.</p>}
        </div></section>}

      <Dialog open={!!confirm} title={confirm ? `Run now: ${confirm.name}?` : ''} onClose={() => setConfirm(null)}
        footer={<><Button variant="ghost" onClick={() => setConfirm(null)}>Cancel</Button><Button variant="primary" loading={busy} onClick={run}>Queue it</Button></>}>
        {confirm && <p style="margin:0">{confirm.mode_text} The work is queued and carried out by the worker within a minute; this page does not wait for it.</p>}
      </Dialog>
      <Dialog open={!!edit} title="Monthly schedule of the three databases" onClose={() => setEdit(null)}
        footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button variant="primary" loading={busy} disabled={!edit || !!scheduleProblem(edit)} aria-describedby={edit && scheduleProblem(edit) ? 'db-schedule-problem' : undefined} onClick={saveSchedule}>Save</Button></>}>
        {edit && <div class="stack" style="gap:12px">
          <label class="check"><input type="checkbox" checked={edit.enabled} onChange={(e) => setEdit({ ...edit, enabled: e.currentTarget.checked })} /><span><strong>Run automatically every month</strong><br /><span class="muted">Off: nothing starts by itself; “Run now” still works.</span></span></label>
          <div class="row"><Field label="Day of the month (1 to 28)"><input class="input" type="number" min={1} max={28} style="max-width:120px" value={edit.day} onInput={(e) => setEdit({ ...edit, day: e.currentTarget.value })} /></Field>
            <Field label="Hour (UTC, 0 to 23)"><input class="input" type="number" min={0} max={23} style="max-width:120px" value={edit.hour} onInput={(e) => setEdit({ ...edit, hour: e.currentTarget.value })} /></Field></div>
          {scheduleProblem(edit) && <p id="db-schedule-problem" class="err-text" role="alert" style="margin:0; font-size:13.5px">{scheduleProblem(edit)} Save is switched off until this is corrected.</p>}
          <p class="muted" style="margin:0; font-size:13px">This is the same setting as Intelligence Hub → Monthly run → Change schedule. It applies to the law and standards database, the Algorithm Register and the Incident Map.</p>
        </div>}
      </Dialog>
    </div>
  );
}
