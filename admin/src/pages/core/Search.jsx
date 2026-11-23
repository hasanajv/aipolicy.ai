// Search (M6.5): one box across every dataset's records (published ones from the public search index, the others from
// each dataset's own table), entities, sources, review tasks, change suggestions, documents (title and metadata only)
// and news — each part only if the person's role may open it. Saved searches belong to the person who saved them.
import { useEffect, useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, toast, errText, ago, hashQuery } from '../../ui.jsx';
import { num } from '../intel/common.jsx';

const setHash = (q, scopes) => {
  const p = new URLSearchParams();
  if (q) p.set('q', q);
  if (scopes.length) p.set('scopes', scopes.join(','));
  history.replaceState(null, '', `#/search${p.toString() ? `?${p}` : ''}`);
};

export default function SearchPage() {
  const hq = hashQuery();
  const [text, setText] = useState(hq.get('q') ?? '');
  const [scopes, setScopes] = useState((hq.get('scopes') ?? '').split(',').filter(Boolean));
  const [query, setQuery] = useState({ q: hq.get('q') ?? '', scopes: (hq.get('scopes') ?? '').split(',').filter(Boolean), saved: null });
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const saved = useLoad('/search/saved');

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!query.saved && query.q.trim().length < 2) { const r = await api('GET', '/search'); if (alive && r.ok) setRes(r.data); return; }
      setBusy(true);
      const p = new URLSearchParams(query.saved ? { saved: String(query.saved) } : { q: query.q, ...(query.scopes.length ? { scopes: query.scopes.join(',') } : {}) });
      const r = await api('GET', `/search?${p}`);
      if (!alive) return;
      setBusy(false);
      if (!r.ok) return toast(errText(r), 'bad');
      setRes(r.data);
      if (query.saved) { setText(r.data.q); setScopes(r.data.scopes.length === r.data.available.length ? [] : r.data.scopes); }
      setHash(r.data.q, query.saved ? [] : query.scopes);
    })();
    return () => { alive = false; };
  }, [query]);

  const submit = (e) => { e.preventDefault(); setQuery({ q: text.trim(), scopes, saved: null }); };
  const toggle = (id) => setScopes(scopes.includes(id) ? scopes.filter((s) => s !== id) : [...scopes, id]);
  const save = async () => {
    const name = prompt('Name for this saved search', text.trim());
    if (!name) return;
    const r = await api('POST', '/search/saved', { name: name.trim(), q: text.trim(), scopes });
    if (!r.ok) return toast(r.data?.message ?? errText(r), 'bad');
    toast('Search saved'); saved.reload();
  };
  const remove = async (s) => { const r = await api('DELETE', `/search/saved/${s.id}`); if (!r.ok) return toast(errText(r), 'bad'); toast('Saved search deleted'); saved.reload(); };
  const available = res?.available ?? [];
  const canSave = saved.data?.can_save;

  return (
    <div class="stack">
      <PageHeader title="Search" sub="One search across the records of every dataset (published and not yet public), entities, sources, review tasks, change suggestions, documents and news. You see only the parts your role may open; Bias Registry reports, Advisory, enquiries and document texts are never searched." />
      <form class="card card__pad stack" style="gap:10px" onSubmit={submit} role="search">
        <div class="row" style="gap:8px; flex-wrap:wrap">
          <label class="search" style="flex:1; min-width:220px"><span class="sr">Search everything</span><Icon name="search" size={16} />
            <input class="input" type="search" value={text} placeholder="A title, name, ID, address…" onInput={(e) => setText(e.currentTarget.value)} autoFocus /></label>
          <Button variant="primary" type="submit" loading={busy}>Search</Button>
          {canSave && text.trim().length >= 2 && <Button onClick={save}><Icon name="plus" size={15} />Save this search</Button>}
        </div>
        {available.length > 0 && <fieldset class="row" style="gap:10px; flex-wrap:wrap; border:0; padding:0; margin:0; font-size:13px"><legend class="muted" style="font-size:12.5px; padding:0 0 4px">Search in (none ticked = everything you may see)</legend>
          {available.map((s) => <label class="row" style="gap:4px"><input type="checkbox" checked={scopes.includes(s.id)} onChange={() => toggle(s.id)} />{s.label}</label>)}</fieldset>}
      </form>

      <div class="split">
        <div class="stack">
          {!res ? <div class="card"><Loading /></div> : res.q.length < 2 ? <div class="card"><Empty icon="search" title="Type at least two characters" /></div>
            : !res.total ? <div class="card"><Empty icon="search" title={`Nothing found for “${res.q}”`} text="Words match from their beginning in the published index, and anywhere in a title elsewhere. Accents are ignored." /></div>
            : res.groups.filter((g) => g.count).map((g) => <section class="card"><div class="card__head"><h2>{g.label}</h2><span class="muted">{num(g.count)}{g.count > g.items.length ? `, first ${g.items.length} shown` : ''}</span></div>
              <ul class="activity" style="padding:0 16px 8px">{g.items.map((h) => <li><span><a href={h.link}><strong>{h.title}</strong></a>
                <div class="muted" style="font-size:12.5px">{h.type_label} · <code>{h.id}</code>{h.state ? ` · ${h.state}` : ''}{h.detail ? ` · ${h.detail}` : ''}</div></span>{h.date && <time class="muted">{h.date.length > 10 ? ago(h.date) : h.date}</time>}</li>)}</ul></section>)}
        </div>
        <section class="card"><div class="card__head"><h2>Your saved searches</h2></div><div class="card__pad">
          {saved.loading && !saved.data ? <Loading rows={2} /> : !saved.data?.items.length ? <p class="muted" style="margin:0">{canSave ? 'None yet. Search, then “Save this search”.' : 'Your role can search but not save searches.'}</p> :
            <ul class="activity">{saved.data.items.map((s) => <li><span><button type="button" class="linkbtn" onClick={() => setQuery({ q: '', scopes: [], saved: s.id })}><strong>{s.name}</strong></button>
              <div class="muted" style="font-size:12px">“{s.query.q}”{s.query.scopes?.length ? ` · ${s.query.scopes.join(', ')}` : ''}{s.last_used_at ? ` · used ${ago(s.last_used_at)}` : ''}</div></span>
              {canSave && <button type="button" class="x" aria-label={`Delete the saved search ${s.name}`} onClick={() => remove(s)}><Icon name="x" size={15} /></button>}</li>)}</ul>}
          <p class="muted" style="font-size:12px; margin:10px 0 0">A saved search keeps the words and the parts searched, never the results: it runs again with what your role may see at that moment.</p>
        </div></section>
      </div>
    </div>
  );
}
