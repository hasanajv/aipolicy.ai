// AIPolicy News → Images: only images with a recorded licence and credit appear on the site.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Dialog, Field, toast, fmtDateTime } from '../../ui.jsx';
import { Ext, msg, href } from './common.jsx';

const KIND = { publisher: 'Publisher image', official: 'Official press image', licensed_api: 'Openly licensed (Openverse)', upload: 'Added by an editor', generated: 'AI illustration (on request)' };
const ST = { candidate: 'Waiting for a licence decision', approved: 'Approved', rejected: 'Rejected' };

export default function Images() {
  const [status, setStatus] = useState('candidate');
  const { data, loading, reload } = useLoad(`/news/images?status=${status}`);
  const [approving, setApproving] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [adding, setAdding] = useState(false);
  return (
    <div class="stack">
      <PageHeader title="Images" sub="Images are never taken from a source article just because they appear there. An image is used only after a licence and a credit line are recorded, by an editor or by a licence on record for its source. Without one, the site shows a designed cover for the story’s category."
        actions={<Button onClick={() => setAdding(true)}><Icon name="plus" size={15} />Find or add an image</Button>} />
      <div class="notice notice--info"><Icon name="info" size={18} /><span>No AI images are made automatically. An editor can ask for an AI illustration for one article, with a stated purpose; it is labelled as an illustration wherever it appears.</span></div>
      <div class="chips" role="group" aria-label="Status">{Object.entries(ST).map(([k, v]) => <button type="button" class="chip" aria-pressed={status === k} onClick={() => setStatus(k)}>{v}{data?.counts?.[k] != null ? ` · ${data.counts[k]}` : ''}</button>)}</div>
      {loading && !data ? <div class="card"><Loading /></div> : !data?.items.length ? <div class="card"><Empty icon="inbox" title="Nothing here" text={status === 'candidate' ? 'Images found with sources appear here for a licence decision.' : undefined} /></div> :
        <div class="nw-images">{data.items.map((i) => <article class="card">
          <div class="nw-images__pic">{i.preview ? <img src={i.preview} alt={i.alt ?? ''} loading="lazy" onError={(e) => { const t = e.currentTarget; t.replaceWith(Object.assign(document.createElement('span'), { className: 'muted', textContent: 'Preview not available: the publisher did not serve the image. Open the source page to see it.' })); }} /> : <span class="muted">Not stored yet — stored when approved</span>}</div>
          <div class="card__pad" style="font-size:13px; display:grid; gap:4px">
            <strong><a href={href(`articles/${i.story.id}`)}>{i.story.headline ?? 'Untitled story'}</a></strong>
            <span class="muted">{KIND[i.kind] ?? i.kind} · {i.source_name ?? '—'}{i.width ? ` · ${i.width}×${i.height}` : ''}</span>
            <span>Licence: {i.licence ?? <em class="muted">none recorded</em>}{i.licence_url ? <> (<Ext href={i.licence_url}>terms</Ext>)</> : null}</span>
            <span>Credit: {i.attribution ?? <em class="muted">none</em>}{i.creator ? ` · creator ${i.creator}` : ''}{i.copyright_holder ? ` · © ${i.copyright_holder}` : ''}</span>
            {i.reason && <span class="muted">{i.reason}</span>}
            {i.decided_by && <span class="muted">{ST[i.status]} by {i.decided_by} · {fmtDateTime(i.decided_at)}</span>}
            <span><Ext href={i.page_url ?? i.url}>Original</Ext></span>
            {i.status === 'candidate' && <div class="row" style="margin-top:6px"><Button size="sm" variant="primary" onClick={() => setApproving(i)}>Approve with licence…</Button><Button size="sm" variant="ghost" onClick={() => setRejecting(i)}>Reject</Button></div>}
            {i.status === 'approved' && <div class="row" style="margin-top:6px"><Button size="sm" variant="ghost" onClick={() => setRejecting(i)}>Withdraw</Button></div>}
          </div></article>)}</div>}
      <p class="muted" style="margin:0; font-size:12.5px">{data?.fallback}</p>
      {approving && <Approve img={approving} onClose={() => setApproving(null)} onDone={() => { setApproving(null); reload(); }} />}
      {rejecting && <Reject img={rejecting} onClose={() => setRejecting(null)} onDone={() => { setRejecting(null); reload(); }} />}
      {adding && <AddImage onClose={() => setAdding(false)} onDone={() => { setAdding(false); reload(); }} />}
    </div>
  );
}

function Approve({ img, onClose, onDone }) {
  const [f, setF] = useState({ licence: img.licence ?? '', licence_url: img.licence_url ?? '', attribution: img.attribution ?? '', creator: img.creator ?? '', copyright_holder: img.copyright_holder ?? '', alt: img.alt ?? '' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.currentTarget.value });
  const go = async () => {
    setBusy(true);
    const body = Object.fromEntries(Object.entries(f).filter(([, v]) => v.trim() !== '').map(([k, v]) => [k, v.trim()]));
    const r = await api('POST', `/news/images/${img.id}/approve`, body);
    setBusy(false);
    if (!r.ok) return toast(msg(r), 'bad');
    toast('Approved: stored as AVIF, WebP and JPEG and set as the article image'); onDone();
  };
  return <Dialog open wide title="Approve an image" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={!f.licence.trim() || !f.attribution.trim()} onClick={go}>Approve</Button></>}>
    <p class="muted" style="margin:0 0 10px; font-size:13px">Record only what you have checked: the licence the owner grants (for example in a press-photo policy or on the image page), and the credit line it requires.</p>
    <div class="nw-form">
      <Field label="Licence"><input class="input" value={f.licence} onInput={set('licence')} placeholder="e.g. CC BY 4.0, Public domain (US government work)" /></Field>
      <Field label="Licence or permission address"><input class="input" type="url" value={f.licence_url} onInput={set('licence_url')} /></Field>
      <Field label="Credit line shown under the image"><input class="input" value={f.attribution} onInput={set('attribution')} placeholder="e.g. Photo: European Commission" /></Field>
      <Field label="Creator or photographer"><input class="input" value={f.creator} onInput={set('creator')} /></Field>
      <Field label="Copyright holder"><input class="input" value={f.copyright_holder} onInput={set('copyright_holder')} /></Field>
      <Field label="Description for screen readers"><input class="input" value={f.alt} onInput={set('alt')} maxLength={200} /></Field>
    </div>
  </Dialog>;
}

function Reject({ img, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const go = async () => { const r = await api('POST', `/news/images/${img.id}/reject`, { reason: reason.trim() }); if (!r.ok) return toast(msg(r), 'bad'); toast('Rejected'); onDone(); };
  return <Dialog open title="Reject this image" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="red" disabled={reason.trim().length < 2} onClick={go}>Reject</Button></>}>
    <div class="chips" style="margin-bottom:10px">{['No licence', 'Does not show the story', 'Logo or placeholder', 'Poor quality'].map((r) => <button type="button" class="chip" aria-pressed={reason === r} onClick={() => setReason(r)}>{r}</button>)}</div>
    <Field label="Reason"><input class="input" value={reason} onInput={(e) => setReason(e.currentTarget.value)} /></Field>
  </Dialog>;
}

function AddImage({ onClose, onDone }) {
  const { data: arts } = useLoad('/news/articles');
  const [story, setStory] = useState('');
  const [mode, setMode] = useState('search');
  const [q, setQ] = useState('');
  const [f, setF] = useState({ url: '', page_url: '', source_name: '', licence: '', attribution: '', brief: '', purpose: '' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.currentTarget.value });
  const go = async () => {
    setBusy(true);
    const r = mode === 'search' ? await api('POST', `/news/articles/${story}/images/search`, { query: q.trim() })
      : mode === 'url' ? await api('POST', `/news/articles/${story}/images/url`, Object.fromEntries(Object.entries({ url: f.url, page_url: f.page_url, source_name: f.source_name, licence: f.licence, attribution: f.attribution }).filter(([, v]) => v.trim())))
      : await api('POST', `/news/articles/${story}/images/generate`, { brief: f.brief.trim(), purpose: f.purpose.trim() });
    setBusy(false);
    if (!r.ok) return toast(msg(r), 'bad');
    toast(mode === 'search' ? `${r.data.added} openly licensed image${r.data.added === 1 ? '' : 's'} added as candidates` : r.data.warning ? `Added, but: ${r.data.warning}` : 'Added as a candidate — approve it to use it');
    onDone();
  };
  const ready = story && (mode === 'search' ? q.trim().length > 1 : mode === 'url' ? /^https?:\/\//.test(f.url) : f.brief.trim().length >= 10 && f.purpose.trim().length >= 5);
  return <Dialog open wide title="Find or add an image" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={!ready} onClick={go}>{mode === 'generate' ? 'Request illustration' : mode === 'search' ? 'Search' : 'Add'}</Button></>}>
    <Field label="Article"><select class="select" value={story} onChange={(e) => setStory(e.currentTarget.value)}><option value="">Choose an article…</option>{(arts?.items ?? []).map((a) => <option value={a.id}>{a.headline}</option>)}</select></Field>
    <div class="chips" style="margin:6px 0 10px">{[['search', 'Search openly licensed images'], ['url', 'Add by address with licence'], ['generate', 'AI illustration (explicit request)']].map(([k, v]) => <button type="button" class="chip" aria-pressed={mode === k} onClick={() => setMode(k)}>{v}</button>)}</div>
    {mode === 'search' && <Field label="Search Openverse" hint="CC0, public-domain mark, CC BY and CC BY-SA only. Results are candidates: check that each shows the story before approving."><input class="input" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></Field>}
    {mode === 'url' && <div class="nw-form">
      <Field label="Image address"><input class="input" type="url" value={f.url} onInput={set('url')} /></Field>
      <Field label="Page it is published on"><input class="input" type="url" value={f.page_url} onInput={set('page_url')} /></Field>
      <Field label="Source"><input class="input" value={f.source_name} onInput={set('source_name')} /></Field>
      <Field label="Licence"><input class="input" value={f.licence} onInput={set('licence')} /></Field>
      <Field label="Credit line"><input class="input" value={f.attribution} onInput={set('attribution')} /></Field>
    </div>}
    {mode === 'generate' && <>
      <div class="notice notice--warn"><Icon name="alert" size={18} /><span>Only for a specific editorial purpose (for example an abstract subject with no photograph). It costs money, is labelled “Illustration: AI-generated” and still needs approval.</span></div>
      <Field label="What it should show"><input class="input" value={f.brief} onInput={set('brief')} maxLength={300} /></Field>
      <Field label="Why an illustration is needed"><input class="input" value={f.purpose} onInput={set('purpose')} maxLength={300} /></Field>
    </>}
  </Dialog>;
}
