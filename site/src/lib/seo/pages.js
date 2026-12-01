// Shared pieces of the static record pages (WP-5): their paths, robots value and JSON-LD.
// What a page says comes from the record's public payload only (lib/seo/build-data.js); this file adds no wording.
import { seoRecords, robotsFor, buildJson } from './build-data.js';
import { webPage, legislation, dataset } from './schema.js';

/** getStaticPaths of a record route `…/[key].astro`: one page per built item (eligible or noindex) of the dataset. */
export async function recordPaths(dataset) {
  return (await seoRecords(dataset)).map((item) => ({ params: { key: item.key }, props: { item } }));
}

const urls = (list) => (list ?? []).map((x) => (typeof x === 'string' ? x : x?.url)).filter(Boolean);
const place = (name) => (name ? { '@type': 'Place', name } : undefined);

/**
 * robots, sitemap group, lastmod and JSON-LD of a record page. `kind` picks how the payload is read:
 *   'law'        Law & Standards (/v1/intel/records/:id): WebPage, plus Legislation when the record is a verified legal instrument
 *   'incident'   Incident Map case: WebPage about its country, based on its sources (no Event, no Claim)
 *   'observatory', 'governance-indicator', 'governance-jurisdiction', 'register-country', 'research'
 */
export function recordSeo(kind, item, path, group, { description } = {}) {
  const p = item.record ?? {};
  let nodes = [];
  if (kind === 'law') {
    const r = p.record ?? {};
    nodes = [webPage({ path, name: r.title, description: r.summary, dateModified: item.lastmod, about: place(r.country_name), isBasedOn: [r.official_url, ...urls(p.evidence)] }), legislation(p, { path })];
  } else if (kind === 'incident') {
    const r = p.case ?? p.item ?? p;
    // The description states the legal status first, as the page's own description does (content rule 6).
    nodes = [webPage({ path, name: r.title, description: description ?? r.summary, dateModified: item.lastmod, about: place(r.country_name), isBasedOn: urls(r.sources) })];
  } else if (kind === 'observatory') {
    nodes = [webPage({ path, name: p.title, description: p.summary, dateModified: item.lastmod, isBasedOn: [p.official_decision_url, p.official_url, ...urls(p.sources)] })];
  } else if (kind === 'governance-indicator') {
    const i = p.indicator ?? {};
    nodes = [webPage({ path, name: i.name, description: i.operational_definition, dateModified: item.lastmod })];
  } else if (kind === 'governance-jurisdiction') {
    nodes = [webPage({ path, name: p.jurisdiction?.name, dateModified: item.lastmod, about: place(p.jurisdiction?.name) })];
  } else if (kind === 'register-country') {
    nodes = [webPage({ path, name: p.name, dateModified: item.lastmod, about: place(p.name), isBasedOn: urls((p.sources ?? []).map((s) => s.url ?? s.landing_url)) })];
  } else if (kind === 'research') {
    const o = p.output ?? {};
    nodes = [webPage({ path, name: o.title, description: o.abstract ?? o.summary, dateModified: item.lastmod, isBasedOn: [o.url] })];
  }
  const eligible = item.decision === 'eligible';
  return { robots: robotsFor(item.decision), sitemapGroup: eligible ? group : undefined, lastmod: item.lastmod ?? null, jsonLd: eligible ? nodes : [] };
}

// ------------------------------------------------------------------ descriptions and titles (SEO approval pack S27–S31, S33; owner, 24 Nov 2026)
// Every sentence is filled from the record's own published fields: nothing is added, and a missing field is left out.
const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
/** The first sentence of a text (up to the first ". ", "? " or "! "), or the text itself. A full stop that belongs to
 *  an abbreviation ("N.D.", "U.S.", "Inc.", "No.", "e.g.", "i.e.", "Art.", "v.", an initial such as "J.") does not end
 *  the sentence (1 Dec 2026: "… before US District Court, N.D. Illinois concerning …" was cut at "N.D."). */
const ABBR = /(?:^|[\s(])(?:(?:[A-Za-z]\.){1,4}|Inc|Corp|Co|Ltd|LLC|No|Nos|Art|Arts|Sec|Reg|Dr|Mr|Mrs|Ms|Prof|St|vs|v|cf|approx|est|Dist|Cir|Jr|Sr)\.?$/;
export const firstSentence = (s) => {
  const t = squash(s), re = /[.!?](?=\s|$)/g;
  for (let m; (m = re.exec(t));) {
    if (m[0] === '.' && ABBR.test(t.slice(0, m.index + 1)) && m.index + 1 < t.length) continue;
    return t.slice(0, m.index + 1);
  }
  return t;
};
/** Cut on a word at `max` characters (as hub/lib.js setDescription does at 300). */
export const cutText = (s, max = 300) => { const t = squash(s); return t.length > max ? `${t.slice(0, t.lastIndexOf(' ', max - 3))}…` : t; };
const join = (...parts) => parts.map(squash).filter(Boolean).join(' ');
/** S33: "<title> — <suffix>", or "<title> — aipolicy" when that would pass 60 characters. */
export const shortTitle = (title, suffix) => (`${title} — ${suffix}`.length <= 60 ? `${title} — ${suffix}` : `${title} — aipolicy`);
/** S27 Law & Standards: "<type> of <country> — <status>. <first summary sentence>" (+ the verification label the page shows). */
export function lawDescription(payload) {
  const r = payload?.record ?? {};
  const head = [r.type_label, r.country_name ? `of ${r.country_name}` : null].filter(Boolean).join(' ');
  const lead = [head, r.status_label].filter(Boolean).join(' — ');
  return cutText(join(lead ? `${lead}.` : '', firstSentence(r.summary), r.verification_label ? `${squash(r.verification_label).replace(/\.$/, '')}.` : ''));
}
/** S28 observatory records: "<status label>. <first summary sentence> Record <ID>.", led by the "not a finding" note when given.
 *  The record's own identifier closes the description (1 Dec 2026): two records can share a status and the first
 *  sentence of their summaries (two court cases whose summaries open alike), and no two pages may share a description. */
export function observatoryDescription(r, statusField, note = null) {
  const status = r?.labels?.[statusField];
  const ref = r?.id ? ` Record ${squash(r.id)}.` : '';
  const body = cutText(join(note ?? '', status ? `${squash(status).replace(/\.$/, '')}.` : '', firstSentence(r?.summary)), 300 - ref.length);
  return body ? `${body}${ref}` : '';
}
/** S29 register countries: counts as the page shows them. */
export function registerDescription(d, name) {
  const n = d?.totals?.systems ?? d?.systems ?? d?.n ?? null;
  const sources = d?.sources ?? [];
  const official = sources.filter((x) => x.kind === 'official_register').length;
  if (n == null || !sources.length) return null;
  const from = official === sources.length ? `${official} official register${official === 1 ? '' : 's'}` : `${sources.length} source${sources.length === 1 ? '' : 's'}`;
  return `${n} AI and algorithmic system${n === 1 ? '' : 's'} declared by public bodies in ${name}, from ${from}, each with its official source.`;
}
/** S30 governance: indicator "<name>: <first sentence of its definition>"; jurisdiction with its count of observed indicators. */
export const indicatorDescription = (i) => cutText(join(`${squash(i?.name)}:`, firstSentence(i?.operational_definition)));
export function jurisdictionDescription(d) {
  const n = (d?.groups ?? []).reduce((a, g) => a + (g.indicators?.length ?? 0), 0);
  return n ? `AI governance implementation in ${d.jurisdiction.name}: ${n} indicator${n === 1 ? '' : 's'} observed, each with its source. Not a score.` : null;
}
/** S31 research outputs: "<kind> by <institution or publisher>, <year>. <first sentence of the abstract or summary>". */
export function researchDescription(o, kindName) {
  const by = o?.institution ?? o?.publisher;
  const year = /^\d{4}/.exec(String(o?.publishedOn ?? ''))?.[0];
  const head = [kindName, by ? `by ${by}` : null].filter(Boolean).join(' ') + (year ? `, ${year}` : '');
  return cutText(join(head ? `${head}.` : '', firstSentence(o?.abstract || o?.summary)));
}

/** Dataset JSON-LD of a dataset's landing page (from /v1/datasets at build time; none when not readable). */
export async function datasetNode(id, path, description) {
  const list = await buildJson('/v1/datasets');
  const d = (list?.items ?? []).find((x) => x.id === id);
  return d ? dataset(d, { path, description }) : null;
}
