// The Incident Map's explorer (/registry/incident-map/cases/): search, a slim filter bar (the four most used
// filters, the rest behind "More filters"), a table that sorts from its column headers or a card view, and the whole
// view — every filter, the sort, the page, the view — in the URL, so a link or the CSV download is exactly what is on
// screen. Modelled on the Hub explorers (hub/RecordList.jsx, hub/register/SystemList.jsx) and sharing their styles
// (.rx-*). The server answers every query (/v1/incidents/cases). Every row carries its legal status as a badge with
// the status group's marker, so an allegation is never listed without being marked as one.
import { useEffect, useRef, useState } from 'preact/hooks';
import '../../styles/hub-records.css';
import { T, groupsOf, groupShort, useIm, useImMeta, readQuery, writeQuery, useQuerySync, orderYears, useSheetDialog, qs, fill, num, imUrl, caseHref, flag, countryName, enumLabel, enumOptions, groupLabel, longDate, Mark, StatusBadge, GradeBadge, ImState } from './lib.jsx';
import DownloadLink from '../account/DownloadLink.jsx';

const E = T.explorer, F = E.f, C = T.common;
const MAIN = ['country', 'status_group', 'sector', 'status'];
const MORE = ['system_type', 'harm', 'grounds', 'grade', 'deployer_type', 'ai', 'year_from', 'year_to'];
const FILTERS = [...MAIN, ...MORE];
const EMPTY = { ...Object.fromEntries(FILTERS.map((k) => [k, ''])), q: '', sort: '', dir: '', pageSize: '', view: '', page: 1 };
const KEYS = Object.keys(EMPTY);
// Sort names are the API's own (docs/INCIDENT-MAP.md): an unknown one is refused with 400.
const SORTS = { title: 'asc', country: 'asc', sector: 'asc', status: 'asc', grade: 'asc', date: 'desc' };
const SIZES = ['25', '50', '100'];

const Field = ({ label, children, cls = '' }) => <label class={`rx-field ${cls}`}><span>{label}</span>{children}</label>;
function Pick({ label, value, onChange, options, any = C.all, cls, name }) {
  return <Field label={label} cls={cls}><select data-f={name} value={value} onChange={(e) => onChange(e.currentTarget.value)}>{any != null && <option value="">{any}</option>}{options.map(([v, l]) => <option value={v}>{l}</option>)}</select></Field>;
}
const Year = ({ label, value, onChange, name }) => (
  <Field label={label}><input data-f={name} type="number" inputmode="numeric" min="1950" max="2100" step="1" placeholder={E.yearPlaceholder} value={value} onChange={(e) => onChange(/^(19|20)\d{2}$/.test(e.currentTarget.value) ? e.currentTarget.value : '')} /></Field>
);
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

export default function CaseList() {
  const meta = useImMeta();
  const [f, setF] = useState(EMPTY);
  const [ready, setReady] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [more, setMore] = useState(false);
  const [copied, setCopied] = useState(false);
  const panel = useRef(null);
  // The view is read from the address on load and again on Back/Forward; every discrete change (a filter, the sort,
  // the page, the view) adds a history entry, so Back returns to the previous view instead of leaving the page.
  const tidy = (n) => { [n.year_from, n.year_to] = orderYears(n.year_from, n.year_to); return n; };
  useQuerySync(() => {
    const q = readQuery();
    const n = tidy({ ...EMPTY, ...Object.fromEntries(KEYS.filter((k) => q[k] != null).map((k) => [k, q[k]])), page: Math.max(1, Number(q.page) || 1) });
    if (!(n.sort in SORTS)) { n.sort = ''; n.dir = ''; }
    if (!['asc', 'desc'].includes(n.dir)) n.dir = '';
    if (!SIZES.includes(n.pageSize) || n.pageSize === '25') n.pageSize = '';
    if (n.view !== 'cards') n.view = '';
    setF(n); setMore((m) => m || MORE.some((k) => n[k])); setReady(true);
  });
  const set = (p, o = { push: true }) => { const n = tidy({ ...f, page: 1, ...p }); setF(n); writeQuery({ ...n, page: n.page > 1 ? n.page : '' }, o); };
  useSheetDialog(sheet, () => setSheet(false), panel);

  const filters = Object.fromEntries(FILTERS.map((k) => [k, f[k]]));
  const s = useIm(ready ? `/cases${qs({ ...filters, q: f.q, sort: f.sort, dir: f.sort ? (f.dir || SORTS[f.sort]) : '', pageSize: f.pageSize, page: f.page > 1 ? f.page : '' })}` : null);
  const dash = useIm('/dashboard');
  const countryList = (dash.data?.by_country ?? []).map((c) => [c.code, countryName(c.code, c.name)]).sort((a, b) => a[1].localeCompare(b[1]));
  const cname = (code, name) => countryName(code, name ?? countryList.find((c) => c[0] === code)?.[1]);
  // A value the Incident Map does not know (a mistyped or outdated link) is never shown as a filter chip.
  const GROUPS = groupsOf(meta);
  const codes = { status_group: GROUPS, sector: 'sector', status: 'legal_status', system_type: 'system_type', harm: 'harm_types', grounds: 'protected_grounds', deployer_type: 'deployer_type', ai: 'ai_involved', grade: ['A', 'B', 'C'] };
  const known = (k) => {
    const vals = String(f[k]).split(',');
    if (k === 'country') return vals.every((c) => /^[A-Z]{2}$/.test(c) && (countryList.some((x) => x[0] === c) || !/^(unknown region|[A-Z]{2})$/i.test(countryName(c))));
    if (k === 'year_from' || k === 'year_to') return /^(19|20)\d{2}$/.test(f[k]);
    const list = Array.isArray(codes[k]) ? codes[k] : enumOptions(meta, codes[k]).map(([c]) => c);
    return vals.every((c) => list.includes(c));
  };
  const invalid = s.error === 400;
  const active = FILTERS.filter((k) => f[k] && known(k));
  const bad = invalid || (FILTERS.some((k) => f[k] && !known(k)) && !!s.data && !s.data.items?.length);
  const each = (v, fn) => String(v).split(',').map(fn).join(', ');
  const moreActive = MORE.filter((k) => f[k]).length;
  const exportQs = qs({ ...filters, q: f.q });
  const chipLabel = (k) => ({
    country: each(f.country, (c) => cname(c)), status_group: each(f.status_group, (c) => groupLabel(meta, c)), sector: each(f.sector, (c) => enumLabel(meta, 'sector', c)), status: each(f.status, (c) => enumLabel(meta, 'legal_status', c)),
    system_type: each(f.system_type, (c) => enumLabel(meta, 'system_type', c)), harm: each(f.harm, (c) => enumLabel(meta, 'harm_types', c)), grounds: `${F.grounds}: ${each(f.grounds, (c) => enumLabel(meta, 'protected_grounds', c))}`,
    grade: fill(E.gradeChip, { v: f.grade }), deployer_type: each(f.deployer_type, (c) => enumLabel(meta, 'deployer_type', c)), ai: each(f.ai, (c) => enumLabel(meta, 'ai_involved', c)),
    year_from: fill(E.yearChipFrom, { y: f.year_from }), year_to: fill(E.yearChipTo, { y: f.year_to }),
  })[k] ?? f[k];
  const onSort = (k) => { const cur = f.sort === k ? (f.dir || SORTS[k]) : null; set({ sort: k, dir: cur ? (cur === 'asc' ? 'desc' : 'asc') : SORTS[k] }); };
  const dir = f.sort ? (f.dir || SORTS[f.sort]) : null;
  const sortValue = f.sort ? `${f.sort}:${dir}` : '';
  const reset = () => set({ ...EMPTY, view: f.view });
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
  const cards = f.view === 'cards';
  const where = (r) => [r.place, cname(r.country, r.country_name)].filter(Boolean).join(', ');

  return (
    <div class="rx ix" data-view={cards ? 'cards' : 'table'}>
      {/* A "Filters" heading for screen-reader navigation (usability review 1 Dec 2026, fix 24); "Results" follows below. */}
      <h2 class="visually-hidden">{E.filters}</h2>
      <form class="rx-bar" role="search" onSubmit={(e) => { e.preventDefault(); set({ q: String(new FormData(e.currentTarget).get('q') ?? '').trim() }); }}>
        <Field label={E.search} cls="rx-q"><input type="search" name="q" value={f.q} placeholder={E.searchPlaceholder} onChange={(e) => set({ q: e.currentTarget.value.trim() })} /></Field>
        {sheet && <div class="rx-back" onClick={() => setSheet(false)} />}
        <div id="rx-filters" ref={panel} tabindex="-1" class={`rx-filters ${sheet ? 'is-open' : ''}`} role={sheet ? 'dialog' : 'group'} aria-modal={sheet ? 'true' : undefined} aria-label={E.filters}>
          <div class="rx-sheethead"><strong>{E.filters}</strong><button type="button" class="hd-btn hd-btn--line" onClick={() => setSheet(false)}>{E.close}</button></div>
          <div class="rx-filters__body">
            <div class="rx-main">
              <Pick name="country" label={F.country} value={f.country} onChange={(v) => set({ country: v })} options={countryList} />
              <Pick name="status_group" label={F.status_group} value={f.status_group} onChange={(v) => set({ status_group: v })} options={GROUPS.map((g) => [g, groupLabel(meta, g)])} />
              <Pick name="sector" label={F.sector} value={f.sector} onChange={(v) => set({ sector: v })} options={enumOptions(meta, 'sector')} />
              <Pick name="status" label={F.status} value={f.status} onChange={(v) => set({ status: v })} options={enumOptions(meta, 'legal_status')} />
            </div>
            <div id="rx-more" class={`rx-more ${more ? 'is-open' : ''}`}>
              <Pick name="system_type" label={F.system_type} value={f.system_type} onChange={(v) => set({ system_type: v })} options={enumOptions(meta, 'system_type')} />
              <Pick name="harm" label={F.harm} value={f.harm} onChange={(v) => set({ harm: v })} options={enumOptions(meta, 'harm_types')} />
              <Pick name="grounds" label={F.grounds} value={f.grounds} onChange={(v) => set({ grounds: v })} options={enumOptions(meta, 'protected_grounds')} />
              <Pick name="grade" label={F.grade} value={f.grade} onChange={(v) => set({ grade: v })} options={['A', 'B', 'C'].map((g) => [g, `${g} — ${T.definitions.gradeShort[g]}`])} />
              <Pick name="deployer_type" label={F.deployer_type} value={f.deployer_type} onChange={(v) => set({ deployer_type: v })} options={enumOptions(meta, 'deployer_type')} />
              <Pick name="ai" label={F.ai} value={f.ai} onChange={(v) => set({ ai: v })} options={enumOptions(meta, 'ai_involved')} />
              <Year name="year_from" label={F.year_from} value={f.year_from} onChange={(v) => set({ year_from: v })} />
              <Year name="year_to" label={F.year_to} value={f.year_to} onChange={(v) => set({ year_to: v })} />
              <Pick label={E.sort} cls="rx-field--sort" value={sortValue} onChange={(v) => { const [k, dr] = v.split(':'); set({ sort: k ?? '', dir: dr ?? '' }); }} options={Object.entries(E.sortOptions)} any={E.sortDefault} />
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
          <span class="ix-view" role="group" aria-label={E.view}>
            <button type="button" data-view-btn="table" aria-pressed={!cards} onClick={() => set({ view: '', page: f.page })}>{E.viewTable}</button>
            <button type="button" data-view-btn="cards" aria-pressed={cards} onClick={() => set({ view: 'cards', page: f.page })}>{E.viewCards}</button>
          </span>
          <DownloadLink class="rx-tool" data-export href={imUrl(`/export.csv${exportQs}`)} title={E.csvTitle}>{E.csv}</DownloadLink>
          <button type="button" class="rx-tool" data-copy-link onClick={copyLink}><span aria-live="polite">{copied ? E.copied : E.copyLink}</span></button>
        </p>
      </div>

      <h2 class="visually-hidden">{E.resultsHeading}</h2>
      {bad ? <p class="hb-note rx-invalid" role="alert" data-invalid>{E.invalid} <button type="button" class="rx-tool" data-clear-invalid onClick={reset}>{E.reset}</button></p> : null}
      <ImState s={bad ? { loading: false, data: {}, error: null } : s} empty={!bad && d && !d.items.length} emptyText={E.empty}>
        {d && <>
          {cards ? (
            <ul class="ix-cards" data-results aria-busy={s.loading}>{d.items.map((r) => (
              <li class={`ix-card ix-card--${r.status_group}`} data-id={r.id} data-group={r.status_group}>
                <p class="ix-card__top"><StatusBadge meta={meta} status={r.legal_status} group={r.status_group} /><GradeBadge grade={r.evidence_grade} /></p>
                <h3 class="ix-card__t"><a href={caseHref(r.id)}>{r.title}</a></h3>
                <p class="ix-card__m">{flag(r.country) && <span aria-hidden="true">{flag(r.country)} </span>}{where(r)}</p>
                <dl class="ix-card__kv">
                  <div><dt>{F.sector}</dt><dd>{enumLabel(meta, 'sector', r.sector)}</dd></div>
                  {r.deployer && <div><dt>{E.deployer}</dt><dd>{r.deployer}</dd></div>}
                  {r.date_key && <div><dt>{E.keyDate}</dt><dd>{longDate(r.date_key)}</dd></div>}
                  {r.people_affected && <div><dt>{E.affected}</dt><dd>{r.people_affected}</dd></div>}
                </dl>
                <p class="ix-card__go" aria-hidden="true">{C.openCase} →</p>
              </li>
            ))}</ul>
          ) : (
            <div class="rx-tablewrap" aria-busy={s.loading}><table class="rx-table ix-table" data-results>
              <caption class="visually-hidden">{E.caption}</caption>
              <thead><tr>
                <th scope="col" aria-sort={aria('title')}><Head k="title" /></th>
                <th scope="col" aria-sort={aria('country')}><Head k="country" /></th>
                <th scope="col" aria-sort={aria('sector')}><Head k="sector" /></th>
                <th scope="col" aria-sort={aria('status')}><Head k="status" /></th>
                <th scope="col" aria-sort={aria('grade')}><Head k="grade" /></th>
                <th scope="col" aria-sort={aria('date')}><Head k="date" /></th>
              </tr></thead>
              <tbody>{d.items.map((r) => (
                <tr data-id={r.id} data-group={r.status_group} data-status={r.legal_status} data-country={r.country}>
                  <th scope="row">
                    <a class="rx-title" href={caseHref(r.id)} title={r.title}>{r.title}</a>
                    <span class="rx-sub"><span class="ix-sub__m">{cname(r.country, r.country_name)} · </span>{r.deployer}</span>
                  </th>
                  <td class="ix-c-country">{flag(r.country) && <span aria-hidden="true">{flag(r.country)} </span>}{cname(r.country, r.country_name)}</td>
                  <td class="ix-c-sector" title={enumLabel(meta, 'sector', r.sector)}>{enumLabel(meta, 'sector', r.sector)}</td>
                  <td class="rx-c-status"><StatusBadge meta={meta} status={r.legal_status} group={r.status_group} /></td>
                  <td class="ix-c-grade"><GradeBadge grade={r.evidence_grade} /></td>
                  <td class="rx-c-date">{r.date_key ? longDate(r.date_key).replace(/^(\d+ \w{3})\w* /, '$1 ') : ''}</td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
          <Pager page={d.page} total={d.total} pageSize={d.pageSize} onPage={page} />
        </>}
      </ImState>
      {d && d.total > 25 && <p class="rx-per"><label><span>{E.perPage}</span><select data-page-size value={f.pageSize || '25'} onChange={(e) => set({ pageSize: e.currentTarget.value === '25' ? '' : e.currentTarget.value })}>{SIZES.map((n) => <option value={n}>{n}</option>)}</select></label></p>}
      <ul class="ix-key" aria-label={T.dash.map.markers}>{GROUPS.map((g) => <li><Mark g={g} size={12} /><b>{groupLabel(meta, g)}</b> <span>{groupShort(meta, g)}</span></li>)}</ul>
      <p class="ar-rest ix-note">{E.note}</p>
    </div>
  );
}
