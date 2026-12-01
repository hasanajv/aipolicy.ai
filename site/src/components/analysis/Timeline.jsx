// Timeline (/research/timeline/?j=NL&types=…&from=&to=&q=): the dated events of every database and the observatories
// (GET /v1/analysis/timelines), newest first, grouped by year and month. A column chart of events per year sits above
// the list: one hue (counts, not categories), each column a button that zooms the list to that year; values in a
// tooltip on hover and focus, and in the table view. Filters: jurisdictions (up to four), a group of countries, kinds of
// event, years, words; for an EU member state, the EU's own instruments marked "EU". The address holds the view.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { Figure, DataTable, MethodSheet } from '../ds/Figure.jsx';
import { A, C, FG, fill, num, fmtDate, flagOf, safeHref, NAME, EU_MEMBERS, useAnalysis, useJurisdictions, Status, Provenance, readQuery, writeQuery, codesFrom, Picker, Chips } from './lib.jsx';

const K = A.timeline;
const PAGE = 60;
const GROUP_ORDER = ['law', 'institutions', 'enforcement', 'incidents', 'oversight', 'observatories'];

function Histogram({ years, from, to, onYear, d, types }) {
  const ys = Object.keys(years).map(Number).sort((a, b) => a - b);
  if (!ys.length) return null;
  const first = ys[0], last = ys[ys.length - 1];
  const all = []; for (let y = first; y <= last; y++) all.push(y);
  const tot = (y) => Object.values(years[y] ?? {}).reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...all.map(tot));
  const zoomed = from && from === to ? Number(from) : null;
  return (
    <Figure class="an-fig an-hist" no={fill(FG.no, { n: 1 })} kicker={K.title} title={FG.timeline.title} sub={K.histogram}
      headline={{ value: num(d.total), text: FG.timeline.headlineText }}
      tabs={{ chart: FG.tabs.chart, table: FG.tabs.table, method: FG.tabs.method }}
      chart={<>
        <div class="an-hist__plot" role="group" aria-label={K.histogram}>
          {all.map((y) => {
            const n = tot(y), h = n ? Math.max(3, (n / max) * 100) : 0;
            return <button type="button" class={`an-hist__col${zoomed === y ? ' is-on' : ''}${zoomed && zoomed !== y ? ' is-off' : ''}`} disabled={!n} aria-pressed={zoomed === y ? 'true' : 'false'}
              aria-label={`${y}: ${n === 1 ? K.count1 : fill(K.count, { n: num(n) })}`} data-tip={`${y} · ${num(n)}`} onClick={() => onYear(zoomed === y ? null : y)}>
              <span class="an-hist__bar" style={`height:${h}%`} /></button>;
          })}
        </div>
        <div class="an-hist__axis" aria-hidden="true"><span>{first}</span>{last !== first && <span>{last}</span>}</div>
        {zoomed && <button type="button" class="an-linkbtn" onClick={() => onYear(null)}>{K.allYears}</button>}
      </>}
      table={<DataTable caption={FG.timeline.title} head={[C.year, { label: C.records, n: true }]} rows={all.filter(tot).map((y) => [String(y), num(tot(y))])} />}
      method={<>
        <p class="an-fig__k">{FG.timeline.rules}</p>
        <MethodSheet rows={[...Object.values(types).map((t) => ({ k: t.label, v: t.rule })),
          ...(Object.keys(d.undated ?? {}).length ? [{ k: FG.timeline.undated, v: `${fill(K.undated, { n: num(Object.values(d.undated).reduce((a, b) => a + b, 0)) })} ${Object.entries(d.undated).map(([k, n]) => `${types[k]?.label ?? k}: ${num(n)}`).join(' · ')}` }] : [])]} />
      </>} />
  );
}

export default function Timeline() {
  const [f, setF] = useState(null);
  const [page, setPage] = useState(1), [items, setItems] = useState([]);
  useEffect(() => { const q = readQuery(); setF({ j: codesFrom(q.j), group: q.group ?? '', types: (q.types ?? '').split(',').filter(Boolean), from: q.from ?? '', to: q.to ?? '', q: q.q ?? '', via_eu: q.via_eu === '1' }); }, []);
  const meta = useJurisdictions();
  const set = (patch) => { const n = { ...f, ...patch }; setF(n); setPage(1); writeQuery({ j: n.j, group: n.group, types: n.types, from: n.from, to: n.to, q: n.q, via_eu: n.via_eu ? '1' : '' }); };
  const [words, setWords] = useState('');
  useEffect(() => { if (f) setWords(f.q); }, [f === null]);
  useEffect(() => { if (!f || words === f.q) return; const t = setTimeout(() => set({ q: words }), 350); return () => clearTimeout(t); }, [words]);
  const qs = f ? new URLSearchParams(Object.entries({ j: f.j.join(','), group: f.j.length ? '' : f.group, types: f.types.join(','), from: f.from, to: f.to, q: f.q, via_eu: f.via_eu ? '1' : '', page: String(page), pageSize: String(PAGE) }).filter(([, v]) => v)).toString() : null;
  const s = useAnalysis(qs != null ? `/timelines?${qs}` : null);
  const d = s.data;
  useEffect(() => { if (d) setItems((cur) => (page === 1 ? d.events : [...cur, ...d.events])); }, [d]);
  const types = d?.types ?? {};
  const byGroup = useMemo(() => GROUP_ORDER.map((g) => [g, Object.entries(types).filter(([k, t]) => t.group === g && k !== 'law_adopted_in_force')]).filter(([, l]) => l.length), [d]);
  const euMember = f?.j.some((c) => EU_MEMBERS.includes(c));
  // Year → month headings over the loaded list.
  const blocks = useMemo(() => {
    const out = [];
    for (const e of items) {
      const y = e.date.slice(0, 4), m = e.precision === 'year' ? `${y}` : e.date.slice(0, 7);
      let b = out[out.length - 1];
      if (!b || b.key !== m) { b = { key: m, label: e.precision === 'year' ? `${y} · ${K.yearOnly}` : fmtDate(`${m}`), year: y, items: [] }; out.push(b); }
      b.items.push(e);
    }
    return out;
  }, [items]);
  if (!f) return null;
  const toggleType = (t) => set({ types: f.types.includes(t) ? f.types.filter((x) => x !== t) : [...f.types, t] });
  return (
    <div class="an" data-timeline>
      <section class="an-panel" aria-labelledby="an-tl-f">
        <h2 class="an-h" id="an-tl-f">{K.filters}</h2>
        <Chips codes={f.j} label={C.jurisdictions} onRemove={(c) => set({ j: f.j.filter((x) => x !== c) })} />
        <Picker id="tl" taken={f.j} onPick={(c) => set({ j: [...f.j, c].slice(0, 4), group: '' })} />
        <div class="an-row">
          {!!meta?.groups?.length && <label class="an-field"><span>{C.group}</span>
            <select value={f.group} disabled={f.j.length > 0} onChange={(e) => set({ group: e.currentTarget.value })}><option value="">{C.anyGroup}</option>
              {meta.groups.filter((g) => g.members.length).sort((a, b) => a.name.localeCompare(b.name, 'en')).map((g) => <option value={g.code}>{g.name}</option>)}</select></label>}
          <label class="an-field"><span>{K.from}</span><input type="number" inputMode="numeric" min="1900" max="2100" value={f.from} onChange={(e) => set({ from: e.currentTarget.value })} /></label>
          <label class="an-field"><span>{K.to}</span><input type="number" inputMode="numeric" min="1900" max="2100" value={f.to} onChange={(e) => set({ to: e.currentTarget.value })} /></label>
          <label class="an-field an-field--grow"><span>{K.words}</span><input type="search" value={words} placeholder={K.wordsPlaceholder} onInput={(e) => setWords(e.currentTarget.value)} /></label>
        </div>
        {euMember && <label class="an-check"><input type="checkbox" checked={f.via_eu} onChange={(e) => set({ via_eu: e.currentTarget.checked })} /> {K.viaEu}</label>}
        <fieldset class="an-kinds"><legend class="an-field"><span>{K.kinds}</span></legend>
          <button type="button" class="an-btn an-btn--ghost an-btn--sm" aria-pressed={!f.types.length ? 'true' : 'false'} onClick={() => set({ types: [] })}>{K.allKinds}</button>
          {byGroup.map(([, l]) => l.map(([k, t]) => <button type="button" class="an-btn an-btn--ghost an-btn--sm" aria-pressed={f.types.includes(k) ? 'true' : 'false'} title={t.rule} onClick={() => toggleType(k)}>{t.label}</button>))}
        </fieldset>
      </section>
      <Status s={s}>{d && <>
        <Histogram years={d.years} d={d} types={types} from={f.from} to={f.to} onYear={(y) => set({ from: y ? String(y) : '', to: y ? String(y) : '' })} />
        <p class="an-count" role="status">{d.total === 1 ? K.count1 : fill(K.count, { n: num(d.total) })}</p>
        {!d.total ? <p class="an-empty">{K.none}</p> : <ol class="an-tl">{blocks.map((b) => (
          <li class="an-tl__block"><h3 class="an-tl__h">{b.label}</h3>
            <ul class="an-tl__list">{b.items.map((e) => (
              <li class="an-tl__ev" data-type={e.type}>
                <span class="an-tl__date">{fmtDate(e.date)}</span>
                <span class="an-tl__body">
                  <span class="an-tag">{types[e.type]?.label ?? e.type}</span>{e.via_eu && <span class="an-tag an-tag--eu" title={A.compare.viaEuNote}>{C.viaEu}</span>}
                  <span class="an-tl__j">{e.jurisdictions.map((c) => `${flagOf(c) ? flagOf(c) + ' ' : ''}${NAME[c] ?? c}`).join(', ')}</span>
                  <span class="an-tl__t">{safeHref(e.href) ? <a href={e.href}>{e.title}</a> : e.title}</span>
                  <span class="an-tl__meta">{[e.detail].filter(Boolean).join(' · ')}{safeHref(e.source_url) && <>{e.detail ? ' · ' : ''}<a href={e.source_url} rel="noopener nofollow" target="_blank">{C.source}<span class="visually-hidden"> ({e.title})</span></a></>}</span>
                </span>
              </li>))}</ul></li>))}</ol>}
        {items.length < d.total && <p><button type="button" class="an-btn" onClick={() => setPage(page + 1)} disabled={s.loading}>{K.moreBtn}</button></p>}
        {!!Object.keys(d.undated).length && <p class="an-note">{fill(K.undated, { n: num(Object.values(d.undated).reduce((a, b) => a + b, 0)) })} {Object.entries(d.undated).map(([k, n]) => `${types[k]?.label ?? k}: ${num(n)}`).join(' · ')}</p>}
        <Provenance d={d} />
      </>}</Status>
    </div>
  );
}
