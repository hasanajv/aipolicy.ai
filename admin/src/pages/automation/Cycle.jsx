// Settings → AI & automation → Monthly cycle (aipolicy 2.0 Phase 4, WP4.2; docs/AUTOMATION.md §3). The Mode B cycle:
// its schedule (off until the owner turns it on; a Super Administrator confirms that with the estimate), the running
// cycle with its ten stages, past cycles and their reports (costs per stage). Live data from /admin/api/automation/cycle;
// the demo build shows labelled sample data. Nothing here switches AI on.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Confirm, Field, toast, errText, fmtDateTime, Pill } from '../../ui.jsx';

const usd = (n) => (n == null ? '—' : `US$${Number(n).toFixed(2)}`);
const TONE = { succeeded: 'ok', completed: 'ok', running: 'info', waiting: 'info', pending: 'off', skipped: 'off', postponed: 'new', partial: 'new', failed: 'bad', cancelled: 'off' };
const AI_STATE = { open: ['info', 'AI window open'], closed: ['off', 'AI window closed'], not_opened: ['off', 'AI not used'] };

function Stages({ stages }) {
  return <div class="table-wrap"><table class="t"><thead><tr><th scope="col">Stage</th><th scope="col">Status</th><th scope="col">What happened</th><th scope="col" style="text-align:right">AI cost</th></tr></thead>
    <tbody>{stages.map((s) => <tr><td><strong>{s.stage}.</strong> {s.label}{s.ai && <> <Pill tone="info">AI</Pill></>}</td><td><Pill tone={TONE[s.status] ?? 'off'}>{s.status}</Pill></td>
      <td>{s.result?.summary ?? '—'}</td><td style="text-align:right">{usd(s.cost_usd)}</td></tr>)}</tbody></table></div>;
}

function CycleDetail({ id }) {
  const { data: d, loading } = useLoad(`/automation/cycle/${id}`);
  if (loading && !d) return <div class="card"><Loading rows={8} /></div>;
  if (!d) return <div class="card"><Empty title="Cycle not found" /></div>;
  const c = d.cycle, r = c.report ?? {};
  return <div class="stack">
    <PageHeader title={`Monthly cycle #${c.id}`} back="#/automation/cycle" sub={`${c.kind === 'interim' ? 'Interim cycle' : 'Monthly cycle'} for ${c.period}, started ${fmtDateTime(c.started_at)} by ${c.requested_by}.`} />
    {d.demo && <p class="muted" role="note" style="margin:0"><strong>Sample data</strong> (demo build): invented figures, nothing is live.</p>}
    <section class="card"><div class="card__head"><h2>Status</h2><Pill tone={TONE[c.status]}>{c.status}</Pill> <Pill tone={AI_STATE[c.ai_state]?.[0]}>{AI_STATE[c.ai_state]?.[1]}</Pill></div><div class="card__body stack">
      {c.ai_postponed && <p role="alert" style="margin:0"><strong>AI stages postponed:</strong> {c.ai_postponed_reason}</p>}
      {!c.ai_postponed && c.ai_postponed_reason && <p class="muted" style="margin:0">{c.ai_postponed_reason}</p>}
      <p style="margin:0">AI estimate {usd(c.estimate_usd)} (projection, not a measurement); reservation {usd(c.hold_usd)}; AI cost {usd(r.final_costs?.totalUsd ?? r.ai?.costs?.totalUsd)}; non-AI source cost {usd(r.non_ai_costs?.usd ?? 0)}.
        {c.mu_run_id && <> Collection, processing, verification and approvals: <a href={`#/monthly-update/${c.mu_run_id}`}>monthly update #{c.mu_run_id}</a>.</>}</p>
      {c.next_cycle_at && <p class="muted" style="margin:0">Next scheduled cycle: {fmtDateTime(c.next_cycle_at)}.</p>}
    </div></section>
    <section class="card"><div class="card__head"><h2>Stages</h2></div><div class="card__body"><Stages stages={d.stages} /></div></section>
    {d.costs?.length > 0 && <section class="card"><div class="card__head"><h2>AI costs by stage, agent and task</h2></div><div class="card__body"><div class="table-wrap"><table class="t">
      <thead><tr><th scope="col">Stage</th><th scope="col">Agent</th><th scope="col">Task</th><th scope="col" style="text-align:right">Requests</th><th scope="col" style="text-align:right">Cost</th></tr></thead>
      <tbody>{d.costs.map((x) => <tr><td>{x.stage}</td><td>{x.agent ?? '—'}</td><td>{x.task}</td><td style="text-align:right">{x.requests}</td><td style="text-align:right">{usd(x.usd)}</td></tr>)}</tbody></table></div></div></section>}
    {r.failed_source_connections?.length > 0 && <section class="card"><div class="card__head"><h2>Failed source connections</h2></div><div class="card__body"><ul>{r.failed_source_connections.slice(0, 50).map((f) => <li>{f.name}: {f.reason}</li>)}</ul></div></section>}
    {r.approvals_pending?.length > 0 && <section class="card"><div class="card__head"><h2>Waiting for your approval</h2></div><div class="card__body"><ul>{r.approvals_pending.map((a) => <li>{a.dataset}: {a.waiting} item(s)</li>)}</ul></div></section>}
  </div>;
}

export default function Cycle({ id }) {
  return id ? <CycleDetail key={id} id={id} /> : <CycleList />;
}

function CycleList() {
  const { data: d, loading, reload } = useLoad('/automation/cycle');
  const [form, setForm] = useState(null);
  const [ask, setAsk] = useState(null);   // 'start' | 'settings' | { cancel: id }
  const [phrase, setPhrase] = useState('');
  const [busy, setBusy] = useState(false);
  if (loading && !d) return <div class="card"><Loading rows={8} /></div>;
  if (!d) return <div class="card"><Empty title="Could not load the monthly cycle" /></div>;
  const s = form ?? d.settings;
  const turningOn = !d.settings.enabled && s.enabled;
  const run = async (method, path, body) => {
    setBusy(true); const r = await api(method, path, body); setBusy(false);
    if (!r.ok) { toast(r.data?.message || errText(r), 'bad'); return false; }
    toast('Done and written to the activity log.'); setAsk(null); setForm(null); setPhrase(''); reload(); return true;
  };
  return <div class="stack">
    <PageHeader title="Monthly cycle" sub="Mode B: one coordinated update a month — collection, processing, verification, your approvals, Knowledge Engine and search, analysis, the aipolicy Monthly draft, a report, then shutdown. AI runs only inside a cycle, only after AI is switched on, and within the monthly-cycle budget."
      actions={<><Button onClick={() => setAsk('start')}><Icon name="go" size={15} />Start a cycle now</Button><Button onClick={reload}><Icon name="refresh" size={15} />Refresh</Button></>} />
    {d.demo && <p class="muted" role="note" style="margin:0"><strong>Sample data</strong> (demo build): invented figures, nothing is live.</p>}
    <section class="card"><div class="card__head"><h2>Schedule</h2><Pill tone={d.settings.enabled ? 'ok' : 'off'}>{d.settings.enabled ? 'On' : 'Off'}</Pill></div><div class="card__body stack">
      <p style="margin:0">{d.settings.enabled ? `Every month on day ${d.settings.day} at ${String(d.settings.hour).padStart(2, '0')}:${String(d.settings.minute).padStart(2, '0')} UTC.` : 'Off: no cycle starts by itself.'}
        {d.nextCycleAt && <> Next: {fmtDateTime(d.nextCycleAt)}.</>} AI estimate per cycle: {usd(d.estimate?.usd)} (projection, not a measurement; spent only once AI is switched on).</p>
      <div class="row" style="gap:12px; flex-wrap:wrap">
        <Field label="Scheduled"><select class="input" value={s.enabled ? 'on' : 'off'} onChange={(e) => setForm({ ...s, enabled: e.currentTarget.value === 'on' })}><option value="off">Off</option><option value="on">On</option></select></Field>
        <Field label="Day of the month (1–28)"><input class="input" type="number" min="1" max="28" value={s.day} onInput={(e) => setForm({ ...s, day: Number(e.currentTarget.value) })} style="width:90px" /></Field>
        <Field label="Hour (UTC)"><input class="input" type="number" min="0" max="23" value={s.hour} onInput={(e) => setForm({ ...s, hour: Number(e.currentTarget.value) })} style="width:90px" /></Field>
        <Field label="Site rebuild hook (https; empty = no call)"><input class="input" type="url" value={s.rebuildHookUrl} onInput={(e) => setForm({ ...s, rebuildHookUrl: e.currentTarget.value })} style="width:320px" /></Field>
      </div>
      {form && <div><Button variant="primary" onClick={() => setAsk('settings')}>Save schedule…</Button> <Button variant="ghost" onClick={() => setForm(null)}>Discard</Button></div>}
    </div></section>
    {d.running && <section class="card"><div class="card__head"><h2>Running: cycle #{d.running.cycle.id}</h2><Pill tone={AI_STATE[d.running.cycle.ai_state]?.[0]}>{AI_STATE[d.running.cycle.ai_state]?.[1]}</Pill>
      <Button variant="danger" onClick={() => setAsk({ cancel: d.running.cycle.id })}>Cancel</Button></div><div class="card__body"><Stages stages={d.running.stages} /></div></section>}
    <section class="card"><div class="card__head"><h2>Past cycles</h2></div><div class="card__body">
      {!d.cycles.length ? <p class="muted" style="margin:0">No cycle has run yet.</p> : <div class="table-wrap"><table class="t"><thead><tr><th scope="col">Cycle</th><th scope="col">Period</th><th scope="col">Started</th><th scope="col">Status</th><th scope="col">AI</th><th scope="col" style="text-align:right">AI cost</th></tr></thead>
        <tbody>{d.cycles.map((c) => <tr><td><a href={`#/automation/cycle/${c.id}`}>#{c.id}</a> {c.kind === 'interim' && <Pill>interim</Pill>}</td><td>{c.period}</td><td>{fmtDateTime(c.started_at)}</td><td><Pill tone={TONE[c.status]}>{c.status}</Pill></td>
          <td>{c.ai_postponed ? <Pill tone="new">postponed</Pill> : AI_STATE[c.ai_state]?.[1]}</td><td style="text-align:right">{usd(c.report?.final_costs?.totalUsd ?? c.report?.ai?.costs?.totalUsd)}</td></tr>)}</tbody></table></div>}
    </div></section>

    <Confirm open={ask === 'start'} title="Start a monthly cycle now" busy={busy} reason reasonMin={3} onClose={() => setAsk(null)} confirmLabel="Start"
      onConfirm={(reason) => run('POST', '/automation/cycle/start', { reason })}>
      <p style="margin:0">The worker carries it out. AI stages run only if AI is switched on and the budget check passes; nothing is published or sent without a person.</p></Confirm>
    <Confirm open={!!ask?.cancel} title="Cancel the running cycle" danger busy={busy} reason reasonMin={3} onClose={() => setAsk(null)} confirmLabel="Cancel the cycle"
      onConfirm={(reason) => run('POST', `/automation/cycle/${ask.cancel}/cancel`, { reason })}><p style="margin:0">Queued work is cancelled; the report is written and the AI reservation released.</p></Confirm>
    <Confirm open={ask === 'settings'} title={turningOn ? 'Turn the monthly schedule on' : 'Save the schedule'} busy={busy} reason reasonMin={3} onClose={() => setAsk(null)} confirmLabel="Save"
      onConfirm={(reason) => run('PUT', '/automation/cycle/settings', { enabled: s.enabled, day: s.day, hour: s.hour, minute: s.minute ?? 0, rebuildHookUrl: s.rebuildHookUrl ?? '', reason, ...(turningOn ? { confirm: phrase } : {}) })}>
      {turningOn && <>
        <p style="margin:0">One cycle a month: current frequency <strong>manual</strong>, proposed <strong>monthly</strong>. AI estimate {usd(d.estimate?.usd)} a cycle from the monthly-cycle share of US$14 (operational cap US$40); spent only once AI is switched on. External data: US$0 (free sources only). Infrastructure: US$0 (fixed-price server).</p>
        {!d.canConfirm && <p role="alert" style="margin:0">Only a Super Administrator can turn the schedule on.</p>}
        <Field label={`Type "${d.confirmPhrase}" to confirm`}><input class="input" value={phrase} onInput={(e) => setPhrase(e.currentTarget.value)} /></Field>
      </>}
    </Confirm>
  </div>;
}
