// Settings → System health (M6.8): read from the real tables each time the page opens — database, worker, job queue
// (depth and lag), last successful run of every job, storage, the network circuit breaker, the activity-log chain,
// backups (the backup container's status file, WP7.2; "not known" without it), AI (paused), e-mail — and the checks behind the alerts.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Button, Icon, toast, errText, ago, fmtDateTime } from '../../ui.jsx';
import { num } from '../intel/common.jsx';

const bytes = (n) => (n == null ? '—' : n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(2)} GB`);
const dur = (s) => (s == null ? '—' : s < 90 ? `${s} s` : s < 5400 ? `${Math.round(s / 60)} min` : s < 172800 ? `${Math.round(s / 3600)} h` : `${Math.round(s / 86400)} days`);
const TONE = { ok: 'ok', warning: 'work', critical: 'new' };
const STATUS = { succeeded: 'ok', partial: 'work', failed: 'new', interrupted: 'new', dead: 'new', running: 'info', queued: 'info', never: 'off' };
const Pill = ({ tone, children }) => <span class={`pill pill--${tone}`}>{children}</span>;
const Row = ({ k, children }) => <div><dt>{k}</dt><dd>{children}</dd></div>;

function Card({ title, tone, label, children }) {
  return <section class="card"><div class="card__head"><h2>{title}</h2>{label && <Pill tone={tone}>{label}</Pill>}</div><div class="card__pad">{children}</div></section>;
}

export default function Health() {
  const { data: h, loading, reload } = useLoad('/system-health');
  const [busy, setBusy] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const check = async () => { setBusy(true); const r = await api('POST', '/system-health/check'); setBusy(false); if (!r.ok) return toast(errText(r), 'bad'); toast(`Checks run: ${r.data.open} open alert(s), ${r.data.emails_sent} e-mail(s) sent`); reload(); };
  if (loading && !h) return <div class="card"><Loading /></div>;
  if (!h) return null;
  const jobs = showAll ? h.jobs : h.jobs.filter((j) => j.kind !== 'queue' || j.last_status !== 'never');
  return (
    <div class="stack">
      <PageHeader title="System health" sub={`Read from the database and the storage folder ${ago(h.checked_at)}. Nothing on this page is estimated: where the platform does not record something, it says so.`}
        actions={<>{h.can_check && <Button loading={busy} onClick={check}><Icon name="refresh" size={15} />Run the checks and alerts now</Button>}<Button onClick={reload}>Reload</Button></>} />

      <section class="card"><div class="card__head"><h2>Checks</h2><Pill tone={TONE[h.overall]}>{h.overall === 'ok' ? 'All checks pass' : h.overall === 'critical' ? 'Critical' : 'Needs attention'}</Pill></div>
        <div class="card__pad">{!h.checks.length ? <p class="muted" style="margin:0">Every check passes.</p> :
          <ul class="activity">{h.checks.map((c) => <li><span><Pill tone={c.severity === 'critical' ? 'new' : 'work'}>{c.severity}</Pill> <a href={c.link}><strong>{c.title}</strong></a>{c.detail && <div class="muted" style="font-size:12.5px">{c.detail}</div>}</span></li>)}</ul>}
          <p class="muted" style="margin:10px 0 0; font-size:12.5px">The job system-health runs these checks every 15 minutes{h.last_alert_check_at ? ` (last ${ago(h.last_alert_check_at)})` : ' (not run yet)'}. A new problem opens one alert and is e-mailed once if Settings → Configuration → Notifications says so; it closes when the check passes. Open alerts: {h.open_alerts.length}.</p></div></section>

      <div class="grid grid--2">
        <Card title="Database" tone={h.database.ok ? 'ok' : 'new'} label={h.database.ok ? 'Answers' : 'Does not answer'}>
          <dl class="kv"><Row k="Answer time">{h.database.latency_ms != null ? `${h.database.latency_ms} ms` : '—'}</Row><Row k="Version">{h.database.version ?? '—'}</Row><Row k="Size">{bytes(h.database.size_bytes)}</Row></dl>
        </Card>
        <Card title="Worker" tone={h.worker.status === 'running' ? 'ok' : h.worker.status === 'never' ? 'off' : 'new'} label={h.worker.status === 'running' ? 'Running' : h.worker.status === 'never' ? 'Never ran' : 'Stopped?'}>
          <dl class="kv"><Row k="Last job started">{h.worker.last_tick_at ? `${ago(h.worker.last_tick_at)} (${fmtDateTime(h.worker.last_tick_at)})` : 'never'}</Row>
            <Row k="Running now">{h.worker.running_now.length ? h.worker.running_now.map((r) => r.job).join(', ') : 'nothing'}</Row>
            <Row k="Rule">No job started for {h.worker.stale_after_minutes} minutes = stopped (jobs run every minute).</Row></dl>
        </Card>
        <Card title="Job queue" tone={h.queue.dead_letter || (h.queue.lag_s ?? 0) > h.queue.lag_warn_minutes * 60 ? 'work' : 'ok'} label={`${num(h.queue.ready)} ready · ${num(h.queue.running)} running`}>
          <dl class="kv"><Row k="Queued">{num(h.queue.queued)} ({num(h.queue.ready)} ready to run, {num(h.queue.paused)} paused)</Row>
            <Row k="Lag">{h.queue.lag_s == null ? 'nothing waiting' : `the oldest ready job has waited ${dur(h.queue.lag_s)}`}</Row>
            <Row k="Lost leases">{num(h.queue.expired_leases)}</Row><Row k="Dead letter"><a href="#/jobs">{num(h.queue.dead_letter)}</a></Row></dl>
          {h.queue.by_queue.length > 0 && <div class="table-wrap"><table class="t"><thead><tr><th>Queue</th><th>Ready</th><th>Running</th><th>Lag</th><th>Dead letter</th></tr></thead>
            <tbody>{h.queue.by_queue.map((q) => <tr><td>{q.queue}</td><td>{num(q.ready)}</td><td>{num(q.running)}</td><td>{dur(q.lag_s)}</td><td>{num(q.dead_letter)}</td></tr>)}</tbody></table></div>}
        </Card>
        <Card title="Storage" tone="off" label={h.storage.root_configured ? 'Storage folder set' : 'Default storage folder'}>
          <dl class="kv"><Row k="Database">{bytes(h.storage.database_bytes)}</Row><Row k="Stored source documents">{num(h.storage.raw_files)} files, {bytes(h.storage.raw_bytes)}</Row>
            <Row k="Storage folder">{bytes(h.storage.folders_bytes)}{h.storage.folders_complete ? '' : ' (at least; the count stopped at its limit)'}</Row>
            {h.storage.folders.slice(0, 6).map((f) => <Row k={`  ${f.dir}/`}>{num(f.files)} files, {bytes(f.bytes)}</Row>)}</dl>
        </Card>
        <Card title="Activity-log chain" tone={!h.audit.verified ? 'work' : h.audit.ok ? 'ok' : 'new'} label={!h.audit.verified ? 'Never verified' : h.audit.ok ? 'Intact' : 'Broken'}>
          <dl class="kv"><Row k="Entries">{num(h.audit.entries)}</Row><Row k="Last verified">{h.audit.checked_at ? `${ago(h.audit.checked_at)} by ${h.audit.by ?? '—'}` : 'never'}</Row>
            {h.audit.first_break && <Row k="First break">entry {h.audit.first_break.seq} ({h.audit.first_break.reason})</Row>}</dl>
          <a href="#/activity" class="btn btn--ghost btn--sm">Activity log <Icon name="go" size={16} /></a>
        </Card>
        <Card title="Network circuit breaker" tone={h.network.runs.some((r) => r.tripped_last_run) ? 'work' : 'ok'} label={h.network.runs.some((r) => r.tripped_last_run) ? 'Tripped on a last run' : 'Not tripped'}>
          <p class="muted" style="font-size:12.5px; margin:0 0 8px">{h.network.rule}</p>
          <dl class="kv">{h.network.runs.map((r) => <Row k={r.label}>{r.last_run_at ? `last run ${ago(r.last_run_at)} (${r.last_status})` : 'never ran'}{r.tripped_last_run ? ' · stopped by the breaker' : ''}{r.trips_30d ? ` · ${r.trips_30d} trip(s) in 30 days` : ''}</Row>)}</dl>
        </Card>
        {/* WP7.2: the status file of the backup container (docs/OPERATIONS.md §9); "not known" without BACKUP_STATUS_FILE */}
        {h.backups.note ? <Card title="Backups" tone={h.backups.status === 'none' ? 'new' : 'off'} label={h.backups.status === 'none' ? 'None recorded' : 'Not known'}><p style="margin:0; font-size:13.5px">{h.backups.note}</p></Card> :
          <Card title="Backups" tone={h.backups.status === 'ok' ? (h.backups.offsite === 'ok' ? 'ok' : 'work') : 'new'} label={h.backups.status === 'ok' ? (h.backups.offsite === 'ok' ? 'Off the server' : 'On the server only') : h.backups.status === 'failed' ? 'Last backup failed' : 'Too old'}>
            <dl class="kv"><Row k="Last successful">{h.backups.last_success_at ? `${ago(h.backups.last_success_at)} (${h.backups.last_success_kind}, ${bytes(h.backups.last_success_bytes)}${h.backups.encrypted ? ', encrypted' : ', not encrypted'})` : 'never'}</Row>
              <Row k="Last attempt">{h.backups.last_attempt_at ? `${ago(h.backups.last_attempt_at)}${h.backups.last_error ? ` — ${h.backups.last_error}` : ''}` : '—'}</Row>
              <Row k="Off the server">{h.backups.offsite === 'ok' ? `${h.backups.target}${h.backups.offsite_kept != null ? `, ${num(h.backups.offsite_kept)} kept` : ''}` : 'not configured'}</Row>
              <Row k="Kept">{h.backups.retention ?? '—'}</Row>
              <Row k="Rule">No successful backup for {h.backups.max_age_h} hours = alert.</Row></dl></Card>}
        <Card title="AI" tone={h.ai.paused ? 'off' : 'info'} label={h.ai.paused ? 'Paused' : 'On'}>
          <p style="margin:0 0 8px; font-size:13.5px">{h.ai.note}</p>
          <dl class="kv"><Row k="Spent today">${h.ai.spent_today_usd}</Row><Row k="Spent this month">${h.ai.spent_month_usd}</Row></dl>
        </Card>
        <Card title="E-mail" tone={h.email.configured ? 'ok' : 'off'} label={h.email.configured ? 'Configured' : 'Not configured'}><p style="margin:0; font-size:13.5px">{h.email.note}</p></Card>
        <Card title="Mirrors and index" tone="off" label="">
          <dl class="kv"><Row k="Review list mirrored">{h.review_sync?.at ? ago(h.review_sync.at) : 'never'}</Row>
            <Row k="Search index">{h.search_index ? `${num(h.search_index.documents)} documents; last indexed ${h.search_index.last_indexed_at ? ago(h.search_index.last_indexed_at) : 'never'}` : '—'}</Row></dl>
        </Card>
      </div>

      <section class="card"><div class="card__head"><h2>Last successful run of every job</h2><label class="check"><input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.currentTarget.checked)} />Include queue types that never ran</label></div>
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Jobs"><table class="t"><thead><tr><th>Job</th><th>Last run</th><th>Last success</th><th>Failed in 7 days</th></tr></thead>
          <tbody>{jobs.map((j) => <tr><td><a href={`#/jobs/${j.kind}/${encodeURIComponent(j.name)}`}>{j.label}</a><div class="muted" style="font-size:12px">{j.kind} · {j.name}</div></td>
            <td><Pill tone={STATUS[j.last_status] ?? 'off'}>{j.last_status}</Pill> {j.last_run_at ? ago(j.last_run_at) : ''}{j.last_error && <div class="muted" style="font-size:12px; max-width:360px">{j.last_error}</div>}</td>
            <td>{j.last_success_at ? ago(j.last_success_at) : 'never'}</td><td>{j.failed_7d}</td></tr>)}</tbody></table></div></section>
    </div>
  );
}
