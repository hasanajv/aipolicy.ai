// Sources & datasets → Suggested sources (M4.10): one list fed by every discovery path (Hub links, Wikidata, press
// promotion, news discovery, addresses in collected official documents, RSS autodiscovery, sitemaps, publication-page
// patterns, free open-data catalogues). Deterministic rules only, no AI. A suggestion is never collected or trusted on its
// own: an administrator accepts it (registered, switched off until a person switches it on), rejects it with a reason, or
// merges it with an existing source (only its empty fields are filled).
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Pager, Field, Dialog, Search, useDebounced, toast, errText, ago, fmtDateTime } from '../../ui.jsx';
import { Select, Ext, num } from '../intel/common.jsx';

const STATUS = { pending: 'Waiting for review', accepted: 'Accepted', rejected: 'Rejected', merged: 'Merged' };
const FREE = { yes: 'Free and public', no: 'Not free and public', unknown: 'Not checked yet' };
const pill = (s) => ({ pending: 'new', accepted: 'ok', merged: 'ok', rejected: 'off' }[s] ?? 'off');

export default function Suggestions() {
  const [f, setF] = useState({ status: 'pending', q: '', method: '', kind: '', dataset: '', official: '', free: '', country: '', page: 1 });
  const q = useDebounced(f.q);
  const qs = new URLSearchParams(Object.entries({ ...f, q }).filter(([, v]) => v !== '' && v !== 1)).toString();
  const { data, loading, reload } = useLoad(`/sources/suggestions?${qs}`);
  const { data: meta } = useLoad('/sources/suggestions/meta');
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (p) => setF({ ...f, page: 1, ...p });
  const runNow = async () => { setBusy(true); const r = await api('POST', '/sources/suggestions/run'); setBusy(false); if (!r.ok) return toast(errText(r), 'bad'); toast(`Offline steps done: ${num(r.data.created ?? 0)} new suggestions`); reload(); };
  return (
    <div class="stack">
      <PageHeader title="Suggested sources" sub="Sources found by the platform's discovery rules (no AI), each with how and where it was found, what robots.txt, the terms and the licence say, and whether it is free and public. Nothing here is collected or trusted until an administrator accepts it — and an accepted source starts switched off."
        actions={<>{meta?.can_decide && <Button loading={busy} onClick={runNow}><Icon name="refresh" size={15} />Run offline steps now</Button>}<Button variant="primary" onClick={() => setAdding(true)}><Icon name="plus" size={15} />Suggest a source</Button></>} />
      {data && <div class="grid grid--4">{Object.entries(STATUS).map(([k, l]) => <button type="button" class="card card__pad stat" style="text-align:left" onClick={() => set({ status: k })}><span>{l}</span><strong>{num(data.counts?.[k] ?? 0)}</strong></button>)}</div>}
      <div class="toolbar" style="margin:0">
        <Search value={f.q} onInput={(v) => set({ q: v })} placeholder="Address or name" />
        <Select label="Status" value={f.status} onChange={(v) => set({ status: v })} options={STATUS} all={null} />
        {meta && <Select label="Found by" value={f.method} onChange={(v) => set({ method: v })} options={meta.methods} />}
        {meta && <Select label="Kind" value={f.kind} onChange={(v) => set({ kind: v })} options={meta.kinds} />}
        {meta && <Select label="Dataset" value={f.dataset} onChange={(v) => set({ dataset: v })} options={Object.fromEntries(meta.datasets.map((d) => [d, d]))} />}
        <Select label="Official" value={f.official} onChange={(v) => set({ official: v })} options={{ yes: 'Official', no: 'Not official' }} />
        <Select label="Free and public" value={f.free} onChange={(v) => set({ free: v })} options={FREE} />
      </div>
      <div class="card">
        {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="list" title="No suggestion matches" text="The daily discovery run (04:35 UTC) adds what the rules find." /> : <>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Suggested sources"><table class="t"><thead><tr><th>Suggested source</th><th>Found by</th><th>Proposed</th><th>Checks</th><th>Seen</th></tr></thead>
            <tbody>{data.items.map((s) => <tr>
              <td style="max-width:340px"><a href={`#/source-suggestions/${s.id}`}><strong>{s.name ?? s.domain}</strong></a><div class="muted" style="font-size:12px; word-break:break-all">{s.url}</div>
                {s.matched_source_id && <div style="font-size:12px">Same site as <a href={`#/sources/${encodeURIComponent(s.matched_source_id)}`}>{s.matched_source_name ?? s.matched_source_id}</a></div>}</td>
              <td style="font-size:12.5px">{s.found_by.map((m) => meta?.methods?.[m] ?? m).join('; ')}</td>
              <td style="font-size:12.5px">{meta?.kinds?.[s.kind] ?? s.kind}{s.category ? ` · ${meta?.categories?.[s.category] ?? s.category}` : ''}<div class="muted">{s.country_name ?? s.country ?? 'country unknown'}{s.datasets.length ? ` · ${s.datasets.join(', ')}` : ''}</div></td>
              <td style="font-size:12.5px">{s.official ? 'Official' : 'Not official'} · {FREE[s.free_public]}<div class="muted">robots.txt: {s.robots_status.replace('_', ' ')}{s.licence ? ` · ${s.licence}` : ''}</div></td>
              <td style="font-size:12.5px">{num(s.seen)}× <div class="muted">{ago(s.last_seen_at)}</div></td>
            </tr>)}</tbody></table></div>
          <Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={(page) => setF({ ...f, page })} />
        </>}
      </div>
      <AddSuggestion open={adding} meta={meta} onClose={() => setAdding(false)} onDone={() => { setAdding(false); reload(); }} />
    </div>
  );
}

function AddSuggestion({ open, meta, onClose, onDone }) {
  const [v, setV] = useState({ url: '', name: '', country: '', note: '' });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const r = await api('POST', '/sources/suggestions', { url: v.url, ...(v.name ? { name: v.name } : {}), ...(v.country ? { country: v.country.toUpperCase() } : {}), ...(v.note ? { note: v.note } : {}) });
    setBusy(false);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast('Suggestion recorded for review'); setV({ url: '', name: '', country: '', note: '' }); onDone();
  };
  return <Dialog open={open} title="Suggest a source" onClose={onClose} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={save}>Suggest</Button></>}>
    <div class="stack">
      <Field label="Address" hint="A public http(s) address. Addresses already in the registry are refused."><input class="input" value={v.url} onInput={(e) => setV({ ...v, url: e.currentTarget.value })} /></Field>
      <Field label="Name (optional)"><input class="input" value={v.name} onInput={(e) => setV({ ...v, name: e.currentTarget.value })} /></Field>
      <Field label="Country code (optional)" hint="ISO 3166-1 alpha-2, EU or INT"><input class="input" value={v.country} maxLength={3} onInput={(e) => setV({ ...v, country: e.currentTarget.value })} /></Field>
      <Field label="Why (optional)"><input class="input" value={v.note} onInput={(e) => setV({ ...v, note: e.currentTarget.value })} /></Field>
      {meta && <p class="muted" style="margin:0; font-size:12.5px">Found by: “{meta.methods.manual}”. An administrator decides.</p>}
    </div>
  </Dialog>;
}

export function SuggestionDetail({ id }) {
  const { data, loading, reload } = useLoad(`/sources/suggestions/${id}`);
  const { data: meta } = useLoad('/sources/suggestions/meta');
  const [dlg, setDlg] = useState(null);
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data) return <div class="card"><Empty icon="alert" title="Not found" /></div>;
  const s = data.suggestion;
  return (
    <div class="stack">
      <PageHeader title={s.name ?? s.domain} back={{ href: '#/source-suggestions', label: 'Suggested sources' }} sub={<><span class={`pill pill--${pill(s.status)}`}>{STATUS[s.status]}</span> {s.decided_by ? ` by ${s.decided_by}, ${fmtDateTime(s.decided_at)}` : ''}</>}
        actions={data.can_decide && s.status === 'pending' && <><Button variant="primary" onClick={() => setDlg('accept')}>Accept (registered, switched off)</Button>{data.merge_candidates.length > 0 && <Button onClick={() => setDlg('merge')}>Merge with a source</Button>}<Button variant="ghost" onClick={() => setDlg('reject')}>Reject</Button></>} />
      {!data.can_decide && s.status === 'pending' && <p class="muted" style="margin:0">Only an administrator decides on a suggested source.</p>}
      {data.source && <p style="margin:0">Registry entry: <a href={`#/sources/${encodeURIComponent(data.source.id)}`}>{data.source.name}</a> ({data.source.enabled ? 'switched on' : 'switched off'})</p>}
      <section class="card card__pad"><dl class="kv">
        <div><dt>Address</dt><dd><Ext href={s.url} /></dd></div>
        <div><dt>Kind</dt><dd>{meta?.kinds?.[s.kind] ?? s.kind}{s.connector ? ` · read as: ${meta?.connectors?.[s.connector] ?? s.connector}` : ''}</dd></div>
        <div><dt>Proposed</dt><dd>{s.category ? meta?.categories?.[s.category] ?? s.category : 'category not judged'} · {s.country_name ?? s.country ?? 'country unknown'} · datasets: {s.datasets.join(', ') || 'none proposed'}{s.languages.length ? ` · languages ${s.languages.join(', ')}` : ''}</dd></div>
        <div><dt>Official</dt><dd>{s.official == null ? 'not judged' : s.official ? 'Yes' : 'No'}{s.official_basis ? ` (${s.official_basis})` : ''}</dd></div>
        <div><dt>Free and public</dt><dd>{FREE[s.free_public]}{s.free_public_basis ? ` — ${s.free_public_basis}` : ''} · proposed access: {s.access.replace(/_/g, ' ')}</dd></div>
        <div><dt>robots.txt</dt><dd>{s.robots_status.replace('_', ' ')}{s.robots_checked_at ? ` (checked ${fmtDateTime(s.robots_checked_at)})` : ''}</dd></div>
        <div><dt>Terms and licence</dt><dd>{s.terms_url ? <Ext href={s.terms_url}>terms page</Ext> : 'no terms page found'}{s.licence ? ` · licence ${s.licence}` : ' · no licence found'}{s.licence_basis ? ` (${s.licence_basis})` : ''}{s.terms_note ? ` · ${s.terms_note}` : ''}</dd></div>
        <div><dt>Rules matched</dt><dd style="font-size:13px">{s.rules.join(', ') || '—'}</dd></div>
        <div><dt>Seen</dt><dd>{num(s.seen)} time(s); first {fmtDateTime(s.first_seen_at)}, last {fmtDateTime(s.last_seen_at)}{s.probe_status === 'failed' ? ` · probe failed: ${s.probe_error}` : ''}</dd></div>
      </dl></section>
      <section class="card card__pad"><h2 class="nr-h">Evidence</h2>
        <ul style="margin:0; padding-left:18px; font-size:13px">{s.evidence.map((e) => <li><strong>{meta?.methods?.[e.method] ?? e.method}</strong>{e.rule ? ` (${e.rule})` : ''} · {fmtDateTime(e.at)}
          {e.found_on && <div>Found on: <Ext href={e.found_on} /></div>}{e.text && <div class="muted">“{e.text}”</div>}{e.detail && <div class="muted">{e.detail}</div>}</li>)}</ul>
      </section>
      {data.merge_candidates.length > 0 && <section class="card card__pad"><h2 class="nr-h">Registered sources on the same site</h2>
        <ul style="margin:0; padding-left:18px; font-size:13px">{data.merge_candidates.map((m) => <li><a href={`#/sources/${encodeURIComponent(m.id)}`}>{m.name}</a> <span class="muted">· {m.id} · {m.enabled ? 'on' : 'off'}{m.trusted ? '' : ' · untrusted'}</span></li>)}</ul></section>}
      <Decide kind={dlg} s={s} meta={meta} candidates={data.merge_candidates} onClose={() => setDlg(null)} onDone={() => { setDlg(null); reload(); }} />
    </div>
  );
}

function Decide({ kind, s, meta, candidates, onClose, onDone }) {
  const [v, setV] = useState({ name: '', category: '', datasets: '', note: '', source_id: '', fill_empty: true });
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    const body = kind === 'accept' ? { ...(v.name ? { name: v.name } : {}), ...(v.category ? { category: v.category } : {}), ...(v.datasets ? { datasets: v.datasets.split(',').map((x) => x.trim()).filter(Boolean) } : {}), ...(v.note ? { note: v.note } : {}) }
      : kind === 'reject' ? { note: v.note } : { source_id: v.source_id || candidates[0]?.id, fill_empty: v.fill_empty, ...(v.note ? { note: v.note } : {}) };
    const r = await api('POST', `/sources/suggestions/${s.id}/${kind}`, body);
    setBusy(false);
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast(kind === 'accept' ? 'Registered, switched off. Switch it on in the source registry once checked.' : kind === 'reject' ? 'Rejected' : `Merged${r.data.filled?.length ? `; filled ${r.data.filled.join(', ')}` : ''}`);
    onDone();
  };
  return <Dialog open={!!kind} title={kind === 'accept' ? 'Accept this source' : kind === 'reject' ? 'Reject this suggestion' : 'Merge with a registered source'} onClose={onClose}
    footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={go}>{kind === 'accept' ? 'Accept' : kind === 'reject' ? 'Reject' : 'Merge'}</Button></>}>
    <div class="stack">
      {kind === 'accept' && <>
        <p style="margin:0; font-size:13px">A registry entry is created from the address and the findings, <strong>switched off</strong>. A person switches it on after checking it.{s.free_public === 'no' ? ' This address was found not free and public: it can only be registered as not collected.' : ''}</p>
        <Field label="Name"><input class="input" placeholder={s.name ?? s.domain} value={v.name} onInput={(e) => setV({ ...v, name: e.currentTarget.value })} /></Field>
        {meta && <Field label="Category"><select class="select" value={v.category} onChange={(e) => setV({ ...v, category: e.currentTarget.value })}><option value="">{s.category ? `As proposed (${meta.categories[s.category] ?? s.category})` : 'Other'}</option>{Object.entries(meta.categories).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>}
        <Field label="Datasets" hint={`Comma-separated dataset ids; proposed: ${s.datasets.join(', ') || 'none'}`}><input class="input" value={v.datasets} onInput={(e) => setV({ ...v, datasets: e.currentTarget.value })} /></Field>
      </>}
      {kind === 'merge' && <>
        <Field label="Registered source"><select class="select" value={v.source_id} onChange={(e) => setV({ ...v, source_id: e.currentTarget.value })}>{candidates.map((c) => <option value={c.id}>{c.name} ({c.id})</option>)}</select></Field>
        <label class="row" style="gap:8px; font-size:13px"><input type="checkbox" checked={v.fill_empty} onChange={(e) => setV({ ...v, fill_empty: e.currentTarget.checked })} />Fill the source's empty fields from this suggestion (nothing is overwritten)</label>
      </>}
      <Field label={kind === 'reject' ? 'Reason (required)' : 'Note (optional)'}><input class="input" value={v.note} onInput={(e) => setV({ ...v, note: e.currentTarget.value })} /></Field>
    </div>
  </Dialog>;
}
