// The Algorithm Register's explorer (/intelligence-hub/algorithm-register/systems/): search, a slim filter bar (the
// four most used filters, the rest behind "More filters"), a dense table that sorts from its column headers, and the
// whole view — every filter, the sort, the page — in the URL, so a link or the CSV download is exactly what is on
// screen. Modelled on the law database's record explorer (RecordList.jsx) and sharing its styles (.rx-*).
// The server answers every query (/v1/algorithms/systems); on phones the rows are compact cards and the filters a sheet.
import { useEffect, useRef, useState } from 'preact/hooks';
import '../../../styles/hub-records.css';
import { U, useAr, useArMeta, readQuery, writeQuery, useQuerySync, orderYears, useSheetDialog, qs, fill, num, arUrl, systemHref, arCountryHref, flag, countryName, enumLabel, enumOptions, kindLabel, kindShort, kindList, isBlank, sourceDate, ArState } from './lib.jsx';
import DownloadLink from '../../account/DownloadLink.jsx';

const E = U.explorer, F = E.f;
const MAIN = ['country', 'kind', 'status', 'policy_area'];
const MORE = ['level', 'function', 'technology', 'role', 'personal_data', 'impact_assessment', 'source', 'year_from', 'year_to'];
const HIDDEN = ['body'];   // set by links from other pages; shown as a chip, removable
const FILTERS = [...MAIN, ...MORE, ...HIDDEN];
const EMPTY = { ...Object.fromEntries(FILTERS.map((k) => [k, ''])), q: '', sort: '', dir: '', pageSize: '', page: 1 };
const KEYS = Object.keys(EMPTY);
const SORTS = { name: 'asc', public_body: 'asc', country: 'asc', status: 'asc', policy_area: 'asc', start_date: 'desc', source: 'asc' };
const SIZES = ['25', '50', '100'];
const ST = { in_use: 'applies', decommissioned: 'ended', not_stated: 'none' };

const Field = ({ label, children, cls = '' }) => <label class={`rx-field ${cls}`}><span>{label}</span>{children}</label>;
function Pick({ label, value, onChange, options, any = U.common.all, cls }) {
  return <Field label={label} cls={cls}><select value={value} onChange={(e) => onChange(e.currentTarget.value)}>{any != null && <option value="">{any}</option>}{options.map(([v, l]) => <option value={v}>{l}</option>)}</select></Field>;
}
const Year = ({ label, value, onChange }) => (
  <Field label={label}><input type="number" inputmode="numeric" min="1950" max="2100" step="1" placeholder={E.yearPlaceholder} value={value} onChange={(e) => onChange(/^(19|20)\d{2}$/.test(e.currentTarget.value) ? e.currentTarget.value : '')} /></Field>
);
const StatusChip = ({ meta, status }) => <span class={`rx-st rx-st--${ST[status ?? 'not_stated'] ?? 'adopted'}`}>{enumLabel(meta, 'status', status ?? 'not_stated')}</span>;

function Pager({ page, total, pageSize, onPage }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <nav class="hb-pager" aria-label="Pages">
      <button type="button" class="hb-btn hb-btn--ghost" data-prev disabled={page <= 1} onClick={() => onPage(page - 1)}>← {E.previous}</button>
      <span data-page={page} data-pages={pages}>{fill(E.page, { n: num(page), m: num(pages) })}</span>
      <button type="button" class="hb-btn hb-btn--ghost" data-next disabled={page >= pages} onClick={() => onPage(page + 1)}>{E.next} →</button>
    </nav>
  );
}

export default function SystemList() {
  const meta = useArMeta();
  // The completeness rule: a field the API's /meta no longer lists (filled for too few entries) has no filter, sort or column.
  const has = (k) => !meta?.fields || k in meta.fields;
  const [f, setF] = useState(EMPTY);
  const [ready, setReady] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [more, setMore] = useState(false);
  const [copied, setCopied] = useState(false);
  const panel = useRef(null);
  // The view is read from the address on load and again on Back/Forward; every discrete change (a filter, the sort,
  // the page) adds a history entry, so Back returns to the previous view instead of leaving the page.
  const tidy = (n) => { [n.year_from, n.year_to] = orderYears(n.year_from, n.year_to); return n; };
  useQuerySync(() => {
    const q = readQuery();
    const n = tidy({ ...EMPTY, ...Object.fromEntries(KEYS.filter((k) => q[k] != null).map((k) => [k, q[k]])), page: Math.max(1, Number(q.page) || 1) });
    if (!(n.sort in SORTS)) { n.sort = ''; n.dir = ''; }
    if (!['asc', 'desc'].includes(n.dir)) n.dir = '';
    if (!SIZES.includes(n.pageSize) || n.pageSize === '25') n.pageSize = '';
    setF(n); setMore((m) => m || MORE.some((k) => n[k])); setReady(true);
  });
  const set = (p, o = { push: true }) => { const n = tidy({ ...f, page: 1, ...p }); setF(n); writeQuery({ ...n, page: n.page > 1 ? n.page : '' }, o); };
  useSheetDialog(sheet, () => setSheet(false), panel);

  const filters = Object.fromEntries(FILTERS.map((k) => [k, f[k]]));
  // Without a search and without a chosen sort the API lists official register entries first, then by country and name.
  const s = useAr(ready ? `/systems${qs({ ...filters, q: f.q, sort: f.sort, dir: f.sort ? (f.dir || SORTS[f.sort]) : '', pageSize: f.pageSize, page: f.page > 1 ? f.page : '' })}` : null);
  const countries = useAr('/countries'), sources = useAr('/sources');
  const countryList = (Array.isArray(countries.data) ? countries.data : countries.data?.items ?? []).slice().sort((a, b) => countryName(a.code, a.name).localeCompare(countryName(b.code, b.name)));
  const sourceList = (Array.isArray(sources.data) ? sources.data : sources.data?.items ?? []).filter((x) => x.ingested !== false && (x.entries ?? x.entries_ingested ?? x.n ?? 1) > 0).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const yn = Object.entries(E.yn);
  // A value the register does not know (a mistyped or outdated link) is never shown as a filter chip.
  const codes = { status: 'status', policy_area: 'policy_area', level: 'level', function: 'function', technology: 'technology', role: 'automation_level' };
  const known = (k) => {
    const vals = String(f[k]).split(',');
    if (k === 'country') return !countryList.length || vals.every((c) => countryList.some((x) => x.code === c));
    if (k === 'kind') return vals.every((c) => kindList(meta).some((x) => x.code === c));
    if (k === 'source') return !sourceList.length || vals.every((c) => sourceList.some((x) => x.id === c));
    if (k === 'personal_data' || k === 'impact_assessment') return vals.every((c) => c in E.yn);
    if (k === 'year_from' || k === 'year_to') return /^(19|20)\d{2}$/.test(f[k]);
    if (!codes[k]) return true;
    const list = enumOptions(meta, codes[k]).map(([c]) => c);
    return vals.every((c) => list.includes(c));
  };
  const invalid = s.error === 400;
  const active = FILTERS.filter((k) => f[k] && known(k));
  const bad = invalid || (FILTERS.some((k) => f[k] && !known(k)) && !!s.data && !s.data.items?.length);
  const each = (v, fn) => String(v).split(',').map(fn).join(', ');
  const moreActive = MORE.filter((k) => f[k]).length;
  const exportQs = qs({ ...filters, q: f.q });
  const chipLabel = (k) => ({
    country: countryName(f.country, countryList.find((c) => c.code === f.country)?.name), kind: kindLabel(meta, f.kind), status: `${F.status}: ${enumLabel(meta, 'status', f.status)}`,
    policy_area: each(f.policy_area, (c) => enumLabel(meta, 'policy_area', c)), level: each(f.level, (c) => enumLabel(meta, 'level', c)), function: each(f.function, (c) => enumLabel(meta, 'function', c)), technology: each(f.technology, (c) => enumLabel(meta, 'technology', c)),
    role: each(f.role, (c) => enumLabel(meta, 'automation_level', c)), personal_data: fill(E.ynChip.personal_data, { v: E.yn[f.personal_data] ?? f.personal_data }), impact_assessment: fill(E.ynChip.impact_assessment, { v: E.yn[f.impact_assessment] ?? f.impact_assessment }),
    source: sourceList.find((x) => x.id === f.source)?.name ?? f.source, body: `${F.body}: ${f.body}`, year_from: fill(E.yearChipFrom, { y: f.year_from }), year_to: fill(E.yearChipTo, { y: f.year_to }),
  })[k] ?? f[k];
  const onSort = (k) => { const cur = f.sort === k ? (f.dir || SORTS[k]) : null; set({ sort: k, dir: cur ? (cur === 'asc' ? 'desc' : 'asc') : SORTS[k] }); };
  const dir = f.sort ? (f.dir || SORTS[f.sort]) : null;
  const sortValue = f.sort ? `${f.sort}:${dir}` : '';
  const reset = () => set({ ...EMPTY });
  const dirty = FILTERS.some((k) => f[k]) || !!f.q || !!f.sort;
  const d = s.data;
  // A page beyond the last one (an old link, or the list got shorter) falls back to the last page.
  // (The API answers the last page itself and says which page it returned; an older API answers an empty page.)
  useEffect(() => {
    if (!d || f.page <= 1) return;
    const last = Math.max(1, Math.ceil((d.total ?? 0) / (d.pageSize || 25)));
    if (d.items?.length && d.page && d.page < f.page) set({ page: d.page }, { push: false });
    else if (!d.items?.length && d.total > 0 && f.page > last) set({ page: last }, { push: false });
  }, [d]);
  const from = d ? (d.page - 1) * d.pageSize + 1 : 0, to = d ? Math.min(d.total, d.page * d.pageSize) : 0;
  const copyLink = async () => { try { await navigator.clipboard.writeText(location.href); } catch { /* clipboard blocked */ } setCopied(true); setTimeout(() => setCopied(false), 2000); };
  const nFilters = active.length + (f.q ? 1 : 0);
  const Head = ({ k }) => {
    const on = f.sort === k, name = E.cols[k];
    return <button type="button" class="rx-sortbtn" data-sort={k} aria-pressed={on} title={fill(E.sortBy, { name })} onClick={() => onSort(k)}>{name}<i class={`rx-arrow ${on ? `rx-arrow--${dir}` : ''}`} aria-hidden="true" /></button>;
  };
  const aria = (k) => (f.sort === k ? (dir === 'asc' ? 'ascending' : 'descending') : undefined);
  const page = (p) => { set({ page: p }); document.querySelector('.rx-sum')?.scrollIntoView({ block: 'start' }); };

  return (
    <div class="rx ax">
      {/* A "Filters" heading for screen-reader navigation (usability review 1 Dec 2026, fix 24); "Results" follows below. */}
      <h2 class="visually-hidden">{E.filters}</h2>
      <form class="rx-bar" role="search" onSubmit={(e) => { e.preventDefault(); set({ q: String(new FormData(e.currentTarget).get('q') ?? '').trim() }); }}>
        <Field label={E.search} cls="rx-q"><input type="search" name="q" value={f.q} placeholder={E.searchPlaceholder} onChange={(e) => set({ q: e.currentTarget.value.trim() })} /></Field>
        {sheet && <div class="rx-back" onClick={() => setSheet(false)} />}
        <div id="rx-filters" ref={panel} tabindex="-1" class={`rx-filters ${sheet ? 'is-open' : ''}`} role={sheet ? 'dialog' : 'group'} aria-modal={sheet ? 'true' : undefined} aria-label={E.filters}>
          <div class="rx-sheethead"><strong>{E.filters}</strong><button type="button" class="hd-btn hd-btn--line" onClick={() => setSheet(false)}>{E.close}</button></div>
          <div class="rx-filters__body">
            <div class="rx-main">
              <Pick label={F.country} value={f.country} onChange={(v) => set({ country: v, body: '' })} options={countryList.map((c) => [c.code, countryName(c.code, c.name)])} />
              <Pick label={F.kind} value={f.kind} onChange={(v) => set({ kind: v })} options={kindList(meta).map((k) => [k.code, k.label])} />
              <Pick label={F.status} value={f.status} onChange={(v) => set({ status: v })} options={enumOptions(meta, 'status')} />
              <Pick label={F.policy_area} value={f.policy_area} onChange={(v) => set({ policy_area: v })} options={enumOptions(meta, 'policy_area')} />
            </div>
            <div id="rx-more" class={`rx-more ${more ? 'is-open' : ''}`}>
              <Pick label={F.level} value={f.level} onChange={(v) => set({ level: v })} options={enumOptions(meta, 'level')} />
              {has('function') && <Pick label={F.function} value={f.function} onChange={(v) => set({ function: v })} options={enumOptions(meta, 'function')} />}
              <Pick label={F.technology} value={f.technology} onChange={(v) => set({ technology: v })} options={enumOptions(meta, 'technology')} />
              {has('automation_level') && <Pick label={F.role} value={f.role} onChange={(v) => set({ role: v })} options={enumOptions(meta, 'automation_level')} />}
              <Pick label={F.personal_data} value={f.personal_data} onChange={(v) => set({ personal_data: v })} options={yn} />
              <Pick label={F.impact_assessment} value={f.impact_assessment} onChange={(v) => set({ impact_assessment: v })} options={yn} />
              <Pick label={F.source} value={f.source} onChange={(v) => set({ source: v })} options={sourceList.map((x) => [x.id, x.name])} />
              {has('start_date') && <Year label={F.year_from} value={f.year_from} onChange={(v) => set({ year_from: v })} />}
              {has('start_date') && <Year label={F.year_to} value={f.year_to} onChange={(v) => set({ year_to: v })} />}
              <Pick label={E.sort} cls="rx-field--sort" value={sortValue} onChange={(v) => { const [k, dr] = v.split(':'); set({ sort: k ?? '', dir: dr ?? '' }); }} options={Object.entries(E.sortOptions).filter(([k]) => !meta?.sorts || meta.sorts.includes(k.split(':')[0]))} any={E.sortDefault} />
            </div>
          </div>
          <div class="rx-sheetfoot"><button type="button" class="hd-btn hd-btn--line" onClick={reset}>{E.reset}</button>
            <button type="button" class="hd-btn" onClick={() => setSheet(false)}>{d ? fill(E.show, { n: num(d.total) }) : E.close}</button></div>
        </div>
        <button type="button" class="rx-btn rx-morebtn" data-more-filters aria-expanded={more} aria-controls="rx-more" onClick={() => setMore(!more)}>{moreActive ? fill(E.moreActive, { n: moreActive }) : E.more}<i class={`rx-chev ${more ? 'is-open' : ''}`} aria-hidden="true" /></button>
        <button type="button" class="rx-btn rx-openbtn" data-open-filters aria-expanded={sheet} aria-controls="rx-filters" onClick={() => setSheet(true)}>{nFilters ? fill(E.filtersActive, { n: nFilters }) : E.filters}</button>
        <button type="button" class="rx-btn rx-btn--quiet rx-resetbtn" data-reset disabled={!dirty} onClick={reset}>{E.reset}</button>
      </form>

      {!!active.length && <ul class="rx-chips" aria-label={E.activeLabel}>{active.map((k) => <li data-chip={k}><span>{chipLabel(k)}</span><button type="button" aria-label={fill(E.removeFilter, { name: chipLabel(k) })} onClick={() => set({ [k]: '' })}><i aria-hidden="true">×</i></button></li>)}</ul>}

      <div class="rx-sum">
        <p class="rx-count" role="status" data-count={d?.total ?? ''}>{d && !bad ? <><b>{d.total === 1 ? E.count1 : fill(E.count, { n: num(d.total) })}</b>{d.total > d.pageSize ? <span> · {fill(E.range, { from: num(from), to: num(to) })}</span> : null}{f.sort ? <span> · {fill(E.sortChip, { name: E.sortOptions[sortValue] ?? E.cols[f.sort] })}</span> : null}</> : ''}</p>
        <p class="rx-tools">
          <DownloadLink class="rx-tool" data-export href={arUrl(`/export.csv${exportQs}`)} title={E.csvTitle}>{E.csv}</DownloadLink>
          <button type="button" class="rx-tool" data-copy-link onClick={copyLink}><span aria-live="polite">{copied ? E.copied : E.copyLink}</span></button>
        </p>
      </div>

      <h2 class="visually-hidden">{E.resultsHeading}</h2>
      {bad ? <p class="hb-note rx-invalid" role="alert" data-invalid>{E.invalid} <button type="button" class="rx-tool" data-clear-invalid onClick={reset}>{E.reset}</button></p> : null}
      <ArState s={bad ? { loading: false, data: {}, error: null } : s} empty={!bad && d && !d.items.length} emptyText={E.empty}>
        {d && <>
          <div class="rx-tablewrap" aria-busy={s.loading}><table class="rx-table ax-table" data-results>
            <caption class="visually-hidden">{E.caption}</caption>
            <thead><tr>
              <th scope="col" aria-sort={aria('name')}><Head k="name" /></th>
              <th scope="col" aria-sort={aria('public_body')}><Head k="public_body" /></th>
              <th scope="col" aria-sort={aria('country')}><Head k="country" /></th>
              <th scope="col" aria-sort={aria('status')}><Head k="status" /></th>
              <th scope="col" aria-sort={aria('policy_area')}><Head k="policy_area" /></th>
              {has('start_date') && <th scope="col" aria-sort={aria('start_date')}><Head k="start_date" /></th>}
              <th scope="col" aria-sort={aria('source')}><Head k="source" /></th>
            </tr></thead>
            <tbody>{d.items.map((r) => (
              <tr data-id={r.id} data-kind={r.kind} data-country={r.country} data-status={r.status ?? ''}>
                <th scope="row">
                  <a class="rx-title" href={systemHref(r.id)} title={r.name} lang={r.language || undefined}>{r.name}</a>
                  <span class="rx-sub"><span class="ax-sub__m">{r.public_body} · {countryName(r.country, r.country_name)}</span>{r.name_en && r.name_en !== r.name && <span class="ax-sub__en" lang="en">{r.name_en}</span>}{r.kind && r.kind !== 'official_register' && <span class="ax-kind" title={kindLabel(meta, r.kind)}>{kindShort(r.kind)}</span>}</span>
                </th>
                <td class="ax-c-body" title={r.public_body}>{r.public_body}</td>
                <td class="ax-c-country"><a href={arCountryHref(r.country)}>{flag(r.country) && <span aria-hidden="true">{flag(r.country)} </span>}{countryName(r.country, r.country_name)}</a></td>
                <td class="rx-c-status"><StatusChip meta={meta} status={r.status} /></td>
                <td class="ax-c-area" title={isBlank(r.policy_area) ? undefined : enumLabel(meta, 'policy_area', r.policy_area)}>{r.policy_area_basis === 'not_checked' ? <span class="ax-blank">{U.common.notChecked}</span> : isBlank(r.policy_area) ? <span class="ax-blank">{U.common.notCoded}</span> : enumLabel(meta, 'policy_area', r.policy_area)}</td>
                {has('start_date') && <td class="rx-c-date" data-th={E.cols.start_date}>{r.start_date ? sourceDate(r.start_date) : ''}</td>}
                <td class="ax-c-source" title={r.source_name}>{r.source_name}</td>
              </tr>
            ))}</tbody>
          </table></div>
          <Pager page={d.page} total={d.total} pageSize={d.pageSize} onPage={page} />
        </>}
      </ArState>
      {d && d.total > 25 && <p class="rx-per"><label><span>{E.perPage}</span><select data-page-size value={f.pageSize || '25'} onChange={(e) => set({ pageSize: e.currentTarget.value === '25' ? '' : e.currentTarget.value })}>{SIZES.map((n) => <option value={n}>{n}</option>)}</select></label></p>}
      <p class="ar-rest ax-note">{E.originalNote}</p>
    </div>
  );
}
