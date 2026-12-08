// Chart primitives of the design system: pure functions that return an SVG string, so a chart can be written into the
// page at build time (Astro, or a Preact component rendered on the server) and needs no JavaScript to show.
// Use inside <Chart svg={…} /> (Figure.jsx). Rules (design/design-pass/design-system.html, "Charts"):
//   - colour on marks only, text in the text inks; identity by legend and direct labels, never by colour alone
//   - 4 px rounded data ends, 2 px gaps between stacked parts; a count is a count: no scores, no rankings
//   - no label under 12 px at the width the chart is shown at: `fs` is in drawing units, so pass the chart's
//     width in CSS pixels as W (a chart shown 360 px wide is drawn with W: 360), or raise `fs`.
// Tooltips: marks carry data-tip (plain text), shown on hover and focus by enhance.js.
export const C = { c1: '#00707B', c2: '#B23B2E', c3: '#B47A12', c4: '#3B66B0', other: '#8C8577', light: '#5FA8AE', grid: '#E6E0D2', ink: '#161A22', muted: '#4A4F5C', sheet: '#FDFBF7' };
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const rbar = (x, y, w, h, r, fill, extra = '') => { r = Math.min(r, w / 2, h / 2); return `<path d="M${x} ${y}h${w - r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 -${r} ${r}h${-(w - r)}z" fill="${fill}" ${extra}/>`; };
const rcol = (x, y, w, h, r, fill, extra = '') => { r = Math.min(r, w / 2, h); return `<path d="M${x} ${y + h}v${-(h - r)}a${r} ${r} 0 0 1 ${r} ${-r}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - r}z" fill="${fill}" ${extra}/>`; };
/** Shortens a label to what fits `w` drawing units at font size `fs` (an ellipsis marks the cut; the full text is in the tooltip and the table). */
const fit = (t, w, fs) => { const n = Math.max(4, Math.floor(w / (fs * 0.56))); t = String(t ?? ''); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };

/**
 * Stacked horizontal bars. rows: [{ label, vals: [n, …], suffix? }]; series: [{ name, color }];
 * o: { W, labelW, bh, gap, max, ticks, axis, values, fs, label (aria), ann: [{ row, at, key, text: [..], x }] }.
 */
/** Up to two lines: as many words as fit on the first, the rest (cut if needed) on the second. */
function wrap2(label, w, fs) {
  const t = String(label ?? '');
  if (fit(t, w, fs) === t) return [t];
  const words = t.split(' ');
  let k = 1;
  while (k < words.length && fit(words.slice(0, k + 1).join(' '), w, fs) === words.slice(0, k + 1).join(' ')) k++;
  return [fit(words.slice(0, k).join(' '), w, fs), fit(words.slice(k).join(' '), w, fs)].filter(Boolean);
}
export function hbars(rows, series, o = {}) {
  // o.wrap (Phase 8 B #22): a label too long for one line wraps once at a space instead of being cut
  const W = o.W || 720, lw = o.labelW || 150, bh = o.bh || 16, top = o.top ?? 6, gap = o.wrap ? Math.max(o.gap || 12, Math.ceil((o.fs || 12.5) * 2.5 - (o.bh || 16))) : (o.gap || 12), rw = o.right || 40, pw = W - lw - rw, fs = o.fs || 12.5;
  const max = o.max || Math.max(1, ...rows.map((r) => r.vals.reduce((a, b) => a + b, 0))), H = top + rows.length * (bh + gap) + (o.axis === false ? 0 : 22);
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label || 'Bar chart')}">`;
  if (o.axis !== false) (o.ticks || [0, max]).forEach((t) => { const x = lw + pw * t / max; s += `<line x1="${x}" y1="${top - 2}" x2="${x}" y2="${H - 20}" stroke="${C.grid}"/><text class="ax" x="${x}" y="${H - 5}" text-anchor="middle" font-size="${fs}">${t}</text>`; });
  rows.forEach((r, i) => {
    const y = top + i * (bh + gap); let x = lw; const tot = r.vals.reduce((a, b) => a + b, 0);
    const lines = o.wrap ? wrap2(r.label, lw - 14, fs) : [fit(r.label, lw - 14, fs)];
    const ly = y + bh / 2 + fs * 0.34 - (lines.length - 1) * fs * 0.6;
    s += `<text class="lab" x="${lw - 10}" y="${ly}" text-anchor="end" font-size="${fs}">${lines.length > 1 ? lines.map((t, k) => `<tspan x="${lw - 10}" dy="${k ? fs * 1.2 : 0}">${esc(t)}</tspan>`).join('') : esc(lines[0])}</text>`;
    const last = r.vals.map((v, j) => (v > 0 ? j : -1)).filter((j) => j >= 0).pop();
    r.vals.forEach((v, j) => {
      if (!v) return;
      const w = pw * v / max, ww = Math.max(2, w - (j === last ? 0 : 2)), t = `data-tip="${esc(`${r.label} · ${series[j].name}: ${v}`)}" tabindex="-1"`;
      s += j === last ? rbar(x, y, ww, bh, 4, series[j].color, t) : `<rect x="${x}" y="${y}" width="${ww}" height="${bh}" fill="${series[j].color}" ${t}/>`;
      x += w;
    });
    if (o.values !== false) s += `<text class="val" x="${x + 7}" y="${y + bh / 2 + fs * 0.34}" font-size="${fs}">${tot}${esc(r.suffix || '')}</text>`;
  });
  s += `<line x1="${lw}" y1="${top - 2}" x2="${lw}" y2="${top + rows.length * (bh + gap) - gap + 2}" stroke="${C.ink}"/>`;
  (o.ann || []).forEach((a) => {
    const y = top + a.row * (bh + gap) + bh / 2, x0 = lw + pw * a.at / max + (a.dx || 34), x1 = a.x || W - 170;
    s += `<path d="M${x0} ${y}H${x1 - 8}" stroke="${C.ink}" fill="none"/><circle cx="${x0}" cy="${y}" r="3" fill="${C.c2}"/><text class="ann-k" x="${x1}" y="${y - 6}" font-size="${fs}">${esc(a.key)}</text>` + a.text.map((t, k) => `<text class="ann" x="${x1}" y="${y + 10 + k * (fs + 3)}" font-size="${fs}">${esc(t)}</text>`).join('');
  });
  return `${s}</svg>`;
}

/** Columns over time. data: [{ label, v, tip?, mark?, ann?: { key, text: [..] } }]; o: { W, H, max, ticks, color, every, labelAll, fs, label }. */
export function cols(data, o = {}) {
  const W = o.W || 720, H = o.H || 220, fs = o.fs || 12.5, l = 36, r = 12, t = 16, b = 28, pw = W - l - r, ph = H - t - b, max = o.max || Math.max(1, ...data.map((d) => d.v)), bw = Math.min(24, pw / data.length - 4);
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label || 'Column chart')}">`;
  (o.ticks || [0, max]).forEach((v) => { const y = t + ph * (1 - v / max); s += `<line x1="${l}" y1="${y}" x2="${W - r}" y2="${y}" stroke="${v ? C.grid : C.ink}"/><text class="ax" x="${l - 8}" y="${y + 4}" text-anchor="end" font-size="${fs}">${v}</text>`; });
  data.forEach((d, i) => {
    const cx = l + pw * (i + 0.5) / data.length, h = ph * d.v / max;
    if (d.v) s += rcol(cx - bw / 2, t + ph - h, bw, h, 4, o.color || C.c1, `data-tip="${esc(`${d.tip || d.label}: ${d.v}`)}" tabindex="-1"`);
    if (d.v && (o.labelAll || d.mark)) s += `<text class="val" x="${cx}" y="${t + ph - h - 6}" text-anchor="middle" font-size="${fs}">${d.v}</text>`;
    if (!o.every || i % o.every === 0 || d.mark) s += `<text class="ax" x="${cx}" y="${H - 8}" text-anchor="middle" font-size="${fs}">${esc(d.label)}</text>`;
    if (d.ann) {
      const y = t + ph - h + 10, x1 = cx - bw / 2 - 8, tx = o.annX || cx - 250;
      s += `<path d="M${x1} ${y}H${tx + (o.annW || 190)}" stroke="${C.ink}" fill="none"/><circle cx="${x1}" cy="${y}" r="3" fill="${C.c2}"/><text class="ann-k" x="${tx}" y="${y - 24}" font-size="${fs}">${esc(d.ann.key)}</text>` + d.ann.text.map((x, k) => `<text class="ann" x="${tx}" y="${y - 8 + k * (fs + 3)}" font-size="${fs}">${esc(x)}</text>`).join('');
    }
  });
  return `${s}</svg>`;
}

/** Presence matrix: rows × columns, 1 = filled circle, 0 = small ring. colsL: labels, "|" breaks a line. o: { W, labelW, rh, yes, no, fs, label }. */
export function dots(rows, colsL, o = {}) {
  const W = o.W || 720, lw = o.labelW || 150, fs = o.fs || 12.5, top = o.top || 50, rh = o.rh || 26, pw = W - lw - 10, H = top + rows.length * rh + 6;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label || 'Matrix')}">`;
  colsL.forEach((c, j) => { const x = lw + pw * (j + 0.5) / colsL.length; c.split('|').forEach((t, k, a) => { s += `<text class="lab" x="${x}" y="${top - 14 - (a.length - 1 - k) * (fs + 2)}" text-anchor="middle" font-size="${fs}" font-weight="600">${esc(t)}</text>`; }); });
  rows.forEach((r, i) => {
    const y = top + i * rh + rh / 2;
    s += `<line x1="0" y1="${top + i * rh}" x2="${W}" y2="${top + i * rh}" stroke="${C.grid}"/><text class="lab" x="${lw - 12}" y="${y + 4}" text-anchor="end" font-size="${fs}">${esc(fit(r.label, lw - 16, fs))}</text>`;
    r.vals.forEach((v, j) => {
      const x = lw + pw * (j + 0.5) / colsL.length, t = `data-tip="${esc(`${r.label} · ${colsL[j].replace('|', ' ')}: ${v ? (o.yes || 'named') : (o.no || 'not found')}`)}" tabindex="-1"`;
      s += v ? `<circle cx="${x}" cy="${y}" r="6" fill="${C.c1}" ${t}/>` : `<circle cx="${x}" cy="${y}" r="4.5" fill="${C.sheet}" stroke="${C.other}" stroke-width="1.3" ${t}/>`;
    });
  });
  return `${s}</svg>`;
}

/** WCAG 2.x contrast ratio of two #RRGGBB colours (for checks and the design-system sheet). */
export function contrast(a, b) {
  const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
