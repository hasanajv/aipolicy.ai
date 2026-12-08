// Charts others can embed (Monday prompt of 7 Dec 2026, Phase 9 B; docs/CHART-EMBEDS.md; migration 382).
//
// A chart id names one public monthly series ("Over time"): ot.<series key>.<measure>.<kind>[.<currency>].
//   * "Always latest": the series as it is now; it changes with each monthly update.
//   * "Fixed at this edition" (?edition=YYYY-MM): the months up to that edition only. Offered only for series of kind (b)
//     ("what our record shows each month"), whose past months the database never rewrites (migration 380,
//     ts_points_b_frozen), so a fixed embed never changes. Kind (a) is recounted from the sources' dates each month, so
//     it is offered as "always latest" only.
// Honesty: only a chart that is live can be embedded. When a series is no longer published (its database hidden, fewer
// than 3 monthly points, or the series gone) the answer is { published: false } and the embed page says "This chart is
// no longer published" with a link, never old or partial numbers.
// Privacy: loads are counted per chart, embedding site's domain (host only) and month (emb_loads). No cookie, no IP
// address, no path, no person.
import type { Db } from '../../db.js';
import { readSeries, seriesPublic, MIN_POINTS } from '../series/index.js';
import { profiles } from '../numbers/risk-profiles.js';   // Phase 8 A2: a risk profile's lines are embeddable while its page is live
import { dateText } from './page.js';   // Phase 8 B #34: dates as the site writes them

/** The licence named in the credit line: CC BY 4.0 (owner decision 2 of 8 Dec 2026; docs/prompts/OWNER-DECISIONS-2026-12-08.md).
 *  The credit line starts with "Source: AIPolicy (aipolicy.ai)" and names the database, the data date and the licence. */
export const EMBED_LICENCE: string | null = 'CC BY 4.0';
export const CREDIT_SOURCE = 'Source: AIPolicy (aipolicy.ai)';
export const creditLine = (dataset: string, dataDate: string, licence: string | null = EMBED_LICENCE) =>
  `${CREDIT_SOURCE}, ${dataset}, data as of ${dataDate}${licence ? `, ${licence}` : ''}`;

export const CHART_ID = /^ot\.([a-z-]{3,40})\.([a-z_]{2,40})\.([ab])(?:\.([A-Z]{3}))?$/;
export const EDITION = /^\d{4}-(0[1-9]|1[0-2])$/;

export function parseChartId(id: string) {
  const m = CHART_ID.exec(id);
  return m ? { key: m[1]!, measure: m[2]!, kind: m[3] as 'a' | 'b', currency: m[4] ?? null } : null;
}
export const chartIdOf = (key: string, s: { measure: string; kind: string; breakdown: string; breakdown_value: string }) =>
  `ot.${key}.${s.measure}.${s.kind}${s.breakdown === 'currency' ? `.${s.breakdown_value}` : ''}`;

export type EmbedResult =
  | { published: false; id: string; reason: 'not_published' | 'unknown_chart' }
  | { published: true; id: string; mode: 'latest' | 'fixed'; edition: string | null; title: string; dataset: string; counts: string; kind_label: string; unit: string;
      data_date: string; points: { period: string; value: number }[]; fixed_available: boolean; notes: string[];
      /** 'bars': an "In numbers" chart (Phase 8): `period` holds the category label, not a month; "always latest" only */
      form?: 'months' | 'bars' };
/** An "In numbers" chart (Phase 8 A7): in.<key>.<chart>. Computed live, so offered as "always latest" only. */
export const IN_CHART_ID = /^in\.([a-z-]{3,40})\.([a-z_]{2,40})$/;

export async function embedChart(db: Db, id: string, edition: string | null): Promise<EmbedResult | { error: 'fixed_not_available' | 'bad_edition' }> {
  const p = parseChartId(id);
  if (!p) return { published: false, id, reason: 'unknown_chart' };
  if (edition && !EDITION.test(edition)) return { error: 'bad_edition' };
  const live = p.key === 'risk-profiles' ? await riskPageLive(db, p.measure) : await seriesPublic(db, p.key);
  if (!live) return { published: false, id, reason: 'not_published' };
  const all = await readSeries(db, p.key, { publicOnly: true });
  const s = all?.series.find((x) => x.measure === p.measure && x.kind === p.kind && (p.currency ? x.breakdown === 'currency' && x.breakdown_value === p.currency : x.breakdown === 'total'));
  if (!all || !s || s.points.length < MIN_POINTS) return { published: false, id, reason: 'not_published' };
  if (edition && p.kind !== 'b') return { error: 'fixed_not_available' };
  const points = edition ? s.points.filter((x) => x.period <= edition) : s.points;
  if (!points.length) return { published: false, id, reason: 'not_published' };
  const title = p.currency ? `${s.label} (${p.currency})` : s.label;
  return {
    published: true, id, mode: edition ? 'fixed' : 'latest', edition, title, dataset: all.name, counts: s.kind_note, kind_label: s.kind_label,
    unit: s.breakdown === 'currency' ? s.breakdown_value : s.unit, data_date: points[points.length - 1]!.period, points, fixed_available: p.kind === 'b',
    notes: (all.notes ?? []).filter((n: any) => !edition || n.month <= edition).map((n: any) => n.text),
  };
}

async function riskPageLive(db: Db, measure: string) {
  const m = /^rp_([a-z_]+)_(all|harm|thr|rules|appl|test|enf|rem)$/.exec(measure);
  if (!m) return false;
  const { statuses } = await profiles(db, m[1]!).catch(() => ({ statuses: [] as { live: boolean }[] }));
  return !!statuses[0]?.live;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const monthName = (p: string) => { const [y, m] = p.split('-').map(Number); return new Date(Date.UTC(y!, m! - 1, 1)).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }); };

/** A plain SVG of the chart (the image fallback when JavaScript is off, and the SVG download). Light colours. */
export function embedSvg(e: Extract<EmbedResult, { published: true }>, credit: string, w = 640, h = 360): string {
  if (e.form === 'bars') return barsSvg(e, credit, w);
  const padL = 48, padR = 12, padT = 56, padB = 64, iw = w - padL - padR, ih = h - padT - padB;
  const pts = e.points.slice(-36);
  const top = Math.max(1, ...pts.map((p) => p.value));
  const band = iw / pts.length, bw = Math.min(28, Math.max(2, band * 0.62));
  const y = (v: number) => padT + ih - (v / top) * ih;
  const bars = pts.map((p, i) => { const cx = padL + band * i + band / 2, t = y(p.value); return p.value > 0 ? `<rect x="${(cx - bw / 2).toFixed(1)}" y="${t.toFixed(1)}" width="${bw.toFixed(1)}" height="${(padT + ih - t).toFixed(1)}" fill="#008C99"><title>${esc(monthName(p.period))}: ${p.value.toLocaleString('en')}</title></rect>` : ''; }).join('');
  const first = pts[0]!, last = pts[pts.length - 1]!;
  const label = `${e.title}: ${pts.map((p) => `${monthName(p.period)} ${p.value.toLocaleString('en')}`).join('; ')}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}" font-family="system-ui, sans-serif">`
    + `<rect width="${w}" height="${h}" fill="#ffffff"/>`
    + `<text x="${padL}" y="24" font-size="16" font-weight="600" fill="#1a1a1a">${esc(e.title)}</text>`
    + `<text x="${padL}" y="44" font-size="12" fill="#555">${esc(e.dataset)} · ${esc(e.kind_label)} · data as of ${esc(monthName(e.data_date))}</text>`
    + `<line x1="${padL}" x2="${w - padR}" y1="${padT + ih}" y2="${padT + ih}" stroke="#999"/>`
    + `<text x="${padL - 6}" y="${padT + 4}" font-size="11" fill="#555" text-anchor="end">${top.toLocaleString('en')}</text>`
    + `<text x="${padL - 6}" y="${padT + ih + 4}" font-size="11" fill="#555" text-anchor="end">0</text>`
    + bars
    + `<text x="${padL}" y="${padT + ih + 18}" font-size="11" fill="#555">${esc(monthName(first.period))}</text>`
    + `<text x="${w - padR}" y="${padT + ih + 18}" font-size="11" fill="#555" text-anchor="end">${esc(monthName(last.period))}</text>`
    + `<text x="${padL}" y="${h - 14}" font-size="11" fill="#333">${esc(credit)}</text></svg>`;
}

/** The embedding site's domain only (from the page's own referrer), or '' — never a path, never a person. */
export function hostOf(v: unknown): string {
  if (typeof v !== 'string' || !v) return '';
  try { const u = new URL(v); return /^https?:$/.test(u.protocol) ? u.hostname.toLowerCase().slice(0, 253) : ''; } catch { return /^[a-z0-9.-]{1,253}$/i.test(v) ? v.toLowerCase() : ''; }
}
export async function countLoad(db: Db, chartId: string, host: string, now = new Date()) {
  const month = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-01`;
  await db.query(`INSERT INTO emb_loads (chart_id, host, month, n) VALUES ($1, $2, $3::date, 1) ON CONFLICT (chart_id, host, month) DO UPDATE SET n = emb_loads.n + 1`, [chartId, host, month]);
}
export async function loadsReport(db: Db) {
  return (await db.query<{ chart_id: string; host: string; month: string; n: number }>(`SELECT chart_id, host, to_char(month, 'YYYY-MM') AS month, n FROM emb_loads ORDER BY month DESC, n DESC, chart_id, host LIMIT 2000`)).rows;
}

/** The SVG of an "In numbers" chart: horizontal bars, one hue, every value labelled. */
function barsSvg(e: Extract<EmbedResult, { published: true }>, credit: string, w: number): string {
  const rows = e.points.slice(0, 15);
  const padL = 12, padT = 56, rowH = 26, labelW = Math.min(260, w * 0.42), valW = 70, iw = w - padL * 2 - labelW - valW;
  const h = padT + rows.length * rowH + 40;
  const top = Math.max(1, ...rows.map((p) => p.value));
  const bars = rows.map((p, i) => {
    const y = padT + i * rowH, bw = (p.value / top) * iw;
    return `<text x="${padL}" y="${y + 17}" font-size="12" fill="#333">${esc(p.period.length > 40 ? `${p.period.slice(0, 38)}…` : p.period)}</text>`
      + `<rect x="${padL + labelW}" y="${y + 6}" width="${Math.max(p.value ? 1.5 : 0, bw).toFixed(1)}" height="14" fill="#008C99"><title>${esc(p.period)}: ${p.value.toLocaleString('en')}</title></rect>`
      + `<text x="${padL + labelW + bw + 6}" y="${y + 17}" font-size="12" fill="#1a1a1a">${p.value.toLocaleString('en')}</text>`;
  }).join('');
  const label = `${e.title}: ${rows.map((p) => `${p.period} ${p.value.toLocaleString('en')}`).join('; ')}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}" font-family="system-ui, sans-serif">`
    + `<rect width="${w}" height="${h}" fill="#ffffff"/><text x="${padL}" y="24" font-size="16" font-weight="600" fill="#1a1a1a">${esc(e.title)}</text>`
    + `<text x="${padL}" y="44" font-size="12" fill="#555">${esc(e.dataset)} · ${esc(e.kind_label)} · data as of ${esc(dateText(e.data_date))}</text>${bars}`
    + `<text x="${padL}" y="${h - 14}" font-size="11" fill="#333">${esc(credit)}</text></svg>`;
}
