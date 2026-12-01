// The Blueprint (concept C, design/arch-concepts/): geometry and animation frames, shared by the server-side drawing
// (draw.js, which writes the SVG at build time) and the browser enhancer (client.js, which only moves what is drawn).
// Pure functions: no DOM, no clock.
//
// Three layouts of the same building:
//   big    1260 × 770  the wide section with the level notes in the margin, the Advisory annex and the title block
//   small   520 × 592  the compact drawing (home hero; expanded drawing on tablets)
//   phone   358 × 760  phones; Advisory and the firewall sit under the building
// Label sizes (L.m, L.nm) are chosen so that no label renders under 12 px on desktop or 13 px on phones at the widths
// each layout is shown at (styles/ds.css, ".ds-bp__v"). The compact layouts set the four arms as 2 × 2 rooms: at
// those sizes four rooms in a row cannot hold their names at a readable size.
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
export const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);

/** The resting frame: what the drawing shows without JavaScript and with reduced motion. */
export const REST = 0.34;
/** One loop of the animation, in seconds. */
export const PERIOD = 16;

export function layout(kind) {
  const L = kind === 'big'
    ? { kind, big: true, W: 1260, H: 770, bx: 306, bw: 560, y: [78, 172, 294, 414, 558, 700], gx0: 270, gx1: 1130, m: 12.5, nm: 13.5, xsT: [0.07, 0.26, 0.44, 0.6] }
    : kind === 'phone'
      ? { kind, ph: true, W: 358, H: 760, bx: 8, bw: 342, y: [36, 118, 260, 356, 486, 594], gx0: 0, gx1: 358, m: 13, nm: 13, xsT: [0.1, 0.29, 0.46, 0.62] }
      : { kind: 'small', W: 520, H: 592, bx: 28, bw: 372, y: [40, 112, 250, 342, 470, 560], gx0: 8, gx1: 512, m: 12, nm: 12.5, xsT: [0.1, 0.27, 0.44, 0.6] };
  const { big, bx, bw } = L, [, y5, y4, y3, y0] = L.y;
  L.fx = (t) => bx + bw * t;
  L.sw = big ? 6 : 4.5;                 // slab and wall thickness
  L.xs = L.xsT.map(L.fx);               // the three desks and the gate
  L.rx = L.fx(0.75);                    // the riser from the hall to the archive and the rooms
  L.hs = big ? 0 : 22;                  // header strip of level 4 in the compact layouts
  // the four rooms: one row (big) or 2 × 2 (compact)
  L.rooms = [0, 1, 2, 3].map((i) => {
    if (big) return { x0: L.fx(i * 0.25), x1: L.fx((i + 1) * 0.25), top: y5, bottom: y4 };
    const rh = (y4 - y5 - L.hs) / 2, col = i % 2, row = i >> 1;
    return { x0: L.fx(col * 0.5), x1: L.fx((col + 1) * 0.5), top: y5 + L.hs + row * rh, bottom: y5 + L.hs + (row + 1) * rh };
  });
  // animation anchors
  L.fl = y0 - L.sw / 2 - (big ? 35 : 27);       // the height documents travel at in the hall
  L.cyy = y0 + (big ? 26 : 20);                 // the collector line under the ground
  L.am = (y4 + y3) / 2 + (big ? 14 : 11);       // the archive shelf height
  L.gateX = L.xs[3] - (big ? 14 : 10);
  L.heldX = L.xs[3] - (big ? 40 : 30);
  return L;
}

const walk = (pts, t) => {
  const len = []; let tot = 0;
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); len.push(d); tot += d; }
  let d = clamp(t, 0, 1) * tot;
  for (let i = 0; i < len.length; i++) {
    if (d <= len[i] || i === len.length - 1) { const u = len[i] ? d / len[i] : 0; return [lerp(pts[i][0], pts[i + 1][0], u), lerp(pts[i][1], pts[i + 1][1], u)]; }
    d -= len[i];
  }
  return pts[0];
};

/**
 * One frame of the animation at clock position T (0..1). Five documents travel from the sources through the checking
 * hall to the archive; the fourth is held at the review gate; one record then reaches the four arms and the terrace.
 * `follow`: the "follow one record" mode — the first document carries a red ring and the others are dimmed.
 * Returns plain numbers; the caller writes them as transform and opacity (nothing else changes per frame).
 */
export function frame(L, T, follow = false) {
  const { big, fx, xs, rx, fl, cyy, am, gateX, heldX, sw } = L, [, y5, , , y0] = L.y;
  const slot = (i) => [fx(0.07 + ((i * 3) % 5) * 0.055), am];
  let ok = 0, no = 0, fol = { x: 0, y: 0, o: 0 };
  const tk = [0, 1, 2, 3, 4].map((i) => {
    const f = (T + i * 0.2) % 1, held = i === 3, px = fx(0.1 + i * 0.2), py = cyy + (big ? 40 : 30);
    let p;
    if (f < 0.2) p = walk([[px, py], [px, cyy], [xs[0], cyy], [xs[0], fl]], ease(seg(f, 0.02, 0.2)));
    else if (f < 0.36) p = walk([[xs[0], fl], [xs[1], fl]], ease(seg(f, 0.2, 0.27)));
    else if (f < 0.47) p = walk([[xs[1], fl], [xs[2], fl]], ease(seg(f, 0.36, 0.42)));
    else if (f < 0.6 || held) p = held ? walk([[xs[2], fl], [gateX, fl], [gateX, fl], [heldX, y0 - sw / 2 - (big ? 10 : 8)]], seg(f, 0.47, 0.64)) : walk([[xs[2], fl], [gateX, fl]], ease(seg(f, 0.47, 0.53)));
    else p = walk([[gateX, fl], [rx, fl], [rx, am], slot(i)], ease(seg(f, 0.6, 0.78)));
    let o = Math.min(seg(f, 0, 0.03), held ? 1 - seg(f, 0.86, 0.95) : 1 - seg(f, 0.975, 1));
    if (follow) { if (i === 0) fol = { x: p[0], y: p[1], o: Math.min(seg(f, 0, 0.03), 1 - seg(f, 0.74, 0.78)) }; else o *= 0.18; }
    if (!held && f > 0.55 && f < 0.62) ok = 1;
    if (held && f > 0.53 && f < 0.64) no = 1;
    return { x: p[0], y: p[1], o, t1: seg(f, 0.29, 0.31), t2: seg(f, 0.32, 0.34), t3: seg(f, 0.43, 0.45), seal: held ? 0 : seg(f, 0.55, 0.57), sh: 1 - seg(f, 0.7, 0.73), cu: seg(f, 0.7, 0.73) };
  });
  const f = T % 1;
  const ad = L.rooms.map((r) => {
    const cx = (r.x0 + r.x1) / 2, cy = (r.top + r.bottom) / 2 + (big ? 30 : 8);
    const p = f < 0.9 ? walk([slot(0), [rx, am], [rx, cy], [cx, cy]], ease(seg(f, 0.78, 0.9))) : walk([[cx, cy], [cx, y5 - sw - (big ? 30 : 24)]], ease(seg(f, 0.9, 0.97)));
    return { x: p[0], y: p[1], o: Math.min(seg(f, 0.78, 0.8), 1 - seg(f, 0.96, 0.99)) };
  });
  return { tk, ad, kp: Math.sin(Math.PI * seg(f, 0.95, 1)) * 0.9, ok, no, fol };
}

/** The scroll reveal: how far level k (1..5) has risen into place at progress p (0..1). 1 = in place. */
export const rise = (k, p) => ease(seg(p, (k - 1) * 0.17, (k - 1) * 0.17 + 0.26));
/** How far a level sits above its place while it rises, in drawing units. */
export const drop = (L) => (L.big ? 46 : 30);

/**
 * The eight steps of "follow one record": where the clock stands at each step (`at`) and where one step ends and the
 * next begins (`until`). The wording of each step is content (content/blueprint.json `steps`).
 */
export const STEP_AT = [0.12, 0.31, 0.345, 0.45, 0.585, 0.77, 0.9, 0.975];
export const STEP_UNTIL = [0.21, 0.335, 0.39, 0.47, 0.62, 0.8, 0.935, 1.01];
export const stepAt = (T) => { const f = ((T % 1) + 1) % 1; let i = 0; while (i < STEP_UNTIL.length - 1 && f >= STEP_UNTIL[i]) i++; return i; };
