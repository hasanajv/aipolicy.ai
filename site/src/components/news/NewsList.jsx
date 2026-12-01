// Article lists: a section, a region, or search with filters (GET /v1/news). Filters live in the address
// (?q=&category=&region=&country=&from=&to=&sort=&page=) so a search can be shared and bookmarked.
import { useEffect, useState } from 'preact/hooks';
import U from '../../content/news/ui.json';
import { getJson, apiEnabled, countryName, noArticles } from '../../lib/news.js';
import { Card, Empty, Failed, SampleBanner } from './parts.jsx';

const KEYS = ['q', 'category', 'region', 'country', 'from', 'to', 'sort', 'page'];
const readParams = () => { const u = new URLSearchParams(location.search); return Object.fromEntries(KEYS.map((k) => [k, u.get(k) ?? ''])); };

export default function NewsList({ category = '', region = '', search = false, initial = null, emptyText }) {
  const [f, setF] = useState({ q: '', category, region, country: '', from: '', to: '', sort: 'date', page: '1' });
  const [data, setData] = useState(initial);
  const [failed, setFailed] = useState(false);
  const [meta, setMeta] = useState(null);
  const [busy, setBusy] = useState(false);

  const query = (x) => { const p = new URLSearchParams(); for (const k of KEYS) if (x[k] && !(k === 'sort' && x[k] === 'date') && !(k === 'page' && x[k] === '1')) p.set(k, x[k]); return p; };
  const load = async (x) => {
    setBusy(true); setFailed(false);
    const p = query(x); p.set('limit', '20');
    if (x.sort === 'relevance' && !x.q) p.delete('sort');
    const r = await getJson(`/v1/news?${p}`);
    setBusy(false);
    // A design-preview page keeps its labelled samples until the live list has an article of its own.
    if (r.ok && initial?.designPreview && noArticles(r.data)) return;
    if (r.ok) setData(r.data); else if (!initial?.designPreview) setFailed(true);
  };
  useEffect(() => {
    const fromUrl = readParams();
    const x = { ...f, ...Object.fromEntries(Object.entries(fromUrl).filter(([k, v]) => v && (search || ['country', 'page'].includes(k)))), category: search ? fromUrl.category : category, region: search ? fromUrl.region : region };
    x.sort ||= 'date'; x.page ||= '1';
    setF(x);
    if (apiEnabled && (!search || x.q || x.category || x.region || x.country || x.from || x.to)) load(x); else if (search) setData(null);
    if (search && apiEnabled) getJson('/v1/news/meta').then((r) => r.ok && setMeta(r.data));
  }, []);
  const apply = (x) => {
    setF(x);
    const p = query({ ...x, category: search ? x.category : '', region: search ? x.region : '' });
    history.replaceState(null, '', `${location.pathname}${p.toString() ? `?${p}` : ''}`);
    load(x);
    if (x.page !== f.page) window.scrollTo({ top: 0 });
  };
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const pages = data?.pages ?? 1, page = Number(f.page || 1);

  return (
    <div class="np-list">
      {search && (
        <form class="np-filters" role="search" onSubmit={(e) => { e.preventDefault(); apply({ ...f, page: '1' }); }}>
          <div class="np-filters__q">
            <label for="nq">{U.search.query}</label>
            <input id="nq" type="search" value={f.q} onInput={(e) => set('q', e.currentTarget.value)} placeholder={U.searchPlaceholder} />
          </div>
          <div class="np-filters__row">
            <label>{U.search.category}<select value={f.category} onChange={(e) => set('category', e.currentTarget.value)}><option value="">{U.search.any}</option>{(meta?.categories ?? U.categories).map((c) => <option value={c.slug}>{c.name}</option>)}</select></label>
            <label>{U.search.region}<select value={f.region} onChange={(e) => set('region', e.currentTarget.value)}><option value="">{U.search.any}</option>{Object.entries(U.regions).map(([k, v]) => <option value={k}>{v}</option>)}</select></label>
            <label>{U.search.country}<select value={f.country} onChange={(e) => set('country', e.currentTarget.value)}><option value="">{U.search.any}</option>{(meta?.countries ?? []).map((c) => <option value={c.code}>{c.name ?? countryName(c.code)}</option>)}</select></label>
            <label>{U.search.from}<input type="date" value={f.from} onInput={(e) => set('from', e.currentTarget.value)} /></label>
            <label>{U.search.to}<input type="date" value={f.to} onInput={(e) => set('to', e.currentTarget.value)} /></label>
            <label>{U.search.sort}<select value={f.sort} onChange={(e) => set('sort', e.currentTarget.value)}><option value="date">{U.search.sortDate}</option><option value="relevance" disabled={!f.q}>{U.search.sortRelevance}</option></select></label>
          </div>
          <div class="np-filters__actions">
            <button type="submit" class="np-btn np-btn--ink">{U.search.apply}</button>
            <button type="button" class="np-btn" onClick={() => apply({ q: '', category: '', region: '', country: '', from: '', to: '', sort: 'date', page: '1' })}>{U.search.reset}</button>
          </div>
        </form>
      )}
      {failed ? <Failed onRetry={() => load(f)} /> : !data ? (search ? null : apiEnabled ? <div class="np-skeleton" aria-busy="true"><span class="visually-hidden">{U.loading}</span></div> : <Empty title={emptyText ?? U.empty} />)
        : !data.items.length ? <Empty title={search ? U.search.none : (emptyText ?? U.empty)} note={search ? null : undefined} />
        : <>
          {search && <p class="np-count" role="status">{data.total} {data.total === 1 ? U.search.result : U.search.results}</p>}
          {data.designPreview && <SampleBanner text={data.banner} />}
          <div class={busy ? 'np-rows is-busy' : 'np-rows'}>{data.items.map((it) => <Card item={it} variant="row" />)}</div>
          {pages > 1 && (
            <nav class="np-pager" aria-label={U.pages}>
              <button type="button" class="np-btn" disabled={page <= 1 || busy} onClick={() => apply({ ...f, page: String(page - 1) })} aria-label={U.prevPage}>←</button>
              <span>{page} / {pages}</span>
              <button type="button" class="np-btn" disabled={page >= pages || busy} onClick={() => apply({ ...f, page: String(page + 1) })} aria-label={U.nextPage}>→</button>
            </nav>
          )}
        </>}
    </div>
  );
}
