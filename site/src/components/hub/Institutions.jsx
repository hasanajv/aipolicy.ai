// Institutions directory: one compact, sortable table (/v1/intel/institutions). Filter by region, country or name;
// 50 rows per page. The type is shown only when something more specific than "other" is recorded; the role is shown
// only when a published record names one; "linked instruments" counts the published records that name the body.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { T, HUB, useApi, fill, num, countryHref, flagOf, readQuery, writeQuery, useQuerySync } from './lib.js';
import { State, Select, Pager } from './ui.jsx';

const I = T.institutions, C = T.common;
const PAGE = 50;
const COLS = [['name', I.cols.name], ['country', I.cols.country], ['region', I.cols.region], ['role', I.cols.role], ['records', I.cols.records]];
const text = (v) => (v ?? '').toString().toLowerCase();

export default function Institutions() {
  const s = useApi('/institutions');
  const [f, setF] = useState({ region: '', country: '', q: '', sort: 'country', dir: 'asc', page: 1 });
  useQuerySync(() => { const q = readQuery(); setF({ region: '', country: '', q: '', sort: 'country', dir: 'asc', ...q, page: Number(q.page) || 1 }); });
  // A filter, the sort or the page adds a history entry (Back returns to the previous view); typing in the search does not.
  const set = (p) => { const n = { ...f, page: 1, ...p }; setF(n); writeQuery({ ...n, page: n.page > 1 ? n.page : '', sort: n.sort === 'country' && n.dir === 'asc' ? '' : n.sort, dir: n.dir === 'asc' ? '' : n.dir }, { push: !('q' in p) }); };
  const all = s.data?.items ?? [];
  const regions = useMemo(() => [...new Set(all.map((i) => i.region).filter(Boolean))].sort(), [all]);
  const countries = useMemo(() => [...new Map(all.filter((i) => i.country && (!f.region || i.region === f.region)).map((i) => [i.country, i.country_name])).entries()].sort((a, b) => a[1].localeCompare(b[1])), [all, f.region]);
  const rows = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    const hit = all.filter((i) => (!f.region || i.region === f.region) && (!f.country || i.country === f.country) && (!q || text(i.name).includes(q) || text(i.original_name).includes(q) || text(i.country_name).includes(q) || text(i.type_label).includes(q)));
    const val = { name: (i) => text(i.name), country: (i) => text(i.country_name) || 'zzz', region: (i) => text(i.region) || 'zzz', role: (i) => text((i.roles ?? []).join(', ')) || 'zzz', records: (i) => i.records };
    const get = val[f.sort] ?? val.country, sign = f.dir === 'desc' ? -1 : 1;
    return hit.sort((a, b) => { const x = get(a), y = get(b); return (x < y ? -1 : x > y ? 1 : text(a.name).localeCompare(text(b.name)) * sign) * sign; });
  }, [all, f.region, f.country, f.q, f.sort, f.dir]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE)), page = Math.min(f.page, pages);
  const shown = rows.slice((page - 1) * PAGE, page * PAGE);
  const sortBy = (k) => set(f.sort === k ? { dir: f.dir === 'asc' ? 'desc' : 'asc' } : { sort: k, dir: k === 'records' ? 'desc' : 'asc' });
  const linked = all.filter((i) => i.records > 0).length;
  // Role and linked instruments are shown only when at least one body has either: two columns of "not recorded" say nothing.
  const hasLinks = all.some((i) => i.records > 0 || i.roles?.length);
  const cols = COLS.filter(([k]) => hasLinks || (k !== 'role' && k !== 'records'));
  return (
    <section class="hd-panel hb-inst" aria-labelledby="inst-h">
      <h2 class="hd-h" id="inst-h">{I.tableTitle}</h2>
      <State s={s}>{s.data && <>
        <p class="hd-note" data-inst-summary>{fill(hasLinks ? I.summary : I.summaryNoLinks, { n: num(all.length), c: num(new Set(all.map((i) => i.country).filter(Boolean)).size), linked: num(linked) })}</p>
        <div class="hb-xbar" role="group" aria-label={I.filters}>
          <label class="hb-field hb-xbar__q"><span>{I.search}</span><input type="search" value={f.q} onInput={(e) => set({ q: e.currentTarget.value })} /></label>
          <Select label={I.cols.region} value={f.region} onChange={(v) => set({ region: v, country: '' })} options={regions.map((r) => [r, r])} any={T.countries.allRegions} />
          <Select label={I.cols.country} value={f.country} onChange={(v) => set({ country: v })} options={countries} />
          {(f.q || f.region || f.country) && <button type="button" class="hb-btn hb-btn--ghost" onClick={() => set({ q: '', region: '', country: '' })}>{C.reset}</button>}
        </div>
        <p class="hb-count" role="status" data-inst-count={rows.length}>{rows.length === 1 ? C.result1 : fill(C.results, { n: num(rows.length) })}{pages > 1 ? ` · ${fill(I.range, { from: (page - 1) * PAGE + 1, to: Math.min(rows.length, page * PAGE) })}` : ''}</p>
        {rows.length ? <div class="hd-scroll">
          <table class="hd-grid hb-table--stack hb-inst__table" data-links={hasLinks ? '1' : '0'}>
            <caption class="visually-hidden">{I.caption}</caption>
            <thead><tr>{cols.map(([k, l]) => <th scope="col" class={k === 'records' ? 'n' : ''} aria-sort={f.sort === k ? (f.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
              <button type="button" class="hb-sort" onClick={() => sortBy(k)}>{l}<span aria-hidden="true">{f.sort === k ? (f.dir === 'asc' ? ' ↑' : ' ↓') : ''}</span></button></th>)}</tr></thead>
            <tbody>{shown.map((i) => (
              <tr>
                <th scope="row" class="w"><a href={`${HUB}/institution/?id=${i.id}`}>{i.name}</a>{i.original_name && i.original_name !== i.name && <span class="hb-inst__orig" lang="">{i.original_name}</span>}{i.type && i.type !== 'other' && <span class="hb-inst__type">{i.type_label}</span>}</th>
                <td data-th={I.cols.country}>{i.country_slug ? <a href={countryHref(i.country_slug)}>{flagOf(i.country) && <span aria-hidden="true">{flagOf(i.country)} </span>}{i.country_name}</a> : C.international}</td>
                <td data-th={I.cols.region}>{i.region ?? '—'}</td>
                {hasLinks && <td data-th={I.cols.role}>{i.roles?.length ? i.roles.map((r) => r.replace(/_/g, ' ')).join(', ') : <span class="hb-cmp__none">{I.noRole}</span>}</td>}
                {hasLinks && <td data-th={I.cols.records} class="n">{num(i.records)}</td>}
              </tr>))}</tbody>
          </table>
        </div> : <p class="hb-empty" data-empty>{T.lists.empty}</p>}
        <Pager page={page} total={rows.length} pageSize={PAGE} onPage={(p) => { set({ page: p }); document.getElementById('inst-h')?.scrollIntoView(); }} />
        <p class="hb-small hb-muted" style="margin:14px 0 0">{hasLinks ? I.tableNote : I.tableNoteNoLinks}</p>
      </>}</State>
    </section>
  );
}
