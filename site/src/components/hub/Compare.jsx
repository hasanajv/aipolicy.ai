// Compare two to four jurisdictions (/v1/intel/compare). Leads with a strip of counts, then dimension by dimension.
// The default view shows only the dimensions on which the selected jurisdictions differ and folds the rest into one line;
// a differing cell is marked with a rule and heavier type as well as the word "differs" for screen readers, never by
// colour alone. Counts and categories only: no score, no ranking. Below: regions and groups, convergence and trends.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { T, HUB, useApi, useMeta, fill, num, fmtDate, recordHref, countryHref, flagOf, readQuery, writeQuery, patchQuery, qs, themeLabel } from './lib.js';
import { State, Select } from './ui.jsx';
import COUNTRIES from '../../data/hub-countries.json';

const K = T.compare, C = T.common;
const BY = Object.fromEntries(COUNTRIES.map((c) => [c.code, c]));
const NAME = Object.fromEntries(COUNTRIES.map((c) => [c.code, c.name]));
const MAX = 4, MIN = 2;
const METRICS = ['laws_in_force', 'drafts', 'policies', 'institutions', 'verified'];
const LEAD = ['ai_law', 'strategy', 'lead_institutions', 'pipeline', 'themes', 'latest'];
const SKIP = new Set(['ai_law', 'strategy', 'institutions', 'stage', 'enforcement', 'verification']);   // shown in the lead rows or in the strip of counts
const PRESETS = K.presetList.filter(([, codes]) => codes.every((c) => BY[c]));
const Quiet = ({ children }) => <span class="hb-cmp__none">{children}</span>;
const NotRecorded = () => <Quiet>{K.notRecorded}</Quiet>;

/** Type a name, choose from the list. A plain combobox: arrow keys move, Enter chooses, Escape closes. */
function Picker({ taken, disabled, onPick }) {
  const [q, setQ] = useState(''), [open, setOpen] = useState(false), [at, setAt] = useState(0);
  const box = useRef(null);
  const hits = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    const free = COUNTRIES.filter((c) => !taken.includes(c.code));
    return [...free.filter((c) => c.name.toLowerCase().startsWith(s)), ...free.filter((c) => !c.name.toLowerCase().startsWith(s) && (c.name.toLowerCase().includes(s) || c.code.toLowerCase() === s))].slice(0, 8);
  }, [q, taken]);
  const pick = (c) => { onPick(c.code); setQ(''); setOpen(false); setAt(0); };
  const key = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setAt((i) => Math.min(hits.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Enter') { if (open && hits[at]) { e.preventDefault(); pick(hits[at]); } }
    else if (e.key === 'Escape') { setOpen(false); }
  };
  useEffect(() => { const out = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); }; document.addEventListener('pointerdown', out); return () => document.removeEventListener('pointerdown', out); }, []);
  const show = open && q.trim().length > 0;
  return (
    <div class="hb-combo" ref={box}>
      <label class="hb-field" for="cmp-add"><span>{K.addLabel}</span></label>
      <input id="cmp-add" type="text" role="combobox" autocomplete="off" spellcheck={false} aria-autocomplete="list" aria-expanded={show ? 'true' : 'false'} aria-controls="cmp-add-list"
        aria-activedescendant={show && hits[at] ? `cmp-opt-${hits[at].code}` : undefined} aria-describedby="cmp-add-hint" placeholder={K.addPlaceholder} value={q} disabled={disabled}
        onInput={(e) => { setQ(e.currentTarget.value); setOpen(true); setAt(0); }} onFocus={() => setOpen(true)} onKeyDown={key} />
      <ul class="hb-combo__list" id="cmp-add-list" role="listbox" aria-label={K.addLabel} hidden={!show}>
        {hits.map((c, i) => <li id={`cmp-opt-${c.code}`} role="option" aria-selected={i === at ? 'true' : 'false'} class={i === at ? 'is-at' : ''} onPointerDown={(e) => { e.preventDefault(); pick(c); }} onPointerEnter={() => setAt(i)}>{flagOf(c.code) && <span aria-hidden="true">{flagOf(c.code)} </span>}{c.name}</li>)}
        {show && !hits.length && <li class="hb-combo__none" role="option" aria-disabled="true" aria-selected="false">{K.noMatch}</li>}
      </ul>
      <p class="hb-small hb-muted" id="cmp-add-hint" style="margin:6px 0 0">{disabled ? K.full : K.pickerHint}</p>
    </div>
  );
}

// ---------------------------------------------------------------- one cell per dimension: a comparable key and what to show
const dateOf = (r) => (r.stage === 'applies' && r.in_force_on ? fill(K.inForceOn, { date: fmtDate(r.in_force_on) }) : r.adopted_on && r.stage !== 'pre' ? fill(K.adoptedOn, { date: fmtDate(r.adopted_on) }) : r.in_force_on && r.stage === 'ended' ? fill(K.wasInForce, { date: fmtDate(r.in_force_on) }) : '');
const More = ({ total, shown, slug }) => (total > shown ? <p class="hb-cmp__more"><a href={countryHref(slug)}>{fill(K.moreInProfile, { n: total - shown })}</a></p> : null);
const Items = ({ children }) => <ul class="hb-cmp__list">{children}</ul>;

function cell(k, c, meta) {
  const p = c.profile, d = c.dims;
  if (k === 'ai_law' || k === 'strategy') {
    const v = p[k], labels = k === 'ai_law' ? K.lawValue : K.strategyValue;
    return { key: v.value, same: labels[v.value], node: <>
      <strong class={v.records.length ? 'hb-cmp__lead' : 'hb-cmp__none'}>{labels[v.value] ?? v.value}</strong>
      {!!v.records.length && <Items>{v.records.map((r) => <li><a href={recordHref(r.id)}>{r.title}</a><span class="hb-cmp__meta">{[r.status_label, k === 'ai_law' ? dateOf(r) : ''].filter(Boolean).join(' · ')}</span></li>)}</Items>}
      <More total={v.total} shown={v.records.length} slug={c.slug} />
      {k === 'ai_law' && p.eu_member && <p class="hb-cmp__meta">{K.euNote}</p>}
    </> };
  }
  if (k === 'lead_institutions') {
    const v = p.lead_institutions;
    return { key: v.total ? v.items.map((i) => i.id).join() : 'none', same: K.notRecorded, node: v.items.length ? <>
      <Items>{v.items.map((i) => <li><a href={`${HUB}/institution/?id=${i.id}`}>{i.name}</a><span class="hb-cmp__meta">{[i.type_label, i.records ? (i.records === 1 ? K.linked1 : fill(K.linked, { n: i.records })) : ''].filter(Boolean).join(' · ')}</span></li>)}</Items>
      <More total={v.total} shown={v.items.length} slug={c.slug} /></> : <NotRecorded /> };
  }
  if (k === 'pipeline') {
    const v = p.pipeline, parts = ['applies', 'adopted', 'pre', 'ended', 'not_recorded'].filter((g) => v[g] > 0);
    const stage = meta?.stages?.[d.stage?.value]?.label ?? null;
    return { key: `${d.stage?.value}|${parts.map((g) => `${g}${v[g]}`).join()}`, same: stage ?? K.notRecorded, node: v.total || stage ? <>
      {stage && <strong class="hb-cmp__lead">{stage}</strong>}
      {v.total ? <Items>{parts.map((g) => <li><b class="hb-cmp__n">{num(v[g])}</b> {K.pipeline[g]}</li>)}</Items> : <p class="hb-cmp__meta">{K.pipelineNone}</p>}
    </> : <NotRecorded /> };
  }
  if (k === 'latest') {
    const v = p.latest;
    return { key: v ? v.headline : 'none', same: K.notRecorded, node: v ? <>
      <span class="hb-cmp__date">{v.date ? (v.date_is_event ? fmtDate(v.date) : fill(K.recordedOn, { date: fmtDate(v.date) })) : C.dateUnknown}</span>
      {v.record_id ? <a href={recordHref(v.record_id)}>{v.headline}</a> : <span>{v.headline}</span>}</> : <NotRecorded /> };
  }
  const v = d[k] ?? {};
  if (k === 'model') return { key: v.value, same: v.value, node: v.value === 'No verified information' ? <Quiet>{K.noRecords}</Quiet> : <span>{v.value}</span> };
  if (k === 'commitments') return { key: v.items?.length ? v.items.map((x) => `${x.framework}:${x.role}`).join() : 'none', same: K.notRecorded, node: v.items?.length ? <Items>{v.items.map((x) => <li>{x.framework}<span class="hb-cmp__meta">{x.role}</span></li>)}</Items> : <NotRecorded /> };
  if (k === 'sectors') { const list = [...(v.value ?? [])].sort(); return { key: list.join() || 'none', same: K.notRecorded, node: list.length ? <span class="hb-cmp__tags">{list.map((s) => <span class="hb-tag">{meta?.sectors?.find((x) => x.code === s)?.name ?? s.replace(/_/g, ' ')}</span>)}</span> : <NotRecorded /> }; }
  if (k === 'implementation') { const ms = (v.milestones ?? []).reduce((a, m) => a + m.n, 0);
    return { key: `${v.value ?? 0}|${ms}`, same: T.verify.impl.not_assessed, node: v.value || ms ? <span>{[v.value ? fill(K.implSteps, { n: num(v.value) }) : '', ms ? fill(K.implMilestones, { n: num(ms) }) : ''].filter(Boolean).join(' · ')}</span> : <Quiet>{T.verify.impl.not_assessed}</Quiet> }; }
  // Feature flags: yes / no / not recorded, with the records behind a yes or a no.
  const yes = v.value === 'yes', no = v.value === 'no';
  return { key: v.value ?? 'unknown', same: yes ? K.flagYes : no ? K.flagNo : K.notRecorded, node: yes || no ? <>
    <strong class="hb-cmp__lead">{yes ? K.flagYes : K.flagNo}</strong>
    {!!v.records?.length && <Items>{v.records.slice(0, 3).map((r) => <li><a href={recordHref(r.id)}>{r.title}</a></li>)}</Items>}</> : <NotRecorded /> };
}

/** Themes: what every selected jurisdiction covers, and what only one of them covers. */
function themeCells(countries) {
  const sets = countries.map((c) => new Set(c.profile.themes.map((t) => t.code)));
  const label = Object.fromEntries(countries.flatMap((c) => c.profile.themes.map((t) => [t.code, t.label])));
  const all = [...new Set(sets.flatMap((s) => [...s]))].sort((a, b) => label[a].localeCompare(label[b]));
  const shared = all.filter((t) => sets.every((s) => s.has(t)));
  const only = (t) => sets.filter((s) => s.has(t)).length === 1;
  return { label, shared, cells: countries.map((c, i) => {
    const mine = all.filter((t) => sets[i].has(t)), uniq = mine.filter(only), rest = mine.filter((t) => !only(t) && !shared.includes(t));
    return { key: mine.join() || 'none', diff: uniq.length > 0, node: mine.length ? <>
      {!!uniq.length && <p class="hb-cmp__tags"><span class="hb-cmp__k">{K.themesOnly}</span>{uniq.map((t) => <a class="hb-tag hb-tag--only" href={`${HUB}/regulations/?theme=${t}&country=${c.code}`}>{label[t]}</a>)}</p>}
      {!!rest.length && <p class="hb-cmp__tags"><span class="hb-cmp__k">{K.themesSome}</span>{rest.map((t) => <span class="hb-tag">{label[t]}</span>)}</p>}
      {!uniq.length && !rest.length && <Quiet>{K.themesSharedOnly}</Quiet>}
    </> : <NotRecorded /> };
  }) };
}

/** Which cells of a row stand apart: those that differ from the most common value; when there is none, all of them. */
function marks(keys) {
  const n = new Map(); for (const k of keys) n.set(k, (n.get(k) ?? 0) + 1);
  if (n.size <= 1) return keys.map(() => false);
  const top = Math.max(...n.values()), modes = [...n].filter(([, v]) => v === top);
  return keys.map((k) => modes.length > 1 || top === 1 || k !== modes[0][0]);
}

function Strip({ countries, defs }) {
  return (
    <div class="hb-cmp-wrap">
      <table class="hd-grid hb-cmp hb-cmp--nums">
        <caption class="visually-hidden">{K.numbersTitle}</caption>
        <thead><tr><th scope="col">{K.count}</th>{countries.map((c) => <th scope="col" data-cmp-country={c.code}><a href={countryHref(c.slug)}>{flagOf(c.code) && <span aria-hidden="true">{flagOf(c.code)} </span>}{c.name}</a></th>)}</tr></thead>
        <tbody>{METRICS.map((m) => {
          const max = Math.max(1, ...countries.map((c) => c.profile.counts[m]));
          return (
            <tr data-metric={m}><th scope="row"><span title={defs?.[m]}>{K.metrics[m]}</span></th>
              {countries.map((c) => { const n = c.profile.counts[m], of = c.profile.counts.records;
                return <td data-th={c.name}><span class="hb-cmp__num"><b data-n={n}>{num(n)}</b>{m === 'verified' && <small> {fill(K.ofRecords, { n: num(of) })}</small>}</span>
                  <span class="hb-cmp__bar" aria-hidden="true"><i style={`width:${n ? Math.max(2, (n / max) * 100) : 0}%`} /></span></td>; })}
            </tr>
          );
        })}</tbody>
      </table>
    </div>
  );
}

function Dimensions({ data, meta, view, setView }) {
  const cs = data.countries;
  const [showSame, setShowSame] = useState(false);
  const rows = useMemo(() => {
    const th = themeCells(cs);
    const keys = [...LEAD, ...Object.keys(data.dimensions).filter((k) => !SKIP.has(k))];
    return keys.map((k) => {
      const label = K.rows[k] ?? data.dimensions[k], def = data.profile_definitions?.[k] ?? data.definitions?.[k] ?? '';
      if (k === 'themes') { const differs = new Set(th.cells.map((x) => x.key)).size > 1; return { k, label, def, differs, cells: th.cells.map((x) => ({ ...x, diff: differs && x.diff })), shared: th.shared.map((t) => th.label[t]), same: th.shared.length ? th.shared.map((t) => th.label[t]).join(', ') : K.notRecorded }; }
      const cells = cs.map((c) => cell(k, c, meta)), m = marks(cells.map((x) => x.key));
      return { k, label, def, differs: m.some(Boolean), cells: cells.map((x, i) => ({ ...x, diff: m[i] })), same: cells[0]?.same };
    });
  }, [data, meta]);
  const differing = rows.filter((r) => r.differs), same = rows.filter((r) => !r.differs);
  const shown = view === 'all' ? rows : [...differing, ...(showSame ? same : [])];
  return (
    <section class="hd-panel" aria-labelledby="cmp-dims" data-compare data-view={view}>
      <div class="hb-cmp-head">
        <div><h2 class="hd-h" id="cmp-dims">{K.dimsTitle}</h2>
          <p class="hd-note" role="status" data-cmp-summary>{fill(view === 'all' ? K.summaryAll : K.summaryDiff, { d: differing.length, n: rows.length })}</p></div>
        <div class="hb-feedmode" role="group" aria-label={K.viewLabel}>
          <button type="button" class="hb-seg" aria-pressed={view !== 'all'} onClick={() => setView('diff')}>{K.viewDiff}</button>
          <button type="button" class="hb-seg" aria-pressed={view === 'all'} onClick={() => setView('all')}>{K.viewAll}</button>
        </div>
      </div>
      {shown.length ? <div class="hb-cmp-wrap">
        <table class="hd-grid hb-cmp hb-cmp--dims">
          <caption class="visually-hidden">{K.dimsTitle}</caption>
          <thead><tr><th scope="col">{K.dimension}</th>{cs.map((c) => <th scope="col"><a href={countryHref(c.slug)}>{flagOf(c.code) && <span aria-hidden="true">{flagOf(c.code)} </span>}{c.name}</a></th>)}</tr></thead>
          <tbody>{shown.map((r) => (
            <tr data-dim={r.k} data-differs={r.differs ? '1' : '0'} class={r.differs ? '' : 'is-same'}>
              <th scope="row"><span title={r.def}>{r.label}</span>{!r.differs && <span class="hb-cmp__samemark">{K.sameMark}</span>}
                {r.k === 'themes' && !!r.shared?.length && <span class="hb-cmp__shared"><span class="hb-cmp__k">{K.themesShared}</span>{r.shared.join(', ')}</span>}</th>
              {r.cells.map((x, i) => <td data-th={cs[i].name} class={x.diff ? 'is-diff' : ''}>{x.diff && <span class="visually-hidden">{K.differs}: </span>}{x.node}</td>)}
            </tr>))}</tbody>
        </table>
      </div> : <p class="hb-empty" data-empty>{K.allSame}</p>}
      {view !== 'all' && !!same.length && (
        <p class="hb-cmp-fold" data-cmp-fold>
          <span><strong>{same.length === 1 ? K.same1 : fill(K.sameN, { n: same.length })}</strong> {same.map((r) => `${r.label} (${r.same})`).join(' · ')}.</span>{' '}
          <button type="button" class="hb-linkbtn" aria-expanded={showSame ? 'true' : 'false'} onClick={() => setShowSame(!showSame)}>{showSame ? K.hideSame : K.showSame}</button>
        </p>)}
      <p class="hb-small hb-muted hb-cmp-key"><span class="hb-cmp-key__d" aria-hidden="true" /> {K.diffKey} <span class="hb-cmp__none">{K.notRecorded}</span>: {K.notRecordedNote}</p>
      <details class="hb-legendbox"><summary>{K.legend}</summary>
        <dl class="hb-kv" style="margin-top:10px">
          {METRICS.map((m) => <><dt>{K.metrics[m]}</dt><dd>{data.profile_definitions?.[m]}</dd></>)}
          {rows.map((r) => <><dt>{r.label}</dt><dd>{r.def}</dd></>)}
        </dl>
        <p class="hb-small" style="margin:12px 0 0"><a href={`${HUB}/methodology/`}>{C.seeMethodology} →</a></p>
      </details>
    </section>
  );
}

function TrendPanel({ t }) {
  const years = t.years;
  const max = Math.max(1, ...years.map((y) => y.n));
  const W = 260, H = 120, pad = 20, bw = Math.max(6, Math.min(28, (W - pad * 2) / Math.max(1, years.length) - 4));
  return (
    <figure class="hb-trend__fig">
      <figcaption>{t.name}</figcaption>
      <svg viewBox={`0 0 ${W} ${H + 18}`} role="img" aria-label={`${t.name}: ${years.map((y) => `${y.year} ${y.n}`).join(', ')}`}>
        <line x1={pad} x2={W - pad} y1={H} y2={H} stroke="#C9C2B2" stroke-width="1" />
        {years.map((y, i) => { const h = (y.n / max) * (H - 16), x = pad + i * ((W - pad * 2) / years.length) + 2;
          return <g><rect x={x} y={H - h} width={bw} height={h} fill="#008C99"><title>{`${y.year}: ${y.n} records, ${y.countries} countries`}</title></rect>
            {(i === 0 || i === years.length - 1 || years.length <= 6) && <text x={x + bw / 2} y={H + 13} text-anchor="middle" class="hd-axis">{y.year}</text>}</g>; })}
        <text x={pad} y={10} class="hd-axis">{max}</text>
      </svg>
      {!!t.drivers?.length && <p class="hb-small hb-muted" style="margin:6px 0 0">{t.drivers.slice(0, 4).map((d) => `${NAME[d.country] ?? d.country} (${d.n})`).join(' · ')}</p>}
    </figure>
  );
}

export default function Compare() {
  const meta = useMeta();
  const [cs, setCs] = useState(null), [gs, setGs] = useState([]), [view, setViewState] = useState('diff');
  const [pickG, setPickG] = useState('');
  useEffect(() => {
    // More countries in the address than the page compares (or codes it does not know): the address is trimmed to the ones shown.
    const q = readQuery(), given = (q.countries ?? '').split(',').filter(Boolean), kept = [...new Set(given.map((x) => x.toUpperCase()).filter((x) => BY[x]))].slice(0, MAX);
    if (q.countries != null && kept.join(',') !== given.join(',')) patchQuery({ countries: kept.join(',') });
  }, []);
  useEffect(() => { const q = readQuery(); setCs([...new Set((q.countries ?? '').toUpperCase().split(',').filter((x) => BY[x]))].slice(0, MAX)); setGs((q.groups ?? '').split(',').filter(Boolean)); setViewState(q.view === 'all' ? 'all' : 'diff'); }, []);
  const save = (c, g = gs, v = view) => { setCs(c); setGs(g); setViewState(v); writeQuery({ countries: c.join(','), groups: g.join(','), view: v === 'all' ? 'all' : '' }); };
  const list = cs ?? [];
  const s = useApi(list.length >= MIN ? `/compare${qs({ countries: list.join(',') })}` : null);
  const rg = useApi(gs.length ? `/compare${qs({ groups: gs.join(',') })}` : null);
  const conv = useApi('/convergence');
  const tr = useApi('/trends');
  const groupName = (g) => meta?.groups?.find((x) => x.code === g)?.name ?? g;
  const data = s.data?.countries?.every((c) => c.profile) ? s.data : null;
  return (
    <div class="hd hb-cmp-page">
      <section class="hd-panel" aria-labelledby="cmp-pick">
        <h2 class="hd-h" id="cmp-pick">{K.pickerTitle}</h2>
        <ul class="hb-chips" aria-label={K.selected}>{list.map((c) => <li class="hb-chip" data-chip={c}>{flagOf(c) && <span aria-hidden="true">{flagOf(c)}</span>} {NAME[c]}<button type="button" aria-label={fill(K.remove, { name: NAME[c] })} onClick={() => save(list.filter((x) => x !== c))}>×</button></li>)}</ul>
        <div class="hb-cmp-pick">
          <Picker taken={list} disabled={list.length >= MAX} onPick={(code) => save([...list, code].slice(0, MAX))} />
          <div class="hb-cmp-presets"><p class="hb-field" id="cmp-presets"><span>{K.presets}</span></p>
            <ul aria-labelledby="cmp-presets">{PRESETS.map(([label, codes]) => <li><button type="button" class="hb-btn hb-btn--ghost" aria-pressed={codes.join() === list.join() ? 'true' : 'false'} onClick={() => save(codes)}>{label}</button></li>)}</ul></div>
        </div>
      </section>

      {cs !== null && list.length < MIN ? <p class="hb-empty" data-empty role="status">{list.length ? K.needOneMore : K.needTwo}</p> : <State s={s}>{data && <>
        <section class="hd-panel" aria-labelledby="cmp-nums">
          <h2 class="hd-h" id="cmp-nums">{K.numbersTitle}</h2>
          <p class="hd-note">{K.numbersNote}</p>
          <Strip countries={data.countries} defs={data.profile_definitions} />
          <p class="hb-small hb-muted" style="margin:12px 0 0">{K.noRanking}</p>
        </section>
        <Dimensions data={data} meta={meta} view={view} setView={(v) => save(list, gs, v)} />
      </>}</State>}

      <section class="hd-panel" aria-labelledby="cmp-reg">
        <h2 class="hd-h" id="cmp-reg">{K.regionsTitle}</h2>
        <p class="hd-note">{K.regionsNote}</p>
        <ul class="hb-chips">{gs.map((g) => <li class="hb-chip">{groupName(g)}<button type="button" aria-label={fill(K.remove, { name: groupName(g) })} onClick={() => save(list, gs.filter((x) => x !== g))}>×</button></li>)}</ul>
        <div class="hb-cmp-pick">
          <Select label={K.addRegion} value={pickG} onChange={(v) => { if (v && gs.length < 8) save(list, [...gs, v]); setPickG(''); }} options={(meta?.compareRegions ?? []).concat(['oecd', 'g7', 'g20', 'coe', 'asean', 'african_union']).filter((g) => !gs.includes(g) && (!meta || meta.groups?.some((x) => x.code === g))).map((g) => [g, groupName(g)])} any="—" />
        </div>
        {!!gs.length && <State s={rg}>{rg.data?.regions?.length && <>
          <div class="hd-scroll" style="margin-top:14px"><table class="hd-grid"><caption class="visually-hidden">{K.regionsTitle}</caption>
            <thead><tr><th scope="col">{K.dimension}</th>{rg.data.regions.map((g) => <th scope="col" class="n">{g.name}</th>)}</tr></thead>
            <tbody>{[['withInformation', K.withInfo], ['ai_law', T.map.layers.ai_law], ['eu_law', T.map.euApplies], ['strategy', T.map.layers.strategy], ['proposals', T.map.layers.proposals], ['institution', T.map.layers.institution], ['sandbox', T.map.layers.sandbox]].filter(([k]) => rg.data.regions.every((g) => g[k])).map(([k, l]) =>
              <tr><th scope="row">{l}</th>{rg.data.regions.map((g) => <td class="n">{fill(K.share, { n: g[k].n, of: g[k].of })}</td>)}</tr>)}</tbody></table></div>
          <p class="hb-small hb-muted" style="margin:10px 0 0">{K.shareUnit} {rg.data.note}</p>
          <details class="hb-legendbox"><summary>{K.regionDefs}</summary>{rg.data.regions.map((g) => <p class="hb-small"><strong>{g.name}:</strong> {g.definition}</p>)}</details></>}</State>}
      </section>

      <section class="hd-panel" aria-labelledby="cmp-conv">
        <h2 class="hd-h" id="cmp-conv">{K.convergence}</h2>
        <p class="hd-note"><span class="hb-label-ai">{K.convergenceLabel}</span></p>
        <State s={conv}>{conv.data && <>
          <p class="hd-note">{conv.data.method}</p>
          {conv.data.clusters.some((c) => c.shared.length) ? <ul class="hb-cmp-clusters">{conv.data.clusters.filter((c) => c.shared.length).map((c) => <li><strong>{c.members.map((m) => NAME[m] ?? m).join(', ')}</strong><span class="hb-small hb-muted">{K.shared}: {c.shared.map((x) => x.replace(/^theme:/, '').replace(/^f_/, '').replace(/[:_]/g, ' ')).join(', ') || '—'}</span></li>)}</ul> : <p class="hb-empty" data-empty>{K.noClusters}</p>}
        </>}</State>
      </section>

      <section class="hd-panel" aria-labelledby="cmp-tr">
        <h2 class="hd-h" id="cmp-tr">{K.trends}</h2><p class="hd-note">{K.trendsNote}</p>
        <State s={tr} empty={tr.data && !tr.data.themes.length} emptyText={K.noTrends}>{tr.data && <>
          <div class="hb-trend">{tr.data.themes.map((t) => <TrendPanel t={t} />)}</div>
          <details class="hd-table"><summary>{K.table}</summary><div class="hd-scroll"><table class="hd-grid"><caption class="visually-hidden">{K.trends}</caption><thead><tr><th scope="col">{T.lists.filters.theme}</th><th scope="col">{K.year}</th><th scope="col" class="n">{K.records}</th><th scope="col" class="n">{K.countries}</th></tr></thead>
            <tbody>{tr.data.themes.flatMap((t) => t.years.map((y) => <tr><th scope="row">{themeLabel(meta, t.code)}</th><td>{y.year}</td><td class="n">{y.n}</td><td class="n">{y.countries}</td></tr>))}</tbody></table></div></details>
          <p class="hb-small hb-muted" style="margin:10px 0 0">{tr.data.method}</p>
        </>}</State>
      </section>
    </div>
  );
}
