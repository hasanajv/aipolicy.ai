// AIPolicy News → Editorial intelligence: the candidate stories the engine discovered, with their scores.
// A story is a cluster of source items about one event. Keyboard: j/k move, Enter opens, s select, g write now,
// r reject, x mark for a bulk action.
import { useEffect, useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, Pager, Search, toast, ago, fmtDateTime, useDebounced } from '../../ui.jsx';
import { Pill, STATUS, CONF, SENS, CATEGORY, Dims, Select, Ext, msg, hashQuery } from './common.jsx';

const VIEWS = { candidates: 'Open candidates', assessed: 'Assessed', discovered: 'Not assessed', selected: 'Selected', awaiting_generation: 'Awaiting writing', duplicate: 'Duplicates', rejected: 'Rejected' };

export default function Candidates() {
  const h = hashQuery();
  const [f, setF] = useState({ view: h.get('view') ?? 'candidates', q: h.get('q') ?? '', category: '', country: '', confidence: '', minScore: '', language: '', filtered: '0', sort: 'score', page: 1 });
  const dq = useDebounced(f.q);
  const qs = new URLSearchParams(Object.entries({ ...f, q: dq }).filter(([, v]) => v !== '' && v !== 1)).toString();
  const { data, loading, reload } = useLoad(`/news/stories?${qs}`);
  const { data: tax } = useLoad('/news/taxonomy');
  const cats = Object.fromEntries((tax?.categories ?? []).map((c) => [c.slug, c.name]));
  const [cur, setCur] = useState(0);
  const [open, setOpen] = useState(null);
  const [marked, setMarked] = useState([]);
  const [rejecting, setRejecting] = useState(null);
  const [merging, setMerging] = useState(null);
  const items = data?.items ?? [];
  const set = (p) => { setF({ ...f, page: 1, ...p }); setMarked([]); setCur(0); };
  const act = async (id, action, body = {}, quiet) => {
    const r = await api('POST', `/news/stories/${id}/${action}`, body);
    if (!r.ok) { toast(msg(r), 'bad'); return false; }
    if (!quiet) toast({ select: 'Selected — an article will be written in the background', generate: 'Writing queued', reject: 'Rejected', restore: 'Back among the candidates', merge: 'Merged', priority: 'Priority changed', category: 'Category changed', research: 'Looking for more coverage in the background', assess: 'Assessed again' }[action] ?? 'Done');
    reload(); return true;
  };
  const bulk = async (action, body) => { for (const id of marked) await act(id, action, body, true); toast(`${marked.length} ${action === 'reject' ? 'rejected' : 'selected'}`); setMarked([]); };
  useEffect(() => {
    const on = (e) => {
      if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || document.querySelector('dialog[open]')) return;
      const it = items[cur];
      if (e.key === 'j') setCur(Math.min(items.length - 1, cur + 1));
      else if (e.key === 'k') setCur(Math.max(0, cur - 1));
      else if (!it) return;
      else if (e.key === 'Enter') setOpen(it);
      else if (e.key === 's') act(it.id, 'select');
      else if (e.key === 'g') act(it.id, 'generate');
      else if (e.key === 'r') setRejecting(it);
      else if (e.key === 'x') setMarked(marked.includes(it.id) ? marked.filter((x) => x !== it.id) : [...marked, it.id]);
      else return;
      e.preventDefault();
    };
    addEventListener('keydown', on); return () => removeEventListener('keydown', on);
  }, [items, cur, marked]);
  useEffect(() => { document.querySelector(`[data-row="${cur}"]`)?.scrollIntoView({ block: 'nearest' }); }, [cur]);
  return (
    <div class="stack">
      <PageHeader title="Story ideas" sub="News items the crawler found, each a possible story. Two numbers help you choose: the score (how important the story is, 0–100) and the confidence (how sure we are of the facts). Open a story to write it, select it for today, or reject it. Nothing is published without an editor." />
      <div class="chips" role="group" aria-label="View">{Object.entries(VIEWS).map(([k, v]) => <button type="button" class="chip" aria-pressed={f.view === k} onClick={() => set({ view: k })}>{v}{data?.counts?.[k] != null ? ` · ${data.counts[k]}` : ''}</button>)}</div>
      <div class="toolbar" style="margin:0">
        <Search value={f.q} onInput={(v) => setF({ ...f, q: v, page: 1 })} placeholder="Search headlines (any language)" />
        <Select label="Category" value={f.category} onChange={(v) => set({ category: v })} options={cats} />
        <Select label="Confidence" value={f.confidence} onChange={(v) => set({ confidence: v })} options={CONF} />
        <Select label="Min. score" value={f.minScore} onChange={(v) => set({ minScore: v })} options={{ 40: '40', 60: '60', 75: '75', 85: '85' }} all="Any" />
        <label class="row" style="gap:6px; font-size:13px"><span>Country</span><input class="input" style="width:70px" maxLength={3} value={f.country} onInput={(e) => set({ country: e.currentTarget.value.toUpperCase() })} /></label>
        <label class="row" style="gap:6px; font-size:13px"><span>Language</span><input class="input" style="width:60px" maxLength={2} value={f.language} onInput={(e) => set({ language: e.currentTarget.value.toLowerCase() })} /></label>
        <Select label="Weak items (below the first check)" value={f.filtered} onChange={(v) => set({ filtered: v })} options={{ 0: 'Hide' }} all="Show" />
        <Select label="Sort" value={f.sort} onChange={(v) => set({ sort: v })} options={{ score: 'Editorial score', prescore: 'Pre-score', recent: 'Newest' }} all={null} />
      </div>
      {marked.length > 0 && <div class="notice notice--info" role="status"><span>{marked.length} marked.</span><Button size="sm" onClick={() => bulk('select')}>Select all marked</Button><Button size="sm" variant="danger" onClick={() => setRejecting({ bulk: true })}>Reject all marked</Button><Button size="sm" variant="ghost" onClick={() => setMarked([])}>Clear</Button></div>}
      <div class="card">
        {loading && !data ? <Loading /> : !items.length ? <Empty icon="news" title="No stories in this view" text="The engine adds candidates after each crawl cycle." /> : <>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Candidate stories">
            <table class="t nw-dense"><thead><tr><th><span class="sr">Mark</span></th><th>Story</th><th>Where · when</th><th class="num">Sources</th><th class="num" title="First check by written rules, before any assessment (0–10)">First check</th><th title="Editorial score: how important the story is (0–100)">Score</th><th>Confidence</th><th>Category</th><th>Status</th><th><span class="sr">Actions</span></th></tr></thead>
              <tbody>{items.map((s, i) => <tr data-row={i} class={`click${i === cur ? ' is-current' : ''}`} onClick={() => setCur(i)}>
                <td><input type="checkbox" aria-label="Mark" checked={marked.includes(s.id)} onChange={() => setMarked(marked.includes(s.id) ? marked.filter((x) => x !== s.id) : [...marked, s.id])} /></td>
                <td style="max-width:440px"><button type="button" class="linkbtn" style="text-align:left" onClick={() => setOpen(s)}><strong>{s.headline_en ?? s.headline ?? s.original?.title}</strong></button>
                  {s.original && (s.headline_en ?? s.headline) !== s.original.title && <div class="muted" style="font-size:12px" lang={s.original.language ?? undefined}>{s.original.title}</div>}
                  <div class="muted" style="font-size:12px">{s.original?.publisher}{s.filter_reason ? ` · ${s.filter_reason}` : ''}{s.reject_reason ? ` · ${s.reject_reason}` : ''}{s.duplicate_of ? ' · duplicate of another story' : ''}</div></td>
                <td class="muted" style="font-size:12.5px">{(s.countries ?? []).join(', ') || '—'}<div>{s.languages.join(', ') || '—'} · {s.published_at ? ago(s.published_at) : ago(s.first_seen_at)}</div></td>
                <td class="num">{s.independent_sources}</td>
                <td class="num muted">{s.pre_score ?? '—'}</td>
                <td><strong>{s.editorial_score ?? '—'}</strong>{s.priority ? <span class="muted" style="font-size:12px"> {s.priority > 0 ? '+' : ''}{s.priority}</span> : null}{(s.sensitivity ?? []).length > 0 && <div class="muted" style="font-size:11.5px">{s.sensitivity.map((x) => SENS[x] ?? x).join(', ')}</div>}</td>
                <td>{s.confidence ? <Pill map={CONF} v={s.confidence} /> : <span class="muted">—</span>}</td>
                <td style="font-size:12.5px">{cats[s.category] ?? s.category ?? '—'}</td>
                <td><Pill map={STATUS} v={s.status} />{s.breaking && <div><span class="pill pill--new">Breaking</span></div>}</td>
                <td><div class="row" style="gap:6px; flex-wrap:nowrap">
                  {['assessed', 'discovered'].includes(s.status) && <Button size="sm" onClick={(e) => { e.stopPropagation(); act(s.id, 'select'); }}>Select</Button>}
                  {['rejected', 'duplicate'].includes(s.status) ? <Button size="sm" variant="ghost" onClick={() => act(s.id, 'restore')}>Restore</Button>
                    : <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); setRejecting(s); }}>Reject</Button>}
                </div></td>
              </tr>)}</tbody></table>
          </div>
          <Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={(p) => setF({ ...f, page: p })} />
        </>}
      </div>
      <p class="muted" style="margin:0; font-size:12.5px">Keyboard: <kbd>j</kbd>/<kbd>k</kbd> move · <kbd>Enter</kbd> open · <kbd>s</kbd> select · <kbd>g</kbd> write now · <kbd>r</kbd> reject · <kbd>x</kbd> mark</p>
      {open && <StoryDialog s={open} labels={data?.dimensions} weights={data?.weights} cats={cats} onClose={() => setOpen(null)} act={async (a, b) => { if (await act(open.id, a, b)) setOpen(null); }} onMerge={() => { setMerging(open); setOpen(null); }} onReject={() => { setRejecting(open); setOpen(null); }} />}
      <RejectDialog target={rejecting} onClose={() => setRejecting(null)} onConfirm={async (reason) => { if (rejecting?.bulk) await bulk('reject', { reason }); else await act(rejecting.id, 'reject', { reason }); setRejecting(null); }} />
      {merging && <MergeDialog s={merging} onClose={() => setMerging(null)} onMerge={async (into) => { if (await act(merging.id, 'merge', { into })) setMerging(null); }} />}
    </div>
  );
}

function StoryDialog({ s, labels, weights, cats, onClose, act, onMerge, onReject }) {
  const [note, setNote] = useState('');
  const [prio, setPrio] = useState(s.priority ?? 0);
  const [cat, setCat] = useState(s.category ?? '');
  const a = s.assessment ?? {};
  return <Dialog open wide title={s.headline_en ?? s.headline ?? s.original?.title} onClose={onClose}>
    <div class="stack" style="gap:12px">
      <div class="row"><Pill map={STATUS} v={s.status} />{s.confidence && <Pill map={CONF} v={s.confidence} />}<span class="muted" style="font-size:13px">Editorial score <strong>{s.editorial_score ?? '—'}</strong> · pre-score {s.pre_score ?? '—'} · first seen {fmtDateTime(s.first_seen_at)}</span></div>
      {a.reason && <p style="margin:0">{a.reason}</p>}
      {a.confidence_reason && <p class="muted" style="margin:0; font-size:13px">Confidence: {a.confidence_reason}</p>}
      <div class="grid grid--2"><div><h3 class="nr-h">Dimensions (0–10)</h3><Dims dims={s.dims} labels={labels} />{weights && <p class="muted" style="font-size:12px; margin:6px 0 0">Weights: {Object.entries(weights).map(([k, v]) => `${labels?.[k]?.split(' ')[0] ?? k} ${v}`).join(' · ')}</p>}</div>
        <div><h3 class="nr-h">Assessment</h3><dl class="kv" style="font-size:13px">
          <div><dt>Category</dt><dd>{cats[s.category] ?? s.category ?? '—'}</dd></div>
          <div><dt>Tags</dt><dd>{(s.tags ?? []).join(', ') || '—'}</dd></div>
          <div><dt>Countries</dt><dd>{(s.countries ?? []).join(', ') || '—'}</dd></div>
          <div><dt>Sensitivity</dt><dd>{(s.sensitivity ?? []).map((x) => SENS[x] ?? x).join(', ') || 'none'}</dd></div>
          <div><dt>Organisations</dt><dd>{(a.organisations ?? []).join(', ') || '—'}</dd></div>
          <div><dt>Model</dt><dd>{a.model ?? '—'}</dd></div>
        </dl></div></div>
      <h3 class="nr-h">Sources in this cluster ({s.independent_sources} independent)</h3>
      <table class="t t--mini"><tbody>{s.sources.map((x) => <tr><td style="max-width:420px"><Ext href={x.url}>{x.title}</Ext>{x.title_en && x.title_en !== x.title && <div class="muted" style="font-size:12px">{x.title_en}</div>}</td><td>{x.publisher}<div class="muted" style="font-size:11.5px">{CATEGORY[x.kind] ?? x.kind} · tier {x.tier}</div></td><td class="muted">{x.language ?? ''}</td><td class="muted">{ago(x.published_at)}</td></tr>)}</tbody></table>
      {s.research_note && <p class="muted" style="margin:0; font-size:13px">Note for the writer: {s.research_note}</p>}
      <div class="nw-form">
        <Field label="Priority (−5 to +5, adds 3 points per step)"><input class="input" type="number" min="-5" max="5" value={prio} onInput={(e) => setPrio(Number(e.currentTarget.value))} /></Field>
        <Field label="Category"><select class="select" value={cat} onChange={(e) => setCat(e.currentTarget.value)}>{Object.entries(cats).map(([k, v]) => <option value={k}>{v}</option>)}</select></Field>
      </div>
      <Field label="Note for the writer or researcher (optional)"><textarea class="textarea" value={note} onInput={(e) => setNote(e.currentTarget.value)} maxLength={1000} /></Field>
      <div class="row">
        <Button variant="primary" onClick={() => act('select')}>Select for writing</Button>
        <Button onClick={() => act('generate', note ? { note } : {})}>Write now</Button>
        <Button onClick={() => act('research', note ? { note } : {})}>Find more coverage</Button>
        <Button onClick={() => act('assess')}>Assess again</Button>
        {prio !== (s.priority ?? 0) && <Button onClick={() => act('priority', { priority: prio })}>Save priority</Button>}
        {cat !== (s.category ?? '') && <Button onClick={() => act('category', { category: cat })}>Save category</Button>}
        <Button variant="ghost" onClick={onMerge}>Merge into another story…</Button>
        <Button variant="danger" onClick={onReject}>Reject</Button>
      </div>
    </div>
  </Dialog>;
}

function RejectDialog({ target, onClose, onConfirm }) {
  const [reason, setReason] = useState('');
  return <Dialog open={!!target} title={target?.bulk ? 'Reject the marked stories' : 'Reject this story'} onClose={onClose}
    footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="red" disabled={reason.trim().length < 2} onClick={() => { onConfirm(reason.trim()); setReason(''); }}>Reject</Button></>}>
    <div class="chips" style="margin-bottom:10px">{['Not significant enough', 'Promotional', 'Already covered', 'Not about AI', 'Insufficient sourcing'].map((r) => <button type="button" class="chip" aria-pressed={reason === r} onClick={() => setReason(r)}>{r}</button>)}</div>
    <Field label="Reason" hint="Kept with the story."><input class="input" value={reason} onInput={(e) => setReason(e.currentTarget.value)} maxLength={500} /></Field>
  </Dialog>;
}

function MergeDialog({ s, onClose, onMerge }) {
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const { data } = useLoad(`/news/stories?view=candidates&size=20${dq ? `&q=${encodeURIComponent(dq)}` : ''}`);
  return <Dialog open wide title="Merge into another story" onClose={onClose}>
    <p class="muted" style="margin:0 0 10px; font-size:13px">The sources of “{s.headline_en ?? s.original?.title}” move to the story you choose; this one is marked as a duplicate.</p>
    <input class="input" type="search" value={q} onInput={(e) => setQ(e.currentTarget.value)} placeholder="Search the story to keep" aria-label="Search stories" />
    <ul class="activity" style="margin-top:8px">{(data?.items ?? []).filter((x) => x.id !== s.id).map((x) => <li><span style="flex:1">{x.headline_en ?? x.original?.title}<span class="muted" style="font-size:12px"> · {x.independent_sources} sources</span></span><Button size="sm" onClick={() => onMerge(x.id)}>Merge here</Button></li>)}</ul>
  </Dialog>;
}
