// Record explorer (Laws & regulations; Strategies & policies). A slim filter bar (search and the four most used
// filters, the rest behind "More filters"), a dense table that sorts from its column headers, and the whole view —
// every filter, the sort, the page — in the URL, so a link or the CSV download is exactly what is on screen.
// The server answers every query (/v1/intel/records); on phones the rows are compact cards and the filters a sheet.
import { useRef, useState } from 'preact/hooks';
import { T, HUB, useApi, useMeta, readQuery, writeQuery, useQuerySync, useSheetDialog, qs, useWatch, fill, num, apiUrl, fmtDate, recordHref, countryHref, flagOf, implLabel } from './lib.js';
import { State, Pager, VerifyLegend } from './ui.jsx';
import { L, StatusChip, EvBadge, IN_FORCE_STATUSES, DRAFT_STATUSES, statusGroup } from './records-ui.jsx';
import COUNTRIES from '../../data/hub-countries.json';
import DownloadLink from '../account/DownloadLink.jsx';

const F = T.lists.filters, X = T.explorer, E = L.explorer;
const MAIN = ['country', 'status', 'subtype', 'outcome'];
const MORE = ['in_force_on_or_before', 'region', 'group', 'implementation', 'institution', 'year_adopted', 'year_published', 'year_in_force', 'theme', 'sector', 'ai', 'lang', 'grade'];
const FILTERS = [...MAIN, ...MORE];
const EMPTY = { ...Object.fromEntries(FILTERS.map((k) => [k, ''])), q: '', sort: '', dir: '', pageSize: '', page: 1 };
const KEYS = Object.keys(EMPTY);
// Column sorts: the API's sort name and the direction a first click gives.
const SORTS = { title: 'asc', country: 'asc', in_force: 'desc', adopted: 'desc', verified: 'desc', updated: 'desc' };
const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '');
const sameSet = (a, b) => { const x = String(a).split(',').sort().join(','), y = String(b).split(',').sort().join(','); return x === y; };

const Field = ({ label, children, cls = '', hint }) => <label class={`rx-field ${cls}`} title={hint}><span>{label}</span>{children}</label>;
function Pick({ label, value, onChange, options, any = T.common.all, cls }) {
  return <Field label={label} cls={cls}><select value={value} onChange={(e) => onChange(e.currentTarget.value)}>{any != null && <option value="">{any}</option>}{options.map(([v, l]) => <option value={v}>{l}</option>)}</select></Field>;
}
const Year = ({ label, value, onChange }) => (
  <Field label={label}><input type="number" inputmode="numeric" min="1950" max="2100" step="1" placeholder={X.yearPlaceholder} value={value} onChange={(e) => onChange(/^(19|20)\d{2}$/.test(e.currentTarget.value) ? e.currentTarget.value : '')} /></Field>
);

/** The results table. With `sort`, the column headers are buttons that set the sort (and reverse it on a second click). */
function Results({ s, meta, sort, onSort, onPage, caption }) {
  const d = s.data;
  const dir = sort ? (sort.dir || SORTS[sort.key]) : null;
  const Head = ({ k, children }) => {
    if (!onSort) return children;
    const on = sort?.key === k;
    return <button type="button" class="rx-sortbtn" data-sort={k} aria-pressed={on} title={fill(E.sortBy, { name: children })} onClick={() => onSort(k)}>{children}<i class={`rx-arrow ${on ? `rx-arrow--${dir}` : ''}`} aria-hidden="true" /></button>;
  };
  const aria = (...ks) => (sort && ks.includes(sort.key) ? (dir === 'asc' ? 'ascending' : 'descending') : undefined);
  return (
    <State s={s} empty={d && !d.items.length} emptyText={T.lists.empty}>
      {d && <>
        <div class="rx-tablewrap"><table class="rx-table" data-results>
          <caption class="visually-hidden">{caption}</caption>
          <thead><tr>
            <th scope="col" aria-sort={aria('title', 'country')}><Head k="title">{E.cols.instrument}</Head><span class="rx-thsep" aria-hidden="true"> · </span><Head k="country">{E.cols.jurisdiction}</Head></th>
            <th scope="col">{E.cols.type}</th>
            <th scope="col">{E.cols.status}</th>
            <th scope="col" aria-sort={aria('in_force')}><Head k="in_force">{E.cols.inForce}</Head></th>
            <th scope="col" aria-sort={aria('adopted')}><Head k="adopted">{E.cols.adopted}</Head></th>
            <th scope="col" aria-sort={aria('verified')}><Head k="verified">{E.cols.evidence}</Head></th>
          </tr></thead>
          <tbody>{d.items.map((r) => (
            <tr data-id={r.id} data-status={r.status ?? ''} data-group={statusGroup(r.status)}>
              <th scope="row">
                <a class="rx-title" href={recordHref(r.id)} title={r.title}>{r.title}</a>
                <span class="rx-sub">{r.country ? <a href={countryHref(r.country_slug)}>{flagOf(r.country) && <span aria-hidden="true">{flagOf(r.country)} </span>}{r.country_name}</a> : T.common.international}{r.subnational && <span class="rx-sub__unit" data-subnational> · {r.subnational}</span>}<span class="rx-sub__type"> · {r.type_label}</span></span>
              </th>
              <td class="rx-c-type" title={r.type_label}>{r.type_label}</td>
              <td class="rx-c-status"><StatusChip meta={meta} r={r} /></td>
              <td class="rx-c-date" data-th={E.cols.inForce}>{r.in_force_on && <time datetime={r.in_force_on}>{fmtDate(r.in_force_on)}</time>}</td>
              <td class={`rx-c-date ${r.in_force_on ? 'rx-c-date--second' : ''}`} data-th={E.cols.adopted}>{r.adopted_on && <time datetime={r.adopted_on}>{fmtDate(r.adopted_on)}</time>}</td>
              <td class="rx-c-ev"><EvBadge meta={meta} outcome={r.verification_outcome} label={r.verification_label} at={r.verification_at} /></td>
            </tr>
          ))}</tbody>
        </table></div>
        <Pager page={d.page} total={d.total} pageSize={d.pageSize} onPage={onPage} />
      </>}
    </State>
  );
}

export default function RecordList({ kind, secondary }) {
  const meta = useMeta();
  const { toggle } = useWatch();
  const [f, setF] = useState(EMPTY);
  const [ready, setReady] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [more, setMore] = useState(false);
  const [copied, setCopied] = useState(false);
  const panel = useRef(null);
  // Read from the address on load and on Back/Forward; a change of filter, sort or page adds a history entry.
  useQuerySync(() => {
    const q = readQuery();
    const n = { ...EMPTY, ...Object.fromEntries(KEYS.filter((k) => q[k] != null).map((k) => [k, q[k]])), page: Math.max(1, Number(q.page) || 1) };
    if (!(n.sort in SORTS)) { n.sort = ''; n.dir = ''; }
    if (!['asc', 'desc'].includes(n.dir)) n.dir = '';
    if (n.pageSize !== '50') n.pageSize = '';
    setF(n); setMore((m) => m || MORE.some((k) => n[k])); setReady(true);
  });
  const set = (p) => { const n = { ...f, page: 1, ...p }; setF(n); writeQuery({ ...n, page: n.page > 1 ? n.page : '' }, { push: true }); };
  useSheetDialog(sheet, () => setSheet(false), panel);

  const filters = Object.fromEntries(FILTERS.map((k) => [k, f[k]]));
  // With no sort chosen: most recently in force or adopted first, undated last.
  const s = useApi(ready ? `/records${qs({ ...filters, q: f.q, kind, sort: f.sort || 'recent', dir: f.sort ? f.dir : '', pageSize: f.pageSize, page: f.page > 1 ? f.page : '' })}` : null);
  const insts = useApi(f.country ? `/institutions?country=${f.country}` : null);
  const kinds = kind.split(',');
  const statuses = Object.assign({}, ...kinds.map((k) => meta?.statuses?.[k] ?? {}));
  const subtypes = Object.assign({}, ...kinds.map((k) => meta?.subtypes?.[k] ?? {}));
  const statusNames = (v) => String(v).split(',').map((x) => statuses[x] ?? x.replace(/_/g, ' ')).join(', ');
  const statusOptions = [...(kinds.includes('legal') ? [[IN_FORCE_STATUSES.join(','), E.statusGroups.in_force], [DRAFT_STATUSES.join(','), E.statusGroups.draft]] : []), ...Object.entries(statuses)];
  const statusKnown = statusOptions.find(([v]) => sameSet(v, f.status));
  if (f.status && !statusKnown) statusOptions.push([f.status, statusNames(f.status)]);
  const outcomes = [['verified', X.outcomeVerified], ['unresolved', X.outcomeUnresolved], ...Object.entries(meta?.verificationOutcomes ?? {}).map(([k, v]) => [k, v.label]), ['not_verified', meta?.notVerified?.label ?? T.verify.notVerified]];
  const active = FILTERS.filter((k) => f[k]);
  const moreActive = MORE.filter((k) => f[k]).length;
  const exportQs = qs({ ...filters, q: f.q, kind });
  const chipLabel = (k) => ({ country: COUNTRIES.find((c) => c.code === f.country)?.name, region: f.region, group: meta?.groups?.find((g) => g.code === f.group)?.name, status: statusKnown?.[1] ?? statusNames(f.status), subtype: subtypes[f.subtype],
    institution: insts.data?.items.find((i) => i.id === f.institution)?.name ?? F.institution, year_adopted: `${F.yearAdopted} ${f.year_adopted}`, year_published: `${F.yearPublished} ${f.year_published}`, year_in_force: `${F.yearInForce} ${f.year_in_force}`,
    in_force_on_or_before: fill(E.inForceOnChip, { date: fmtDate(f.in_force_on_or_before) }),
    implementation: `${T.verify.implPrefix}: ${implLabel(meta, f.implementation)}`, outcome: outcomes.find(([c]) => c === f.outcome)?.[1], sector: meta?.sectors?.find((x) => x.code === f.sector)?.name, theme: meta?.themes?.find((x) => x.code === f.theme)?.name,
    ai: T.common.aiRelation[f.ai], lang: meta?.languages?.[f.lang], grade: `${F.grade} ${f.grade}` })[k] ?? f[k];
  const onSort = (k) => { const cur = f.sort === k ? (f.dir || SORTS[k]) : null; set({ sort: k, dir: cur ? (cur === 'asc' ? 'desc' : 'asc') : SORTS[k] }); };
  const sortValue = f.sort ? `${f.sort}:${f.dir || SORTS[f.sort]}` : '';
  const reset = () => set({ ...EMPTY });
  const dirty = active.length > 0 || !!f.q || !!f.sort;
  const d = s.data;
  const from = d ? (d.page - 1) * d.pageSize + 1 : 0, to = d ? Math.min(d.total, d.page * d.pageSize) : 0;
  const copyLink = async () => { try { await navigator.clipboard.writeText(location.href); } catch { /* clipboard blocked */ } setCopied(true); setTimeout(() => setCopied(false), 2000); };
  const nFilters = active.length + (f.q ? 1 : 0);

  return (
    <div class="rx">
      <nav class="hb-tabs" aria-label={X.tabsLabel}>{X.tabs.map(([href, label, k]) => <a href={`${HUB}/${href}/`} aria-current={k === kind ? 'page' : undefined}>{label}</a>)}</nav>

      {/* A "Filters" heading for screen-reader navigation (usability review 1 Dec 2026, fix 24); "Results" follows below. */}
      <h2 class="visually-hidden">{E.filters}</h2>
      <form class="rx-bar" role="search" onSubmit={(e) => { e.preventDefault(); set({ q: String(new FormData(e.currentTarget).get('q') ?? '').trim() }); }}>
        <Field label={E.search} cls="rx-q"><input type="search" name="q" value={f.q} placeholder={E.searchPlaceholder} onChange={(e) => set({ q: e.currentTarget.value.trim() })} /></Field>
        {sheet && <div class="rx-back" onClick={() => setSheet(false)} />}
        <div id="rx-filters" ref={panel} tabindex="-1" class={`rx-filters ${sheet ? 'is-open' : ''}`} role={sheet ? 'dialog' : 'group'} aria-modal={sheet ? 'true' : undefined} aria-label={E.filters}>
          <div class="rx-sheethead"><strong>{E.filters}</strong><button type="button" class="hd-btn hd-btn--line" onClick={() => setSheet(false)}>{T.common.close}</button></div>
          <div class="rx-filters__body">
            <div class="rx-main">
              <Pick label={F.country} value={f.country} onChange={(v) => set({ country: v, institution: '' })} options={COUNTRIES.map((c) => [c.code, c.name])} />
              <Pick label={F.status} value={statusKnown?.[0] ?? f.status} onChange={(v) => set({ status: v })} options={statusOptions} />
              <Pick label={F.type} value={f.subtype} onChange={(v) => set({ subtype: v })} options={Object.entries(subtypes)} />
              <Pick label={F.verification} value={f.outcome} onChange={(v) => set({ outcome: v })} options={outcomes} />
            </div>
            <div id="rx-more" class={`rx-more ${more ? 'is-open' : ''}`}>
              <Field label={E.inForceOn} cls="rx-field--date" hint={E.inForceOnHint}><input type="date" name="in_force_on_or_before" min="1950-01-01" max="2100-12-31" value={isDay(f.in_force_on_or_before) ? f.in_force_on_or_before : ''} aria-describedby="rx-ifo-hint"
                onChange={(e) => { const v = e.currentTarget.value; if (!v || isDay(v)) set({ in_force_on_or_before: v }); }} /></Field>
              <Pick label={F.region} value={f.region} onChange={(v) => set({ region: v })} options={(meta?.regions ?? []).map((r) => [r, r])} />
              <Pick label={F.group} value={f.group} onChange={(v) => set({ group: v })} options={(meta?.groups ?? []).map((g) => [g.code, g.name])} />
              <Pick label={F.implementation} value={f.implementation} onChange={(v) => set({ implementation: v })} options={Object.entries(meta?.implementationStates ?? {}).map(([k, v]) => [k, v.label])} />
              <Pick label={F.institution} value={f.institution} onChange={(v) => set({ institution: v })} options={(insts.data?.items ?? []).map((i) => [i.id, i.name])} any={f.country ? T.common.all : X.institutionHint} />
              <Year label={F.yearAdopted} value={f.year_adopted} onChange={(v) => set({ year_adopted: v })} />
              <Year label={F.yearPublished} value={f.year_published} onChange={(v) => set({ year_published: v })} />
              <Year label={F.yearInForce} value={f.year_in_force} onChange={(v) => set({ year_in_force: v })} />
              <Pick label={F.theme} value={f.theme} onChange={(v) => set({ theme: v })} options={(meta?.themes ?? []).map((x) => [x.code, x.name])} />
              {!!meta?.sectors && <Pick label={F.sector} value={f.sector} onChange={(v) => set({ sector: v })} options={meta.sectors.map((x) => [x.code, x.name])} />}
              <Pick label={F.ai} value={f.ai} onChange={(v) => set({ ai: v })} options={Object.entries(T.common.aiRelation)} />
              <Pick label={F.language} value={f.lang} onChange={(v) => set({ lang: v })} options={Object.entries(meta?.languages ?? {})} />
              <Pick label={F.grade} value={f.grade} onChange={(v) => set({ grade: v })} options={Object.entries(meta?.grades ?? {}).map(([k, g]) => [k, `${k} — ${g.label}`])} />
              <Pick label={E.sort} cls="rx-field--sort" value={sortValue} onChange={(v) => { const [k, dir] = v.split(':'); set({ sort: k ?? '', dir: dir ?? '' }); }} options={Object.entries(E.sortOptions).filter(([v]) => v)} any={E.sortOptions['']} />
              <p class="rx-hint" id="rx-ifo-hint"><strong>{E.inForceOn}:</strong> {E.inForceOnHint}</p>
            </div>
          </div>
          <div class="rx-sheetfoot"><button type="button" class="hd-btn hd-btn--line" onClick={reset}>{E.reset}</button>
            <button type="button" class="hd-btn" onClick={() => setSheet(false)}>{d ? fill(X.show, { n: num(d.total) }) : T.common.apply}</button></div>
        </div>
        <button type="button" class="rx-btn rx-morebtn" data-more-filters aria-expanded={more} aria-controls="rx-more" onClick={() => setMore(!more)}>{moreActive ? fill(E.moreActive, { n: moreActive }) : E.more}<i class={`rx-chev ${more ? 'is-open' : ''}`} aria-hidden="true" /></button>
        <button type="button" class="rx-btn rx-openbtn" data-open-filters aria-expanded={sheet} aria-controls="rx-filters" onClick={() => setSheet(true)}>{nFilters ? fill(E.filtersActive, { n: nFilters }) : E.filters}</button>
        <button type="button" class="rx-btn rx-btn--quiet rx-resetbtn" data-reset disabled={!dirty} onClick={reset}>{E.reset}</button>
      </form>

      {!!active.length && <ul class="rx-chips" aria-label={X.activeLabel}>{active.map((k) => <li data-chip={k}><span>{chipLabel(k)}</span><button type="button" aria-label={fill(X.removeFilter, { name: chipLabel(k) })} onClick={() => set({ [k]: '' })}><i aria-hidden="true">×</i></button></li>)}</ul>}

      <div class="rx-sum">
        <p class="rx-count" role="status" data-count={d?.total ?? ''}>{d ? <><b>{d.total === 1 ? E.count1 : fill(E.count, { n: num(d.total) })}</b>{d.total > d.pageSize ? <span> · {fill(E.range, { from: num(from), to: num(to) })}</span> : null}{f.sort ? <span> · {fill(E.sortChip, { name: E.sortOptions[sortValue] ?? f.sort })}</span> : null}</> : ''}</p>
        <p class="rx-tools">
          <DownloadLink class="rx-tool" data-export href={apiUrl(`/export.csv${exportQs}`)} title={E.csvTitle}>{E.csv}</DownloadLink>
          <button type="button" class="rx-tool" data-copy-link onClick={copyLink}><span aria-live="polite">{copied ? E.copied : E.copyLink}</span></button>
          {(active.length > 0 || f.q) && <button type="button" class="rx-tool" onClick={() => toggle('searches', { id: location.search, label: `${document.title.split(' — ')[0]} · ${nFilters} filter${nFilters > 1 ? 's' : ''}`, href: location.pathname + location.search })}>{E.saveSearch}</button>}
        </p>
      </div>

      <h2 class="visually-hidden">{T.search.records}</h2>
      <Results s={s} meta={meta} caption={X.caption} sort={f.sort ? { key: f.sort, dir: f.dir } : null} onSort={onSort} onPage={(p) => { set({ page: p }); document.querySelector('.rx-sum')?.scrollIntoView({ block: 'start' }); }} />
      {d && d.total > 25 && <p class="rx-per"><label><span>{E.perPage}</span><select data-page-size value={f.pageSize || '25'} onChange={(e) => set({ pageSize: e.currentTarget.value === '50' ? '50' : '' })}><option value="25">25</option><option value="50">50</option></select></label></p>}
      <div class="rx-legend"><VerifyLegend meta={meta} impl /></div>
      {secondary && <Secondary secondary={secondary} meta={meta} f={f} />}
    </div>
  );
}

function Secondary({ secondary, meta, f }) {
  const [page, setPage] = useState(1);
  const s = useApi(`/records${qs({ country: f.country, region: f.region, group: f.group, sector: f.sector, theme: f.theme, outcome: f.outcome, q: f.q, kind: secondary.kind, sort: 'recent', page: page > 1 ? page : '' })}`);
  return (
    <section class="rx-second" aria-labelledby="rl-sec">
      <h2 class="hd-h" id="rl-sec">{secondary.title}</h2>
      <Results s={s} meta={meta} caption={secondary.title} onPage={setPage} />
    </section>
  );
}
