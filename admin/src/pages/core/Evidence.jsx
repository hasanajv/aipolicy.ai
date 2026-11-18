// Sources & datasets → Evidence: documents, passages and claims, copied from the existing evidence tables by the nightly
// sync (the existing tables stay where evidence is edited, and the public pages keep reading them). Each claim shows its
// verification dimensions separately, exactly as the source row records them: nothing is upgraded, a bulk publication is
// not a review, an empty quotation stays empty. Read-only. Internal only: no public page shows these tables yet.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Pager, Search, useDebounced, toast, errText, ago, fmtDateTime } from '../../ui.jsx';
import { Select, Ext, num } from '../intel/common.jsx';

const enc = encodeURIComponent;
const ORIGIN = { intel_evidence: 'Law & Standards evidence', intel_source_checks: 'Verification engine checks', im_sources: 'Incident Map case sources', algo_systems: 'Algorithm Register entries' };
const SUBJECT = { intel_records: 'Law & Standards record', intel_institutions: 'Law & Standards institution', intel_proposals: 'Law & Standards proposal', im_cases: 'Incident Map case', algo_systems: 'Register entry' };
const tone = (dim, v) => (v == null ? 'off' : { supported: 'ok', retrieved: 'ok', retrieved_and_read: 'ok', individually_reviewed: 'ok', contradicted: 'bad', broken: 'bad', blocked: 'bad', partly_supported: 'work', not_stated: 'work' }[v] ?? 'off');

export default function Evidence() {
  const { data: s, loading, reload } = useLoad('/evidence');
  const [f, setF] = useState({ q: '', collection: '', state: '', page: 1 });
  const q = useDebounced(f.q);
  const qs = new URLSearchParams(Object.entries({ ...f, q }).filter(([, v]) => v !== '' && v !== 1)).toString();
  const { data: docs, loading: dl } = useLoad(`/evidence/documents${qs ? `?${qs}` : ''}`);
  const [busy, setBusy] = useState(false);
  const set = (p) => setF({ ...f, page: 1, ...p });
  const sync = async () => { setBusy(true); const r = await api('POST', '/evidence/sync'); setBusy(false); if (!r.ok) return toast(errText(r), 'bad');
    const n = Object.values(r.data.stats.claims_created).reduce((a, b) => a + b, 0); toast(`Evidence in step: ${n} claims added, ${r.data.stats.claims_superseded} superseded`); reload(); };
  const v = s?.vocab;
  const row = (list, labels) => list?.map((x) => `${labels?.[x.k] ?? x.k ?? 'not recorded'} ${num(x.n)}`).join(' · ') || '—';
  return (
    <div class="stack">
      <PageHeader title="Evidence" sub="Documents (each cited or retrieved address), their retrievals, the quotations found in them, and one claim per statement of a dataset record, with its verification checks kept separate. Copied from the existing evidence tables every night; edit evidence where it lives."
        actions={<Button loading={busy} onClick={sync}><Icon name="refresh" size={15} />Sync now</Button>} />
      {loading && !s ? <div class="card"><Loading /></div> : s && <>
        <div class="grid grid--4">
          <div class="card card__pad stat"><span>Documents</span><strong>{num(s.documents)}</strong></div>
          <div class="card card__pad stat"><span>Retrievals recorded</span><strong>{num(s.versions)}</strong></div>
          <div class="card card__pad stat"><span>Quotations (passages)</span><strong>{num(s.passages)}</strong></div>
          <div class="card card__pad stat"><span>Claims</span><strong>{num(s.claims)}</strong></div>
        </div>
        <section class="card card__pad"><h2 class="nr-h">How far the evidence has been checked</h2>
          <dl class="kv">
            <div><dt>Claims by origin</dt><dd>{row(s.by_origin, ORIGIN)}</dd></div>
            <div><dt>How each claim was made</dt><dd>{row(s.by_method, v?.methods)}</dd></div>
            <div><dt>Does the source support it?</dt><dd>{row(s.by_support, v?.dimensions?.claim_support)}</dd></div>
            <div><dt>Reviewed by a person?</dt><dd>{row(s.by_human_review, v?.dimensions?.human_review)}</dd></div>
            <div><dt>Could the source be reached?</dt><dd>{row(s.by_accessibility, v?.dimensions?.source_accessibility)}</dd></div>
            <div><dt>Quotation found in the retrieved text</dt><dd>{row(s.quote_found, { true: 'found', false: 'not found' })} (of {num(s.with_quote)} claims with a quotation)</dd></div>
            <div><dt>Documents</dt><dd>{row(s.documents_by_collection, v?.collection)} · {row(s.documents_by_retrieval, v?.retrieval_state)}</dd></div>
            <div><dt>Superseded claims kept</dt><dd>{num(s.superseded)} · source row no longer exists: {num(s.source_row_missing)}</dd></div>
          </dl>
          <p class="muted" style="margin:8px 0 0; font-size:13px">Last sync {s.last_sync ? ago(s.last_sync) : 'never'}. Each value comes from what the existing table records, by a fixed rule; "not recorded" means the row says nothing about it.</p>
        </section>
      </>}
      <StoragePanel onSubmitted={reload} />
      <div class="toolbar" style="margin:0">
        <Search value={f.q} onInput={(x) => set({ q: x })} placeholder="Address, title or publisher" />
        <Select label="Collected as" value={f.collection} onChange={(x) => set({ collection: x })} options={v?.collection ?? {}} />
        <Select label="Retrieval" value={f.state} onChange={(x) => set({ state: x })} options={v?.retrieval_state ?? {}} />
      </div>
      <div class="card">
        {dl && !docs ? <Loading /> : !docs?.items.length ? <Empty icon="book" title="No documents match" text="Change the search, or run Sync now if the tables are new." /> : <>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Documents"><table class="t"><thead><tr><th>Document</th><th>Collected as</th><th>Retrieval</th><th>Claims</th><th>Quotations</th></tr></thead>
            <tbody>{docs.items.map((d) => <tr><td><a href={`#/evidence/${d.id}`}><strong>{d.title ?? d.url}</strong></a><div class="muted" style="font-size:12px; word-break:break-all">{d.url}{d.publisher ? ` · ${d.publisher}` : ''}</div></td>
              <td style="font-size:13px">{v?.collection?.[d.collection_method] ?? d.collection_method}</td>
              <td style="font-size:13px">{v?.retrieval_state?.[d.retrieval_state] ?? d.retrieval_state}<div class="muted" style="font-size:12px">{d.versions} recorded{d.last_retrieved_at ? `, last ${fmtDateTime(d.last_retrieved_at)}` : ''}</div></td>
              <td>{num(d.claims)}</td><td>{num(d.passages)}</td></tr>)}</tbody></table></div>
          <Pager page={docs.page} total={docs.total} pageSize={docs.pageSize} onPage={(p) => setF({ ...f, page: p })} /></>}
      </div>
    </div>
  );
}

const bytes = (n) => { const x = Number(n ?? 0); return x >= 1e9 ? `${(x / 1e9).toFixed(1)} GB` : x >= 1e6 ? `${(x / 1e6).toFixed(1)} MB` : x >= 1e3 ? `${(x / 1e3).toFixed(0)} kB` : `${x} bytes`; };

/** M4.4: what the raw document storage holds, and the manual submission of one address. */
function StoragePanel({ onSubmitted }) {
  const [open, setOpen] = useState(false);
  const { data: r, loading } = useLoad(open ? '/evidence/storage' : null);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => { setBusy(true); const x = await api('POST', '/evidence/submit', { url: url.trim() }); setBusy(false);
    if (!x.ok) return toast(x.data?.message ?? errText(x), 'bad');
    toast(x.data.changed ? `Stored as version ${x.data.version_no} (${x.data.storage === 'raw_stored' ? 'copy kept' : 'metadata and checksum only'})` : 'Unchanged since the last retrieval'); setUrl(''); onSubmitted?.(); };
  return (
    <section class="card"><div class="card__head"><h2>Raw document storage</h2><Button size="sm" variant="ghost" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show storage report'}</Button></div>
      {open && <div class="card__pad">{loading && !r ? <Loading /> : r && <>
        <dl class="kv">
          <div><dt>Stored copies (content-addressed)</dt><dd>{num(r.raw.files)} files · {bytes(r.raw.bytes)}</dd></div>
          <div><dt>Connector retrievals</dt><dd>{num(r.versions.connector)} versions: {num(r.versions.raw_stored)} with a copy, {num(r.versions.metadata_only)} metadata and checksum only (licence unknown or not permitting copies) · {num(r.versions.texts)} extracted texts</dd></div>
          <div><dt>By type</dt><dd>{r.raw_by_type.map((x) => `${x.k} ${num(x.n)} (${bytes(x.bytes)})`).join(' · ') || '—'}</dd></div>
          <div><dt>Languages detected</dt><dd>{r.by_language.map((x) => `${x.k} ${num(x.n)}`).join(' · ') || '—'}</dd></div>
          <div><dt>On disk, by folder</dt><dd>{r.disk.map((x) => `${x.dir}/ ${num(x.files)} files, ${bytes(x.bytes)}${x.complete ? '' : ' (at least)'}`).join(' · ') || '—'}</dd></div>
          <div><dt>Retention</dt><dd>{r.retention}</dd></div>
        </dl>
        {r.by_source.length > 0 && <div class="table-wrap" tabIndex={0} role="region" aria-label="Storage by source"><table class="t t--mini"><thead><tr><th>Source</th><th>Documents</th><th>Versions</th><th>Metadata only</th><th>Stored</th></tr></thead>
          <tbody>{r.by_source.map((x) => <tr><td>{x.k ? <a href={`#/sources/${enc(x.k)}`}>{x.name ?? x.k}</a> : <span class="muted">no registered source</span>}</td><td>{num(x.documents)}</td><td>{num(x.versions)}</td><td>{num(x.metadata_only)}</td><td>{bytes(x.bytes)}</td></tr>)}</tbody></table></div>}
        <div class="row" style="gap:8px; margin-top:12px"><input class="input" style="flex:1" type="url" placeholder="Submit one public address by hand (read once, robots.txt honoured)" value={url} onInput={(e) => setUrl(e.currentTarget.value)} />
          <Button loading={busy} disabled={!url.trim()} onClick={submit}>Retrieve and store</Button></div>
      </>}</div>}
    </section>
  );
}

export function DocumentDetail({ id }) {
  const { data, loading } = useLoad(`/evidence/documents/${enc(id)}`);
  const { data: s } = useLoad('/evidence');
  const [ctx, setCtx] = useState({});
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data) return <><PageHeader back={{ href: '#/evidence', label: 'Evidence' }} title="Document not found" /><div class="card"><Empty title="Check the address, or go back to the list." /></div></>;
  const d = data.document, v = s?.vocab, dims = v?.dimensions ?? {};
  const showCtx = async (pid) => { const r = await api('GET', `/evidence/passages/${pid}`); if (r.ok) setCtx({ ...ctx, [pid]: r.data }); };
  const Dim = ({ k, val }) => <span class={`pill pill--${tone(k, val)}`} title={k.replace(/_/g, ' ')}>{val == null ? 'not recorded' : dims[k]?.[val] ?? val}</span>;
  return (
    <div class="stack">
      <PageHeader back={{ href: '#/evidence', label: 'Evidence' }} title={d.title ?? d.url} sub={<><Ext href={d.url} /> · {v?.collection?.[d.collection_method] ?? d.collection_method} · {v?.retrieval_state?.[d.retrieval_state] ?? d.retrieval_state}</>} />
      <section class="card card__pad"><h2 class="nr-h">Document</h2>
        <dl class="kv">
          <div><dt>Address (matching key)</dt><dd style="word-break:break-all">{d.url_key}</dd></div>
          <div><dt>Publisher</dt><dd>{d.publisher ?? '—'}</dd></div>
          <div><dt>Language</dt><dd>{d.language ?? '—'}</dd></div>
          <div><dt>Licence</dt><dd>{d.licence ?? 'not stated by the source'}</dd></div>
          <div><dt>Source in the registry</dt><dd>{d.source_id ? <a href={`#/sources/${enc(d.source_id)}`}>{d.source_name ?? d.source_id}</a> : 'not linked'}</dd></div>
          <div><dt>Storage</dt><dd>{d.storage_class === 'public_source' ? 'public source document' : d.storage_class}</dd></div>
          <div><dt>First seen</dt><dd>{d.first_seen_at ? fmtDateTime(d.first_seen_at) : '—'}</dd></div>
        </dl></section>
      <section class="card"><div class="card__head"><h2>Retrievals</h2><span class="muted">{data.versions.length}</span></div>
        {!data.versions.length ? <p class="card__pad muted" style="margin:0">Cited, but no retrieval is recorded.</p> :
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Retrievals"><table class="t t--mini"><thead><tr><th>When</th><th>By</th><th>HTTP</th><th>Content</th><th>Checksum (SHA-256)</th><th>Stored</th></tr></thead>
            <tbody>{data.versions.map((x) => <tr><td>{x.retrieved_at ? fmtDateTime(x.retrieved_at) : '—'}</td><td style="font-size:12.5px">{x.retrieved_by}{x.source_updated ? <div class="muted">source updated {x.source_updated}</div> : ''}</td>
              <td>{x.http_status ?? '—'}{x.access && x.access !== 'ok' ? <div class="err-text" style="font-size:12px">{x.access}</div> : ''}</td>
              <td style="font-size:12.5px">{x.mime ?? '—'}{x.bytes != null ? ` · ${num(x.bytes)} bytes` : ''}{x.content_retrieved === false ? ' · not retrieved' : ''}</td>
              <td><code style="font-size:11px">{x.checksum_sha256 ? `${x.checksum_sha256.slice(0, 16)}…` : '—'}</code></td><td style="font-size:12px">{x.version_no ? <div>version {x.version_no}{x.language ? ` · ${x.language}` : ''}</div> : ''}{x.storage_policy === 'metadata_only' ? <div class="muted" title={x.storage_basis ?? ''}>metadata and checksum only</div> : x.storage_path ? <div>copy kept</div> : ''}{x.text_path ? `${num(x.text_chars)} characters of text` : x.storage_policy ? '' : '—'}</td></tr>)}</tbody></table></div>}</section>
      <section class="card"><div class="card__head"><h2>Quotations</h2><span class="muted">{data.passages.length}</span></div>
        {!data.passages.length ? <p class="card__pad muted" style="margin:0">No quotation from this document is recorded.</p> : <ul class="activity">{data.passages.map((p) => <li style="flex-direction:column; gap:4px">
          <span>“{p.text}”</span>
          <span class="muted" style="font-size:12px">{p.page ? `page ${p.page} · ` : ''}{p.char_start != null ? `characters ${num(p.char_start)}–${num(p.char_end)} of the stored text (${p.located_by.replace('program:', 'found ')})` : p.located_by === 'not_found_in_text' ? 'not found in the stored text' : 'no stored text to locate it in'}</span>
          {p.char_start != null && (ctx[p.id] ? <span style="font-size:12.5px"><span class="muted">…{ctx[p.id].before}</span><mark>{ctx[p.id].text}</mark><span class="muted">{ctx[p.id].after}…</span></span>
            : <span><Button size="sm" variant="ghost" onClick={() => showCtx(p.id)}>Show in context</Button></span>)}</li>)}</ul>}</section>
      <section class="card"><div class="card__head"><h2>Claims citing it</h2><span class="muted">{data.claims.length}</span></div>
        {!data.claims.length ? <p class="card__pad muted" style="margin:0">None.</p> :
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Claims"><table class="t t--mini"><thead><tr><th>Record and field</th><th>Claim</th><th>Method</th><th>Checks (each separate)</th></tr></thead>
            <tbody>{data.claims.map((c) => <tr class={c.legacy_missing_at ? 'is-off' : ''}><td style="font-size:12.5px">{SUBJECT[c.subject_type] ?? c.subject_type}<div class="muted">{c.subject_id} · {c.field}</div></td>
              <td style="font-size:13px; max-width:320px">{c.claim_text ?? <span class="muted">no statement recorded</span>}{c.quote && <div class="muted" style="font-size:12px">“{c.quote.length > 200 ? `${c.quote.slice(0, 200)}…` : c.quote}”</div>}{c.location && <div class="muted" style="font-size:12px">at {c.location}</div>}</td>
              <td style="font-size:12.5px">{v?.methods?.[c.method] ?? c.method}{c.method_note && <div class="muted">{c.method_note}</div>}</td>
              <td><div class="row" style="gap:4px; flex-wrap:wrap"><Dim k="claim_support" val={c.claim_support} /><Dim k="source_accessibility" val={c.source_accessibility} /><Dim k="retrieval" val={c.retrieval} />
                <Dim k="source_authority" val={c.source_authority} /><Dim k="human_review" val={c.human_review} />{c.classification_confidence && <Dim k="classification_confidence" val={c.classification_confidence} />}
                {c.quote && <span class={`pill pill--${c.quote_found ? 'ok' : c.quote_found === false ? 'bad' : 'off'}`}>{c.quote_found == null ? 'quotation not checked' : c.quote_found ? 'quotation found in text' : 'quotation not found in text'}</span>}
                {c.value_in_text != null && <span class={`pill pill--${c.value_in_text ? 'ok' : 'work'}`}>{c.value_in_text ? 'claimed value found in text' : 'claimed value not found in text'}</span>}</div></td></tr>)}</tbody></table></div>}</section>
    </div>
  );
}
