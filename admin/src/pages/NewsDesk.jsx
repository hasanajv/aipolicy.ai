import { useState, useEffect } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, Pager, Search, Tabs, Icon, useDebounced, fmtDateTime, ago, toast, errText } from '../ui.jsx';

// The News desk: the crawler groups coverage of one event into a story, AI drafts it from the sources, every quote and
// number is checked against the source text, and nothing appears on the website or in the app until an editor accepts it.
export const NEWS_KIND = { legislation: 'Legislation', regulation: 'Regulation', guidance: 'Guidance', standard: 'Standard', enforcement: 'Enforcement', court: 'Court', government: 'Government', multilateral: 'Multilateral', industry: 'Industry', safety: 'Safety', research: 'Research', incident: 'Incident' };
export const TOPICS = ['safety', 'frontier_models', 'risk_management', 'transparency', 'data_protection', 'copyright', 'liability', 'non_discrimination', 'biometrics', 'generative_ai', 'elections', 'child_safety', 'labour', 'competition', 'consumer_protection', 'public_sector', 'defence', 'critical_infrastructure', 'research_compute', 'education', 'finance', 'health'];
const REJECT_TEXT = { not_ai: 'Not about AI', not_news: 'Not news', promotional: 'Promotional', duplicate: 'Duplicate of another story', insufficient_sourcing: 'Not enough sourcing', no_text: 'Source text could not be read' };
const TIER = { 1: 'Primary or wire', 2: 'Established newsroom', 3: 'Specialist or discovery' };

function Significance({ n }) {
  if (!n) return null;
  return <span class="sev" role="img" aria-label={`Significance ${n} of 5`} title={`Significance ${n} of 5`}>{[1, 2, 3, 4, 5].map((i) => <i class={i <= n ? 'on' : ''} />)}</span>;
}

export function Grounding({ g, okText = 'Every quote and number was found in the sources.' }) {
  if (!g) return null;
  if (g.ok) return <div class="notice notice--info"><Icon name="check" size={18} /><span>{okText}</span></div>;
  return <div class="notice notice--warn" role="note"><Icon name="alert" size={18} /><div><strong>Check before publishing</strong><ul style="margin:4px 0 0; padding-left:18px">{g.issues.map((i) => <li>{i}</li>)}</ul></div></div>;
}

function EditDialog({ story, onClose, onSaved }) {
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { if (story) { setErr(''); setF({ headline: story.headline || '', dek: story.dek || '', why_it_matters: story.why_it_matters || '', kind: story.kind || 'government', jurisdictions: (story.jurisdictions || []).join(', '), topics: story.topics || [] }); } }, [story?.id]);
  if (!story || !f) return null;
  const set = (k) => (e) => setF({ ...f, [k]: e.currentTarget.value });
  const save = async () => {
    setBusy(true); setErr('');
    const r = await api('PUT', `/desk/stories/${story.id}`, { ...f, jurisdictions: f.jurisdictions.split(/[,\s]+/).map((x) => x.trim().toUpperCase()).filter(Boolean) });
    setBusy(false);
    if (!r.ok) return setErr(r.data?.fields ? `Check: ${r.data.fields.join(', ')}. Headline 10–90 characters, summary 10–320.` : errText(r));
    toast('Story saved'); onSaved();
  };
  return (
    <Dialog open onClose={onClose} title="Edit story" wide footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={save}>Save</Button></>}>
      <Field label={`Headline (${f.headline.length}/90)`}><input class="input" value={f.headline} maxLength={90} onInput={set('headline')} /></Field>
      <Field label={`Summary (${f.dek.length}/320)`} hint="Facts only, as the sources state them. Keep every number that is in the sources; remove any that is not."><textarea class="textarea" value={f.dek} maxLength={320} onInput={set('dek')} /></Field>
      <Field label={`Why it matters (${f.why_it_matters.length}/240)`} hint="One sentence for a regulator or policy reader. No opinion beyond what the sources support."><textarea class="textarea" style="min-height:64px" value={f.why_it_matters} maxLength={240} onInput={set('why_it_matters')} /></Field>
      <div class="grid grid--2">
        <Field label="Kind"><select class="select" value={f.kind} onChange={set('kind')}>{Object.entries(NEWS_KIND).map(([k, v]) => <option value={k}>{v}</option>)}</select></Field>
        <Field label="Jurisdictions" hint="Country codes, EU or INT, separated by commas."><input class="input" value={f.jurisdictions} onInput={set('jurisdictions')} /></Field>
      </div>
      <fieldset style="border:0; padding:0; margin:0"><legend style="font-size:13px; font-weight:600; margin-bottom:8px">Topics</legend>
        <div class="chips">{TOPICS.map((t) => <button type="button" class="chip" aria-pressed={f.topics.includes(t)} onClick={() => setF({ ...f, topics: f.topics.includes(t) ? f.topics.filter((x) => x !== t) : [...f.topics, t].slice(0, 6) })}>{t.replace(/_/g, ' ')}</button>)}</div>
      </fieldset>
      {err && <div class="notice notice--red"><Icon name="alert" size={18} />{err}</div>}
    </Dialog>
  );
}

function RejectDialog({ story, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  if (!story) return null;
  const go = async () => {
    setBusy(true);
    const r = await api('POST', `/desk/stories/${story.id}/reject`, { reason });
    setBusy(false);
    if (!r.ok) return toast(errText(r), 'bad');
    toast('Story rejected'); onDone();
  };
  return (
    <Dialog open onClose={onClose} title="Reject this story" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="danger" disabled={reason.trim().length < 2} loading={busy} onClick={go}>Reject</Button></>}>
      <p class="muted" style="margin-top:0">The reason is kept with the story, so the team can see why it was not published.</p>
      <div class="chips" style="margin-bottom:10px">{Object.values(REJECT_TEXT).map((t) => <button type="button" class="chip" aria-pressed={reason === t} onClick={() => setReason(t)}>{t}</button>)}</div>
      <Field label="Reason"><input class="input" value={reason} onInput={(e) => setReason(e.currentTarget.value)} /></Field>
    </Dialog>
  );
}

function Story({ s, onEdit, onReject, reload }) {
  const [busy, setBusy] = useState('');
  const act = async (what, msg) => {
    setBusy(what);
    const r = await api('POST', `/desk/stories/${s.id}/${what}`);
    setBusy('');
    if (!r.ok) return toast(r.data?.error === 'ai_unavailable' ? 'No AI provider is configured. Ask an admin to add an API key.' : errText(r), 'bad');
    toast(msg); reload();
  };
  const primary = s.items.find((i) => i.id === s.primary_item);
  return (
    <article class="card card__pad stack" aria-labelledby={`h-${s.id}`}>
      <div class="row" style="gap:8px; flex-wrap:wrap">
        {s.kind && <span class="pill pill--info">{NEWS_KIND[s.kind] || s.kind}</span>}
        {(s.jurisdictions || []).map((j) => <span class="tag">{j}</span>)}
        <Significance n={s.significance} />
        <span class="spacer" />
        <span class="muted" style="font-size:13px">{s.items.length} source{s.items.length === 1 ? '' : 's'} · first seen {ago(s.first_seen_at)}{s.edited ? ' · edited' : ''}</span>
      </div>
      <div>
        <h2 id={`h-${s.id}`} style="font-size:18px; margin:0 0 6px">{s.headline || s.items[0]?.title || 'Untitled'}</h2>
        {s.dek && <p style="margin:0 0 6px">{s.dek}</p>}
        {s.why_it_matters && <p class="muted" style="margin:0"><strong>Why it matters:</strong> {s.why_it_matters}</p>}
        {s.status === 'rejected' && <p class="muted" style="margin:6px 0 0"><strong>{s.rejected_by_ai ? 'Rejected by AI' : `Rejected by ${s.decided_by}`}:</strong> {REJECT_TEXT[s.reject_reason] || s.reject_reason}</p>}
      </div>
      {s.status !== 'candidate' && s.status !== 'rejected' && <Grounding g={s.grounding} />}
      {!!s.key_facts?.length && <details><summary>Checked facts ({s.key_facts.length})</summary>
        <ul class="stack" style="padding-left:18px; margin:8px 0 0">{s.key_facts.map((k) => <li><strong>{k.text}</strong><br /><span class="muted">“{k.quote}” — {s.items[k.source]?.source ?? 'source'}</span></li>)}</ul>
      </details>}
      <details><summary>Sources ({s.items.length})</summary>
        <ul style="padding-left:18px; margin:8px 0 0">{s.items.map((i) => <li style="margin-bottom:4px"><a href={i.url} target="_blank" rel="noopener noreferrer">{i.title}</a> <span class="muted" style="font-size:13px">— {i.source} · {TIER[i.tier] || ''}{i.id === primary?.id ? ' · primary source' : ''}{i.text_status === 'robots' ? ' · text not read (robots.txt)' : ''}</span></li>)}</ul>
      </details>
      <div class="row" style="gap:8px; flex-wrap:wrap">
        {s.status === 'published' ? <>
          <span class="muted" style="font-size:13px">Published {fmtDateTime(s.published_at)} by {s.decided_by}</span><span class="spacer" />
          <Button onClick={onEdit}><Icon name="note" size={16} />Edit</Button>
          <Button variant="danger" loading={busy === 'unpublish'} onClick={() => act('unpublish', 'Taken off the website and the app')}>Take off the website</Button>
        </> : <>
          <Button variant="primary" loading={busy === 'accept'} disabled={!s.headline || !s.dek} onClick={() => act('accept', 'Published on the website and in the app')}><Icon name="check" size={16} />Accept and publish</Button>
          {s.headline && <Button onClick={onEdit}><Icon name="note" size={16} />Edit</Button>}
          <Button loading={busy === 'redraft'} onClick={() => act('redraft', 'Redrafted from the sources')}><Icon name="refresh" size={16} />{s.headline ? 'Redraft' : 'Draft with AI'}</Button>
          {s.status !== 'rejected' && <Button variant="ghost" onClick={onReject}>Reject</Button>}
        </>}
      </div>
    </article>
  );
}

export default function NewsDesk() {
  const [tab, setTab] = useState('proposed');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const { data, loading, reload } = useLoad(`/desk/stories?status=${tab}&q=${encodeURIComponent(dq)}&page=${page}`);
  const [editing, setEditing] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [running, setRunning] = useState(false);
  const c = data?.counts ?? {};
  const providers = data?.ai?.providers?.filter((p) => p.configured) ?? [];
  const run = async () => {
    setRunning(true);
    const r = await api('POST', '/desk/run');
    setRunning(false);
    if (!r.ok) return toast(errText(r), 'bad');
    toast(`${r.data.newStories} new stor${r.data.newStories === 1 ? 'y' : 'ies'}, ${r.data.drafted} drafted`); reload();
  };
  return <>
    <PageHeader title="News desk" sub="AI drafts each story from its sources. Nothing reaches the website or the app until you accept it."
      actions={<Button loading={running} onClick={run}><Icon name="refresh" size={16} />Group and draft now</Button>} />
    {data && !providers.length && <div class="notice notice--warn" style="margin-bottom:16px"><Icon name="alert" size={18} /><span>No AI provider is configured, so stories wait undrafted. An admin can add an API key (see <a href="#/automation">AI &amp; automation</a>).</span></div>}
    <Tabs value={tab} onChange={(t) => { setTab(t); setPage(1); }} tabs={[
      { id: 'proposed', label: 'Waiting for you', count: c.proposed ?? 0 },
      { id: 'published', label: 'Published', count: c.published ?? 0 },
      { id: 'rejected', label: 'Rejected', count: c.rejected ?? 0 },
      { id: 'candidate', label: 'Not drafted yet', count: c.candidate ?? 0 },
    ]} />
    <div class="toolbar"><Search value={q} onInput={(v) => { setQ(v); setPage(1); }} placeholder="Search headlines" /></div>
    {loading && !data ? <div class="card"><Loading /></div> : !data?.items.length ? <div class="card"><Empty icon="news" title={tab === 'proposed' ? 'Nothing waiting' : 'Nothing here'} text={tab === 'proposed' ? 'New drafts arrive after each collection run, about every 30 minutes.' : undefined} /></div> :
      <div class="stack">{data.items.map((s) => <Story s={s} reload={reload} onEdit={() => setEditing(s)} onReject={() => setRejecting(s)} />)}</div>}
    {data && <Pager page={page} total={data.total} pageSize={data.pageSize} onPage={setPage} />}
    <EditDialog story={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />
    <RejectDialog story={rejecting} onClose={() => setRejecting(null)} onDone={() => { setRejecting(null); reload(); }} />
  </>;
}
