import { useState, useEffect } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, Pager, Search, Icon, useDebounced, fmtDate, ago, toast, errText } from '../ui.jsx';

const blankDoc = { title: '', jurisdiction: 'EU', sector: 'Cross-sector', doc_type: 'Regulation', stage: 'Published', doc_date: new Date().toISOString().slice(0, 7), summary: '', source_url: 'https://', frameworks: [], tags: [] };
const JUR_HINT = 'Two-letter code (EU, US, UK, CH, DE…) or INT for international. A state or region: US-IL, DE-BY.';

/** The document form, used from the review queue and from the library. */
export function DocForm({ value, onChange, meta, errors = [] }) {
  const set = (k) => (e) => onChange({ ...value, [k]: e.currentTarget.value });
  const bad = (k) => (errors.includes(k) ? 'Please check this field.' : undefined);
  return (
    <div class="stack">
      <Field label="Title" error={bad('title')}><input class="input" value={value.title} onInput={set('title')} /></Field>
      <div class="grid grid--4" style="gap:12px">
        <Field label="Jurisdiction" hint={JUR_HINT} error={bad('jurisdiction')}><input class="input" value={value.jurisdiction} onInput={(e) => onChange({ ...value, jurisdiction: e.currentTarget.value.toUpperCase() })} /></Field>
        <Field label="Type"><select class="select" value={value.doc_type} onChange={set('doc_type')}>{(meta?.hubTypes ?? []).map((t) => <option value={t}>{t}</option>)}</select></Field>
        <Field label="Stage"><select class="select" value={value.stage} onChange={set('stage')}>{(meta?.hubStages ?? []).map((t) => <option value={t}>{t}</option>)}</select></Field>
        <Field label="Date" hint="YYYY-MM, or YYYY-MM-DD if known." error={bad('doc_date')}><input class="input" value={value.doc_date} onInput={set('doc_date')} placeholder="2026-11" /></Field>
      </div>
      <div class="grid grid--2" style="gap:12px">
        <Field label="Sector"><input class="input" value={value.sector} onInput={set('sector')} placeholder="Cross-sector, Employment, Finance…" /></Field>
        <Field label="Source (official text)" error={bad('source_url')}><input class="input" value={value.source_url} onInput={set('source_url')} /></Field>
      </div>
      <Field label="Plain-language summary" hint="What it requires, of whom, from when — written so a product or risk team understands it without a law degree. Required to publish.">
        <textarea class="textarea" style="min-height:120px" value={value.summary} onInput={set('summary')} />
      </Field>
      <fieldset style="border:0; padding:0; margin:0">
        <legend style="font-size:13px; font-weight:600; margin-bottom:8px">Related frameworks <span class="muted" style="font-weight:400">(the “Map” step)</span></legend>
        <div class="chips">{(meta?.frameworks ?? []).map((f) => <button type="button" class="chip" aria-pressed={value.frameworks.includes(f)} onClick={() => onChange({ ...value, frameworks: value.frameworks.includes(f) ? value.frameworks.filter((x) => x !== f) : [...value.frameworks, f] })}>{f}</button>)}</div>
      </fieldset>
      <Field label="Tags" hint="Comma-separated, e.g. hiring, biometrics."><input class="input" value={value.tags.join(', ')} onInput={(e) => onChange({ ...value, tags: e.currentTarget.value.split(',').map((t) => t.trim()).filter(Boolean) })} /></Field>
    </div>
  );
}

/** Dialog to create a document, optionally from a crawler item. */
export function NewDocDialog({ open, from, onClose, onCreated }) {
  const { data: meta } = useLoad('/meta');
  const [doc, setDoc] = useState(blankDoc);
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setErrors([]);
    setDoc(from ? { ...blankDoc, title: from.title, source_url: from.url, jurisdiction: from.jurisdictions?.[0] || 'INT', doc_date: (from.published_at || '').slice(0, 7) || blankDoc.doc_date,
      doc_type: from.topics?.includes('enforcement') ? 'Enforcement action' : from.topics?.includes('guidance') ? 'Regulatory guidance' : from.topics?.includes('standards') ? 'Standard' : from.topics?.includes('legislation') ? 'Draft legislation' : 'Policy statement' } : blankDoc);
  }, [open, from?.id]);
  const save = async () => {
    setBusy(true);
    const r = await api('POST', '/hub/documents', { ...doc, fromItem: from?.id });
    setBusy(false);
    if (!r.ok) { setErrors(r.data?.fields ?? []); return toast(errText(r), 'bad'); }
    toast('Added to the Hub library as a draft'); onCreated(r.data.id);
  };
  return (
    <Dialog open={open} onClose={onClose} title={from ? 'Add to the Hub library' : 'New Hub document'} wide
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={save}>Save as draft</Button></>}>
      {from && <div class="notice notice--info"><Icon name="info" size={16} /><span>Found by the crawler at <strong>{from.source}</strong>. Check the official text before writing the summary — press coverage can be wrong.</span></div>}
      <DocForm value={doc} onChange={setDoc} meta={meta} errors={errors} />
    </Dialog>
  );
}

export function HubDocument({ id }) {
  const { data: d, loading, reload } = useLoad(`/hub/documents/${id}`);
  const { data: meta } = useLoad('/meta');
  const [doc, setDoc] = useState(null);
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState([]);
  const [busy, setBusy] = useState('');
  useEffect(() => { if (d) setDoc({ title: d.title, jurisdiction: d.jurisdiction, sector: d.sector, doc_type: d.doc_type, stage: d.stage, doc_date: d.doc_date, summary: d.summary, source_url: d.source_url, frameworks: d.frameworks, tags: d.tags }); }, [d]);
  if (loading && !d) return <div class="card"><Loading rows={8} /></div>;
  if (!d || !doc) return <div class="card card__pad">Document not found. <a href="#/hub">Back</a></div>;
  const save = async () => {
    setBusy('save');
    const r = await api('PUT', `/hub/documents/${d.id}`, { ...doc, note: note || undefined });
    setBusy('');
    if (!r.ok) { setErrors(r.data?.fields ?? []); return toast(errText(r), 'bad'); }
    setErrors([]); setNote(''); toast('Saved'); reload();
  };
  const publish = async (on) => {
    setBusy('pub');
    const r = await api('POST', `/hub/documents/${d.id}/publish`, { published: on });
    setBusy('');
    if (!r.ok) return toast(errText(r), 'bad');
    toast(on ? 'Published to the Intelligence Hub' : 'Unpublished'); reload();
  };
  const remove = async () => { const r = await api('DELETE', `/hub/documents/${d.id}`); if (!r.ok) return toast(errText(r), 'bad'); toast('Draft deleted'); location.hash = '#/hub'; };
  const stageChanged = doc.stage !== d.stage;
  return (
    <div class="stack" style="gap:18px">
      <PageHeader back={{ href: '#/hub', label: 'Hub library' }} title={d.title}
        sub={<>{d.published ? <span class="pill pill--ok">Published</span> : <span class="pill pill--off">Draft — not public</span>} · {d.jurisdiction} · {d.doc_type} · {d.stage} · updated {ago(d.updated_at)} by {d.updated_by || d.created_by}</>}
        actions={<>{d.published ? <Button loading={busy === 'pub'} onClick={() => publish(false)}>Unpublish</Button> : <Button variant="red" loading={busy === 'pub'} onClick={() => publish(true)}>Publish</Button>}{!d.published && <Button variant="ghost" onClick={remove}>Delete draft</Button>}</>} />
      {!d.summary && <div class="notice notice--warn"><Icon name="alert" size={18} />Needs a plain-language summary before it can be published.</div>}
      <div class="split">
        <section class="card"><div class="card__head"><h2>Document</h2></div><div class="card__pad stack">
          <DocForm value={doc} onChange={setDoc} meta={meta} errors={errors} />
          {stageChanged && <Field label={`Note on the change to “${doc.stage}” (optional)`} hint="Kept in the version history, e.g. “Published in the Official Journal on 12 July”."><input class="input" value={note} onInput={(e) => setNote(e.currentTarget.value)} /></Field>}
          <div class="row"><Button variant="primary" loading={busy === 'save'} onClick={save}>Save changes</Button><a class="btn btn--ghost" href={d.source_url} target="_blank" rel="noopener noreferrer">Open the source <Icon name="ext" size={14} /></a></div>
        </div></section>
        <div class="stack">
          <section class="card"><div class="card__head"><h2>History</h2></div>
            <ul class="activity">{d.events.map((e) => <li style="flex-direction:column; gap:2px"><span><strong>{e.actor}</strong> · {e.action === 'stage' ? `${e.from_stage} → ${e.to_stage}` : e.action}</span>{e.note && <span class="muted">{e.note}</span>}<time class="muted" style="margin:0; font-size:12px">{ago(e.at)}</time></li>)}</ul>
          </section>
          {d.items.length > 0 && <section class="card"><div class="card__head"><h2>Found by the crawler</h2></div>
            <ul class="activity">{d.items.map((i) => <li style="flex-direction:column; gap:2px"><a href={i.url} target="_blank" rel="noopener noreferrer" style="color:var(--ink); font-weight:600">{i.title}</a><span class="muted" style="font-size:12.5px">{i.source} · {fmtDate(i.published_at)}</span></li>)}</ul>
          </section>}
        </div>
      </div>
    </div>
  );
}

export default function HubLibrary() {
  const [f, setF] = useState({ q: '', jurisdiction: '', type: '', stage: '', published: '' });
  const [page, setPage] = useState(1);
  const dq = useDebounced(f.q);
  const qs = new URLSearchParams({ ...f, q: dq, page: String(page) }).toString();
  const { data, loading } = useLoad(`/hub/documents?${qs}`);
  const [creating, setCreating] = useState(false);
  const set = (k) => (e) => { setF({ ...f, [k]: e.currentTarget.value }); setPage(1); };
  return (
    <div>
      <PageHeader title="Hub library" sub="The Intelligence Hub’s documents: laws, drafts, guidance, standards and enforcement actions, each with a plain-language summary. Only published documents are public."
        actions={<><a class="btn btn--secondary" href="#/monitor">Review what the crawler found</a><Button variant="primary" onClick={() => setCreating(true)}><Icon name="plus" size={16} />New document</Button></>} />
      {data?.stats && <div class="grid grid--4" style="margin-bottom:18px">
        <div class="card card__pad stat"><strong>{data.stats.published}</strong><span>published</span></div>
        <div class="card card__pad stat"><strong>{data.stats.drafts}</strong><span>drafts</span></div>
        <div class="card card__pad stat"><strong>{data.stats.no_summary}</strong><span>still need a summary</span></div>
      </div>}
      <div class="toolbar">
        <Search value={f.q} onInput={(v) => { setF({ ...f, q: v }); setPage(1); }} placeholder="Search titles and summaries" />
        <input class="input" style="width:110px" aria-label="Jurisdiction" placeholder="Jurisdiction" value={f.jurisdiction} onInput={(e) => { setF({ ...f, jurisdiction: e.currentTarget.value.toUpperCase() }); setPage(1); }} />
        <select class="select" aria-label="Type" value={f.type} onChange={set('type')}><option value="">All types</option>{(data?.types ?? []).map((t) => <option value={t}>{t}</option>)}</select>
        <select class="select" aria-label="Stage" value={f.stage} onChange={set('stage')}><option value="">All stages</option>{(data?.stages ?? []).map((t) => <option value={t}>{t}</option>)}</select>
        <select class="select" aria-label="Visibility" value={f.published} onChange={set('published')}><option value="">Published and drafts</option><option value="1">Published only</option><option value="0">Drafts only</option></select>
      </div>
      <div class="card">
        {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="book" title="No documents yet" text="Add one from the crawler’s review queue, or create one by hand." /> : <>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Table — scroll sideways for more">
            <table class="t">
              <thead><tr><th>Document</th><th>Jurisdiction</th><th>Type</th><th>Stage</th><th>Date</th><th>Status</th></tr></thead>
              <tbody>{data.items.map((d) => (
                <tr class="click" onClick={() => { location.hash = `#/hub/${d.id}`; }}>
                  <td><a href={`#/hub/${d.id}`} onClick={(e) => e.stopPropagation()} style="color:var(--ink); font-weight:600; text-decoration:none">{d.title}</a>{d.needs_summary && <div class="muted" style="font-size:12px">Needs a summary</div>}</td>
                  <td>{d.jurisdiction}</td><td class="muted">{d.doc_type}</td><td>{d.stage}</td><td class="muted">{d.doc_date}</td>
                  <td>{d.published ? <span class="pill pill--ok">Published</span> : <span class="pill pill--off">Draft</span>}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={setPage} />
        </>}
      </div>
      <NewDocDialog open={creating} onClose={() => setCreating(false)} onCreated={(id) => { setCreating(false); location.hash = `#/hub/${id}`; }} />
    </div>
  );
}
