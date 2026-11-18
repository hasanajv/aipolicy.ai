// The Incident Map's world map: the centrepiece of the dashboard.
//   - countries are shaded by the number of cases (one teal hue, light to dark, fixed classes, with a legend);
//   - every case with a specific place is a marker at that place; the marker's SHAPE gives its status group
//     (filled circle = established, diamond = pending or alleged, hollow triangle = reported, hollow square with a
//     thin outline = not upheld), never colour alone;
//   - markers are grouped by their distance ON SCREEN at the current zoom: anything closer than 28 px (44 px on
//     touch and narrow screens) becomes one numbered badge, so no two markers or badges overlap and every one of
//     them has a tap area of its own. A badge zooms in; when its cases cannot be told apart even at the closest
//     zoom it lists them in the card beside the map;
//   - a marker opens a card beside the map (title, year, status, summary, "Open case"); a country lists its cases.
// Same shapes file and the same hover/keyboard pattern as the Hub maps (hub/WorldMap.jsx); places are projected
// with the projection the shapes were drawn in (lib.jsx: project). Keyboard: arrow keys step through the cases in
// view from west to east, Enter opens the selected case, + and − zoom, Escape clears. "Show as a list" replaces the
// drawing with the same cases as text.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { T, IM, groupsOf, groupShort, imGet, fill, num, project, useShapes, caseHref, casesHref, flag, countryName, enumLabel, groupOf, groupLabel, plural, Mark, StatusBadge, GradeBadge } from './lib.jsx';

const M = T.dash.map, C = T.common;
const W = 960, H = 470, MIN_W = 60;
const RAMP = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)'];
const BINS = [[1, 2], [3, 5], [6, 14], [15, null]];
const binOf = (v) => BINS.findIndex(([a, b]) => v >= a && (b == null || v <= b));
const binLabel = ([a, b]) => (b == null ? `${a}+` : a === b ? `${a}` : `${a}–${b}`);
// Map views: [west, south, east, north] in degrees.
const REGIONS = { europe: [-12, 35, 33, 61], north_america: [-128, 22, -62, 54], latin_america: [-112, -42, -32, 26], africa_me: [-20, -36, 62, 40], asia_pacific: [64, -46, 178, 50] };
const WORLD = { x: 0, y: 0, w: W, h: H };
function clampView(v) {
  const w = Math.max(MIN_W, Math.min(W, v.w)), h = (w * H) / W;
  return { w, h, x: Math.max(0, Math.min(W - w, v.x)), y: Math.max(0, Math.min(H - h, v.y)) };
}
function boxView(x0, y0, x1, y1, pad = 1.12) {
  let w = Math.abs(x1 - x0) * pad, h = Math.abs(y1 - y0) * pad;
  if (w / h < W / H) w = (h * W) / H; else h = (w * H) / W;
  return clampView({ w, h, x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - h / 2 });
}
function regionView(k) {
  if (!REGIONS[k]) return WORLD;
  const [w, s, e, n] = REGIONS[k];
  const xs = [project(w, s)[0], project(w, n)[0], project(e, s)[0], project(e, n)[0]], ys = [project(w, s)[1], project(w, n)[1], project((w + e) / 2, n)[1], project((w + e) / 2, s)[1]];
  return boxView(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), 1);
}
const summaryCache = new Map();
/** True on devices with a touch screen: markers are then kept 44 px apart and get a 44 px tap area. */
function useCoarse() {
  const [c, set] = useState(false);
  useEffect(() => { try { set((navigator.maxTouchPoints ?? 0) > 0 || matchMedia('(any-pointer: coarse)').matches); } catch { /* keep the default */ } }, []);
  return c;
}

/** One marker, drawn around 0,0 in screen pixels (the caller scales it to the current zoom). */
function Glyph({ g, on }) {
  const r = on ? 6.6 : 5.2;
  if (g === 'established') return <circle r={r} class="im-pt__s" />;
  if (g === 'alleged_or_pending') { const d = r * 1.22; return <path d={`M0 ${-d}L${d} 0L0 ${d}L${-d} 0Z`} class="im-pt__s" />; }
  if (g === 'reported') { const t = r * 1.3; return <path d={`M0 ${-t}L${t * 0.98} ${t * 0.78}L${-t * 0.98} ${t * 0.78}Z`} class="im-pt__s" />; }
  // Not upheld: a hollow square with a thin outline. A group without a shape of its own (a later addition of the API): a ring.
  if (g === 'not_upheld') { const q = r * 0.98; return <rect x={-q} y={-q} width={q * 2} height={q * 2} class="im-pt__s" />; }
  return <circle r={r * 0.9} class="im-pt__s" />;
}

export default function IncidentMap({ meta, countries, points, cases, loading }) {
  const shapes = useShapes();
  const [view, setView] = useState(WORLD);
  const [region, setRegion] = useState('world');
  const [sel, setSel] = useState(null);        // { kind: 'case', id } | { kind: 'country', code }
  const [tip, setTip] = useState(null);
  const [asList, setAsList] = useState(false);
  const [boxW, setBoxW] = useState(760);
  const [detail, setDetail] = useState(null);
  const box = useRef(null), drag = useRef(null), svg = useRef(null);
  const coarse = useCoarse();

  useEffect(() => {
    if (!box.current || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => box.current && setBoxW(box.current.clientWidth || 760));
    ro.observe(box.current); return () => ro.disconnect();
  }, [asList]);

  const upp = view.w / Math.max(1, boxW);          // drawing units per screen pixel
  const byCountry = useMemo(() => new Map((countries ?? []).map((c) => [c.code, c])), [countries]);
  const caseById = useMemo(() => new Map((cases ?? []).map((c) => [c.id, c])), [cases]);
  const drawn = useMemo(() => new Set((shapes?.shapes ?? []).map((s) => s.c)), [shapes]);
  const pts = useMemo(() => (points ?? []).filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon)).map((p) => { const [x, y] = project(p.lon, p.lat); return { ...p, x, y, g: groupOf(meta, caseById.get(p.id)?.legal_status, p.status_group) }; }).sort((a, b) => a.x - b.x || a.y - b.y), [points, meta, caseById]);

  // Markers are grouped by distance in screen pixels: the two closest groups are merged until no two are nearer than
  // `gap`. A group of one is a marker, a group of several a numbered badge. Nothing drawn overlaps anything else.
  const gap = coarse || boxW < 560 ? 44 : 28;
  const maxed = view.w <= MIN_W * 1.05;
  const layout = useMemo(() => {
    const near = gap * upp;
    const groups = pts.map((p) => ({ x: p.x, y: p.y, items: [p] }));
    for (;;) {
      let bi = -1, bj = -1, bd = near;
      for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
        const dx = groups[j].x - groups[i].x; if (dx >= bd) break;
        const q = Math.hypot(dx, groups[j].y - groups[i].y); if (q < bd) { bd = q; bi = i; bj = j; }
      }
      if (bi < 0) break;
      const a = groups[bi], b = groups[bj], n = a.items.length + b.items.length;
      const m = { x: (a.x * a.items.length + b.x * b.items.length) / n, y: (a.y * a.items.length + b.y * b.items.length) / n, items: [...a.items, ...b.items] };
      groups.splice(bj, 1); groups.splice(bi, 1, m); groups.sort((u, v) => u.x - v.x);
    }
    const marks = [], badges = [];
    for (const g of groups) { if (g.items.length === 1) marks.push({ ...g.items[0], px: g.x, py: g.y }); else badges.push({ ...g, key: g.items.map((p) => p.id).sort().join(' ') }); }
    return { marks, badges };
  }, [pts, upp, gap]);
  const inView = (x, y) => x >= view.x - 2 && x <= view.x + view.w + 2 && y >= view.y - 2 && y <= view.y + view.h + 2;
  const order = useMemo(() => pts.filter((p) => inView(p.x, p.y)), [pts, view]);

  const selCase = sel?.kind === 'case' ? (caseById.get(sel.id) ?? pts.find((p) => p.id === sel.id)) : null;
  const selPoint = sel?.kind === 'case' ? pts.find((p) => p.id === sel.id) : null;
  const selCountry = sel?.kind === 'country' ? sel.code : null;
  const selCluster = sel?.kind === 'cluster' ? sel.ids.map((id) => caseById.get(id) ?? pts.find((p) => p.id === id)).filter(Boolean) : null;
  useEffect(() => { if (sel?.kind === 'case' && cases && !caseById.has(sel.id)) setSel(null); if (sel?.kind === 'country' && countries && !byCountry.has(sel.code)) setSel(null); if (sel?.kind === 'cluster' && cases && !sel.ids.some((id) => caseById.has(id))) setSel(null); }, [cases, countries]);
  // The card's summary comes from the case itself (one small request per opened card, kept for the page's life).
  useEffect(() => {
    if (sel?.kind !== 'case') { setDetail(null); return; }
    const id = sel.id; let live = true;
    if (!summaryCache.has(id)) summaryCache.set(id, imGet(`/cases/${encodeURIComponent(id)}`).catch(() => null));
    setDetail(null);
    summaryCache.get(id).then((d) => live && setDetail({ id, d: d?.case ?? d?.item ?? d }));
    return () => { live = false; };
  }, [sel?.kind, sel?.id]);

  const zoomTo = (v, name = '') => { setView(clampView(v)); setRegion(name); setTip(null); };
  const zoomBy = (f, cx = view.x + view.w / 2, cy = view.y + view.h / 2) => { const w = Math.max(MIN_W, Math.min(W, view.w * f)), h = (w * H) / W; zoomTo({ w, h, x: cx - (cx - view.x) * (w / view.w), y: cy - (cy - view.y) * (h / view.h) }, w >= W ? 'world' : ''); };
  // A badge zooms in far enough to pull its cases apart. When they stay within one tap area even at the closest zoom
  // (or the map is already there), the badge lists its cases in the card instead.
  const splits = (g) => { const xs = g.items.map((p) => p.x), ys = g.items.map((p) => p.y); return Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)); };
  const lists = (g) => maxed || splits(g) / (MIN_W / Math.max(1, boxW)) < gap;
  const openBadge = (g) => {
    if (lists(g)) { setSel({ kind: 'cluster', key: g.key, ids: g.items.map((p) => p.id) }); setTip(null); return; }
    const w = Math.max(MIN_W, Math.min(view.w * 0.55, (splits(g) * Math.max(1, boxW)) / (gap * 1.8)));
    zoomTo({ w, h: 0, x: g.x - w / 2, y: g.y - (w * H) / W / 2 });
  };
  const at = (e) => { const r = box.current.getBoundingClientRect(); return { x: Math.max(0, Math.min(e.clientX - r.left + 14, r.width - 250)), y: e.clientY - r.top + 14 }; };
  const tipCase = (e, p) => e.pointerType === 'mouse' && setTip({ ...at(e), title: p.title, text: [[p.place, countryName(p.country, byCountry.get(p.country)?.name)].filter(Boolean).join(', '), p.year].filter(Boolean).join(' · '), g: p.g });
  const tipCountry = (e, code) => { const c = byCountry.get(code); if (e.pointerType !== 'mouse' || drag.current?.moved) return; setTip(c ? { ...at(e), title: countryName(c.code, c.name), text: plural(c.n) } : null); };
  const pick = (e, s) => { e.stopPropagation(); if (drag.current?.moved) return; setSel(s); setTip(null); };

  // Dragging moves a zoomed map (mouse, pen or finger); a press without movement is a click.
  const down = (e) => { if (view.w >= W || e.button > 0) return; drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false }; };
  const move = (e) => {
    const d = drag.current; if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    if (!d.moved) { d.moved = true; try { svg.current?.setPointerCapture(e.pointerId); } catch { /* not capturable */ } }
    setTip(null); setRegion(''); setView(clampView({ ...view, x: d.vx - dx * upp, y: d.vy - dy * upp }));
  };
  const up = () => { const d = drag.current; if (d) setTimeout(() => { if (drag.current === d) drag.current = null; }, 0); };

  const key = (e) => {
    if (e.key === '+' || e.key === '=') { e.preventDefault(); return zoomBy(0.6); }
    if (e.key === '-' || e.key === '_') { e.preventDefault(); return zoomBy(1 / 0.6); }
    if (e.key === 'Escape') { if (sel) { e.preventDefault(); setSel(null); } return; }
    if (e.key === 'Enter' && sel?.kind === 'case') { location.href = caseHref(sel.id); return; }
    if (!order.length) return;
    const i = sel?.kind === 'case' ? order.findIndex((p) => p.id === sel.id) : -1;
    let n = null;
    if (['ArrowRight', 'ArrowDown'].includes(e.key)) n = order[(i + 1) % order.length];
    else if (['ArrowLeft', 'ArrowUp'].includes(e.key)) n = order[(i - 1 + order.length) % order.length];
    else if (e.key === 'Home') n = order[0];
    else if (e.key === 'End') n = order[order.length - 1];
    if (n) { e.preventDefault(); setSel({ kind: 'case', id: n.id }); setTip(null); }
  };

  const total = cases?.length ?? 0, placed = new Set(pts.map((p) => p.id)), unplaced = cases ? cases.filter((c) => !placed.has(c.id)).length : 0;
  const perGroup = (list) => groupsOf(meta).map((g) => [g, list.filter((c) => groupOf(meta, c.legal_status, c.status_group) === g).length]);
  const offMap = shapes ? (countries ?? []).filter((c) => c.n > 0 && !drawn.has(c.code)) : [];
  const countryCases = (code) => (cases ?? []).filter((c) => c.country === code).sort((a, b) => String(b.date_key ?? '').localeCompare(String(a.date_key ?? '')));
  const sortedCountries = [...(countries ?? [])].filter((c) => c.n > 0).sort((a, b) => b.n - a.n || countryName(a.code, a.name).localeCompare(countryName(b.code, b.name)));
  const k = upp;   // one screen pixel in drawing units

  const CaseLine = ({ c }) => (
    <li><Mark g={groupOf(meta, c.legal_status, c.status_group)} size={11} title={groupLabel(meta, groupOf(meta, c.legal_status, c.status_group))} /><a href={caseHref(c.id)}>{c.title}</a><span class="im-cl__y">{String(c.date_key ?? c.year ?? '').slice(0, 4)}</span></li>
  );

  const Side = () => {
    if (selCase) {
      const c = selCase, g = groupOf(meta, c.legal_status, c.status_group), d = detail?.id === c.id ? detail.d : null;
      const where = [c.place ?? selPoint?.place, countryName(c.country, c.country_name ?? byCountry.get(c.country)?.name)].filter(Boolean).join(', ');
      const status = c.legal_status ?? d?.legal_status;
      return (
        <div class={`im-card im-card--${g}`} data-card="case" data-id={c.id} data-group={g}>
          <button type="button" class="im-card__x" aria-label={C.close} onClick={() => setSel(null)}>×</button>
          <p class="im-card__st">{status ? <StatusBadge meta={meta} status={status} group={g} /> : <span class={`im-st im-st--${g}`}><Mark g={g} size={11} /><span>{groupLabel(meta, g)}</span></span>}</p>
          {T.banner.tones[g]?.kicker && <p class="im-card__warn">{T.banner.tones[g].kicker}</p>}
          <h3 class="im-card__t"><a href={caseHref(c.id)}>{c.title}</a></h3>
          <p class="im-card__m">{flag(c.country) && <span aria-hidden="true">{flag(c.country)} </span>}{where}{(c.date_key ?? c.year) ? ` · ${String(c.date_key ?? c.year).slice(0, 4)}` : ''}</p>
          <p class="im-card__m">{enumLabel(meta, 'sector', c.sector)}{c.evidence_grade && <> · <span>{T.banner.gradeLabel} <GradeBadge grade={c.evidence_grade} /></span></>}</p>
          <p class="im-card__sum" aria-live="polite">{d?.summary ?? (detail?.id === c.id ? '' : M.summaryLoading)}</p>
          <a class="hd-btn im-card__go" href={caseHref(c.id)} data-open-case>{C.openCase} <span aria-hidden="true">→</span></a>
        </div>
      );
    }
    if (selCluster?.length) {
      const list = [...selCluster].sort((a, b) => String(b.date_key ?? b.year ?? '').localeCompare(String(a.date_key ?? a.year ?? '')));
      return (
        <div class="im-card" data-card="cluster" data-ids={list.map((c) => c.id).join(' ')}>
          <button type="button" class="im-card__x" aria-label={C.close} onClick={() => setSel(null)}>×</button>
          <p class="im-card__k">{M.clusterList}</p>
          <h3 class="im-card__t">{plural(list.length)}</h3>
          <ul class="im-card__groups">{perGroup(list).filter(([, n]) => n > 0).map(([g, n]) => <li><Mark g={g} size={11} />{groupLabel(meta, g)} <b>{num(n)}</b></li>)}</ul>
          <ul class="im-cl im-cl--pick">{list.map((x) => <CaseLine c={x} />)}</ul>
        </div>
      );
    }
    if (selCountry && byCountry.get(selCountry)) {
      const c = byCountry.get(selCountry), list = countryCases(selCountry), name = countryName(c.code, c.name);
      return (
        <div class="im-card" data-card="country" data-code={c.code}>
          <button type="button" class="im-card__x" aria-label={C.close} onClick={() => setSel(null)}>×</button>
          <p class="im-card__k">{M.countryCases}</p>
          <h3 class="im-card__t">{flag(c.code) && <span aria-hidden="true">{flag(c.code)} </span>}{name} <span class="im-card__n">{num(c.n)}</span></h3>
          <ul class="im-card__groups">{perGroup(list).filter(([, n]) => n > 0).map(([g, n]) => <li><Mark g={g} size={11} />{groupLabel(meta, g)} <b>{num(n)}</b></li>)}</ul>
          <ul class="im-cl">{list.slice(0, 7).map((x) => <CaseLine c={x} />)}</ul>
          {list.length > 7 && <p class="im-card__more">{fill(M.countryMore, { n: num(list.length - 7) })}</p>}
          <a class="hd-btn hd-btn--line im-card__go" href={casesHref({ country: c.code })}>{M.countryAll} <span aria-hidden="true">→</span></a>
        </div>
      );
    }
    return (
      <div class="im-card im-card--hint" data-card="hint">
        <p class="im-card__k">{M.markers}</p>
        <ul class="im-key">
          {perGroup(cases ?? []).map(([g, n]) => <li data-key={g}><Mark g={g} size={14} /><span><b>{groupLabel(meta, g)}</b><small>{groupShort(meta, g)}</small></span><em data-n={n}>{num(n)}</em></li>)}
          <li><span class="im-key__badge" aria-hidden="true">7</span><span><b>{M.cluster}</b></span></li>
        </ul>
        <p class="im-card__hint"><b>{M.hintTitle}.</b> {M.hint}</p>
      </div>
    );
  };

  return (
    <div class="im-mapblock" data-incident-map data-view={asList ? 'list' : 'map'} aria-busy={loading}>
      <div class="im-maptools" data-no-print>
        {!asList && <div class="im-views" role="group" aria-label={M.views}>
          {['world', ...Object.keys(REGIONS)].map((r) => <button type="button" data-region={r} aria-pressed={region === r} onClick={() => zoomTo(regionView(r), r)}>{M.regions[r]}</button>)}
        </div>}
        <button type="button" class="im-listbtn" data-list-toggle aria-pressed={asList} onClick={() => setAsList(!asList)}>{asList ? M.asMap : M.asList}</button>
      </div>

      {asList ? (
        <div class="im-list" data-map-list tabindex="0" role="region" aria-label={M.listTitle}>
          {sortedCountries.length ? sortedCountries.map((c) => (
            <section class="im-list__c" data-code={c.code}>
              <h3>{flag(c.code) && <span aria-hidden="true">{flag(c.code)} </span>}<a href={casesHref({ country: c.code })}>{countryName(c.code, c.name)}</a> <span>{plural(c.n)}</span></h3>
              <ul class="im-cl">{countryCases(c.code).map((x) => <CaseLine c={x} />)}</ul>
            </section>
          )) : <p class="hb-empty" data-empty>{T.dash.filters.none}</p>}
        </div>
      ) : (
        <div class="im-mapgrid">
          <div class="im-mapcol">
            <div class={`hb-map im-map ${view.w < W ? 'is-zoomed' : ''}`} ref={box} onMouseLeave={() => setTip(null)}>
              {shapes ? (
                <svg ref={svg} viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} role="group" tabindex="0" aria-label={`${M.label}. ${M.keys}`} aria-describedby="im-map-live" onKeyDown={key}
                  onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={() => { if (!drag.current?.moved) setTip(null); }}>
                  <g class="im-land">
                    {shapes.shapes.map((s) => {
                      const c = byCountry.get(s.c);
                      return <path d={s.d} fill={c && c.n > 0 ? RAMP[binOf(c.n)] : 'var(--s0)'} class={`${c && c.n > 0 ? '' : 'is-none'} ${selCountry && selCountry === s.c ? 'is-sel' : ''}`} data-code={s.c} data-n={c?.n ?? 0} style={`stroke-width:${0.6 * Math.min(1, k * 1.2)}`}
                        onPointerMove={(e) => tipCountry(e, s.c)} onClick={(e) => c && c.n > 0 && pick(e, { kind: 'country', code: s.c })}><title>{c && c.n > 0 ? `${countryName(c.code, c.name)}: ${plural(c.n)}` : ''}</title></path>;
                    })}
                  </g>
                  <g class="im-pts">
                    {layout.badges.map((g) => {
                      const on = (sel?.kind === 'case' && g.items.some((p) => p.id === sel.id)) || (sel?.kind === 'cluster' && sel.key === g.key), n = g.items.length;
                      return <g class={`im-badge ${on ? 'is-sel' : ''}`} data-cluster={n} data-ids={g.key} data-lists={lists(g) ? '1' : '0'} transform={`translate(${g.x} ${g.y}) scale(${k})`} onClick={(e) => { e.stopPropagation(); if (!drag.current?.moved) openBadge(g); }}
                        onPointerMove={(e) => e.pointerType === 'mouse' && setTip({ ...at(e), title: fill(lists(g) ? M.clusterTipList : M.clusterTip, { n }), text: '' })}>
                        <circle r={gap / 2} class="im-pt__hit" />
                        <circle r={n > 19 ? 13 : 11} class="im-badge__c" /><text y="3.8" style={`font-size:${n > 99 ? 9 : 10.5}px`}>{n}</text>
                        <title>{fill(lists(g) ? M.clusterTipList : M.clusterTip, { n })}</title>
                      </g>;
                    })}
                    {layout.marks.map((p) => {
                      const on = sel?.kind === 'case' && sel.id === p.id;
                      return <g class={`im-pt im-pt--${p.g} ${on ? 'is-sel' : ''}`} data-point={p.id} data-group={p.g} transform={`translate(${p.px} ${p.py}) scale(${k})`}
                        onPointerMove={(e) => tipCase(e, p)} onClick={(e) => pick(e, { kind: 'case', id: p.id })}>
                        <circle r={gap / 2} class="im-pt__hit" />
                        {on && <circle r="12.5" class="im-pt__ring" />}
                        <Glyph g={p.g} on={on} />
                        <title>{`${p.title} — ${groupLabel(meta, p.g)}`}</title>
                      </g>;
                    })}
                  </g>
                </svg>
              ) : <div style="aspect-ratio:960/470;background:#F1EEE6" aria-hidden="true" />}
              <div class="im-zoom" data-no-print>
                <button type="button" aria-label={M.zoomIn} data-zoom="in" disabled={view.w <= MIN_W} onClick={() => zoomBy(0.6)}>+</button>
                <button type="button" aria-label={M.zoomOut} data-zoom="out" disabled={view.w >= W} onClick={() => zoomBy(1 / 0.6)}>−</button>
              </div>
              {tip && <div class="hb-tip im-tip" style={`left:${tip.x}px;top:${tip.y}px`} aria-hidden="true"><strong>{tip.title}</strong>{tip.text}{tip.g && <span class="im-tip__g"><Mark g={tip.g} size={10} />{groupLabel(meta, tip.g)}</span>}</div>}
            </div>
            <p class="visually-hidden" id="im-map-live" role="status">{selCase ? `${selCase.title}. ${groupLabel(meta, groupOf(meta, selCase.legal_status, selCase.status_group))}.` : ''}</p>
            <ul class="hb-legend im-legend" aria-label={M.legend}>
              <li class="ar-legend__t">{M.legend}</li>
              {BINS.map((b, i) => <li><i style={`background:${RAMP[i]}`} aria-hidden="true" />{binLabel(b)}</li>)}
              <li><i style="background:var(--s0)" aria-hidden="true" />{M.none}</li>
            </ul>
            {cases && unplaced > 0 && <p class="hb-map-def" data-unplaced={unplaced}>{unplaced === 1 ? M.noPlace1 : fill(M.noPlace, { n: num(unplaced), total: num(total) })}</p>}
            {!!offMap.length && <p class="hb-map-def" data-off-map>{M.offMap} {offMap.map((c, i) => <>{i > 0 && ', '}<a href={casesHref({ country: c.code })}>{countryName(c.code, c.name)}</a> ({num(c.n)})</>)}.</p>}
          </div>
          <div class="im-side" role="region" aria-label={selCase ? selCase.title : selCluster?.length ? M.clusterList : M.hintTitle} data-gap={gap}>{Side()}</div>
        </div>
      )}
    </div>
  );
}
