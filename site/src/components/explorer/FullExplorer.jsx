// The full explorer (owner, 2 Dec 2026: "when I go to a dataset, I do not have the option to fully open and well interact
// with a dataset or observatory"). ONE experience for every database and observatory, over the adapters in adapters.js:
//   * open fully: the whole window (a fullscreen toggle; Esc closes the record, then the filters, then the explorer);
//   * search, faceted filters with counts and "Clear all", a year range where the records are dated;
//   * a table with sortable columns (aria-sort), a column chooser, a sticky header, comfortable or compact rows, pages,
//     and the count in a live region ("312 of 1,204 records"); on phones the rows are cards and the filters a bottom sheet;
//   * a chart view (by year, by category: one hue, labels, a tooltip and a table twin; values with no record are listed,
//     not drawn) and a map view (by country) where the records have one;
//   * a record panel: every field, the sources with links and quotes, related records, "Cite this", a permalink, and the
//     record's full page;
//   * the whole view in the address (x-prefixed keys), so a link reproduces it; downloads of what is on screen.
// Show what exists first (owner, 2 Dec 2026): where an adapter marks rows "not yet assessed", they are set apart under a
// quiet separator, collapsed after a few rows. Reuses the database pages' chart parts (dbviz/Charts.jsx). Wording:
// content/explorer.json (DRAFT sentences; interface labels).
import '../../styles/dbviz.css';
import '../../styles/explorer.css';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import X from '../../content/explorer.json';
import { Bars, CountMap, TableView, YearColumns } from '../dbviz/Charts.jsx';
import { num, fmtDate } from '../dbviz/lib.js';
import { safeUrl } from '../observatory/lib.js';

const U = X.ui, TX = X.text, SF = X.showFirst;
const fill = (t, o) => String(t ?? '').replace(/\{(\w+)\}/g, (_, k) => String(o[k] ?? ''));
const strip = (s) => String(s ?? '').replace(/^DRAFT — /, '');
const HUE = '#00707B';   // one hue for every explorer chart (the Hub's teal, validated in dbviz/lib.js)
const SIZES = [25, 50, 100];
const isPhone = () => typeof matchMedia === 'function' && matchMedia('(max-width: 760px)').matches;

// ------------------------------------------------------------------ the view in the address
const KEYS = ['xq', 'xy', 'xs', 'xp', 'xn', 'xv', 'xr', 'xc', 'xd', 'xk'];
export function readX() {
  if (typeof location === 'undefined') return { f: {} };
  const u = new URLSearchParams(location.search);
  const f = {};
  for (const [k, v] of u.entries()) if (k.startsWith('xf.') && v) f[k.slice(3)] = v.split(',').filter(Boolean);
  const [y1, y2] = (u.get('xy') ?? '').split('-');
  return { q: u.get('xq') ?? '', f, y1: y1 || '', y2: y2 || '', sort: u.get('xs') ?? '', page: Number(u.get('xp')) || 1, size: SIZES.includes(Number(u.get('xn'))) ? Number(u.get('xn')) : 50,
    view: ['table', 'chart', 'map'].includes(u.get('xv')) ? u.get('xv') : 'table', rec: u.get('xr') ?? '', cols: u.get('xc') ? u.get('xc').split(',') : null, dim: u.get('xd') ?? '', dense: u.get('xk') === 'compact' };
}
export function writeX(s, { push = false, extra = {} } = {}) {
  if (typeof location === 'undefined') return;
  const u = new URLSearchParams(location.search);
  for (const k of [...u.keys()]) if (k.startsWith('xf.') || KEYS.includes(k)) u.delete(k);
  const set = (k, v) => { if (v !== '' && v != null && v !== false) u.set(k, String(v)); };
  if (s) {
    set('xq', s.q?.trim());
    for (const [k, v] of Object.entries(s.f ?? {})) if (v?.length) u.set(`xf.${k}`, v.join(','));
    if (s.y1 || s.y2) u.set('xy', `${s.y1 ?? ''}-${s.y2 ?? ''}`);
    set('xs', s.sort); if (s.page > 1) set('xp', s.page); if (s.size !== 50) set('xn', s.size);
    if (s.view !== 'table') set('xv', s.view); set('xr', s.rec); if (s.cols) set('xc', s.cols.join(',')); set('xd', s.dim); if (s.dense) set('xk', 'compact');
  }
  for (const [k, v] of Object.entries(extra)) { if (v == null || v === '') u.delete(k); else u.set(k, String(v)); }
  const qs = u.toString().replace(/%2C/g, ',');
  const url = `${location.pathname}${qs ? `?${qs}` : ''}${location.hash}`;
  if (push) history.pushState(history.state, '', url); else history.replaceState(history.state, '', url);
}

// ------------------------------------------------------------------ small parts
function Facet({ f, items, on, toggle }) {
  const [all, setAll] = useState(false);
  const LIM = 8;
  // What exists first (owner, 2 Dec 2026): values with records first, by count; a chosen value with no record stays visible.
  const list = items.filter((x) => x.n > 0 || on.includes(x.code)).sort((a, b) => (b.n > 0) - (a.n > 0) || b.n - a.n || String(a.label).localeCompare(String(b.label)));
  const shown = all ? list : list.slice(0, LIM);
  if (!list.length) return null;
  return (
    <fieldset class="fx-facet">
      <legend>{f.label}{on.length ? <span class="fx-facet__on"> · {on.length}</span> : null}</legend>
      <ul>{shown.map((x) => (
        <li><label class={on.includes(x.code) ? 'is-on' : ''}>
          <input type={f.multi ? 'checkbox' : 'radio'} name={`fx-${f.name}`} checked={on.includes(x.code)} onClick={() => toggle(x.code)} onChange={() => {}} />
          <span class="fx-facet__l">{x.label}</span><span class="fx-facet__n">{num(x.n)}</span>
        </label></li>))}</ul>
      {list.length > LIM && <button type="button" class="fx-link" onClick={() => setAll(!all)}>{all ? U.less : fill(U.more, { n: list.length - LIM })}</button>}
    </fieldset>
  );
}

function YearRange({ years, s, set }) {
  const opts = years.map((y) => y.code);
  if (opts.length) return (
    <fieldset class="fx-facet fx-years"><legend>{U.years}</legend>
      <div class="fx-years__row">
        <label><span>{U.from}</span><select value={s.y1} onChange={(e) => set({ y1: e.currentTarget.value })}><option value="">{U.any}</option>{opts.map((y) => <option value={y}>{y}</option>)}</select></label>
        <label><span>{U.to}</span><select value={s.y2} onChange={(e) => set({ y2: e.currentTarget.value })}><option value="">{U.any}</option>{opts.map((y) => <option value={y}>{y}</option>)}</select></label>
      </div></fieldset>);
  return (
    <fieldset class="fx-facet fx-years"><legend>{U.years}</legend>
      <div class="fx-years__row">
        <label><span>{U.from}</span><input inputmode="numeric" pattern="[0-9]{4}" maxlength="4" placeholder="1990" value={s.y1} onChange={(e) => /^(\d{4})?$/.test(e.currentTarget.value) && set({ y1: e.currentTarget.value })} /></label>
        <label><span>{U.to}</span><input inputmode="numeric" pattern="[0-9]{4}" maxlength="4" placeholder={String(new Date().getFullYear())} value={s.y2} onChange={(e) => /^(\d{4})?$/.test(e.currentTarget.value) && set({ y2: e.currentTarget.value })} /></label>
      </div></fieldset>);
}

function Filters({ a, s, facets, set, toggle, clearAll, active }) {
  return (
    <div class="fx-filters">
      <div class="fx-filters__head"><h3 class="fx-h3">{U.filters}{active ? ` (${active})` : ''}</h3>{active > 0 && <button type="button" class="fx-link" onClick={clearAll}>{U.clearAll}</button>}</div>
      {a.years && <YearRange years={facets.year ?? []} s={s} set={set} />}
      {a.facets.map((f) => <Facet f={f} items={facets[f.name] ?? []} on={s.f[f.name] ?? []} toggle={(c) => toggle(f, c)} />)}
    </div>
  );
}

function Menu({ label, children, wide }) {
  const ref = useRef(null);
  useEffect(() => {
    const out = (e) => { if (ref.current?.open && !ref.current.contains(e.target)) ref.current.open = false; };
    document.addEventListener('pointerdown', out);
    return () => document.removeEventListener('pointerdown', out);
  }, []);
  return <details class={`fx-menu${wide ? ' fx-menu--wide' : ''}`} ref={ref}><summary class="fx-btn">{label}</summary><div class="fx-menu__body">{children}</div></details>;
}

// ------------------------------------------------------------------ the record panel
function RecordPanel({ a, id, row, onClose, permalink }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState(false);
  const [copied, setCopied] = useState('');
  const close = useRef(null);
  useEffect(() => { let live = true; setD(null); setErr(false); a.detail(id, row).then((x) => live && setD(x)).catch(() => live && setErr(true)); return () => { live = false; }; }, [id]);
  useEffect(() => { close.current?.focus(); }, [id]);
  const href = d?.href ?? (a.recordHref ? a.recordHref(id) : a.rowHref && row ? a.rowHref(row) : null);
  const full = href && typeof location !== 'undefined' ? new URL(href, location.origin).toString() : href;
  const cite = d ? fill(TX.citeText, { year: String(d.date ?? '').slice(0, 4) || new Date().getFullYear(), title: d.title, name: a.name, id, url: full ?? permalink, date: new Date().toISOString().slice(0, 10) }) : '';
  const copy = async (text, what) => { try { await navigator.clipboard.writeText(text); setCopied(what); setTimeout(() => setCopied(''), 1800); } catch { /* the text stays selectable */ } };
  return (
    <aside class="fx-panel" role="dialog" aria-modal="false" aria-labelledby="fx-panel-t">
      <div class="fx-panel__bar">
        <span class="fx-panel__k">{U.record} · <span class="fx-mono">{id}</span></span>
        <button type="button" class="fx-x" ref={close} onClick={onClose} aria-label={U.closePanel}>×</button>
      </div>
      {!d ? <p class="fx-muted fx-pad" role="status">{err ? strip(TX.offline) : U.loading}</p> : (
        <div class="fx-panel__body">
          {d.chips?.length > 0 && <p class="fx-chips">{d.chips.map((c) => <span class="fx-chip">{c}</span>)}</p>}
          <h2 class="fx-panel__t" id="fx-panel-t">{d.title}</h2>
          {d.summary && <p class="fx-panel__sum">{d.summary}</p>}
          {href && <p class="fx-panel__go"><a class="fx-btn fx-btn--ink" href={href}>{U.openPage} <span aria-hidden="true">→</span></a></p>}
          <h3 class="fx-h4">{U.allFields}</h3>
          <dl class="fx-dl">{d.fields.map(([k, v]) => <div><dt>{k}</dt><dd>{typeof v === 'string' && /^https?:\/\//.test(v) && safeUrl(v) ? <a href={safeUrl(v)} rel="noopener noreferrer" target="_blank">{v}</a> : String(v)}</dd></div>)}</dl>
          {d.sources?.filter((x) => x.url || x.title).length > 0 && <>
            <h3 class="fx-h4">{U.sources} <span class="fx-muted">{d.sources.length}</span></h3>
            <ol class="fx-srcs">{d.sources.filter((x) => x.url || x.title).map((x) => (
              <li>
                <div class="fx-srcs__t">{safeUrl(x.url) ? <a href={safeUrl(x.url)} rel="noopener noreferrer" target="_blank">{x.title ?? x.url}</a> : x.title}</div>
                {(x.publisher || x.date || x.kind) && <div class="fx-srcs__m">{[x.publisher, x.date && fmtDate(x.date), x.kind].filter(Boolean).join(' · ')}</div>}
                {x.quote && <blockquote class="fx-quote"><span class="visually-hidden">{U.quote}: </span>{x.quote}</blockquote>}
              </li>))}</ol>
          </>}
          {d.related?.length > 0 && <>
            <h3 class="fx-h4">{U.related}</h3>
            <ul class="fx-rel">{d.related.map((r) => <li>{r.href ? <a href={r.href}>{r.title}</a> : r.title}{r.note && <span class="fx-muted"> · {r.note}</span>}</li>)}</ul>
          </>}
          <h3 class="fx-h4">{U.cite}</h3>
          <p class="fx-cite">{cite}</p>
          <p class="fx-panel__acts">
            <button type="button" class="fx-btn" onClick={() => copy(cite, 'cite')}>{copied === 'cite' ? U.copied : U.copyCite}</button>
            <button type="button" class="fx-btn" onClick={() => copy(permalink, 'link')}>{copied === 'link' ? U.copied : U.permalink}</button>
          </p>
        </div>
      )}
    </aside>
  );
}

// ------------------------------------------------------------------ charts and map
function ChartView({ a, facets, s, set, toggle }) {
  const dims = a.facets.filter((f) => (a.chartFacets ? a.chartFacets.includes(f.name) : true) && (facets[f.name] ?? []).length);
  const dim = dims.find((f) => f.name === s.dim) ?? dims.find((f) => f.name !== 'country') ?? dims[0];
  const years = (facets.year ?? []).filter((y) => /^\d{4}$/.test(y.code)).map((y) => ({ year: Number(y.code), parts: { all: y.n } }));
  const items = dim ? (facets[dim.name] ?? []) : [];
  const drawn = items.filter((x) => x.n > 0).sort((p, q) => q.n - p.n || String(p.label).localeCompare(String(q.label)));
  const zero = items.filter((x) => !x.n);
  return (
    <div class="fx-charts">
      {a.years && (
        <section class="fx-chart" aria-labelledby="fx-c-year">
          <h3 class="fx-h3" id="fx-c-year">{U.byYear}</h3>
          {years.length > 0 ? <>
            <YearColumns years={years} segs={[{ code: 'all', label: U.countLabel, color: HUE }]} onPick={(y) => set({ y1: String(y), y2: String(y) })} />
            <TableView title={U.byYear} head={[U.years, U.countLabel]} rows={years.map((y) => [String(y.year), y.parts.all])} />
          </> : <p class="fx-muted">{strip(TX.noChartYears)}</p>}
        </section>
      )}
      {dim && (
        <section class="fx-chart" aria-labelledby="fx-c-cat">
          <div class="fx-chart__head">
            <h3 class="fx-h3" id="fx-c-cat">{U.byCategory} {dim.label.toLowerCase()}</h3>
            {dims.length > 1 && <label class="fx-field fx-field--inline"><span class="visually-hidden">{U.byCategory}</span>
              <select value={dim.name} onChange={(e) => set({ dim: e.currentTarget.value }, true)}>{dims.map((f) => <option value={f.name}>{f.label}</option>)}</select></label>}
          </div>
          <Bars items={drawn} color={HUE} limit={15} onPick={(c) => toggle(dim, c)} active={s.f[dim.name] ?? []} />
          {zero.length > 0 && <p class="fx-muted fx-small">{fill(strip(TX.zeroNote), { list: zero.map((x) => x.label).join(', ') })}</p>}
          <TableView title={dim.label} head={[dim.label, U.countLabel]} rows={drawn.map((x) => [x.label, x.n])} />
          <p class="fx-muted fx-small">{strip(TX.chartNote)}</p>
        </section>
      )}
    </div>
  );
}
function MapView({ a, facets, s, toggle }) {
  const f = a.facets.find((x) => x.name === 'country');
  const items = (facets.country ?? []).filter((x) => x.n > 0);
  if (!a.map || !f) return <p class="fx-muted fx-pad">{strip(TX.noMap)}</p>;
  return (
    <section class="fx-chart fx-chart--map" aria-labelledby="fx-c-map">
      <h3 class="fx-h3" id="fx-c-map">{U.map}</h3>
      <CountMap items={items} onPick={(c) => toggle(f, c)} active={s.f.country ?? []} />
      <TableView title={U.map} head={[f.label, U.countLabel]} rows={items.map((x) => [x.label, x.n])} />
      <p class="fx-muted fx-small">{strip(TX.mapNote)}</p>
    </section>
  );
}

// ------------------------------------------------------------------ the explorer
/**
 * load(): Promise<adapter>. full: the explorer fills the window. onFull(bool): open or close the full mode (a page
 * without an inline explorer closes it entirely). heading: what the explorer explores. head: extra controls (the
 * observatory's tracker switcher). inline: drawn in the page (the observatory's "Explore records" tab).
 */
export default function FullExplorer({ load, loadKey, full, onFull, heading, head, inline = false }) {
  const [a, setA] = useState(null);
  const [failed, setFailed] = useState(false);
  const [s, setS] = useState(() => ({ ...readX() }));
  const [qIn, setQIn] = useState(s.q);
  const [res, setRes] = useState(null);
  const [base, setBase] = useState(null);
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [phone, setPhone] = useState(false);
  const [fs, setFs] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showEmpty, setShowEmpty] = useState(false);
  const root = useRef(null);
  const sheetRef = useRef(null);

  // the adapter (a tracker switch gives a new one; the view resets, except what the address says on first load)
  const first = useRef(true);
  useEffect(() => {
    let live = true;
    setA(null); setRes(null); setBase(null); setFailed(false);
    if (!first.current) { const blank = { q: '', f: {}, y1: '', y2: '', sort: '', page: 1, size: s.size, view: s.view, rec: '', cols: null, dim: '', dense: s.dense }; setS(blank); setQIn(''); }
    first.current = false;
    load().then((x) => live && setA(x)).catch((e) => { console.warn('explorer:', e); if (live) setFailed(true); });
    return () => { live = false; };
  }, [loadKey]);
  useEffect(() => { const m = () => setPhone(isPhone()); m(); addEventListener('resize', m); return () => removeEventListener('resize', m); }, []);
  useEffect(() => { writeX(s); }, [s]);
  useEffect(() => { const t = setTimeout(() => { if ((s.q ?? '') !== qIn.trim() && qIn.trim().length !== 1) setS((x) => ({ ...x, q: qIn.trim(), page: 1, rec: '' })); }, 300); return () => clearTimeout(t); }, [qIn]);

  // the records (one request per view; the previous answer stays while the next loads)
  const reqKey = a ? JSON.stringify([a.id, s.q, s.f, s.y1, s.y2, s.sort, s.page, s.size]) : null;
  useEffect(() => {
    if (!a) return;
    let live = true;
    setBusy(true);
    a.list(s).then((r) => { if (live) { setRes(r); setBusy(false); setFailed(false); } }).catch((e) => { console.warn('explorer:', e); if (live) { setBusy(false); setFailed(true); } });
    return () => { live = false; };
  }, [reqKey]);
  useEffect(() => { if (!a) return; let live = true; a.list({ q: '', f: {}, page: 1, size: 1 }).then((r) => live && setBase(r.total)).catch(() => {}); return () => { live = false; }; }, [a?.id]);

  // full mode: scroll lock, fullscreen state, Esc (record → filters → explorer)
  useEffect(() => {
    if (!full) return;
    const prev = document.activeElement;
    document.documentElement.classList.add('fx-locked');
    const onFs = () => setFs(document.fullscreenElement === root.current);
    document.addEventListener('fullscreenchange', onFs);
    setTimeout(() => root.current?.querySelector('.fx-search input')?.focus(), 30);
    return () => { document.documentElement.classList.remove('fx-locked'); document.removeEventListener('fullscreenchange', onFs); prev?.focus?.(); };
  }, [full]);
  useEffect(() => {
    const key = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const t = e.target;
      if (t?.closest?.('details[open].fx-menu')) { t.closest('details').open = false; return; }
      if (s.rec) { e.preventDefault(); set({ rec: '' }, true); return; }
      if (sheet) { e.preventDefault(); setSheet(false); return; }
      if (full && !inline) { e.preventDefault(); onFull(false); return; }
      if (full && inline) { e.preventDefault(); onFull(false); }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [s.rec, sheet, full]);
  useEffect(() => { if (sheet) setTimeout(() => sheetRef.current?.querySelector('button, input, select')?.focus(), 30); }, [sheet]);

  function set(patch, keepPage = false) { setS((x) => ({ ...x, ...patch, page: keepPage ? (patch.page ?? x.page) : (patch.page ?? 1) })); }
  const toggle = (f, code) => {
    const cur = s.f[f.name] ?? [];
    const next = f.multi ? (cur.includes(code) ? cur.filter((c) => c !== code) : [...cur, code]) : (cur.includes(code) ? [] : [code]);
    set({ f: { ...s.f, [f.name]: next }, rec: '' });
  };
  const clearAll = () => { setQIn(''); set({ q: '', f: {}, y1: '', y2: '', rec: '' }); };
  const active = Object.values(s.f).reduce((n, v) => n + (v?.length ?? 0), 0) + (s.y1 || s.y2 ? 1 : 0) + (s.q ? 1 : 0);
  const toggleFs = async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else await root.current?.requestFullscreen?.(); } catch { /* not allowed here */ } };
  const copyLink = async () => { try { await navigator.clipboard.writeText(location.href); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* the address bar has it */ } };

  if (failed && !a) return <div class={`fx ${full ? 'fx--full' : 'fx--inline'}`} ref={root}><p class="fx-pad fx-muted" role="alert">{strip(TX.offline)}</p>{full && !inline && <button type="button" class="fx-btn" onClick={() => onFull(false)}>{U.close}</button>}</div>;
  if (!a) return <div class={`fx ${full ? 'fx--full' : 'fx--inline'}`} ref={root} aria-busy="true"><p class="fx-pad fx-muted" role="status">{U.loading}</p></div>;

  const facets = res?.facets ?? {};
  const sortKey = s.sort || a.defaultSort;
  const colsOn = (c) => c.main || (s.cols ? s.cols.includes(c.key) : c.show);
  const cols = a.columns.filter(colsOn);
  const total = res?.total ?? 0, pages = Math.max(1, Math.ceil(total / s.size)), page = Math.min(s.page, pages);
  const countText = !res ? U.loading : base != null && base !== total ? fill(U.count, { shown: num(total), total: num(base) }) : total === 1 ? U.countOne : fill(U.countAll, { total: num(total) });
  const items = res?.items ?? [];
  const emptyFirst = items.findIndex((r) => a.empty(r));
  const emptyN = items.filter((r) => a.empty(r)).length;
  const sortFor = (c) => (c.sort ? (sortKey === c.sort ? 'ascending' : sortKey === `-${c.sort}` ? 'descending' : 'none') : null);
  const nextSort = (c) => {
    const asc = a.sorts.some((x) => x.key === c.sort), desc = a.sorts.some((x) => x.key === `-${c.sort}`);
    if (sortKey === c.sort && desc) return `-${c.sort}`;
    if (sortKey === `-${c.sort}` && asc) return c.sort;
    return asc ? c.sort : desc ? `-${c.sort}` : c.sort;
  };
  const sortable = (c) => c.sort && a.sorts.some((x) => x.key === c.sort || x.key === `-${c.sort}`);
  const openRec = (r) => set({ rec: r.id }, true);
  const permalink = typeof location !== 'undefined' ? (() => { const u = new URL(location.href); if (!inline) u.searchParams.set('fx', '1'); return u.toString(); })() : '';
  const download = async (fmt) => {
    const f = await a.exportLocal?.(fmt, s);
    if (!f) return;
    const url = URL.createObjectURL(new Blob([f.body], { type: f.type }));
    const el = document.createElement('a'); el.href = url; el.download = f.name; document.body.appendChild(el); el.click(); el.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  const row = s.rec ? items.find((r) => r.id === s.rec) : null;
  const visibleRows = items.filter((r, i) => !(emptyFirst >= 0 && !showEmpty && a.empty(r) && i >= emptyFirst + 3 && sortKey === a.defaultSort));

  const filters = <Filters a={a} s={s} facets={facets} set={set} toggle={toggle} clearAll={clearAll} active={active} />;
  const chips = [];
  for (const f of a.facets) for (const c of s.f[f.name] ?? []) chips.push({ text: `${f.label}: ${(facets[f.name] ?? []).find((x) => x.code === c)?.label ?? c}`, clear: () => toggle(f, c) });
  if (s.y1 || s.y2) chips.push({ text: `${U.years}: ${s.y1 || '…'}–${s.y2 || '…'}`, clear: () => set({ y1: '', y2: '' }) });
  if (s.q) chips.push({ text: `“${s.q}”`, clear: () => { setQIn(''); set({ q: '' }); } });

  const views = [['table', U.table], ...(a.chart ? [['chart', U.chart]] : []), ...(a.map && a.facets.some((f) => f.name === 'country') ? [['map', U.map]] : [])];
  const cell = (c, r) => { const v = c.get(r); return v == null || v === '' ? <span class="fx-dash" aria-label="—">—</span> : v; };

  return (
    <div class={`fx ${full ? 'fx--full' : 'fx--inline'}${s.dense ? ' fx--dense' : ''}${s.rec ? ' has-panel' : ''}`} ref={root} data-explorer={a.id}  data-no-justify
      role={full && !inline ? 'dialog' : 'region'} aria-modal={full && !inline ? 'true' : undefined} aria-labelledby="fx-title">
      <header class="fx-top">
        <div class="fx-top__title">
          <p class="fx-kicker">{U.open}</p>
          <h2 class="fx-title" id="fx-title">{heading ?? a.name}</h2>
        </div>
        <div class="fx-top__acts">
          {full ? <>
            <button type="button" class="fx-btn" onClick={toggleFs} aria-pressed={fs ? 'true' : 'false'}>{fs ? U.exitFullscreen : U.fullscreen}</button>
            <button type="button" class="fx-btn fx-btn--ink" onClick={() => onFull(false)}>{U.close} <span aria-hidden="true">×</span></button>
          </> : <button type="button" class="fx-btn fx-btn--ink" onClick={() => onFull(true)}>{U.openFull} <span aria-hidden="true">⤢</span></button>}
        </div>
        {head && <div class="fx-top__head">{head}</div>}
        <div class="fx-bar">
          <form class="fx-search" role="search" onSubmit={(e) => { e.preventDefault(); set({ q: qIn.trim() }); }}>
            <label><span class="visually-hidden">{fill(U.searchIn, { name: a.name })}</span>
              <input type="search" value={qIn} placeholder={`${U.search}…`} onInput={(e) => setQIn(e.currentTarget.value)} /></label>
          </form>
          <div class="fx-views" role="group" aria-label={U.views}>
            {views.map(([k, l]) => <button type="button" class="fx-seg" aria-pressed={s.view === k ? 'true' : 'false'} onClick={() => set({ view: k }, true)}>{l}</button>)}
          </div>
          {phone && <button type="button" class="fx-btn" onClick={() => setSheet(true)} aria-haspopup="dialog">{U.filters}{active ? ` (${active})` : ''}</button>}
          <label class="fx-field fx-field--inline"><span>{U.sort}</span>
            <select value={sortKey} onChange={(e) => set({ sort: e.currentTarget.value })}>{a.sorts.map((x) => <option value={x.key}>{x.label}</option>)}</select></label>
          {s.view === 'table' && <Menu label={U.columns}>
            <fieldset class="fx-cols"><legend class="visually-hidden">{U.columns}</legend>
              {a.columns.map((c) => <label><input type="checkbox" disabled={c.main} checked={colsOn(c)} onChange={() => { const cur = a.columns.filter(colsOn).filter((x) => !x.main).map((x) => x.key); set({ cols: cur.includes(c.key) ? cur.filter((k) => k !== c.key) : [...cur, c.key] }, true); }} /> {c.label}</label>)}
            </fieldset>
            <fieldset class="fx-cols"><legend>{U.density}</legend>
              <label><input type="radio" name="fx-density" checked={!s.dense} onChange={() => set({ dense: false }, true)} /> {U.comfortable}</label>
              <label><input type="radio" name="fx-density" checked={s.dense} onChange={() => set({ dense: true }, true)} /> {U.compact}</label>
            </fieldset>
          </Menu>}
          <Menu label={U.download} wide>
            {a.exportUrl?.('csv', s) ? <p class="fx-dl-links"><a class="fx-btn" href={a.exportUrl('csv', s)} download>{U.csv}</a> <a class="fx-btn" href={a.exportUrl('json', s)} download>{U.json}</a></p>
              : <p class="fx-dl-links"><button type="button" class="fx-btn" onClick={() => download('csv')}>{U.csv}</button> <button type="button" class="fx-btn" onClick={() => download('json')}>{U.json}</button></p>}
            <p class="fx-small fx-muted">{strip(a.exportUrl?.('csv', s) ? TX.downloadNote : TX.downloadLocal)}</p>
          </Menu>
          <button type="button" class="fx-btn" onClick={copyLink}>{copied ? U.copied : U.copyLink}</button>
        </div>
        <div class="fx-status">
          <p class="fx-count" aria-live="polite" aria-atomic="true"><b>{countText}</b></p>
          {chips.length > 0 && <ul class="fx-chips-on" aria-label={U.filters}>{chips.map((c) => <li><button type="button" class="fx-pill" onClick={c.clear} aria-label={`${U.remove}: ${c.text}`}>{c.text} <span aria-hidden="true">×</span></button></li>)}
            <li><button type="button" class="fx-link" onClick={clearAll}>{U.clearAll}</button></li></ul>}
        </div>
      </header>

      <div class="fx-body">
        {!phone && <aside class="fx-rail" aria-label={U.filters}>{filters}</aside>}
        <main class={`fx-main${busy ? ' is-busy' : ''}`} aria-busy={busy ? 'true' : 'false'}>
          {a.note && <p class="fx-note">{strip(a.note)}</p>}
          {failed && !res ? <p class="fx-pad fx-muted" role="alert">{strip(TX.offline)}</p>
            : !res ? <p class="fx-pad fx-muted" role="status">{U.loading}</p>
            : total === 0 ? <div class="fx-empty"><p>{strip(base === 0 ? (a.tracker ? TX.emptyTracker : TX.emptyDataset) : TX.empty)}</p>{active > 0 && <button type="button" class="fx-btn" onClick={clearAll}>{U.clearAll}</button>}</div>
            : s.view === 'chart' ? <ChartView a={a} facets={facets} s={s} set={set} toggle={toggle} />
            : s.view === 'map' ? <MapView a={a} facets={facets} s={s} toggle={toggle} />
            : <>
              {phone ? (
                <ul class="fx-cards">{visibleRows.map((r, i) => <>
                  {i === emptyFirst && emptyFirst >= 0 && sortKey === a.defaultSort && <li class="fx-sep" role="presentation">{fill(a.emptyLabel ?? SF.notYet, { n: num(emptyN) })}</li>}
                  <li class={`fx-card${a.empty(r) ? ' is-empty' : ''}${s.rec === r.id ? ' is-on' : ''}`}>
                    <button type="button" class="fx-card__b" onClick={() => openRec(r)} aria-haspopup="dialog">
                      <span class="fx-card__t">{cols[0].get(r)}</span>
                      <dl>{cols.slice(1).map((c) => <div><dt>{c.label}</dt><dd>{cell(c, r)}</dd></div>)}</dl>
                    </button>
                  </li></>)}</ul>
              ) : (
                <div class="fx-tablewrap" tabindex="0" role="region" aria-label={`${a.name}: ${countText}`}>
                  <table class="fx-table">
                    <thead><tr>{cols.map((c) => (
                      <th scope="col" aria-sort={sortable(c) ? sortFor(c) : undefined} class={c.main ? 'fx-th--main' : ''}>
                        {sortable(c) ? <button type="button" class="fx-sort" onClick={() => set({ sort: nextSort(c) })}>{c.label}<span class="fx-sort__i" aria-hidden="true">{sortFor(c) === 'ascending' ? '▲' : sortFor(c) === 'descending' ? '▼' : '↕'}</span></button> : c.label}
                      </th>))}</tr></thead>
                    <tbody>{visibleRows.map((r, i) => <>
                      {i === emptyFirst && emptyFirst >= 0 && sortKey === a.defaultSort && <tr class="fx-sep"><td colSpan={cols.length}>{fill(a.emptyLabel ?? SF.notYet, { n: num(emptyN) })}</td></tr>}
                      <tr class={`${a.empty(r) ? 'is-empty' : ''}${s.rec === r.id ? ' is-on' : ''}`} onClick={(e) => { if (!e.target.closest('a,button')) openRec(r); }}>
                        {cols.map((c) => (c.main
                          ? <th scope="row"><button type="button" class="fx-rowbtn" onClick={() => openRec(r)} aria-haspopup="dialog" aria-expanded={s.rec === r.id ? 'true' : 'false'}>{cell(c, r)}</button></th>
                          : <td>{cell(c, r)}</td>))}
                      </tr></>)}</tbody>
                  </table>
                </div>
              )}
              {emptyFirst >= 0 && sortKey === a.defaultSort && emptyN > 3 && (
                <p class="fx-more"><button type="button" class="fx-link" onClick={() => setShowEmpty(!showEmpty)}>{showEmpty ? SF.showFewer : fill(SF.showAll, { n: num(emptyN) })}</button></p>
              )}
              <nav class="fx-pager" aria-label={fill(U.page, { p: page, n: pages })}>
                <button type="button" class="fx-btn" disabled={page <= 1} onClick={() => set({ page: page - 1 }, true)} aria-label={U.prev}>←</button>
                <span>{fill(U.page, { p: num(page), n: num(pages) })}</span>
                <button type="button" class="fx-btn" disabled={page >= pages} onClick={() => set({ page: page + 1 }, true)} aria-label={U.next}>→</button>
                <label class="fx-field fx-field--inline"><span>{U.perPage}</span><select value={s.size} onChange={(e) => set({ size: Number(e.currentTarget.value) })}>{SIZES.map((n) => <option value={n}>{n}</option>)}</select></label>
              </nav>
            </>}
        </main>
        {s.rec && <RecordPanel a={a} id={s.rec} row={row} onClose={() => set({ rec: '' }, true)} permalink={permalink} />}
      </div>

      {phone && sheet && (
        <div class="fx-sheet" role="dialog" aria-modal="true" aria-label={U.filters} ref={sheetRef}>
          <div class="fx-sheet__scrim" onClick={() => setSheet(false)} aria-hidden="true" />
          <div class="fx-sheet__panel">
            <div class="fx-sheet__grip" aria-hidden="true" />
            {filters}
            <p class="fx-sheet__acts"><button type="button" class="fx-btn fx-btn--ink" onClick={() => setSheet(false)}>{U.apply} · {num(total)}</button></p>
          </div>
        </div>
      )}
    </div>
  );
}
