import { useState, useEffect } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, Icon, fmtDate, fmtDateTime, ago, toast, errText } from '../ui.jsx';
import { Grounding } from './NewsDesk.jsx';

// The Weekly Briefing: about three pages, written by AI every Monday from what the institute has already published
// that week (accepted news stories, approved country-database changes, open studies, published Registry statistics).
// Every sentence cites an item from that data pack. An admin must approve it before it goes to subscribers.
export const BRIEF_STATUS = {
  draft: ['new', 'Waiting for approval'], approved: ['info', 'Approved · scheduled'], sending: ['work', 'Sending'], sent: ['ok', 'Sent'], cancelled: ['off', 'Cancelled'],
};
const Pill = ({ s }) => <span class={`pill pill--${BRIEF_STATUS[s]?.[0] ?? 'off'}`}>{BRIEF_STATUS[s]?.[1] ?? s}</span>;
const KIND = { N: 'News story', P: 'Country database', R: 'Research study', G: 'Registry statistics', T: 'Trend (our figures)', H: 'Intelligence Hub coverage' };
const packItems = (pack) => [...(pack?.N ?? []), ...(pack?.P ?? []), ...(pack?.R ?? []), ...(pack?.G ?? []), ...(pack?.T ?? []), ...(pack?.H ?? [])];
const labelOf = (x) => x?.headline ?? (x?.instrument ? `${x.instrument} (${x.country})` : null) ?? x?.study_open_to_public ?? (x?.id?.[0] === 'T' ? `Our figures: ${x.measure}` : x?.id?.[0] === 'H' ? 'Intelligence Hub: country database coverage' : 'aipolicy Registry: published statistics');

function Steps({ b }) {
  const at = b.status === 'sent' ? 3 : b.status === 'draft' ? 1 : b.status === 'cancelled' ? -1 : 2;
  const items = [['Drafted', `${b.created_by} · ${fmtDate(b.created_at)}`], ['Approved by an admin', b.approved_by ? `${b.approved_by} · ${fmtDate(b.approved_at)}` : 'Needed before sending'], ['Sent', b.sent_at ? `${b.recipients} recipients · ${fmtDateTime(b.sent_at)}` : b.send_after ? `Scheduled ${fmtDateTime(b.send_after)}` : 'Not scheduled']];
  return <ol class="steps" tabIndex={0} aria-label="Progress">{items.map(([t, sub], i) => <li class={i < at ? 'done' : i === at ? 'now' : ''} aria-current={i === at ? 'step' : undefined}><i />{t}<span class="muted" style="font-weight:400">{sub}</span></li>)}</ol>;
}

/** Renders the briefing as subscribers will read it, with numbered sources, from the structured content. */
function Preview({ c, pack }) {
  const byId = new Map(packItems(pack).map((x) => [x.id, x]));
  const order = [];
  const mark = (cites) => cites.map((id) => { if (!order.includes(id)) order.push(id); return `[${order.indexOf(id) + 1}]`; }).join('');
  const body = <>
    <p class="brief__eyebrow">aipolicy · Weekly Briefing</p>
    <h2 class="brief__title">{c.title}</h2>
    <h3>This week in brief</h3>
    <ul>{c.summary.map((s) => <li>{s.text} <sup>{mark(s.cites)}</sup></li>)}</ul>
    {c.sections.map((s) => <section><h3>{s.heading}</h3>{s.intro && <p class="muted">{s.intro}</p>}{s.paragraphs.map((p) => <p>{p.text} <sup>{mark(p.cites)}</sup></p>)}</section>)}
    {!!c.watch.length && <section><h3>Coming up</h3><ul>{c.watch.map((w) => <li><strong>{w.date}</strong> — {w.text} <sup>{mark(w.cites)}</sup></li>)}</ul></section>}
  </>;
  return <div class="brief">{body}<h3>Sources</h3><ol class="brief__sources">{order.map((id) => { const x = byId.get(id); return <li>{x ? (x.url ? <a href={x.url} target="_blank" rel="noopener noreferrer">{labelOf(x)}</a> : labelOf(x)) : <span class="err">{id}: not in the data pack</span>}</li>; })}</ol>
    <p class="brief__foot">Every issue ends with a one-click unsubscribe link for each subscriber.</p></div>;
}

const cites = (s) => s.split(/[,\s]+/).map((x) => x.trim().toUpperCase()).filter((x) => /^[NPRGTH]\d+$/.test(x));
const citeText = (a) => a.join(', ');

function Para({ p, onText, onCites, onRemove, label }) {
  return (
    <div class="card card__pad stack" style="padding:12px">
      <Field label={label}><textarea class="textarea" style="min-height:70px" value={p.text} onChange={(e) => onText(e.currentTarget.value)} /></Field>
      <div class="row" style="gap:8px; align-items:flex-end">
        <Field label="Sources (e.g. N1, P3)"><input class="input" value={citeText(p.cites)} onChange={(e) => onCites(cites(e.currentTarget.value))} /></Field>
        {onRemove && <Button variant="ghost" size="sm" onClick={onRemove}><Icon name="trash" size={15} />Remove</Button>}
      </div>
    </div>
  );
}

function Editor({ c, onChange }) {
  const up = (fn) => { const n = structuredClone(c); fn(n); onChange(n); };
  return <div class="stack">
    <Field label="Title"><input class="input" value={c.title} maxLength={140} onChange={(e) => up((n) => { n.title = e.currentTarget.value; })} /></Field>
    <h2 style="margin:8px 0 0; font-size:15px">This week in brief</h2>
    {c.summary.map((s, i) => <Para label={`Point ${i + 1}`} p={s} onText={(v) => up((n) => { n.summary[i].text = v; })} onCites={(v) => up((n) => { n.summary[i].cites = v; })} onRemove={c.summary.length > 1 ? () => up((n) => { n.summary.splice(i, 1); }) : null} />)}
    {c.sections.map((s, si) => <div class="stack">
      <Field label={`Section ${si + 1} heading`}><input class="input" value={s.heading} onChange={(e) => up((n) => { n.sections[si].heading = e.currentTarget.value; })} /></Field>
      {s.paragraphs.map((p, pi) => <Para label={`Paragraph ${pi + 1}`} p={p} onText={(v) => up((n) => { n.sections[si].paragraphs[pi].text = v; })} onCites={(v) => up((n) => { n.sections[si].paragraphs[pi].cites = v; })} onRemove={() => up((n) => { n.sections[si].paragraphs.splice(pi, 1); })} />)}
      <Button size="sm" variant="ghost" onClick={() => up((n) => { n.sections.splice(si, 1); })}><Icon name="trash" size={15} />Remove this section</Button>
    </div>)}
    {c.watch.map((w, i) => <Para label={`Coming up · ${w.date}`} p={w} onText={(v) => up((n) => { n.watch[i].text = v; })} onCites={(v) => up((n) => { n.watch[i].cites = v; })} onRemove={() => up((n) => { n.watch.splice(i, 1); })} />)}
  </div>;
}

function ApproveDialog({ b, open, onClose, onDone }) {
  const [when, setWhen] = useState('tuesday');
  const [at, setAt] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    const body = when === 'tuesday' ? {} : when === 'now' ? { send_after: new Date().toISOString() } : when === 'manual' ? { send_after: null } : { send_after: new Date(at).toISOString() };
    const r = await api('POST', `/briefings/${b.id}/approve`, body);
    setBusy(false);
    if (!r.ok) return toast(errText(r), 'bad');
    toast(when === 'manual' ? 'Approved. Press “Send now” when you are ready.' : 'Approved. It will go out at the time shown.'); onDone();
  };
  return (
    <Dialog open={open} onClose={onClose} title="Approve the Weekly Briefing" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={when === 'at' && !at} onClick={go}>Approve</Button></>}>
      {!b.grounding?.ok && <div class="notice notice--warn"><Icon name="alert" size={18} /><span>The automatic checks flagged issues in this draft. Approving sends it as it is.</span></div>}
      <fieldset style="border:0; padding:0; margin:0" class="stack"><legend style="font-size:13px; font-weight:600; margin-bottom:8px">When should it go out?</legend>
        {[['tuesday', 'Monday 08:00 UTC (usual time)', '09:00 in Bern in winter, 10:00 in summer. If that time has passed, it goes out straight away.'], ['now', 'Within the next minute', 'The worker sends it on its next check.'], ['at', 'At a time I choose', null], ['manual', 'Not yet: I will press “Send now”', null]].map(([v, l, h]) =>
          <label class="radio-card"><input type="radio" name="when" checked={when === v} onChange={() => setWhen(v)} /><div><strong>{l}</strong>{h && <span>{h}</span>}</div></label>)}
        {when === 'at' && <Field label="Send at (your local time)"><input class="input" type="datetime-local" value={at} onInput={(e) => setAt(e.currentTarget.value)} /></Field>}
      </fieldset>
    </Dialog>
  );
}

export function Briefing({ id, me }) {
  const { data: b, loading, reload } = useLoad(`/briefings/${id}`);
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState('');
  const [approving, setApproving] = useState(false);
  const [confirmSend, setConfirmSend] = useState(false);
  const admin = me.role === 'admin';
  useEffect(() => { setEdit(null); }, [id]);
  if (loading && !b) return <div class="card"><Loading /></div>;
  if (!b) return <div class="card"><Empty title="Briefing not found" /></div>;
  const act = async (what, msg, body) => {
    setBusy(what);
    const r = await api(what === 'save' ? 'PUT' : 'POST', what === 'save' ? `/briefings/${id}` : `/briefings/${id}/${what}`, body);
    setBusy('');
    if (!r.ok) return toast(r.data?.fields ? `Check: ${r.data.fields.join(', ')}` : errText(r), 'bad');
    toast(typeof msg === 'function' ? msg(r.data) : msg); if (what === 'save') setEdit(null); reload();
  };
  const items = packItems(b.data_pack);
  return <>
    <PageHeader back={{ href: '#/briefings', label: 'Weekly Briefing' }} title={b.title} sub={`Week of ${fmtDate(b.week_start)} to ${fmtDate(b.week_end)} · ${b.grounding?.words ?? '—'} words`}
      actions={<Pill s={b.status} />} />
    <div class="card card__pad" style="margin-bottom:16px"><Steps b={b} /></div>
    <div class="split">
      <div class="stack">
        <Grounding g={b.grounding} okText="Every sentence cites the data pack, and every number in it is in the data pack." />
        <div class="card card__pad">{edit ? <Editor c={edit} onChange={setEdit} /> : <Preview c={b.content} pack={b.data_pack} />}</div>
      </div>
      <div class="stack">
        <div class="card card__pad stack">
          <h2 style="font-size:16px; margin:0">What you can do</h2>
          {b.status === 'draft' && (edit ? <>
            <Button variant="primary" loading={busy === 'save'} onClick={() => act('save', (d) => d.grounding.ok ? 'Saved. All checks pass.' : 'Saved. Some checks still flag issues.', { content: edit })}>Save changes</Button>
            <Button variant="ghost" onClick={() => setEdit(null)}>Discard changes</Button>
          </> : <>
            {admin ? <Button variant="primary" onClick={() => setApproving(true)}><Icon name="check" size={16} />Approve for sending</Button>
              : <div class="notice notice--info"><Icon name="info" size={18} /><span>An admin approves the briefing before it is sent. You can edit it until then.</span></div>}
            <Button onClick={() => setEdit(structuredClone(b.content))}><Icon name="note" size={16} />Edit text</Button>
          </>)}
          {admin && ['draft', 'approved'].includes(b.status) && <Button loading={busy === 'test'} onClick={() => act('test', (d) => `Test copy sent to ${d.to}`)}><Icon name="mail" size={16} />Send a test to me</Button>}
          {admin && b.status === 'approved' && <>
            <Button variant="primary" onClick={() => setConfirmSend(true)}><Icon name="send" size={16} />Send now</Button>
            <Button loading={busy === 'reopen'} onClick={() => act('reopen', 'Back to draft for editing')}>Reopen for editing</Button>
          </>}
          {admin && b.status === 'sending' && <Button loading={busy === 'send'} onClick={() => act('send', 'Resuming: only subscribers who have not received it yet')}><Icon name="refresh" size={16} />Resume sending</Button>}
          {admin && ['draft', 'approved'].includes(b.status) && <Button variant="ghost" loading={busy === 'cancel'} onClick={() => act('cancel', 'Cancelled. Nothing was sent.')}>Cancel this issue</Button>}
          {b.status === 'sent' && <p class="muted" style="margin:0">Sent to {b.recipients} subscriber{b.recipients === 1 ? '' : 's'}{b.failures ? `; ${b.failures} failed` : ''}.</p>}
        </div>
        <div class="card card__pad">
          <h2 style="font-size:16px; margin:0 0 8px">Data pack ({items.length})</h2>
          <p class="muted" style="margin:0 0 10px; font-size:13px">The only material the briefing may draw on: what was published this week. Each id is a source the text can cite.</p>
          <ul style="padding-left:0; list-style:none; margin:0" class="stack">{items.map((x) => <li><span class="tag">{x.id}</span> <span class="muted" style="font-size:12px">{KIND[x.id[0]]}</span><br />{x.url ? <a href={x.url} target="_blank" rel="noopener noreferrer" style="display:inline-block; min-height:24px">{labelOf(x)}</a> : labelOf(x)}</li>)}</ul>
        </div>
        <p class="muted" style="font-size:12px; margin:0">Drafted by {b.ai_model || 'AI'} · prompt {b.prompt_version}</p>
      </div>
    </div>
    <ApproveDialog b={b} open={approving} onClose={() => setApproving(false)} onDone={() => { setApproving(false); reload(); }} />
    <Dialog open={confirmSend} onClose={() => setConfirmSend(false)} title="Send to all subscribers now?"
      footer={<><Button variant="ghost" onClick={() => setConfirmSend(false)}>Cancel</Button><Button variant="primary" loading={busy === 'send'} onClick={async () => { await act('send', (d) => `Sending to ${d.queued} subscribers`); setConfirmSend(false); }}>Send now</Button></>}>
      <p style="margin-top:0">It goes to every confirmed subscriber. This cannot be undone.</p>
    </Dialog>
  </>;
}

export default function Briefings({ me }) {
  const { data, loading, reload } = useLoad('/briefings');
  const [busy, setBusy] = useState(false);
  const generate = async () => {
    setBusy(true);
    const r = await api('POST', '/briefings/generate', {});
    setBusy(false);
    if (!r.ok) return toast(r.data?.error === 'ai_unavailable' || r.data?.error === 'ai_failed' ? 'The AI provider could not draft it. Check AI & automation.' : errText(r), 'bad');
    location.hash = `#/briefings/${r.data.id}`;
  };
  return <>
    <PageHeader title="Newsletter issues" sub="A two-to-three-page briefing drafted every Monday from everything the platform published that week: news, trends, research, Registry data and the Intelligence Hub. It goes to subscribers only after an admin approves it."
      actions={<Button variant="primary" loading={busy} onClick={generate}><Icon name="plus" size={16} />Draft last week’s now</Button>} />
    <div class="grid grid--4" style="margin-bottom:16px">
      <div class="card card__pad stat"><span>Confirmed subscribers</span><strong>{data?.subscribers ?? '—'}</strong></div>
      <div class="card card__pad stat"><span>Waiting for approval</span><strong>{data?.items.filter((b) => b.status === 'draft').length ?? '—'}</strong></div>
      <div class="card card__pad stat"><span>Drafted automatically</span><strong style="font-size:16px">Mondays 05:00 UTC</strong></div>
      <div class="card card__pad stat"><span>Sent after your approval</span><strong style="font-size:16px">Mondays 08:00 UTC</strong></div>
    </div>
    <div class="card">
      {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="mail" title="No briefings yet" text="The first draft appears on Monday morning, or press “Draft last week’s now”." /> :
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Briefings">
          <table class="t"><thead><tr><th>Week</th><th>Title</th><th>Status</th><th>Checks</th><th>Sent</th></tr></thead>
            <tbody>{data.items.map((b) => <tr>
              <td>{fmtDate(b.week_start)}</td>
              <td><a href={`#/briefings/${b.id}`}><strong>{b.title}</strong></a><div class="muted" style="font-size:13px">by {b.created_by} · {ago(b.created_at)}</div></td>
              <td><Pill s={b.status} />{b.status === 'approved' && b.send_after && <div class="muted" style="font-size:13px">{fmtDateTime(b.send_after)}</div>}</td>
              <td>{b.grounding?.ok ? <span class="pill pill--ok">All pass</span> : <span class="pill pill--work">{b.grounding?.issues?.length ?? 0} to check</span>}</td>
              <td>{b.sent_at ? `${b.recipients} · ${fmtDate(b.sent_at)}` : '—'}</td>
            </tr>)}</tbody></table>
        </div>}
    </div>
  </>;
}
