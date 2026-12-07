// Settings → Monthly update (owner, 24 Nov 2026): one button that runs every update step of all databases, in
// order, on the shared job queue; live progress while it runs; cancel; and the run report per dataset with links into
// the review lists, downloadable as Excel. Nothing is published by a run; AI steps wait for the AI switch. After a run, the
// owner approves (or declines) its changes database by database (migration 258): only then can that database's new items
// be published.
import { useEffect, useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Dialog, toast, errText, ago, fmtDateTime, saveBlob } from '../../ui.jsx';
import { regroup, newName } from '../../grouping.js';
import { DatasetsAndSources, AwaitingYourReview, SeriesThisVsLast } from './MonthlyReview.jsx';

const RUN = { queued: ['info', 'Queued'], running: ['work', 'Running'], cancelling: ['work', 'Cancelling'], cancelled: ['off', 'Cancelled'], completed: ['ok', 'Finished'], partial: ['new', 'Finished with problems'], failed: ['bad', 'Failed'] };
const STEP = { pending: ['off', 'Not started'], queued: ['info', 'Queued'], running: ['work', 'Working'], waiting: ['work', 'Waiting'], succeeded: ['ok', 'Done'], failed: ['bad', 'Failed'],
  skipped: ['off', 'Skipped'], waiting_for_ai: ['info', 'Waiting for AI switch'], timed_out: ['new', 'Stopped waiting'], cancelled: ['off', 'Cancelled'] };
const Pill = ({ map, s }) => <span class={`pill pill--${(map[s] ?? ['off'])[0]}`}>{(map[s] ?? [0, s])[1]}</span>;
const num = (n) => (typeof n === 'number' ? n.toLocaleString('en-GB') : n ?? '—');
const OPEN = ['queued', 'running', 'cancelling'];

export default function MonthlyUpdate({ id }) {
  const { data: d, loading, reload } = useLoad('/monthly-update');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  if (loading && !d) return <div class="card"><Loading rows={8} /></div>;
  if (!d) return <div class="card"><Empty title="Could not load the monthly update" /></div>;
  const shown = id ? Number(id) : d.open?.id ?? d.runs[0]?.id ?? null;
  const start = async () => {
    setBusy(true);
    const r = await api('POST', '/monthly-update/start', {});
    setBusy(false); setConfirm(false);
    if (!r.ok) return toast(errText(r), 'bad');
    toast(r.data.message); location.hash = `#/monthly-update/${r.data.run.id}`; reload();
  };
  const workerSeen = d.worker.last_tick_at && Date.now() - new Date(d.worker.last_tick_at).getTime() < 5 * 60_000;
  return (
    <div class="stack">
      <PageHeader title="Monthly update" sub="Updates all 8 databases, the 2 new databases and the 4 observatories when you ask: every collector, document change detection, verification re-checks, deduplication, relationships, data quality, coverage, the reconciliations and the dataset snapshots. New and changed items go to the review lists; nothing is published by the update."
        actions={<><Button onClick={reload}><Icon name="refresh" size={15} />Refresh</Button><Button variant="primary" disabled={!!d.open} onClick={() => setConfirm(true)}>{d.open ? 'An update is running' : 'Run monthly update'}</Button></>} />

      <section class="card"><div class="card__pad"><dl class="kv">
        <div><dt>Collectors</dt><dd>{d.gate.on ? <>Run <strong>only through the monthly update</strong>: scheduled collections are held; maintenance (retention, health, activity-log anchor, syncs) keeps its schedule.</> : <>Run on their own schedules as well (switched off in <a href={d.gate.where}>Configuration</a>).</>} <a href={d.gate.where}>Change in Configuration</a></dd></div>
        <div><dt>AI</dt><dd>{d.ai.paused ? 'Paused: the AI steps of an update are listed as “waiting for the AI switch” and do not run.' : 'On, but a monthly update never runs AI steps; start them from their own screens.'}</dd></div>
        <div><dt>Worker</dt><dd class={workerSeen || !d.open ? '' : 'is-red'}>{d.worker.paused ? <strong class="is-red">The monthly-update job is paused (AI &amp; automation): a started update waits.</strong> : d.worker.last_tick_at ? `last seen ${ago(d.worker.last_tick_at)}` : 'has not run this job yet'}</dd></div>
      </dl><ul class="muted" style="margin:10px 0 0; font-size:13px">{d.rules.map((r) => <li>{r}</li>)}</ul></div></section>

      {shown ? <RunView key={shown} id={shown} onChange={reload} /> : <section class="card"><div class="card__head"><h2>The steps of an update</h2></div><Plan plan={d.plan} /></section>}

      <AwaitingYourReview />
      <DatasetsAndSources />
      <SeriesThisVsLast />

      {d.runs.length > 0 && <section class="card"><div class="card__head"><h2>Earlier updates</h2></div>
        <div class="table-wrap"><table class="t"><thead><tr><th scope="col">No.</th><th scope="col">Started by</th><th scope="col">Asked for</th><th scope="col">Finished</th><th scope="col">Result</th><th scope="col" style="text-align:right">New candidates</th><th scope="col" style="text-align:right">Waiting for review</th></tr></thead>
          <tbody>{d.runs.map((r) => <tr><td><a href={`#/monthly-update/${r.id}`}>#{r.id}</a></td><td>{r.requested_by}</td><td>{fmtDateTime(r.requested_at)}</td><td>{fmtDateTime(r.finished_at)}</td><td><Pill map={RUN} s={r.status} /></td>
            <td style="text-align:right">{num(r.totals?.new_candidates)}</td><td style="text-align:right">{num(r.totals?.awaiting_review)}</td></tr>)}</tbody></table></div></section>}

      <Dialog open={confirm} title="Run the monthly update now?" onClose={() => setConfirm(false)}
        footer={<><Button variant="ghost" onClick={() => setConfirm(false)}>Not now</Button><Button variant="primary" loading={busy} onClick={start}>Start the update</Button></>}>
        <div class="stack" style="gap:8px"><p style="margin:0">The update reads the official sources of all 8 databases and then runs change detection, the verification re-checks, deduplication, relationships, the data-quality report, coverage, the reconciliations and the dataset snapshots, in that order. It can take hours; you can leave this page and come back.</p>
          <p style="margin:0">Nothing is published: every new or changed item waits in its review list. The Algorithm Register is compared only. {d.ai.paused ? 'AI is paused, so the AI steps wait for the AI switch.' : ''}</p>
          <p class="muted" style="margin:0; font-size:13px">At the end you get the report here (and as Excel); an e-mail notice is sent if an e-mail service is configured.</p></div>
      </Dialog>
    </div>
  );
}

function Plan({ plan }) {
  const phases = [...new Set(plan.map((s) => s.phase))];
  return <div class="card__pad stack" style="gap:10px">{phases.map((p) => <div><strong style="font-size:13.5px">{p}. {plan.find((s) => s.phase === p).phase_label}</strong>
    <ul style="margin:4px 0 0; font-size:13.5px">{plan.filter((s) => s.phase === p).map((s) => <li>{s.label}{s.ai ? <span class="muted"> (AI: waits for the AI switch)</span> : ''}</li>)}</ul></div>)}</div>;
}

function RunView({ id, onChange }) {
  const { data, reload } = useLoad(`/monthly-update/runs/${id}`);
  const [busy, setBusy] = useState('');
  const [showSteps, setShowSteps] = useState(false);
  const live = data && OPEN.includes(data.run.status);
  // Live progress: read again every few seconds while the run is open.
  useEffect(() => { if (!live) return undefined; const t = setInterval(() => { reload(); }, 4000); return () => clearInterval(t); }, [live, reload]);
  useEffect(() => { if (data && !live) onChange?.(); }, [data?.run.status]);
  if (!data) return <div class="card"><Loading rows={6} /></div>;
  const { run, progress, steps, report, approvals, can_approve: canApprove } = data;
  const cancel = async () => {
    if (!confirm('Cancel this monthly update? Queued work stops now; a step that is working stops at its next source. Nothing already collected is removed.')) return;
    setBusy('cancel'); const r = await api('POST', `/monthly-update/runs/${id}/cancel`, {}); setBusy('');
    if (!r.ok) return toast(r.data?.message || errText(r), 'bad');
    toast(r.data.message); reload();
  };
  const excel = async () => { setBusy('xlsx'); const r = await api('GET', `/monthly-update/runs/${id}/report.xlsx`, undefined, { file: true }); setBusy(''); if (!r.ok) return toast(errText(r), 'bad'); saveBlob(r); };
  const pct = Math.round((progress.done / Math.max(1, progress.total)) * 100);
  return (
    <>
      <section class="card" aria-live="polite">
        <div class="card__head"><h2>Update #{run.id} <Pill map={RUN} s={run.status} /></h2>
          <div class="row">{live && run.status !== 'cancelling' && <Button variant="ghost" loading={busy === 'cancel'} onClick={cancel}>Cancel the update</Button>}
            <Button loading={busy === 'xlsx'} onClick={excel}><Icon name="download" size={15} />{report ? 'Report (Excel)' : 'Provisional report (Excel)'}</Button></div></div>
        <div class="card__pad stack" style="gap:10px">
          <p class="muted" style="margin:0; font-size:13px">Started by {run.requested_by} · asked for {fmtDateTime(run.requested_at)}{run.started_at ? ` · started ${fmtDateTime(run.started_at)}` : ' · waiting for the worker'}{run.finished_at ? ` · finished ${fmtDateTime(run.finished_at)}` : ''}{run.cancel_requested_by ? ` · cancelled by ${run.cancel_requested_by}` : ''}</p>
          <div role="progressbar" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done} aria-label="Steps finished" style="height:10px; background:var(--paper-2); border-radius:6px; overflow:hidden"><div style={`height:100%; width:${pct}%; background:var(--ink)`} /></div>
          <p style="margin:0; font-size:13.5px"><strong>{progress.done} of {progress.total}</strong> steps finished.{progress.current.length ? ' Now: ' : ''}{progress.current.map((c) => `${c.label}${c.status === 'waiting' ? ' (waiting)' : ''}`).join('; ')}</p>
          {progress.current.filter((c) => c.summary).map((c) => <p class="muted" style="margin:0; font-size:13px">{c.summary}</p>)}
          {run.notice && <p class="muted" style="margin:0; font-size:13px">{run.notice.sent ? 'An e-mail notice was sent to the person who started the update.' : `E-mail notice logged, not sent (${run.notice.reason ?? 'no e-mail service configured'}).`}</p>}
        </div>
      </section>

      {report && <Report report={report} />}
      {approvals && <Approvals id={id} approvals={approvals} canApprove={canApprove} finished={!OPEN.includes(run.status)} names={Object.fromEntries((report?.datasets ?? []).map((x) => [x.id, newName(x.id, x.name)]))} onDone={reload} />}

      <section class="card"><div class="card__head"><h2>Steps</h2><Button size="sm" variant="ghost" onClick={() => setShowSteps(!showSteps)}>{showSteps ? 'Hide details' : 'Show details'}</Button></div>
        <div class="table-wrap"><table class="t"><thead><tr><th scope="col">No.</th><th scope="col">Step</th><th scope="col">Status</th><th scope="col">Result</th></tr></thead>
          <tbody>{steps.map((s, i) => <>
            {(i === 0 || steps[i - 1].phase !== s.phase) && <tr><td colSpan={4} style="background:var(--paper-2); font-weight:700; font-size:12.5px">{s.phase}. {s.phase_label}</td></tr>}
            <tr><td>{s.seq}</td><td>{s.label}</td><td><Pill map={STEP} s={s.status} /></td><td style="font-size:13px">{s.result?.summary ?? ''}{s.error && <div class="err-text">{s.error}</div>}
              {showSteps && s.result?.sources?.filter((x) => x.ok === false).length > 0 && <details><summary>{s.result.sources.filter((x) => x.ok === false).length} failed sources</summary>
                <ul>{s.result.sources.filter((x) => x.ok === false).slice(0, 50).map((x) => <li><strong>{x.name}</strong>: {x.reason}</li>)}</ul></details>}
              {showSteps && s.result?.notes?.map((n) => <div class="muted">{n}</div>)}</td></tr>
          </>)}</tbody></table></div></section>
    </>
  );
}

/** The owner's approval per database (migration 258): one decision per database and update. */
function Approvals({ id, approvals, canApprove, finished, names, onDone }) {
  const [busy, setBusy] = useState('');
  const decide = async (a, decision) => {
    let note = '';
    if (decision === 'decline') { note = prompt('Why do you decline the changes of this database? (kept with the decision)') ?? ''; if (!note.trim()) return; }
    else if (!confirm(`Approve the changes of ${names[a.dataset] ?? newName(a.dataset)} from update #${id}? ${a.effect}`)) return;
    setBusy(a.dataset);
    const r = await api('POST', `/monthly-update/runs/${id}/approvals/${encodeURIComponent(a.dataset)}`, { decision, note });
    setBusy('');
    if (!r.ok) return toast(r.data?.message || errText(r), 'bad');
    const o = r.data.outcome;
    toast(decision === 'decline' ? 'Declined: nothing was published.' : a.dataset === 'law-and-standards' ? `Approved: ${o.released} proposal(s) can now be decided in Verify.` : `Approved: ${o.published.length} published, ${o.left_in_review.length} left in review.`);
    onDone();
  };
  return (
    <section class="card"><div class="card__head"><h2>Your approval, database by database</h2></div>
      <div class="card__pad"><p class="muted" style="margin:0; font-size:13px">Nothing this update found can be published until you approve its database here. You can approve one database and leave the others. {canApprove ? '' : 'Only the owner (a Super Administrator) decides here.'}{finished ? '' : ' Decide when the update has finished.'}</p></div>
      <div class="table-wrap"><table class="t"><thead><tr><th scope="col">Database</th><th scope="col" style="text-align:right">From this update, waiting</th><th scope="col">Decision</th><th scope="col"><span class="sr">Decide</span></th></tr></thead>
        <tbody>{approvals.map((a) => <tr>
          <td><strong>{names[a.dataset] ?? newName(a.dataset)}</strong><div class="muted" style="font-size:12.5px">{a.effect}</div></td>
          <td style="text-align:right">{num(a.waiting)}</td>
          <td style="font-size:13px">{a.decision ? <><span class={`pill pill--${a.decision.decision === 'approved' ? 'ok' : 'off'}`}>{a.decision.decision === 'approved' ? 'Approved' : 'Declined'}</span> by {a.decision.staff_name}, {fmtDateTime(a.decision.decided_at)}
            {a.decision.outcome?.published && <div class="muted">{a.decision.outcome.published.length} published{a.decision.outcome.left_in_review?.length ? `, ${a.decision.outcome.left_in_review.length} left in review` : ''}{a.decision.outcome.released ? `, ${a.decision.outcome.released} released to Verify` : ''}</div>}
            {a.decision.note && <div class="muted">{a.decision.note}</div>}</> : <span class="muted">Waiting for your approval</span>}</td>
          <td style="white-space:nowrap">{canApprove && finished && a.decision?.decision !== 'approved' && <div class="row" style="gap:4px">
            <Button size="sm" variant="primary" loading={busy === a.dataset} onClick={() => decide(a, 'approve')}>Approve</Button>
            {!a.decision && <Button size="sm" variant="ghost" onClick={() => decide(a, 'decline')}>Decline</Button>}</div>}</td>
        </tr>)}</tbody></table></div>
    </section>
  );
}

function Report({ report: raw }) {
  // Datasets under the names of the 8 databases, in their order (Phase 1, 7 Dec 2026; grouping.js). Ids and figures unchanged.
  const r = { ...raw, datasets: regroup(raw.datasets) };
  return (
    <section class="card"><div class="card__head"><h2>Report</h2><Pill map={RUN} s={r.status} /></div>
      <div class="card__pad stack" style="gap:12px">
        {r.text.slice(0, 4).map((t) => <p style="margin:0">{t}</p>)}
        <div class="grid grid--4" style="gap:12px">
          <div class="stat"><strong>{num(r.totals.sources_tried)}</strong><span>sources tried ({num(r.totals.sources_failed)} failed)</span></div>
          <div class="stat"><strong>{num(r.totals.new_candidates)}</strong><span>new candidates</span></div>
          <div class="stat"><strong>{num(r.totals.proposed_changes)}</strong><span>proposed changes</span></div>
          <div class="stat"><strong>{num(r.totals.awaiting_review)}</strong><span>waiting for review</span></div>
        </div>
      </div>
      {/* In a scroll wrapper (it ran past the card on narrow screens) and with room for the dataset summary, which was
          squeezed into a narrow first column by the unbreakable column headings. */}
      <div class="table-wrap"><table class="t"><thead><tr><th scope="col" style="min-width:260px">Dataset</th><th scope="col" style="text-align:right">Sources read / tried</th><th scope="col" style="text-align:right">New candidates</th><th scope="col" style="text-align:right">Proposed changes</th>
        <th scope="col" style="text-align:right">Possible duplicates</th><th scope="col" style="text-align:right">Waiting for review</th><th scope="col">Review lists</th></tr></thead>
        <tbody>{r.datasets.map((d) => <tr>
          <td>{d.place && <div class="muted" style="font-size:12px">{d.place}</div>}<strong>{d.name}</strong><div class="muted" style="font-size:12.5px">{d.summary}</div>{d.note && <div class="muted" style="font-size:12.5px">{d.note}</div>}
            {d.sources.failures.length > 0 && <details style="font-size:12.5px"><summary>{d.sources.failures.length} failed {d.sources.failures.length === 1 ? 'source' : 'sources'}</summary><ul>{d.sources.failures.slice(0, 40).map((f) => <li><strong>{f.name}</strong>: {f.reason}</li>)}</ul></details>}
            {d.sources.not_collected.length > 0 && <details style="font-size:12.5px"><summary>{d.sources.not_collected.length} linked sources not collected automatically</summary><ul>{d.sources.not_collected.map((f) => <li><strong>{f.name}</strong>: {f.reason}</li>)}</ul></details>}
            {d.errors.map((e) => <div class="err-text" style="font-size:12.5px">{e}</div>)}</td>
          <td style="text-align:right">{num(d.sources.succeeded)} / {num(d.sources.tried)}{d.sources.waiting ? ` (${d.sources.waiting} waiting)` : ''}</td>
          <td style="text-align:right">{num(d.new_candidates)}</td><td style="text-align:right">{num(d.proposed_changes)}</td><td style="text-align:right">{num(d.duplicates)}</td>
          <td style="text-align:right">{num(d.awaiting_review)}{d.awaiting_review_new ? <div class="muted" style="font-size:12px">{d.awaiting_review_new} new</div> : null}</td>
          <td style="font-size:13px">{d.links.map((l) => <div><a href={l.href}>{l.label}</a></div>)}</td>
        </tr>)}</tbody></table></div>
      {r.ai.waiting.length > 0 && <div class="card__pad"><strong style="font-size:13.5px">{r.ai.paused ? 'Waiting for the AI switch' : 'AI steps (not run by an update)'}</strong>
        <ul style="margin:4px 0 0; font-size:13.5px">{r.ai.waiting.map((a) => <li>{a.label}</li>)}</ul></div>}
      {r.platform.errors.length > 0 && <div class="card__pad">{r.platform.errors.map((e) => <div class="err-text" style="font-size:13px">{e}</div>)}</div>}
    </section>
  );
}
