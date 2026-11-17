// Comparative analytics: countries and regions side by side (/compare), convergence (/convergence, labelled analysis),
// and trends (/trends) as small multiples — one hue, one series per panel, with a table alternative.
import { useEffect, useState } from 'preact/hooks';
import { T, useApi, useMeta, useSmall, fill, num, recordHref, countryHref, flagOf, readQuery, writeQuery, qs, themeLabel } from './lib.js';
import { State, Select } from './ui.jsx';
import COUNTRIES from '../../data/hub-countries.json';

const K = T.compare, C = T.common;
const NAME = Object.fromEntries(COUNTRIES.map((c) => [c.code, c.name]));
const FLAG_DIMS = ['f_rights', 'f_transparency', 'f_human_oversight', 'f_risk_based', 'f_public_sector', 'f_sandbox', 'f_penalties'];

function Cell({ k, v, meta }) {
  const recs = (list) => list?.length ? <ul style="margin:4px 0 0;padding-left:16px;font-size:12.5px;line-height:1.5">{list.slice(0, 4).map((r) => <li><a href={recordHref(r.id)}>{r.title}</a></li>)}</ul> : null;
  if (k === 'ai_law' || k === 'strategy') return <><span class={v.value === 'yes' || v.value === 'eu' ? 'hb-cell-yes' : 'hb-cell-none'}>{C.yesNo[v.value] ?? v.value}</span>{recs(v.records)}</>;
  if (FLAG_DIMS.includes(k)) return <><span class={v.value === 'yes' ? 'hb-cell-yes' : 'hb-cell-none'}>{C.yesNo[v.value]}</span>{recs(v.records)}</>;
  if (k === 'verification') return v.of ? <><strong data-cmp-verified>{fill(K.verifiedCell, { x: num(v.value), y: num(v.of) })}</strong>{v.unresolved ? <div class="hb-small">{fill(K.unresolvedCell, { n: v.unresolved })}</div> : null}</> : <span class="hb-cell-none">{T.verify.noRecordsYet}</span>;
  if (k === 'stage') return <>{meta?.stages?.[v.value]?.label ?? v.value}{v.eu ? <div class="hb-small">{T.map.euApplies}</div> : null}</>;
  if (k === 'institutions') return v.items?.length ? <ul style="margin:0;padding-left:16px;font-size:13px">{v.items.map((i) => <li>{i.name} <span class="hb-muted">({meta?.institutionTypes?.[i.type] ?? i.type})</span></li>)}</ul> : <span class="hb-cell-none">{C.yesNo.none_recorded}</span>;
  if (k === 'commitments') return v.items?.length ? <ul style="margin:0;padding-left:16px;font-size:13px">{v.items.map((c) => <li>{c.framework} <span class="hb-muted">({c.role})</span></li>)}</ul> : <span class="hb-cell-none">{C.yesNo.none_recorded}</span>;
  if (k === 'sectors') return v.value?.length ? v.value.map((s) => <span class="hb-tag">{meta?.sectors?.find((x) => x.code === s)?.name ?? s}</span>) : <span class="hb-cell-none">{C.yesNo.none_recorded}</span>;
  if (k === 'implementation') return v.value || v.milestones?.length ? <>{v.value} {T.implementation.updates.toLowerCase()}{v.milestones?.length ? <div class="hb-small">{v.milestones.map((m) => `${m.n} ${T.implementation.status[m.status] ?? m.status}`).join(' · ')}</div> : null}</> : <span class="hb-cell-none">{T.verify.impl.not_assessed}</span>;
  return <>{String(v.value)}</>;
}

// Verification coverage first: it tells the reader how far the rest of the column can be relied on.
const dims = (d) => { const e = Object.entries(d); return [...e.filter(([k]) => k === 'verification'), ...e.filter(([k]) => k !== 'verification')]; };

function TrendPanel({ t }) {
  const years = t.years;
  const max = Math.max(1, ...years.map((y) => y.n));
  const W = 260, H = 120, pad = 20, bw = Math.max(6, Math.min(28, (W - pad * 2) / Math.max(1, years.length) - 4));
  return (
    <figure class="hb-card" style="margin:0">
      <figcaption class="hb-h3" style="font-size:14px">{t.name}</figcaption>
      <svg viewBox={`0 0 ${W} ${H + 18}`} role="img" aria-label={`${t.name}: ${years.map((y) => `${y.year} ${y.n}`).join(', ')}`}>
        <line x1={pad} x2={W - pad} y1={H} y2={H} stroke="#C9C2B2" stroke-width="1" />
        {years.map((y, i) => { const h = (y.n / max) * (H - 16), x = pad + i * ((W - pad * 2) / years.length) + 2;
          return <g><rect x={x} y={H - h} width={bw} height={h} rx="4" fill="#2a78d6"><title>{`${y.year}: ${y.n} records, ${y.countries} countries`}</title></rect>
            {(i === 0 || i === years.length - 1 || years.length <= 6) && <text x={x + bw / 2} y={H + 13} text-anchor="middle" style="font:10px Sora,sans-serif;fill:#4A4F5C">{y.year}</text>}</g>; })}
        <text x={pad} y={10} style="font:10px Sora,sans-serif;fill:#4A4F5C">{max}</text>
      </svg>
      {!!t.drivers?.length && <p class="hb-small hb-muted" style="margin:6px 0 0">{t.drivers.slice(0, 4).map((d) => `${NAME[d.country] ?? d.country} (${d.n})`).join(' · ')}</p>}
    </figure>
  );
}

export default function Compare() {
  const meta = useMeta();
  const small = useSmall();
  const [cs, setCs] = useState([]), [gs, setGs] = useState([]);
  const [pick, setPick] = useState(''), [pickG, setPickG] = useState('');
  useEffect(() => { const q = readQuery(); setCs((q.countries ?? '').split(',').filter((x) => NAME[x])); setGs((q.groups ?? '').split(',').filter(Boolean)); }, []);
  const save = (c, g) => { setCs(c); setGs(g); writeQuery({ countries: c.join(','), groups: g.join(',') }); };
  const s = useApi(cs.length || gs.length ? `/compare${qs({ countries: cs.join(','), groups: gs.join(',') })}` : null);
  const conv = useApi('/convergence');
  const tr = useApi('/trends');
  const groupName = (g) => meta?.groups?.find((x) => x.code === g)?.name ?? g;
  return (
    <>
      <section class="hb-section hb-card" aria-labelledby="cmp-pick">
        <h2 class="hb-h3" id="cmp-pick">{K.countries} · {K.regions}</h2>
        <p class="hb-small hb-muted" style="margin:0 0 10px">{K.pickHint}</p>
        <div class="hb-chips">{cs.map((c) => <span class="hb-chip">{flagOf(c)} {NAME[c]}<button type="button" aria-label={fill(K.remove, { name: NAME[c] })} onClick={() => save(cs.filter((x) => x !== c), gs)}>×</button></span>)}
          {gs.map((g) => <span class="hb-chip">{groupName(g)}<button type="button" aria-label={fill(K.remove, { name: groupName(g) })} onClick={() => save(cs, gs.filter((x) => x !== g))}>×</button></span>)}</div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">
          <Select label={K.addCountry} value={pick} onChange={setPick} options={COUNTRIES.filter((c) => !cs.includes(c.code)).map((c) => [c.code, c.name])} any="—" />
          <button type="button" class="hb-btn" disabled={!pick || cs.length >= 6} onClick={() => { save([...cs, pick], gs); setPick(''); }}>{K.add}</button>
          <Select label={K.addRegion} value={pickG} onChange={setPickG} options={(meta?.compareRegions ?? []).concat(['oecd', 'g7', 'g20', 'coe', 'asean', 'african_union']).filter((g) => !gs.includes(g)).map((g) => [g, groupName(g)])} any="—" />
          <button type="button" class="hb-btn" disabled={!pickG || gs.length >= 8} onClick={() => { save(cs, [...gs, pickG]); setPickG(''); }}>{K.add}</button>
        </div>
      </section>
      {!cs.length && !gs.length ? <p class="hb-empty">{K.pick}</p> : <State s={s}>{s.data && <>
        {!!s.data.countries?.length && <section class="hb-section" data-compare><h2 class="hb-h2">{K.countries}</h2>
          <p class="hb-sub">{K.noRanking}</p>
          {small ? <div class="hb-cmp-stack">{s.data.countries.map((c) => <article class="hb-card" data-cmp-country={c.code}><h3 class="hb-h3"><a href={countryHref(c.slug)}>{flagOf(c.code)} {c.name}</a></h3>
              <dl class="hb-kv">{dims(s.data.dimensions).map(([k, label]) => <><dt>{label}</dt><dd><Cell k={k} v={c.dims[k]} meta={meta} /></dd></>)}</dl></article>)}</div>
            : <div class="hb-table-wrap"><table class="hb-table"><caption class="visually-hidden">{K.title}</caption>
            <thead><tr><th scope="col">{K.dimension}</th>{s.data.countries.map((c) => <th scope="col" data-cmp-country={c.code}><a href={countryHref(c.slug)}>{flagOf(c.code)} {c.name}</a></th>)}</tr></thead>
            <tbody>{dims(s.data.dimensions).map(([k, label]) => <tr><th scope="row">{label}</th>{s.data.countries.map((c) => <td><Cell k={k} v={c.dims[k]} meta={meta} /></td>)}</tr>)}</tbody></table></div>}
          <details class="hb-legendbox" style="margin-top:12px" open={!small}><summary>{K.legend}</summary>
            <dl class="hb-kv" style="margin-top:10px">{dims(s.data.dimensions).map(([k, label]) => <><dt>{label}</dt><dd>{s.data.definitions?.[k] ?? ''}</dd></>)}</dl></details></section>}
        {!!s.data.regions?.length && <section class="hb-section"><h2 class="hb-h2">{K.regions}</h2><p class="hb-sub">{s.data.note}</p>
          <div class="hb-table-wrap"><table class="hb-table"><thead><tr><th scope="col">{K.dimension}</th>{s.data.regions.map((g) => <th scope="col">{g.name}</th>)}</tr></thead>
            <tbody>{[['withInformation', K.withInfo], ['ai_law', T.map.layers.ai_law], ['eu_law', T.map.euApplies], ['strategy', T.map.layers.strategy], ['proposals', T.map.layers.proposals], ['institution', T.map.layers.institution], ['sandbox', T.map.layers.sandbox], ['enforcement', T.map.layers.enforcement]].map(([k, l]) =>
              <tr><th scope="row">{l}</th>{s.data.regions.map((g) => <td>{fill(K.share, { n: g[k].n, of: g[k].of })}</td>)}</tr>)}
              <tr><th scope="row">{K.stageDist}</th>{s.data.regions.map((g) => <td class="hb-small">{g.stages.filter((x) => x.n).map((x) => `${meta?.stages?.[x.stage]?.label ?? x.stage}: ${x.n}`).join(' · ')}</td>)}</tr></tbody></table></div>
          <details style="margin-top:8px"><summary class="hb-small">{C.seeMethodology}</summary>{s.data.regions.map((g) => <p class="hb-small"><strong>{g.name}:</strong> {g.definition}</p>)}</details></section>}
      </>}</State>}

      <section class="hb-section" aria-labelledby="cmp-conv">
        <h2 class="hb-h2" id="cmp-conv">{K.convergence}</h2>
        <p><span class="hb-label-ai">{K.convergenceLabel}</span></p>
        <State s={conv}>{conv.data && <>
          <p class="hb-sub">{conv.data.method}</p>
          {conv.data.clusters.length ? <div class="hb-grid hb-grid--3">{conv.data.clusters.map((c) => <div class="hb-card"><p style="margin:0 0 6px;font-weight:700">{c.members.map((m) => NAME[m] ?? m).join(', ')}</p><p class="hb-small hb-muted" style="margin:0">{K.shared}: {c.shared.map((x) => x.replace(/^theme:/, '').replace(/^f_/, '').replace(/[:_]/g, ' ')).join(', ') || '—'}</p></div>)}</div> : <p class="hb-empty">{K.noClusters}</p>}
        </>}</State>
      </section>

      <section class="hb-section" aria-labelledby="cmp-tr">
        <h2 class="hb-h2" id="cmp-tr">{K.trends}</h2><p class="hb-sub">{K.trendsNote}</p>
        <State s={tr} empty={tr.data && !tr.data.themes.length} emptyText={K.noTrends}>{tr.data && <>
          <div class="hb-trend">{tr.data.themes.map((t) => <TrendPanel t={t} />)}</div>
          <details style="margin-top:10px"><summary class="hb-small">{K.table}</summary><div class="hb-table-wrap"><table class="hb-table"><thead><tr><th scope="col">{T.lists.filters.theme}</th><th scope="col">{K.year}</th><th scope="col" class="hb-num">{K.records}</th><th scope="col" class="hb-num">{K.countries}</th></tr></thead>
            <tbody>{tr.data.themes.flatMap((t) => t.years.map((y) => <tr><td>{themeLabel(meta, t.code)}</td><td>{y.year}</td><td class="hb-num">{y.n}</td><td class="hb-num">{y.countries}</td></tr>))}</tbody></table></div></details>
          <p class="hb-small hb-muted">{tr.data.method}</p>
        </>}</State>
      </section>
    </>
  );
}
