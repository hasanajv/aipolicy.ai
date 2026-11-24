// Settings → Research assistant: "Ask aipolicy" (in build; docs/RESEARCH-ASSISTANT.md §6). Area automation
// (administrators). Usage counts only (no question, filter, reader or session content), the AI answering mode's state
// (read-only: it is the task ask_aipolicy on AI tasks, under the owner's master control), and the switch that hides the page.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, toast, errText, fmtDateTime } from '../../ui.jsx';

const EVENTS = { plan: 'Questions mapped', results: 'Results shown', export_csv: 'Exports CSV', export_xlsx: 'Exports Excel', export_json: 'Exports JSON', export_r: 'Exports R',
  session_saved: 'Sessions saved', session_deleted: 'Sessions deleted', answer: 'AI answers given', answer_refused: 'AI answers refused (AI off)' };
const STATES = { available: 'Could run', not_configured: 'No AI provider configured', paused: 'AI is paused (master control)', task_off: 'Task ask_aipolicy is switched off', limit_reached: 'A limit of the task is reached' };

export default function ResearchAssistant() {
  const { data, loading, reload } = useLoad('/automation/research-assistant');
  const [ask, setAsk] = useState(null);
  if (loading && !data) return <div class="card"><Loading rows={6} /></div>;
  if (!data) return <div class="card"><Empty title="Not available" /></div>;
  const u = data.usage, P = data.page, A = data.ai_mode;
  const total = (e) => u.totals.find((t) => t.event === e)?.n ?? 0;
  return <div class="stack">
    <PageHeader title="Research assistant (Ask aipolicy, in build)" sub="Guided research over published data; the AI answering mode is built and stays off. Counts only."
      actions={<Button onClick={() => setAsk(!P.visible)}>{P.visible ? 'Hide the page' : 'Show the page'}</Button>} />
    <section class="card card__pad"><dl class="kv">
      <div><dt>Page</dt><dd><strong>{P.visible ? 'Shown' : 'Hidden'}</strong> · <a href={P.url} target="_blank" rel="noopener">{P.url}</a>{P.updated_at && <span class="muted"> · {P.updated_by}, {fmtDateTime(P.updated_at)}</span>}</dd></div>
      <div><dt>AI answering mode</dt><dd><strong>{STATES[A.state] ?? A.state}</strong> · task {A.task ? (A.task.enabled ? 'on' : 'off') : 'missing'} · AI {A.ai_paused ? 'paused' : 'on'} <span class="muted">· changed on {A.changed_on}</span></dd></div>
      <div><dt>Saved sessions</dt><dd>{u.saved_sessions} by {u.readers_with_sessions} reader account(s) <span class="muted">(content never shown here)</span></dd></div>
    </dl>{data.notes.map((n) => <p class="muted" style="margin:4px 0 0; font-size:13px">{n}</p>)}</section>
    <section class="card"><div class="table-wrap"><table class="table"><thead><tr><th>Last {u.days} days</th><th>Count</th></tr></thead>
      <tbody>{Object.entries(EVENTS).map(([e, l]) => <tr><td>{l}</td><td>{total(e)}</td></tr>)}</tbody></table></div></section>
    {!!u.by_dataset.length && <section class="card"><div class="table-wrap"><table class="table"><thead><tr><th>Database</th><th>Event</th><th>Count</th></tr></thead>
      <tbody>{u.by_dataset.map((r) => <tr><td>{r.dataset}</td><td>{EVENTS[r.event] ?? r.event}</td><td>{r.n}</td></tr>)}</tbody></table></div></section>}
    {!!u.by_day.length && <section class="card"><div class="table-wrap"><table class="table"><thead><tr><th>Day</th><th>Event</th><th>Count</th></tr></thead>
      <tbody>{u.by_day.map((r) => <tr><td>{r.day}</td><td>{EVENTS[r.event] ?? r.event}</td><td>{r.n}</td></tr>)}</tbody></table></div></section>}
    {ask != null && <SwitchDialog visible={ask} onClose={() => setAsk(null)} onDone={() => { setAsk(null); reload(); }} />}
  </div>;
}

function SwitchDialog({ visible, onClose, onDone }) {
  const [reason, setReason] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const save = async () => {
    setBusy(true); setErr('');
    const r = await api('POST', '/automation/research-assistant/page', { visible, reason: reason.trim() });
    setBusy(false);
    if (!r.ok) return setErr(errText(r));
    toast(visible ? 'The page is shown.' : 'The page is hidden.'); onDone();
  };
  return <Dialog open onClose={onClose} title={visible ? 'Show the research assistant page' : 'Hide the research assistant page'} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={reason.trim().length < 3} onClick={save}>{visible ? 'Show' : 'Hide'}</Button></>}>
    <p style="margin-top:0">{visible ? 'The page and its API answer again.' : 'The public API answers "not available"; readers can still list and delete their saved sessions.'}</p>
    <Field label="Reason (required)" hint="Recorded in the activity log."><textarea class="input" rows={3} value={reason} onInput={(e) => setReason(e.currentTarget.value)} /></Field>
    {err && <p class="err-text">{err}</p>}
  </Dialog>;
}
