// The site-wide search page: one box with suggestions, filter chips by type and results grouped by type
// (GET /v1/search and /v1/search/suggest). The query lives in the address (?q=&type=) so a search can be shared.
// Without a reachable API the page says so calmly and offers the sections to browse.
import { useEffect, useRef, useState } from 'preact/hooks';
import U from '../../content/search/ui.json';
import { getJson, apiEnabled, articleHref } from '../../lib/news.js';

const TYPES = Object.keys(U.types);
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const readParams = () => { const u = new URLSearchParams(location.search); const t = u.get('type') ?? ''; return { q: (u.get('q') ?? '').slice(0, 120), type: TYPES.includes(t) ? t : '' }; };
/** Dates arrive as YYYY, YYYY-MM or YYYY-MM-DD; show only the precision we have. */
function fmtDate(d) {
  const [y, m, day] = String(d ?? '').slice(0, 10).split('-');
  if (!y) return '';
  if (!m) return y;
  return new Date(Date.UTC(+y, +m - 1, +(day || 1))).toLocaleDateString('en-GB', { day: day ? 'numeric' : undefined, month: 'short', year: 'numeric', timeZone: 'UTC' });
}
// In the app, articles open through the live article page; research outputs with their own address open there.
const hrefOf = (i) => (i.type === 'news' && i.slug ? articleHref(i.slug) : i.external_url || i.url_path);

function Result({ item }) {
  const external = !!item.external_url;
  return (
    <li class="gs-item">
      <p class="gs-item__meta">
        <span class={`gs-tag gs-tag--${item.source_kind}`}>{U.sourceKinds[item.source_kind] ?? U.types[item.type]?.one}</span>
        {item.source_kind === 'original_record' && <span>{U.types[item.type].one}</span>}
        {item.country_name && item.type !== 'country' && <span>{item.country_name}</span>}
        {item.date && <time datetime={item.date}>{fmtDate(item.date)}</time>}
      </p>
      <h3 class="gs-item__title">
        <a href={hrefOf(item)} {...(external ? { rel: 'noopener noreferrer', target: '_blank' } : {})}>{item.title}</a>
        {external && <span class="visually-hidden"> ({U.external})</span>}
      </h3>
      {item.snippet && <p class="gs-item__snippet">{item.snippet}</p>}
    </li>
  );
}

// The two databases that have their own search (the AI Incident Map and the Algorithm Register) are asked directly:
// the five best matches of each are listed under the site-wide results, with a link to the full list in the database.
const DBS = [
  { id: 'incidents', api: (q) => `/v1/incidents/cases?q=${encodeURIComponent(q)}&pageSize=5&facets=0`, all: (q) => `/registry/incident-map/cases/?q=${encodeURIComponent(q)}`, href: (i) => `/registry/incident-map/case/?id=${encodeURIComponent(i.id)}`,
    title: (i) => i.title, tag: (i) => i.labels?.legal_status, group: (i) => i.status_group, groupLabel: (i) => i.labels?.status_group, meta: (i) => [i.country_name, i.year].filter(Boolean) },
  { id: 'systems', api: (q) => `/v1/algorithms/systems?q=${encodeURIComponent(q)}&pageSize=5&facets=0`, all: (q) => `/intelligence-hub/algorithm-register/systems/?q=${encodeURIComponent(q)}`, href: (i) => `/intelligence-hub/algorithm-register/system/?id=${encodeURIComponent(i.id)}`,
    title: (i) => i.name, tag: (i) => i.labels?.kind, meta: (i) => [i.public_body, i.country_name].filter(Boolean) },
];
// The marker of an Incident Map status group, as on the map itself (filled circle = established, diamond = alleged or
// pending, hollow triangle = reported, hollow square = not upheld): the status is always in words beside it.
function GroupMark({ g }) {
  const shape = g === 'established' ? <circle cx="6" cy="6" r="4.8" fill="#161A22" />
    : g === 'alleged_or_pending' ? <path d="M6 1.1L10.9 6L6 10.9L1.1 6Z" fill="#B8801F" stroke="#161A22" stroke-width="1" />
      : g === 'reported' ? <path d="M6 1.6L10.8 10.4L1.2 10.4Z" fill="#fff" stroke="#161A22" stroke-width="1.4" />
        : g === 'not_upheld' ? <rect x="1.7" y="1.7" width="8.6" height="8.6" fill="#fff" stroke="#161A22" stroke-width="1" />
          : null;
  return shape ? <svg class="gs-mark" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true" focusable="false" style="flex:none;vertical-align:-1px;margin-right:6px;overflow:visible">{shape}</svg> : null;
}
function DbGroup({ db, res, q }) {
  const L = U.databases[db.id];
  return (
    <section class="gs-group gs-group--db" data-db={db.id} aria-labelledby={`gs-h-${db.id}`}>
      <div class="gs-group__head">
        <h2 class="gs-group__title" id={`gs-h-${db.id}`}>{L.name} <span class="gs-group__n">{res.total}</span></h2>
        <a class="gs-link" data-db-all href={db.all(q)}>{L.all} →</a>
      </div>
      <ul class="gs-list">{res.items.map((i) => (
        <li class="gs-item" key={i.id}>
          <p class="gs-item__meta">{db.tag(i) && <span class="gs-tag gs-tag--original_record" data-group={db.group?.(i)} title={db.groupLabel?.(i)}>{db.group && <GroupMark g={db.group(i)} />}{db.tag(i)}</span>}{db.meta(i).map((m) => <span>{m}</span>)}</p>
          <h3 class="gs-item__title"><a href={db.href(i)}>{db.title(i)}</a></h3>
        </li>
      ))}</ul>
    </section>
  );
}

export default function GlobalSearch() {
  const [dbs, setDbs] = useState({ q: '', done: false, res: {} });
  const [text, setText] = useState('');
  const [f, setF] = useState({ q: '', type: '' });
  const [state, setState] = useState('idle');           // idle | short | loading | done | failed | rate
  const [data, setData] = useState(null);
  const [sug, setSug] = useState([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const seq = useRef(0), sugSeq = useRef(0), timer = useRef(null);

  const load = async (x) => {
    const n = ++seq.current;
    if (x.q.trim().length < 2) { setData(null); setState(x.q.trim() ? 'short' : 'idle'); return; }
    if (!apiEnabled) return;
    setState('loading');
    const term = x.q.trim();
    setDbs((d) => (d.q === term ? d : { q: term, done: false, res: {} }));
    Promise.all(DBS.map((db) => getJson(db.api(term)).then((r) => [db.id, r.ok && Array.isArray(r.data?.items) && r.data.items.length ? { total: r.data.total ?? r.data.items.length, items: r.data.items.slice(0, 5) } : null]).catch(() => [db.id, null])))
      .then((list) => { if (n === seq.current) setDbs({ q: term, done: true, res: Object.fromEntries(list) }); });
    const p = new URLSearchParams({ q: x.q.trim() });
    if (x.type) { p.set('type', x.type); p.set('limit', '20'); }
    const r = await getJson(`/v1/search?${p}`);
    if (n !== seq.current) return;                       // a newer search has started
    if (r.ok && Array.isArray(r.data?.groups)) { setData(r.data); setState('done'); }
    else { setData(null); setState(r.status === 429 ? 'rate' : 'failed'); }
  };
  const apply = (x, push = true) => {
    const next = { q: x.q.trim().slice(0, 120), type: x.type };
    setF(next); setText(next.q); setOpen(false); setSug([]); clearTimeout(timer.current); sugSeq.current++;
    const p = new URLSearchParams(); if (next.q) p.set('q', next.q); if (next.type) p.set('type', next.type);
    const url = `${location.pathname}${p.toString() ? `?${p}` : ''}`;
    if (push && url !== location.pathname + location.search) { try { history.pushState(null, '', url); } catch {} }
    load(next);
  };
  useEffect(() => {
    const fromUrl = () => { const x = readParams(); setF(x); setText(x.q); load(x); };
    fromUrl();
    window.addEventListener('popstate', fromUrl);
    return () => { window.removeEventListener('popstate', fromUrl); clearTimeout(timer.current); };
  }, []);

  // Suggestions: asked for 250 ms after the last keystroke; a failed request simply shows none.
  const onInput = (v) => {
    setText(v); setActive(-1);
    clearTimeout(timer.current);
    const q = v.trim(), n = ++sugSeq.current;
    if (!apiEnabled || q.length < 2) { setSug([]); setOpen(false); return; }
    timer.current = setTimeout(async () => {
      const r = await getJson(`/v1/search/suggest?q=${encodeURIComponent(q)}`);
      if (n !== sugSeq.current) return;
      const items = r.ok && Array.isArray(r.data?.items) ? r.data.items.slice(0, 8) : [];
      setSug(items); setOpen(items.length > 0);
    }, 250);
  };
  const onKey = (e) => {
    if (e.key === 'Escape') { setOpen(false); setActive(-1); return; }
    if (!open || !sug.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => (i + 1) % sug.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => (i <= 0 ? sug.length - 1 : i - 1)); }
    else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); apply({ q: sug[active].title, type: '' }); }
  };

  const groups = (data?.groups ?? []).filter((g) => g.items?.length);
  const counts = data?.counts ?? {};
  const total = data?.total ?? 0;
  const dbHits = !f.type && dbs.q === f.q.trim() ? DBS.filter((db) => dbs.res[db.id]) : [];
  const dbWait = !f.type && !(dbs.done && dbs.q === f.q.trim());   // the databases have not answered yet

  return (
    <div class="gs-app">
      <form class="gs-form" role="search" onSubmit={(e) => { e.preventDefault(); apply({ q: text, type: f.type }); }}>
        <label class="gs-label" for="gs-q">{U.label}</label>
        <div class="gs-box">
          <div class="gs-field">
            <input id="gs-q" class="gs-input" type="search" name="q" value={text} maxLength={120} placeholder={U.placeholder} autocomplete="off" enterkeyhint="search"
              role="combobox" aria-expanded={open} aria-controls="gs-sug" aria-autocomplete="list" aria-activedescendant={active >= 0 ? `gs-sug-${active}` : undefined}
              onInput={(e) => onInput(e.currentTarget.value)} onKeyDown={onKey} onFocus={() => sug.length && setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} />
            {open && (
              <ul id="gs-sug" class="gs-sug" role="listbox" aria-label={U.suggestions}>
                {sug.map((s, i) => (
                  <li id={`gs-sug-${i}`} role="option" aria-selected={i === active} class={i === active ? 'is-active' : undefined}
                    onMouseDown={(e) => { e.preventDefault(); apply({ q: s.title, type: '' }); }}>
                    <span class="gs-sug__title">{s.title}</span><span class="gs-sug__type">{U.types[s.type]?.one ?? ''}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <button class="gs-btn" type="submit">{U.button}</button>
        </div>
      </form>

      {!apiEnabled && <p class="gs-state" role="status">{U.offline}</p>}

      {apiEnabled && state === 'done' && (
        <div class="gs-chips" role="group" aria-label={U.filterLabel}>
          <button type="button" class="gs-chip" aria-pressed={!f.type} onClick={() => apply({ q: f.q, type: '' })}>{U.all} <span class="gs-chip__n">{total}</span></button>
          {TYPES.map((t) => (
            <button type="button" class="gs-chip" aria-pressed={f.type === t} disabled={!counts[t] && f.type !== t} onClick={() => apply({ q: f.q, type: t })}>
              {U.types[t].name} <span class="gs-chip__n">{counts[t] ?? 0}</span>
            </button>
          ))}
        </div>
      )}

      <div class="gs-results" aria-live="polite" aria-busy={state === 'loading'}>
        {apiEnabled && state === 'idle' && <p class="gs-state">{U.idle}</p>}
        {state === 'short' && <p class="gs-state">{U.tooShort}</p>}
        {state === 'loading' && <p class="gs-state gs-state--busy">{U.loading}</p>}
        {state === 'rate' && <p class="gs-state">{U.rateLimited}</p>}
        {state === 'failed' && <p class="gs-state">{U.failed} <button type="button" class="gs-link" onClick={() => load(f)}>{U.retry}</button></p>}

        {state === 'done' && total === 0 && dbWait && <p class="gs-state gs-state--busy">{U.loading}</p>}
        {state === 'done' && total === 0 && !dbWait && !dbHits.length && (
          <div class="gs-state"><p class="gs-state__lead">{fill(U.empty, { q: data.q })}</p><p>{U.emptyHint}</p></div>
        )}
        {state === 'done' && total > 0 && (
          <>
            <p class="gs-summary">{total === 1 ? fill(U.summaryOne, { q: data.q }) : fill(U.summaryMany, { n: total, q: data.q })}</p>
            {!groups.length && <p class="gs-state">{U.emptyType}</p>}
            {groups.map((g) => (
              <section class="gs-group" aria-labelledby={`gs-h-${g.type}`}>
                <div class="gs-group__head">
                  <h2 class="gs-group__title" id={`gs-h-${g.type}`}>{U.types[g.type]?.name ?? g.type} <span class="gs-group__n">{g.count}</span></h2>
                  {!f.type && g.count > g.items.length && <button type="button" class="gs-link" onClick={() => apply({ q: f.q, type: g.type })}>{fill(U.showAll, { n: g.count })}</button>}
                </div>
                {U.sourceNotes[g.type] && <p class="gs-group__note">{U.sourceNotes[g.type]}</p>}
                <ul class="gs-list">{g.items.map((i) => <Result item={i} key={`${i.type}-${i.id}`} />)}</ul>
                {f.type && g.count > g.items.length && <p class="gs-group__note">{fill(U.showingFirst, { shown: g.items.length, n: g.count })}</p>}
              </section>
            ))}
            <p class="gs-legend">{U.legend}</p>
          </>
        )}
        {state === 'done' && !!dbHits.length && (
          <div class="gs-dbs" data-databases>
            <p class="gs-summary gs-dbs__title">{U.databases.title}</p>
            {dbHits.map((db) => <DbGroup db={db} res={dbs.res[db.id]} q={f.q.trim()} />)}
          </div>
        )}

        {(!apiEnabled || state === 'failed' || state === 'rate' || (state === 'done' && total === 0 && !dbWait && !dbHits.length)) && (
          <nav class="gs-browse" aria-label={U.browseTitle}>
            <h2 class="gs-browse__title">{U.browseTitle}</h2>
            <ul>{U.browse.map((b) => <li><a href={b.href}>{b.label}</a></li>)}</ul>
          </nav>
        )}
      </div>
    </div>
  );
}
