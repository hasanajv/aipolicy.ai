// The AI Incident Map's dashboard (/registry/incident-map/), read live from /v1/incidents. Same family as the two
// Intelligence Hub dashboards (hub/HubDashboard.jsx, hub/register/RegisterDashboard.jsx): a status line, a standing
// note, headline tiles, then the map and the timeline as the centrepiece, direct-labelled bars and plain tables.
//
// One filter bar (status group, sector, type of harm, years) sits above the map and drives the map, the timeline and
// every chart below it. Without a filter the charts show the API's own aggregates (/dashboard). With a filter they
// are counted here from the published cases (/cases), so the figures on screen always describe the cases on the map.
// Counts only: nothing on this page scores or ranks a country or an organisation.
import { useEffect, useMemo, useState } from 'preact/hooks';
import '../../styles/hub-records.css';
import { T, IM, groupsOf, yearRow, groupFill, INK, TEAL, useIm, useImMeta, useAllCases, fill, num, pct, pctText, longDate, yearOf, imUrl, caseHref, casesHref, flag, countryName, enumLabel, enumOptions, groupOf, groupLabel, money, readQuery, writeQuery, orderYears, contactHref, plural, Mark, StatusBadge, GradeBadge, ImState } from './lib.jsx';
import IncidentMap from './IncidentMap.jsx';
import DbSummary from '../dbviz/Summary.jsx';
import { Panel, Heat, StackRows } from '../dbviz/Charts.jsx';
import { W as DV } from '../dbviz/lib.js';
import DownloadLink from '../account/DownloadLink.jsx';
import AU from '../../content/account/ui.json';
import LicenceText, { citationParts } from '../LicenceText.jsx';
import { brandify } from '../Brand.jsx';

const D = T.dash, F = D.filters, C = T.common;
const EMPTY = { group: '', sector: '', harm: '', from: '', to: '' };

function Kpi({ value, label, sub, href, g, tag, k }) {
  const Tag = href ? 'a' : 'div';
  return (
    <Tag class={`hd-kpi${g ? ' im-kpi--group' : ''}`} href={href} data-kpi={g ?? k ?? ''} data-value={value ?? ''}>
      <span class="hd-kpi__n">{value != null ? num(value) : '–'}{tag && <span class="im-kpi__tag" data-kpi-filtered>{tag}</span>}</span>
      <span class="hd-kpi__l">{g && <Mark g={g} size={12} />}{label}</span>
      <span class="hd-kpi__s">{sub}</span>
    </Tag>
  );
}

/** Horizontal bars, value at the end of each bar; the label is always text and links to the explorer. */
function Bars({ items, color = TEAL, of }) {
  const top = Math.max(1, ...items.map((x) => x.n));
  if (!items.length) return <p class="hb-empty" data-empty>{F.none}</p>;
  return (
    <ul class={`hd-bars im-bars${of ? ' ar-bars--pct' : ''}`}>
      {items.map((x) => (
        <li data-code={x.code} data-group={x.group}>
          <span class="hd-bars__l">{x.mark}{x.href ? <a href={x.href}>{x.label}</a> : x.label}</span>
          <span class="hd-bars__t"><i style={`width:${Math.max(1.5, (x.n / top) * 100)}%;background:${x.color ?? color}`} /></span>
          <span class="hd-bars__v">{num(x.n)}{of ? <small> {pctText(x.n, of)}%</small> : null}</span>
        </li>
      ))}
    </ul>
  );
}
const tally = (rows, get) => { const m = new Map(); for (const r of rows) for (const c of [].concat(get(r) ?? [])) if (c != null && c !== '') m.set(c, (m.get(c) ?? 0) + 1); return [...m].map(([code, n]) => ({ code, n })); };
const ordered = (rows) => [...rows].sort((a, b) => (a.code === 'other') - (b.code === 'other') || b.n - a.n);

/** Columns per year, stacked by status group; each column is a button that filters the page to that year. */
export function YearStrip({ rows, from, to, onPick, meta }) {
  // On narrow screens a column is about 18 px wide: too small to tap. The columns are then drawn as a chart only and
  // the year is chosen from a select under it.
  const [narrow, setNarrow] = useState(false);
  const GROUPS = groupsOf(meta);
  useEffect(() => { const m = matchMedia('(max-width: 860px)'); const up = () => setNarrow(m.matches); up(); m.addEventListener('change', up); return () => m.removeEventListener('change', up); }, []);
  const NOW = new Date().getUTCFullYear(), FIRST = NOW - 15;
  const by = new Map(rows.map((r) => [Number(r.year), r]));
  const early = rows.filter((r) => Number(r.year) < FIRST);
  const sum = (list) => Object.fromEntries(['n', ...GROUPS].map((k) => [k, list.reduce((s, r) => s + (r[k] ?? 0), 0)]));
  const cols = [];
  if (early.length) cols.push({ key: 'early', label: fill(D.timeline.earlier, { year: FIRST }), short: `<${String(FIRST).slice(2)}`, from: '', to: String(FIRST - 1), ...sum(early) });
  for (let y = FIRST; y <= NOW; y++) cols.push({ key: y, label: String(y), short: `’${String(y).slice(2)}`, from: String(y), to: String(y), ...sum(by.has(y) ? [by.get(y)] : []) });
  const max = Math.max(4, ...cols.map((c) => c.n));
  const step = [1, 2, 5, 10, 20, 25, 50, 100].find((s) => max / s <= 4) ?? 200, top = Math.ceil(max / step) * step;
  const ticks = []; for (let v = step; v <= top; v += step) ticks.push(v);
  const total = rows.reduce((s, r) => s + (r.n ?? 0), 0), recentFrom = NOW - 4, recent = rows.filter((r) => Number(r.year) >= recentFrom).reduce((s, r) => s + (r.n ?? 0), 0);
  const active = (c) => (from || to) && (c.key === 'early' ? !from && to === c.to : (!from || Number(from) <= c.key) && (!to || Number(to) >= c.key));
  const single = (c) => from === c.from && to === c.to;
  return (
    <figure class="hd-fig im-years" data-year-strip>
      <ul class="hd-legend im-years__key">{GROUPS.map((g) => <li><i class={`im-seg im-seg--${g}`} aria-hidden="true" /><Mark g={g} size={11} />{groupLabel(meta, g)}</li>)}</ul>
      <div class="im-years__plot" role="group" aria-label={D.timeline.label}>
        <div class="im-years__grid" aria-hidden="true">{ticks.map((v) => <span style={`bottom:${(v / top) * 100}%`}><b>{v}</b></span>)}</div>
        {cols.map((c) => {
          const cls = `im-year ${active(c) ? 'is-on' : ''} ${(from || to) && !active(c) ? 'is-off' : ''}`;
          const inner = <>
            <span class="im-year__col">
              <span class="im-year__n">{c.n || ''}</span>
              <span class="im-year__bar" style={`height:${(c.n / top) * 100}%`}>
                {[...GROUPS].reverse().map((g) => (c[g] ? <i class={`im-seg im-seg--${g}`} style={`flex:${c[g]} 0 0`} /> : null))}
              </span>
            </span>
            <span class="im-year__l"><span class="im-year__full">{c.key === 'early' ? c.short : c.label}</span><span class="im-year__short">{c.short}</span></span>
          </>;
          return narrow
            ? <div class={`${cls} im-year--static`} data-year={c.key} data-n={c.n} title={`${c.label}: ${plural(c.n)}`}>{inner}<span class="visually-hidden">{`${c.label}: ${plural(c.n)}`}</span></div>
            : <button type="button" class={cls} data-year={c.key} data-n={c.n} aria-pressed={!!active(c)} disabled={!c.n && !active(c)}
              aria-label={c.n === 1 ? fill(D.timeline.yearBtn1, { year: c.label }) : fill(D.timeline.yearBtn, { year: c.label, n: c.n })} title={`${c.label}: ${plural(c.n)}`}
              onClick={() => (single(c) ? onPick('', '') : onPick(c.from, c.to))}>{inner}</button>;
        })}
      </div>
      {narrow && <p class="im-years__pick" data-no-print><label class="rx-field"><span>{D.timeline.pick}</span>
        <select data-year-pick value={String(cols.find((c) => (from || to) && single(c))?.key ?? '')} onChange={(e) => { const c = cols.find((x) => String(x.key) === e.currentTarget.value); if (c) onPick(c.from, c.to); else onPick('', ''); }}>
          <option value="">{D.timeline.pickAll}</option>
          {cols.filter((c) => c.n || single(c)).map((c) => <option value={String(c.key)}>{`${c.label} (${num(c.n)})`}</option>)}
        </select></label></p>}
      <figcaption>
        {total > 0 && <p class="hd-insight">{fill(D.timeline.insight, { n: num(recent), total: num(total), from: recentFrom })}</p>}
        <p class="hb-small hb-muted" style="margin:0">{fill(D.timeline.toDate, { year: NOW })}</p>
        <details class="hd-table"><summary>{C.table}</summary>
          <div class="hd-scroll"><table><thead><tr><th>{D.timeline.year}</th>{GROUPS.map((g) => <th>{groupLabel(meta, g)}</th>)}<th>{D.timeline.total}</th></tr></thead>
            <tbody>{cols.filter((c) => c.n).map((c) => <tr><th scope="row">{c.label}</th>{GROUPS.map((g) => <td>{num(c[g])}</td>)}<td>{num(c.n)}</td></tr>)}</tbody></table></div>
        </details>
      </figcaption>
    </figure>
  );
}

export default function IncidentDashboard({ app = false }) {
  const [f, setF] = useState(EMPTY);
  const meta = useImMeta();
  const GROUPS = groupsOf(meta);
  // A value the page does not know (a mistyped link) is dropped rather than shown as a filter that matches nothing;
  // a "from" year later than the "to" year is put in order.
  const clean = (n) => {
    const year = (v) => (/^(19|20)\d{2}$/.test(v) ? v : '');
    const [from, to] = orderYears(year(n.from), year(n.to));
    return { group: GROUPS.includes(n.group) ? n.group : '', sector: enumOptions(meta, 'sector').some(([c]) => c === n.sector) ? n.sector : '', harm: enumOptions(meta, 'harm_types').some(([c]) => c === n.harm) ? n.harm : '', from, to };
  };
  useEffect(() => { const q = readQuery(); const n = clean({ ...EMPTY, ...Object.fromEntries(Object.keys(EMPTY).filter((k) => q[k]).map((k) => [k, q[k]])) }); setF(n); writeQuery(n); }, [meta]);
  const set = (p) => { const n = clean({ ...f, ...p }); setF(n); writeQuery(n); };
  const s = useIm('/dashboard'), map = useIm('/map'), tl = useIm('/timeline'), all = useAllCases();
  const d = s.data, t = d?.totals;
  const filtered = Object.values(f).some(Boolean);
  const grp = (c) => groupOf(meta, c.legal_status, c.status_group);

  const cases = useMemo(() => {
    if (!all.data) return null;
    return all.data.filter((c) => {
      const y = yearOf(c.date_key);
      return (!f.group || grp(c) === f.group) && (!f.sector || c.sector === f.sector) && (!f.harm || (c.harm_types ?? []).includes(f.harm)) && (!f.from || (y != null && y >= Number(f.from))) && (!f.to || (y != null && y <= Number(f.to)));
    });
  }, [all.data, f, meta]);
  const ids = useMemo(() => (cases ? new Set(cases.map((c) => c.id)) : null), [cases]);
  const N = filtered ? cases?.length ?? 0 : t?.cases ?? cases?.length ?? 0;
  const ALL = t?.cases ?? all.data?.length ?? 0;

  // The map: countries counted from the cases shown, markers kept when their case is shown.
  const names = useMemo(() => new Map([...(d?.by_country ?? []), ...(map.data?.countries ?? [])].map((c) => [c.code, c.name])), [d, map.data]);
  const countries = useMemo(() => {
    if (!filtered || !cases) return (map.data?.countries ?? d?.by_country ?? null);
    return tally(cases, (c) => c.country).map((r) => ({ ...r, name: names.get(r.code) ?? cases.find((c) => c.country === r.code)?.country_name }));
  }, [filtered, cases, map.data, d, names]);
  const points = useMemo(() => (map.data?.points ?? []).filter((p) => !ids || !filtered || ids.has(p.id)), [map.data, ids, filtered]);

  // Charts: the API's aggregates when nothing is filtered, otherwise counted from the cases shown. A field the case
  // list does not carry cannot be narrowed: its chart then keeps all cases and says so.
  const breakdown = (apiRows, get, field) => {
    if (!filtered) return { rows: apiRows ?? (cases ? tally(cases, get) : []), narrowed: true };
    if (cases && (!cases.length || cases.some((c) => get(c) != null))) return { rows: tally(cases, get), narrowed: true };
    return { rows: apiRows ?? [], narrowed: false, field };
  };
  const B = {
    sector: breakdown(d?.by_sector, (c) => c.sector),
    system: breakdown(d?.by_system_type, (c) => c.system_type),
    harm: breakdown(d?.by_harm, (c) => c.harm_types),
    status: breakdown(d?.by_status, (c) => c.legal_status),
    grounds: breakdown(d?.by_grounds, (c) => c.protected_grounds),
    deployer: breakdown(d?.by_deployer_type, (c) => c.deployer_type),
    grade: breakdown(d?.by_grade ?? d?.by_evidence_grade, (c) => c.evidence_grade),
  };
  // The year strip keeps every year of the other filters in view, so a selected year can be changed in one click.
  const stripYears = useMemo(() => {
    if (!filtered || !all.data) return d?.by_year ?? [];
    const m = new Map();
    for (const c of all.data) {
      if ((f.group && grp(c) !== f.group) || (f.sector && c.sector !== f.sector) || (f.harm && !(c.harm_types ?? []).includes(f.harm))) continue;
      const y = yearOf(c.date_key); if (y == null) continue;
      const r = m.get(y) ?? yearRow(meta, y); r.n += 1; r[grp(c)] = (r[grp(c)] ?? 0) + 1; m.set(y, r);
    }
    return [...m.values()];
  }, [filtered, all.data, f.group, f.sector, f.harm, d, meta]);
  const yearOptions = useMemo(() => { const ys = (d?.by_year ?? []).map((r) => Number(r.year)).filter(Boolean); if (!ys.length) return []; const out = []; for (let y = Math.max(...ys, new Date().getUTCFullYear()); y >= Math.min(...ys); y--) out.push([String(y), String(y)]); return out; }, [d]);

  const title = new Map((all.data ?? []).map((c) => [c.id, c]));
  const events = useMemo(() => [...(tl.data?.items ?? [])].filter((e) => e.date && (!filtered || !ids || ids.has(e.id))).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 4), [tl.data, ids, filtered]);
  const sanctions = (d?.sanctions?.largest ?? []).filter((x) => !filtered || !ids || ids.has(x.id));
  const latest = d?.latest ?? [];
  const bars = (b, field, param, extra = {}) => ordered(b.rows.filter((r) => r.n > 0 && r.code !== 'none_stated')).map((r) => ({ code: r.code, label: enumLabel(meta, field, r.code), n: r.n, href: casesHref({ [param]: r.code, ...(b.narrowed ? exFilters : {}) }), ...extra }));
  const exFilters = { status_group: f.group, sector: f.sector, harm: f.harm, year_from: f.from, year_to: f.to };
  const Unnarrowed = ({ b }) => (filtered && !b.narrowed ? <p class="ar-rest" data-unnarrowed>{D.unfiltered}</p> : null);
  const noneStated = B.grounds.rows.find((r) => r.code === 'none_stated')?.n ?? 0;
  const chips = [f.group && ['group', groupLabel(meta, f.group)], f.sector && ['sector', enumLabel(meta, 'sector', f.sector)], f.harm && ['harm', enumLabel(meta, 'harm_types', f.harm)], (f.from || f.to) && ['years', f.from && f.to ? (f.from === f.to ? f.from : `${f.from}–${f.to}`) : f.from ? fill(T.explorer.yearChipFrom, { y: f.from }) : fill(T.explorer.yearChipTo, { y: f.to })]].filter(Boolean);
  const clear = (k) => set(k === 'years' ? { from: '', to: '' } : { [k]: '' });
  // The headline tiles follow the filters: counted from the cases shown, marked as filtered, with a way back.
  const narrow = filtered && !!cases;
  const K = narrow ? { cases: cases.length, countries: new Set(cases.map((c) => c.country).filter(Boolean)).size, ...Object.fromEntries(GROUPS.map((g) => [g, cases.filter((c) => grp(c) === g).length])) } : { cases: t?.cases, countries: t?.countries, ...Object.fromEntries(GROUPS.map((g) => [g, t?.[g]])) };
  const ktag = narrow ? D.kpis.filtered : null;
  const ready = !!(d || all.data);

  return (
    <div class={app ? 'hd im hd--app' : 'hd im'} data-filtered={filtered ? '1' : '0'}>
      <div class="hd-top">
        <p class="hd-status" role="status">
          <span class="hd-dot" aria-hidden="true" />
          {d?.data_as_of && <span data-as-of>{fill(D.asOf, { date: longDate(d.data_as_of) })}</span>}
          <span>{D.cadence}</span>
          {d?.next_update && <span data-next>{fill(D.next, { date: longDate(d.next_update) })}</span>}
        </p>
      </div>

      <div class="im-read" role="note" data-read>
        <p><strong>{D.readTitle}</strong> {D.read} {D.readNotUpheld} <a href={`${IM}/methodology/#status`}>{D.readMore} →</a></p>
        <ul class="im-read__key" aria-label={D.map.markers}>{GROUPS.map((g) => <li data-key={g}><Mark g={g} size={13} /><b>{groupLabel(meta, g)}</b></li>)}</ul>
      </div>

      <ImState s={s}>
        {t && (
          // Two rows in one frame: the three figures about the whole set, then one tile per status group. The group
          // tiles add up to the number of cases (data-kpi-sum), so the second row reads as the breakdown of the first.
          <div class="hd-kpis im-kpis" data-kpis data-groups={GROUPS.length} data-kpi-sum={GROUPS.reduce((n, g) => n + (K[g] ?? 0), 0)}>
            <Kpi k="cases" value={K.cases} tag={ktag} label={D.kpis.cases[0]} sub={D.kpis.cases[1]} href={casesHref(narrow ? exFilters : {})} />
            <Kpi k="countries" value={K.countries} tag={ktag} label={D.kpis.countries[0]} sub={D.kpis.countries[1]} />
            <Kpi k="official" value={t.with_official_source} label={D.kpis.official[0]} sub={narrow ? D.kpis.officialAll : fill(D.kpis.official[1], { pct: pctText(t.with_official_source ?? 0, t.cases) })} />
            {GROUPS.map((g) => <Kpi value={K[g]} tag={ktag} g={g} label={D.kpis[g]?.[0] ?? groupLabel(meta, g)} sub={D.kpis[g]?.[1] ?? ''} href={casesHref({ ...(narrow ? exFilters : {}), status_group: g })} />)}
          </div>
        )}
        {t && narrow && <p class="im-kpinote" data-kpi-note role="status"><span class="im-kpi__tag">{D.kpis.filtered}</span> {fill(D.kpis.filteredNote, { n: num(K.cases), total: num(ALL) })} <button type="button" class="rx-tool" data-kpi-reset onClick={() => set(EMPTY)}>{F.reset}</button></p>}
      </ImState>

      {/* The databases' common header (Dec 2026): the span of the cases' key dates, the date of the data and the evidence
          class of the published cases (Knowledge Engine); the counts above are this dashboard's own. */}
      <DbSummary id="incident-map" compact span={all.data ? spanOf(all.data) : undefined} />

      <section class="hd-panel im-stage" aria-labelledby="im-map-h">
        <div class="im-stage__head">
          <div>
            <h2 class="hd-h" id="im-map-h">{D.map.title}</h2>
            <p class="hd-note">{D.map.note}</p>
          </div>
        </div>

        <div class="im-filters" role="group" aria-label={F.label} data-filters data-no-print>
          <div class="ar-seg im-seg-group" role="group" aria-label={F.group}>
            <button type="button" aria-pressed={!f.group} data-group-btn="all" onClick={() => set({ group: '' })}>{F.groupAll}</button>
            {GROUPS.map((g) => <button type="button" aria-pressed={f.group === g} data-group-btn={g} onClick={() => set({ group: f.group === g ? '' : g })}><Mark g={g} size={12} />{groupLabel(meta, g)}</button>)}
          </div>
          <label class="rx-field"><span>{F.sector}</span><select data-f="sector" value={f.sector} onChange={(e) => set({ sector: e.currentTarget.value })}><option value="">{C.all}</option>{enumOptions(meta, 'sector').map(([v, l]) => <option value={v}>{l}</option>)}</select></label>
          <label class="rx-field"><span>{F.harm}</span><select data-f="harm" value={f.harm} onChange={(e) => set({ harm: e.currentTarget.value })}><option value="">{C.all}</option>{enumOptions(meta, 'harm_types').map(([v, l]) => <option value={v}>{l}</option>)}</select></label>
          <label class="rx-field im-f-year"><span>{F.from}</span><select data-f="from" value={f.from} onChange={(e) => set({ from: e.currentTarget.value })}><option value="">{C.all}</option>{yearOptions.map(([v, l]) => <option value={v}>{l}</option>)}</select></label>
          <label class="rx-field im-f-year"><span>{F.to}</span><select data-f="to" value={f.to} onChange={(e) => set({ to: e.currentTarget.value })}><option value="">{C.all}</option>{yearOptions.map(([v, l]) => <option value={v}>{l}</option>)}</select></label>
        </div>
        <div class="im-filtersum" data-filter-summary>
          <p class="rx-count" role="status" data-shown={cases ? cases.length : ''}>{cases ? <><b>{cases.length === 1 ? fill(F.active1, { total: num(ALL) }) : fill(F.active, { n: num(cases.length), total: num(ALL) })}</b></> : ''}</p>
          {!!chips.length && <ul class="rx-chips" aria-label={T.explorer.activeLabel}>{chips.map(([k, l]) => <li data-chip={k}><span>{l}</span><button type="button" aria-label={fill(T.explorer.removeFilter, { name: l })} onClick={() => clear(k)}><i aria-hidden="true">×</i></button></li>)}</ul>}
          {filtered && <p class="im-filtersum__a"><button type="button" class="rx-tool" data-reset onClick={() => set(EMPTY)}>{F.reset}</button><a class="rx-tool" href={casesHref(exFilters)}>{F.inExplorer} →</a></p>}
        </div>

        {(map.error || all.error) && !map.loading ? <ImState s={map.error ? map : all} /> : <IncidentMap meta={meta} countries={countries} points={points} cases={cases} loading={map.loading || all.loading} />}

        <div class="im-time" id="timeline">
          <div class="im-time__chart">
            <h3 class="im-h3" id="im-time-h">{D.timeline.title}</h3>
            <p class="hd-note">{D.timeline.note}</p>
            <ImState s={s.data ? s : all}>{ready && <YearStrip rows={stripYears} from={f.from} to={f.to} meta={meta} onPick={(from, to) => set({ from, to })} />}</ImState>
          </div>
          <div class="im-time__latest">
            <h3 class="im-h3">{D.timeline.latestTitle}</h3>
            <p class="hd-note">{D.timeline.latestNote}</p>
            <ImState s={tl} empty={tl.data && !events.length} emptyText={D.timeline.latestEmpty}>
              <ol class="im-events" data-latest>{events.map((e) => {
                const g = groupOf(meta, title.get(e.id)?.legal_status, e.status_group);
                return <li><time datetime={e.date}>{longDate(e.date)}</time><span class="im-events__b"><Mark g={g} size={10} title={groupLabel(meta, g)} /><a href={caseHref(e.id)}>{e.title}</a>{e.event && <span class="im-events__e">{e.event}</span>}</span></li>;
              })}</ol>
            </ImState>
            <p class="hd-more"><a href={`${IM}/timeline/`}>{D.timeline.full} →</a></p>
          </div>
        </div>
      </section>

      <div class="hd-row hd-row--2">
        <section class="hd-panel" aria-labelledby="im-sector">
          <h2 class="hd-h" id="im-sector">{D.sector.title}</h2>
          <p class="hd-note">{D.sector.note}</p>
          <ImState s={s.data ? s : all}>{ready && <Bars items={bars(B.sector, 'sector', 'sector')} of={N} />}</ImState>
        </section>
        <section class="hd-panel" aria-labelledby="im-system">
          <h2 class="hd-h" id="im-system">{D.system.title}</h2>
          <p class="hd-note">{D.system.note}</p>
          <ImState s={s.data ? s : all}>{ready && <Bars items={bars(B.system, 'system_type', 'system_type')} of={N} />}</ImState>
        </section>
      </div>

      <div class="hd-row hd-row--2">
        <section class="hd-panel" aria-labelledby="im-harm">
          <h2 class="hd-h" id="im-harm">{D.harm.title}</h2>
          <p class="hd-note">{D.harm.note}</p>
          <ImState s={s.data ? s : all}>{ready && <Bars items={bars(B.harm, 'harm_types', 'harm')} of={N} color={INK} />}</ImState>
        </section>
        <section class="hd-panel" aria-labelledby="im-grounds">
          <h2 class="hd-h" id="im-grounds">{D.grounds.title} <span class="rp-ai">{D.grounds.tag}</span></h2>
          <p class="hd-note">{D.grounds.note}</p>
          <ImState s={s}>{d && <><Bars items={bars(B.grounds, 'protected_grounds', 'grounds')} of={B.grounds.narrowed ? N : ALL} color={INK} />
            {noneStated > 0 && <p class="ar-rest">{fill(D.grounds.none, { n: num(noneStated), total: num(B.grounds.narrowed ? N : ALL) })}</p>}<Unnarrowed b={B.grounds} /></>}</ImState>
        </section>
      </div>

      {cases && cases.length > 0 && <HarmViz cases={cases} meta={meta} groups={GROUPS} grp={grp} labelOf={(code) => enumLabel(meta, "harm_types", code)} />}

      <div class="hd-row hd-row--2">
        <section class="hd-panel" aria-labelledby="im-status">
          <h2 class="hd-h" id="im-status">{D.status.title}</h2>
          <p class="hd-note">{D.status.note}</p>
          <ImState s={s.data ? s : all}>{ready && <Bars of={N} items={GROUPS.flatMap((g) => B.status.rows.filter((r) => r.n > 0 && groupOf(meta, r.code) === g).sort((a, b) => b.n - a.n).map((r) => ({ code: r.code, label: enumLabel(meta, 'legal_status', r.code), n: r.n, mark: <Mark g={g} size={11} />, color: groupFill(g), group: g, href: casesHref({ status: r.code, ...exFilters, status_group: '' }) })))} />}</ImState>
        </section>
        <div class="hd-col">
          <section class="hd-panel" aria-labelledby="im-deployer">
            <h2 class="hd-h" id="im-deployer">{D.deployer.title}</h2>
            <p class="hd-note">{D.deployer.note}</p>
            <ImState s={s}>{d && <><Bars items={bars(B.deployer, 'deployer_type', 'deployer_type')} of={B.deployer.narrowed ? N : ALL} /><Unnarrowed b={B.deployer} /></>}</ImState>
          </section>
          <section class="hd-panel" aria-labelledby="im-grade">
            <h2 class="hd-h" id="im-grade">{D.grade.title}</h2>
            <p class="hd-note">{D.grade.note} <a href={`${IM}/methodology/#grades`}>{D.grade.link} →</a></p>
            <ImState s={s.data ? s : all}>{ready && <Bars of={N} color={INK} items={['A', 'B', 'C'].map((g) => ({ code: g, n: B.grade.rows.find((r) => r.code === g)?.n ?? 0, mark: <GradeBadge grade={g} />, label: T.definitions.gradeShort[g], href: casesHref({ grade: g, ...exFilters }) })).filter((x) => x.n > 0)} />}</ImState>
          </section>
        </div>
      </div>

      {/* Left out while the sanction amounts are hidden by the completeness rule (the API then sends no "sanctions"). */}
      {(!d || d.sanctions) && <section class="hd-panel" aria-labelledby="im-sanctions">
        <h2 class="hd-h" id="im-sanctions">{D.sanctions.title}</h2>
        <p class="hd-note">{D.sanctions.note}</p>
        <ImState s={s} empty={d && !sanctions.length} emptyText={D.sanctions.empty}>{d && (
          <>
            <div class="hd-scroll" tabindex="0" role="group" aria-labelledby="im-sanctions"><table class="hd-grid ar-grid--wrap im-sanctions" data-sanctions>
              <thead><tr><th scope="col">{D.sanctions.case}</th><th scope="col">{D.sanctions.country}</th><th scope="col" class="n">{D.sanctions.amount}</th><th scope="col">{D.sanctions.status}</th></tr></thead>
              <tbody>{sanctions.slice(0, 10).map((x) => (
                <tr data-id={x.id}><th scope="row" class="w"><a href={caseHref(x.id)}>{x.title}</a>{x.deployer && <span class="ar-sub">{x.deployer}</span>}</th>
                  <td>{flag(x.country) && <span aria-hidden="true">{flag(x.country)} </span>}{countryName(x.country, x.country_name ?? names.get(x.country))}</td>
                  <td class="n"><b>{money(x.sanction_amount ?? x.amount, x.sanction_currency ?? x.currency)}</b></td>
                  <td><StatusBadge meta={meta} status={x.legal_status} group={x.status_group} /></td></tr>))}</tbody>
            </table></div>
            {d.sanctions?.cases_with_amount != null && !filtered && <p class="ar-rest">{fill(D.sanctions.count, { n: num(d.sanctions.cases_with_amount), total: num(ALL) })}</p>}
          </>
        )}</ImState>
      </section>}

      {!!latest.length && <section class="hd-panel" aria-labelledby="im-latest">
        <h2 class="hd-h" id="im-latest">{D.latest.title}</h2>
        <p class="hd-note">{D.latest.note}</p>
        <div class="ar-chgcols"><ul class="hd-news" data-latest-cases>{latest.slice(0, 6).map((x) => (
          <li><span class="hd-news__m"><StatusBadge meta={meta} status={x.legal_status} group={x.status_group} short />{(x.date_key ?? x.year) && <span>{String(x.date_key ?? x.year).slice(0, 4)}</span>}</span>
            <a href={caseHref(x.id)}>{x.title}</a>
            <span class="hd-news__c">{flag(x.country) && <span aria-hidden="true">{flag(x.country)} </span>}{[countryName(x.country, x.country_name ?? names.get(x.country)), enumLabel(meta, 'sector', x.sector)].filter(Boolean).join(' · ')}</span></li>))}
        </ul></div>
        <p class="hd-more"><a href={`${IM}/changes/`}>{D.latest.all} →</a></p>
      </section>}

      <section class="hd-panel" aria-labelledby="im-use">
        <div class="hd-use">
          <div>
            <h2 class="hd-h" id="im-use">{D.use.title}</h2>
            <p class="hd-note">{D.use.note}</p>
            <p class="hd-use__a"><DownloadLink class="hd-btn" data-dataset href={imUrl('/dataset')}>{D.use.excel}</DownloadLink><DownloadLink class="hd-btn hd-btn--line" data-csv href={imUrl('/export.csv')}>{D.use.csv}</DownloadLink><DownloadLink class="hd-btn hd-btn--line" data-json href={imUrl('/export.json')}>{AU.download.formats.json}</DownloadLink><DownloadLink class="hd-btn hd-btn--line" data-r href={imUrl('/export.r.zip')}>{AU.download.formats.r}</DownloadLink><a class="hd-btn hd-btn--line" href={`${IM}/methodology/`}>{D.use.methodology}</a></p>
            <p class="hd-note im-use__corr">{D.use.correctionNote} <a href={contactHref()} data-correction>{D.use.correction} →</a></p>
            <p class="hd-note" data-licence><LicenceText text={D.use.licence} /></p>
          </div>
          <div>
            <p class="hd-cite__l">{D.use.cite}</p>
            <p class="hd-cite">{brandify(fill(D.use.citation, { date: d?.data_as_of ? longDate(d.data_as_of) : '', ...citationParts(d?.data_as_of, longDate) }))}</p>
            <p class="hb-small hb-muted" style="margin:12px 0 0">{D.read} {D.readNotUpheld}</p>
          </div>
        </div>
      </section>
    </div>
  );
}

/** The span of the cases' key dates (published cases only, as the list gives them). */
function spanOf(cases) {
  const ds = cases.map((c) => c.date_key).filter(Boolean).sort();
  return { from: ds[0] ?? null, to: ds.at(-1) ?? null, undated: cases.filter((c) => !c.date_key).length };
}
// Type of harm over time and by outcome (Dec 2026): counted from the cases shown (the dashboard's filters apply). A case can
// document more than one type of harm, so a case is counted under each of its types; the totals per type add up to more
// than the number of cases. Alleged or pending cases are allegations, not findings.
function HarmViz({ cases, meta, groups, grp, labelOf }) {
  const V = DV.incidentMap, CH = DV.chart;
  const byHarm = new Map();
  for (const c of cases) for (const h of c.harm_types ?? []) (byHarm.get(h) ?? byHarm.set(h, []).get(h)).push(c);
  const harms = [...byHarm.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 10).map(([code, cs]) => ({ code, label: labelOf(code) ?? code, cases: cs }));
  const years = [...new Set(cases.map((c) => yearOf(c.date_key)).filter((y) => y != null))].sort((a, b) => a - b);
  const first = years[0], last = years.at(-1);
  const cols = first == null ? [] : Array.from({ length: last - first + 1 }, (_, i) => ({ code: first + i, label: String(first + i) }));
  const cnt = (h, y) => h.cases.filter((c) => yearOf(c.date_key) === y).length;
  const segs = groups.map((g) => ({ code: g, label: groupLabel(meta, g), color: groupFill(g) }));
  const rows = harms.map((h) => ({ code: h.code, label: h.label, parts: Object.fromEntries(groups.map((g) => [g, h.cases.filter((c) => grp(c) === g).length])) }));
  const undated = cases.filter((c) => yearOf(c.date_key) == null).length;
  return (
    <div class="dv-charts">
      <Panel id="im-harm-years" title={V.harmYears} sub={V.harmYearsSub} method={`${V.method} ${CH.coverageNote}`}
        foot={undated ? <p class="dv-sub dv-sub--small dv-undated">{fill(CH.undatedNote, { n: num(undated), total: num(cases.length) })}</p> : null}
        table={{ head: [V.harmLabel, ...cols.map((c) => c.label)], rows: harms.map((h) => [h.label, ...cols.map((c) => cnt(h, c.code))]) }}>
        <Heat rows={harms} cols={cols} value={(r, c) => cnt(r, c.code)} rowHead={V.harmLabel} unit={CH.count} />
      </Panel>
      <Panel id="im-harm-outcome" title={V.harmOutcome} sub={V.harmOutcomeSub} method={V.method}
        table={{ head: [V.harmLabel, ...segs.map((x) => x.label)], rows: rows.map((r) => [r.label, ...segs.map((x) => r.parts[x.code] ?? 0)]) }}>
        <StackRows rows={rows} segs={segs} />
      </Panel>
    </div>
  );
}
