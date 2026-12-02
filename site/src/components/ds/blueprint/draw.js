// The Blueprint (concept C, design/arch-concepts/src/c.js): the drawing itself, written as an SVG string AT BUILD TIME
// (components/ds/blueprint/Blueprint.astro), so the drawing is in the page without JavaScript. The browser only moves
// what is drawn here (client.js). Wording and what is live: data.js. Geometry and the resting frame: layout.js.
//
// Against the prototype: every label is at or above the label floor (layout.js); the gate reads "Review gate"; an
// archive shelf that is not live is drawn as an outline without a status; hidden features are not drawn; counts are
// empty here and filled from the API in the browser (never a typed-in figure).
import { layout, frame, REST } from './layout.js';

const INK = '#161A22', RED = '#B23B2E', MUTED = '#4A4F5C', BODY = '#3A3F4B', PAPER = '#F6F3EC', SHEET = '#FDFBF7';
const IC = {
  doc: 'M6 3h8l4 4v14H6z M14 3v4h4 M9 12h6 M9 16h6', bank: 'M4 10l8-5 8 5 M5.5 10v8 M10 10v8 M14 10v8 M18.5 10v8 M3 20h18',
  table: 'M4 5h16v14H4z M4 10h16 M4 15h16 M10 5v14', chip: 'M8 8h8v8H8z M10 4v4 M14 4v4 M10 16v4 M14 16v4 M4 10h4 M4 14h4 M16 10h4 M16 14h4',
  book: 'M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z M5 18a2 2 0 0 1 2-2h12 M9 8h6', search: 'M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14z M16 16l4.5 4.5',
  download: 'M12 4v11 M7 11l5 5 5-5 M5 20h14', quote: 'M6 8h4v4c0 2-1 3.5-3 4 M14 8h4v4c0 2-1 3.5-3 4',
  eye: 'M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z M12 9.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5z', bars: 'M4 20h16 M7 20v-7 M12 20V6 M17 20V10',
  news: 'M4 5h13v14H6a2 2 0 0 1-2-2z M17 9h3v8a2 2 0 0 1-2 2 M7 9h7 M7 12h7 M7 15h4',
  db: 'M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3z M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6 M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6',
  case: 'M4 8h16v11H4z M9 8V5h6v3 M4 13h16', tag: 'M4 4h8l8 8-8 8-8-8z M8.5 8.5h.01', inbox: 'M4 13l3-8h10l3 8v6H4z M4 13h5l1 2h4l1-2h5',
  compare: 'M4 6h6v12H4z M14 6h6v12h-6z M10 10h4 M10 14h4', globe: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z M3 12h18 M12 3c3 3 3 15 0 18 M12 3c-3 3-3 15 0 18',
};
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n1 = (v) => Number(v).toFixed(1);
const icon = (n, x, y, s, c, w = 1.7) => `<g transform="translate(${x} ${y}) scale(${s / 24})" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"><path d="${IC[n] ?? IC.doc}"/></g>`;
const person = (x, y, h, solid, c = INK) => {
  const f = solid ? c : PAPER, w = Math.max(1, h * 0.035);
  return `<g stroke="${c}" stroke-width="${w}" fill="${f}"><path d="M${x - h * 0.06} ${y - h * 0.45}V${y}M${x + h * 0.06} ${y - h * 0.45}V${y}" stroke-width="${h * 0.085}" stroke="${c}" stroke-linecap="round"/><path d="M${x - h * 0.15} ${y - h * 0.42}v${-h * 0.2}a${h * 0.15} ${h * 0.15} 0 0 1 ${h * 0.3} 0v${h * 0.2}z"/><circle cx="${x}" cy="${y - h * 0.88}" r="${h * 0.105}"/></g>`;
};

/**
 * @param kind 'big' | 'small' | 'phone'
 * @param D    blueprintData() (data.js)
 * @param o    { id: unique suffix for the SVG's own ids, rev: the date shown in the title block }
 */
export function drawBlueprint(kind, D, o = {}) {
  const L = layout(kind), { W, H, bx, bw, big, ph, fx, sw, m, nm, xs, rx } = L, [yc, y5, y4, y3, y0, yf] = L.y, id = o.id ?? kind;
  const T = (x, yy, t, q = {}) => `<text ${q.m ? 'class="m"' : ''} x="${x}" y="${yy}" text-anchor="${q.a || 'start'}" font-size="${q.s || (q.m ? m : nm)}" font-weight="${q.w || (q.m ? 700 : 600)}" fill="${q.f || INK}"${q.m ? ` letter-spacing="${q.ls == null ? 0.8 : q.ls}"` : ''}${q.x || ''}>${esc(t)}</text>`;
  const ln = (x1, y1, x2, y2, q = {}) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${q.c || INK}" stroke-width="${q.w || 1}"${q.d ? ` stroke-dasharray="${q.d}"` : ''} stroke-linecap="round"/>`;
  const monoW = (t, size = m, ls = 0.8) => String(t).length * (size * 0.6 + ls);
  // the Live mark: a dot and, where there is room, the word (never colour alone)
  const live = (x, yy, dark, word) => { const c = dark ? '#8FC7CC' : '#2F5D62'; return `<circle cx="${x}" cy="${yy}" r="3.2" fill="${c}"/>` + (word ? T(x + 8, yy + 4.2, D.live.toUpperCase(), { m: 1, f: c, ls: 0.7 }) : ''); };
  const lv = (k, body) => `<g class="lv" data-k="${k}"><g class="lvi">${body}</g></g>`;
  const level = (k) => D.levels.find((l) => l.k === k);
  const head = (k, x, yy, f) => (big ? '' : T(x, yy, String(k).padStart(2, '0'), { m: 1, f: f ? '#E8785A' : RED }) + T(x + m * 1.9, yy, level(k).head ?? level(k).name, { w: 700, s: nm + 0.5, f: f || INK }));
  const side = (k, yy) => (big || !level(k).side ? '' : T(bx + bw - (k === 4 ? sw + 6 : 0), yy, level(k).side, { a: 'end', s: m, w: 400, f: MUTED }));

  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(D.aria)}" data-bp="${kind}" focusable="false">
<defs><pattern id="gr${id}" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#E3DDCF" stroke-width="1"/></pattern>
<pattern id="ea${id}" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="9" stroke="${INK}" stroke-opacity=".28" stroke-width="1"/></pattern>
<pattern id="hx${id}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#F3DAD3"/><line x1="0" y1="0" x2="0" y2="6" stroke="${RED}" stroke-width="2.2"/></pattern>
<marker id="ah${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M1 1L9 5L1 9" fill="none" stroke="#8E2E24" stroke-width="1.6"/></marker></defs>
<rect width="${W}" height="${H}" fill="url(#gr${id})"/>`;

  // ---- 1 foundations: public sources
  {
    let g = `<rect x="${L.gx0}" y="${y0}" width="${L.gx1 - L.gx0}" height="${yf - y0}" fill="url(#ea${id})"/><rect x="${L.gx0}" y="${yf - 14}" width="${L.gx1 - L.gx0}" height="16" fill="${PAPER}" opacity=".8"/>`;
    const cy = y0 + (big ? 26 : 20), nS = D.sources.length;
    g += `<rect x="${fx(0.07) - 5}" y="${y0}" width="${fx(0.9) - fx(0.07) + 10}" height="${cy - y0 + 5}" fill="${PAPER}"/>` + ln(xs[0], cy, fx(0.9), cy, { w: 1.2 }) + ln(xs[0], cy, xs[0], y0, { w: 1.2 });
    D.sources.forEach((q, i) => {
      const x = fx((i + 0.5) / nS), pw = big ? 44 : ph ? 28 : 30, py = cy + (big ? 34 : 26), hh = big ? 30 : 24;
      g += `<path d="M${x - pw / 2} ${py + hh}h${pw}l${-pw * 0.22} ${-hh}h${-pw * 0.56}z" fill="#fff" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/>` + ln(x, cy, x, py, { w: 1.2 }) + icon(q.icon, x - (big ? 8 : 6.5), py + (big ? 7 : 5), big ? 16 : 13, INK, 1.7);
      if (big) q.lines.forEach((t, j) => { g += T(x, py + hh + 17 + j * 15, t, { a: 'middle', s: m, w: 600 }); });
      else g += T(x, py + hh + 15 + (ph && i % 2 ? 16 : 0), q.short, { a: 'middle', s: m, w: 600 });
    });
    if (!big) g += `<rect x="${L.gx0}" y="${yf + 2}" width="${L.gx1 - L.gx0}" height="24" fill="${PAPER}" opacity=".9"/>`;
    g += head(1, bx + 4, yf + 19) + (big ? '' : T(bx + bw, yf + 19, level(1).sub, { a: 'end', s: m, w: 400, f: MUTED }));
    s += lv(1, g);
  }
  // ---- 2 ground floor: the checking hall
  {
    const fl = y0 - sw / 2, ly = y3 + (big ? 24 : 35), H2 = D.hall;
    let g = `<rect x="${bx}" y="${y3}" width="${bw}" height="${y0 - y3}" fill="${SHEET}"/><rect x="${L.gx0}" y="${y0 - sw / 2}" width="${L.gx1 - L.gx0}" height="${sw}" fill="${INK}"/><rect x="${bx}" y="${y3}" width="${sw}" height="${y0 - y3}" fill="${INK}"/><rect x="${bx + bw - sw}" y="${y3}" width="${sw}" height="${y0 - y3}" fill="${INK}"/>`;
    const dk = (x, w, ic, lab) => { const h = big ? 26 : 20; return ln(x - w / 2, fl - h, x + w / 2, fl - h, { w: 2 }) + ln(x - w / 2 + 3, fl - h, x - w / 2 + 3, fl) + ln(x + w / 2 - 3, fl - h, x + w / 2 - 3, fl) + `<circle cx="${x}" cy="${fl - h - (big ? 44 : 34)}" r="${big ? 13 : 10.5}" fill="#fff" stroke="${INK}"/>` + icon(ic, x - (big ? 8 : 6.5), fl - h - (big ? 52 : 40.5), big ? 16 : 13, INK, 1.8) + T(x, ly, lab, { m: 1, a: 'middle', ls: big ? 0.5 : 0 }); };
    g += dk(xs[0], big ? 46 : 34, 'inbox', H2.collect) + dk(xs[1], big ? 46 : 34, 'search', H2.check) + dk(xs[2], big ? 46 : 34, 'tag', big ? H2.class : H2.classShort);
    // the review gate
    const gx = xs[3], gh = big ? 42 : 32;
    g += ln(gx, fl, gx, fl - gh, { w: 2.4 }) + `<line class="arm" x1="${gx}" y1="${fl - gh * 0.62}" x2="${gx + (big ? 44 : 32)}" y2="${fl - gh * 0.62}" stroke="${RED}" stroke-width="${big ? 4 : 3.2}" stroke-linecap="round"/><circle cx="${gx}" cy="${fl - gh}" r="${big ? 4.5 : 3.6}" fill="#fff" stroke="${INK}" stroke-width="1.4"/><circle class="lok" cx="${gx}" cy="${fl - gh}" r="${big ? 4.5 : 3.6}" fill="#3E8A91" style="opacity:0"/><circle class="lno" cx="${gx}" cy="${fl - gh}" r="${big ? 4.5 : 3.6}" fill="#D49A1F" style="opacity:0"/>`;
    g += person(gx + (big ? 22 : 16), fl, big ? 64 : 50, 1) + T(gx + (big ? 26 : 16), ly, big ? H2.gate : H2.gateShort, { m: 1, a: 'middle', f: RED, ls: big ? 0.5 : 0 });
    // the "held in review" box
    const hx = gx - (big ? 40 : 30);
    g += `<rect x="${hx - (big ? 13 : 10)}" y="${fl - (big ? 20 : 16)}" width="${big ? 26 : 20}" height="${big ? 20 : 16}" fill="#FBF3E0" stroke="#8A5A0B" stroke-dasharray="3 2.5"/>` + (big ? T(hx, fl - 27, H2.held, { m: 1, a: 'middle', f: '#8A5A0B' }) : '');
    // the dimension line: one monthly cycle
    const dy = y3 + (big ? 54 : 51), de = gx + (big ? 44 : 32), cw = monoW(H2.cycle, m, big ? 0.8 : 0.3) + 14;
    g += ln(xs[0], dy, de, dy, { c: RED }) + ln(xs[0], dy - 4, xs[0], dy + 4, { c: RED }) + ln(de, dy - 4, de, dy + 4, { c: RED }) + `<rect x="${(xs[0] + de) / 2 - cw / 2}" y="${dy - 8}" width="${cw}" height="16" fill="${SHEET}"/>` + T((xs[0] + de) / 2, dy + m * 0.35, H2.cycle, { m: 1, a: 'middle', f: RED, ls: big ? 0.8 : 0.3 });
    // the AI switch: set to off, or to on once AI operates (H2.aiOn, blueprint/data.js)
    const ax = fx(0.87), ay = y3 + (big ? 40 : 46);
    g += `<rect x="${ax - (big ? 26 : 22)}" y="${ay}" width="${big ? 52 : 44}" height="${big ? 40 : 34}" rx="3" fill="#fff" stroke="${INK}"/><circle cx="${ax - (big ? 12 : 10)}" cy="${ay + (big ? 14 : 12)}" r="${big ? 4 : 3.2}" fill="none" stroke="${INK}"/>` + ln(ax - (big ? 12 : 10), ay + (big ? 14 : 12), ax - (big ? 4 : 3), ay + (H2.aiOn ? (big ? 3 : 3) : (big ? 26 : 22)), { w: 2.2 }) + T(ax + (big ? 10 : 9), ay + (big ? 17 : 14.5), H2.ai, { m: 1, a: 'middle', ls: 0 }) + T(ax + (big ? 10 : 9), ay + (big ? 31 : 28), H2.aiOff, { m: 1, a: 'middle', ls: 0, f: MUTED });
    g += head(2, bx + sw + 6, y3 + 18);
    s += lv(2, g);
  }
  // ---- 3 first floor: the archive
  {
    let g = `<rect x="${bx}" y="${y4}" width="${bw}" height="${y3 - y4}" fill="${INK}"/><rect x="${bx}" y="${y3 - sw / 2}" width="${bw}" height="${sw}" fill="#000"/>`;
    const span = { rec: [0.035, 0.33], lnk: [0.37, 0.69], idx: big ? [0.785, 0.965] : [0.815, 0.965] };
    const cab = (c) => {
      const [t0, t1] = span[c.id], x0 = fx(t0), x1 = fx(t1), top = y4 + (big ? 40 : 46), bot = y3 - sw / 2 - (big ? 8 : 6), n = Math.max(3, Math.round((x1 - x0) / (big ? 17 : 13))), rows = 3, cw = (x1 - x0) / n, rh = (bot - top) / rows;
      let q = T(x0, top - 8, big ? c.label : c.short, { m: 1, f: '#C9CDD6', ls: big ? 0.8 : 0.3 });
      if (c.live && big) q += live(x0 + monoW(c.label) + 12, top - 12.5, 1, 1);
      if (!c.live) {
        // not live: the shelf is drawn as an outline, empty, with no status
        for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) q += `<rect x="${n1(x0 + i * cw + 1.5)}" y="${n1(top + r * rh + 1.5)}" width="${n1(cw - 3)}" height="${n1(rh - 3)}" rx="1.5" fill="none" stroke="#9AA0AE" stroke-width="1" stroke-dasharray="2.5 2"/>`;
        return q;
      }
      if (c.id === 'lnk') {
        const P = [];
        for (let i = 0; i < 5; i++) for (let r = 0; r < (i % 2 ? 2 : 3); r++) P.push([x0 + (i + 0.5) * (x1 - x0) / 5, top + (r + (i % 2 ? 1 : 0.5)) * rh, i]);
        P.forEach((a) => P.forEach((b) => { if (b[2] === a[2] + 1 && Math.abs(a[1] - b[1]) < rh * 0.8) q += ln(n1(a[0]), n1(a[1]), n1(b[0]), n1(b[1]), { c: '#E8785A', w: 1.1 }); }));
        P.forEach((a) => { q += `<circle cx="${n1(a[0])}" cy="${n1(a[1])}" r="${big ? 3.4 : 2.6}" fill="${PAPER}"/>`; });
        return q;
      }
      for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) {
        const on = c.id === 'rec' ? (r * n + i) % 7 !== 3 : 1;
        q += `<rect x="${n1(x0 + i * cw + 1.5)}" y="${n1(top + r * rh + 1.5)}" width="${n1(cw - 3)}" height="${n1(rh - 3)}" rx="1.5" fill="${on ? (c.id === 'idx' ? '#8FC7CC' : '#E8785A') : 'none'}" fill-opacity="${c.id === 'idx' ? 0.5 : 0.85}" stroke="#6B7388" stroke-width=".8"/>`;
      }
      return q;
    };
    D.cabinets.forEach((c) => { g += cab(c); });
    g += head(3, bx + sw + 6, y4 + 19, PAPER);
    s += lv(3, g);
  }
  // ---- 4 second floor: four rooms, the four arms
  {
    let g = `<rect x="${bx}" y="${y5}" width="${bw}" height="${y4 - y5}" fill="${SHEET}"/>`;
    D.arms.forEach((a, i) => {
      const r = L.rooms[i], x0 = r.x0, x1 = r.x1, p = big ? 14 : 9;
      g += `<rect x="${x0}" y="${r.top}" width="${x1 - x0}" height="${r.bottom - r.top}" fill="${a.color}" fill-opacity=".1"/><rect x="${x0}" y="${r.top + (big ? sw / 2 : 0)}" width="${x1 - x0}" height="${big ? 5 : 4}" fill="${a.color}"/>`;
      const count = (x, yy) => `<text x="${x}" y="${yy}" font-size="${m}" font-weight="400" fill="${BODY}" data-bp-count="${a.id}" data-bp-unit="${esc(a.unit)}"></text>`;
      if (big) {
        g += icon(a.icon, x0 + p, y5 + 18, 20, a.color, 1.9) + (a.live ? live(x1 - p - 46, y5 + 28, 0, 1) : '');
        a.name.split(' & ').forEach((t, q, ar) => { g += T(x0 + p, y5 + 62 + q * 16, t + (q === 0 && ar.length > 1 ? ' &' : ''), { w: 700, s: nm }); });
        g += count(x0 + p, y4 - 16);
        if (i) g += `<rect x="${x0 - 1.5}" y="${y5}" width="3" height="${y4 - y5 - 34}" fill="${INK}"/>`;
      } else {
        g += icon(a.icon, x0 + p, r.top + 10, 16, a.color, 1.9) + count(x0 + p + 23, r.top + 23) + T(x0 + p, r.bottom - 11, a.name, { w: 700, s: nm });
        if (i % 2) g += `<rect x="${x0 - 1.5}" y="${r.top}" width="3" height="${r.bottom - r.top - 20}" fill="${INK}"/>`;
        if (i === 2) g += `<rect x="${bx}" y="${r.top - 1.5}" width="${bw}" height="3" fill="${INK}"/>`;
      }
    });
    g += `<rect x="${bx}" y="${y4 - sw / 2}" width="${bw}" height="${sw}" fill="${INK}"/><rect x="${bx}" y="${y5}" width="${sw}" height="${y4 - y5}" fill="${INK}"/><rect x="${bx + bw - sw}" y="${y5}" width="${sw}" height="${y4 - y5}" fill="${INK}"/>`;
    g += head(4, bx + sw + 6, y5 + 16) + side(4, y5 + 16);
    s += lv(4, g);
  }
  // ---- 5 roof terrace: what you can use
  {
    const nU = D.uses.length;
    let g = `<rect x="${bx - 8}" y="${y5 - sw / 2}" width="${bw + 16}" height="${sw}" fill="${INK}"/>` + ln(bx - 8, yc, bx + bw + 8, yc, { w: 2 }) + ln(bx - 8, yc + 4, bx + bw + 8, yc + 4, { w: 0.8 });
    // phones (polish pass, 2 Dec 2026): five cells of 68 points cannot hold a 13-point label such as "Data & API" between
    // two walls, so the inner dividers stop under the icons and the last label is set flush right inside the outer wall
    const divEnd = ph ? yc + 16 + 17 + 6 : y5 - sw / 2;
    for (let i = 0; i <= nU; i++) { const x = fx(i / nU) + (i === 0 ? 2 : i === nU ? -2 : 0); g += ln(x, yc + 4, x, i % nU ? divEnd : y5 - sw / 2, { w: i % nU ? 1 : 1.6 }); }
    D.uses.forEach((u, i) => {
      const x = fx((i + 0.5) / nU), iy = yc + (big ? 22 : ph ? 16 : 22), is = big ? 22 : 17;
      const lastPh = ph && i === nU - 1;
      g += icon(u.icon, x - is / 2, iy, is, INK, 1.7) + T(lastPh ? fx(1) - 8 : x, y5 - sw / 2 - (big ? 12 : 9) - (ph && i % 2 ? 17 : 0), big ? u.label : u.short, { a: lastPh ? 'end' : 'middle', s: m, w: big ? 600 : 500 }) + `<circle class="kp" cx="${x}" cy="${iy + is / 2}" r="${big ? 22 : 16}" fill="none" stroke="${RED}" stroke-width="1.5" style="opacity:0"/>`;
    });
    g += head(5, bx + 4, yc - 10) + side(5, yc - 10);
    s += lv(5, g);
  }
  // the riser, over levels 2 to 4
  const rw = big ? 26 : 18, r0 = rx - rw / 2, r1 = rx + rw / 2;
  s += `<g class="riser">` + ln(r0, y4 - sw / 2, r0, y0 - sw, { c: '#8A90A0', d: '3 3' }) + ln(r1, y4 - sw / 2, r1, y0 - sw, { c: '#8A90A0', d: '3 3' }) + '</g>';
  // the corrections chute: from readers back to the checking hall
  if (!ph) {
    const cxx = bx - (big ? 16 : 9), C = D.corrections;
    s += `<path d="M${cxx} ${yc + 16} V${y0 - (big ? 30 : 24)} h${bx - cxx + sw + 2}" fill="none" stroke="#8E2E24" stroke-width="1.3" stroke-dasharray="5 4" marker-end="url(#ah${id})"/><text class="m" transform="translate(${cxx - 6} ${(y5 + y3) / 2 + (big ? 0 : 10)}) rotate(-90)" text-anchor="middle" font-size="${m}" font-weight="700" fill="#8E2E24" letter-spacing="${big ? 0.6 : 0.2}">${esc(big ? C.chute : C.short)}</text>`;
  }
  // the documents, the followed record's ring and the arm dots, at the resting frame
  const F = frame(L, REST), st = (p) => `transform:translate(${n1(p.x)}px,${n1(p.y)}px);opacity:${p.o.toFixed(3)}`, op = (v) => `opacity:${Number(v).toFixed(3)}`;
  F.tk.forEach((t) => {
    const w = big ? 13 : 10, h = big ? 16 : 12.5;
    s += `<g class="tk" style="${st(t)}"><g class="sh" style="${op(t.sh)}"><path d="M${-w / 2} ${-h / 2}h${w * 0.62}l${w * 0.38} ${w * 0.38}v${h - w * 0.38}h${-w}z" fill="#fff" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/><path class="t1" d="M${-w * 0.28} ${-h * 0.08}h${w * 0.56}" stroke="#3E8A91" stroke-width="1.8" style="${op(t.t1)}"/><path class="t2" d="M${-w * 0.28} ${h * 0.18}h${w * 0.56}" stroke="#3E8A91" stroke-width="1.8" style="${op(t.t2)}"/><rect class="t3" x="${-w / 2}" y="${-h / 2}" width="${w * 0.36}" height="${w * 0.36}" fill="#D49A1F" style="${op(t.t3)}"/><circle class="seal" cx="${w * 0.3}" cy="${h * 0.34}" r="${w * 0.3}" fill="${RED}" stroke="#fff" stroke-width="1" style="${op(t.seal)}"/></g><rect class="cu" x="${-w / 2}" y="${-h / 2 + 1}" width="${w}" height="${h - 2}" rx="1.5" fill="#E8785A" stroke="#fff" stroke-width="1" style="${op(t.cu)}"/></g>`;
  });
  s += `<circle class="fol" r="${big ? 15 : 12}" fill="none" stroke="${RED}" stroke-width="2" style="opacity:0"/>`;
  D.arms.forEach((a, j) => { s += `<circle class="ad" r="${big ? 5 : 4}" fill="${a.color}" stroke="#fff" stroke-width="1.4" style="${st(F.ad[j])}"/>`; });

  // ---- outside the building: the level notes, the firewall, Advisory, the title block
  const Adv = D.advisory;
  if (big) {
    const mid = [null, (y0 + yf) / 2, (y3 + y0) / 2, (y4 + y3) / 2, (y5 + y4) / 2, (yc + y5) / 2];
    for (let k = 1; k <= 5; k++) {
      const yy = mid[k], l = level(k);
      s += `<g class="mg" data-lv="${k}"><rect x="14" y="${yy - 36}" width="244" height="66" fill="transparent"/>${T(24, yy - 16, `${D.levelWord} 0${k} · ${l.floor}`.toUpperCase(), { m: 1, f: RED, ls: 0.6 })}${T(24, yy + 5, l.name, { w: 700, s: 17 })}${T(24, yy + 23, l.sub, { s: m, w: 400, f: MUTED })}</g>` + ln(234, yy, 258, yy) + `<path d="M258 ${yy}l-7-4v8z" fill="${INK}"/>`;
    }
    const wx = 902, ax = 950, aw = 176, ay = 426;
    s += `<rect x="${wx}" y="112" width="18" height="${y0 + 52 - 112}" fill="url(#hx${id})" stroke="${RED}" stroke-width="1.2"/><g transform="translate(${wx + 9} 300) rotate(-90)"><rect x="-58" y="-11" width="116" height="22" rx="3" fill="${PAPER}" stroke="${RED}"/>${T(0, 4.5, Adv.firewall, { m: 1, a: 'middle', f: '#8E2E24', ls: 2.2 })}</g>`;
    s += `<rect x="${ax}" y="${ay}" width="${aw}" height="${y0 - ay}" fill="${SHEET}" stroke="${INK}" stroke-width="1.6"/><path d="M${ax - 8} ${ay}h${aw + 16}" stroke="${INK}" stroke-width="5"/><rect x="${ax + aw - 42}" y="${y0 - 44}" width="26" height="44" fill="${PAPER}" stroke="${INK}"/>` + icon('case', ax + 16, ay + 13, 22, INK) + T(ax + 16, ay + 58, Adv.name, { w: 700, s: 16 }) + T(ax + 16, ay + 76, Adv.sub, { s: m, w: 400, f: MUTED }) + live(ax + 20, ay + 98, 0, 1) + person(ax + aw + 26, y0 - 3, 50, 0);
    s += T(ax, ay - 46, Adv.next, { m: 1, f: RED, ls: 0.6 }) + T(ax, ay - 28, Adv.sees[0], { s: m, w: 400, f: BODY }) + T(ax, ay - 12, Adv.sees[1], { s: m, w: 400, f: BODY });
    s += ln(wx + 18, 150, wx + 52, 134) + T(wx + 58, 130, Adv.wall, { s: m, w: 600 }) + T(wx + 58, 147, Adv.wallNote[0], { s: m, w: 400, f: MUTED }) + T(wx + 58, 163, Adv.wallNote[1], { s: m, w: 400, f: MUTED });
    s += `<g class="lv" data-k="5"><g class="lvi">${person(fx(0.2), y5 - 3, 34, 0) + person(fx(0.6), y5 - 3, 34, 0)}</g></g>`;
    // four rows: the long notes (scale, counts) each get the full width; "what" and the date share the second row
    const tx = 920, ty = 640, tw = 320, tc = 150, TB = D.titleBlock;
    s += `<rect x="${tx}" y="${ty}" width="${tw}" height="111" fill="${PAPER}" stroke="${INK}" stroke-width="1.4"/>` + ln(tx, ty + 30, tx + tw, ty + 30) + ln(tx, ty + 57, tx + tw, ty + 57) + ln(tx, ty + 84, tx + tw, ty + 84) + ln(tx + tc, ty + 30, tx + tc, ty + 57) + `<text x="${tx + 12}" y="${ty + 21}" font-size="16" font-weight="800" letter-spacing="-.5"><tspan fill="${RED}">ai</tspan><tspan fill="${INK}">policy</tspan></text>` + T(tx + tw - 12, ty + 20, TB.section, { m: 1, a: 'end' }) + T(tx + 12, ty + 48, TB.what, { m: 1, ls: 0.4 }) + T(tx + tc + 12, ty + 48, TB.rev.replace('{date}', o.rev ?? ''), { m: 1, ls: 0.4 }) + T(tx + 12, ty + 75, TB.scale, { m: 1, ls: 0.4 }) + T(tx + 12, ty + 102, TB.counts, { m: 1, f: RED, ls: 0.3 });
    s += `<circle cx="284" cy="60" r="11" fill="${PAPER}" stroke="${INK}"/>` + T(284, 64.5, 'A', { a: 'middle', w: 700, s: m }) + `<circle cx="888" cy="60" r="11" fill="${PAPER}" stroke="${INK}"/>` + T(888, 64.5, 'A', { a: 'middle', w: 700, s: m }) + ln(295, 60, 330, 60, { d: '8 3 2 3' }) + ln(842, 60, 877, 60, { d: '8 3 2 3' });
  } else if (ph) {
    const yy = yf + 44, C = D.corrections;
    s += T(8, yy, C.phone[0], { m: 1, f: '#8E2E24', ls: 0 }) + T(8, yy + 17, C.phone[1], { m: 1, f: '#8E2E24', ls: 0 });
    s += `<rect x="8" y="${yy + 32}" width="342" height="9" fill="url(#hx${id})" stroke="${RED}" stroke-width=".8"/><rect x="${W / 2 - 50}" y="${yy + 26}" width="100" height="21" rx="3" fill="${PAPER}" stroke="${RED}"/>${T(W / 2, yy + 41, Adv.firewall, { m: 1, a: 'middle', f: '#8E2E24', ls: 1.4 })}<rect x="8" y="${yy + 56}" width="342" height="60" fill="${SHEET}" stroke="${INK}" stroke-width="1.4"/>` + icon('case', 20, yy + 68, 20, INK) + T(50, yy + 77, Adv.name, { w: 700, s: nm + 0.5 }) + T(50, yy + 93, Adv.phone[0], { s: m, w: 400, f: MUTED }) + T(50, yy + 109, Adv.phone[1], { s: m, w: 400, f: MUTED });
  } else {
    const wx = 414, ax = 436, aw = 78, ay = y0 - 96, fy = (62 + y0 + 34) / 2;
    s += `<rect x="${wx}" y="62" width="11" height="${y0 + 34 - 62}" fill="url(#hx${id})" stroke="${RED}" stroke-width="1"/><g transform="translate(${wx + 5.5} ${fy}) rotate(-90)"><rect x="-46" y="-9.5" width="92" height="19" rx="3" fill="${PAPER}" stroke="${RED}"/>${T(0, 4, Adv.firewall, { m: 1, a: 'middle', f: '#8E2E24', ls: 1.6 })}</g>`;
    s += `<rect x="${ax}" y="${ay}" width="${aw}" height="${y0 - ay}" fill="${SHEET}" stroke="${INK}" stroke-width="1.4"/><path d="M${ax - 5} ${ay}h${aw + 10}" stroke="${INK}" stroke-width="4"/>` + icon('case', ax + 9, ay + 12, 17, INK) + T(ax + 9, ay + 49, Adv.name, { w: 700, s: nm }) + T(ax + 9, ay + 65, Adv.subLines[0], { s: m, w: 400, f: MUTED }) + T(ax + 9, ay + 80, Adv.subLines[1], { s: m, w: 400, f: MUTED });
  }
  return s + '</svg>';
}
