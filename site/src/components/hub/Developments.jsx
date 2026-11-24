// Global developments: a filterable feed of verified events (also exports the timeline used elsewhere).
import { useState } from 'preact/hooks';
import { T, useApi, useMeta, fmtDate, recordHref, countryHref, flagOf, readQuery, writeQuery, useQuerySync, qs, fill } from './lib.js';
import { State, Pager, Count, Select, VerifyBadge } from './ui.jsx';
import COUNTRIES from '../../data/hub-countries.json';

const D = T.developments, F = T.lists.filters;

export function Timeline({ items, showCountry = true, verify = false }) {
  const meta = useMeta();
  return (
    <ol class="hb-timeline">{items.map((d) => (
      <li class={`sig-${d.significance ?? 2}`}>
        <div class="hb-tl__meta">
          {d.event_on ? <time datetime={d.event_on}>{fmtDate(d.event_on)}</time> : d.published_on ? <span>{D.recorded} <time datetime={d.published_on}>{fmtDate(d.published_on)}</time> · {D.eventUnknown}</span> : <span>{T.common.dateUnknown}</span>}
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
        {verify && <p class="hb-rec__verify">{d.record_id ? <VerifyBadge meta={meta} outcome={d.record_verification_outcome} at={d.record_verification_at} /> : <VerifyBadge meta={meta} outcome={null} label={D.noRecord} />}</p>}
      </li>
    ))}</ol>
  );
}

export default function Developments() {
  const meta = useMeta();
  const [f, setF] = useState({ country: '', region: '', group: '', category: '', sector: '', since: '', until: '', q: '', all: '', page: 1 });
  useQuerySync(() => { const q = readQuery(); setF({ country: '', region: '', group: '', category: '', sector: '', since: '', until: '', q: '', all: '', ...q, page: Number(q.page) || 1 }); });
  const set = (p) => { const n = { ...f, page: 1, ...p }; setF(n); writeQuery({ ...n, page: n.page > 1 ? n.page : '' }, { push: true }); };
  const { all, ...rest } = f;
  const s = useApi(`/developments${qs({ ...rest, verified: all ? '' : '1' })}`);
  const hidden = s.data ? s.data.totalUnfiltered - s.data.total : 0;
  return (
    <>
      <div class="hb-filters" role="group" aria-label="Filters">
        <Select label={F.country} value={f.country} onChange={(v) => set({ country: v })} options={COUNTRIES.map((c) => [c.code, c.name])} />
        <Select label={F.region} value={f.region} onChange={(v) => set({ region: v })} options={(meta?.regions ?? []).map((r) => [r, r])} />
        <Select label={F.group} value={f.group} onChange={(v) => set({ group: v })} options={(meta?.groups ?? []).map((g) => [g.code, g.name])} />
        <Select label={F.category} value={f.category} onChange={(v) => set({ category: v })} options={Object.entries(meta?.developmentCategories ?? {})} />
        {!!meta?.sectors && <Select label={F.sector} value={f.sector} onChange={(v) => set({ sector: v })} options={meta.sectors.map((x) => [x.code, x.name])} />}
        <label class="hb-field"><span>{F.since}</span><input type="date" value={f.since} onChange={(e) => set({ since: e.currentTarget.value })} /></label>
        <label class="hb-field"><span>{F.until}</span><input type="date" value={f.until} onChange={(e) => set({ until: e.currentTarget.value })} /></label>
        <label class="hb-field"><span>{F.q}</span><input type="search" value={f.q} onChange={(e) => set({ q: e.currentTarget.value })} /></label>
      </div>
      <div class="hb-feedmode" role="group" aria-label={D.modeLabel}>
        <button type="button" class="hb-seg" aria-pressed={!f.all} onClick={() => set({ all: '' })}>{D.modeVerified}</button>
        <button type="button" class="hb-seg" aria-pressed={!!f.all} onClick={() => set({ all: '1' })}>{D.modeAll}</button>
        <p class="hb-small hb-muted">{f.all ? D.modeAllNote : D.modeVerifiedNote}</p>
      </div>
      <State s={s} empty={s.data && !s.data.items.length} emptyText={f.all ? T.lists.empty : `${D.emptyVerified}${hidden > 0 ? ` ${fill(D.hidden, { n: hidden })}` : ''}`}>
        {s.data && <><Count n={s.data.total} />{!f.all && hidden > 0 && <p class="hb-small hb-muted" style="margin:-4px 0 12px">{fill(D.hidden, { n: hidden })}</p>}<Timeline items={s.data.items} verify /><Pager page={s.data.page} total={s.data.total} pageSize={s.data.pageSize} onPage={(p) => { set({ page: p }); scrollTo(0, 0); }} /></>}
      </State>
    </>
  );
}
