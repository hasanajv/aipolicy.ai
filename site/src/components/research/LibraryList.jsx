// The Research library listing: search, filters (type, topic, country, year) and pages, from /v1/research/outputs.
// The filters live in the address, so a filtered view can be shared. Without an API, or when it fails, the page
// says so instead of showing an empty library.
import { useEffect, useState } from 'preact/hooks';
import { T, useApi, fill, kindLabel, topicLabel } from './lib.js';
import OutputCard from './OutputCard.jsx';

const L = T.library, C = T.common;
const KEYS = ['q', 'kind', 'topic', 'country', 'year'];
const EMPTY = { q: '', kind: '', topic: '', country: '', year: '', page: 1 };

function Select({ id, label, value, options, onChange }) {
  return (
    <label class="rl-field" for={id}><span>{label}</span>
      <select id={id} value={value} onChange={(e) => onChange(e.currentTarget.value)}>
        <option value="">{L.filters.all}</option>
        {options.map(([v, text, n]) => <option value={v}>{text} ({n})</option>)}
        {value && !options.some(([v]) => String(v) === value) && <option value={value}>{value}</option>}
      </select>
    </label>
  );
}

export default function LibraryList() {
  const [f, setF] = useState(null);          // null until the address has been read
  const [typed, setTyped] = useState('');
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const start = { ...EMPTY, ...Object.fromEntries(KEYS.map((k) => [k, q.get(k) ?? ''])), page: Math.max(1, Number(q.get('page')) || 1) };
    setF(start); setTyped(start.q);
  }, []);
  const query = f ? new URLSearchParams(Object.entries(f).filter(([k, v]) => v && !(k === 'page' && v === 1) && !(k === 'q' && String(v).trim().length < 2))).toString() : '';
  useEffect(() => { if (f) history.replaceState(null, '', `${location.pathname}${query ? `?${query}` : ''}`); }, [query]);
  const s = useApi(f ? `/outputs${query ? `?${query}` : ''}` : null);
  const meta = useApi('/meta').data;
  const update = (patch) => setF({ ...f, ...patch, page: patch.page ?? 1 });
  const filtered = !!f && KEYS.some((k) => f[k]);
  const d = s.data;
  const pages = d ? Math.max(1, Math.ceil(d.total / d.pageSize)) : 1;

  if (s.error === 'offline') return <p class="rl-note">{C.offline}</p>;
  return (
    <div>
      <form class="rl-search" role="search" onSubmit={(e) => { e.preventDefault(); update({ q: typed.trim() }); }}>
        <label for="rl-q" class="visually-hidden">{L.searchLabel}</label>
        <input id="rl-q" type="search" value={typed} onInput={(e) => setTyped(e.currentTarget.value)} placeholder={L.searchPlaceholder} autocomplete="off" maxlength={100} />
        <button type="submit">{L.searchGo}</button>
      </form>
      {f && <div class="rl-filters" role="group" aria-label={L.filtersLabel}>
        <Select id="rl-kind" label={L.filters.kind} value={f.kind} onChange={(v) => update({ kind: v })} options={(meta?.kinds ?? []).map((k) => [k.kind, kindLabel(k.kind), k.count])} />
        <Select id="rl-topic" label={L.filters.topic} value={f.topic} onChange={(v) => update({ topic: v })} options={(meta?.topics ?? []).map((t) => [t.topic, topicLabel(t.topic), t.count])} />
        <Select id="rl-country" label={L.filters.country} value={f.country} onChange={(v) => update({ country: v })} options={(meta?.countries ?? []).map((c) => [c.code, c.name, c.count])} />
        <Select id="rl-year" label={L.filters.year} value={f.year} onChange={(v) => update({ year: v })} options={(meta?.years ?? []).map((y) => [String(y.year), String(y.year), y.count])} />
        {filtered && <button type="button" class="rl-reset" onClick={() => { setTyped(''); setF(EMPTY); }}>{L.reset}</button>}
      </div>}

      <div aria-live="polite">
        {s.loading && !d && <p class="rl-muted" role="status">{C.loading}</p>}
        {s.error && <p class="rl-note" role="alert">{C.error}</p>}
        {d && !d.total && (filtered
          ? <p class="rl-empty">{L.noMatch}</p>
          : <div class="rl-empty"><p class="rl-empty__lead">{L.empty}</p><p>{L.emptyNote}</p></div>)}
        {d && d.total > 0 && <>
          <p class="rl-count">{d.total === 1 ? L.count1 : fill(L.count, { n: d.total })}</p>
          <ul class="rl-list" aria-label={L.resultsLabel}>{d.items.map((o) => <OutputCard key={o.slug} o={o} />)}</ul>
          {pages > 1 && <nav class="rl-pager" aria-label={L.pagesLabel}>
            <button type="button" disabled={f.page <= 1} onClick={() => { update({ page: f.page - 1 }); window.scrollTo(0, 0); }}>← {L.previous}</button>
            <span>{fill(L.page, { n: d.page, m: pages })}</span>
            <button type="button" disabled={f.page >= pages} onClick={() => { update({ page: f.page + 1 }); window.scrollTo(0, 0); }}>{L.next} →</button>
          </nav>}
        </>}
      </div>
    </div>
  );
}
