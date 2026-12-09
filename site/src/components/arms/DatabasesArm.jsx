// The Databases arm (/databases/, also the app's Databases tab). Owner requests of 1 Dec 2026 ("it has to be super clear";
// "more advanced visuals and presentation of databases"):
//   1. "At a glance": live totals, a world coverage map, published entries by database, the latest date of the data;
//   2. four groups (Phase 1 regrouping, owner 7 Dec 2026: The rules · The systems · The harms · The consequences; 8 databases,
//      docs/PHASE1-PLAN.md), each with one card per database: what it holds, how much is published,
//      a live mini-visual (entries by year where the database dates its entries, and its coverage bar), places covered,
//      cadence, date of the data, open licence, and the buttons "Browse records" and "Method".
// Every figure is read live from the API: GET /v1/datasets (counts, dates, licence, addresses), and each database's own
// public summary for the by-year and by-country breakdowns (SERIES below). Nothing is typed into the page. Which databases
// appear is decided by the API (ds_datasets.public): one it lists that is not named in content/arms/databases.json
// `cards.groups` is shown under "Other databases"; a named one it does not list is left out.
// The AI Law Provision Matrix is not one of /v1/datasets: its card reads GET /v1/law-provisions/meta. The Bias Registry is
// left out until its intake operates (content/features.json biasReporting; everything visible is Live).
// A merged database lists the databases it was made from as its parts (content `cards.items[id].parts`, wording of each
// part in `cards.partItems`), each with its own live count and address: nothing becomes unreachable. The Rules in Practice
// Tracker has no dataset of its own (`combined`): its card shows its parts only. Dataset ids are unchanged.
// Colours: one per group from content `cards.groups`; the map uses one red ramp, light to dark. Wording: `cards` (DRAFT).
import { coveredRows, publishedIn } from '../../lib/coverage.js';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { useApi } from '../observatory/lib.js';
import { API_BASE, apiEnabled } from '../../lib/api.js';
import { brandify } from '../Brand.jsx';
import DB from '../../content/arms/databases.json';
import { Status, databaseStatus } from '../home/Status.jsx';   // one status scale: Live only (owner, 1 Dec 2026)
import { on, shown } from '../../lib/features.js';
import '../../styles/databases.css';
import XT from '../../content/explorer.json';
import { EXPLORABLE } from '../explorer/ids.js';
/** Databases with a full explorer (components/explorer/). */
const EXPLORE = new Set(EXPLORABLE);

const C = DB.cards, L = C.labels, O = C.overview;
const fill = (t, o) => String(t).replace(/\{(\w+)\}/g, (_, k) => String(o[k] ?? ''));
const nf = new Intl.NumberFormat('en-GB');
const day = (iso) => { if (!iso) return null; const d = new Date(iso); return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); };
const GROUP_COLOR = Object.fromEntries(C.groups.map((g) => [g.id, g.color]));
const OTHER = '#4A4F5C';
const RAMP = ['#EBC3BA', '#D98A7A', '#B23B2E', '#7A2419'];   // 1, 2, 3, 4+ databases (one hue, light → dark)
const NONE = '#E4DED2';

// Each database's public breakdowns: where its entries are (ISO codes) and, where it dates them, how many per year.
const facets = (path) => ({ path, read: (d) => ({ countries: (d.facets?.country ?? []).filter((x) => x.n > 0).map((x) => x.code), years: (d.facets?.year ?? []).map((x) => ({ year: Number(x.code), n: x.n })) }) });
const SERIES = {
  'incident-map': { path: '/v1/incidents/dashboard', read: (d) => ({ countries: (d.by_country ?? []).filter((x) => x.n > 0).map((x) => x.code), years: (d.by_year ?? []).map((x) => ({ year: Number(x.year), n: x.n })) }) },
  'law-and-standards': { path: '/v1/intel/dashboard', read: (d) => ({ countries: null, years: (d.by_year?.items ?? []).map((x) => ({ year: Number(x.year), n: (x.law ?? 0) + (x.draft ?? 0) + (x.policy ?? 0) + (x.other ?? 0) })) }) },
  'algorithm-register': { path: '/v1/algorithms/dashboard', read: (d) => ({ countries: (d.by_country ?? []).filter((x) => x.n > 0).map((x) => x.code), years: [] }) },
  enforcement: facets('/v1/enforcement/records?pageSize=1'),
  evaluations: facets('/v1/evaluations/records?pageSize=1'),
  accountability: facets('/v1/accountability/records?pageSize=1'),
  'impact-assessments': facets('/v1/impact-assessments/records?pageSize=1'),
  'standards-implementation': facets('/v1/standards-implementation/records?pageSize=1'),
};

const getJson = (path) => fetch(`${API_BASE}${path}`, { credentials: 'omit', referrerPolicy: 'no-referrer' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);

/** The per-database breakdowns and the jurisdiction list (names, and which have Hub records), loaded once. */
function useBreakdowns(ids) {
  const [state, set] = useState({ series: {}, juris: null, shapes: null, cov: null });
  const key = ids.join(',');
  useEffect(() => {
    if (!apiEnabled || !ids.length) return;
    let live = true;
    Promise.all(ids.filter((id) => SERIES[id]).map((id) => getJson(SERIES[id].path).then((d) => [id, d ? SERIES[id].read(d) : null])))
      .then((pairs) => live && set((s) => ({ ...s, series: Object.fromEntries(pairs) })));
    getJson('/v1/intel/countries').then((d) => live && d && set((s) => ({ ...s, juris: d })));
    getJson('/v1/coverage').then((d) => live && d && set((s) => ({ ...s, cov: d })));
    fetch('/intelligence-hub/map.json').then((r) => (r.ok ? r.json() : null)).catch(() => null).then((m) => live && m && set((s) => ({ ...s, shapes: m })));
    return () => { live = false; };
  }, [key]);
  return state;
}

/** Card wording of a database or of a part of a merged database. */
const wordingOf = (id) => C.items[id] ?? C.partItems?.[id];
/** parent card id of a part dataset ('impact-assessments' → 'algorithm-register'). */
const PARENT = Object.fromEntries(Object.entries(C.items).flatMap(([id, w]) => (w.parts ?? []).filter((p) => p.dataset).map((p) => [p.dataset, id])));
/** The name shown for a dataset: the database's approved name, or "<database>: <part>" for a part. */
const nameOf = (d) => {
  if (C.items[d.id]) return C.items[d.id].name;
  const parent = PARENT[d.id];
  const part = parent && C.items[parent].parts.find((p) => p.dataset === d.id);
  return part ? `${C.items[parent].name}: ${part.label}` : d.short_name || d.name;
};
const primary = (ds) => {
  const w = wordingOf(ds.id), rec = ds.records ?? {};
  const k = w?.count?.key ?? Object.keys(rec)[0];
  return k != null && typeof rec[k] === 'number' ? rec[k] : null;
};
const placesOf = (ds) => { const w = wordingOf(ds.id); return w?.places ? ds.records?.[w.places.key] ?? null : null; };

/* ---------- mini visuals on a card ---------- */

function YearColumns({ years, color }) {
  const ys = years.filter((y) => Number.isFinite(y.year)).sort((a, b) => a.year - b.year).slice(-12);
  if (ys.length < 2) return null;
  const max = Math.max(1, ...ys.map((y) => y.n));
  const W = 100 / ys.length;
  const peak = ys.reduce((a, b) => (b.n > a.n ? b : a));
  return (
    <figure class="dbc__viz">
      <figcaption class="dbc__viz-cap">{L.byYear} <span>{fill(L.peak, peak)}</span></figcaption>
      <div class="dbc__cols" role="img" aria-label={`${L.byYear}: ${ys.map((y) => `${y.year} ${y.n}`).join(', ')}`}>
        {ys.map((y) => (
          <span class="dbc__col" style={`width:${W}%`} title={fill(L.byYearTip, y)}>
            <i style={`height:${y.n ? Math.max(6, (y.n / max) * 100) : 0}%; background:${color};`}></i>
          </span>
        ))}
      </div>
      <div class="dbc__cols-axis" aria-hidden="true"><span>{ys[0].year}</span><span>{ys[ys.length - 1].year}</span></div>
    </figure>
  );
}

function CoverageBar({ n, total, color }) {
  if (n == null || !total) return null;
  const pct = Math.min(100, (n / total) * 100);
  return (
    <div class="dbc__cov">
      <div class="dbc__cov-track" role="img" aria-label={fill(L.coverageBar, { n, total })}><i style={`width:${Math.max(pct, 1.5)}%; background:${color};`}></i></div>
      <span class="dbc__cov-label">{fill(L.coverageBar, { n: nf.format(n), total: nf.format(total) })}</span>
    </div>
  );
}

function Fact({ label, children }) {
  return <div class="dbc__fact"><dt>{label}</dt><dd>{children}</dd></div>;
}

function Parts({ w, byId }) {
  const parts = (w.parts ?? []).filter(shown);
  if (!parts.length) return null;
  return (
    <div class="dbc__parts">
      <p class="dbc__parts-k">{L.parts}</p>
      <ul>
        {w.partsLabel && <li><span class="dbc__part-name">{w.partsLabel}</span></li>}
        {parts.map((p) => {
          const d = p.dataset && byId?.[p.dataset];
          const n = d ? primary(d) : null, pw = p.dataset ? wordingOf(p.dataset) : null;
          return <li><a class="dbc__part-name" href={p.href}>{p.label}</a>{n != null && <span class="dbc__part-n"><b>{nf.format(n)}</b> {pw?.count?.label ?? ''}</span>}</li>;
        })}
      </ul>
    </div>
  );
}

function Card({ ds, color, series, juris, byId }) {
  const w = C.items[ds.id] ?? { oneLine: ds.description, count: null, places: null };
  const count = primary(ds), places = placesOf(ds);
  const withheld = ds.records_withheld;
  const aggregate = ds.aggregate_only === true || ds.id === 'bias-registry';
  const years = series?.years ?? [];
  return (
    <li class="dbc" id={`db-card-${ds.id}`} style={`--c:${color}`}>
      <p class="dbc__kicker">
        <span>{fill(L.kicker, { n: w.n ?? ds.number ?? '' })}</span>
        <Status s={databaseStatus(ds.id)} />
      </p>
      <h3 class="dbc__name">{ds.page_url ? <a class="dbc__go" href={ds.page_url}>{brandify(w.name ?? ds.name)}</a> : brandify(w.name ?? ds.name)}</h3>
      <p class="dbc__what">{brandify(w.oneLine)}</p>
      {!w.combined && <p class="dbc__big">
        {count != null ? <><b>{nf.format(count)}</b> <span>{w.count?.label ?? ds.record_unit}</span></>
          : withheld ? <span class="dbc__muted">{fill(L.withheld, { k: withheld.threshold ?? '' })}</span>
          : <><b class="dbc__dash">—</b> <span>{w.count?.label ?? ''}</span></>}
      </p>}
      <Parts w={w} byId={byId} />
      {years.length > 1 && <YearColumns years={years} color={color} />}
      {w.places && <CoverageBar n={places} total={juris?.summary?.jurisdictions} color={color} />}
      <dl class="dbc__facts">
        {w.places && <Fact label={L.coverage}>{places != null ? <><b>{nf.format(places)}</b> {w.places.label}</> : <span class="dbc__muted">— {w.places.label}</span>}</Fact>}
        <Fact label={L.cadence}>{L.cadenceValue}</Fact>
        <Fact label={L.lastUpdate}>
          {day(ds.data_as_of) ?? <span class="dbc__muted">{ds.fallback ? '—' : L.notDated}</span>}
          {ds.update?.next_update && <span class="dbc__next">{fill(L.nextUpdate, { date: day(ds.update.next_update) })}</span>}
        </Fact>
        <Fact label={L.licence.replace(/:$/, '')}>
          {ds.licence ? <><a href={ds.licence.url} rel="license noopener" target="_blank">{ds.licence.id === 'CC-BY-4.0' ? 'CC BY 4.0' : ds.licence.name}</a>{aggregate && <span class="dbc__next">{L.licenceAggregates}</span>}</> : <span class="dbc__muted">—</span>}
        </Fact>
      </dl>
      <p class="dbc__actions">
        {/* "Explore all records →" opens the database's full explorer (owner, 2 Dec 2026); the page stays one click away. */}
        {ds.page_url && !aggregate && EXPLORE.has(ds.id) && <a class="dbc__btn" href={`${ds.page_url}?fx=1`}>{XT.ui.open} <span aria-hidden="true">→</span></a>}
        {ds.page_url && <a class={`dbc__btn${!aggregate && EXPLORE.has(ds.id) ? ' dbc__btn--ghost' : ''}`} href={ds.page_url}>{aggregate ? L.viewStats : L.browse} <span aria-hidden="true">→</span></a>}
        {ds.methodology_url && <a class="dbc__btn dbc__btn--ghost" href={ds.methodology_url}>{L.method}</a>}
      </p>
    </li>
  );
}

/* ---------- "At a glance" ---------- */

function CoverageMap({ shapes, perCountry, names }) {
  const [tip, setTip] = useState(null);
  if (!shapes) return <div class="dbo__map-empty" aria-hidden="true"></div>;
  const bin = (n) => (n >= 4 ? 3 : n - 1);
  const show = (e, code) => {
    const n = perCountry.get(code)?.length ?? 0;
    const box = e.currentTarget.closest('.dbo__mapbox').getBoundingClientRect();
    setTip({ x: e.clientX - box.left, y: e.clientY - box.top, code, n, list: perCountry.get(code) ?? [] });
  };
  return (
    <div class="dbo__mapbox" onPointerLeave={() => setTip(null)}>
      <svg viewBox={`0 0 ${shapes.w} ${shapes.h}`} class="dbo__map" aria-hidden="true">
        {shapes.shapes.map((s) => {
          const n = perCountry.get(s.c)?.length ?? 0;
          return <path d={s.d} fill={n ? RAMP[bin(n)] : NONE} class={tip?.code === s.c ? 'is-on' : ''} onPointerMove={(e) => show(e, s.c)} />;
        })}
      </svg>
      {tip && (
        <div class="dbo__tip" style={`left:${tip.x}px; top:${tip.y}px;`} role="presentation">
          <b>{tip.n}</b> <span>{names.get(tip.code) ?? tip.code}</span>
          {tip.list.length > 0 && <small>{tip.list.join(' · ')}</small>}
        </div>
      )}
    </div>
  );
}

function Overview({ items, juris, cov, shapes, groupOf, cards }) {
  const named = items.filter((d) => primary(d) != null);
  const total = named.reduce((a, d) => a + primary(d), 0);
  const names = useMemo(() => new Map((juris?.items ?? []).map((j) => [j.code, j.name])), [juris]);
  // Databases per country, from GET /v1/coverage: the same source and the same count as the home page's screen
  // (lib/coverage.js; owner, 9 Dec 2026). A part of a database counts as its database.
  const perCountry = useMemo(() => {
    const m = new Map();
    for (const r of coveredRows(cov)) {
      const dbs = [...new Set(publishedIn(r).map((k) => C.items[PARENT[k] ?? k]?.name ?? items.find((d) => d.id === k)?.name ?? k))];
      m.set(r.code, dbs);
      if (!names.has(r.code) && r.name) names.set(r.code, r.name);
    }
    return m;
  }, [cov, items, names]);
  const loaded = !!cov;
  const latest = items.map((d) => d.data_as_of).filter(Boolean).sort().pop();
  const next = items.map((d) => d.update?.next_update).filter(Boolean).sort()[0];
  const byCount = [...named].sort((a, b) => primary(b) - primary(a));
  const buckets = [1, 2, 3, 4].map((k) => [...perCountry.entries()].filter(([, v]) => (k === 4 ? v.length >= 4 : v.length === k)).length);
  return (
    <section class="dbo" aria-labelledby="dbo-h">
      <h2 class="arm-h2" id="dbo-h">{O.title}</h2>
      <div class="dbo__tiles">
        <div class="dbo__tile">
          <b>{nf.format(total)}</b>
          <span>{fill(O.tiles.entries, { n: cards })}</span>
          <small>{O.tiles.entriesNote}</small>
        </div>
        <div class="dbo__tile">
          <b>{loaded ? nf.format(perCountry.size) : '—'}</b>
          <span>{O.tiles.places}</span>
          {juris?.summary?.jurisdictions && <small>{fill(O.tiles.placesOf, { n: juris.summary.jurisdictions })}</small>}
        </div>
        <div class="dbo__tile">
          <b class="dbo__tile-date">{day(latest) ?? '—'}</b>
          <span>{O.tiles.date}</span>
          {next && <small>{fill(O.tiles.next, { date: day(next) })}</small>}
        </div>
      </div>
      <div class="dbo__grid">
        <figure class="dbo__fig">
          <figcaption class="dbo__fig-title">{O.mapTitle}</figcaption>
          <CoverageMap shapes={shapes} perCountry={perCountry} names={names} />
          <div class="dbo__legend" aria-hidden="true">
            <span class="dbo__legend-t">{O.mapLegend}</span>
            <span><i style={`background:${NONE}`}></i>{O.mapNone}</span>
            {RAMP.map((c, i) => <span><i style={`background:${c}`}></i>{i === 3 ? '4+' : i + 1}</span>)}
          </div>
          <p class="dbo__note">{O.mapNote}</p>
          {loaded && (
            <details class="dbo__details">
              <summary>{fill(O.countriesSummary, { n: perCountry.size })}</summary>
              <ul class="dbo__countries">
                {[4, 3, 2, 1].map((k, i) => buckets[3 - i] > 0 && (
                  <li><b>{k === 4 ? '4+' : k}</b> {[...perCountry.entries()].filter(([, v]) => (k === 4 ? v.length >= 4 : v.length === k)).map(([c]) => names.get(c) ?? c).sort().join(', ')}</li>
                ))}
              </ul>
            </details>
          )}
        </figure>
        <figure class="dbo__fig">
          <figcaption class="dbo__fig-title">{O.barsTitle}</figcaption>
          {/* owner, 9 Dec 2026: one shared bar scale made every database but the largest look thin. Now each database
              gets the same space in its group, and its number carries the size. */}
          <div class="dbo__sizes">
            {[...C.groups.map((g) => ({ id: g.id, title: g.title, color: g.color })), { id: 'other', title: C.otherTitle, color: OTHER }]
              .map((g) => ({ ...g, list: byCount.filter((d) => groupOf(d.id) === g.id), wait: items.filter((d) => primary(d) == null && groupOf(d.id) === g.id) }))
              .filter((g) => g.list.length + g.wait.length > 0)
              .map((g) => (
                <section class="dbo__size-g" style={`--g:${g.color}`}>
                  <h3 class="dbo__size-h">{g.title}</h3>
                  <ul>
                    {g.list.map((d) => (
                      <li><a href={`#db-card-${d.id}`} class="dbo__bar-name">{brandify(nameOf(d))}</a><b class="dbo__size-n">{nf.format(primary(d))}</b></li>
                    ))}
                    {g.wait.map((d) => (
                      <li class="is-muted"><a href={`#db-card-${d.id}`} class="dbo__bar-name">{brandify(nameOf(d))}</a><span class="dbo__size-w">{O.withheld}</span></li>
                    ))}
                  </ul>
                </section>
              ))}
          </div>
          <p class="dbo__note">{O.barsNote}</p>
          <details class="dbo__details">
            <summary>{O.tableSummary}</summary>
            <div class="dbo__table-wrap" tabIndex={0} role="region" aria-label={O.barsTitle}>
              <table class="dbo__table">
                <thead><tr><th scope="col">{O.table.database}</th><th scope="col">{O.table.group}</th><th scope="col">{O.table.entries}</th><th scope="col">{O.table.places}</th><th scope="col">{O.table.date}</th></tr></thead>
                <tbody>{items.map((d) => (
                  <tr><th scope="row">{brandify(nameOf(d))}</th><td>{C.groups.find((g) => g.id === groupOf(PARENT[d.id] ?? d.id))?.title ?? C.otherTitle}</td><td>{primary(d) != null ? nf.format(primary(d)) : O.withheld}</td><td>{placesOf(d) != null ? nf.format(placesOf(d)) : '—'}</td><td>{day(d.data_as_of) ?? '—'}</td></tr>
                ))}</tbody>
              </table>
            </div>
          </details>
        </figure>
      </div>
    </section>
  );
}

// Databases that are shown only while their feature operates (everything visible is Live).
const HIDDEN = new Set([...(on('biasReporting') ? [] : ['bias-registry']), ...(on('whereToTurn') ? [] : ['where-to-turn'])]);
const MATRIX = C.partItems['law-provisions'];
/** The Provision Matrix as a database card, from its own meta (approved cells only). */
const matrixItem = (m) => m && ({
  id: 'law-provisions', name: MATRIX.name, short_name: MATRIX.name, number: MATRIX.n, page_url: MATRIX.page, methodology_url: MATRIX.method,
  records: { cells: m.cells, laws: m.laws?.length ?? 0 }, data_as_of: m.coded_to, update: null,
  licence: { id: 'CC-BY-4.0', name: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
});

export default function DatabasesArm({ app = false }) {
  const s = useApi('/v1/datasets');
  const mx = useApi('/v1/law-provisions/meta');
  const items = [...(s.data?.items ?? []).filter((d) => !HIDDEN.has(d.id)), ...(s.data && mx.data ? [matrixItem(mx.data)] : [])];
  const byId = Object.fromEntries(items.map((d) => [d.id, d]));
  const named = new Set([...C.groups.flatMap((g) => g.items), ...Object.keys(PARENT), ...(C.elsewhere ?? [])]);
  const shownItems = items.filter((d) => !(C.elsewhere ?? []).includes(d.id));
  const others = shownItems.filter((d) => !named.has(d.id));
  const state = !apiEnabled ? 'notConnected' : s.loading ? 'loading' : s.error ? 'offline' : 'ok';
  const { series, juris, shapes, cov } = useBreakdowns(items.map((d) => d.id));
  const groupOf = (id) => C.groups.find((g) => g.items.includes(PARENT[id] ?? id))?.id ?? 'other';
  // Until the API answers (and without it), each card shows its name, what it holds and its two buttons from the
  // build-time fallback in content, with every figure as "—": no number is ever typed in.
  const fallback = (id) => { const w = C.items[id]; return w && { id, name: w.name, number: w.n, page_url: w.page, methodology_url: w.method, status: 'in_development', records: null, update: null, licence: null, fallback: true }; };
  // A merged database with no dataset of its own: its date, licence and next update are those of its parts.
  const combined = (id) => {
    const w = C.items[id], ps = (w.parts ?? []).map((p) => p.dataset && byId[p.dataset]).filter(Boolean);
    if (!ps.length) return fallback(id);
    const latest = (k) => ps.map(k).filter(Boolean).sort().pop() ?? null;
    return { ...fallback(id), fallback: false, records: null, data_as_of: latest((d) => d.data_as_of), update: ps.find((d) => d.update)?.update ?? null, licence: ps.find((d) => d.licence)?.licence ?? null, counted_at: ps[0].counted_at };
  };
  const groups = [
    ...C.groups.map((g) => ({ ...g, list: g.items.filter((id) => !HIDDEN.has(id)).map((id) => (state === 'ok' ? (C.items[id]?.combined ? combined(id) : byId[id]) : fallback(id))).filter(Boolean) })),
    ...(others.length ? [{ id: 'other', title: C.otherTitle, color: OTHER, list: others }] : []),
  ];
  return (
    <div class={app ? 'dba dba--app' : 'dba'}>
      {!app && <p class="arm-note dba__intro">{brandify(C.intro)}</p>}
      {state !== 'ok' && <p class="dba__state" role="status">{L[state]}</p>}
      {state === 'ok' && shownItems.length > 0 && <Overview items={shownItems} juris={juris} cov={cov} shapes={shapes} groupOf={groupOf} cards={groups.reduce((n, g) => n + g.list.length, 0)} />}
      {groups.map((g) => (
        <section class="arm-section dba__group" aria-labelledby={`db-${g.id}`} data-group={g.id} key={g.id} style={`--c:${g.color}`}>
          <div class="arm-section__head">
            <h2 class="arm-h2 dba__group-h" id={`db-${g.id}`}><i aria-hidden="true"></i>{g.title}{state === 'ok' && <span class="dba__count"> · {g.list.length}</span>}</h2>
            {g.href && <a class="arm-more" href={g.href}>{g.open} <span aria-hidden="true">→</span></a>}
          </div>
          {g.note && <p class="arm-note">{g.note}</p>}
          <ul class="dbc-list" data-no-justify aria-busy={state === 'loading' ? 'true' : undefined}>
            {g.list.map((ds) => <Card key={ds.id} ds={ds} color={g.color} series={series[ds.id]} juris={juris} byId={byId} />)}
          </ul>
        </section>
      ))}
      {state === 'ok' && items[0]?.counted_at && <p class="dba__live">{fill(L.live, { date: day(items[0].counted_at) })}</p>}
    </div>
  );
}
