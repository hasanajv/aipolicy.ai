// aipolicy App → App versions (owner, 25 Nov 2026: "make sure that admin has a specific section which will help me manage
// the app version"; api/src/admin/app-releases.ts, migration 266). Owner and administrators. A version starts as a draft;
// "Make current" puts it on the website's download page (/get-app/), retiring the previous one. Downloads are counts only.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, Icon, toast, errText, fmtDateTime, Pill, Confirm, copy } from '../../ui.jsx';
import { qrDataUrl } from '../TwoStep.jsx';
import { num } from '../intel/common.jsx';

const STATUS = { draft: ['work', 'Draft (not public)'], current: ['ok', 'Current: on the download page'], retired: ['off', 'Retired'] };
const size = (b) => (b == null ? '—' : b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

export default function AppReleases() {
  const { data, loading, reload } = useLoad('/app-releases');
  const [form, setForm] = useState(null);   // { version, notes, platform, file_url, file }
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(null);   // { kind: publish|retire, r }
  const [view, setView] = useState(null);
  if (loading && !data) return <div class="card"><Loading rows={6} /></div>;
  if (!data) return <div class="card"><Empty title="Could not load the app versions"><Button onClick={reload}>Try again</Button></Empty></div>;
  const current = data.items.find((r) => r.status === 'current');
  const create = async () => {
    setBusy(true);
    const r = await api('POST', '/app-releases', { version: form.version.trim(), notes: form.notes, platform: form.platform, ...(form.file_url?.trim() ? { file_url: form.file_url.trim() } : {}) });
    if (!r.ok) { setBusy(false); return toast(r.data?.message ?? errText(r), 'bad'); }
    if (form.file) {
      const u = await api('POST', `/app-releases/${r.data.id}/file?name=${encodeURIComponent(form.file.name)}`, undefined, { upload: form.file });
      if (!u.ok) { setBusy(false); setForm(null); reload(); return toast(`Version saved, but the file was refused: ${u.data?.message ?? errText(u)}`, 'bad'); }
    }
    setBusy(false); setForm(null); toast(`Version ${r.data.version} saved as a draft`); reload();
  };
  const act = async () => {
    setBusy(true);
    const r = await api('POST', `/app-releases/${ask.r.id}/${ask.kind}`);
    setBusy(false);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast(ask.kind === 'publish' ? `Version ${ask.r.version} is now on the download page` : `Version ${ask.r.version} retired`); setAsk(null); reload();
  };
  const upload = async (r, file) => {
    setBusy(true);
    const u = await api('POST', `/app-releases/${r.id}/file?name=${encodeURIComponent(file.name)}`, undefined, { upload: file });
    setBusy(false);
    if (!u.ok) return toast(u.data?.message ?? errText(u), 'bad');
    toast(`File added: ${u.data.label}, ${size(u.data.bytes)}`); reload();
  };
  return <div class="stack">
    <PageHeader title="App versions" sub="The downloadable aipolicy app offered on the website’s download page. Upload a version, check it, then make it current."
      actions={<Button variant="primary" onClick={() => setForm({ version: '', notes: '', platform: 'Windows / macOS / Linux', file_url: '', file: null })}><Icon name="plus" size={15} />Upload a new version</Button>} />
    <div class="grid grid--2">
      <section class="card card__pad stack" style="gap:6px" aria-labelledby="app-cur"><h2 id="app-cur" style="font-size:17px; margin:0">On the download page now</h2>
        {current ? <><p style="margin:0"><strong>Version {current.version}</strong> {current.platform && <span class="muted">· {current.platform}</span>}</p>
          <p class="muted" style="margin:0; font-size:13px">{size(current.bytes)}{current.sha256 ? ` · SHA-256 ${current.sha256.slice(0, 16)}…` : current.file_url ? ' · hosted elsewhere' : ''} · made current by {current.published_by} {fmtDateTime(current.published_at)} · {num(current.downloads)} downloads</p></>
          : <p style="margin:0">No version is current: the download page says the first version is being prepared, with the download sign shown as not yet available.</p>}
        <p class="muted" style="margin:0; font-size:13px">Download page: <a href={data.page_url} target="_blank" rel="noopener noreferrer">{data.page_url}</a> <button type="button" class="linkbtn" onClick={() => copy(data.page_url)}>Copy</button></p>
      </section>
      <section class="card card__pad row" style="gap:16px; align-items:center; flex-wrap:wrap" aria-labelledby="app-qr">
        <img src={qrDataUrl(data.page_url)} width="132" height="132" alt={`QR code that opens ${data.page_url}`} style="image-rendering:pixelated; border:1px solid var(--rule)" />
        <div style="flex:1 1 180px; min-width:0"><h2 id="app-qr" style="font-size:17px; margin:0 0 4px">QR code preview</h2><p class="muted" style="margin:0; font-size:13px">The download page shows this code: it opens {data.page_url}, so it never needs to change when you release a new version.</p></div>
      </section>
    </div>
    <section class="card"><div class="card__head"><h2>All versions</h2><span class="muted" style="font-size:13px">{data.items.length}</span></div>
      {!data.items.length ? <Empty icon="download" title="No version yet" text="Press “Upload a new version”: give the version number and release notes, and add the file (or the address where it is hosted)." /> :
        <div class="table-wrap table-wrap--sticky" tabIndex={0} role="region" aria-label="App versions"><table class="t t--sticky"><thead><tr><th>Version</th><th>Status</th><th>File</th><th>Downloads</th><th>Created</th><th /></tr></thead>
          <tbody>{data.items.map((r) => <tr><td><strong>{r.version}</strong><div class="muted" style="font-size:12px">{r.platform || '—'}</div></td>
            <td><Pill tone={STATUS[r.status][0]}>{STATUS[r.status][1]}</Pill></td>
            <td>{r.stored ? <>{r.filename} <span class="muted">· {size(r.bytes)}</span></> : r.file_url ? <span class="muted" style="font-size:12.5px">hosted at {r.file_url}</span>
              : r.status === 'draft' ? <label class="btn btn--secondary btn--sm" style="cursor:pointer">Add the file<input type="file" class="sr" onChange={(e) => e.currentTarget.files?.[0] && upload(r, e.currentTarget.files[0])} /></label> : '—'}</td>
            <td>{num(r.downloads)}</td><td class="muted" style="white-space:nowrap">{r.created_by}<div style="font-size:12px">{fmtDateTime(r.created_at)}</div></td>
            <td><div class="row" style="gap:6px; flex-wrap:wrap">
              <Button size="sm" onClick={() => setView(r)}>Preview</Button>
              {r.status !== 'current' && (r.stored || r.file_url) && <Button size="sm" variant="primary" onClick={() => setAsk({ kind: 'publish', r })}>Make current</Button>}
              {r.status !== 'retired' && <Button size="sm" variant="danger" onClick={() => setAsk({ kind: 'retire', r })}>Retire</Button>}
            </div></td></tr>)}</tbody></table></div>}
      <div class="card__pad">{data.rules.map((x) => <p class="muted" style="margin:0 0 4px; font-size:13px">{x}</p>)}</div>
    </section>

    <Dialog open={!!form} title="Upload a new version" onClose={() => setForm(null)} wide
      footer={<><Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button><Button variant="primary" loading={busy} disabled={!form?.version?.trim()} onClick={create}>Save as a draft</Button></>}>
      {form && <div class="stack" style="gap:10px">
        <Field label="Version number" hint="For example 1.0.0. Letters, digits, dots and dashes."><input class="input" value={form.version} onInput={(e) => setForm({ ...form, version: e.currentTarget.value })} /></Field>
        <Field label="Platforms (shown on the download page)"><input class="input" value={form.platform} onInput={(e) => setForm({ ...form, platform: e.currentTarget.value })} /></Field>
        <Field label="Release notes (shown on the download page)"><textarea class="input" rows={5} value={form.notes} onInput={(e) => setForm({ ...form, notes: e.currentTarget.value })} /></Field>
        <Field label="The file" hint={`ZIP, Windows installer, macOS disk image, Linux AppImage or .tar.gz; up to ${Math.round(data.max_bytes / 1048576)} MB. Its type is read from the file itself.`}><input class="input" type="file" onChange={(e) => setForm({ ...form, file: e.currentTarget.files?.[0] ?? null })} /></Field>
        <Field label="…or the address where it is hosted (https)" hint="Leave empty when you upload the file."><input class="input" type="url" value={form.file_url} onInput={(e) => setForm({ ...form, file_url: e.currentTarget.value })} /></Field>
        <p class="muted" style="margin:0; font-size:13px">The version stays a draft: nothing is public until you press “Make current”.</p>
      </div>}
    </Dialog>
    <Dialog open={!!view} title={`Preview: version ${view?.version ?? ''}`} onClose={() => setView(null)} wide footer={<Button onClick={() => setView(null)}>Close</Button>}>
      {view && <div class="app-preview"><p class="muted" style="margin:0 0 6px; font-size:12px">How the download page shows it</p>
        <div class="app-preview__box"><span class="app-preview__icon" aria-hidden="true">↓</span><div><strong>Download aipolicy app</strong><div class="muted" style="font-size:13px">Version {view.version}{view.platform ? ` · ${view.platform}` : ''} · {size(view.bytes)}</div></div></div>
        <p style="white-space:pre-wrap; margin:10px 0 0">{view.notes || <span class="muted">No release notes.</span>}</p>
        {view.sha256 && <p class="muted" style="margin:8px 0 0; font-size:12px">SHA-256 <code style="word-break:break-all">{view.sha256}</code></p>}
        {view.stored && <p style="margin:8px 0 0"><a href={`/admin/api/app-releases/${view.id}/file`}>Download the file here to test it</a></p>}</div>}
    </Dialog>
    <Confirm open={!!ask} busy={busy} onClose={() => setAsk(null)} onConfirm={act} danger={ask?.kind === 'retire'}
      title={ask?.kind === 'publish' ? `Make version ${ask?.r.version} current?` : `Retire version ${ask?.r.version}?`} confirmLabel={ask?.kind === 'publish' ? 'Make current' : 'Retire'}>
      <p style="margin:0">{ask?.kind === 'publish' ? `The download page offers version ${ask?.r.version} at once${current ? `; version ${current.version} is retired` : ''}.` : ask?.r.status === 'current' ? 'The download page then says that no version is available yet, until you make another one current.' : 'It can no longer be made current.'}</p>
    </Confirm>
  </div>;
}
