// aipolicy App → App versions (owner, 25 Nov 2026: "make sure that admin has a specific section which will help me manage
// the app version"; api/src/admin/app-releases.ts, migration 266). Owner and administrators.
// The app is an installable web app (decision of 25 Nov 2026: no App Store or Google Play version), so this page shows
// the DEPLOYED app (its version and service-worker version, from the app build's /app-version.json) and the version
// records: number, what changed, the app's address. "Make current" puts a version on the website's download page
// (/get-app/), whose button opens the app's address. Store-era fields (platform label, uploaded file, size, checksum)
// are no longer shown or asked for; their stored data is kept, never deleted.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, toast, errText, fmtDateTime, Pill, Confirm, copy, Icon } from '../../ui.jsx';
import { qrDataUrl } from '../TwoStep.jsx';
import { num } from '../intel/common.jsx';

const STATUS = { draft: ['work', 'Draft (not public)'], current: ['ok', 'Current: on the download page'], retired: ['off', 'Retired'] };
const isAddress = (r) => !!r.file_url && !r.stored;

export default function AppReleases() {
  const { data, loading, reload } = useLoad('/app-releases');
  const [form, setForm] = useState(null);   // { version, notes, file_url }
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(null);     // { kind: publish|retire, r }
  const [view, setView] = useState(null);
  if (loading && !data) return <div class="card"><Loading rows={6} /></div>;
  if (!data) return <div class="card"><Empty title="Could not load the app versions"><Button onClick={reload}>Try again</Button></Empty></div>;
  const current = data.items.find((r) => r.status === 'current');
  const dep = data.deployed;
  const known = new Set(data.items.map((r) => r.version));
  const open = () => setForm({ version: dep?.version && !known.has(dep.version) ? dep.version : '', notes: '', file_url: data.app_url ?? '' });
  const create = async () => {
    setBusy(true);
    const r = await api('POST', '/app-releases', { version: form.version.trim(), notes: form.notes, file_url: form.file_url.trim() });
    setBusy(false);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    setForm(null); toast(`Version ${r.data.version} saved as a draft`); reload();
  };
  const act = async () => {
    setBusy(true);
    const r = await api('POST', `/app-releases/${ask.r.id}/${ask.kind}`);
    setBusy(false);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast(ask.kind === 'publish' ? `Version ${ask.r.version} is now on the download page` : `Version ${ask.r.version} retired`); setAsk(null); reload();
  };
  const validUrl = (u) => /^https:\/\/[^\s/]+\.[^\s]+$/.test(u.trim());
  return <div class="stack">
    <PageHeader title="App versions" sub="The aipolicy app is an installable web app: no app stores and nothing to upload. Readers install it from its address; installed apps update themselves when a new build is deployed."
      actions={<Button variant="primary" onClick={open}><Icon name="plus" size={15} />Record a new version</Button>} />
    <div class="grid grid--2">
      <section class="card card__pad stack" style="gap:6px" aria-labelledby="app-dep"><h2 id="app-dep" style="font-size:17px; margin:0">Deployed app</h2>
        {dep ? <>
          <p style="margin:0"><strong>Version {dep.version}</strong> <span class="muted">· build {dep.build || '—'}</span></p>
          <p class="muted" style="margin:0; font-size:13px">Service worker {dep.service_worker || '—'}{dep.built_at ? ` · built ${fmtDateTime(dep.built_at)}` : ''} · read from {dep.source === 'server' ? 'this server' : 'the app’s address'}</p>
          {current && current.version !== dep.version && <p style="margin:0; font-size:13px"><Pill tone="work">Not recorded</Pill> The deployed version differs from the current record ({current.version}): record it and make it current.</p>}
        </> : <p style="margin:0">The deployed app could not be read{data.app_url ? ` from ${data.app_url}` : ': no app address is recorded yet'}. Its version appears here once the app build (with /app-version.json) is deployed.</p>}
        <p class="muted" style="margin:0; font-size:13px">What changed, for readers: <a href={data.changelog_url} target="_blank" rel="noopener noreferrer">Changelog</a></p>
      </section>
      <section class="card card__pad stack" style="gap:6px" aria-labelledby="app-cur"><h2 id="app-cur" style="font-size:17px; margin:0">On the download page now</h2>
        {current ? <><p style="margin:0"><strong>Version {current.version}</strong></p>
          <p class="muted" style="margin:0; font-size:13px">{isAddress(current) ? <>Opens <a href={current.file_url} target="_blank" rel="noopener noreferrer">{current.file_url}</a></> : 'An earlier downloadable file (kept)'} · made current by {current.published_by} {fmtDateTime(current.published_at)} · {num(current.downloads)} opens</p></>
          : <p style="margin:0">No version is current: the download page says the first version is being prepared.</p>}
        <div class="row" style="gap:14px; align-items:center; flex-wrap:wrap; margin-top:6px">
          <img src={qrDataUrl(data.page_url)} width="96" height="96" alt={`QR code that opens ${data.page_url}`} style="image-rendering:pixelated; border:1px solid var(--rule)" />
          <p class="muted" style="margin:0; font-size:13px; flex:1 1 160px">Download page (QR code target): <a href={data.page_url} target="_blank" rel="noopener noreferrer">{data.page_url}</a> <button type="button" class="linkbtn" onClick={() => copy(data.page_url)}>Copy</button></p>
        </div>
      </section>
    </div>
    <section class="card"><div class="card__head"><h2>All versions</h2><span class="muted" style="font-size:13px">{data.items.length}</span></div>
      {!data.items.length ? <Empty icon="download" title="No version yet" text="Press “Record a new version”: give the version number of the deployed app, what changed and the app’s address." /> :
        <div class="table-wrap table-wrap--sticky" tabIndex={0} role="region" aria-label="App versions"><table class="t t--sticky"><thead><tr><th>Version</th><th>Status</th><th>App address</th><th>Opens</th><th>Created</th><th /></tr></thead>
          <tbody>{data.items.map((r) => <tr><td><strong>{r.version}</strong>{dep?.version === r.version && <div><Pill tone="ok">Deployed</Pill></div>}</td>
            <td><Pill tone={STATUS[r.status][0]}>{STATUS[r.status][1]}</Pill></td>
            <td>{isAddress(r) ? <span style="font-size:12.5px; word-break:break-all">{r.file_url}</span> : r.stored ? <span class="muted" style="font-size:12.5px">Earlier downloadable file (kept)</span> : '—'}</td>
            <td>{num(r.downloads)}</td><td class="muted" style="white-space:nowrap">{r.created_by}<div style="font-size:12px">{fmtDateTime(r.created_at)}</div></td>
            <td><div class="row" style="gap:6px; flex-wrap:wrap">
              <Button size="sm" onClick={() => setView(r)}>Preview</Button>
              {r.status !== 'current' && isAddress(r) && <Button size="sm" variant="primary" onClick={() => setAsk({ kind: 'publish', r })}>Make current</Button>}
              {r.status !== 'retired' && <Button size="sm" variant="danger" onClick={() => setAsk({ kind: 'retire', r })}>Retire</Button>}
            </div></td></tr>)}</tbody></table></div>}
      <div class="card__pad">{data.rules.map((x) => <p class="muted" style="margin:0 0 4px; font-size:13px">{x}</p>)}</div>
    </section>

    <Dialog open={!!form} title="Record a new version" onClose={() => setForm(null)} wide
      footer={<><Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button><Button variant="primary" loading={busy} disabled={!form?.version?.trim() || !validUrl(form?.file_url ?? '')} onClick={create}>Save as a draft</Button></>}>
      {form && <div class="stack" style="gap:10px">
        <Field label="Version number" hint={dep?.version ? `The deployed app reports version ${dep.version}.` : 'For example 1.0.0. Letters, digits, dots and dashes.'}><input class="input" value={form.version} onInput={(e) => setForm({ ...form, version: e.currentTarget.value })} /></Field>
        <Field label="What changed (shown on the download page)"><textarea class="input" rows={5} value={form.notes} onInput={(e) => setForm({ ...form, notes: e.currentTarget.value })} /></Field>
        <Field label="The app’s address (https)" hint="Where the app build is served, e.g. https://app.aipolicy.ai/. The download button opens it; the browser then offers to install the app."><input class="input" type="url" value={form.file_url} onInput={(e) => setForm({ ...form, file_url: e.currentTarget.value })} /></Field>
        <p class="muted" style="margin:0; font-size:13px">The version stays a draft: nothing is public until you press “Make current”.</p>
      </div>}
    </Dialog>
    <Dialog open={!!view} title={`Preview: version ${view?.version ?? ''}`} onClose={() => setView(null)} wide footer={<Button onClick={() => setView(null)}>Close</Button>}>
      {view && <div class="app-preview"><p class="muted" style="margin:0 0 6px; font-size:12px">How the download page shows it</p>
        <div class="app-preview__box"><span class="app-preview__icon" aria-hidden="true">↓</span><div><strong>Download aipolicy app</strong><div class="muted" style="font-size:13px">{view.version}</div></div></div>
        <p style="white-space:pre-wrap; margin:10px 0 0">{view.notes || <span class="muted">No notes.</span>}</p>
        {isAddress(view) && <p class="muted" style="margin:8px 0 0; font-size:12.5px">Opens <a href={view.file_url} target="_blank" rel="noopener noreferrer">{view.file_url}</a></p>}</div>}
    </Dialog>
    <Confirm open={!!ask} busy={busy} onClose={() => setAsk(null)} onConfirm={act} danger={ask?.kind === 'retire'}
      title={ask?.kind === 'publish' ? `Make version ${ask?.r.version} current?` : `Retire version ${ask?.r.version}?`} confirmLabel={ask?.kind === 'publish' ? 'Make current' : 'Retire'}>
      <p style="margin:0">{ask?.kind === 'publish' ? `The download page offers version ${ask?.r.version} at once${current ? `; version ${current.version} is retired` : ''}.` : ask?.r.status === 'current' ? 'The download page then says that no version is available yet, until you make another one current.' : 'It can no longer be made current.'}</p>
    </Confirm>
  </div>;
}
