// aipolicy Monthly → Settings (ranking weights, schedule, models, budget), prompts, and sender deliverability.
import { useEffect, useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Field, Icon, fmtDateTime, toast } from '../../ui.jsx';
import { DIMS, msg } from './common.jsx';

function Block({ title, sub, value, onSave, locked, children }) {
  return (
    <section class="card card__pad stack">
      <div><h2 class="nr-h" style="margin:0">{title}</h2>{sub && <p class="muted" style="margin:4px 0 0; font-size:13px">{sub}</p>}</div>
      {children}
      {locked ? <p class="muted" style="margin:0; font-size:12.5px"><Icon name="lock" size={13} /> Only admins change this.</p> : <div><Button variant="primary" onClick={() => onSave(value)}>Save</Button></div>}
    </section>
  );
}

export function WeeklySettings({ me }) {
  const { data, loading, reload } = useLoad('/newsletter/settings');
  const [s, setS] = useState(null);
  useEffect(() => { if (data) setS(JSON.parse(JSON.stringify(data.settings))); }, [data]);
  if (loading && !data) return <div class="card"><Loading rows={8} /></div>;
  if (!s) return <div class="card"><Empty title="Could not load the settings" /></div>;
  const admin = me.role === 'admin';
  const save = (key) => async (v) => { const r = await api('PUT', `/newsletter/settings/${key}`, v); if (!r.ok) return toast(r.data?.issues?.join('; ') || msg(r), 'bad'); toast('Saved'); reload(); };
  const upd = (key, k, v) => setS({ ...s, [key]: { ...s[key], [k]: v } });
  const total = Object.values(s.weights).reduce((a, b) => a + Number(b || 0), 0);
  const nn = (v) => (v === '' ? null : Number(v));
  return (
    <div class="stack">
      <PageHeader title="Newsletter settings" sub="How editions are ranked, when they are prepared, which models write them and how much they may cost. Approval is always required to send." />
      <Block title="Ranking weights" sub={`How much each dimension counts when developments are ranked. They are normalised, so they need not add up to 100 (now ${total}).`} value={s.weights} onSave={save('weights')}>
        <div class="grid grid--2">{Object.entries(DIMS).map(([k, l]) => <Field label={l}><input class="input" type="number" min="0" max="100" value={s.weights[k]} onInput={(e) => upd('weights', k, Number(e.currentTarget.value))} /></Field>)}</div>
      </Block>
      <Block title="Schedule and automatic sending" sub="aipolicy Monthly is drafted by itself once a monthly update has finished and you have decided its databases, checked, and — with “Send automatically” on — sent by itself on the send day and time after the review window. During the window you can open, edit, pause or cancel it. With it off, an edition is sent only after an admin approves it." value={s.schedule} onSave={save('schedule')}>
        <div class="grid grid--2">
          <Field label="Frequency"><input class="input" value="Monthly" disabled /></Field>
          <Field label="Draft after each monthly update"><select class="select" value={String(s.schedule.afterMonthlyUpdate)} onChange={(e) => upd('schedule', 'afterMonthlyUpdate', e.currentTarget.value === 'true')}><option value="true">Yes</option><option value="false">No</option></select></Field>
          <Field label="Also prepare on a day of the month" hint="Optional; for the period since the previous monthly edition."><select class="select" value={s.schedule.monthDay ?? ''} onChange={(e) => upd('schedule', 'monthDay', nn(e.currentTarget.value))}><option value="">No</option>{Array.from({ length: 28 }, (_, i) => <option value={i + 1}>Day {i + 1}</option>)}</select></Field>
          <Field label="Preparation time on that day (UTC)"><input class="input" type="time" value={s.schedule.prepareAt} onInput={(e) => upd('schedule', 'prepareAt', e.currentTarget.value)} /></Field>
          <Field label="Send automatically" hint="Owner decision of 25 Nov 2026: on. Administrators change it."><select class="select" value={String(s.schedule.autoSend ?? true)} onChange={(e) => upd('schedule', 'autoSend', e.currentTarget.value === 'true')}><option value="true">On: sent by itself after the review window</option><option value="false">Off: sent only after an admin approves it</option></select></Field>
          <Field label="Review window (hours)" hint="How long after the draft is ready you can open, edit, pause or cancel it before it is sent. Default 48."><input class="input" type="number" min="1" max="720" value={s.schedule.reviewHours ?? 48} onInput={(e) => upd('schedule', 'reviewHours', Number(e.currentTarget.value))} /></Field>
          <Field label="Send day" hint="The day of the month it is sent on; “First possible day” = the first send time after the review window."><select class="select" value={s.schedule.sendDay ?? ''} onChange={(e) => upd('schedule', 'sendDay', nn(e.currentTarget.value))}><option value="">First possible day</option>{Array.from({ length: 28 }, (_, i) => <option value={i + 1}>Day {i + 1}</option>)}</select></Field>
          <Field label="Send time (UTC)" hint="The time of day it is sent (and suggested when you schedule an edition yourself)."><input class="input" type="time" value={s.schedule.sendAt} onInput={(e) => upd('schedule', 'sendAt', e.currentTarget.value)} /></Field>
          <Field label="Target length (pages)"><input class="input" type="number" min="2" max="6" value={s.schedule.targetPages} onInput={(e) => upd('schedule', 'targetPages', Number(e.currentTarget.value))} /></Field>
          <Field label="E-mail admins when a draft is ready"><select class="select" value={String(s.schedule.notify)} onChange={(e) => upd('schedule', 'notify', e.currentTarget.value === 'true')}><option value="true">Yes</option><option value="false">No</option></select></Field>
        </div>
      </Block>
      <Block title="Models" sub="An economical model ranks; the writing model writes the edition in one call; a more capable model is used only for unusually large editions, if you set one." value={s.models} onSave={save('models')} locked={!admin}>
        <div class="grid grid--2">
          <Field label="Ranking model"><input class="input" disabled={!admin} value={s.models.select ?? ''} onInput={(e) => upd('models', 'select', e.currentTarget.value || null)} /></Field>
          <Field label="Writing model"><input class="input" disabled={!admin} value={s.models.write ?? ''} onInput={(e) => upd('models', 'write', e.currentTarget.value || null)} /></Field>
          <Field label="Model for complex editions (optional)"><input class="input" disabled={!admin} value={s.models.complex ?? ''} onInput={(e) => upd('models', 'complex', e.currentTarget.value || null)} /></Field>
          <Field label="Most AI calls per edition"><input class="input" type="number" disabled={!admin} value={s.models.maxCalls} onInput={(e) => upd('models', 'maxCalls', Number(e.currentTarget.value))} /></Field>
          <Field label="Longest answer (tokens)"><input class="input" type="number" disabled={!admin} value={s.models.maxOutputTokens} onInput={(e) => upd('models', 'maxOutputTokens', Number(e.currentTarget.value))} /></Field>
          <Field label="Fall back to another provider"><select class="select" disabled={!admin} value={String(s.models.fallback)} onChange={(e) => upd('models', 'fallback', e.currentTarget.value === 'true')}><option value="false">No (cost control)</option><option value="true">Yes</option></select></Field>
        </div>
      </Block>
      <Block title="Budget" sub="Checked on the server before every newsletter AI call. Empty means no limit." value={s.budget} onSave={save('budget')} locked={!admin}>
        <div class="grid grid--2">
          <Field label="Per edition (US dollars)"><input class="input" type="number" step="0.1" disabled={!admin} value={s.budget.perEditionUsd ?? ''} onInput={(e) => upd('budget', 'perEditionUsd', nn(e.currentTarget.value))} /></Field>
          <Field label="Per month (US dollars)"><input class="input" type="number" step="1" disabled={!admin} value={s.budget.monthlyUsd ?? ''} onInput={(e) => upd('budget', 'monthlyUsd', nn(e.currentTarget.value))} /></Field>
        </div>
      </Block>
      <Prompts />
    </div>
  );
}

function Prompts() {
  const [name, setName] = useState('weekly-editor');
  const { data, reload } = useLoad(`/newsletter/prompts/${name}`);
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => { if (data) setText(data.current.text); }, [data]);
  const save = async () => { const r = await api('POST', `/newsletter/prompts/${name}`, { text, note: note || undefined }); if (!r.ok) return toast(msg(r), 'bad'); toast(`Saved as version ${r.data.version}; used from the next edition`); setNote(''); reload(); };
  const activate = async (v) => { const r = await api('POST', `/newsletter/prompts/${name}`, { activate: v }); if (!r.ok) return toast(msg(r), 'bad'); toast(v == null ? 'Back to the file version' : `Version ${v} is active`); reload(); };
  return (
    <section class="card card__pad stack">
      <div class="row" style="justify-content:space-between; gap:8px; flex-wrap:wrap"><h2 class="nr-h" style="margin:0">Prompts</h2>
        <div class="chips" role="group" aria-label="Prompt">{[['weekly-editor', 'Editor (writing)'], ['weekly-selector', 'Selector (ranking)']].map(([k, l]) => <button type="button" class="chip" aria-pressed={name === k} onClick={() => setName(k)}>{l}</button>)}</div></div>
      <p class="muted" style="margin:0; font-size:13px">The editorial instructions are yours to change. The technical rules (citations, legal status, approved material only, the output format) are fixed in code and added after this text, so an edit cannot break them.</p>
      {data && <p style="margin:0; font-size:13px">Active: {data.current.source === 'admin' ? `version ${data.current.number}` : 'the file version'}.</p>}
      <textarea class="input" rows={16} value={text} onInput={(e) => setText(e.currentTarget.value)} style="font-family:var(--mono, monospace); font-size:13px" />
      <div class="row" style="gap:8px; flex-wrap:wrap"><input class="input" style="flex:1; min-width:200px" placeholder="What you changed" value={note} onInput={(e) => setNote(e.currentTarget.value)} />
        <Button variant="primary" disabled={!data || text === data.current.text || text.trim().length < 200} onClick={save}>Save as a new version</Button></div>
      {data?.versions?.length > 0 && <ul class="wk-list">{data.versions.map((v) => <li>v{v.version} by {v.created_by}, {fmtDateTime(v.created_at)}{v.note ? ` — ${v.note}` : ''} {v.active ? <span class="pill pill--ok">active</span> : <Button size="sm" variant="ghost" onClick={() => activate(v.version)}>Use this version</Button>}</li>)}
        {data.current.source === 'admin' && <li><Button size="sm" variant="ghost" onClick={() => activate(null)}>Go back to the file version</Button></li>}</ul>}
    </section>
  );
}

export function Deliverability() {
  const { data, loading, reload } = useLoad('/newsletter/deliverability');
  if (loading && !data) return <div class="card"><Loading rows={5} /></div>;
  if (!data) return <div class="card"><Empty title="Could not check" /></div>;
  const Row = ({ label, value, ok, missing }) => <div class={`wk-dns ${ok ? 'is-ok' : 'is-missing'}`}><div><Icon name={ok ? 'check' : 'alert'} size={16} /><strong>{label}</strong></div>
    {ok ? <code>{value}</code> : <p style="margin:4px 0 0">{missing}</p>}</div>;
  return (
    <div class="stack">
      <PageHeader title="Deliverability" sub="Whether mailboxes can verify that newsletters really come from you. Looked up in DNS just now." actions={<Button onClick={reload}><Icon name="refresh" size={15} />Check again</Button>} />
      {!data.domain ? <div class="notice notice--warn"><Icon name="alert" size={18} /><span>{data.note}</span></div> : <section class="card card__pad stack">
        <p style="margin:0">Sender domain: <strong>{data.domain}</strong> · checked {fmtDateTime(data.checkedAt)} · {data.smtp ? 'a mail server is configured' : <strong>no mail server is configured (SMTP_URL): e-mails are only logged</strong>}</p>
        <Row label="SPF" ok={!!data.spf} value={data.spf} missing="No SPF record. Add the TXT record your mail provider gives you (it starts with v=spf1) to the domain, so receiving servers know which servers may send for it." />
        {data.dkim !== undefined ? <Row label={`DKIM (selector ${data.dkimSelector})`} ok={!!data.dkim} value={data.dkim} missing={`No DKIM key found at ${data.dkimSelector}._domainkey.${data.domain}. Add the DKIM record from your mail provider; it lets receivers check that messages were not altered.`} />
          : <div class="wk-dns is-missing"><div><Icon name="info" size={16} /><strong>DKIM</strong></div><p style="margin:4px 0 0">{data.note}</p></div>}
        <Row label="DMARC" ok={!!data.dmarc} value={data.dmarc} missing={`No DMARC record at _dmarc.${data.domain}. Add one (starting with v=DMARC1) to tell receivers what to do with mail that fails SPF and DKIM, and where to send reports.`} />
      </section>}
      <section class="card card__pad"><h2 class="nr-h">Bounces and complaints</h2>
        <p style="margin:0; font-size:13.5px">Your mail provider reports them to <code>/v1/newsletter/mail-events</code> with the shared secret in MAIL_WEBHOOK_SECRET. A complaint or permanent bounce removes the address and keeps a scrambled fingerprint so it is never e-mailed again. Every e-mail carries a one-click unsubscribe link and header.</p></section>
    </div>
  );
}
