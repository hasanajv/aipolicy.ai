// aipolicy Monthly (formerly the Weekly) — rendering. One content model, four outputs. An edition of the Weekly archive
// (cadence 'weekly') keeps its masthead and wording exactly as published; a monthly edition also renders its dataset
// blocks and "In the news this month" (migration 245).
//   email   table-based HTML with inline styles (600 px, works without web fonts or CSS support), plus plain text
//   web     a responsive HTML document: the archive's reading version, and the source of the PDF
//   pdf     the web version printed to A4 by Chromium (Playwright); pages are counted from the file itself
// Visual identity: deep navy, white and soft neutrals, one restrained accent; a serif for reading, a sans for structure.
import { createRequire } from 'node:module';
import type { Db } from '../db.js';
import type { Edition } from './generate.js';
import { log, redact } from '../core/log.js';

const C = { navy: '#14213D', ink: '#1B2233', body: '#33394A', muted: '#5F6575', rule: '#D9D4C9', soft: '#F4F1EB', paper: '#FFFFFF', accent: '#B23B2E', teal: '#2F5D62' };
const SERIF = `Georgia, 'Times New Roman', Times, serif`, SANS = `'Helvetica Neue', Helvetica, Arial, sans-serif`;
const esc = (s: string | null | undefined) => (s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const SECTION_TITLES: Record<string, string> = { policy: 'Global AI policy and regulation', research: 'Research, technology and innovation', society: 'AI and society', watch: 'What to watch and platform intelligence' };
const fmtDay = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Wording per publication: the Weekly archive as it was published, the Monthly from 24 Nov 2026. */
const PUB = {
  weekly: { name: 'aipolicy Weekly', mast: 'aipolicy WEEKLY', tagline: 'Your Weekly Briefing on Global Artificial Intelligence', glance: 'This week at a glance', watch: 'What to watch next week', watchKicker: 'Next week' },
  monthly: { name: 'aipolicy Monthly', mast: 'aipolicy MONTHLY', tagline: 'Your Monthly Briefing on Global Artificial Intelligence', glance: 'This month at a glance', watch: 'What to watch next month', watchKicker: 'Next month' },
};
const NEWS_TITLE = 'In the news this month';
/** Who an automatically sent edition is approved by (weekly/auto-send.ts; owner decision of 25 Nov 2026). */
export const AUTO_APPROVER = 'Automatic send (owner decision of 25 Nov 2026)';
const DISCLOSURE = {
  // An edition sent automatically (no person approved this version): drafted from templates, checked, sent after a review
  // period in which an editor could change or stop it. Proposed wording, for the owner's approval (docs/AIPOLICY-MONTHLY.md §0.5).
  auto: (n: string) => `${n} is drafted automatically from fixed templates and the published records and articles it lists, without AI-written text; it is checked automatically and sent automatically after a review period in which an editor can change or stop it. It involves no original interviews.`,
  ai: (n: string) => `${n} is an AI-assisted editorial briefing: it is written with AI from records the platform has published or approved for public communication, checked automatically, and read and approved by an editor before it is sent. It involves no original interviews.`,
  template: (n: string) => `${n} is drafted automatically from fixed templates and the published records and articles it lists, without AI-written text; it is checked automatically, and read and approved by an editor before it is sent. It involves no original interviews.`,
};
/** The web edition's footer of the Weekly archive, verbatim as published. */
const WEEKLY_WEB_FOOT = 'aipolicy Weekly is an AI-assisted editorial briefing: written with AI from records the platform has published or approved for public communication, checked automatically, and read and approved by an editor before it is sent. It involves no original interviews.';
const disclosure = (c: Edition, ctx: RenderCtx) => (c.drafting === 'template' ? (ctx.auto ? DISCLOSURE.auto : DISCLOSURE.template) : DISCLOSURE.ai)(PUB[ctx.cadence].name);

interface RenderCtx { cadence: 'weekly' | 'monthly'; auto?: boolean; number: number | null; provisional: boolean; periodStart: string; periodEnd: string; publishedOn: string; site: string; unsubscribe: string | null; preferences: string | null; webUrl: string | null; pdfUrl: string | null;
  sources: Map<string, { title: string; url: string | null; internal_url: string | null; module: string }> }

export async function renderContext(db: Db, editionId: string, site: string, links: { unsubscribe?: string | null; preferences?: string | null } = {}, api?: string): Promise<RenderCtx> {
  const ed = (await db.query<any>(`SELECT * FROM newsletter_editions WHERE id = $1`, [editionId])).rows[0];
  const next = ((await db.query<{ n: number | null }>(`SELECT max(number) AS n FROM newsletter_editions`)).rows[0]?.n ?? 0) + 1;
  const cands = (await db.query<any>(`SELECT cite, title, url, internal_url, module FROM newsletter_candidates WHERE edition_id = $1 AND eligible`, [editionId])).rows;
  const day = (ed.distributed_at ?? ed.scheduled_for ?? new Date()) as Date;
  return { cadence: ed.cadence === 'weekly' ? 'weekly' : 'monthly', auto: ed.approved_by === AUTO_APPROVER, number: ed.number ?? next, provisional: !ed.number, periodStart: String(ed.period_start instanceof Date ? ed.period_start.toISOString() : ed.period_start).slice(0, 10), periodEnd: String(ed.period_end instanceof Date ? ed.period_end.toISOString() : ed.period_end).slice(0, 10),
    publishedOn: new Date(day).toISOString().slice(0, 10), site, unsubscribe: links.unsubscribe ?? null, preferences: links.preferences ?? null,
    webUrl: ed.number ? `${site}/newsletter/edition/?n=${ed.number}` : null, pdfUrl: ed.number && api ? `${api}/v1/newsletter/editions/${ed.number}.pdf` : null,
    sources: new Map(cands.map((x) => [x.cite, x])) };
}

/** The page an item links to: the platform's record (or the article itself for news), else the original source. */
function linkOf(ctx: RenderCtx, cites: string[]) {
  const s = cites.map((c) => ctx.sources.get(c)).find(Boolean);
  return s ? s.internal_url ?? s.url : null;
}

/** Citations become numbered references; each points to the original source and, where there is one, the platform page. */
function refs(ctx: RenderCtx) {
  const order: string[] = [];
  const mark = (cites: string[]) => cites.filter((c) => ctx.sources.has(c)).map((c) => { if (!order.includes(c)) order.push(c); return order.indexOf(c) + 1; });
  return { order, mark };
}

// ------------------------------------------------------------------ email (table layout, inline styles)
export function renderEmail(c: Edition, ctx: RenderCtx) {
  const { order, mark } = refs(ctx);
  const sup = (ns: number[]) => (ns.length ? `<sup style="font:600 10px ${SANS};color:${C.muted}">${ns.join(',')}</sup>` : '');
  const row = (html: string, pad = '0 32px') => `<tr><td style="padding:${pad}">${html}</td></tr>`;
  const h2 = (t: string, n?: string) => row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:2px solid ${C.navy};margin-top:28px"><tr><td style="padding-top:12px">
    ${n ? `<p style="margin:0 0 2px;font:700 11px ${SANS};letter-spacing:.12em;text-transform:uppercase;color:${C.accent}">${esc(n)}</p>` : ''}<h2 style="margin:0;font:700 21px/1.25 ${SANS};color:${C.navy}">${esc(t)}</h2></td></tr></table>`);
  const p = (t: string, style = '') => `<p style="margin:0 0 12px;font:16px/1.6 ${SERIF};color:${C.body};${style}">${t}</p>`;
  const L: string[] = [];
  L.push(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(c.headline)}</title></head>
<body style="margin:0;padding:0;background:${C.soft}"><div style="display:none;max-height:0;overflow:hidden;color:${C.soft}">${esc(c.key_developments.map((k) => k.text).join(' · ').slice(0, 180))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.soft}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:${C.paper};border:1px solid ${C.rule}">`);
  // Masthead
  const P = PUB[ctx.cadence];
  L.push(`<tr><td style="background:${C.navy};padding:26px 32px 22px"><p style="margin:0;font:700 26px/1 ${SANS};letter-spacing:.04em;color:#FFFFFF">${P.mast}</p>
    <p style="margin:6px 0 0;font:italic 14px ${SERIF};color:#C9D1E3">${P.tagline}</p>
    <p style="margin:14px 0 0;font:600 12px ${SANS};letter-spacing:.06em;text-transform:uppercase;color:#C9D1E3">No. ${ctx.number}${ctx.provisional ? ' (preview)' : ''} · ${esc(fmtDay(ctx.publishedOn))} · ${esc(fmtDay(ctx.periodStart))} – ${esc(fmtDay(ctx.periodEnd))}</p></td></tr>`);
  L.push(row(`<h1 style="margin:28px 0 12px;font:700 28px/1.2 ${SANS};color:${C.ink}">${esc(c.headline)}</h1>${p(esc(c.intro))}`));
  if (c.key_developments.length) L.push(row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.soft};border-left:3px solid ${C.accent}"><tr><td style="padding:16px 18px">
    <p style="margin:0 0 8px;font:700 12px ${SANS};letter-spacing:.1em;text-transform:uppercase;color:${C.navy}">Key developments</p>
    ${c.key_developments.map((k) => `<p style="margin:0 0 8px;font:15px/1.5 ${SERIF};color:${C.body}">&#9656; ${esc(k.text)}${sup(mark(k.cites))}</p>`).join('')}</td></tr></table>`));
  if (c.at_a_glance.length) L.push(h2(P.glance) + row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${c.at_a_glance.map((a) => `<tr><td valign="top" style="padding:8px 12px 8px 0;width:30%;font:700 13px ${SANS};color:${C.teal};border-bottom:1px solid ${C.rule}">${esc(a.label)}</td><td style="padding:8px 0;font:15px/1.5 ${SERIF};color:${C.body};border-bottom:1px solid ${C.rule}">${esc(a.text)}${sup(mark(a.cites))}</td></tr>`).join('')}</table>`));
  if (c.editorial_note) L.push(row(`<p style="margin:20px 0 0;font:italic 15px/1.6 ${SERIF};color:${C.muted}"><strong style="font-style:normal;font-family:${SANS};color:${C.navy}">Editor’s note.</strong> ${esc(c.editorial_note)}</p>`));
  let page = 2;
  for (const s of c.sections) {
    L.push(h2(s.title || SECTION_TITLES[s.id]!, `Page ${page++}`));
    if (s.intro) L.push(row(p(esc(s.intro), `color:${C.muted}`)));
    for (const i of s.items) {
      const meta = [i.where, i.who].filter(Boolean).join(' · ');
      L.push(row(`<h3 style="margin:18px 0 4px;font:700 17px/1.3 ${SANS};color:${C.ink}">${esc(i.heading)}</h3>${meta ? `<p style="margin:0 0 8px;font:600 12px ${SANS};color:${C.teal};letter-spacing:.03em">${esc(meta)}</p>` : ''}
        ${p(`${esc(i.what)}${sup(mark(i.cites))}`)}${p(`<strong style="font-family:${SANS};font-size:13px;color:${C.navy}">Why it matters.</strong> ${esc(i.why)}`)}${i.next ? p(`<strong style="font-family:${SANS};font-size:13px;color:${C.navy}">Next.</strong> ${esc(i.next)}`) : ''}`));
    }
  }
  for (const d of c.datasets ?? []) {
    L.push(h2(d.title));
    if (d.intro) L.push(row(p(esc(d.intro), `color:${C.muted}`)));
    for (const i of d.items) {
      const href = linkOf(ctx, i.cites);
      L.push(row(`<p style="margin:14px 0 2px;font:600 12px ${SANS};color:${C.teal};letter-spacing:.03em">${esc([i.label, i.date ? fmtDay(i.date) : null].filter(Boolean).join(' · '))}</p>
        <h3 style="margin:0 0 4px;font:700 16px/1.35 ${SANS};color:${C.ink}">${href ? `<a href="${esc(href)}" style="color:${C.ink}">${esc(i.heading)}</a>` : esc(i.heading)}${sup(mark(i.cites))}</h3>${i.text ? p(esc(i.text)) : ''}`));
    }
  }
  if (c.news?.length) {
    L.push(h2(NEWS_TITLE));
    for (const n of c.news) {
      const href = linkOf(ctx, n.cites);
      L.push(row(`<p style="margin:14px 0 2px;font:600 12px ${SANS};color:${C.teal}">${n.date ? esc(fmtDay(n.date)) : ''}</p><h3 style="margin:0 0 4px;font:700 16px/1.35 ${SANS};color:${C.ink}">${href ? `<a href="${esc(href)}" style="color:${C.ink}">${esc(n.headline)}</a>` : esc(n.headline)}${sup(mark(n.cites))}</h3>${n.summary ? p(esc(n.summary)) : ''}`));
    }
  }
  if (c.platform.length) L.push(h2('From the platform') + row(c.platform.map((x) => p(`${esc(x.text)}${sup(mark(x.cites))}`)).join('')));
  if (c.watch_next.length) L.push(h2(P.watch) + row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${c.watch_next.map((w) => `<tr><td valign="top" style="padding:8px 12px 8px 0;width:28%;font:700 13px ${SANS};color:${C.accent};border-bottom:1px solid ${C.rule}">${esc(w.date ? fmtDay(w.date.length === 7 ? `${w.date}-01` : w.date).replace(/^1 /, w.date.length === 7 ? '' : '1 ') : 'Coming up')}</td><td style="padding:8px 0;font:15px/1.5 ${SERIF};color:${C.body};border-bottom:1px solid ${C.rule}">${esc(w.text)}${sup(mark(w.cites))}</td></tr>`).join('')}</table>`));
  // Sources
  L.push(h2('Sources') + row(`<ol style="margin:0;padding-left:20px;font:13px/1.5 ${SANS};color:${C.muted}">${order.map((id) => { const s = ctx.sources.get(id)!; const href = s.url ?? s.internal_url ?? ctx.site;
    return `<li style="margin-bottom:6px"><a href="${esc(href)}" style="color:${C.navy}">${esc(s.title)}</a>${s.internal_url && s.internal_url !== href ? ` · <a href="${esc(s.internal_url)}" style="color:${C.teal}">on aipolicy</a>` : ''}</li>`; }).join('')}</ol>`));
  // Footer: disclosure, corrections, links
  L.push(`<tr><td style="padding:28px 32px 30px;background:${C.soft};border-top:1px solid ${C.rule};margin-top:24px">
    <p style="margin:0 0 10px;font:12px/1.6 ${SANS};color:${C.muted}">${esc(disclosure(c, ctx))} Every factual statement is linked to its source above.</p>
    <p style="margin:0 0 10px;font:12px/1.6 ${SANS};color:${C.muted}">Spotted an error? Tell us through the <a href="${esc(ctx.site)}/contact/" style="color:${C.navy}">contact page</a>; corrections are noted in the online edition.</p>
    <p style="margin:0;font:12px/1.6 ${SANS};color:${C.muted}">${ctx.webUrl ? `<a href="${esc(ctx.webUrl)}" style="color:${C.navy}">Read online</a> · ` : ''}${ctx.pdfUrl ? `<a href="${esc(ctx.pdfUrl)}" style="color:${C.navy}">PDF</a> · ` : ''}<a href="${esc(ctx.site)}/newsletter/" style="color:${C.navy}">Past editions</a>${ctx.preferences ? ` · <a href="${esc(ctx.preferences)}" style="color:${C.navy}">Email preferences</a>` : ''}${ctx.unsubscribe ? ` · <a href="${esc(ctx.unsubscribe)}" style="color:${C.navy}">Unsubscribe</a>` : ''}</p>
    <p style="margin:10px 0 0;font:11px ${SANS};color:${C.muted}">You receive this because you subscribed to ${P.name} at ${esc(ctx.site.replace(/^https?:\/\//, ''))}.</p></td></tr>`);
  L.push(`</table></td></tr></table></body></html>`);
  return L.join('\n');
}

export function renderText(c: Edition, ctx: RenderCtx) {
  const { order, mark } = refs(ctx);
  const m = (cs: string[]) => { const n = mark(cs); return n.length ? ` [${n.join(',')}]` : ''; };
  const P = PUB[ctx.cadence];
  const t: string[] = [`${P.mast} — No. ${ctx.number} — ${fmtDay(ctx.publishedOn)}`, `${fmtDay(ctx.periodStart)} – ${fmtDay(ctx.periodEnd)}`, '', c.headline, '', c.intro, ''];
  if (c.key_developments.length) { t.push('KEY DEVELOPMENTS'); for (const k of c.key_developments) t.push(`- ${k.text}${m(k.cites)}`); t.push(''); }
  if (c.at_a_glance.length) { t.push(P.glance.toUpperCase()); for (const a of c.at_a_glance) t.push(`- ${a.label}: ${a.text}${m(a.cites)}`); t.push(''); }
  if (c.editorial_note) t.push(`Editor’s note. ${c.editorial_note}`, '');
  for (const s of c.sections) { t.push((s.title || SECTION_TITLES[s.id]!).toUpperCase()); if (s.intro) t.push(s.intro); for (const i of s.items) t.push('', i.heading, `${i.what}${m(i.cites)}`, `Why it matters. ${i.why}`, ...(i.next ? [`Next. ${i.next}`] : [])); t.push(''); }
  for (const d of c.datasets ?? []) {
    t.push(d.title.toUpperCase()); if (d.intro) t.push(d.intro);
    for (const i of d.items) t.push('', `${[i.label, i.date ? fmtDay(i.date) : null].filter(Boolean).join(' · ')}`, `${i.heading}${m(i.cites)}`, ...(i.text ? [i.text] : []), ...(linkOf(ctx, i.cites) ? [linkOf(ctx, i.cites)!] : []));
    t.push('');
  }
  if (c.news?.length) { t.push(NEWS_TITLE.toUpperCase()); for (const n of c.news) t.push('', `${n.date ? `${fmtDay(n.date)} — ` : ''}${n.headline}${m(n.cites)}`, ...(n.summary ? [n.summary] : []), ...(linkOf(ctx, n.cites) ? [linkOf(ctx, n.cites)!] : [])); t.push(''); }
  if (c.platform.length) { t.push('FROM THE PLATFORM'); for (const x of c.platform) t.push(`- ${x.text}${m(x.cites)}`); t.push(''); }
  if (c.watch_next.length) { t.push(P.watch.toUpperCase()); for (const w of c.watch_next) t.push(`- ${w.date ?? 'Coming up'}: ${w.text}${m(w.cites)}`); t.push(''); }
  t.push('SOURCES'); order.forEach((id, i) => { const s = ctx.sources.get(id)!; t.push(`${i + 1}. ${s.title} — ${s.url ?? s.internal_url ?? ctx.site}`); });
  t.push('', disclosure(c, ctx),
    `Corrections: ${ctx.site}/contact/`, ...(ctx.preferences ? [`Email preferences: ${ctx.preferences}`] : []), ...(ctx.unsubscribe ? [`Unsubscribe: ${ctx.unsubscribe}`] : []));
  return t.join('\n');
}

// ------------------------------------------------------------------ web edition (also printed to PDF)
export function renderWeb(c: Edition, ctx: RenderCtx, opts: { forPdf?: boolean } = {}) {
  // Sections start on a new page only in a long edition; a short one stays compact instead of half-empty pages.
  const words = JSON.stringify(c).split(/\s+/).length;
  const longEdition = words > 1700;
  const { order, mark } = refs(ctx);
  // Assign reference numbers in reading order before any HTML is built.
  for (const k of c.key_developments) mark(k.cites);
  for (const a of c.at_a_glance) mark(a.cites);
  for (const s of c.sections) for (const i of s.items) mark(i.cites);
  for (const d of c.datasets ?? []) for (const i of d.items) mark(i.cites);
  for (const n of c.news ?? []) mark(n.cites);
  for (const x of c.platform) mark(x.cites);
  for (const w of c.watch_next) mark(w.cites);
  const P = PUB[ctx.cadence];
  const blocks = (c.datasets ?? []).map((d) => `<section class="sec"><p class="kicker">${esc(P.name)}</p><h2>${esc(d.title)}</h2>${d.intro ? `<p class="lead">${esc(d.intro)}</p>` : ''}
    ${d.items.map((i) => { const href = linkOf(ctx, i.cites); return `<article class="item">${i.label || i.date ? `<p class="meta">${esc([i.label, i.date ? fmtDay(i.date) : null].filter(Boolean).join(' · '))}</p>` : ''}<h3>${href ? `<a href="${esc(href)}">${esc(i.heading)}</a>` : esc(i.heading)}${sup(mark(i.cites))}</h3>${i.text ? `<p>${esc(i.text)}</p>` : ''}</article>`; }).join('')}</section>`).join('')
    + (c.news?.length ? `<section class="sec"><p class="kicker">AI Policy News</p><h2>${NEWS_TITLE}</h2>${c.news.map((n) => { const href = linkOf(ctx, n.cites); return `<article class="item">${n.date ? `<p class="meta">${esc(fmtDay(n.date))}</p>` : ''}<h3>${href ? `<a href="${esc(href)}">${esc(n.headline)}</a>` : esc(n.headline)}${sup(mark(n.cites))}</h3>${n.summary ? `<p>${esc(n.summary)}</p>` : ''}</article>`; }).join('')}</section>` : '');
  const sup = (ns: number[]) => (ns.length ? `<sup class="ref">${ns.map((n) => `<a href="#ref-${n}">${n}</a>`).join(',')}</sup>` : '');
  const sec = c.sections.map((s, k) => `<section class="sec${k > 0 && longEdition ? ' brk' : ''}"><p class="kicker">${esc(SECTION_TITLES[s.id] ?? s.title)}</p><h2>${esc(s.title || SECTION_TITLES[s.id]!)}</h2>${s.intro ? `<p class="lead">${esc(s.intro)}</p>` : ''}
    ${s.items.map((i) => `<article class="item"><h3>${esc(i.heading)}</h3>${i.where || i.who ? `<p class="meta">${esc([i.where, i.who].filter(Boolean).join(' · '))}</p>` : ''}<p>${esc(i.what)}${sup(mark(i.cites))}</p><p><b>Why it matters.</b> ${esc(i.why)}</p>${i.next ? `<p><b>Next.</b> ${esc(i.next)}</p>` : ''}</article>`).join('')}</section>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(c.headline)} · ${P.name} No. ${ctx.number}</title>
<style>
:root{--navy:${C.navy};--ink:${C.ink};--body:${C.body};--muted:${C.muted};--rule:${C.rule};--soft:${C.soft};--accent:${C.accent};--teal:${C.teal}}
*{box-sizing:border-box}html{background:var(--soft)}body{margin:0;color:var(--body);font:17px/1.62 ${SERIF};-webkit-font-smoothing:antialiased}
.wrap{max-width:760px;margin:0 auto;background:#fff;padding:0 0 32px;border-left:1px solid var(--rule);border-right:1px solid var(--rule)}
.mast{background:var(--navy);color:#fff;padding:34px 44px 26px}.mast .name{font:700 34px/1 ${SANS};letter-spacing:.05em;margin:0}.mast .tag{font-style:italic;color:#C9D1E3;margin:8px 0 0}
.mast .ed{font:600 12px ${SANS};letter-spacing:.08em;text-transform:uppercase;color:#C9D1E3;margin:16px 0 0}
.in{padding:0 44px}h1{font:700 34px/1.15 ${SANS};color:var(--ink);margin:34px 0 14px;text-wrap:balance}h2{font:700 25px/1.2 ${SANS};color:var(--navy);margin:4px 0 12px;text-wrap:balance}
h3{font:700 19px/1.3 ${SANS};color:var(--ink);margin:22px 0 4px}.kicker{font:700 11px ${SANS};letter-spacing:.14em;text-transform:uppercase;color:var(--accent);margin:0;border-top:2px solid var(--navy);padding-top:14px}
.lead{color:var(--muted)}.meta{font:600 12.5px ${SANS};color:var(--teal);margin:0 0 6px;letter-spacing:.02em}p{margin:0 0 12px}b{font-family:${SANS};font-size:14px;color:var(--navy)}
.box{background:var(--soft);border-left:3px solid var(--accent);padding:16px 20px;margin:18px 0}.box h4,.glance h4{font:700 12px ${SANS};letter-spacing:.12em;text-transform:uppercase;color:var(--navy);margin:0 0 8px}
.box li{margin:0 0 8px}.box ul{margin:0;padding-left:18px}.glance{margin:26px 0 0}.glance table,.watch table{width:100%;border-collapse:collapse}.glance td,.watch td{border-bottom:1px solid var(--rule);padding:9px 0;vertical-align:top}
.glance td:first-child,.watch td:first-child{font:700 13px ${SANS};color:var(--teal);width:30%;padding-right:14px}.watch td:first-child{color:var(--accent)}
.note{font-style:italic;color:var(--muted);margin-top:22px}.note b{font-style:normal}.sec{margin-top:34px}.ref{font:600 10.5px ${SANS}}.ref a{color:var(--muted);text-decoration:none}
.srcs{font:13.5px/1.55 ${SANS};color:var(--muted)}.srcs a{color:var(--navy)}.foot{font:12.5px/1.6 ${SANS};color:var(--muted);border-top:1px solid var(--rule);margin-top:30px;padding-top:16px}.foot a{color:var(--navy)}
@media (max-width:640px){body{font-size:16px}.mast,.in{padding-left:18px;padding-right:18px}h1{font-size:27px}.mast .name{font-size:26px}.glance td:first-child,.watch td:first-child{width:36%}}
@page{size:A4;margin:16mm 15mm 18mm}
@media print{html{background:#fff}body{font-size:10.5pt;line-height:1.5}h1{font-size:22pt}h2{font-size:15pt}h3{font-size:12pt}.mast{padding:20px 28px 16px}.mast .name{font-size:24pt}.in{padding:0 28px}.sec{margin-top:20px}.wrap{border:0;max-width:none}.brk{break-before:page}.item,.box,tr{break-inside:avoid}h2,h3{break-after:avoid}a{color:inherit;text-decoration:none}.mast{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style></head><body><main class="wrap">
<header class="mast"><p class="name">${P.mast}</p><p class="tag">${P.tagline}</p><p class="ed">No. ${ctx.number}${ctx.provisional ? ' (preview)' : ''} · ${esc(fmtDay(ctx.publishedOn))} · Reporting period ${esc(fmtDay(ctx.periodStart))} – ${esc(fmtDay(ctx.periodEnd))}</p></header>
<div class="in"><h1>${esc(c.headline)}</h1><p>${esc(c.intro)}</p>
${c.key_developments.length ? `<div class="box"><h4>Key developments</h4><ul>${c.key_developments.map((k) => `<li>${esc(k.text)}${sup(mark(k.cites))}</li>`).join('')}</ul></div>` : ''}
${c.at_a_glance.length ? `<div class="glance"><h4>${P.glance}</h4><table>${c.at_a_glance.map((a) => `<tr><td>${esc(a.label)}</td><td>${esc(a.text)}${sup(mark(a.cites))}</td></tr>`).join('')}</table></div>` : ''}
${c.editorial_note ? `<p class="note"><b>Editor’s note.</b> ${esc(c.editorial_note)}</p>` : ''}
${sec}
${blocks}
${c.platform.length ? `<section class="sec"><p class="kicker">Platform intelligence</p><h2>From the platform</h2>${c.platform.map((x) => `<p>${esc(x.text)}${sup(mark(x.cites))}</p>`).join('')}</section>` : ''}
${c.watch_next.length ? `<section class="sec watch"><p class="kicker">${P.watchKicker}</p><h2>${P.watch}</h2><table>${c.watch_next.map((w) => `<tr><td>${esc(w.date ? fmtDay(w.date.length === 7 ? `${w.date}-01` : w.date) : 'Coming up')}</td><td>${esc(w.text)}${sup(mark(w.cites))}</td></tr>`).join('')}</table></section>` : ''}
<section class="sec"><p class="kicker">References</p><h2>Sources</h2><ol class="srcs">${order.map((id, i) => { const s = ctx.sources.get(id)!; const href = s.url ?? s.internal_url ?? ctx.site; return `<li id="ref-${i + 1}"><a href="${esc(href)}">${esc(s.title)}</a>${s.internal_url && s.internal_url !== href ? ` · <a href="${esc(s.internal_url)}">on aipolicy</a>` : ''}</li>`; }).join('')}</ol></section>
<p class="foot">${ctx.cadence === 'weekly' && c.drafting !== 'template' ? WEEKLY_WEB_FOOT : esc(disclosure(c, ctx))} Spotted an error? Tell us through the <a href="${esc(ctx.site)}/contact/">contact page</a>.${opts.forPdf ? '' : ` <a href="${esc(ctx.site)}/newsletter/">Past editions</a>.`}</p>
</div></main></body></html>`;
}

/** Print the web edition to A4 with Chromium. Returns the PDF and its page count; null when no browser is available. */
export async function renderPdf(html: string): Promise<{ pdf: Buffer; pages: number } | null> {
  let chromium: any;
  // require() honours NODE_PATH (where a system-wide Playwright is often installed); dynamic import() does not.
  const req = createRequire(import.meta.url);
  for (const m of ['playwright', 'playwright-core']) { try { ({ chromium } = req(m)); break; } catch { /* next */ } }
  if (!chromium) return null;
  return printWith(chromium, html);
}

/** The printing itself. A browser that is installed but cannot start or print (missing system libraries in the container,
 *  no sandbox, out of memory) means "no PDF", never a failed edition: the text is written and can be approved and sent. */
export async function printWith(chromium: { launch: (o: Record<string, unknown>) => Promise<any> }, html: string): Promise<{ pdf: Buffer; pages: number } | null> {
  let browser: any;
  try {
    browser = await chromium.launch(process.env.PDF_CHROMIUM_PATH ? { executablePath: process.env.PDF_CHROMIUM_PATH } : {});
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'load' });
    const pdf = Buffer.from(await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true }));
    const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;
    return { pdf, pages };
  } catch (e) {
    log('warn', 'weekly PDF not rendered', { component: 'weekly', error: (e as Error).name, detail: redact((e as Error).message.split('\n')[0], 200) });
    return null;
  } finally { await browser?.close().catch(() => {}); }
}
