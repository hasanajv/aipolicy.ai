import { useState, useEffect } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, Tabs, Icon, fmtDate, ago, toast, errText } from '../ui.jsx';

// The Policy desk: the daily country pass proposes new instruments, or changes to ones we hold. Each field carries a
// verbatim quote; a field whose quote could not be found was already removed. Nothing changes in the country database
// until a reviewer approves. Proposals seen only in the press need an official source before they can be approved.
export const DOC_TYPES = ['Regulation', 'Bill', 'Draft legislation', 'Executive order', 'Strategy', 'Regulatory guidance', 'Code of practice', 'Standard', 'Consultation', 'Enforcement action', 'Court decision', 'Institution', 'Policy statement'];
export const STAGES = ['Proposed', 'In negotiation', 'Published', 'Enacted', 'In force', 'Amended', 'Repealed', 'Withdrawn'];
const LABEL = { title: 'Title (English)', original_title: 'Original title', doc_type: 'Type', stage: 'Stage', binding: 'Legally binding', topics: 'Topics', authority: 'Authority', introduced_on: 'Introduced', adopted_on: 'Adopted', effective_on: 'In effect from', next_milestone: 'Next milestone', next_milestone_on: 'Next milestone date', summary: 'Summary' };
const show = (v) => (v == null ? '—' : typeof v === 'boolean' ? (v ? 'Yes' : 'No') : Array.isArray(v) ? v.map((x) => String(x).replace(/_/g, ' ')).join(', ') : String(v));
const CONF = { high: ['ok', 'High confidence'], medium: ['work', 'Medium confidence'], low: ['off', 'Low confidence'] };

function ApproveDialog({ p, onClose, onDone }) {
  const [f, setF] = useState({});
  const [url, setUrl] = useState('');
  const [publish, setPublish] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { if (p) { setF({ ...p.fields }); setUrl(''); setErr(''); setPublish(true); } }, [p?.id]);
  if (!p) return null;
  const set = (k) => (e) => setF({ ...f, [k]: e.currentTarget.value || null });
  const go = async () => {
    setBusy(true); setErr('');
    const r = await api('POST', `/policy/proposals/${p.id}/approve`, { fields: f, publish, ...(url ? { official_url: url } : {}) });
    setBusy(false);
    if (!r.ok) return setErr(r.data?.error === 'official_source_required' ? 'Add the official source first: the government, regulator or parliament page that states this.' : r.data?.error === 'incomplete' ? 'A new instrument needs a title, a type and a stage.' : errText(r));
    toast(p.action === 'new' ? 'Added to the country database' : 'Instrument updated'); onDone();
  };
  return (
    <Dialog open wide onClose={onClose} title={p.action === 'new' ? `Add to ${p.country_name}` : `Update “${p.current_title}”`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={go}>Approve</Button></>}>
      {p.needs_official_source && <Field label="Official source (required)" hint="This was found only in non-official sources. Paste the page of the government, regulator, parliament or court that states it."><input class="input" value={url} placeholder="https://" onInput={(e) => setUrl(e.currentTarget.value)} /></Field>}
      <Field label="Title (English)"><input class="input" value={f.title || ''} onInput={set('title')} /></Field>
      <div class="grid grid--2">
        <Field label="Type"><select class="select" value={f.doc_type || ''} onChange={set('doc_type')}><option value="">—</option>{DOC_TYPES.map((t) => <option>{t}</option>)}</select></Field>
        <Field label="Stage"><select class="select" value={f.stage || ''} onChange={set('stage')}><option value="">—</option>{STAGES.map((t) => <option>{t}</option>)}</select></Field>
        <Field label="Adopted (YYYY-MM-DD or YYYY-MM)"><input class="input" value={f.adopted_on || ''} onInput={set('adopted_on')} /></Field>
        <Field label="In effect from"><input class="input" value={f.effective_on || ''} onInput={set('effective_on')} /></Field>
      </div>
      <Field label="Summary" hint="Neutral and factual: what it does, who it applies to, what changes."><textarea class="textarea" value={f.summary || ''} onInput={set('summary')} /></Field>
      <label class="check"><input type="checkbox" checked={publish} onChange={(e) => setPublish(e.currentTarget.checked)} /><span><strong>Show on the Intelligence Hub straight away</strong><br /><span class="muted" style="font-size:13px">Untick to keep it as a draft in the Hub library.</span></span></label>
      {err && <div class="notice notice--red"><Icon name="alert" size={18} />{err}</div>}
    </Dialog>
  );
}

function RejectDialog({ p, onClose, onDone }) {
  const [reason, setReason] = useState('');
  if (!p) return null;
  const go = async () => {
    const r = await api('POST', `/policy/proposals/${p.id}/reject`, { reason });
    if (!r.ok) return toast(errText(r), 'bad');
    toast('Proposal rejected'); onDone();
  };
  return (
    <Dialog open onClose={onClose} title="Reject proposal" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="danger" disabled={reason.trim().length < 2} onClick={go}>Reject</Button></>}>
      <div class="chips" style="margin-bottom:10px">{['Not an AI policy instrument', 'Already in the database', 'Misread by the extractor', 'Not yet official'].map((t) => <button type="button" class="chip" aria-pressed={reason === t} onClick={() => setReason(t)}>{t}</button>)}</div>
      <Field label="Reason"><input class="input" value={reason} onInput={(e) => setReason(e.currentTarget.value)} /></Field>
    </Dialog>
  );
}

function Proposal({ p, onApprove, onReject }) {
  const [c1, c2] = CONF[p.confidence] || CONF.low;
  const fields = Object.entries(p.fields);
  return (
    <article class="card card__pad stack">
      <div class="row" style="gap:8px; flex-wrap:wrap">
        <a class="tag" href={`#/countries/${p.country}`}>{p.country_name}</a>
        <span class={`pill pill--${p.action === 'new' ? 'new' : 'info'}`}>{p.action === 'new' ? 'New instrument' : 'Change to a known instrument'}</span>
        <span class={`pill pill--${c1}`}>{c2}</span>
        {p.needs_official_source ? <span class="pill pill--work" title="Seen only in non-official sources">Needs an official source</span> : <span class="pill pill--ok">Official source</span>}
        <span class="spacer" /><span class="muted" style="font-size:13px">{ago(p.created_at)} · {p.ai_model}</span>
      </div>
      <h2 style="font-size:17px; margin:0">{p.fields.title || p.current_title}</h2>
      {p.change_note && <p style="margin:0"><strong>What changed:</strong> {p.change_note}</p>}
      <div class="table-wrap" tabIndex={0} role="region" aria-label={`Proposed fields: ${p.fields.title || p.current_title}`}>
        <table class="t"><thead><tr><th>Field</th>{p.action === 'update' && <th>Now</th>}<th>Proposed</th></tr></thead>
          <tbody>{fields.map(([k, v]) => <tr><th scope="row" style="font-weight:600">{LABEL[k] || k}</th>{p.action === 'update' && <td class="muted">{k === 'stage' ? show(p.current_stage) : k === 'summary' ? show(p.current_summary) : ''}</td>}<td>{show(v)}</td></tr>)}</tbody></table>
      </div>
      {!!p.grounding?.issues?.length && <div class="notice notice--warn"><Icon name="alert" size={18} /><div><strong>Removed because the source does not support it</strong><ul style="margin:4px 0 0; padding-left:18px">{p.grounding.issues.map((i) => <li>{i}</li>)}</ul></div></div>}
      <details><summary>Evidence ({p.evidence.filter((e) => e.verified).length} verified quote{p.evidence.filter((e) => e.verified).length === 1 ? '' : 's'})</summary>
        <ul class="stack" style="padding-left:18px; margin:8px 0 0">{p.evidence.map((e) => <li><span class={`pill pill--${e.verified ? 'ok' : 'off'}`}>{e.verified ? 'Found word for word' : 'Not found'}</span> <strong>{LABEL[e.field] || e.field}:</strong> “{e.quote}”<br /><a href={e.url} target="_blank" rel="noopener noreferrer" style="font-size:13px">{e.publisher}{e.official ? ' (official)' : ''}</a></li>)}</ul>
      </details>
      {p.status === 'pending' ? <div class="row" style="gap:8px"><Button variant="primary" onClick={onApprove}><Icon name="check" size={16} />Review and approve</Button><Button variant="ghost" onClick={onReject}>Reject</Button></div>
        : <p class="muted" style="margin:0; font-size:13px">{p.status === 'approved' ? 'Approved' : `Rejected (${p.reason})`} by {p.reviewer} · {fmtDate(p.decided_at)}</p>}
    </article>
  );
}

export default function PolicyDesk() {
  const [tab, setTab] = useState('pending');
  const [official, setOfficial] = useState(false);
  const { data, loading, reload } = useLoad(`/policy/proposals?status=${tab}${official ? '&official=1' : ''}`);
  const [approving, setApproving] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const c = data?.counts ?? {};
  return <>
    <PageHeader title="Policy desk" sub="Proposed additions and changes to the country database, each backed by quotes from its sources. You decide what goes in."
      actions={<a class="btn btn--secondary" href="#/countries"><Icon name="globe" size={16} />Country database</a>} />
    <Tabs value={tab} onChange={setTab} tabs={[{ id: 'pending', label: 'Waiting for you', count: c.pending ?? 0 }, { id: 'approved', label: 'Approved', count: c.approved ?? 0 }, { id: 'rejected', label: 'Rejected', count: c.rejected ?? 0 }]} />
    <div class="toolbar"><label class="check" style="margin:0"><input type="checkbox" checked={official} onChange={(e) => setOfficial(e.currentTarget.checked)} /><span>Only proposals with an official source</span></label></div>
    {loading && !data ? <div class="card"><Loading /></div> : !data?.items.length ? <div class="card"><Empty icon="globe" title="Nothing here" text={tab === 'pending' ? 'The daily country pass runs at 02:15 UTC. You can also check one country now from the country database.' : undefined} /></div> :
      <div class="stack">{data.items.map((p) => <Proposal p={p} onApprove={() => setApproving(p)} onReject={() => setRejecting(p)} />)}</div>}
    <ApproveDialog p={approving} onClose={() => setApproving(null)} onDone={() => { setApproving(null); reload(); }} />
    <RejectDialog p={rejecting} onClose={() => setRejecting(null)} onDone={() => { setRejecting(null); reload(); }} />
  </>;
}
