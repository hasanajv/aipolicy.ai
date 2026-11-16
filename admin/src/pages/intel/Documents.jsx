// Intelligence Hub → Documents: the processing centre. Every retrieved page or file, its pipeline state, and — for one
// document — the original text next to what the model extracted and what the automatic checks removed.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Pager, Field, Dialog, Search, useDebounced, toast, errText, ago, fmtDateTime } from '../../ui.jsx';
import { Pill, STATE, PROPOSAL, JOB, JOB_TYPE, KIND, CONF, GRADE, QuotedText, ReasonDialog, Ext, fieldLabel, show, num, hashQuery } from './common.jsx';

export default function Documents() {
  const hq = hashQuery();
  const [f, setF] = useState({ state: hq.get('state') ?? '', source: hq.get('source') ?? '', country: '', lang: '', q: '', page: 1 });
  const q = useDebounced(f.q);
  const qs = new URLSearchParams(Object.entries({ ...f, q }).filter(([, v]) => v !== '' && v !== 1)).toString();
  const { data, loading, reload } = useLoad(`/intel/documents${qs ? `?${qs}` : ''}`);
  const [adding, setAdding] = useState(false);
  const set = (p) => setF({ ...f, page: 1, ...p });
  const counts = Object.fromEntries((data?.states ?? []).map((s) => [s.state, s.n]));
  return (
    <div class="stack">
      <PageHeader title="Documents" sub="Pages and files the crawler retrieved. Each passes through: retrieved → processing (AI extraction with quote checks) → awaiting verification → published, or is set aside as not relevant, duplicate or failed."
        actions={<Button variant="primary" onClick={() => setAdding(true)}><Icon name="plus" size={15} />Add a document by address</Button>} />
      <div class="chips" role="group" aria-label="Pipeline state">
        <button type="button" class="chip" aria-pressed={!f.state} onClick={() => set({ state: '' })}>All</button>
        {Object.entries(STATE).filter(([k]) => counts[k]).map(([k, [, l]]) => <button type="button" class="chip" aria-pressed={f.state === k} onClick={() => set({ state: k })}>{l} {num(counts[k])}</button>)}
      </div>
      <div class="toolbar" style="margin:0">
        <Search value={f.q} onInput={(v) => set({ q: v })} placeholder="Title or address" />
        <label class="row" style="gap:6px; font-size:13px">Country <input class="input" style="width:70px" maxLength={3} value={f.country} onInput={(e) => set({ country: e.currentTarget.value.toUpperCase() })} /></label>
        <label class="row" style="gap:6px; font-size:13px">Language <input class="input" style="width:60px" maxLength={3} value={f.lang} onInput={(e) => set({ lang: e.currentTarget.value.toLowerCase() })} placeholder="de" /></label>
        {f.source && <span class="tag">Source: {f.source} <button type="button" class="linkbtn" onClick={() => set({ source: '' })} aria-label="Clear source filter">×</button></span>}
      </div>
      <div class="card">
        {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="book" title="No documents" text="Documents appear when the crawler finds them." /> : <>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Documents">
            <table class="t"><thead><tr><th>Document</th><th>State</th><th>Class · language</th><th>Country · grade</th><th>Found</th><th>Waiting</th></tr></thead>
              <tbody>{data.items.map((d) => <tr>
                <td style="max-width:420px"><a href={`#/hub/documents/${d.id}`}><strong>{d.title_en || d.title || d.url}</strong></a>
                  <div class="muted" style="font-size:12px; overflow-wrap:anywhere">{d.source ?? d.discovered_via} · {d.url}</div>{d.error && <div class="err-text" style="font-size:12px">{d.error}</div>}</td>
                <td><Pill map={STATE} v={d.state} />{d.needs_ocr && <div class="muted" style="font-size:12px">needs OCR</div>}</td>
                <td>{d.doc_class ?? '—'}<div class="muted" style="font-size:12px">{d.language ?? '?'}{d.pages ? ` · ${d.pages} pages` : ''}</div></td>
                <td>{d.country ?? '—'} · {d.grade ?? '?'}</td>
                <td class="muted">{ago(d.first_seen_at)}{d.changed_at && <div style="font-size:12px">changed {ago(d.changed_at)}</div>}</td>
                <td>{d.pending ? <a class="pill pill--new" href={`#/hub/documents/${d.id}`}>{d.pending} to verify</a> : '—'}</td>
              </tr>)}</tbody></table>
          </div>
          <Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={(p) => setF({ ...f, page: p })} />
        </>}
      </div>
      <AddDocument open={adding} onClose={() => setAdding(false)} onAdded={(id) => { setAdding(false); reload(); location.hash = `#/hub/documents/${id}`; }} />
    </div>
  );
}

function AddDocument({ open, onClose, onAdded }) {
  const [v, setV] = useState({ url: '', country: '', grade: '' });
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    const r = await api('POST', '/intel/documents', { url: v.url.trim(), ...(v.country ? { country: v.country.toUpperCase() } : {}), ...(v.grade ? { grade: v.grade } : {}) });
    setBusy(false);
    if (!r.ok) return toast(errText(r), 'bad');
    toast('Queued: the worker fetches and processes it'); onAdded(r.data.id);
  };
  return (
    <Dialog open={open} onClose={onClose} title="Add a document by address"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={!/^https?:\/\//.test(v.url.trim())} onClick={go}>Add and process</Button></>}>
      <p style="margin:0">For an official document the crawler has not found. It is fetched (robots.txt honoured), processed like any other, and its proposals wait for verification.</p>
      <Field label="Address"><input class="input" type="url" value={v.url} onInput={(e) => setV({ ...v, url: e.currentTarget.value })} placeholder="https://…" /></Field>
      <div class="grid grid--2" style="gap:12px">
        <Field label="Country (optional)"><input class="input" maxLength={3} value={v.country} onInput={(e) => setV({ ...v, country: e.currentTarget.value })} /></Field>
        <Field label="Grade (optional)"><select class="select" value={v.grade} onChange={(e) => setV({ ...v, grade: e.currentTarget.value })}><option value="">Unknown</option>{Object.entries(GRADE).map(([k, l]) => <option value={k}>{l}</option>)}</select></Field>
      </div>
    </Dialog>
  );
}

export function DocumentDetail({ id }) {
  const { data, loading, reload } = useLoad(`/intel/documents/${id}`);
  const [dlg, setDlg] = useState(null);
  const [busy, setBusy] = useState(false);
  if (loading && !data) return <div class="card"><Loading rows={8} /></div>;
  if (!data) return <><PageHeader title="Document not found" /><div class="card"><Empty title="Check the address, or go back to the list." /></div></>;
  const d = data.document;
  const x = d.extraction ?? null;
  const checks = Array.isArray(d.checks) ? d.checks : [];
  const quotes = (x?.records ?? []).flatMap((r) => [...(r.evidence ?? []).map((e) => e.quote), ...(r.milestones ?? []).map((m) => m.quote), ...(r.provisions ?? []).map((p) => p.quote)]);
  const reprocess = async () => { setBusy(true); const r = await api('POST', `/intel/documents/${id}/reprocess`); setBusy(false); if (!r.ok) return toast(errText(r), 'bad'); toast(r.data.queued ? 'Queued for processing' : 'Already queued'); reload(); };
  const setState = async (state, reason) => { const r = await api('POST', `/intel/documents/${id}/state`, { state, reason }); if (!r.ok) { toast(errText(r), 'bad'); return false; } toast('Saved'); reload(); };
  return (
    <div class="stack">
      <PageHeader back={{ href: '#/hub/documents', label: 'Documents' }} title={d.title_en || d.title || 'Untitled document'} sub={<>{d.title_en && d.title && d.title !== d.title_en && <span lang={d.language || undefined}>{d.title} · </span>}<Ext href={d.url} /></>}
        actions={<><Button loading={busy} onClick={reprocess}><Icon name="refresh" size={15} />Process again</Button>
          {d.state !== 'irrelevant' && <Button onClick={() => setDlg('irrelevant')}>Not relevant</Button>}
          {!['archived'].includes(d.state) && <Button variant="ghost" onClick={() => setDlg('archived')}>Archive</Button>}
          {['irrelevant', 'archived', 'rejected', 'failed'].includes(d.state) && <Button variant="ghost" onClick={() => setDlg('retrieved')}>Put back in the pipeline</Button>}</>} />
      <div class="grid grid--4">
        <div class="card card__pad stat"><span>State</span><strong><Pill map={STATE} v={d.state} /></strong>{d.error && <small class="err-text">{d.error}</small>}</div>
        <div class="card card__pad stat"><span>Source · grade</span><strong style="font-size:15px">{d.source ?? d.discovered_via}</strong><small class="muted">{GRADE[d.grade] ?? 'grade unknown'}</small></div>
        <div class="card card__pad stat"><span>Language · class</span><strong style="font-size:15px">{d.language ?? '?'} · {d.doc_class ?? 'not classified'}</strong><small class="muted">relevance {d.relevance != null ? Math.round(d.relevance * 100) + '%' : '—'}{d.relevance_tags?.length ? ` · ${d.relevance_tags.join(', ')}` : ''}</small></div>
        <div class="card card__pad stat"><span>Retrieved</span><strong style="font-size:15px">{fmtDateTime(d.fetched_at)}</strong><small class="muted">{d.mime ?? '?'}{d.pages ? ` · ${d.pages} pages` : ''}{d.bytes ? ` · ${num(Math.round(d.bytes / 1024))} KB` : ''}{d.needs_ocr ? ' · scanned, needs OCR' : ''}</small></div>
      </div>
      <div class="ih-side">
        <section class="card"><div class="card__head"><h2>Original text</h2><span class="muted" style="font-size:12px">Highlighted: the quotes the extraction relied on</span></div>
          <div class="card__pad"><QuotedText text={d.text} quotes={quotes} /></div>
          <p class="card__pad muted" style="margin:0; font-size:12px; padding-top:0">Content hash {d.content_hash ? d.content_hash.slice(0, 16) + '…' : '—'}. The original file stays at its address; this is the extracted text.</p></section>
        <div class="stack">
          <section class="card"><div class="card__head"><h2>AI extraction</h2>{d.ai_model && <span class="muted" style="font-size:12px">{d.ai_model} · prompt {d.prompt_version}</span>}</div>
            {!x ? <p class="card__pad muted" style="margin:0">Not processed yet.</p> : <div class="card__pad stack" style="gap:12px">
              <p style="margin:0; font-size:13.5px">{x.relevant ? 'Relevant' : 'Not relevant'} · {x.ai_relation} · {x.doc_class} · language {x.language}{x.country ? ` · ${x.country}` : ''}</p>
              {(x.records ?? []).map((r, i) => <div class="ih-box">
                <strong>{KIND[r.kind] ?? r.kind}: {r.title_en}</strong>
                <dl class="kv" style="margin-top:8px">{Object.entries(r).filter(([k, v]) => !['evidence', 'provisions', 'milestones', 'relationships', 'flags', 'title_en', 'kind', 'development', 'match_id'].includes(k) && v != null && !(Array.isArray(v) && !v.length)).map(([k, v]) =>
                  <div><dt>{fieldLabel(k)}</dt><dd>{show(v)}</dd></div>)}</dl>
                {checks[i] && <div class="stack" style="gap:6px; margin-top:8px">
                  <p class="muted" style="margin:0; font-size:12.5px">{checks[i].match ? `Matched an existing record (${checks[i].match})` : 'No existing record matched'} · <Pill map={CONF} v={checks[i].confidence} /></p>
                  {checks[i].dropped?.length > 0 && <div class="notice notice--warn"><Icon name="alert" size={16} /><span><strong>Removed by the checks:</strong> {checks[i].dropped.map((x2) => `${fieldLabel(x2.field)} (${x2.why})`).join('; ')}</span></div>}
                  {checks[i].unknownNumbers?.length > 0 && <div class="notice notice--warn"><Icon name="alert" size={16} /><span>Numbers in the summary not found in the document: {checks[i].unknownNumbers.join(', ')}</span></div>}
                </div>}
              </div>)}
              {(x.institutions ?? []).length > 0 && <p style="margin:0; font-size:13px"><strong>Institutions mentioned:</strong> {x.institutions.map((i) => i.name).join(', ')}</p>}
            </div>}</section>
          <section class="card"><div class="card__head"><h2>Proposals from this document</h2></div>
            {!data.proposals.length ? <p class="card__pad muted" style="margin:0">None.</p> : <ul class="activity">{data.proposals.map((p) => <li style="flex-direction:column; gap:2px"><a href={`#/hub/verify/${p.id}`}><strong>{p.title}</strong></a>
              <span class="muted" style="font-size:12px">{p.action === 'create' ? 'New' : 'Update'} {KIND[p.kind] ?? p.kind} · <Pill map={PROPOSAL} v={p.status} /> · {p.impact === 'high' ? 'high impact' : 'normal'}</span></li>)}</ul>}</section>
          <section class="card"><div class="card__head"><h2>History</h2></div>
            <div class="card__pad stack" style="gap:8px; font-size:13px">
              <p style="margin:0">First found {fmtDateTime(d.first_seen_at)} via {d.discovered_via}{d.changed_at ? `; changed ${fmtDateTime(d.changed_at)}` : ''}; processed {d.processed_at ? fmtDateTime(d.processed_at) : 'not yet'} ({d.attempts} attempt{d.attempts === 1 ? '' : 's'}).</p>
              {data.versions.length > 0 && <p style="margin:0">Earlier versions of the text: {data.versions.map((v) => `${fmtDateTime(v.fetched_at)} (${num(v.length)} characters)`).join('; ')}.</p>}
              {d.duplicate_of && <p style="margin:0">Same text as <a href={`#/hub/documents/${d.duplicate_of}`}>another document</a>.</p>}
              {data.jobs.length > 0 && <ul style="margin:0; padding-left:18px">{data.jobs.map((j) => <li><a href={`#/hub/jobs/${j.id}`}>#{j.id}</a> {JOB_TYPE[j.type] ?? j.type} · <Pill map={JOB} v={j.status} />{j.error ? ` · ${j.error}` : ''}</li>)}</ul>}
            </div></section>
        </div>
      </div>
      <ReasonDialog open={!!dlg} title={{ irrelevant: 'Mark as not relevant', archived: 'Archive this document', retrieved: 'Put back in the pipeline' }[dlg] ?? ''} confirm="Save"
        text={dlg === 'retrieved' ? 'The document becomes “retrieved” again; use Process again to run the extraction.' : 'It stays in the database, but is not processed further.'}
        onClose={() => setDlg(null)} onConfirm={(reason) => setState(dlg, reason)} />
    </div>
  );
}
