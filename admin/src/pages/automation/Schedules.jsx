// Settings → AI & automation → Schedules & modes (aipolicy 2.0 Phase 4, WP4.1; docs/AUTOMATION.md §2). The frequency of
// every database, observatory, source, agent, collector job and workflow ("monthly" = inside the monthly cycle, the
// default for everything that is not daily news), the operating mode of every job and AI task, and the approval of
// schedule changes: an Administrator proposes, the page shows the cost estimate against the budget, a Super
// Administrator confirms an increase; a change that does not fit is refused. Live data; the demo build shows sample data.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Tabs, Dialog, Field, toast, errText, fmtDateTime, Pill } from '../../ui.jsx';

const usd = (n) => (n == null ? '—' : `US$${Number(n).toFixed(2)}`);
const TYPES = [['database', 'Databases'], ['observatory', 'Observatories'], ['agent', 'Agents'], ['job', 'Collector jobs'], ['workflow', 'Workflows'], ['source', 'Sources']];
const FREQ = { manual: 'Manual', monthly: 'Monthly (in the cycle)', biweekly: 'Biweekly', weekly: 'Weekly', daily: 'Daily', custom: 'Custom (every N days)' };
const STATUS_TONE = { applied: 'ok', confirmed: 'ok', awaiting_confirmation: 'new', refused: 'bad', cancelled: 'off', superseded: 'off' };

function EstimateView({ e }) {
  if (!e) return null;
  const row = (k, v) => <tr><th scope="row" style="text-align:left; font-weight:normal">{k}</th><td style="text-align:right">{v}</td></tr>;
  return <div class="stack" style="gap:8px">
    <div class="table-wrap"><table class="t"><tbody>
      {row('Current frequency', `${FREQ[e.currentFrequency]}${e.currentCustomDays ? ` (${e.currentCustomDays} days)` : ''} · ${e.currentRunsPerMonth} a month`)}
      {row('Proposed frequency', `${FREQ[e.proposedFrequency]}${e.proposedCustomDays ? ` (${e.proposedCustomDays} days)` : ''} · ${e.proposedRunsPerMonth} a month`)}
      {row('Additional executions a month', e.additionalRuns)}
      {row('Estimated AI cost (additional)', usd(e.additional.aiUsd))}
      {row('Estimated external API cost', usd(e.additional.externalUsd))}
      {row('Estimated infrastructure cost', usd(e.additional.infraUsd))}
      {row(`Projected monthly spend (${e.share} share, limit ${usd(e.shareLimitUsd)})`, usd(e.projectedMonthlyUsd))}
      {row('Remaining budget this month', usd(e.remainingBudgetUsd))}
      {row('Financially permitted', e.permitted ? 'Yes' : 'No')}
    </tbody></table></div>
    <p class="muted" style="margin:0">{e.perRun.basis} {e.note}</p>
    {e.reasons?.length > 0 && <p role="alert" style="margin:0"><strong>Refused:</strong> {e.reasons.join(' ')}</p>}
  </div>;
}

export default function Schedules() {
  const [type, setType] = useState('database');
  const { data: d, loading, reload } = useLoad(`/automation/schedules?type=${type}`);
  const { data: modes } = useLoad('/automation/modes');
  const [edit, setEdit] = useState(null);   // { target, frequency, customDays, reason, estimate }
  const [confirm, setConfirm] = useState(null);   // { change, phrase, note }
  const [busy, setBusy] = useState(false);
  if (loading && !d) return <div class="card"><Loading rows={8} /></div>;
  if (!d) return <div class="card"><Empty title="Could not load the schedules" /></div>;

  const estimate = async (next) => {
    const r = await api('POST', '/automation/schedules/estimate', { targetType: next.target.type, targetId: next.target.id, frequency: next.frequency, ...(next.frequency === 'custom' ? { customDays: next.customDays } : {}) });
    setEdit({ ...next, estimate: r.ok ? r.data.estimate : null });
  };
  const propose = async () => {
    setBusy(true);
    const r = await api('POST', '/automation/schedules/changes', { targetType: edit.target.type, targetId: edit.target.id, frequency: edit.frequency, ...(edit.frequency === 'custom' ? { customDays: edit.customDays } : {}), reason: edit.reason });
    setBusy(false);
    if (!r.ok) { if (r.data?.estimate) setEdit({ ...edit, estimate: r.data.estimate }); return toast(r.data?.message || errText(r), 'bad'); }
    toast(r.data.change.status === 'applied' ? 'Applied and written to the activity log.' : 'Proposed: a Super Administrator must confirm it.'); setEdit(null); reload();
  };
  const decide = async (action) => {
    setBusy(true);
    const r = await api('POST', `/automation/schedules/changes/${confirm.change.id}/${action}`, action === 'confirm' ? { confirm: confirm.phrase, note: confirm.note || undefined } : { note: confirm.note || undefined });
    setBusy(false);
    if (!r.ok) return toast(r.data?.message || errText(r), 'bad');
    toast(action === 'confirm' ? 'Confirmed and applied.' : 'Cancelled.'); setConfirm(null); reload();
  };
  const op = d.budget.operational;
  return <div class="stack">
    <PageHeader title="Schedules & modes" sub='How often each part of the platform is updated. "Monthly" means inside the monthly cycle — the default for everything except daily news. Running something more often is proposed by an Administrator and confirmed by a Super Administrator with the cost estimate; a change that does not fit the budget is refused.'
      actions={<Button onClick={reload}><Icon name="refresh" size={15} />Refresh</Button>} />
    {d.demo && <p class="muted" role="note" style="margin:0"><strong>Sample data</strong> (demo build): invented figures, nothing is live.</p>}
    <p class="muted" style="margin:0">Operational AI this month: {usd(op.spentUsd)} spent, {usd(op.reservedUsd)} reserved, {usd(op.remainingUsd)} remaining of {usd(op.capUsd)} (safety margin {usd(op.safetyMarginUsd)}). Shares: {d.budget.shares.map((s) => `${s.key} ${usd(s.remainingUsd)} of ${usd(s.limitUsd)}`).join(' · ')}.</p>

    {d.pending?.length > 0 && <section class="card"><div class="card__head"><h2>Waiting for a Super Administrator</h2><Pill tone="new">{d.pending.length}</Pill></div><div class="card__body">
      <div class="table-wrap"><table class="t"><thead><tr><th scope="col">Target</th><th scope="col">Change</th><th scope="col" style="text-align:right">Additional cost</th><th scope="col">Proposed by</th><th scope="col"></th></tr></thead>
        <tbody>{d.pending.map((c) => <tr><td>{c.target_label ?? c.target_id}</td><td>{FREQ[c.current_frequency]} → {FREQ[c.proposed_frequency]}</td><td style="text-align:right">{usd(c.estimate?.additional?.totalUsd)}</td>
          <td>{c.proposed_by}, {fmtDateTime(c.proposed_at)}<br /><span class="muted">{c.reason}</span></td><td><Button size="sm" onClick={() => setConfirm({ change: c, phrase: '', note: '' })}>Review…</Button></td></tr>)}</tbody></table></div>
    </div></section>}

    <Tabs value={type} onChange={setType} tabs={TYPES.map(([id, label]) => ({ id, label }))} />
    <section class="card"><div class="card__body">
      {!d.targets.length ? <p class="muted" style="margin:0">Nothing listed.</p> : <div class="table-wrap"><table class="t">
        <thead><tr><th scope="col">Target</th><th scope="col">Mode</th><th scope="col">Frequency</th><th scope="col" style="text-align:right">Runs a month</th><th scope="col" style="text-align:right">AI per run</th><th scope="col">Last interim run</th><th scope="col"></th></tr></thead>
        <tbody>{d.targets.map((t) => <tr><td>{t.label}{t.enabled === false && <> <Pill>tasks off</Pill></>}{t.locked && <><br /><span class="muted">{t.locked}</span></>}</td><td><Pill tone={t.mode === 'A' ? 'info' : t.mode === 'B' ? 'ok' : 'off'}>{t.mode}</Pill></td>
          <td>{t.frequencyLabel}</td><td style="text-align:right">{t.runsPerMonth}</td><td style="text-align:right">{usd(t.perRun.aiUsd)}</td><td>{t.lastRunAt ? fmtDateTime(t.lastRunAt) : '—'}</td>
          <td>{!t.locked && <Button size="sm" onClick={() => setEdit({ target: t, frequency: t.frequency, customDays: t.customDays ?? 30, reason: '', estimate: null })}>Change…</Button>}</td></tr>)}</tbody></table></div>}
    </div></section>

    {modes && <section class="card"><div class="card__head"><h2>Operating modes</h2></div><div class="card__body stack">
      <p class="muted" style="margin:0">{modes.rule}</p>
      <div class="table-wrap"><table class="t"><thead><tr><th scope="col">AI task</th><th scope="col">Mode</th><th scope="col">On</th></tr></thead>
        <tbody>{modes.tasks.map((x) => <tr><td>{x.task}</td><td>{x.mode}</td><td>{x.enabled ? 'yes' : 'no'}</td></tr>)}</tbody></table></div>
      <div class="table-wrap"><table class="t"><thead><tr><th scope="col">Scheduled job</th><th scope="col">Mode</th></tr></thead>
        <tbody>{modes.jobs.map((x) => <tr><td>{x.name}</td><td>{x.mode}</td></tr>)}</tbody></table></div>
    </div></section>}

    <Dialog open={!!edit} wide title={edit ? `Frequency: ${edit.target.label}` : ''} onClose={() => setEdit(null)}
      footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button variant="primary" loading={busy} disabled={!edit?.estimate || (edit?.reason ?? '').trim().length < 3 || (edit?.estimate?.increase && !edit?.estimate?.permitted)} onClick={propose}>
        {edit?.estimate?.increase ? 'Propose (needs a Super Administrator)' : 'Apply'}</Button></>}>
      {edit && <div class="stack">
        <div class="row" style="gap:12px; flex-wrap:wrap">
          <Field label="Frequency"><select class="input" value={edit.frequency} onChange={(e) => estimate({ ...edit, frequency: e.currentTarget.value })}>{d.frequencies.map((f) => <option value={f}>{FREQ[f]}</option>)}</select></Field>
          {edit.frequency === 'custom' && <Field label="Every N days"><input class="input" type="number" min="1" max="366" value={edit.customDays} onInput={(e) => setEdit({ ...edit, customDays: Number(e.currentTarget.value) })} onBlur={() => estimate(edit)} style="width:100px" /></Field>}
        </div>
        {edit.frequency === edit.target.frequency ? <p class="muted" style="margin:0">Choose a different frequency to see its cost estimate.</p> : <EstimateView e={edit.estimate} />}
        <Field label="Reason (kept with the record)" hint="At least 3 characters."><textarea class="input" rows={2} value={edit.reason} onInput={(e) => setEdit({ ...edit, reason: e.currentTarget.value })} /></Field>
      </div>}
    </Dialog>

    <Dialog open={!!confirm} wide title="Confirm a schedule cost increase" onClose={() => setConfirm(null)}
      footer={<><Button variant="ghost" onClick={() => decide('cancel')} disabled={busy}>Reject the proposal</Button><Button variant="primary" loading={busy} disabled={!d.canConfirm || confirm?.phrase !== d.confirmPhrase} onClick={() => decide('confirm')}>Confirm</Button></>}>
      {confirm && <div class="stack">
        <p style="margin:0"><strong>{confirm.change.target_label}</strong>: proposed by {confirm.change.proposed_by} — “{confirm.change.reason}”. The estimate is computed again when you confirm.</p>
        <EstimateView e={confirm.change.estimate} />
        {!d.canConfirm && <p role="alert" style="margin:0">Only a Super Administrator can confirm a change that increases frequency or cost.</p>}
        <Field label={`Type "${d.confirmPhrase}" to confirm`}><input class="input" value={confirm.phrase} onInput={(e) => setConfirm({ ...confirm, phrase: e.currentTarget.value })} /></Field>
        <Field label="Note (optional)"><input class="input" value={confirm.note} onInput={(e) => setConfirm({ ...confirm, note: e.currentTarget.value })} /></Field>
      </div>}
    </Dialog>
  </div>;
}
