// Research → Research Assistant (owner, 25 Nov 2026: "make sure I see where the Research Assistant is and if he is feeding
// itself with platform databases, too"): what it is, where it is on the website, its status (guided mode on; AI answers
// off), "Data it uses" — every platform database it reads, with the PUBLISHED records it can see now (GET
// /automation/research-assistant/sources) — and its usage, counts only. Formerly Settings → Research assistant: "Ask aipolicy" (in build; docs/RESEARCH-ASSISTANT.md §6). Area automation
// (administrators). Usage counts only (no question, filter, reader or session content), the AI answering mode's state
// (read-only: it is the task ask_aipolicy on AI tasks, under the owner's master control), and the switch that hides the page.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, toast, errText, fmtDateTime, Pill, ago } from '../../ui.jsx';
import { num } from '../intel/common.jsx';

const FILTER = { jurisdiction: 'jurisdiction', year: 'year', sector: 'sector', words: 'words' };
const LIMIT = { aggregate_only: 'aggregate figures only', not_record_based: 'not record-based', no_sector_field: 'no sector field', no_code_for_sector: 'no sector codes', no_records_published: 'nothing published yet' };
/** The "Data it uses" panel: every database the assistant reads and what it can see of each. */
function DataItUses() {
  const { data, loading, reload } = useLoad('/automation/research-assistant/sources');
  if (loading && !data) return <section class="card"><Loading rows={5} /></section>;
  if (!data) return <section class="card"><Empty title="Could not load the databases it reads"><Button onClick={reload}>Try again</Button></Empty></section>;
  const total = data.datasets.reduce((a, d) => a + (d.published ?? 0), 0);
  return <section class="card" aria-labelledby="ra-data"><div class="card__head"><h2 id="ra-data">Data it uses</h2><span class="muted" style="font-size:13px">Counted live {ago(data.generated_at)}</span></div>
    <div class="card__pad stack" style="gap:8px">
      <p style="margin:0"><Pill tone="ok">Published records only</Pill> It reads {data.datasets.length} platform databases — {num(total)} published records in all, counted the moment you open this page. Records in review, held, rejected or withdrawn are never seen.</p>
      <p class="muted" style="margin:0; font-size:13px">Word search: the public search index{data.search_sync ? `, last refreshed ${ago(data.search_sync.at)}${data.search_sync.ok === false ? ' (the last refresh failed: see Jobs)' : ''}` : ', refreshed every few minutes'}.</p>
    </div>
    <div class="table-wrap table-wrap--sticky" tabIndex={0} role="region" aria-label="Databases the research assistant reads"><table class="t t--sticky"><thead><tr><th>Database</th><th>Published records it can see</th><th>It can filter by</th><th>Word search</th><th>Limits</th></tr></thead>
      <tbody>{data.datasets.map((d) => <tr><td><strong>{d.name}</strong></td><td>{d.published == null ? <span class="muted">aggregate only</span> : num(d.published)}</td>
        <td>{d.lists_records ? d.filters.map((f) => FILTER[f] ?? f).join(', ') || '—' : <span class="muted">—</span>}</td>
        <td>{d.word_search.documents ? <>{num(d.word_search.documents)} <span class="muted" style="font-size:12px">indexed {ago(d.word_search.last_indexed_at)}</span></> : <span class="muted">—</span>}</td>
        <td class="muted" style="font-size:12.5px">{d.limits.map((l) => LIMIT[l] ?? l).join(', ') || '—'}</td></tr>)}</tbody></table></div>
    <div class="card__pad">{data.notes.map((n) => <p class="muted" style="margin:0 0 4px; font-size:13px">{n}</p>)}</div>
  </section>;
}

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
    <PageHeader title="Research Assistant" sub="“Ask aipolicy” (in build) on the website: a researcher writes what they want to study; written keyword rules (no AI) map it to the platform’s databases, and the answer counts, compares and lists their published records with sources and citations."
      actions={<><a class="btn btn--secondary" href={`https://aipolicy.ai${P.url}`} target="_blank" rel="noopener noreferrer">Open it on the website</a><Button onClick={() => setAsk(!P.visible)}>{P.visible ? 'Hide the page' : 'Show the page'}</Button></>} />
    <div class="grid grid--3">
      <div class="card card__pad stat"><span>Where it is</span><strong style="font-size:17px">{P.visible ? 'On the website' : 'Hidden'}</strong><small class="muted">{P.url} · linked from the Intelligence Hub and AI Bias pages</small></div>
      <div class="card card__pad stat"><span>Guided mode (no AI)</span><strong style="font-size:17px">{P.visible ? 'On' : 'Off (page hidden)'}</strong><small class="muted">written rules map words to databases</small></div>
      <div class="card card__pad stat"><span>AI answers</span><strong style="font-size:17px">{A.state === 'available' ? 'Could run' : 'Off'}</strong><small class="muted">{STATES[A.state] ?? A.state}</small></div>
    </div>
    <DataItUses />
    <h2 style="font-size:17px; margin:4px 0 0">Usage (counts only)</h2>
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
