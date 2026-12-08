// Governance atlas: a force-directed graph of countries, records, institutions and international frameworks (/graph).
// Colours are a validated categorical set in fixed order; each type also has its own shape, every node has a text
// label on hover/focus, and the same connections are listed below as text (keyboard and screen-reader alternative).
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { T, useApi, recordHref, qs } from './lib.js';
import { State, Select } from './ui.jsx';
import WorldMap from './WorldMap.jsx';
import COUNTRIES from '../../data/hub-countries.json';

const A = T.atlas;
const TYPES = { country: '#008C99', record: '#B23B2E', institution: '#B8801F', agreement: '#5A68B0', framework: '#161A22' };   // the Hub's validated categorical order; shape repeats the type
const NAME = Object.fromEntries(COUNTRIES.map((c) => [c.code, c]));
const W = 900, H = 560;

function layout(nodes, edges) {
  // Countries start on a ring; everything else starts next to a node it is linked to, so the layout settles quickly.
  const countries = nodes.filter((n) => n.type === 'country');
  const P = nodes.map((n) => ({ ...n, x: 0, y: 0, vx: 0, vy: 0 }));
  const idx = new Map(P.map((p, i) => [p.id, i]));
  countries.forEach((c, i) => { const a = (i / Math.max(1, countries.length)) * Math.PI * 2, p = P[idx.get(c.id)]; p.x = W / 2 + Math.cos(a) * W * 0.3; p.y = H / 2 + Math.sin(a) * H * 0.3; });
  const E = edges.map((e) => [idx.get(e.from), idx.get(e.to)]).filter(([a, b]) => a != null && b != null);
  for (const p of P) if (p.type !== 'country') {
    const e = E.find(([a, b]) => P[a] === p || P[b] === p), o = e ? P[P[e[0]] === p ? e[1] : e[0]] : null;
    const j = (P.indexOf(p) * 2.399) % (Math.PI * 2);
    p.x = (o && (o.x || o.y) ? o.x : W / 2) + Math.cos(j) * 40; p.y = (o && (o.x || o.y) ? o.y : H / 2) + Math.sin(j) * 40;
  }
  const k = Math.sqrt((W * H) / Math.max(1, P.length)) * 0.6;
  for (let it = 0; it < 300; it++) {
    const t = 1 - it / 300;
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
      const dx = P[j].x - P[i].x, dy = P[j].y - P[i].y, d = Math.max(4, Math.hypot(dx, dy)), f = ((k * k) / d / d) * 0.05 * t;
      P[i].vx -= dx * f; P[i].vy -= dy * f; P[j].vx += dx * f; P[j].vy += dy * f;
    }
    for (const [a, b] of E) { const dx = P[b].x - P[a].x, dy = P[b].y - P[a].y, d = Math.hypot(dx, dy) || 1, f = ((d - k * 0.7) / d) * 0.06; P[a].vx += dx * f; P[a].vy += dy * f; P[b].vx -= dx * f; P[b].vy -= dy * f; }
    for (const p of P) { p.vx += (W / 2 - p.x) * 0.012; p.vy += (H / 2 - p.y) * 0.012; p.x = Math.max(20, Math.min(W - 20, p.x + Math.max(-20, Math.min(20, p.vx)))); p.y = Math.max(20, Math.min(H - 20, p.y + Math.max(-20, Math.min(20, p.vy)))); p.vx *= 0.6; p.vy *= 0.6; }
  }
  return { P, E };
}

function Graph() {
  const [country, setCountry] = useState('');
  const s = useApi(`/graph${qs({ country })}`);
  const [pos, setPos] = useState(null);
  const [hover, setHover] = useState(null);
  const drag = useRef(null), svg = useRef(null);
  useEffect(() => { if (s.data) setPos(layout(s.data.nodes, s.data.edges)); }, [s.data]);
  const label = (n) => (n.type === 'country' ? NAME[n.label]?.name ?? n.label : n.label);
  const toSvg = (e) => { const r = svg.current.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }; };
  const move = (e) => { if (drag.current == null || !pos) return; const p = toSvg(e); const P = pos.P.slice(); P[drag.current] = { ...P[drag.current], ...p }; setPos({ ...pos, P }); };
  const open = (n) => { if (n.type === 'record' || n.type === 'agreement') location.href = recordHref(n.id.slice(2)); else if (n.type === 'country' && NAME[n.label]) location.href = `/intelligence-hub/countries/${NAME[n.label].slug}/`; };
  const byId = useMemo(() => new Map((s.data?.nodes ?? []).map((n) => [n.id, n])), [s.data]);
  return (
    <>
      <div class="hb-filters"><Select label={A.filter} value={country} onChange={setCountry} options={COUNTRIES.map((c) => [c.code, c.name])} any={A.allCountries} /></div>
      <State s={s} empty={s.data && !s.data.nodes.length} emptyText={A.empty}>
        {pos && <div class="hb-atlas">
          <svg ref={svg} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${A.title}: ${s.data.nodes.length} nodes, ${s.data.edges.length} connections. The list below gives the same information.`}
            onPointerMove={move} onPointerUp={() => (drag.current = null)} onPointerLeave={() => (drag.current = null)}>
            {pos.E.map(([a, b]) => <line x1={pos.P[a].x} y1={pos.P[a].y} x2={pos.P[b].x} y2={pos.P[b].y} stroke={hover != null && (hover === a || hover === b) ? '#161A22' : '#C9C2B2'} stroke-width={hover != null && (hover === a || hover === b) ? 1.6 : 1} />)}
            {pos.P.map((n, i) => {
              const fill = TYPES[n.type] ?? '#8A8F99', r = n.type === 'country' ? 9 : 7;
              const common = { fill, stroke: '#fff', 'stroke-width': 2, style: 'cursor:pointer', onPointerDown: (e) => { drag.current = i; e.currentTarget.setPointerCapture?.(e.pointerId); }, onPointerEnter: () => setHover(i), onPointerLeave: () => setHover(null), onDblClick: () => open(n) };
              return <g>
                {n.type === 'country' ? <circle cx={n.x} cy={n.y} r={r} {...common} /> : n.type === 'institution' ? <rect x={n.x - r} y={n.y - r} width={r * 2} height={r * 2} {...common} />
                  : n.type === 'framework' || n.type === 'agreement' ? <polygon points={`${n.x},${n.y - r - 2} ${n.x + r + 2},${n.y} ${n.x},${n.y + r + 2} ${n.x - r - 2},${n.y}`} {...common} />
                  : <polygon points={`${n.x},${n.y - r - 1} ${n.x + r + 1},${n.y + r} ${n.x - r - 1},${n.y + r}`} {...common} />}
                {(n.type === 'country' || hover === i) && <text x={n.x + r + 3} y={n.y + 3} style={hover === i ? 'font-weight:700;fill:#161A22' : ''}>{label(n).slice(0, hover === i ? 80 : 18)}</text>}
              </g>;
            })}
          </svg>
          <ul class="hb-legend">{Object.entries(TYPES).map(([k, c]) => <li><i style={`background:${c}`} aria-hidden="true" />{A.legend[k]}</li>)}</ul>
          <p class="hb-small hb-muted" style="margin:6px 0 0">{A.lede}</p>
        </div>}
        {s.data && <details class="hb-legendbox" open={s.data.edges.length < 30}>
          <summary>{A.list}</summary>
          <ul style="margin:10px 0 0;padding-left:18px;font-size:0.875rem;line-height:1.7">{s.data.edges.map((e) => {
            const a = byId.get(e.from), b = byId.get(e.to);
            const link = (n) => (n.type === 'record' || n.type === 'agreement' ? <a href={recordHref(n.id.slice(2))}>{label(n)}</a> : n.type === 'country' && NAME[n.label] ? <a href={`/intelligence-hub/countries/${NAME[n.label].slug}/`}>{label(n)}</a> : label(n));
            return a && b ? <li>{link(a)} <span class="hb-muted">— {e.type.replace(/_/g, ' ')} →</span> {link(b)}</li> : null;
          })}</ul>
        </details>}
      </State>
    </>
  );
}

/** The atlas page: the world map with its metric selector first; the connections graph loads only when it is opened. */
export default function Atlas() {
  const [graph, setGraph] = useState(false);
  return (
    <>
      <section class="hb-section" aria-labelledby="at-map">
        <h2 class="hb-h2" id="at-map">{A.mapTitle}</h2>
        <p class="hb-sub">{A.mapNote}</p>
        <div class="hd-panel"><WorldMap metricInUrl /></div>
      </section>
      <section class="hb-section" aria-labelledby="at-graph">
        <h2 class="hb-h2" id="at-graph">{A.graphTitle}</h2>
        <p class="hb-sub">{A.graphNote}</p>
        {graph ? <Graph /> : <button type="button" class="hb-btn hb-btn--ghost" onClick={() => setGraph(true)}>{A.graphOpen}</button>}
      </section>
    </>
  );
}
