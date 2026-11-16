// Global developments: a filterable feed of verified events (also exports the timeline used elsewhere).
import { useEffect, useState } from 'preact/hooks';
import { T, useApi, useMeta, fmtDate, recordHref, countryHref, flagOf, readQuery, writeQuery, qs } from './lib.js';
import { State, Pager, Count, Select } from './ui.jsx';
import COUNTRIES from '../../data/hub-countries.json';

const D = T.developments, F = T.lists.filters;

export function Timeline({ items, showCountry = true }) {
  const meta = useMeta();
  return (
    <ol class="hb-timeline">{items.map((d) => (
      <li class={`sig-${d.significance ?? 2}`}>
        <div class="hb-tl__meta">
          <time datetime={d.event_on ?? d.published_on}>{fmtDate(d.event_on ?? d.published_on) || T.common.dateUnknown}</time>
          {showCountry && d.country && <a href={d.slug || d.country_slug ? countryHref(d.slug || d.country_slug) : undefined}>{flagOf(d.country)} {d.country_name ?? d.country}</a>}
          <span>{d.category_label ?? meta?.developmentCategories?.[d.category] ?? d.category?.replace(/_/g, ' ')}</span>
          {d.significance === 3 && <span>{D.significance[2]}</span>}
        </div>
        <p class="hb-tl__head">{d.record_id ? <a href={recordHref(d.record_id)}>{d.headline}</a> : d.headline}</p>
        {d.summary && <p class="hb-tl__sum">{d.summary}</p>}
        <p class="hb-tl__meta" style="margin-top:3px">
          {(d.institution ?? d.institution_name) && <span>{d.institution ?? d.institution_name}</span>}
          {d.status_after && <span>{D.status}: {d.status_after.replace(/_/g, ' ')}</span>}
          {d.source_url && <a href={d.source_url} target="_blank" rel="noopener noreferrer">{T.common.source}{d.grade ? ` (${d.grade})` : ''}<span class="visually-hidden"> (opens in a new tab)</span></a>}
        </p>
      </li>
    ))}</ol>
  );
}

export default function Developments() {
  const meta = useMeta();
  const [f, setF] = useState({ country: '', group: '', category: '', sector: '', since: '', until: '', q: '', page: 1 });
  useEffect(() => { const q = readQuery(); setF((x) => ({ ...x, ...q, page: Number(q.page) || 1 })); }, []);
  const set = (p) => { const n = { ...f, page: 1, ...p }; setF(n); writeQuery({ ...n, page: n.page > 1 ? n.page : '' }); };
  const s = useApi(`/developments${qs(f)}`);
  return (
    <>
      <div class="hb-filters" role="group" aria-label="Filters">
        <Select label={F.country} value={f.country} onChange={(v) => set({ country: v })} options={COUNTRIES.map((c) => [c.code, c.name])} />
        <Select label={F.group} value={f.group} onChange={(v) => set({ group: v })} options={(meta?.groups ?? []).map((g) => [g.code, g.name])} />
        <Select label={F.category} value={f.category} onChange={(v) => set({ category: v })} options={Object.entries(meta?.developmentCategories ?? {})} />
        <Select label={F.sector} value={f.sector} onChange={(v) => set({ sector: v })} options={(meta?.sectors ?? []).map((x) => [x.code, x.name])} />
        <label class="hb-field"><span>{F.since}</span><input type="date" value={f.since} onChange={(e) => set({ since: e.currentTarget.value })} /></label>
        <label class="hb-field"><span>{F.until}</span><input type="date" value={f.until} onChange={(e) => set({ until: e.currentTarget.value })} /></label>
        <label class="hb-field"><span>{F.q}</span><input type="search" value={f.q} onChange={(e) => set({ q: e.currentTarget.value })} /></label>
      </div>
      <State s={s} empty={s.data && !s.data.items.length} emptyText={T.lists.empty}>
        {s.data && <><Count n={s.data.total} /><Timeline items={s.data.items} /><Pager page={s.data.page} total={s.data.total} pageSize={s.data.pageSize} onPage={(p) => { set({ page: p }); scrollTo(0, 0); }} /></>}
      </State>
    </>
  );
}
