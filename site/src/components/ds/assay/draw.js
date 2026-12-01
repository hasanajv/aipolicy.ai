// The Assay (architecture concept A; design/arch-concepts/src/a.js): the route of one record through the checks,
// drawn as four plates. Written as an SVG string at build time: a pure function, complete at rest. The browser only
// moves the red ring to the step the reader chose (components/ds/assay/client.js).
//
//   drawAssay(kind, D, W, { id })   kind: 'big' (the cascade, shown from 1280 px), 'small' (the stack, 761–1279 px),
//                                   'phone' (the stack, up to 760 px)
//   D: blueprintData() — the four arms, the uses and the kinds of source (content/blueprint.json, architecture.json);
//   W: the drawing's own wording (content/how-we-verify.json `drawing`).
// Against the concept: everything drawn is Live, so there are no status marks and no counts; the gate reads "Review
// gate" (who approves is said on the page, per release); the record plate draws no lines between records (the links
// are not live). Labels are 13 units in the cascade (shown at 1216–1260 px: never under 12 px) and 12 / 13 in the
// stacks, which are shown at their own size or smaller only on the narrowest phones.
// The eight steps of "follow one record" are numbered points on the route: <g class="as-wp" data-i="1" data-x data-y>.
const IC = {
  doc: 'M6 3h8l4 4v14H6z M14 3v4h4 M9 12h6 M9 16h6', bank: 'M4 10l8-5 8 5 M5.5 10v8 M10 10v8 M14 10v8 M18.5 10v8 M3 20h18', table: 'M4 5h16v14H4z M4 10h16 M4 15h16 M10 5v14',
  chip: 'M8 8h8v8H8z M10 4v4 M14 4v4 M10 16v4 M14 16v4 M4 10h4 M4 14h4 M16 10h4 M16 14h4', book: 'M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z M5 18a2 2 0 0 1 2-2h12 M9 8h6',
  search: 'M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14z M16 16l4.5 4.5', download: 'M12 4v11 M7 11l5 5 5-5 M5 20h14', quote: 'M6 8h4v4c0 2-1 3.5-3 4 M14 8h4v4c0 2-1 3.5-3 4',
  compare: 'M5 5h5v14H5z M14 5h5v14h-5z M10 12h4', globe: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z M3 12h18 M12 3c3 3 3 15 0 18 M12 3c-3 3-3 15 0 18',
  eye: 'M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z M12 9.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5z', bars: 'M4 20h16 M7 20v-7 M12 20V6 M17 20V10',
  news: 'M4 5h13v14H6a2 2 0 0 1-2-2z M17 9h3v8a2 2 0 0 1-2 2 M7 9h7 M7 12h7 M7 15h4', db: 'M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3z M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6 M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6',
  case: 'M4 8h16v11H4z M9 8V5h6v3 M4 13h16',
};
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const icon = (n, x, y, s, c, w) => (IC[n] ? `<g transform="translate(${x} ${y}) scale(${s / 24})" fill="none" stroke="${c}" stroke-width="${w || 1.7}" stroke-linecap="round" stroke-linejoin="round"><path d="${IC[n]}"/></g>` : '');
const INK = '#161A22', BODY = '#4A4F5C', RED = '#B23B2E';

function stack(phone) {
  const U = phone ? 54 : 62, cx = phone ? 114 : 160, sp = phone ? 118 : 134, y0 = phone ? 62 : 74, W = phone ? 358 : 520, H = phone ? 734 : 744;
  const P = [0, 1, 2, 3].map((i) => ({ cx, cy: y0 + i * sp, U, V: U }));
  return { W, H, phone, plates: P, th: phone ? 10 : 12, hs: phone ? 24 : 30, lx: phone ? 238 : 330, fs: phone ? 14 : 15, ss: 13 - (phone ? 0 : 1),
    tiles: [[-0.5, -0.5], [0, -0.5], [-0.5, 0], [0.5, -0.25], [0, 0.25], [-0.75, 0.5], [0.25, 0.75], [0.75, 0.25], [-0.25, -0.75]], nred: 5,
    src: [[-0.55, -0.5], [0.15, -0.6], [-0.6, 0.15], [0.55, -0.1], [-0.05, 0.3]],
    scanAB: [[0.38, -0.58], [-0.58, 0.38]], gateAB: [[1, 0.24], [0.24, 1]], dir: [0.14, 0.14], trayR: [0.36, -0.9, 0.9, -0.36], person: [0.98, -0.1],
    // the eight steps: [plate, u, v]
    way: [[0, -0.05, 0.3], [1, -0.42, 0.55], [1, -0.11, 0.24], [1, 0.19, -0.065], [1, 0.5, -0.37], [2, 0, 0], [3, 0, 0]] };
}
function cascade() {
  const U = 104, V = 84, x0 = 200, y0 = 120, dx = 278, dy = 163;
  const P = [0, 1, 2, 3].map((i) => ({ cx: x0 + i * dx, cy: y0 + i * dy, U, V }));
  return { W: 1260, H: 782, big: true, plates: P, th: 14, hs: 38,
    tiles: [[-0.5, -0.5], [0, -0.5], [-0.5, 0], [0.5, -0.25], [0, 0.25], [-0.75, 0.5], [0.25, 0.75], [0.75, 0.5], [-0.25, -0.75], [0.5, -0.75], [-0.75, -0.25]], nred: 6,
    src: [[-0.6, -0.55], [-0.05, -0.6], [-0.62, 0.1], [0.35, -0.1], [-0.1, 0.5]],
    scanAB: [[-0.52, -0.6], [-0.52, 0.6]], gateAB: [[0.62, -0.34], [0.62, 0.34]], dir: [0.2, 0], trayR: [0.2, -0.94, 0.84, -0.44], person: [0.72, 0.66],
    way: [[0, 0.35, -0.1], [1, -0.42, 0], [1, -0.12, 0], [1, 0.2, 0], [1, 0.5, 0], [2, 0, 0], [3, 0, 0]] };
}

export function drawAssay(kind, D, W, o = {}) {
  const L = kind === 'big' ? cascade() : stack(kind === 'phone'), id = o.id ?? `as${kind}`, P = L.plates, big = !!L.big, TH = L.th;
  const pt = (k, u, v, dz) => { const p = P[k]; return [p.cx + u * p.U - v * p.V, p.cy + (u * p.U + v * p.V) / 2 - (dz || 0)]; };
  const pp = (a) => a.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(' ');
  const poly = (a, at) => `<polygon points="${pp(a)}" ${at}/>`;
  const quad = (k, u0, v0, u1, v1, dz, at) => poly([pt(k, u0, v0, dz), pt(k, u1, v0, dz), pt(k, u1, v1, dz), pt(k, u0, v1, dz)], at);
  const slab = (k, u0, v0, u1, v1, th, top, l, r, st, dz = 0) => poly([pt(k, u0, v1, dz), pt(k, u1, v1, dz), pt(k, u1, v1, dz - th), pt(k, u0, v1, dz - th)], `fill="${l}"`)
    + poly([pt(k, u1, v1, dz), pt(k, u1, v0, dz), pt(k, u1, v0, dz - th), pt(k, u1, v1, dz - th)], `fill="${r}"`) + quad(k, u0, v0, u1, v1, dz, `fill="${top}" stroke="${st}" stroke-width="1" stroke-linejoin="round"`);
  const ln = (a, b, at) => `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" ${at}/>`;
  const shadow = (k) => quad(k, -1, -1, 1, 1, -TH - 16, `fill="${INK}" opacity=".07"`) + quad(k, -0.96, -0.96, 0.96, 0.96, -TH - 9, `fill="${INK}" opacity=".06"`);
  const txt = (x, y, t, q = {}) => `<text ${q.m ? 'class="m" ' : ''}x="${x.toFixed ? x.toFixed(1) : x}" y="${y.toFixed ? y.toFixed(1) : y}" text-anchor="${q.a || 'start'}" font-size="${q.s}" font-weight="${q.w || 600}" fill="${q.f || INK}"${q.ls ? ` letter-spacing="${q.ls}"` : ''}>${esc(t)}</text>`;
  const co = (x, y, n, name, subs, q) => txt(x, y - q.fs - 4, n, { m: 1, s: q.ss, w: 700, f: RED, a: q.a, ls: '.5' }) + txt(x, y, name, { s: q.fs, w: 700, a: q.a, ls: '-.2' })
    + subs.map((t, i) => txt(x, y + q.ss + 5 + i * (q.ss + 4), t, { s: q.ss, w: 400, f: BODY, a: q.a })).join('');

  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L.W} ${L.H}" role="img" aria-label="${esc(W.aria)}" data-assay="${kind}" focusable="false">
<defs><pattern id="hx${id}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#F3DAD3"/><line x1="0" y1="0" x2="0" y2="6" stroke="${RED}" stroke-width="2.2"/></pattern>
<marker id="ah${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M1 1L9 5L1 9" fill="none" stroke="#8E2E24" stroke-width="1.6"/></marker>
<marker id="ag${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M1 1L9 5L1 9" fill="none" stroke="${BODY}" stroke-width="1.6"/></marker></defs>`;
  // chutes between the plates (cascade), or a dotted spine (stack)
  if (big) for (let k = 0; k < 3; k++) s += poly([pt(k, 1, -0.16, TH * 0.2), pt(k, 1, 0.16, TH * 0.2), pt(k + 1, -1, 0.16), pt(k + 1, -1, -0.16)], 'fill="#E9E3D5" stroke="#BDB5A2" stroke-width="1"');
  else s += ln(pt(0, 1, 1), pt(3, -1, -1), 'stroke="#BDB5A2" stroke-dasharray="2 5" stroke-width="1.2"');

  const plate = [];
  { // plate 1: public sources
    let g = shadow(0) + slab(0, -1, -1, 1, 1, TH, '#FDFBF7', '#E3DCCC', '#D2CAB7', '#B9B19E');
    L.src.forEach((q) => {
      for (let j = 0; j < 3; j++) g += quad(0, q[0] - 0.17, q[1] - 0.13, q[0] + 0.17, q[1] + 0.13, j * 2.2 + 1, `fill="${j === 2 ? '#fff' : '#F1EDE3'}" stroke="#7C8290" stroke-width=".9" stroke-linejoin="round"`);
      g += ln(pt(0, q[0] - 0.1, q[1] - 0.05, 5.4), pt(0, q[0] + 0.1, q[1] - 0.05, 5.4), 'stroke="#9AA0AC" stroke-width="1"') + ln(pt(0, q[0] - 0.1, q[1] + 0.03, 5.4), pt(0, q[0] + 0.04, q[1] + 0.03, 5.4), 'stroke="#9AA0AC" stroke-width="1"');
    });
    plate[0] = g;
  }
  let portal = '';
  { // plate 2: the checks, the review gate, the tray of what is held
    let g = shadow(1) + slab(1, -1, -1, 1, 1, TH, '#FFFFFF', '#E6E0D2', '#D6CEBC', '#B9B19E');
    const [sa, sb] = L.scanAB, [ga, gb] = L.gateAB, hs = L.hs, d = L.dir;
    g += poly([pt(1, sa[0], sa[1]), pt(1, sb[0], sb[1]), pt(1, sb[0] + d[0] * 0.2, sb[1] + d[1] * 0.2), pt(1, sa[0] + d[0] * 0.2, sa[1] + d[1] * 0.2)], 'fill="#E4EEEE" stroke="#2F5D62" stroke-width=".8" stroke-dasharray="2 3"');
    g += quad(1, L.trayR[0], L.trayR[1], L.trayR[2], L.trayR[3], 0, 'fill="#FBF3E0" stroke="#8A5A0B" stroke-width="1" stroke-dasharray="3 3"');
    plate[1] = g;
    const A = pt(1, sa[0], sa[1]), B = pt(1, sb[0], sb[1]), A2 = pt(1, sa[0], sa[1], hs), B2 = pt(1, sb[0], sb[1], hs);
    portal += ln(A, A2, 'stroke="#2F5D62" stroke-width="2.4" stroke-linecap="round"') + ln(B, B2, 'stroke="#2F5D62" stroke-width="2.4" stroke-linecap="round"') + ln(A2, B2, 'stroke="#2F5D62" stroke-width="3.4" stroke-linecap="round"')
      + poly([A, B, B2, A2], 'fill="#2F5D62" opacity=".1"');
    const G = pt(1, ga[0], ga[1]), Gb = pt(1, gb[0], gb[1]), G2 = pt(1, ga[0], ga[1], hs * 0.8), Gb2 = pt(1, gb[0], gb[1], hs * 0.8);
    portal += ln(G, G2, `stroke="${INK}" stroke-width="2.4" stroke-linecap="round"`) + ln(Gb, Gb2, `stroke="${INK}" stroke-width="2.4" stroke-linecap="round"`) + ln(G2, Gb2, `stroke="${RED}" stroke-width="4" stroke-linecap="round"`)
      + `<circle cx="${G2[0].toFixed(1)}" cy="${G2[1].toFixed(1)}" r="3.6" fill="#3E8A91" stroke="${INK}" stroke-width="1.4"/>`;
    const pe = pt(1, L.person[0], L.person[1]);
    portal += `<ellipse cx="${pe[0].toFixed(1)}" cy="${pe[1].toFixed(1)}" rx="9" ry="3.6" fill="${INK}" opacity=".14"/><g transform="translate(${(pe[0] - 9).toFixed(1)} ${(pe[1] - 24).toFixed(1)})"><circle cx="9" cy="5" r="4.2" fill="${INK}"/><path d="M1.5 24v-6a7.500 7.500 0 0 1 15 0v6z" fill="${INK}"/></g>`;
  }
  { // plate 3: one shared record (no lines between records: the links are not live)
    let g = shadow(2) + slab(2, -1, -1, 1, 1, TH, INK, '#090B10', '#262C3A', '#090B10');
    for (let i = -3; i <= 3; i++) { const c = i / 4; g += ln(pt(2, c, -0.94), pt(2, c, 0.94), 'stroke="#fff" stroke-opacity=".07"') + ln(pt(2, -0.94, c), pt(2, 0.94, c), 'stroke="#fff" stroke-opacity=".07"'); }
    const cube = (u, v, c, l, r) => slab(2, u - 0.085, v - 0.085, u + 0.085, v + 0.085, 6, c, l, r, 'none', 6);
    L.tiles.forEach((t, i) => { g += i < L.nred ? cube(t[0], t[1], '#E8785A', '#8E2E24', '#B94F36') : cube(t[0], t[1], '#59627A', '#2B3040', '#3D4458'); });
    plate[2] = g;
  }
  { // plate 4: the four arms
    let g = shadow(3); const q = [[-1, -1, -0.05, -0.05], [0.05, -1, 1, -0.05], [-1, 0.05, -0.05, 1], [0.05, 0.05, 1, 1]];
    const dk = (c, f) => `#${[1, 3, 5].map((i) => Math.round(parseInt(c.slice(i, i + 2), 16) * f).toString(16).padStart(2, '0')).join('')}`;
    D.arms.forEach((a, i) => {
      const r = q[i]; g += slab(3, r[0], r[1], r[2], r[3], TH + 2, a.color, dk(a.color, 0.55), dk(a.color, 0.75), dk(a.color, 0.55));
      const c = pt(3, (r[0] + r[2]) / 2, (r[1] + r[3]) / 2), sc = P[3].U / 150;
      if (IC[a.icon]) g += `<g transform="matrix(${1.5 * sc} ${0.75 * sc} ${-1.5 * sc} ${0.75 * sc} ${c[0].toFixed(1)} ${c[1].toFixed(1)})"><g transform="translate(-12 -12)" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${IC[a.icon]}"/></g></g>`;
    });
    plate[3] = g;
  }

  // ---- labels, the use row, corrections, Advisory behind its firewall
  let pre = '', post = '', usePt;
  const uses = D.uses, adv = D.advisory, corr = W.corrections;
  if (big) {
    const A = (i) => pt(i, -1, -1), q = { fs: 17, ss: 13 }, H = L.H;
    post += co(A(0)[0] + 118, A(0)[1] + 22, '01', W.sources.name, [W.sources.sub], q);
    post += txt(452, 26, W.sources.read, { m: 1, s: 13, w: 700, f: BODY, ls: '.8' });
    D.sources.forEach((x, i) => { const y = 52 + i * 22; post += icon(x.icon, 452, y - 13, 16, BODY, 1.6) + txt(474, y, x.list, { s: 13, w: 400, f: '#3A3F4B' }); });
    post += co(A(1)[0] + 122, A(1)[1] + 20, '02', W.checks.name, [W.checks.sub], q);
    { const h = pt(1, 0.84, -0.9); post += `<path d="M${h[0].toFixed(1)} ${h[1].toFixed(1)} l34 -8 h8" fill="none" stroke="${INK}" stroke-width="1"/><circle cx="${h[0].toFixed(1)}" cy="${h[1].toFixed(1)}" r="2" fill="${INK}"/>` + txt(h[0] + 46, h[1] - 4, W.checks.held, { s: 13 }); }
    { const g = pt(1, 0.72, 0.66); post += `<path d="M${(g[0] - 2).toFixed(1)} ${(g[1] + 6).toFixed(1)} L${(g[0] - 14).toFixed(1)} ${(g[1] + 62).toFixed(1)}" fill="none" stroke="${INK}"/><circle cx="${(g[0] - 2).toFixed(1)}" cy="${(g[1] + 6).toFixed(1)}" r="2" fill="${INK}"/>` + txt(g[0] - 16, g[1] + 79, W.checks.gate, { s: 13, a: 'middle' }); }
    post += co(A(2)[0] + 122, A(2)[1] + 20, '03', W.record.name, [W.record.sub], q);
    post += co(1250, A(3)[1] - 96, '04', W.arms.name, [], { ...q, a: 'end' });
    D.arms.forEach((a, i) => { const y = A(3)[1] - 72 + i * 20; post += txt(1232, y, a.name, { s: 13, a: 'end' }) + `<rect x="1240" y="${(y - 10).toFixed(1)}" width="10" height="10" rx="2" fill="${a.color}"/>`; });
    const uy = H - 70, ux = 600, cw = 88;
    post += txt(ux, uy - 21, '05', { m: 1, s: 13, w: 700, f: RED }) + txt(ux + 28, uy - 20, W.use.name, { s: 17, w: 700, ls: '-.2' });
    uses.forEach((u, i) => { const x = ux + i * cw; post += `<rect x="${x}" y="${uy - 6}" width="${cw - 8}" height="64" rx="8" fill="#fff" stroke="#CFC8B8"/>` + icon(u.icon, x + (cw - 8) / 2 - 10, uy + 2, 20, INK) + txt(x + (cw - 8) / 2, uy + 44, u.short, { s: 13, a: 'middle' }); });
    post += `<path d="M900 644 L886 ${uy - 14}" fill="none" stroke="${BODY}" stroke-width="1.2" stroke-dasharray="2 4" marker-end="url(#ag${id})"/>`;
    usePt = [ux - 30, uy - 26];
    const e = pt(1, -0.7, 1);
    post += `<path d="M${ux - 4} ${uy - 46} C${ux - 120} ${uy - 60} ${(e[0] + 6).toFixed(1)} ${(e[1] + 220).toFixed(1)} ${(e[0] + 2).toFixed(1)} ${(e[1] + 22).toFixed(1)}" fill="none" stroke="#8E2E24" stroke-width="1.3" stroke-dasharray="5 4" marker-end="url(#ah${id})"/>`
      + txt(e[0] + 110, e[1] + 218, corr[0], { m: 1, s: 13, w: 700, f: '#8E2E24' }) + txt(e[0] + 110, e[1] + 235, corr[1], { s: 13, w: 400, f: BODY });
    const wx = 250, wy = 596, wl = 230, wh = 58;
    pre += `<polygon points="${wx},${wy} ${wx + wl},${wy + wl / 2} ${wx + wl},${wy + wl / 2 - wh} ${wx},${wy - wh}" fill="url(#hx${id})" stroke="${RED}" stroke-width="1"/><polygon points="${wx},${wy - wh} ${wx + wl},${wy + wl / 2 - wh} ${wx + wl + 12},${wy + wl / 2 - wh - 6} ${wx + 12},${wy - wh - 6}" fill="#F3DAD3" stroke="${RED}" stroke-width="1"/><polygon points="${wx + wl},${wy + wl / 2} ${wx + wl + 12},${wy + wl / 2 - 6} ${wx + wl + 12},${wy + wl / 2 - wh - 6} ${wx + wl},${wy + wl / 2 - wh}" fill="#D9A79D" stroke="${RED}" stroke-width="1"/>
<g transform="matrix(1 .5 0 1 ${wx + 62} ${wy - wh + 52})"><rect x="-8" y="-15" width="112" height="22" rx="3" fill="#F6F3EC" stroke="${RED}"/>${txt(48, 1, adv.firewall, { m: 1, s: 13, w: 700, f: '#8E2E24', a: 'middle', ls: '1.6' })}</g>`;
    const ap = { cx: 128, cy: 676, U: 60, V: 50 }, aq = (u, v, z) => [(ap.cx + u * ap.U - v * ap.V).toFixed(1), (ap.cy + (u * ap.U + v * ap.V) / 2 - (z || 0)).toFixed(1)].join(',');
    pre += `<polygon points="${aq(-1, 1)} ${aq(1, 1)} ${aq(1, 1, -10)} ${aq(-1, 1, -10)}" fill="#E3DCCC"/><polygon points="${aq(1, 1)} ${aq(1, -1)} ${aq(1, -1, -10)} ${aq(1, 1, -10)}" fill="#D2CAB7"/><polygon points="${aq(-1, -1)} ${aq(1, -1)} ${aq(1, 1)} ${aq(-1, 1)}" fill="#FBF8F1" stroke="#7C8290" stroke-dasharray="5 3"/>` + icon('case', ap.cx - 11, ap.cy - 12, 22, INK);
    post += txt(24, ap.cy - 78, adv.name, { s: 17, w: 700, ls: '-.2' }) + txt(24, ap.cy - 60, adv.sub, { s: 13, w: 400, f: BODY });
    post += `<path d="M${ux - 10} ${uy + 34} C${ux - 60} ${uy + 48} ${wx + wl + 30} ${uy + 56} ${ap.cx + 96} ${ap.cy + 34}" fill="none" stroke="${BODY}" stroke-width="1.2" stroke-dasharray="2 4" marker-end="url(#ag${id})"/>` + txt(wx + wl - 6, H - 6, adv.phone[1], { m: 1, s: 13, w: 700, f: BODY, a: 'middle' });
  } else {
    const { phone, lx, fs, ss } = L, cx = P[0].cx, U = P[0].U, c = (i) => P[i].cy, q = { fs, ss };
    const lead = (i) => `<line x1="${cx + 2 * U + 3}" y1="${c(i)}" x2="${lx - 14}" y2="${c(i)}" stroke="${INK}" stroke-width="1"/><circle cx="${cx + 2 * U + 3}" cy="${c(i)}" r="2" fill="${INK}"/>`;
    post += lead(0) + co(lx, c(0) + 2, '01', W.sources.name, phone ? ['free, official'] : [W.sources.sub], q);
    post += lead(1) + co(lx, c(1) - 8, '02', W.checks.name, phone ? W.checks.sub.split(' · ') : [W.checks.sub, W.checks.gate.toLowerCase()], q);
    post += lead(2) + co(lx, c(2) + 2, '03', phone ? W.record.name.replace(' shared', '') : W.record.name, phone ? [] : [W.record.sub], q);
    post += lead(3) + co(lx, c(3) - 26, '04', W.arms.name, [], q);
    D.arms.forEach((a, i) => { const y = c(3) - 6 + i * 18; post += `<rect x="${lx}" y="${y - 9}" width="9" height="9" rx="2" fill="${a.color}"/>` + txt(lx + 14, y, phone ? a.name.split(' ')[0] : a.name, { s: ss }); });
    const uy = c(3) + U + (phone ? 40 : 46), W_ = L.W, ux = phone ? 6 : 14, cw = (W_ - 2 * ux) / 5;
    post += txt(ux + 4, uy, '05', { m: 1, s: ss, w: 700, f: RED }) + txt(ux + 30, uy, W.use.name, { s: fs, w: 700 });
    const st = phone ? 16 : 0;   // phones: every second label a line lower, so that no two touch
    uses.forEach((u, i) => { const x = ux + i * cw + cw / 2; post += icon(u.icon, x - 9, uy + 12, 18, INK) + txt(x, uy + 48 + (i % 2 ? st : 0), u.short, { s: ss, a: 'middle' }); });
    usePt = [phone ? 200 : 236, uy - 5];
    const y = uy + 70 + st;
    post += `<rect x="6" y="${y}" width="${W_ - 12}" height="9" fill="url(#hx${id})" stroke="${RED}" stroke-width=".8"/><rect x="${W_ / 2 - 52}" y="${y - 7}" width="104" height="23" rx="3" fill="#F6F3EC" stroke="${RED}"/>` + txt(W_ / 2, y + 9, adv.firewall, { m: 1, s: ss, w: 700, f: '#8E2E24', a: 'middle', ls: '1.4' })
      + `<rect x="6" y="${y + 26}" width="${W_ - 12}" height="48" rx="6" fill="none" stroke="#7C8290" stroke-dasharray="4 3"/>` + icon('case', 18, y + 40, 20, INK) + txt(48, y + 46, adv.name, { s: fs, w: 700 }) + txt(48, y + 63, adv.phone[0], { s: ss, w: 400, f: BODY });
    const D2 = [cx - 2 * U, c(1)], gx = phone ? 5 : 9;
    post += `<path d="M${gx} ${uy - 14} V${D2[1] + 22} Q${gx} ${D2[1] + 5} ${D2[0] - 3} ${D2[1] + 2}" fill="none" stroke="#8E2E24" stroke-width="1.2" stroke-dasharray="4 3" marker-end="url(#ah${id})"/>`
      + (phone ? txt(8, y + 96, `↑ ${corr[0]}`, { m: 1, s: ss, w: 700, f: '#8E2E24' }) : `<text class="m" transform="translate(${gx + 14} ${c(2) + U + 34}) rotate(-90)" font-size="${ss}" font-weight="700" fill="#8E2E24">${esc(corr[0])}</text>`);
  }

  // ---- the route of one record: eight numbered points, and the ring that marks the step that is read
  const pts = [...L.way.map(([k, u, v]) => pt(k, u, v, k === 2 ? 8 : 4)), usePt];
  const r = big ? 11 : 11.5, fsN = big ? 13 : L.phone ? 13 : 12;
  let route = `<polyline points="${pp(pts)}" fill="none" stroke="${RED}" stroke-width="1.4" stroke-dasharray="1 5" stroke-linecap="round"/>`;
  route += `<g class="as-ring" style="transform:translate(${pts[0][0].toFixed(1)}px,${pts[0][1].toFixed(1)}px)"><circle r="${r + 7}" fill="none" stroke="${RED}" stroke-width="1.8" stroke-dasharray="3 3"/></g>`;
  pts.forEach((p, i) => { route += `<g class="as-wp" data-i="${i + 1}" data-x="${p[0].toFixed(1)}" data-y="${p[1].toFixed(1)}"><circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${r}" fill="#fff" stroke="${RED}" stroke-width="1.6"/><text class="m" x="${p[0].toFixed(1)}" y="${(p[1] + fsN * 0.36).toFixed(1)}" text-anchor="middle" font-size="${fsN}" font-weight="700" fill="${RED}">${i + 1}</text></g>`; });

  s += pre + plate[3] + plate[2] + plate[1] + plate[0] + portal + post + route + '</svg>';
  return s;
}
