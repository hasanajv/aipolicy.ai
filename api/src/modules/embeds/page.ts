// The embed page (Monday prompt of 7 Dec 2026, Phase 9 B; docs/CHART-EMBEDS.md): served at aipolicy.ai/embed/<chart-id>/
// (a 200 rewrite to GET /v1/embeds/page/<chart-id>). Plain HTML with the chart as an inline SVG, so it works with
// JavaScript off; no script at all, no cookie, no external resource. Shows the chart, its title, what it counts, the
// data date, the credit line, a link back and a table view; works from 300px wide, in light and dark.
// When the chart is no longer published: "This chart is no longer published" with a link, never old or partial numbers.
import type { EmbedResult } from './index.js';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const monthName = (p: string, long = false) => { const [y, m] = p.split('-').map(Number); return new Date(Date.UTC(y!, m! - 1, 1)).toLocaleDateString('en-GB', { month: long ? 'long' : 'short', year: 'numeric', timeZone: 'UTC' }); };

/** A data date as the site writes it: "8 Dec 2026" for a day, "October 2026" for a month (Phase 8 B #34). */
export const dateText = (d: string) => /^\d{4}-\d{2}-\d{2}/.test(d)
  ? new Date(`${d.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  : /^\d{4}-\d{2}$/.test(d) ? monthName(d, true) : d;

export const EMBED_PAGE_CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors *";
export const SITE = 'https://aipolicy.ai';

/** A path on aipolicy.ai to link back to (the page the chart came from); anything else falls back to the home page. */
export function backLink(v: unknown): string {
  return typeof v === 'string' && /^\/[A-Za-z0-9/_.-]{0,200}$/.test(v) && !v.startsWith('//') ? `${SITE}${v}` : `${SITE}/`;
}

const STYLE = `:root{color-scheme:light dark;--bg:#FFFFFF;--fg:#161A22;--muted:#4A4F5C;--line:#DCD6C8;--bar:#008C99;--soft:#F1EEE6}
@media (prefers-color-scheme:dark){:root{--bg:#14171D;--fg:#ECE8DF;--muted:#B5B0A6;--line:#3A3F49;--bar:#3FB8C3;--soft:#1E222A}}
*{box-sizing:border-box}html,body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{padding:12px 14px;min-width:300px;max-width:720px}h1{font-size:16px;margin:0 0 2px;line-height:1.3}p{margin:4px 0}.m{color:var(--muted);font-size:12.5px}
svg{display:block;max-width:100%;height:auto;margin:8px 0}.sv-n{display:none}@media (max-width:480px){.sv-w{display:none}.sv-n{display:block}}
.hb{list-style:none;margin:8px 0;padding:0;display:grid;gap:6px}.hb li{display:grid;grid-template-columns:minmax(0,40%) minmax(0,1fr) auto;gap:8px;align-items:center;font-size:12.5px}
.hb span{color:var(--muted);overflow-wrap:break-word}.hb i{display:block;height:12px;background:var(--bar);min-width:1.5px}.hb b{font-weight:600;font-variant-numeric:tabular-nums}
@media (max-width:420px){.hb li{grid-template-columns:minmax(0,1fr) auto}.hb li>span{grid-column:1/-1}}.b{fill:var(--bar)}.g{stroke:var(--line)}.t{fill:var(--muted);font-size:11px}
details{margin:6px 0}summary{cursor:pointer;font-weight:600}summary:focus-visible,a:focus-visible{outline:3px solid var(--bar);outline-offset:2px}
table{border-collapse:collapse;width:100%;font-size:12.5px}th,td{border-bottom:1px solid var(--line);padding:3px 6px;text-align:left}td{text-align:right}
.w{overflow-x:auto;max-height:220px}a{color:var(--fg)}footer{border-top:1px solid var(--line);margin-top:8px;padding-top:6px}`;

/** An "In numbers" chart: horizontal bars as HTML rows (label, bar, value) in fixed 12.5 px type, so labels stay
 *  readable at any frame width (Phase 8 B #8). The list is the accessible form; the table view repeats the numbers. */
function barsChart(e: Extract<EmbedResult, { published: true }>) {
  const rows = e.points.slice(0, 15);
  const top = Math.max(1, ...rows.map((p) => p.value));
  return `<ul class="hb" aria-label="${esc(e.title)}">${rows.map((p) => `<li><span>${esc(p.period)}</span><i style="width:${Math.max(p.value ? 0.5 : 0, (p.value / top) * 100).toFixed(1)}%" aria-hidden="true"></i><b>${p.value.toLocaleString('en')}</b></li>`).join('')}</ul>`;
}

/** The monthly column chart, drawn at a given width so the type is never scaled (two sizes, chosen by CSS). */
function columns(e: Extract<EmbedResult, { published: true }>, W: number, cls: string) {
  const pts = e.points.slice(-36);
  const H = 220, padL = 40, padR = 8, padT = 8, padB = 24, iw = W - padL - padR, ih = H - padT - padB;
  const top = Math.max(1, ...pts.map((p) => p.value));
  const band = iw / pts.length, bw = Math.min(26, Math.max(2, band * 0.62));
  const y = (v: number) => padT + ih - (v / top) * ih;
  const label = `${e.title}: ${pts.map((p) => `${monthName(p.period)} ${p.value.toLocaleString('en')}`).join('; ')}`;
  const bars = pts.map((p, i) => { const cx = padL + band * i + band / 2, t = y(p.value); return p.value > 0 ? `<rect class="b" x="${(cx - bw / 2).toFixed(1)}" y="${t.toFixed(1)}" width="${bw.toFixed(1)}" height="${(padT + ih - t).toFixed(1)}"><title>${esc(monthName(p.period))}: ${p.value.toLocaleString('en')}</title></rect>` : ''; }).join('');
  return `<svg class="${cls}" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}"><line class="g" x1="${padL}" x2="${W - padR}" y1="${padT + ih}" y2="${padT + ih}"/><line class="g" x1="${padL}" x2="${W - padR}" y1="${padT}" y2="${padT}" stroke-dasharray="2 3"/>`
    + `<text class="t" x="${padL - 6}" y="${padT + 4}" text-anchor="end">${top.toLocaleString('en')}</text><text class="t" x="${padL - 6}" y="${padT + ih + 4}" text-anchor="end">0</text>${bars}`
    + `<text class="t" x="${padL}" y="${H - 6}">${esc(monthName(pts[0]!.period))}</text><text class="t" x="${W - padR}" y="${H - 6}" text-anchor="end">${esc(monthName(pts[pts.length - 1]!.period))}</text></svg>`;
}

function chart(e: Extract<EmbedResult, { published: true }>) {
  if (e.form === 'bars') return barsChart(e);
  return columns(e, 640, 'sv-w') + columns(e, 360, 'sv-n');
}

export function embedPage(e: EmbedResult, o: { credit?: string; back: string }): string {
  const head = (title: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>${esc(title)}</title><style>${STYLE}</style></head><body><main>`;
  if (!e.published) {
    return `${head('This chart is no longer published — aipolicy')}<h1>This chart is no longer published.</h1><p><a href="${esc(o.back)}" target="_blank" rel="noopener">See the current figures on aipolicy</a></p></main></body></html>`;
  }
  const bars = e.form === 'bars';
  const rows = e.points.map((p) => `<tr><th scope="row">${esc(bars ? p.period : monthName(p.period, true))}</th><td>${p.value.toLocaleString('en')}</td></tr>`).join('');
  return `${head(`${e.title} — aipolicy`)}<h1>${esc(e.title)}</h1>`
    + `<p class="m">${esc(e.dataset)} · ${esc(e.kind_label)} · data as of ${esc(dateText(e.data_date))}${e.mode === 'fixed' ? ` · fixed at the ${esc(monthName(e.edition!, true))} edition` : ''}</p>`
    + chart(e)
    + `<details><summary>Table view</summary><div class="w"><table><caption class="m">${esc(e.title)} (${esc(e.unit)})</caption><thead><tr><th scope="col">${bars ? 'Category' : 'Month'}</th><th scope="col">${esc(e.unit)}</th></tr></thead><tbody>${rows}</tbody></table></div></details>`
    + `<details><summary>What it counts</summary><p class="m">${esc(e.counts)}</p>${e.notes.map((n) => `<p class="m">${esc(n)}</p>`).join('')}</details>`
    + `<footer><p class="m">${esc(o.credit ?? '')}</p><p class="m"><a href="${esc(o.back)}" target="_blank" rel="noopener">Open on aipolicy</a></p></footer></main></body></html>`;
}
