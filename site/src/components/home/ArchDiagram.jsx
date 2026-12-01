// The architecture of aipolicy as a diagram (owner requests of 1 Dec 2026: "it has to be truly impressive, easy to
// follow … then with the option to expand the architecture"; "it really needs to appear as architecture").
//
//   <ArchDiagram variant="mini" />  the Home hero: five tiers, very little text, the arms clickable; its link scrolls
//                                   to the expanded diagram (#architecture)
//   <ArchDiagram variant="full" />  the expanded diagram under the hero: nodes with glyphs, directional connectors,
//                                   the monthly cycle as a loop, the review gate as a checkpoint, the platform boundary
//                                   with Advisory outside it behind the firewall, status chips, live counts on the arms
//
// Each variant has a wide layout and a narrow (phone) layout of the same nodes and arrows; CSS shows one of them, so the
// hidden one is out of the accessibility tree and out of the tab order. Every node is focusable (an arm is a link) and
// shows a one-line explanation in a tooltip on hover, focus or tap; its accessible name carries the same text. The full
// variant also has a "Show as a list" toggle with the same content as a structured list (visually hidden when closed,
// so screen readers always have it).
//
// Motion (decorative only): connectors draw in once, a faint flow runs along them, records travel from a source through
// the cycle and the core to the arms, the core pulses. All of it is off with prefers-reduced-motion, can be paused with
// the button, and pauses when the diagram is off screen. The diagram is complete at rest.
//
// Wording: content/architecture.json (`diagram`, `layers`, `arms`, `advisory`; DRAFT). Figures: live from the API
// (components/home/arch.js); without the API the arms show the content fallback, never an estimate.
import { Fragment } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import A from '../../content/architecture.json';
import { Status } from './Status.jsx';
import { on, shown } from '../../lib/features.js';
import { brandify } from '../Brand.jsx';
import { useFigures, fill, nf, day } from './arch.js';
import '../../styles/arch-diagram.css';

const D = A.diagram, N = D.nodes, ARM = Object.fromEntries(A.arms.map((a) => [a.id, a]));
const ARM_IDS = ['databases', 'observatories', 'research', 'publications'];
const SRC = ['src-gazettes', 'src-regulators', 'src-registers', 'src-developers', 'src-research'];
// Everything visible is Live (owner, 1 Dec 2026): Alerts and Ask aipolicy appear only once their feature is on
// (content/features.json); a status chip is drawn only for Live.
const USE = ['use-search', 'use-api', 'use-cite', 'use-alerts', 'use-ask'].filter((id) => shown(N[id]));

/* ---------------------------------------------------------------- glyphs (24 × 24, stroke) */
const IC = {
  gazette: 'M6 3h9l4 4v14H6z M15 3v4h4 M9 11h7 M9 14.5h7 M9 18h4',
  court: 'M3.5 9 12 4l8.5 5 M5.5 9.5v8 M10 9.5v8 M14 9.5v8 M18.5 9.5v8 M3 20h18',
  register: 'M4 5h16v14H4z M4 9.5h16 M4 14h16 M9 5v14',
  developer: 'M7.5 7.5h9v9h-9z M10 3.5v4 M14 3.5v4 M10 16.5v4 M14 16.5v4 M3.5 10h4 M3.5 14h4 M16.5 10h4 M16.5 14h4',
  research: 'M5 4.5h11.5a2 2 0 0 1 2 2V20H7a2 2 0 0 1-2-2z M5 18a2 2 0 0 1 2-2h11.5 M8.5 8.5h6',
  collect: 'M4 13.5 6.8 6h10.4l2.8 7.5V19H4z M4 13.5h5l1.2 2h3.6l1.2-2h5 M12 3v6.5 M9.5 7l2.5 2.5L14.5 7',
  check: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z M15.3 15.3 20 20 M7.8 10.6l2 2 3.6-3.6',
  tag: 'M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1 1 0 0 1 0 1.4l-7.1 7.1a1 1 0 0 1-1.4 0z M8 8h.01',
  gate: 'M12 3l7.5 3v5.2c0 4.6-3.2 8.3-7.5 9.8-4.3-1.5-7.5-5.2-7.5-9.8V6z M8.6 12l2.4 2.4 4.4-4.6',
  core: 'M5 6.5C5 4.8 8.1 3.5 12 3.5s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3z M5 6.5v11c0 1.7 3.1 3 7 3s7-1.3 7-3v-11 M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3',
  databases: 'M4 4.5h16v15H4z M4 9.5h16 M4 14.5h16 M10 9.5v10',
  observatories: 'M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  research_arm: 'M4 3.5v16.5h16.5 M8 16v-4 M12 16V8.5 M16 16v-6.5 M19.5 16V6',
  publications: 'M4 5h12.5v14H6a2 2 0 0 1-2-2z M16.5 9H20v8a2 2 0 0 1-2 2 M7 8.5h6.5 M7 12h6.5 M7 15.5h4',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M16.2 16.2 20 20',
  api: 'M12 3.5v10.5 M7.5 9.5 12 14l4.5-4.5 M5 19.5h14',
  cite: 'M5 7h5v5c0 3-1.6 5-4.5 6 M14 7h5v5c0 3-1.6 5-4.5 6',
  alerts: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z M10 20.5a2 2 0 0 0 4 0',
  ask: 'M4 5h16v11H9.5L5 19.5V16H4z M8 9h8 M8 12.5h5',
  advisory: 'M3.5 8h17v11.5h-17z M9 8V5.5h6V8 M3.5 13h17 M11 13v2h2v-2',
  corrections: 'M4.5 12a7.5 7.5 0 0 1 13.2-4.9 M18 3.5v4h-4 M19.5 12a7.5 7.5 0 0 1-13.2 4.9 M6 20.5v-4h4',
  cycle: 'M19.5 11.5a7.5 7.5 0 1 1-2.2-5.3 M19.5 4v5h-5',
  lock: 'M6.5 11h11v9h-11z M8.5 11V8a3.5 3.5 0 0 1 7 0v3 M12 14.5v2',
};
const SRC_ICON = { 'src-gazettes': 'gazette', 'src-regulators': 'court', 'src-registers': 'register', 'src-developers': 'developer', 'src-research': 'research' };
const USE_ICON = { 'use-search': 'search', 'use-api': 'api', 'use-cite': 'cite', 'use-alerts': 'alerts', 'use-ask': 'ask' };
const ARM_ICON = { databases: 'databases', observatories: 'observatories', research: 'research_arm', publications: 'publications' };

function Ic({ n, x, y, s = 24, cls = '' }) {
  return <path class={`ad-ic ${cls}`} d={IC[n]} transform={`translate(${x} ${y}) scale(${s / 24})`} />;
}

/* ---------------------------------------------------------------- geometry helpers */
/** An orthogonal path through the points, corners rounded with radius r. */
function orth(raw, r = 8) {
  const pts = raw.filter((p, i) => i === 0 || p[0] !== raw[i - 1][0] || p[1] !== raw[i - 1][1]);
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x, y] = pts[i];
    if (i < pts.length - 1) {
      const [px, py] = pts[i - 1], [nx, ny] = pts[i + 1];
      const l1 = Math.hypot(x - px, y - py), l2 = Math.hypot(nx - x, ny - y), k = Math.min(r, l1 / 2, l2 / 2);
      const ax = x - ((x - px) / l1) * k, ay = y - ((y - py) / l1) * k, bx = x + ((nx - x) / l2) * k, by = y + ((ny - y) / l2) * k;
      d += ` L${ax} ${ay} Q${x} ${y} ${bx} ${by}`;
    } else d += ` L${x} ${y}`;
  }
  return d;
}
/** Words into lines of at most `max` characters. */
function wrap(text, max) {
  const out = [];
  for (const w of String(text).split(' ')) {
    const last = out[out.length - 1];
    if (last && (last + ' ' + w).length <= max) out[out.length - 1] = last + ' ' + w; else out.push(w);
  }
  return out;
}
const chipW = (s, small) => (A.status[s].length * (small ? 5.6 : 6.4)) + (small ? 19 : 23);

/** A status chip drawn in SVG: the word and its shape (filled, half, ring), as on the rest of the site. */
function Chip({ s, x, y, end = false, small = false, dark = false }) {
  if (s !== 'live') return null;
  const w = chipW(s, small), h = small ? 14 : 17, x0 = end ? x - w : x, r = small ? 2.6 : 3.2, cx = x0 + (small ? 8 : 9.5), cy = y + h / 2;
  return (
    <g class={`ad-chip ad-chip--${s}${dark ? ' ad-chip--dark' : ''}${small ? ' ad-chip--sm' : ''}`} aria-hidden="true">
      <rect x={x0} y={y} width={w} height={h} rx={h / 2} />
      {s === 'live' && <circle cx={cx} cy={cy} r={r} class="ad-chip__dot" />}
      {s === 'build' && <g><circle cx={cx} cy={cy} r={r} class="ad-chip__ring" /><path d={`M${cx} ${cy - r} A${r} ${r} 0 0 0 ${cx} ${cy + r} Z`} class="ad-chip__dot" /></g>}
      {s === 'planned' && <circle cx={cx} cy={cy} r={r} class="ad-chip__ring" />}
      <text x={cx + r + (small ? 4 : 5)} y={cy + (small ? 3.1 : 3.5)}>{A.status[s]}</text>
    </g>
  );
}

/* ---------------------------------------------------------------- nodes */
function useNodeProps(ctx, id, box, label, extra = {}) {
  const tip = extra.tip ?? N[id]?.tip;
  const status = extra.status ?? N[id]?.status;
  const name = [label, status === 'live' && A.status[status], tip].filter(Boolean).join('. ');
  return {
    class: `ad-node ad-node--${extra.kind ?? 'box'}${ctx.active?.id === id ? ' is-on' : ''}`,
    'aria-label': name,
    onMouseEnter: () => ctx.show(id, box, label, status, tip),
    onMouseLeave: () => ctx.hide(id),
    onFocus: () => ctx.show(id, box, label, status, tip),
    onBlur: () => ctx.hide(id),
  };
}
function Node({ ctx, id, box, label, href, children, ...extra }) {
  const p = useNodeProps(ctx, id, box, label, extra);
  const ring = <rect class="ad-ring" x={box.x - 4} y={box.y - 4} width={box.w + 8} height={box.h + 8} rx={(extra.rx ?? 10) + 4} />;
  if (href) return <a href={href} {...p}>{ring}{children}</a>;
  return <g tabIndex={0} role="img" {...p} onClick={() => ctx.toggle(id, box, label, extra.status ?? N[id]?.status, extra.tip ?? N[id]?.tip)}>{ring}{children}</g>;
}

/** A plain box node: glyph tile, label (and a sub line), optional chip. */
function BoxNode({ ctx, id, x, y, w, h, icon, label, sub, status, href, max = 16, accent = false, tile = 30, chipBelow = false }) {
  const lines = wrap(label, max);
  const tx = x + 12 + tile + 11;
  const lh = 15.5, block = lines.length * lh + (sub ? 14 : 0) + (chipBelow && status ? 21 : 0);
  const ty = y + h / 2 - block / 2 + 11.5;
  return (
    <Node ctx={ctx} id={id} box={{ x, y, w, h }} label={label} href={href} status={status}>
      <rect class={`ad-box${accent ? ' ad-box--gate' : ''}`} x={x} y={y} width={w} height={h} rx="10" />
      <rect class={`ad-tile${accent ? ' ad-tile--gate' : ''}`} x={x + 12} y={y + h / 2 - tile / 2} width={tile} height={tile} rx="8" />
      <Ic n={icon} x={x + 12 + (tile - 18) / 2} y={y + h / 2 - 9} s={18} cls={accent ? 'ad-ic--gate' : ''} />
      <text class="ad-t-lbl" x={tx} y={ty}>{lines.map((l, i) => <tspan x={tx} dy={i ? lh : 0}>{l}</tspan>)}</text>
      {sub && <text class={`ad-t-sub${accent ? ' ad-t-sub--gate' : ''}`} x={tx} y={ty + (lines.length - 1) * lh + 15}>{sub}</text>}
      {status && chipBelow && <Chip s={status} x={tx} y={ty + (lines.length - 1) * lh + (sub ? 20 : 7)} small />}
      {status && !chipBelow && <Chip s={status} x={x + w - 10} y={y + h / 2 - 8.5} end />}
    </Node>
  );
}

function armFigure(id, f) {
  const live = f && !f.offline;
  const t = D.counts[id];
  if (live && id === 'databases' && f.databases) return [fill(t[0], { n: f.databases.n }), fill(t[1], { entries: nf.format(f.databases.entries) })];
  if (live && id === 'observatories' && f.observatories) return [fill(t[0], { n: f.observatories.n }), f.observatories.trackers ? fill(t[1], { trackers: f.observatories.trackers }) : ''];
  if (live && id === 'research' && f.research) return [fill(t[0], { n: f.research.n }), ''];
  if (live && id === 'publications' && f.publications?.n > 0) return [fill(t[0], { n: nf.format(f.publications.n) }), t[1]];
  return D.fallback[id];
}
/** "10 databases" → a big figure and its unit. */
function Figure({ text, x, y, big = 17, unit = 11 }) {
  const m = /^([\d,.]+)\s+(.*)$/.exec(text ?? '');
  if (!m) return <text class="ad-t-fig-u" x={x} y={y} style={`font-size:${unit + 1}px; font-weight:700; fill:#161A22`}>{text}</text>;
  return <text x={x} y={y}><tspan class="ad-t-fig" style={`font-size:${big}px`}>{m[1]}</tspan><tspan class="ad-t-fig-u" style={`font-size:${unit}px`} dx="4">{m[2]}</tspan></text>;
}

function ArmNode({ ctx, id, x, y, w, h, f, mini = false, narrow = false, narrowFull = false }) {
  const arm = ARM[id], [l1, l2] = armFigure(id, f);
  const label = arm.name, tip = D.armTips[id];
  const lines = narrow ? [label] : wrap(label, mini ? 11 : narrowFull ? 14 : 13);
  const c = arm.color;
  return (
    <Node ctx={ctx} id={`arm-${id}`} box={{ x, y, w, h }} label={label} href={arm.href} status={arm.status} tip={tip} kind="arm">
      <g style={`--c:${c}`}>
        <rect class="ad-box ad-box--arm" x={x} y={y} width={w} height={h} rx="10" />
        <path class="ad-arm-bar" d={`M${x} ${y + 10} a10 10 0 0 1 10 -10 h${w - 20} a10 10 0 0 1 10 10 v-6 h${-w} z`} transform={`translate(0 0)`} />
        {mini ? (
          <Fragment>
            <Ic n={ARM_ICON[id]} x={x + 10} y={y + 14} s={17} cls="ad-ic--arm" />
            {narrow ? <Chip s={arm.status} x={x + 34} y={y + 35} small /> : <Chip s={arm.status} x={x + w - 8} y={y + 14} end small />}
            <text class="ad-t-arm" style={narrow ? 'font-size:11.5px' : undefined} x={narrow ? x + 34 : x + 10} y={narrow ? y + 27 : y + 50}>{lines.map((l, i) => <tspan x={narrow ? x + 34 : x + 10} dy={i ? 14.5 : 0}>{l}</tspan>)}</text>
            <Figure text={l1} x={x + 10} y={narrow ? y + h - 14 : y + h - 13} big={15} unit={10} />
          </Fragment>
        ) : (
          <Fragment>
            <rect class="ad-tile ad-tile--arm" x={x + 12} y={y + 16} width="30" height="30" rx="8" />
            <Ic n={ARM_ICON[id]} x={x + 18} y={y + 22} s={18} cls="ad-ic--arm" />
            <text class="ad-t-num" x={x + 52} y={y + 27}>{arm.num}</text>
            <Chip s={arm.status} x={x + w - 10} y={y + 15} end small />
            <text class="ad-t-arm ad-t-arm--full" x={narrowFull ? x + 12 : x + 52} y={narrowFull ? y + 60 : y + 45}>{lines.map((l, i) => <tspan x={narrowFull ? x + 12 : x + 52} dy={i ? 16 : 0}>{l}</tspan>)}</text>
            <Figure text={l1} x={x + 12} y={y + h - 13} big={narrow ? 16 : 17} unit={11} />
            {l2 && !narrowFull && <text class="ad-t-fig2" x={x + w - 10} y={y + h - 13} text-anchor="end">{l2}</text>}
          </Fragment>
        )}
      </g>
    </Node>
  );
}

function CoreNode({ ctx, x, y, w, h, layout = 'full' }) {
  const n = N.core;
  const mini = layout !== 'full' && layout !== 'narrow';
  const gx = layout === 'full' ? x + w / 2 : layout === 'narrow' ? x + w - 62 : x + w - 58;
  const gy = layout === 'full' ? y + 165 : layout === 'narrow' ? y + 44 : y + h / 2;
  const sc = layout === 'full' ? 1 : layout === 'narrow' ? 0.62 : 0.5;
  const sat = [[-46, -34], [47, -36], [-42, 36], [45, 39], [0, -58]].map(([a, b]) => [gx + a * sc, gy + b * sc]);
  return (
    <Node ctx={ctx} id="core" box={{ x, y, w, h }} label={`${n.label}: ${n.sub}`} kind="core" rx={14}>
      <rect class="ad-core" x={x} y={y} width={w} height={h} rx="14" />
      <rect class="ad-core__glow" x={x} y={y} width={w} height={h} rx="14" />
      <g class="ad-graph" aria-hidden="true">
        {sat.map(([sx, sy]) => <line x1={gx} y1={gy} x2={sx} y2={sy} />)}
        <line x1={sat[0][0]} y1={sat[0][1]} x2={sat[4][0]} y2={sat[4][1]} class="ad-graph__weak" />
        <line x1={sat[1][0]} y1={sat[1][1]} x2={sat[3][0]} y2={sat[3][1]} class="ad-graph__weak" />
        <circle cx={gx} cy={gy} r={18 * sc} class="ad-graph__pulse" />
        {sat.map(([sx, sy]) => <circle cx={sx} cy={sy} r={5 * sc + 0.5} class="ad-graph__sat" />)}
        <circle cx={gx} cy={gy} r={8 * sc + 1} class="ad-graph__hub" />
      </g>
      {layout === 'full' && (
        <Fragment>
          <rect class="ad-tile ad-tile--core" x={x + 16} y={y + 18} width="34" height="34" rx="9" />
          <Ic n="core" x={x + 22} y={y + 24} s={22} cls="ad-ic--core" />
          <text class="ad-t-core" x={x + 16} y={y + 80}>{n.label}</text>
          <text class="ad-t-core-sub" x={x + 16} y={y + 98}>{n.sub}</text>
          {['core-records', 'core-links', 'core-search'].map((k, i) => (
            <g>
              <rect class="ad-cell" x={x + 12} y={y + 240 + i * 40} width={w - 24} height="32" rx="7" />
              <text class="ad-t-cell" x={x + 24} y={y + 260.5 + i * 40}>{N[k].label}</text>
              <Chip s={N[k].status} x={x + w - 20} y={y + 249 + i * 40} end small dark />
            </g>
          ))}
        </Fragment>
      )}
      {layout === 'narrow' && (
        <Fragment>
          <rect class="ad-tile ad-tile--core" x={x + 14} y={y + 16} width="32" height="32" rx="8" />
          <Ic n="core" x={x + 20} y={y + 22} s={20} cls="ad-ic--core" />
          <text class="ad-t-core" x={x + 58} y={y + 31}>{n.label}</text>
          <text class="ad-t-core-sub" x={x + 58} y={y + 48}>{n.sub}</text>
          {['core-records', 'core-links', 'core-search'].map((k, i) => {
            const cw = (w - 24 - 16) / 3, cx = x + 12 + i * (cw + 8);
            return (
              <g>
                <rect class="ad-cell" x={cx} y={y + 84} width={cw} height="52" rx="7" />
                <text class="ad-t-cell" x={cx + 9} y={y + 103}>{N[k].label}</text>
                <Chip s={N[k].status} x={cx + 9} y={y + 112} small dark />
              </g>
            );
          })}
        </Fragment>
      )}
      {mini && (
        <Fragment>
          <rect class="ad-tile ad-tile--core" x={x + 14} y={y + h / 2 - 17} width="34" height="34" rx="9" />
          <Ic n="core" x={x + 20} y={y + h / 2 - 11} s={22} cls="ad-ic--core" />
          <text class="ad-t-core ad-t-core--mini" x={x + 60} y={y + h / 2 - 2}>{n.label}</text>
          <text class="ad-t-core-sub" x={x + 60} y={y + h / 2 + 15}>{n.sub}</text>
        </Fragment>
      )}
    </Node>
  );
}

function Wire({ d, kind = '', arrow = true, uid, flow = true, i = 0 }) {
  return (
    <Fragment>
      <path class={`ad-wire ${kind}`} d={d} marker-end={arrow ? `url(#${uid}-arr${kind.includes('dash') ? 'd' : ''})` : undefined} style={`--i:${i}`} />
      {flow && <path class={`ad-flow ${kind}`} d={d} />}
    </Fragment>
  );
}

/** A record travelling along a path; every `dur` seconds, starting at `begin`. Decorative. */
function Traveller({ d, dur = 9, begin = 0, end = 0.82, cls = '' }) {
  const t = `0;0.04;${end - 0.04};${end};1`;
  return (
    <circle r="4.2" class={`ad-dot ${cls}`} opacity="0">
      <animateMotion path={d} dur={`${dur}s`} begin={`${begin}s`} repeatCount="indefinite" keyPoints="0;1;1" keyTimes={`0;${end};1`} calcMode="linear" />
      <animate attributeName="opacity" values="0;1;1;0;0" keyTimes={t} dur={`${dur}s`} begin={`${begin}s`} repeatCount="indefinite" />
    </circle>
  );
}

function Defs({ uid }) {
  return (
    <defs>
      <marker id={`${uid}-arr`} viewBox="0 0 10 10" refX="8.6" refY="5" markerWidth="7.5" markerHeight="7.5" orient="auto-start-reverse" markerUnits="userSpaceOnUse"><path d="M0.5 1 L9 5 L0.5 9 L2.6 5 z" class="ad-arrow" /></marker>
      <marker id={`${uid}-arrd`} viewBox="0 0 10 10" refX="8.6" refY="5" markerWidth="7.5" markerHeight="7.5" orient="auto-start-reverse" markerUnits="userSpaceOnUse"><path d="M0.5 1 L9 5 L0.5 9 L2.6 5 z" class="ad-arrow ad-arrow--dash" /></marker>
      <pattern id={`${uid}-hatch`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="#F6F3EC" /><line x1="0" y1="0" x2="0" y2="7" stroke="#B23B2E" stroke-width="2.6" stroke-opacity=".62" /></pattern>
      <radialGradient id={`${uid}-core`} cx="50%" cy="35%" r="75%"><stop offset="0" stop-color="#2A3040" /><stop offset="1" stop-color="#161A22" /></radialGradient>
    </defs>
  );
}

/** Column headings: a numbered marker and a name. */
function Head({ n, x, y, label, end = false }) {
  return (
    <g class="ad-head" aria-hidden="true">
      <circle cx={x + 9} cy={y - 4} r="9" />
      <text class="ad-head__n" x={x + 9} y={y - 0.6} text-anchor="middle">{n}</text>
      <text class="ad-head__t" x={x + 25} y={y}>{label}</text>
    </g>
  );
}

function Firewall({ uid, x, y, w, h, vertical = false, ctx, labelX, labelY }) {
  const lx = labelX ?? x + w / 2, ly = labelY ?? y + h / 2;
  const box = { x, y, w, h };
  return (
    <Node ctx={ctx} id="firewall" box={box} label={N.firewall.label} kind="fw" rx={2}>
      <rect x={x} y={y} width={w} height={h} fill={`url(#${uid}-hatch)`} class="ad-fw" />
      <g transform={vertical ? `rotate(-90 ${lx} ${ly})` : undefined}>
        <rect class="ad-fw__tag" x={lx - 46} y={ly - 10} width="92" height="20" rx="3" />
        <Ic n="lock" x={lx - 39} y={ly - 6.5} s={13} cls="ad-ic--fw" />
        <text class="ad-fw__t" x={lx - 22} y={ly + 3.8}>{D.firewall}</text>
      </g>
    </Node>
  );
}

function AiOff({ x, y, end = true }) {
  const w = 58, x0 = end ? x - w : x;
  return (
    <g class="ad-aioff" aria-hidden="true">
      <title>{D.aiOffTip}</title>
      <rect x={x0} y={y} width={w} height="18" rx="9" />
      <circle cx={x0 + 10} cy={y + 9} r="3.4" class="ad-aioff__dot" />
      <line x1={x0 + 7.6} y1={y + 11.4} x2={x0 + 12.4} y2={y + 6.6} class="ad-aioff__x" />
      <text x={x0 + 18} y={y + 12.6}>{D.aiOff}</text>
    </g>
  );
}

/* ---------------------------------------------------------------- full, wide (1220 × 650) */
function FullWide({ ctx, f, uid }) {
  const srcY = [64, 140, 216, 292, 368].map((y) => ({ y, cy: y + 31 }));
  const steps = { collect: [80, 56], check: [160, 56], classify: [240, 56], gate: [322, 72] };
  const armY = [56, 154, 252, 350].map((y) => ({ y, cy: y + 46 }));
  const useY = [60, 135, 210, 285, 360].map((y) => ({ y, cy: y + 31 }));
  const CX = 341, collectCy = 108, gateCy = 358, coreCy = 247;
  const journey = (si, ai, ui) => orth([[170, srcY[si].cy], [193, srcY[si].cy], [193, collectCy], [236, collectCy], [CX, collectCy], [CX, gateCy], [446, gateCy], [512, gateCy], [607, gateCy], [607, coreCy], [702, coreCy], [725, coreCy], [725, armY[ai].cy], [958, armY[ai].cy], [981, armY[ai].cy], [981, useY[ui].cy], [1004, useY[ui].cy]]);
  const loop = 'M236 48 H446 a20 20 0 0 1 20 20 V426 a20 20 0 0 1 -20 20 H236 a20 20 0 0 1 -20 -20 V68 a20 20 0 0 1 20 -20 z';
  return (
    <g>
      <Head n="1" x={0} y={18} label={D.cols.sources} />
      <Head n="2" x={216} y={18} label={D.cols.cycle} />
      <Head n="3" x={512} y={18} label={D.cols.core} />
      <Head n="4" x={748} y={18} label={D.cols.arms} />
      <Head n="5" x={1004} y={18} label={D.cols.use} />

      {/* the platform boundary: everything aipolicy runs; sources outside on the left, Advisory outside below */}
      <rect class="ad-boundary" x="204" y="34" width="1012" height="492" rx="18" />
      <g class="ad-boundary__tag" aria-hidden="true"><rect x="220" y="25.5" width="118" height="17" rx="8.5" /><text x="279" y="37.5" text-anchor="middle">aipolicy platform</text></g>

      {/* the monthly cycle: a loop around collection and checking */}
      <Node ctx={ctx} id="cycle" box={{ x: 216, y: 48, w: 250, h: 398 }} label={N.cycle.label} kind="cycle" rx={20}>
        <path class="ad-loop" d={loop} />
        <path class="ad-loop__run" d={loop} />
        {[[341, 48, 0], [466, 247, 90], [341, 446, 180], [216, 247, 270]].map(([x, y, r]) => <path class="ad-loop__chev" d="M-5 -5 L1.5 0 L-5 5" transform={`translate(${x} ${y}) rotate(${r})`} />)}
        <g class="ad-loop__tag"><rect x="236" y="437" width="92" height="18" rx="9" /><Ic n="cycle" x={243} y={440} s={12} cls="ad-ic--loop" /><text x="259" y="449.5">every month</text></g>
      </Node>
      <AiOff x={456} y={58} />

      {SRC.map((id, i) => <Wire uid={uid} d={orth([[170, srcY[i].cy], [193, srcY[i].cy], [193, collectCy], [236, collectCy]])} arrow={i === 0} i={i * 0.05} />)}
      <Wire uid={uid} d={`M${CX} 136 V160`} i={0.3} /><Wire uid={uid} d={`M${CX} 216 V240`} i={0.35} /><Wire uid={uid} d={`M${CX} 296 V322`} i={0.4} />
      <Wire uid={uid} d={`M446 ${gateCy} H512`} i={0.45} />
      {armY.map((a, i) => <Wire uid={uid} d={orth([[702, coreCy], [725, coreCy], [725, a.cy], [748, a.cy]])} i={0.55 + i * 0.03} />)}
      {armY.map((a, i) => <Wire uid={uid} d={orth([[958, a.cy], [981, a.cy], [981, 210 + 31]])} arrow={false} i={0.7} />)}
      {useY.map((u, i) => <Wire uid={uid} d={orth([[981, 241], [981, u.cy], [1004, u.cy]])} i={0.75 + i * 0.03} />)}
      <Wire uid={uid} d="M607 466 V430" i={0.8} />
      <Wire uid={uid} kind="ad-wire--dash" d={orth([[1030, 422], [1030, 488], [687, 488]])} flow={false} />
      <text class="ad-t-note" x="860" y="481" text-anchor="middle" aria-hidden="true">corrections from readers</text>
      <Wire uid={uid} kind="ad-wire--dash ad-wire--pub" d="M1150 422 V566" flow={false} />
      <text class="ad-t-note" x="1142" y="508" text-anchor="end" aria-hidden="true">{D.publishedOnly}</text>

      {SRC.map((id, i) => <BoxNode ctx={ctx} id={id} x={0} y={srcY[i].y} w={170} h={62} icon={SRC_ICON[id]} label={N[id].label} max={13} />)}
      <BoxNode ctx={ctx} id="collect" x={236} y={steps.collect[0]} w={210} h={56} icon="collect" label={N.collect.label} sub="from every listed source" />
      <BoxNode ctx={ctx} id="check" x={236} y={steps.check[0]} w={210} h={56} icon="check" label={N.check.label} sub={N.check.sub} />
      <BoxNode ctx={ctx} id="classify" x={236} y={steps.classify[0]} w={210} h={56} icon="tag" label={N.classify.label} sub="on every record" />
      <BoxNode ctx={ctx} id="gate" x={236} y={steps.gate[0]} w={210} h={72} icon="gate" label={N.gate.label} sub="before publication" accent tile={34} max={20} />
      <CoreNode ctx={ctx} x={512} y={64} w={190} h={366} />
      <BoxNode ctx={ctx} id="corrections" x={527} y={466} w={160} h={44} icon="corrections" label={N.corrections.label} href={N.corrections.href} tile={26} />
      {ARM_IDS.map((id, i) => <ArmNode ctx={ctx} id={id} x={748} y={armY[i].y} w={210} h={92} f={f} />)}
      {USE.map((id, i) => <BoxNode ctx={ctx} id={id} x={1004} y={useY[i].y} w={196} h={62} icon={USE_ICON[id]} label={N[id].label} sub={N[id].sub} status={N[id].status} href={N[id].href} chipBelow max={16} tile={28} />)}

      <Firewall uid={uid} ctx={ctx} x={740} y={520} w={476} h={12} />
      <Node ctx={ctx} id="advisory" box={{ x: 740, y: 566, w: 476, h: 70 }} label={N.advisory.label} href={N.advisory.href}>
        <rect class="ad-box ad-box--adv" x="740" y="566" width="476" height="70" rx="10" />
        <rect class="ad-tile" x="754" y="585" width="32" height="32" rx="8" />
        <Ic n="advisory" x={761} y={592} s={18} />
        <text class="ad-t-lbl" x="798" y="597">{N.advisory.label}</text>
        <text class="ad-t-sub" x="798" y="613">{N.advisory.sub}</text>
        <text class="ad-t-cell2" x="960" y="592">On request</text><Chip s="live" x={1206} y={581} end small />
        <text class="ad-t-cell2" x="960" y="618">Reviews of deployed AI</text><Chip s="build" x={1206} y={607} end small />
      </Node>

      <g class="ad-fx" aria-hidden="true">
        <Traveller d={journey(0, 0, 0)} begin={0.6} />
        <Traveller d={journey(3, 1, 2)} begin={3.6} />
        <Traveller d={journey(1, 2, 4)} begin={6.6} />
        <Traveller d={journey(4, 3, 1)} begin={2.1} cls="ad-dot--b" />
        <circle r="3.2" class="ad-dot ad-dot--loop"><animateMotion path={loop} dur="14s" repeatCount="indefinite" /></circle>
      </g>
    </g>
  );
}

/* ---------------------------------------------------------------- full, narrow (360 × 1372) */
function FullNarrow({ ctx, f, uid }) {
  const srcPos = [[0, 26], [192, 26], [0, 84], [192, 84], [0, 142]];
  const CX = 180;
  const stepY = { collect: 284, check: 344, classify: 404, gate: 464 };
  const coreY = 604, coreH = 152;
  const armPos = [[16, 800], [192, 800], [16, 920], [192, 920]];
  const useTop = 1080, usePos = [0, 1, 2, 3, 4, 5].map((i) => [i % 2 ? 192 : 16, useTop + Math.floor(i / 2) * 58]);
  const loop = 'M36 256 H324 a20 20 0 0 1 20 20 V528 a20 20 0 0 1 -20 20 H36 a20 20 0 0 1 -20 -20 V276 a20 20 0 0 1 20 -20 z';
  const journey = (si, ai) => {
    const [sx, sy] = srcPos[si], side = sx === 0 ? 168 : 192, [ax, ay] = armPos[ai];
    return orth([[side, sy + 24], [CX, sy + 24], [CX, stepY.gate + 29], [CX, coreY + 70], [CX, ay + 54], [ax === 16 ? 168 : 192, ay + 54]]);
  };
  return (
    <g>
      <Head n="1" x={16} y={14} label={D.cols.sources} />
      {srcPos.map(([x, y], i) => <Wire uid={uid} d={orth([[x === 0 ? 168 : 192, y + 24], [CX, y + 24], [CX, stepY.collect]])} arrow={i === 0} i={i * 0.04} />)}
      <rect class="ad-boundary" x="4" y="214" width="352" height="1056" rx="16" />
      <g class="ad-boundary__tag" aria-hidden="true"><rect x="18" y="205.5" width="118" height="17" rx="8.5" /><text x="77" y="217.5" text-anchor="middle">aipolicy platform</text></g>
      <Head n="2" x={16} y={246} label={D.cols.cycle} />
      <Node ctx={ctx} id="cycle" box={{ x: 16, y: 256, w: 328, h: 292 }} label={N.cycle.label} kind="cycle" rx={20}>
        <path class="ad-loop" d={loop} />
        <path class="ad-loop__run" d={loop} />
        {[[180, 256, 0], [344, 402, 90], [180, 548, 180], [16, 402, 270]].map(([x, y, r]) => <path class="ad-loop__chev" d="M-5 -5 L1.5 0 L-5 5" transform={`translate(${x} ${y}) rotate(${r})`} />)}
        <g class="ad-loop__tag"><rect x="36" y="539" width="92" height="18" rx="9" /><Ic n="cycle" x={43} y={542} s={12} cls="ad-ic--loop" /><text x="59" y="551.5">every month</text></g>
      </Node>
      <AiOff x={334} y={238} />
      <Wire uid={uid} d={`M${CX} 332 V344`} i={0.3} /><Wire uid={uid} d={`M${CX} 392 V404`} i={0.33} /><Wire uid={uid} d={`M${CX} 452 V464`} i={0.36} />
      <Wire uid={uid} d={`M${CX} 522 V${coreY}`} i={0.4} />
      <Head n="3" x={16} y={590} label={D.cols.core} />
      <Wire uid={uid} d={`M${CX} ${coreY + coreH} V${armPos[2][1] + 54}`} arrow={false} i={0.5} />
      {armPos.map(([x, y], i) => <Wire uid={uid} d={orth([[CX, y + 54], [x === 16 ? 168 : 192, y + 54]])} i={0.55} />)}
      <Head n="4" x={16} y={786} label={D.cols.arms} />
      <Wire uid={uid} d={`M${CX} ${armPos[2][1] + 54} V${usePos[4][1] + 24}`} arrow={false} i={0.65} />
      {usePos.slice(0, 5).map(([x, y], i) => <Wire uid={uid} d={orth([[CX, y + 24], [x === 16 ? 168 : 192, y + 24]])} i={0.7} />)}
      <Head n="5" x={16} y={1066} label={D.cols.use} />
      <Wire uid={uid} kind="ad-wire--dash" d={orth([[344, usePos[5][1] + 24], [350, usePos[5][1] + 24], [350, coreY + 50], [344, coreY + 50]], 5)} flow={false} />
      <Wire uid={uid} kind="ad-wire--dash ad-wire--pub" d={`M${CX} ${usePos[5][1] + 48} V1314`} flow={false} />
      <text class="ad-t-note" x={CX + 9} y="1300" aria-hidden="true">{D.publishedOnly}</text>

      {srcPos.map(([x, y], i) => <BoxNode ctx={ctx} id={SRC[i]} x={x} y={y} w={168} h={48} icon={SRC_ICON[SRC[i]]} label={N[SRC[i]].short} tile={26} />)}
      <BoxNode ctx={ctx} id="collect" x={32} y={stepY.collect} w={296} h={48} icon="collect" label={N.collect.label} sub="from every listed source" tile={28} />
      <BoxNode ctx={ctx} id="check" x={32} y={stepY.check} w={296} h={48} icon="check" label={N.check.label} sub={N.check.sub} tile={28} />
      <BoxNode ctx={ctx} id="classify" x={32} y={stepY.classify} w={296} h={48} icon="tag" label={N.classify.label} sub="on every record" tile={28} />
      <BoxNode ctx={ctx} id="gate" x={32} y={stepY.gate} w={296} h={58} icon="gate" label={N.gate.label} sub="before publication" accent tile={32} max={24} />
      <CoreNode ctx={ctx} x={16} y={coreY} w={328} h={coreH} layout="narrow" />
      {ARM_IDS.map((id, i) => <ArmNode ctx={ctx} id={id} x={armPos[i][0]} y={armPos[i][1]} w={152} h={108} f={f} narrowFull />)}
      {USE.map((id, i) => <BoxNode ctx={ctx} id={id} x={usePos[i][0]} y={usePos[i][1]} w={152} h={48} icon={USE_ICON[id]} label={N[id].short ?? N[id].label} status={N[id].status} href={N[id].href} chipBelow tile={24} max={14} />)}
      <BoxNode ctx={ctx} id="corrections" x={usePos[5][0]} y={usePos[5][1]} w={152} h={48} icon="corrections" label={N.corrections.label} href={N.corrections.href} status={N.corrections.status} chipBelow tile={24} />

      <Firewall uid={uid} ctx={ctx} x={4} y={1264} w={352} h={12} />
      <Node ctx={ctx} id="advisory" box={{ x: 16, y: 1314, w: 328, h: 84 }} label={N.advisory.label} href={N.advisory.href}>
        <rect class="ad-box ad-box--adv" x="16" y="1314" width="328" height="84" rx="10" />
        <rect class="ad-tile" x="30" y="1328" width="30" height="30" rx="8" />
        <Ic n="advisory" x={36} y={1334} s={18} />
        <text class="ad-t-lbl" x="72" y="1341">{N.advisory.label}</text>
        <text class="ad-t-sub" x="72" y="1356">{N.advisory.sub}</text>
        <text class="ad-t-cell2" x="30" y="1384">On request</text><Chip s="live" x={112} y={1373} small />
        <text class="ad-t-cell2" x="172" y="1384">Reviews</text><Chip s="build" x={228} y={1373} small />
      </Node>

      <g class="ad-fx" aria-hidden="true">
        <Traveller d={journey(0, 0)} begin={0.4} />
        <Traveller d={journey(3, 3)} begin={3.4} />
        <Traveller d={journey(2, 1)} begin={6.4} cls="ad-dot--b" />
        <circle r="3.2" class="ad-dot ad-dot--loop"><animateMotion path={loop} dur="14s" repeatCount="indefinite" /></circle>
      </g>
    </g>
  );
}

/* ---------------------------------------------------------------- mini (hero): wide 440 × 470, narrow 350 × 650 */
function Mini({ ctx, f, uid, narrow }) {
  const W = narrow ? 350 : 440, CX = W / 2;
  const L = narrow
    ? { srcH: 92, icons: [0, 1, 2, 3, 4].map((i) => [16 + i * 71, 44]), cyc: [112, 96], pipeY: 168, core: [224, 66], armTop: 318, armW: 163, armH: 90, armPos: [[0, 318], [187, 318], [0, 420], [187, 420]], use: [544, 62], fw: 'h', adv: [638, 46] }
    : { srcH: 62, icons: [0, 1, 2, 3, 4].map((i) => [176 + i * 52, 14]), cyc: [86, 96], pipeY: 140, core: [206, 66], armTop: 300, armW: 104, armH: 104, armPos: [0, 1, 2, 3].map((i) => [i * 112, 300]), use: [432, 62], fw: 'v', adv: [432, 62] };
  const [cy0, cyH] = L.cyc, [coY, coH] = L.core, [uY, uH] = L.use;
  const pipe = narrow
    ? { collect: [14, 92], check: [122, 86], gate: [224, 112] }
    : { collect: [14, 110], check: [142, 110], gate: [270, 156] };
  const armCx = L.armPos.map(([x]) => x + L.armW / 2);
  const useW = narrow ? W : 304;
  const armToUse = narrow
    ? L.armPos.map(([x, y]) => orth([[x === 0 ? L.armW : 187, y + L.armH / 2], [CX, y + L.armH / 2], [CX, uY]]))
    : armCx.map((x) => orth([[x, L.armTop + L.armH], [x, L.armTop + L.armH + 13], [useW / 2, L.armTop + L.armH + 13], [useW / 2, uY]]));
  const coreToArm = narrow
    ? L.armPos.map(([x, y]) => orth([[CX, coY + coH], [CX, y + L.armH / 2], [x === 0 ? L.armW : 187, y + L.armH / 2]]))
    : armCx.map((x) => orth([[CX, coY + coH], [CX, coY + coH + 13], [x, coY + coH + 13], [x, L.armTop]]));
  const pIcon = { collect: 'collect', check: 'check', gate: 'gate' };
  const pLabel = { collect: N.collect.label, check: N.check.label, gate: N.gate.label };
  const journey = (k) => {
    const [ix] = L.icons[k];
    const head = [[ix + 17, L.icons[k][1] + 34], [ix + 17, L.srcH + 8], [CX, L.srcH + 8], [CX, cy0]];
    return orth(head) + ' ' + orth([[CX, cy0], [CX, coY + coH / 2]]).replace(/^M[^L]*/, '');
  };
  return (
    <g>
      {/* 1 sources (outside) */}
      <Node ctx={ctx} id="sources" box={{ x: 0, y: 0, w: W, h: L.srcH }} label={N.sources.label} rx={12}>
        <rect class="ad-band ad-band--src" x="0" y="0" width={W} height={L.srcH} rx="12" />
        <text class="ad-t-band" x="16" y={narrow ? 26 : 28}>{N.sources.label}</text>
        <text class="ad-t-sub" x="16" y={narrow ? 26 : 45} dx={narrow ? 64 : 0}>public &amp; free only</text>
        {SRC.map((id, i) => <g><rect class="ad-tile" x={L.icons[i][0]} y={L.icons[i][1]} width="34" height="34" rx="9" /><Ic n={SRC_ICON[id]} x={L.icons[i][0] + 8} y={L.icons[i][1] + 8} s={18} /></g>)}
      </Node>
      <Wire uid={uid} d={`M${CX} ${L.srcH} V${cy0}`} i={0.1} />

      {/* 2 the monthly cycle with its checkpoint */}
      <Node ctx={ctx} id="cycle" box={{ x: 0, y: cy0, w: W, h: cyH }} label={N.cycle.label} rx={12}>
        <rect class="ad-band" x="0" y={cy0} width={W} height={cyH} rx="12" />
        <path class="ad-loop__run ad-loop__run--band" d={`M12 ${cy0} H${W - 12} a12 12 0 0 1 12 12 V${cy0 + cyH - 12} a12 12 0 0 1 -12 12 H12 a12 12 0 0 1 -12 -12 V${cy0 + 12} a12 12 0 0 1 12 -12 z`} />
        <g class="ad-spin" style={`transform-origin:31px ${cy0 + 29}px`}><rect class="ad-tile ad-tile--loop" x="14" y={cy0 + 12} width="34" height="34" rx="17" /><Ic n="cycle" x={22} y={cy0 + 20} s={18} cls="ad-ic--loop" /></g>
        <text class="ad-t-band" x="58" y={cy0 + 34}>{N.cycle.label}</text>
        <AiOff x={narrow ? W - 14 : 168} y={cy0 + 21} end={!!narrow} />
        {['collect', 'check', 'gate'].map((k, i) => {
          const [x, w] = pipe[k], y = L.pipeY;
          return (
            <g>
              {i > 0 && <Wire uid={uid} d={`M${pipe[['collect', 'check'][i - 1]][0] + pipe[['collect', 'check'][i - 1]][1]} ${y + 14} H${x}`} i={0.2 + i * 0.05} />}
              <rect class={`ad-pill${k === 'gate' ? ' ad-pill--gate' : ''}`} x={x} y={y} width={w} height="28" rx="14" />
              <Ic n={pIcon[k]} x={x + 8} y={y + 6} s={16} cls={k === 'gate' ? 'ad-ic--gate' : ''} />
              <text class={`ad-t-pill${k === 'gate' ? ' ad-t-pill--gate' : ''}`} x={x + 28} y={y + 18}>{pLabel[k]}</text>
            </g>
          );
        })}
      </Node>
      <Wire uid={uid} d={`M${CX} ${cy0 + cyH} V${coY}`} i={0.3} />

      {/* 3 the core */}
      <CoreNode ctx={ctx} x={0} y={coY} w={W} h={coH} layout="mini" />

      {/* 4 the four arms */}
      {coreToArm.map((d, i) => <Wire uid={uid} d={d} i={0.45 + i * 0.03} />)}
      {ARM_IDS.map((id, i) => <ArmNode ctx={ctx} id={id} x={L.armPos[i][0]} y={L.armPos[i][1]} w={L.armW} h={L.armH} f={f} mini narrow={narrow} />)}
      {armToUse.map((d, i) => <Wire uid={uid} d={d} arrow={narrow ? i === 2 : i === 1} i={0.6} />)}

      {/* 5 what you can use, and Advisory outside the firewall */}
      <Node ctx={ctx} id="use" box={{ x: 0, y: uY, w: useW, h: uH }} label={N.use.label} rx={12}>
        <rect class="ad-band" x="0" y={uY} width={useW} height={uH} rx="12" />
        <text class="ad-t-band" x="16" y={uY + 26}>{N.use.label}</text>
        {USE.map((id, i) => <g><Ic n={USE_ICON[id]} x={16 + i * 30} y={uY + 34} s={17} cls={N[id].status === 'build' ? 'ad-ic--build' : ''} /></g>)}
      </Node>
      {L.fw === 'v'
        ? <Firewall uid={uid} ctx={ctx} x={314} y={uY - 6} w={12} h={uH + 12} vertical labelX={320} labelY={uY + uH / 2} />
        : <Firewall uid={uid} ctx={ctx} x={0} y={uY + uH + 12} w={W} h={10} />}
      {(() => {
        const [ax, ay, aw, ah] = narrow ? [0, L.adv[0], W, L.adv[1]] : [336, uY, W - 336, uH];
        return (
          <Node ctx={ctx} id="advisory" box={{ x: ax, y: ay, w: aw, h: ah }} label={N.advisory.label} href={N.advisory.href} rx={12}>
            <rect class="ad-band ad-band--adv" x={ax} y={ay} width={aw} height={ah} rx="12" />
            <Ic n="advisory" x={ax + 12} y={narrow ? ay + 14 : ay + 12} s={17} />
            <text class="ad-t-band" x={narrow ? ax + 38 : ax + 12} y={narrow ? ay + 27 : ay + 46}>{N.advisory.label}</text>
            {narrow && <text class="ad-t-sub" x={ax + 110} y={ay + 27}>{N.advisory.sub}</text>}
          </Node>
        );
      })()}

      <g class="ad-fx" aria-hidden="true">
        <Traveller d={journey(0)} dur={7} begin={0.4} end={0.9} />
        <Traveller d={journey(3)} dur={7} begin={2.7} end={0.9} />
        <Traveller d={journey(1)} dur={7} begin={5} end={0.9} cls="ad-dot--b" />
        {coreToArm.map((d, i) => <Traveller d={d} dur={7} begin={1.0 + i * 0.12} end={0.5} cls="ad-dot--s" />)}
      </g>
    </g>
  );
}

/* ---------------------------------------------------------------- the list (same content, structured) */
function ArchList({ f, id }) {
  const fig = (aid) => armFigure(aid, f).filter(Boolean).join(' · ');
  return (
    <ol class="ad-list" aria-labelledby={id}>
      {A.layers.map((l) => (
        <li>
          <p class="ad-list__h"><span class="ad-list__n">{l.num}</span> {l.name}{l.sub ? ` · ${l.sub}` : ''}</p>
          <p class="ad-list__t">{brandify(l.text)}</p>
          {l.id === 'arms' ? (
            <ul>
              {A.arms.map((a) => (
                <li><a href={a.href}>{a.name}</a> <Status s={a.status} /> <span class="ad-list__f">{fig(a.id)}</span><span class="ad-list__s">{brandify(D.armTips[a.id])}</span></li>
              ))}
            </ul>
          ) : (
            <ul>
              {(l.items ?? []).filter(shown).map((it) => <li>{it.href ? <a href={it.href}>{brandify(it.label)}</a> : brandify(it.label)} <Status s={it.status} /></li>)}
              {l.id === 'checking' && <li>{N.gate.label}: {N.gate.tip}</li>}
            </ul>
          )}
        </li>
      ))}
      <li>
        <p class="ad-list__h"><span class="ad-list__n">—</span> {A.advisory.name} · {A.advisory.kicker}</p>
        <p class="ad-list__t">{brandify(A.advisory.text)} <strong>{A.advisory.firewall}.</strong> {brandify(A.advisory.firewallText)}</p>
        <ul>{A.advisory.items.filter(shown).map((it) => <li>{it.label} <Status s={it.status} /></li>)}</ul>
      </li>
    </ol>
  );
}

/* ---------------------------------------------------------------- the component */
let seq = 0;
export default function ArchDiagram({ variant = 'full', id = 'architecture' }) {
  const f = useFigures();
  const [uidBase] = useState(() => `ad${variant}${++seq}`);
  const [active, setActive] = useState(null);
  const [paused, setPaused] = useState(false);
  const [list, setList] = useState(false);
  const root = useRef(null);
  const pin = useRef(false);

  const ctx = {
    active,
    show: (nid, box, label, status, tip) => { pin.current = false; setActive({ id: nid, box, label, status, tip }); },
    hide: (nid) => { if (!pin.current) setActive((a) => (a?.id === nid ? null : a)); },
    toggle: (nid, box, label, status, tip) => { pin.current = true; setActive((a) => (a?.id === nid && a.pinned ? null : { id: nid, box, label, status, tip, pinned: true })); },
  };

  // Pause when off screen or when asked; the SVG animations and the CSS ones together.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const apply = (run) => el.querySelectorAll('svg').forEach((s) => { try { run ? s.unpauseAnimations() : s.pauseAnimations(); } catch {} });
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { apply(false); return; }
    let visible = true;
    const sync = () => apply(visible && !paused);
    sync();
    if (!('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }, { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, [paused]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { pin.current = false; setActive(null); } };
    const onDoc = (e) => { if (pin.current && root.current && !root.current.contains(e.target)) { pin.current = false; setActive(null); } };
    document.addEventListener('keydown', onKey);
    document.addEventListener('click', onDoc);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('click', onDoc); };
  }, []);

  const svg = (layout, W, H, body) => {
    const uid = `${uidBase}${layout}`;
    const tip = active && active.layout === layout ? active : active && !active.layout ? { ...active } : null;
    const ctxL = { ...ctx, show: (...a) => { ctx.show(...a); setActive((s) => s && { ...s, layout }); }, toggle: (...a) => { ctx.toggle(...a); setActive((s) => s && { ...s, layout }); } };
    return (
      <div class={`ad-canvas ad-canvas--${layout}`} style={`aspect-ratio:${W} / ${H}`}>
        <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label={D.label} class="ad-svg">
          <Defs uid={uid} />
          {body(ctxL, uid)}
        </svg>
        {tip && tip.layout === layout && <Tip a={tip} W={W} H={H} />}
      </div>
    );
  };

  const live = f && !f.offline;
  if (variant === 'mini') {
    return (
      <div class={`ad ad--mini${paused ? ' is-paused' : ''}`} data-no-justify ref={root} data-ad={f ? (f.offline ? 'offline' : 'live') : 'loading'}>
        {svg('mini-wide', 440, 500, (c, uid) => <Mini ctx={c} f={f} uid={uid} />)}
        {svg('mini-narrow', 350, 686, (c, uid) => <Mini ctx={c} f={f} uid={uid} narrow />)}
        <p class="ad-mini__foot">
          <a class="ad-mini__cta" href={`#${id}`} onClick={(e) => {
            const t = document.getElementById(id);
            if (!t) return;
            e.preventDefault();
            t.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
            history.replaceState(null, '', `#${id}`);
          }}>{D.cta} <span aria-hidden="true">↓</span></a>
          <button type="button" class="ad-pause" aria-pressed={paused ? 'true' : 'false'} onClick={() => setPaused((p) => !p)}>
            <span aria-hidden="true" class="ad-pause__i">{paused ? '▶' : '❚❚'}</span><span class="visually-hidden">{paused ? D.play : D.pause}</span>
          </button>
        </p>
      </div>
    );
  }

  const listId = `${id}-list-h`;
  return (
    <section class={`ad ad--full${paused ? ' is-paused' : ''}`} id={id} aria-labelledby={`${id}-title`} ref={root} data-no-justify data-ad={f ? (f.offline ? 'offline' : 'live') : 'loading'}>
      <div class="ad__wrap">
        <header class="ad__head">
          <p class="ad__eyebrow"><span class="ad__dot" aria-hidden="true"></span>{D.eyebrow}</p>
          <h2 class="ad__title" id={`${id}-title`}>{D.title}</h2>
          <p class="ad__lede">{brandify(D.lede)}</p>
        </header>
        <div class="ad__bar">
          <ul class="ad__legend" aria-label={A.legend.label}>
            {['live'].map((s) => <li><Status s={s} /><span>{A.legend[s]}</span></li>)}
          </ul>
          <div class="ad__tools">
            <button type="button" class="ad-btn" aria-pressed={paused ? 'true' : 'false'} onClick={() => setPaused((p) => !p)}>
              <span aria-hidden="true" class="ad-pause__i">{paused ? '▶' : '❚❚'}</span>{paused ? D.play : D.pause}
            </button>
            <button type="button" class="ad-btn" aria-expanded={list ? 'true' : 'false'} aria-controls={`${id}-list`} onClick={() => setList((v) => !v)}>
              <span aria-hidden="true" class="ad-btn__i">≡</span>{list ? D.hideList : D.showList}
            </button>
          </div>
        </div>
        <div class="ad__stage">
          {svg('full-wide', 1220, 650, (c, uid) => <FullWide ctx={c} f={f} uid={uid} />)}
          {svg('full-narrow', 360, 1404, (c, uid) => <FullNarrow ctx={c} f={f} uid={uid} />)}
        </div>
        <div id={`${id}-list`} class={list ? 'ad__listwrap is-open' : 'ad__listwrap visually-hidden'}>
          <h3 class="ad__listh" id={listId}>{D.listTitle}</h3>
          <ArchList f={f} id={listId} />
        </div>
        <div class="ad__foot">
          <p class="ad__hint"><span class="ad__hint-k">{D.hint}</span><span class="ad__hint-t">{D.hintTouch}</span></p>
          <a class="ad__more" href={D.detailHref}>{D.detail} <span aria-hidden="true">→</span></a>
        </div>
        <p class="ad__note" role="status">{live ? fill(D.liveNote, { date: day(f.at) }) : f?.offline ? D.offlineNote : ' '}</p>
      </div>
    </section>
  );
}

/** The tooltip: placed under (or over) the node, in the diagram's own proportions. */
function Tip({ a, W, H }) {
  const { x, y, w, h } = a.box;
  const below = y + h < H * 0.72;
  const left = ((x + w / 2) / W) * 100, top = ((below ? y + h + 8 : y - 8) / H) * 100;
  const edge = left < 22 ? 'l' : left > 78 ? 'r' : 'c';
  return (
    <div class={`ad-tip ad-tip--${below ? 'b' : 't'} ad-tip--${edge}`} style={`left:${left}%; top:${top}%`} aria-hidden="true">
      <p class="ad-tip__h"><span>{a.label}</span>{a.status && <Status s={a.status} />}</p>
      {a.tip && <p class="ad-tip__t">{brandify(a.tip)}</p>}
    </div>
  );
}
