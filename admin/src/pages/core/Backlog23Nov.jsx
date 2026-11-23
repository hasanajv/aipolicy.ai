// Admin pages of the backend parts built on 23 Nov 2026 (all internal; no public wording):
//   AiTasks        Settings → AI tasks (M4.7): per-task model and limits, AI outputs kept apart. Area automation.
//                  The master control (pause, daily and monthly ceiling) is shown read-only: it is changed only on the
//                  AI & automation page. AI stays paused.
//   LegalStatus    Intelligence Hub → Legal status (M2.5): the brief's status derived next to the native one;
//                  ambiguous records mapped by a person with a note. Area hub.
//   SearchSynonyms Sources & datasets → Search synonyms (M5.7): proposed / approved / withdrawn. Area datasets.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, toast, errText, fmtDateTime } from '../../ui.jsx';

const usd = (v) => (v == null ? '—' : `$${Number(v).toFixed(v < 1 ? 3 : 2)}`);
const lim = (v, f = (x) => x) => (v == null ? <span class="muted">none</span> : f(v));

function TaskDialog({ t, onClose, onDone }) {
  const [f, setF] = useState({ enabled: t.enabled, openai_model: t.openai_model ?? '', max_output_tokens: t.max_output_tokens ?? '', daily_usd: t.daily_usd ?? '', monthly_usd: t.monthly_usd ?? '', max_calls_per_day: t.max_calls_per_day ?? '', reason: '' });
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const num = (v) => (v === '' || v == null ? null : Number(v));
  const save = async () => {
    setBusy(true); setErr('');
    const r = await api('PUT', `/automation/ai/tasks/${encodeURIComponent(t.task)}`, { enabled: f.enabled, openai_model: f.openai_model.trim() || null, max_output_tokens: num(f.max_output_tokens),
      daily_usd: num(f.daily_usd), monthly_usd: num(f.monthly_usd), max_calls_per_day: num(f.max_calls_per_day), reason: f.reason.trim() });
    setBusy(false);
    if (!r.ok) return setErr(r.data?.message || (r.data?.issues ?? []).join('; ') || errText(r));
    toast('Saved.'); onDone();
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.currentTarget.value });
  return <Dialog open onClose={onClose} title={`AI task ${t.task}`} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={f.reason.trim().length < 3} onClick={save}>Save</Button></>}>
    <p class="muted" style="margin-top:0">{t.label}. A task limit can only refuse more calls, never allow more: the master control applies first.</p>
    <Field label="Task switched on"><label class="row" style="gap:8px"><input type="checkbox" checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.currentTarget.checked })} /> On (off: this task is refused; other tasks continue)</label></Field>
    <div class="grid grid--2">
      <Field label="OpenAI model (optional)" hint="Must have a price in AI costs → Prices."><input class="input" value={f.openai_model} onInput={set('openai_model')} placeholder="server default" /></Field>
      <Field label="Output tokens at most (optional)"><input class="input" type="number" min={100} max={64000} value={f.max_output_tokens} onInput={set('max_output_tokens')} /></Field>
      <Field label="Daily limit, US$ (optional)"><input class="input" type="number" min={0} step="0.01" value={f.daily_usd} onInput={set('daily_usd')} /></Field>
      <Field label="Monthly limit, US$ (optional)"><input class="input" type="number" min={0} step="0.01" value={f.monthly_usd} onInput={set('monthly_usd')} /></Field>
      <Field label="Calls per day at most (optional)"><input class="input" type="number" min={0} value={f.max_calls_per_day} onInput={set('max_calls_per_day')} /></Field>
    </div>
    <Field label="Reason (required)"><input class="input" maxLength={500} value={f.reason} onInput={set('reason')} /></Field>
    {err && <p class="err-text">{err}</p>}
  </Dialog>;
}

export function AiTasks() {
  const { data, loading, reload } = useLoad('/automation/ai/tasks');
  const { data: ops } = useLoad('/automation/ai/operations');
  const [edit, setEdit] = useState(null);
  if (loading && !data) return <div class="card"><Loading rows={8} /></div>;
  if (!data) return <div class="card"><Empty title="Not available" /></div>;
  const c = data.control;
  return <div class="stack">
    <PageHeader title="AI tasks" sub="Per-task model and limits, and AI outputs kept apart from the records (M4.7)." />
    <section class="card card__pad"><dl class="kv">
      <div><dt>AI (master control)</dt><dd><strong>{c.paused ? 'Paused: no AI call is made' : 'On'}</strong> <span class="muted">· changed only on AI & automation</span></dd></div>
      <div><dt>Ceilings for all AI</dt><dd>daily {usd(c.dailyUsd)} · monthly {usd(c.monthlyUsd)} · spent today {usd(c.spentTodayUsd)} · this month {usd(c.spentMonthUsd)}</dd></div>
    </dl>{data.notes.map((n) => <p class="muted" style="margin:4px 0 0; font-size:13px">{n}</p>)}</section>
    <section class="card"><div class="table-wrap"><table class="table"><thead><tr><th>Task</th><th>Area</th><th>On</th><th>Model</th><th>Tokens</th><th>Daily</th><th>Monthly</th><th>Calls/day</th><th>Spent today / month</th><th /></tr></thead>
      <tbody>{data.tasks.map((t) => <tr><td><strong>{t.task}</strong><div class="muted" style="font-size:12.5px">{t.label}</div></td><td>{t.area}</td><td>{t.enabled ? 'Yes' : <strong>Off</strong>}</td>
        <td>{lim(t.openai_model)}</td><td>{lim(t.max_output_tokens)}</td><td>{lim(t.daily_usd, usd)}</td><td>{lim(t.monthly_usd, usd)}</td><td>{lim(t.max_calls_per_day)}</td>
        <td>{usd(t.usage.dayUsd)} / {usd(t.usage.monthUsd)} <span class="muted">({t.usage.dayCalls} today)</span></td><td><Button size="sm" onClick={() => setEdit(t)}>Change</Button></td></tr>)}</tbody></table></div></section>
    <section class="card card__pad"><h2 style="margin-top:0">AI outputs (kept apart from records)</h2>
      {!ops ? <Loading rows={2} /> : !ops.items.length ? <Empty title="No AI output" text="Nothing is recorded while AI is paused." /> :
        <ul>{ops.items.map((o) => <li><strong>{o.task}</strong> · {o.subject_type} {o.subject_id} {o.field ? `· ${o.field}` : ''} · {o.state} · {fmtDateTime(o.created_at)}</li>)}</ul>}</section>
    {!!data.history.length && <section class="card card__pad"><h2 style="margin-top:0">Changes</h2><ul>{data.history.map((h) => <li>{fmtDateTime(h.changed_at)} · {h.changed_by} · <strong>{h.task}</strong>: {h.reason}</li>)}</ul></section>}
    {edit && <TaskDialog t={edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); reload(); }} />}
  </div>;
}

function MapDialog({ item, vocab, onClose, onDone }) {
  const [s, setS] = useState(item.legal_status_brief ?? item.derived_status ?? ''), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const save = async () => {
    setBusy(true); setErr('');
    const r = await api('POST', `/intel/legal-status/${item.id}/mapping`, { brief_status: s, note: note.trim() });
    setBusy(false);
    if (!r.ok) return setErr(r.data?.message || errText(r));
    toast('Mapped.'); onDone();
  };
  return <Dialog open onClose={onClose} title="Map the legal status" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={!s || note.trim().length < 3} onClick={save}>Save mapping</Button></>}>
    <p style="margin-top:0"><strong>{item.title}</strong> · recorded status <code>{item.native_status ?? 'none'}</code></p>
    <ul class="muted">{item.reasons.map((x) => <li>{x}</li>)}</ul>
    <Field label="Brief status"><select class="select" value={s} onChange={(e) => setS(e.currentTarget.value)}><option value="">Choose…</option>{Object.entries(vocab).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>
    <Field label="Note (required)" hint="Why, with the official source. The recorded (native) status is not changed."><textarea class="input" rows={3} value={note} onInput={(e) => setNote(e.currentTarget.value)} /></Field>
    {err && <p class="err-text">{err}</p>}
  </Dialog>;
}

export function LegalStatus() {
  const [all, setAll] = useState(false);
  const { data, loading, reload } = useLoad(`/intel/legal-status?awaiting=${all ? 0 : 1}`);
  const [edit, setEdit] = useState(null), [busy, setBusy] = useState(false);
  if (loading && !data) return <div class="card"><Loading rows={8} /></div>;
  if (!data) return <div class="card"><Empty title="Not available" /></div>;
  const S = data.summary, V = S.vocabulary;
  const derive = async () => { setBusy(true); const r = await api('POST', '/intel/legal-status/sync'); setBusy(false); if (!r.ok) return toast(errText(r), 'err'); toast(`Derived for ${r.data.records} records.`); reload(); };
  return <div class="stack">
    <PageHeader title="Legal status (brief vocabulary)" sub="Derived next to the recorded status by written rules (M2.5). Ambiguous records wait for a person. Internal: nothing is shown publicly until the owner approves the labels."
      actions={<Button loading={busy} onClick={derive}>Derive now</Button>} />
    <section class="card card__pad"><dl class="kv">
      <div><dt>Records</dt><dd>{S.total} · ambiguous {S.ambiguous} · waiting for a person {S.awaiting} (published {S.awaiting_published}) · mapping out of date {S.stale}</dd></div>
      <div><dt>Derived</dt><dd>{fmtDateTime(S.derived_at)}</dd></div>
    </dl>
      <p class="muted" style="font-size:13px">{S.by.map((b) => `${V[b.status] ?? b.status} (${b.basis ?? '—'}): ${b.n}`).join(' · ')}</p>
      <label class="row" style="gap:8px"><input type="checkbox" checked={all} onChange={(e) => setAll(e.currentTarget.checked)} /> Show every record (not only those waiting)</label></section>
    <section class="card">{!data.items.length ? <Empty title="Nothing waiting" text="Every ambiguous record has been mapped by a person." /> :
      <div class="table-wrap"><table class="table"><thead><tr><th>Record</th><th>Recorded status</th><th>Brief status</th><th>Basis</th><th>Why ambiguous</th><th /></tr></thead>
        <tbody>{data.items.map((i) => <tr><td><a href={`#/hub/records/${i.id}`}>{i.title}</a><div class="muted" style="font-size:12.5px">{i.country ?? 'International'} · {i.kind} · {i.record_state}</div></td>
          <td><code>{i.native_status ?? 'none'}</code></td><td>{V[i.legal_status_brief] ?? '—'}</td><td>{i.basis ?? '—'}{i.mapping_stale ? ' (mapping out of date)' : ''}</td>
          <td>{i.reasons.join('; ') || '—'}</td><td><Button size="sm" onClick={() => setEdit(i)}>Map</Button></td></tr>)}</tbody></table></div>}</section>
    {edit && <MapDialog item={edit} vocab={V} onClose={() => setEdit(null)} onDone={() => { setEdit(null); reload(); }} />}
  </div>;
}

export function SearchSynonyms() {
  const { data, loading, reload } = useLoad('/datasets/search-synonyms');
  const [f, setF] = useState({ term: '', expands_to: '', language: '' }), [busy, setBusy] = useState(false);
  if (loading && !data) return <div class="card"><Loading rows={6} /></div>;
  if (!data) return <div class="card"><Empty title="Not available" /></div>;
  const add = async () => { setBusy(true); const r = await api('POST', '/datasets/search-synonyms', { term: f.term.trim(), expands_to: f.expands_to.trim(), language: f.language.trim() || null }); setBusy(false); if (!r.ok) return toast(errText(r), 'err'); setF({ term: '', expands_to: '', language: '' }); reload(); };
  const state = async (i, s) => { const note = prompt(s === 'approved' ? 'Why approve? (required)' : 'Why withdraw? (required)'); if (!note || note.trim().length < 3) return; const r = await api('POST', `/datasets/search-synonyms/${i.id}/state`, { state: s, note: note.trim() }); if (!r.ok) return toast(errText(r), 'err'); reload(); };
  return <div class="stack">
    <PageHeader title="Search synonyms" sub={`M5.7. ${data.note}`} />
    <section class="card card__pad"><div class="grid grid--3">
      <Field label="Term"><input class="input" value={f.term} onInput={(e) => setF({ ...f, term: e.currentTarget.value })} placeholder="GDPR" /></Field>
      <Field label="Also search for"><input class="input" value={f.expands_to} onInput={(e) => setF({ ...f, expands_to: e.currentTarget.value })} placeholder="General Data Protection Regulation" /></Field>
      <Field label="Language (optional)"><input class="input" maxLength={3} value={f.language} onInput={(e) => setF({ ...f, language: e.currentTarget.value })} placeholder="en" /></Field>
    </div><Button loading={busy} disabled={f.term.trim().length < 2 || f.expands_to.trim().length < 2} onClick={add}>Propose</Button></section>
    <section class="card"><div class="table-wrap"><table class="table"><thead><tr><th>Term</th><th>Also searches for</th><th>State</th><th>Proposed</th><th>Approved</th><th /></tr></thead>
      <tbody>{data.items.map((i) => <tr><td><strong>{i.term}</strong>{i.language ? <span class="muted"> · {i.language}</span> : null}</td><td>{i.expands_to}{i.note ? <div class="muted" style="font-size:12.5px">{i.note}</div> : null}</td>
        <td>{i.state}</td><td>{i.proposed_by} · {fmtDateTime(i.proposed_at)}</td><td>{i.approved_by ? `${i.approved_by} · ${fmtDateTime(i.approved_at)}` : '—'}</td>
        <td>{i.state !== 'approved' && <Button size="sm" onClick={() => state(i, 'approved')}>Approve</Button>} {i.state !== 'withdrawn' && <Button size="sm" variant="ghost" onClick={() => state(i, 'withdrawn')}>Withdraw</Button>}</td></tr>)}</tbody></table></div></section>
  </div>;
}
