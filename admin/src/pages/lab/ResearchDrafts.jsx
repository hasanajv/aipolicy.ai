// Research Lab → Drafts (owner, 25 Nov 2026: "the Research in the admin panel should give me the option to produce or
// upload a paper or report draft"; api/src/admin/research-drafts.ts; docs/ADMIN-CONTROL-CENTRE.md §12).
//   #/research-drafts              every draft
//   #/research-drafts/<id>         write: metadata, the text in Markdown ("## " starts a section), files, versions,
//                                  publication checks and the owner's approval
//   #/research-drafts/<id>/preview the entry as the public Research library would show it (labels as on the website)
// Drafts are private. Publishing goes through the library's own path, only with the owner's explicit approval of one
// exact version. No AI: AI is switched off and this screen has no AI step.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, Icon, toast, errText, ago, fmtDateTime, saveBlob } from '../../ui.jsx';

const KINDS = { paper: 'Paper', working_paper: 'Working paper', report: 'Report', brief: 'Brief', dataset_note: 'Dataset note' };
const PEER = { not_peer_reviewed: 'Not peer-reviewed', working_paper: 'Working paper, not peer-reviewed', preprint: 'Preprint, not peer-reviewed', submitted: 'Submitted for peer review', peer_reviewed: 'Peer-reviewed' };
const STATE = { draft: ['off', 'Draft (private)'], published: ['ok', 'In the Research library'], withdrawn: ['warn', 'Taken off the library'] };
const Pill = ({ s }) => <span class={`pill pill--${STATE[s]?.[0] ?? 'off'}`}>{STATE[s]?.[1] ?? s}</span>;
const kb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export default function ResearchDrafts({ id, sub, me }) {
  if (id && sub === 'preview') return <Preview key={id} id={id} />;
  if (id) return <Editor key={id} id={id} me={me} />;
  return <List me={me} />;
}

function List({ me }) {
  const { data, loading, reload } = useLoad('/research-outputs/drafts');
  const [fresh, setFresh] = useState(null);
  const [busy, setBusy] = useState(false);
  const mayWrite = (me.capabilities ?? []).includes('experiments:edit');
  const create = async () => {
    setBusy(true);
    const r = await api('POST', '/research-outputs/drafts', { kind: fresh.kind, title: fresh.title, authors: fresh.authors || null });
    setBusy(false);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    location.hash = `#/research-drafts/${r.data.id}`;
  };
  return (
    <div class="stack">
      <PageHeader title="Drafts: papers and reports" sub="Write a paper, working paper, report, brief or dataset note here, or upload a draft file (PDF or Word). Drafts are private: nothing here is public until you, as the owner, approve one exact version for the Research library."
        actions={mayWrite && <Button variant="primary" onClick={() => setFresh({ kind: 'report', title: '', authors: '' })}><Icon name="plus" size={15} />New draft</Button>} />
      <section class="card">
        {loading && !data ? <Loading rows={4} /> : !data ? <Empty title="The drafts could not be loaded"><Button onClick={reload}>Try again</Button></Empty> : !data.items.length ? <Empty icon="note" title="No draft yet" text="Start one with “New draft”, then write it here or upload a file." /> :
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Drafts"><table class="t"><thead><tr><th>Draft</th><th>Type</th><th>Status</th><th>Version</th><th>Files</th><th>Last saved</th></tr></thead>
            <tbody>{data.items.map((d) => <tr class="click" onClick={() => { location.hash = `#/research-drafts/${d.id}`; }}>
              <td><a href={`#/research-drafts/${d.id}`}><strong>{d.title}</strong></a><div class="muted" style="font-size:12.5px">{d.authors ?? 'no authors yet'}{d.specimen ? ' · Specimen (sample content)' : ''}</div></td>
              <td>{d.kind_label}</td><td><Pill s={d.status} /></td><td>{d.version}</td><td>{d.files}</td><td class="muted">{ago(d.updated_at)} · {d.updated_by ?? d.created_by}</td></tr>)}</tbody></table></div>}
      </section>
      <Dialog open={!!fresh} title="New draft" onClose={() => setFresh(null)}
        footer={<><Button variant="ghost" onClick={() => setFresh(null)}>Cancel</Button><Button variant="primary" loading={busy} disabled={(fresh?.title ?? '').trim().length < 3} onClick={create}>Create the draft</Button></>}>
        <Field label="Type"><select class="input" value={fresh?.kind} onChange={(e) => setFresh({ ...fresh, kind: e.currentTarget.value })}>{Object.entries(KINDS).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>
        <Field label="Title"><input class="input" value={fresh?.title ?? ''} onInput={(e) => setFresh({ ...fresh, title: e.currentTarget.value })} /></Field>
        <Field label="Authors (as they will be credited)"><input class="input" value={fresh?.authors ?? ''} onInput={(e) => setFresh({ ...fresh, authors: e.currentTarget.value })} /></Field>
      </Dialog>
    </div>
  );
}

const csv = (a) => (a ?? []).join(', ');
const list = (s, up = false) => s.split(',').map((x) => (up ? x.trim().toUpperCase() : x.trim().toLowerCase())).filter(Boolean);

function Editor({ id, me }) {
  const { data, loading, reload } = useLoad(`/research-outputs/drafts/${id}`);
  const [v, setV] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState('');
  const [approve, setApprove] = useState(null);
  const [withdraw, setWithdraw] = useState(null);
  const [old, setOld] = useState(null);
  const mayWrite = (me.capabilities ?? []).includes('experiments:edit');
  if (loading && !data) return <div class="card"><Loading rows={8} /></div>;
  if (!data) return <div class="card"><Empty title="This draft does not exist or is not part of your role"><a class="btn btn--secondary" href="#/research-drafts">All drafts</a></Empty></div>;
  const d = data.draft;
  const val = v ?? { kind: d.kind, title: d.title, authors: d.authors ?? '', institution: d.institution ?? '', abstract: d.abstract ?? '', key_findings: d.key_findings ?? '', body: d.body ?? '',
    topics: csv(d.topics), countries: csv(d.countries), peer_review: d.peer_review, doi: d.doi ?? '', publisher: d.publisher ?? '', url: d.url ?? '', specimen: d.specimen };
  const set = (k, x) => setV({ ...val, [k]: x });
  const dirty = !!v;
  const save = async () => {
    setBusy('save');
    const r = await api('PUT', `/research-outputs/drafts/${id}`, { base_version: d.version, kind: val.kind, title: val.title, authors: val.authors || null, institution: val.institution || null,
      abstract: val.abstract || null, key_findings: val.key_findings || null, body: val.body, topics: list(val.topics), countries: list(val.countries, true), peer_review: val.peer_review,
      doi: val.doi || null, publisher: val.publisher || null, url: val.url || null, specimen: !!val.specimen, ...(note.trim() ? { note: note.trim() } : {}) });
    setBusy('');
    if (!r.ok) return toast(r.data?.message ?? (r.data?.fields ? `Check: ${r.data.fields.join(', ')}` : errText(r)), 'bad');
    toast(`Saved as version ${r.data.version}`); setV(null); setNote(''); reload();
  };
  const upload = async (file, role) => {
    if (!file) return;
    if (file.size > data.limits.file_bytes) return toast('The file is larger than 10 MB.', 'bad');
    const type = file.type || (/\.pdf$/i.test(file.name) ? 'application/pdf' : /\.docx$/i.test(file.name) ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : '');
    setBusy('upload');
    const r = await api('POST', `/research-outputs/drafts/${id}/files?name=${encodeURIComponent(file.name)}&role=${role}`, undefined, { upload: type && type !== file.type ? new File([file], file.name, { type }) : file });
    setBusy('');
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast(`Uploaded: ${r.data.filename}`); reload();
  };
  const download = async (f) => { const r = await api('GET', `/research-outputs/drafts/${id}/files/${f.id}`, undefined, { file: true }); if (!r.ok) return toast(errText(r), 'bad'); saveBlob(r); };
  const remove = async (f) => { if (!confirm(`Remove “${f.filename}” from this draft? It stays on record as removed.`)) return; const r = await api('DELETE', `/research-outputs/drafts/${id}/files/${f.id}`); if (!r.ok) return toast(errText(r), 'bad'); reload(); };
  const restore = async (n) => { if (!confirm(`Make version ${n} the current text again? It is saved as a new version.`)) return; const r = await api('POST', `/research-outputs/drafts/${id}/versions/${n}/restore`); if (!r.ok) return toast(errText(r), 'bad'); toast(`Version ${n} restored as version ${r.data.version}`); setV(null); reload(); };
  const view = async (n) => { const r = await api('GET', `/research-outputs/drafts/${id}/versions/${n}`); if (r.ok) setOld(r.data); };
  const doApprove = async () => {
    setBusy('approve');
    const r = await api('POST', `/research-outputs/drafts/${id}/publish`, { version: d.version, confirm: true, ...(approve.note ? { note: approve.note } : {}), ...(d.peer_review === 'peer_reviewed' ? { peer_review_confirmed: !!approve.peer } : {}) });
    setBusy('');
    if (!r.ok) return toast(r.data?.open ? `Not yet: ${r.data.open.join(' ')}` : r.data?.message ?? errText(r), 'bad');
    toast('Approved and published to the Research library'); setApprove(null); reload();
  };
  const doWithdraw = async () => {
    setBusy('withdraw');
    const r = await api('POST', `/research-outputs/drafts/${id}/withdraw`, { reason: withdraw.reason });
    setBusy('');
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast('Taken off the Research library'); setWithdraw(null); reload();
  };
  const open = data.checks.filter((c) => !c.ok);
  const ro = !mayWrite;
  return (
    <div class="stack">
      <PageHeader back={{ href: '#/research-drafts', label: 'All drafts' }} title={d.title}
        sub={<><Pill s={d.status} /> {d.kind_label} · version {d.version} · last saved {ago(d.updated_at)} by {d.updated_by ?? d.created_by}{d.specimen ? ' · Specimen (sample content)' : ''}</>}
        actions={<><a class="btn btn--secondary" href={`#/research-drafts/${id}/preview`}>Preview as in the library</a>{mayWrite && <Button variant="primary" loading={busy === 'save'} disabled={!dirty} onClick={save}>Save a new version</Button>}</>} />
      {dirty && <div class="notice notice--warn" role="status"><Icon name="alert" size={18} /><span>Unsaved changes. “Save a new version” keeps the earlier versions.</span></div>}
      <div class="grid grid--2">
        <section class="card"><div class="card__head"><h2>About the draft</h2></div><div class="card__pad stack" style="gap:8px">
          <Field label="Type"><select class="input" disabled={ro} value={val.kind} onChange={(e) => set('kind', e.currentTarget.value)}>{Object.entries(KINDS).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>
          <Field label="Title"><input class="input" disabled={ro} value={val.title} onInput={(e) => set('title', e.currentTarget.value)} /></Field>
          <Field label="Authors (as credited)"><input class="input" disabled={ro} value={val.authors} onInput={(e) => set('authors', e.currentTarget.value)} /></Field>
          <Field label="Institution"><input class="input" disabled={ro} value={val.institution} onInput={(e) => set('institution', e.currentTarget.value)} /></Field>
          <Field label="Topics (comma-separated)"><input class="input" disabled={ro} value={val.topics} onInput={(e) => set('topics', e.currentTarget.value)} /></Field>
          <Field label="Countries (two-letter codes, comma-separated)"><input class="input" disabled={ro} value={val.countries} onInput={(e) => set('countries', e.currentTarget.value)} /></Field>
        </div></section>
        <section class="card"><div class="card__head"><h2>Review status and links</h2></div><div class="card__pad stack" style="gap:8px">
          <Field label="Review status" hint="Shown on the library entry. “Peer-reviewed” only for the peer-reviewed version, with its DOI and journal or publisher."><select class="input" disabled={ro} value={val.peer_review} onChange={(e) => set('peer_review', e.currentTarget.value)}>{Object.entries(PEER).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>
          <Field label="DOI (e.g. 10.1234/abcd)"><input class="input" disabled={ro} value={val.doi} onInput={(e) => set('doi', e.currentTarget.value)} /></Field>
          <Field label="Journal, series or publisher"><input class="input" disabled={ro} value={val.publisher} onInput={(e) => set('publisher', e.currentTarget.value)} /></Field>
          <Field label="Link to the published text (optional)" hint="The library entry links here; the text written in this draft stays in the admin."><input class="input" disabled={ro} value={val.url} onInput={(e) => set('url', e.currentTarget.value)} placeholder="https://" /></Field>
          <label class="row" style="gap:8px"><input type="checkbox" disabled={ro} checked={!!val.specimen} onChange={(e) => set('specimen', e.currentTarget.checked)} /> Specimen: sample or illustrative content (labelled “Specimen — section N”; never published)</label>
        </div></section>
      </div>
      <section class="card"><div class="card__head"><h2>Abstract and key findings</h2></div><div class="card__pad stack" style="gap:8px">
        <Field label="Abstract (shown in the library)"><textarea class="input" rows={5} disabled={ro} value={val.abstract} onInput={(e) => set('abstract', e.currentTarget.value)} /></Field>
        <Field label="Key findings (optional)"><textarea class="input" rows={3} disabled={ro} value={val.key_findings} onInput={(e) => set('key_findings', e.currentTarget.value)} /></Field>
      </div></section>
      <section class="card"><div class="card__head"><h2>Text</h2>{mayWrite && <Button size="sm" onClick={() => set('body', `${val.body.replace(/\s*$/, '')}\n\n## New section\n`)}>Add a section</Button>}</div><div class="card__pad stack" style="gap:8px">
        <p class="muted" style="margin:0; font-size:13px">Markdown: a line starting with “## ” starts a section; “### ” a sub-heading; “- ” a list item; **bold**, *italic*, [link](https://…). The preview shows how it reads.</p>
        <textarea class="input draft-body" aria-label="Text of the draft" disabled={ro} value={val.body} onInput={(e) => set('body', e.currentTarget.value)} />
        {mayWrite && <Field label="Note for this version (optional)"><input class="input" value={note} onInput={(e) => setNote(e.currentTarget.value)} placeholder="e.g. revised the method section" /></Field>}
      </div></section>
      <div class="grid grid--2">
        <section class="card"><div class="card__head"><h2>Files</h2>{mayWrite && <span class="row" style="gap:6px; flex-wrap:wrap">
          <label class="btn btn--secondary btn--sm" style="cursor:pointer"><Icon name="plus" size={14} />{busy === 'upload' ? 'Uploading…' : 'Upload the draft'}<input type="file" class="sr" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(x) => { upload(x.currentTarget.files?.[0], 'manuscript'); x.currentTarget.value = ''; }} /></label>
          <label class="btn btn--ghost btn--sm" style="cursor:pointer">Add an attachment<input type="file" class="sr" accept=".pdf,.docx" onChange={(x) => { upload(x.currentTarget.files?.[0], 'attachment'); x.currentTarget.value = ''; }} /></label></span>}</div>
          <div class="card__pad">
            <p class="muted" style="margin:0 0 8px; font-size:13px">PDF or Word (.docx), up to 10 MB. The type is checked from the file itself; files with macros, scripts or embedded objects are refused. Files are private and only downloaded, never opened in the panel.</p>
            {!data.files.length ? <p class="muted" style="margin:0">No file yet.</p> :
              <ul class="activity">{data.files.map((f) => <li><span>{f.removed_at ? <s>{f.filename}</s> : <button type="button" class="linkbtn" onClick={() => download(f)}>{f.filename}</button>}
                <div class="muted" style="font-size:12px">{f.role === 'manuscript' ? 'Draft' : 'Attachment'} · {kb(f.bytes)} · {f.uploaded_by} {fmtDateTime(f.uploaded_at)}{f.removed_at ? ` · removed by ${f.removed_by}` : ''}</div></span>
                {!f.removed_at && mayWrite && <Button size="sm" variant="ghost" onClick={() => remove(f)}>Remove</Button>}</li>)}</ul>}
          </div></section>
        <section class="card"><div class="card__head"><h2>Versions</h2></div><div class="card__pad">
          <ul class="activity">{data.versions.map((x) => <li><span><strong>Version {x.version}</strong>{x.version === d.version ? ' (current)' : ''}<div class="muted" style="font-size:12px">{x.saved_by} · {x.note ?? 'no note'} · {x.body_chars} characters</div></span>
            <span class="row" style="gap:4px"><Button size="sm" variant="ghost" onClick={() => view(x.version)}>Read</Button>{mayWrite && x.version !== d.version && <Button size="sm" variant="ghost" onClick={() => restore(x.version)}>Restore</Button>}</span></li>)}</ul>
        </div></section>
      </div>
      <section class="card" aria-labelledby="pub-h"><div class="card__head"><h2 id="pub-h">Publication to the Research library</h2></div><div class="card__pad stack" style="gap:8px">
        <ul style="margin:0; padding-left:18px">{data.checks.map((c) => <li class={c.ok ? '' : 'err-text'}>{c.ok ? '✓' : '✗'} {c.text}</li>)}</ul>
        {data.output?.published_at && <p style="margin:0">In the library since {fmtDateTime(data.output.published_at)}: <code>{data.output.path}</code>{d.approved_by ? ` · approved by ${d.approved_by} (version ${d.approved_version})` : ''}</p>}
        {data.can_publish ? <div class="row" style="gap:8px; flex-wrap:wrap">
          <Button variant="primary" disabled={dirty || open.length > 0} onClick={() => setApprove({ note: '', read: false, peer: false })}>{d.status === 'published' ? 'Approve this version for the library (update the entry)' : 'Approve for the Research library'}</Button>
          {d.status === 'published' && <Button onClick={() => setWithdraw({ reason: '' })}>Take off the library…</Button>}
          {dirty && <span class="muted" style="font-size:13px">Save first: you approve a saved version.</span>}
        </div> : <p class="muted" style="margin:0; font-size:13px">Only the owner (Super Administrator) approves a draft for the library. It then appears through the library’s own publication path.</p>}
      </div></section>
      <Dialog open={!!approve} title={`Approve version ${d.version} for the Research library`} onClose={() => setApprove(null)}
        footer={<><Button variant="ghost" onClick={() => setApprove(null)}>Cancel</Button><Button variant="primary" loading={busy === 'approve'} disabled={!approve?.read || (d.peer_review === 'peer_reviewed' && !approve?.peer)} onClick={doApprove}>Approve and publish</Button></>}>
        <p style="margin:0 0 10px">The library will show the title, authors, type, the review status “{PEER[d.peer_review]}”, the abstract and the key findings{d.url ? ', with the link to the published text' : ''}. Your approval is recorded with your name, the date and the version.</p>
        <label class="row" style="gap:8px; margin-bottom:8px"><input type="checkbox" checked={!!approve?.read} onChange={(e) => setApprove({ ...approve, read: e.currentTarget.checked })} /> I have read version {d.version} and approve it for publication.</label>
        {d.peer_review === 'peer_reviewed' && <label class="row" style="gap:8px; margin-bottom:8px"><input type="checkbox" checked={!!approve?.peer} onChange={(e) => setApprove({ ...approve, peer: e.currentTarget.checked })} /> This is the peer-reviewed version ({d.publisher}, DOI {d.doi}).</label>}
        <Field label="Note (optional)"><textarea class="input" rows={2} value={approve?.note ?? ''} onInput={(e) => setApprove({ ...approve, note: e.currentTarget.value })} /></Field>
      </Dialog>
      <Dialog open={!!withdraw} title="Take this entry off the Research library" onClose={() => setWithdraw(null)}
        footer={<><Button variant="ghost" onClick={() => setWithdraw(null)}>Cancel</Button><Button variant="primary" loading={busy === 'withdraw'} disabled={(withdraw?.reason ?? '').trim().length < 3} onClick={doWithdraw}>Take it off</Button></>}>
        <Field label="Reason (kept in the activity log)"><textarea class="input" rows={3} value={withdraw?.reason ?? ''} onInput={(e) => setWithdraw({ ...withdraw, reason: e.currentTarget.value })} /></Field>
      </Dialog>
      <Dialog open={!!old} wide title={`Version ${old?.version}: ${old?.snapshot?.title ?? ''}`} onClose={() => setOld(null)} footer={<Button onClick={() => setOld(null)}>Close</Button>}>
        <p class="muted" style="margin:0 0 8px; font-size:13px">Saved by {old?.saved_by} {fmtDateTime(old?.saved_at)}{old?.note ? ` · ${old.note}` : ''}</p>
        <pre class="dbw-pre" style="font-family:var(--mono); font-size:12.5px; max-height:50vh; overflow:auto">{old?.snapshot?.body || '(no text)'}</pre>
      </Dialog>
    </div>
  );
}

// ---------------------------------------------------------------- preview: a safe Markdown subset, never HTML from the text
const INLINE = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g;
function inline(s) {
  return s.split(INLINE).filter((x) => x !== '').map((x) => {
    if (/^\*\*[^*]+\*\*$/.test(x)) return <strong>{x.slice(2, -2)}</strong>;
    if (/^\*[^*]+\*$/.test(x)) return <em>{x.slice(1, -1)}</em>;
    if (/^`[^`]+`$/.test(x)) return <code>{x.slice(1, -1)}</code>;
    const m = /^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/.exec(x);
    return m ? <a href={m[2]} target="_blank" rel="noopener noreferrer nofollow">{m[1]}</a> : x;
  });
}
export function Markdown({ text }) {
  const blocks = (text ?? '').replace(/\r\n?/g, '\n').split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  return blocks.map((b) => {
    const lines = b.split('\n');
    if (lines.every((l) => /^[-*]\s+/.test(l))) return <ul>{lines.map((l) => <li>{inline(l.replace(/^[-*]\s+/, ''))}</li>)}</ul>;
    if (lines.every((l) => /^\d+\.\s+/.test(l))) return <ol>{lines.map((l) => <li>{inline(l.replace(/^\d+\.\s+/, ''))}</li>)}</ol>;
    if (/^###\s+/.test(b)) return <h3 style="font-size:16px; margin:14px 0 4px">{inline(b.replace(/^###\s+/, ''))}</h3>;
    return <p>{lines.map((l, i) => <>{i > 0 && <br />}{inline(l)}</>)}</p>;
  });
}

function Preview({ id }) {
  const { data, loading } = useLoad(`/research-outputs/drafts/${id}/preview`);
  if (loading && !data) return <div class="card"><Loading rows={8} /></div>;
  if (!data) return <div class="card"><Empty title="This draft does not exist or is not part of your role"><a class="btn btn--secondary" href="#/research-drafts">All drafts</a></Empty></div>;
  const p = data.preview;
  return (
    <div class="stack">
      <PageHeader back={{ href: `#/research-drafts/${id}`, label: 'Back to the draft' }} title="Preview as in the Research library" sub={`Version ${data.version}. ${data.note}`} />
      <article class="card card__pad lib-preview" aria-label="Library preview">
        <div class="lib-eyebrow">{p.eyebrow} · {p.kind_label}{p.specimen ? ' · Specimen' : ''}</div>
        <h1>{p.title}</h1>
        <p class="muted" style="margin:0">{[p.authors, p.institution, p.publisher].filter(Boolean).join(' · ') || 'No authors yet'}{p.published_on ? ` · ${p.published_on}` : ''}</p>
        <p style="margin:8px 0 0"><span class="pill pill--off">{p.peer_review_label}</span>{p.doi && <> DOI {p.doi}</>}</p>
        {p.abstract && <><h2>Abstract</h2><Markdown text={p.abstract} /></>}
        {p.key_findings && <><h2>Key findings</h2><Markdown text={p.key_findings} /></>}
        {p.url && <p><a href={p.url} target="_blank" rel="noopener noreferrer">Read the full text</a></p>}
        {(p.topics.length > 0 || p.countries.length > 0) && <p class="muted" style="font-size:13px">{[...p.topics, ...p.countries].join(' · ')}</p>}
        <hr style="margin:24px 0 8px; border:0; border-top:1px solid var(--rule)" />
        <p class="muted" style="font-size:12.5px; margin:0">The full text below stays in the admin (the library shows the entry above).</p>
        {p.sections.map((s) => <section>{s.heading && <>{s.label && <div class="lib-specimen">{s.label}</div>}<h2 style="margin-top:4px">{s.heading}</h2></>}<Markdown text={s.text} /></section>)}
      </article>
    </div>
  );
}
