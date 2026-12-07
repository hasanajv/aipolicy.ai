// One database page of the observatory scaffold (Enforcement, Evaluations, Impact Assessments, Standards, Accountability),
// Dec 2026: the at-a-glance header, the database's own charts, and the explorer as a data tool — faceted filters with
// counts, search, sort, pagination, the whole state in the address (a link shows the same view), a row preview drawer,
// and the downloads (the existing gated routes, with the current filters).
//
// One filter state scopes everything below it: the charts read /stats with the same filters as the list (/records), so
// the numbers always agree; selecting a bar, a map country or a segment sets that filter. Published records only.
import '../../styles/dbviz.css';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { W, num, fill, fmtDate, readState, writeState, toQs, useJson } from './lib.js';
import DbSummary from './Summary.jsx';
import Drawer from './Drawer.jsx';
import UseData from '../observatory/UseData.jsx';

const X = W.explorer;
const SORTS = ['-date', 'date', 'title', 'country', '-published'];
const PAGE_SIZES = [25, 50, 100];

/**
 * cfg: { dataset, api, base, T, filters: [{ name, label }], columns: [{ label, cell(r), when?(has) }], dated (bool),
 *        chips(r) → [{ label, tone, note }], facts(r) → [[label, value]], charts({ stats, pick, active, state }) → JSX,
 *        standingNote, tableNote, inScope, linkFilters?: [{ name, label, show?(v) }], aliases?: { key: filter }, recordHref?(id), noSummary? (a dataset not yet listed in /v1/datasets) }
 */
export default function ObsDatabase({ cfg }) {
  // cfg.linkFilters (optional): address-only filters another page links in with (e.g. an observatory's topic or month), shown
  // as removable chips; cfg.aliases (optional): an address key read as a filter of this page (e.g. type → publication_type).
  const LINKED = cfg.linkFilters ?? [];
  const KEYS = ['q', 'country', ...cfg.filters.map((f) => f.name), ...LINKED.map((f) => f.name), ...(cfg.dated ? ['year_from', 'year_to'] : []), 'sort', 'page', 'pageSize'];
  const [st, setSt] = useState(() => {
    const aliased = cfg.aliases ? readState(Object.keys(cfg.aliases)) : {};
    return { page: 1, ...Object.fromEntries(Object.entries(aliased).map(([k, v]) => [cfg.aliases[k], v])), ...readState(KEYS) };
  });
  const recordHref = (id) => (cfg.recordHref ? cfg.recordHref(id) : `${cfg.base}record/?id=${id}`);
  const [q, setQ] = useState(st.q ?? '');
  const [open, setOpen] = useState(null);
  const [copied, setCopied] = useState(false);
  // The filter rail is open beside the list on wide screens and folded above it on phones (decided after the first render).
  const rail = useRef(null);
  useEffect(() => { if (rail.current && typeof matchMedia === 'function') rail.current.open = matchMedia('(min-width: 900px)').matches; }, []);
  useEffect(() => { writeState(st, [...KEYS, ...Object.keys(cfg.aliases ?? {})]); }, [st]);
  // Search waits for a pause in typing (one request, not one per key).
  useEffect(() => { const t = setTimeout(() => { if ((st.q ?? '') !== q) setSt((s) => ({ ...s, q, page: 1 })); }, 280); return () => clearTimeout(t); }, [q]);
  const filterQs = toQs(st, ['page', 'pageSize', 'sort']);
  const listQs = toQs({ ...st, pageSize: st.pageSize ?? 25, sort: st.sort ?? (cfg.dated ? '' : 'title') });
  const all = useJson(`${cfg.api}/stats`);
  const stats = useJson(`${cfg.api}/stats${filterQs ? `?${filterQs}` : ''}`);
  const list = useJson(`${cfg.api}/records?${listQs}`);
  const data = list.data;
  const set = (patch) => setSt((s) => ({ ...s, ...patch, page: patch.page ?? 1 }));
  const values = (name) => (st[name] ? String(st[name]).split(',') : []);
  const toggle = (name, code) => { const v = values(name); set({ [name]: (v.includes(code) ? v.filter((x) => x !== code) : [...v, code]).join(',') }); };
  // A chart sets a filter: one value toggles; a list (a group of values) replaces the filter.
  const pick = (name, code) => (Array.isArray(code) ? set({ [name]: code.join(',') }) : toggle(name, String(code)));
  const active = (name) => values(name);
  const chips = [];
  for (const f of [{ name: 'country', label: cfg.T.explorer.filters.country }, ...cfg.filters]) for (const code of values(f.name)) {
    const lab = f.name === 'country' ? data?.facets?.country?.find((x) => x.code === code)?.label ?? code : data?.facets?.[f.name]?.find((x) => x.code === code)?.label ?? code;
    chips.push({ name: f.name, code, text: `${f.label}: ${lab}` });
  }
  for (const f of LINKED) if (st[f.name]) chips.push({ name: f.name, linked: true, text: `${f.label}: ${f.show ? f.show(st[f.name]) : st[f.name]}` });
  if (st.year_from || st.year_to) chips.push({ name: 'years', text: `${X.years}: ${st.year_from ?? '…'}–${st.year_to ?? '…'}` });
  if (st.q) chips.push({ name: 'q', text: `“${st.q}”` });
  const clearChip = (c) => (c.linked ? set({ [c.name]: '' }) : c.name === 'years' ? set({ year_from: '', year_to: '' }) : c.name === 'q' ? (setQ(''), set({ q: '' })) : toggle(c.name, c.code));
  const clearAll = () => { setQ(''); setSt({ page: 1, sort: st.sort, pageSize: st.pageSize }); };
  const has = (k) => !data?.items?.length || data.items.some((r) => k in r);
  const copy = async () => { try { await navigator.clipboard.writeText(location.href); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* the address bar still has it */ } };
  const s = stats.data ?? null;
  const exportQs = filterQs;
  const pages = data?.pages ?? 1, page = data?.page ?? 1;
  const years = useMemo(() => (all.data?.by_year ?? []).map((y) => y.year), [all.data]);

  const facetGroup = (f) => {
    const items = f.name === 'country' ? data?.facets?.country : data?.facets?.[f.name];
    if (data && !items) return null;   // the completeness rule: a facet the API leaves out is not offered
    const shown = (items ?? []).filter((x) => x.n > 0 || values(f.name).includes(x.code));
    if (data && !shown.length) return null;
    return <FacetGroup key={f.name} f={f} items={shown} on={values(f.name)} toggle={(c) => toggle(f.name, c)} />;
  };

  return (
    <div class="dv" data-db={cfg.dataset}>
      {!cfg.noSummary && <DbSummary id={cfg.dataset} total={all.data?.total} jurisdictions={all.data?.countries} jurisdictionsRule span={cfg.dated ? all.data?.date ?? undefined : null} noDate={!cfg.dated} inScope={cfg.inScope} />}
      {cfg.standingNote && <p class="dv-standing" role="note">{cfg.standingNote}</p>}
      {s && s.total > 0 && (
        <div class={`dv-charts${stats.loading ? ' is-loading' : ''}`} aria-busy={stats.loading ? 'true' : 'false'}>
          {chips.length > 0 && <p class="dv-scope" role="status"><b>{fill(s.total === 1 ? X.result : X.results, { n: num(s.total) })}</b> · {W.chart.filtered} <button type="button" class="dv-link" onClick={clearAll}>{X.clear}</button></p>}
          {cfg.charts({ stats: s, pick, active, state: st })}
        </div>
      )}

      <section class="dv-explorer" aria-labelledby="dv-explorer-h" id="records">
        <div class="dv-explorer__head">
          <h2 class="dv-h2" id="dv-explorer-h">{cfg.T.explorer.searchLabel}</h2>
          <button type="button" class="dv-link dv-copy" onClick={copy} data-no-print>{copied ? X.copied : X.copyLink}</button>
        </div>
        <form class="dv-toolbar" role="search" aria-label={cfg.T.explorer.searchLabel} onSubmit={(e) => { e.preventDefault(); set({ q }); }}>
          <label class="dv-field dv-field--grow"><span class="visually-hidden">{cfg.T.explorer.searchLabel}</span>
            <input type="search" value={q} placeholder={cfg.T.explorer.searchPlaceholder} onInput={(e) => setQ(e.currentTarget.value)} /></label>
          {cfg.dated && years.length > 1 && <>
            <label class="dv-field"><span>{X.from}</span><select value={st.year_from ?? ''} onChange={(e) => set({ year_from: e.currentTarget.value })}><option value="">—</option>{years.map((y) => <option value={y}>{y}</option>)}</select></label>
            <label class="dv-field"><span>{X.to}</span><select value={st.year_to ?? ''} onChange={(e) => set({ year_to: e.currentTarget.value })}><option value="">—</option>{years.map((y) => <option value={y}>{y}</option>)}</select></label>
          </>}
          <label class="dv-field"><span>{X.sort}</span><select value={st.sort ?? (cfg.dated ? '-date' : 'title')} onChange={(e) => set({ sort: e.currentTarget.value })}>
            {SORTS.filter((k) => cfg.dated || !/date/.test(k)).map((k) => <option value={k}>{X.sorts[k]}</option>)}</select></label>
        </form>
        {chips.length > 0 && <ul class="dv-active" aria-label={X.active}>{chips.map((c) => <li><button type="button" class="dv-pill" onClick={() => clearChip(c)} aria-label={`${X.remove}: ${c.text}`}>{c.text} <span aria-hidden="true">×</span></button></li>)}
          <li><button type="button" class="dv-link" onClick={clearAll}>{X.clear}</button></li></ul>}
        <div class="dv-explorer__grid">
          {/* Headings for screen-reader navigation (usability review 1 Dec 2026, fix 24): "Filters" and the results count. */}
          <h3 class="visually-hidden">{X.filters}</h3>
          <details class="dv-rail" ref={rail}>
            <summary class="dv-rail__sum">{X.filters}{chips.length ? ` (${chips.length})` : ''}</summary>
            <div class="dv-rail__body">
              {cfg.filters.map(facetGroup)}
              {facetGroup({ name: 'country', label: cfg.T.explorer.filters.country })}
            </div>
          </details>
          <div class="dv-results" aria-live="polite" aria-busy={list.loading ? 'true' : 'false'}>
            {list.error && !data ? <p class="hb-empty" role="alert">{cfg.T.common.offline}</p> : !data ? <p aria-busy="true" class="dv-sub">{X.loading}</p> : !data.total ? <p class="hb-empty" data-empty>{cfg.T.common.empty}</p> : (
              <div class={list.loading ? 'is-loading' : ''}>
                <p class="dv-count" role="heading" aria-level="3"><b>{fill(cfg.T.explorer.count ?? X.results, { n: num(data.total) })}</b></p>
                <div class="dv-tablewrap"><table class="dv-rows">
                  <thead><tr><th scope="col">{cfg.columns[0].label}</th>{cfg.columns.slice(1).filter((c) => !c.when || c.when(has)).map((c) => <th scope="col">{c.label}</th>)}<th scope="col"><span class="visually-hidden">{X.preview}</span></th></tr></thead>
                  <tbody>{data.items.map((r) => (
                    <tr>
                      <th scope="row"><a href={recordHref(r.id)}>{r.title}</a>{cfg.columns[0].cell?.(r)}</th>
                      {cfg.columns.slice(1).filter((c) => !c.when || c.when(has)).map((c) => <td data-label={c.label}>{c.cell(r)}</td>)}
                      <td class="dv-rows__act"><button type="button" class="dv-btn-s" onClick={() => setOpen(r.id)} aria-haspopup="dialog">{X.preview}</button></td>
                    </tr>))}</tbody>
                </table></div>
                {cfg.tableNote && <p class="dv-sub dv-sub--small">{cfg.tableNote}</p>}
                <nav class="dv-pager" aria-label={fill(X.page, { p: page, n: pages })}>
                  <button type="button" class="dv-btn-s" disabled={page <= 1} onClick={() => set({ page: page - 1 })} aria-label={X.prev}>←</button>
                  <span>{fill(X.page, { p: page, n: pages })}</span>
                  <button type="button" class="dv-btn-s" disabled={page >= pages} onClick={() => set({ page: page + 1 })} aria-label={X.next}>→</button>
                  <label class="dv-field dv-field--inline"><span>{X.perPage}</span><select value={st.pageSize ?? 25} onChange={(e) => set({ pageSize: e.currentTarget.value })}>{PAGE_SIZES.map((n) => <option value={n}>{n}</option>)}</select></label>
                </nav>
              </div>
            )}
          </div>
        </div>
      </section>
      <UseData T={cfg.T} api={cfg.api} base={cfg.base} method={cfg.method} qs={exportQs} />
      <Drawer id={open} api={cfg.api} dataset={cfg.dataset} href={recordHref} facts={cfg.facts} chips={cfg.chips} onClose={() => setOpen(null)} />
    </div>
  );
}

function FacetGroup({ f, items, on, toggle }) {
  const [all, setAll] = useState(false);
  const LIM = 8;
  const shown = all ? items : items.slice(0, LIM);
  const id = `dv-f-${f.name}`;
  return (
    <fieldset class="dv-facet">
      <legend id={id}>{f.label}</legend>
      <ul>{shown.map((x) => (
        <li><label class={on.includes(x.code) ? 'is-on' : ''}>
          <input type="checkbox" checked={on.includes(x.code)} onChange={() => toggle(x.code)} />
          <span class="dv-facet__l">{x.label}</span><span class="dv-facet__n">{num(x.n)}</span>
        </label></li>))}</ul>
      {items.length > LIM && <button type="button" class="dv-link" onClick={() => setAll(!all)}>{all ? X.less : fill(X.more, { n: items.length - LIM })}</button>}
    </fieldset>
  );
}

// ------------------------------------------------------------------ helpers for the per-database chart configs
/** The vocabulary of a facet field from /stats, in its fixed order. */
export const fieldOf = (stats, name) => stats.fields.find((f) => f.name === name);
/** Cross two facet fields from the grouped cells: rows of `a`, parts of `b`. */
export function cross(stats, a, b) {
  const out = {};
  for (const c of stats.cells) { const r = c[a] ?? 'not_recorded', s = c[b] ?? 'not_recorded'; (out[r] ??= {})[s] = (out[r][s] ?? 0) + c.n; }
  return out;
}
export const countryItems = (stats) => stats.by_country.map((c) => ({ code: c.code, label: c.label, n: c.n }));
export const yearsOf = (stats, field) => stats.by_year.map((y) => ({ year: y.year, parts: field ? y.by[field] : { all: y.n } }));
export { fmtDate };
