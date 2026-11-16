// Directory-style Intelligence Hub pages: countries index, institutions, implementation tracker, international,
// sectors, calendar, search results and the watchlist. Each default-exported page picks its view by `view`.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { T, HUB, useApi, useMeta, fmtDate, recordHref, countryHref, flagOf, fill, readQuery, qs, useWatch } from './lib.js';
import { State, RecordRow, Select, Ext } from './ui.jsx';
import { ImplementationRows } from './CountryProfile.jsx';
import { Timeline } from './Developments.jsx';
import WorldMap from './WorldMap.jsx';
import COUNTRIES from '../../data/hub-countries.json';

const C = T.common;
const REGIONS = ['Europe', 'Americas', 'Asia', 'Africa', 'Oceania'];

function Countries() {
  const s = useApi('/countries');
  const cov = useApi('/overview');
  const meta = useMeta();
  const [q, setQ] = useState(''), [region, setRegion] = useState(''), [stage, setStage] = useState('');
  const rows = useMemo(() => (s.data?.items ?? []).filter((c) => (!q || c.name.toLowerCase().includes(q.toLowerCase())) && (!region || c.region === region) && (!stage || c.stage === stage)), [s.data, q, region, stage]);
  const stages = meta ? Object.entries(meta.stages).map(([code, v]) => ({ code, label: v.label })) : cov.data?.stages;
  return (
    <>
      <section class="hb-section hb-card"><WorldMap features={s.data?.items} stages={stages} /></section>
      <Watchlist />
      <div class="hb-filters" role="group" aria-label="Filters">
        <label class="hb-field"><span>{T.countries.filter}</span><input type="search" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label>
        <Select label={T.countries.region} value={region} onChange={setRegion} options={REGIONS.map((r) => [r, r])} any={T.countries.allRegions} />
        <Select label={T.countries.stage} value={stage} onChange={setStage} options={(stages ?? []).map((x) => [x.code, x.label])} />
      </div>
      <State s={s}>
        <p class="hb-count" role="status">{fill(C.results, { n: rows.length })}</p>
        <div class="hb-table-wrap"><table class="hb-table">
          <caption class="visually-hidden">{T.countries.title}</caption>
          <thead><tr><th scope="col">{T.record.country}</th><th scope="col">{T.countries.region}</th><th scope="col">{T.countries.stage}</th><th scope="col" class="hb-num">{T.countries.records}</th><th scope="col">{T.countries.updated}</th></tr></thead>
          <tbody>{rows.map((c) => <tr>
            <th scope="row"><a href={countryHref(c.slug)}>{flagOf(c.code) && <span aria-hidden="true">{flagOf(c.code)} </span>}{c.name}</a></th>
            <td>{c.subregion}</td><td>{stages?.find((x) => x.code === c.stage)?.label ?? c.stage}{c.eu_law ? ` · ${T.map.euApplies}` : ''}</td><td class="hb-num">{c.records}</td><td>{c.updated_at ? fmtDate(c.updated_at) : '—'}</td></tr>)}</tbody>
        </table></div>
      </State>
    </>
  );
}

export function Watchlist() {
  const { w, toggle } = useWatch();
  const W = T.watch;
  const n = w.countries.length + w.records.length + w.searches.length;
  return (
    <section class="hb-section hb-card" aria-labelledby="wl-h">
      <h2 class="hb-h3" id="wl-h">{W.title}</h2>
      <p class="hb-small hb-muted" style="margin:0 0 10px">{W.note} {W.alerts}.</p>
      {!n ? <p class="hb-empty">{W.empty}</p> : <div class="hb-grid hb-grid--3">
        {!!w.countries.length && <div><h3 class="hb-small" style="margin:0 0 6px">{W.countries}</h3>{w.countries.map((c) => <span class="hb-chip" style="margin:0 6px 6px 0"><a href={countryHref(c.slug)}>{c.name}</a><button type="button" aria-label={`${W.remove} ${c.name}`} onClick={() => toggle('countries', c)}>×</button></span>)}</div>}
        {!!w.records.length && <div><h3 class="hb-small" style="margin:0 0 6px">{W.records}</h3><ul style="margin:0;padding-left:18px;font-size:13.5px;line-height:1.6">{w.records.map((r) => <li><a href={recordHref(r.id)}>{r.title}</a> <button type="button" class="hb-btn hb-btn--ghost" style="min-height:28px;padding:2px 8px;font-size:12px" aria-label={`${W.remove} ${r.title}`} onClick={() => toggle('records', r)}>×</button></li>)}</ul></div>}
        {!!w.searches.length && <div><h3 class="hb-small" style="margin:0 0 6px">{W.searches}</h3><ul style="margin:0;padding-left:18px;font-size:13.5px;line-height:1.6">{w.searches.map((r) => <li><a href={r.href}>{r.label}</a> <button type="button" class="hb-btn hb-btn--ghost" style="min-height:28px;padding:2px 8px;font-size:12px" aria-label={`${W.remove} ${r.label}`} onClick={() => toggle('searches', r)}>×</button></li>)}</ul></div>}
      </div>}
    </section>
  );
}

function Institutions() {
  const meta = useMeta();
  const [f, setF] = useState({ country: '', type: '', q: '' });
  const s = useApi(`/institutions${qs(f)}`);
  return (
    <>
      <div class="hb-filters" role="group" aria-label="Filters">
        <Select label={T.lists.filters.country} value={f.country} onChange={(v) => setF({ ...f, country: v })} options={COUNTRIES.map((c) => [c.code, c.name])} />
        <Select label={T.institutions.type} value={f.type} onChange={(v) => setF({ ...f, type: v })} options={Object.entries(meta?.institutionTypes ?? {})} />
        <label class="hb-field"><span>{T.lists.filters.q}</span><input type="search" value={f.q} onChange={(e) => setF({ ...f, q: e.currentTarget.value })} /></label>
      </div>
      <State s={s} empty={s.data && !s.data.items.length} emptyText={T.lists.empty}>
        {s.data && <div class="hb-table-wrap"><table class="hb-table"><thead><tr><th scope="col">{T.record.institution}</th><th scope="col">{T.institutions.type}</th><th scope="col">{T.record.country}</th><th scope="col">{T.profile.powers}</th><th scope="col" class="hb-num">{T.institutions.records}</th></tr></thead>
          <tbody>{s.data.items.map((i) => <tr><th scope="row"><a href={`${HUB}/institution/?id=${i.id}`}>{i.name}</a>{i.original_name && <div class="hb-small hb-muted">{i.original_name}</div>}</th><td>{i.type_label}</td>
            <td>{i.country_slug ? <a href={countryHref(i.country_slug)}>{i.country_name}</a> : C.international}</td><td>{C.yesNo[i.supervisory_powers]}</td><td class="hb-num">{i.records}</td></tr>)}</tbody></table></div>}
      </State>
    </>
  );
}

function Institution() {
  const [id, setId] = useState(null);
  useEffect(() => setId(new URLSearchParams(location.search).get('id')), []);
  const s = useApi(id && /^[0-9a-f-]{36}$/.test(id) ? `/institutions/${id}` : null);
  const meta = useMeta();
  if (s.error === 404 || (id !== null && !/^[0-9a-f-]{36}$/.test(id ?? ''))) return <p class="hb-empty">{T.institutions.notFound}</p>;
  const i = s.data?.institution;
  return (
    <State s={s}>
      {i && <>
        <section class="hb-card hb-section">
          <h2 class="hb-h2">{i.name}</h2>{i.original_name && <p class="hb-rec__orig">{i.original_name}</p>}
          <dl class="hb-kv" style="margin-top:12px">
            <dt>{T.institutions.type}</dt><dd>{i.type_label}</dd>
            <dt>{T.record.country}</dt><dd>{i.country_slug ? <a href={countryHref(i.country_slug)}>{i.country_name}</a> : C.international}</dd>
            {i.mandate && <><dt>{T.profile.mandate}</dt><dd>{i.mandate}</dd></>}
            {i.legal_basis && <><dt>{T.institutions.legalBasis}</dt><dd>{i.legal_basis}</dd></>}
            {i.responsibilities && <><dt>{T.record.facts.responsibilities}</dt><dd>{i.responsibilities}</dd></>}
            <dt>{T.profile.powers}</dt><dd>{C.yesNo[i.supervisory_powers]}</dd><dt>{T.profile.enforcementPowers}</dt><dd>{C.yesNo[i.enforcement_powers]}{i.powers_note ? ` — ${i.powers_note}` : ''}</dd>
            {i.established_on && <><dt>{T.institutions.established}</dt><dd>{fmtDate(i.established_on)}</dd></>}
            {i.website && <><dt>{T.profile.website}</dt><dd><Ext href={i.website}>{i.website}</Ext></dd></>}
            <dt>{C.lastVerified}</dt><dd>{fmtDate(i.last_verified_at) || '—'}</dd>
          </dl>
        </section>
        <section class="hb-section"><h2 class="hb-h2">{T.institutions.records}</h2>{s.data.records.length ? <ul class="hb-recs">{s.data.records.map((r) => <RecordRow r={r} meta={meta} />)}</ul> : <p class="hb-empty">{C.noVerified}</p>}</section>
        {!!s.data.evidence.length && <section class="hb-section"><h2 class="hb-h2">{C.sources}</h2><ul style="padding-left:18px;font-size:14px;line-height:1.6">{s.data.evidence.map((e) => <li><Ext href={e.url}>{e.publisher || e.url}</Ext>{e.grade ? ` (${e.grade})` : ''}{e.quote ? <> — <q>{e.quote}</q></> : ''}</li>)}</ul></section>}
      </>}
    </State>
  );
}

function Implementation() {
  const [country, setCountry] = useState('');
  const s = useApi(`/implementation${qs({ country })}`);
  return (
    <>
      <div class="hb-filters"><Select label={T.lists.filters.country} value={country} onChange={setCountry} options={COUNTRIES.map((c) => [c.code, c.name])} /></div>
      <State s={s} empty={s.data && !s.data.items.length} emptyText={T.implementation.empty}>{s.data && <><h2 class="visually-hidden">{T.search.records}</h2><ImplementationRows items={s.data.items} showCountry /></>}</State>
    </>
  );
}

function International() {
  const s = useApi('/international');
  const meta = useMeta();
  const I = T.international;
  const frameworks = useMemo(() => [...new Set((s.data?.commitments ?? []).map((c) => c.framework))], [s.data]);
  return (
    <State s={s}>
      {s.data && <>
        <section class="hb-section"><h2 class="hb-h2">{I.agreements}</h2>{s.data.agreements.length ? <ul class="hb-recs">{s.data.agreements.map((r) => <RecordRow r={r} meta={meta} />)}</ul> : <p class="hb-empty">{I.emptyAgreements}</p>}</section>
        <section class="hb-section"><h2 class="hb-h2">{I.commitments}</h2>
          {frameworks.length ? frameworks.map((fw) => <div class="hb-card" style="margin-bottom:12px"><h3 class="hb-h3">{fw}</h3>
            <div class="hb-table-wrap"><table class="hb-table"><thead><tr><th scope="col">{T.record.country}</th><th scope="col">{T.profile.role}</th><th scope="col">{T.lists.filters.status}</th><th scope="col">{T.profile.signed}</th><th scope="col">{T.profile.ratified}</th><th scope="col">{C.source}</th></tr></thead>
              <tbody>{s.data.commitments.filter((c) => c.framework === fw).map((c) => <tr><th scope="row"><a href={countryHref(c.slug)}>{flagOf(c.country)} {c.country_name}</a></th><td>{c.role}</td><td>{c.status.replace(/_/g, ' ')}</td><td>{fmtDate(c.signed_on) || '—'}</td><td>{fmtDate(c.ratified_on) || '—'}</td><td>{c.source_url ? <Ext href={c.source_url}>{C.source}</Ext> : '—'}</td></tr>)}</tbody></table></div></div>)
            : <p class="hb-empty">{I.emptyCommitments}</p>}
        </section>
        <section class="hb-section"><h2 class="hb-h2">{I.organisations}</h2><div class="hb-grid hb-grid--3">{s.data.organisations.map((g) => <div class="hb-card"><h3 class="hb-h3">{g.name}</h3><p class="hb-small hb-muted" style="margin:0 0 6px">{fill(I.members, { n: g.members })}</p><p class="hb-small" style="margin:0;line-height:1.55">{g.definition}</p>{g.source_url && <p class="hb-small" style="margin:6px 0 0"><Ext href={g.source_url}>{C.source}</Ext></p>}</div>)}</div></section>
      </>}
    </State>
  );
}

function Sectors() {
  const s = useApi('/sectors');
  const S = T.sectors;
  return <State s={s}>{s.data && <div class="hb-grid hb-grid--3">{s.data.items.map((x) => <a class="hb-tile" href={`${HUB}/sector/?code=${x.code}`}><span style="font-weight:700;font-size:15px;color:#161A22">{x.name}</span><span>{fill(S.records, { n: x.records })} · {fill(S.countries, { n: x.countries })} · {fill(S.developments, { n: x.developments })}</span></a>)}</div>}</State>;
}
function Sector() {
  const [code, setCode] = useState(null);
  useEffect(() => setCode(new URLSearchParams(location.search).get('code')), []);
  const s = useApi(code && /^[a-z_]+$/.test(code) ? `/sectors/${code}` : null);
  const meta = useMeta();
  useEffect(() => { if (s.data?.sector) { document.title = `${s.data.sector.name} — aipolicy Intelligence Hub`; const h = document.querySelector('.hb-title'); if (h) h.firstChild.textContent = s.data.sector.name; } }, [s.data]);
  if (s.error === 404) return <p class="hb-empty">{T.sectors.notFound}</p>;
  return (
    <State s={s}>{s.data && <>
      <section class="hb-section"><h2 class="hb-h2">{T.lists.regulations.title} · {T.lists.policies.title}</h2>{s.data.records.length ? <ul class="hb-recs">{s.data.records.map((r) => <RecordRow r={r} meta={meta} />)}</ul> : <p class="hb-empty">{C.noVerified}</p>}</section>
      {!!s.data.controversies.length && <section class="hb-section"><h2 class="hb-h2">{T.sectors.controversies}</h2><ul class="hb-recs">{s.data.controversies.map((r) => <RecordRow r={r} meta={meta} />)}</ul></section>}
      {!!s.data.institutions.length && <section class="hb-section"><h2 class="hb-h2">{T.institutions.title}</h2><ul style="padding-left:18px;line-height:1.7">{s.data.institutions.map((i) => <li><a href={`${HUB}/institution/?id=${i.id}`}>{i.name}</a> ({i.country ?? C.international})</li>)}</ul></section>}
      <section class="hb-section"><h2 class="hb-h2">{T.developments.title}</h2>{s.data.developments.length ? <Timeline items={s.data.developments} /> : <p class="hb-empty">{T.overview.latestEmpty}</p>}</section>
    </>}</State>
  );
}

function Calendar() {
  const K = T.calendar;
  const today = new Date().toISOString().slice(0, 10);
  const [f, setF] = useState({ from: today, to: `${Number(today.slice(0, 4)) + 2}${today.slice(4)}`, country: '' });
  const s = useApi(`/calendar${qs(f)}`);
  const months = useMemo(() => { const m = new Map(); for (const x of s.data?.items ?? []) { const k = x.due_on.slice(0, 7); (m.get(k) ?? m.set(k, []).get(k)).push(x); } return [...m]; }, [s.data]);
  return (
    <>
      <div class="hb-filters" role="group" aria-label="Filters">
        <label class="hb-field"><span>{K.from}</span><input type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.currentTarget.value })} /></label>
        <label class="hb-field"><span>{K.to}</span><input type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.currentTarget.value })} /></label>
        <Select label={T.lists.filters.country} value={f.country} onChange={(v) => setF({ ...f, country: v })} options={COUNTRIES.map((c) => [c.code, c.name])} />
      </div>
      <State s={s} empty={s.data && !s.data.items.length} emptyText={K.empty}>
        {months.map(([m, items]) => <section class="hb-section"><h2 class="hb-h3">{new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</h2>
          <ul class="hb-recs">{items.map((x) => <li class="hb-rec"><div class="hb-rec__top"><time datetime={x.due_on} style="font-weight:700;color:#161A22">{fmtDate(x.due_on)}</time><span class="hb-tag">{K.kinds[x.kind] ?? x.kind}</span>{x.country_name && <a class="hb-rec__country" href={countryHref(x.slug)}>{flagOf(x.country)} {x.country_name}</a>}</div>
            <p class="hb-rec__title" style="font-size:15px">{x.record_id ? <a href={recordHref(x.record_id)}>{x.title}</a> : x.title}</p>{x.record_title && <p class="hb-rec__sum">{x.record_title}</p>}</li>)}</ul></section>)}
      </State>
    </>
  );
}

function Search() {
  const [q, setQ] = useState(null);
  useEffect(() => { const v = readQuery().q ?? ''; setQ(v); const i = document.getElementById('hb-q'); if (i) i.value = v; }, []);
  const s = useApi(q && q.trim().length >= 2 ? `/search${qs({ q })}` : null);
  const meta = useMeta();
  const S = T.search;
  const d = s.data;
  const none = d && !d.records.length && !d.institutions.length && !d.countries.length && !d.developments.length;
  if (q === null) return null;
  if (!q.trim()) return <p class="hb-muted">{S.placeholder}</p>;
  return (
    <State s={s} empty={none} emptyText={S.none}>{d && <>
      {d.semantic && <p class="hb-small hb-muted">{S.semantic}</p>}
      {!!d.countries.length && <section class="hb-section"><h2 class="hb-h3">{S.countries}</h2>{d.countries.map((c) => <a class="hb-tag" href={countryHref(c.slug)}>{flagOf(c.code)} {c.name}</a>)}</section>}
      {!!d.records.length && <section class="hb-section"><h2 class="hb-h3">{S.records}</h2><ul class="hb-recs">{d.records.map((r) => <RecordRow r={{ ...r, country_slug: r.slug }} meta={meta} />)}</ul></section>}
      {!!d.institutions.length && <section class="hb-section"><h2 class="hb-h3">{S.institutions}</h2><ul style="padding-left:18px;line-height:1.7">{d.institutions.map((i) => <li><a href={`${HUB}/institution/?id=${i.id}`}>{i.name}</a> {i.country_name ? `(${i.country_name})` : ''}</li>)}</ul></section>}
      {!!d.developments.length && <section class="hb-section"><h2 class="hb-h3">{S.developments}</h2><Timeline items={d.developments} /></section>}
    </>}</State>
  );
}

const VIEWS = { countries: Countries, institutions: Institutions, institution: Institution, implementation: Implementation, international: International, sectors: Sectors, sector: Sector, calendar: Calendar, search: Search, watchlist: Watchlist };
export default function Directory({ view }) { const V = VIEWS[view]; return V ? <V /> : null; }
