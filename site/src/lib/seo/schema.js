// JSON-LD builders (docs/SEO-ARCHITECTURE.md §2.6, WP-4). Rules:
//   * only facts the page itself shows, taken from the same data the page renders (no new wording, no claims);
//   * nothing CLAUDE.md forbids: no "peer-reviewed", no live registry, no affiliations, no people (staff names never
//     leave the server), no ratings or reviews, no sameAs until the owner lists real profiles;
//   * the Bias Registry never gets record markup (its reports are never pages);
//   * Legislation only for Law & Standards records whose verification is in the verified group, and only with the
//     fields the record shows; incidents and observatory records are WebPage + about + isBasedOn (no Event, no Claim).
// scripts/seo-check.mjs validates every block (required properties, links into the build, forbidden wording).
export const SITE = 'https://aipolicy.ai';
export const ORG_ID = `${SITE}/#organization`;
export const SITE_ID = `${SITE}/#website`;
export const BRAND = 'aipolicy';

const abs = (href) => (href ? new URL(href, SITE).href : undefined);
/** Drop undefined, null, '' and empty arrays (recursively), so a block never states an empty value. */
export function clean(v) {
  if (Array.isArray(v)) { const a = v.map(clean).filter((x) => x !== undefined); return a.length ? a : undefined; }
  if (v && typeof v === 'object') {
    const o = {};
    for (const [k, x] of Object.entries(v)) { const c = clean(x); if (c !== undefined) o[k] = c; }
    return Object.keys(o).length ? o : undefined;
  }
  return v === null || v === '' || (typeof v === 'number' && !Number.isFinite(v)) ? undefined : v;
}
const plain = (s, max = 5000) => {
  const t = String(s ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, t.lastIndexOf(' ', max - 1))}…` : t || undefined;
};
const isoDate = (d) => (d && !Number.isNaN(Date.parse(d)) ? new Date(d).toISOString() : undefined);
const day = (d) => (d && /^\d{4}(-\d{2}(-\d{2})?)?$/.test(String(d)) ? String(d) : isoDate(d)?.slice(0, 10));
const httpUrl = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : undefined; } catch { return undefined; } };

/** The publisher, as /imprint/ and the footer state it (name, address locality and country). No email: the mailbox is not open yet (C1). */
export const organization = () => ({
  '@type': 'Organization', '@id': ORG_ID, name: BRAND, url: `${SITE}/`,
  logo: { '@type': 'ImageObject', url: `${SITE}/apple-touch-icon.png`, width: 180, height: 180 },
  address: { '@type': 'PostalAddress', addressLocality: 'Bern', addressCountry: 'CH' },
});
/** The site, with the site search (/search/?q=, a real, deep-linkable page). */
export const website = () => ({
  '@type': 'WebSite', '@id': SITE_ID, name: BRAND, url: `${SITE}/`, inLanguage: 'en', publisher: { '@id': ORG_ID },
  potentialAction: { '@type': 'SearchAction', target: { '@type': 'EntryPoint', urlTemplate: `${SITE}/search/?q={search_term_string}` }, 'query-input': 'required name=search_term_string' },
});

/** BreadcrumbList from the trail the page shows: [{ name, href }], the last item being the page itself (href optional). */
export function breadcrumbList(trail, pagePath) {
  const items = (trail ?? []).filter((x) => x && x.name);
  if (items.length < 2) return null;
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((x, i) => clean({ '@type': 'ListItem', position: i + 1, name: plain(x.name, 200), item: abs(x.href ?? (i === items.length - 1 ? pagePath : undefined)) })),
  };
}

/** A data page (record, country profile, register country): WebPage with what it is about and what it is based on. */
export function webPage({ path, name, description, dateModified, about, isBasedOn, type = 'WebPage' }) {
  return clean({
    '@type': type, '@id': `${abs(path)}#webpage`, url: abs(path), name: plain(name, 300), description: plain(description, 500), inLanguage: 'en',
    isPartOf: { '@id': SITE_ID }, publisher: { '@id': ORG_ID }, dateModified: isoDate(dateModified), about, isBasedOn: (isBasedOn ?? []).map(httpUrl).filter(Boolean),
  });
}

/**
 * Dataset (Google Dataset Search) for a dataset's landing page, from /v1/datasets: name, the page's own lede as the
 * description, licence, creator, dateModified (data as of), citation and the methodology link. The Bias Registry
 * (aggregate only, publishes nothing yet) gets none. `distribution` is not stated: downloads need a free reader account.
 */
export function dataset(d, { path, description }) {
  if (!d || d.aggregate_only || d.id === 'bias-registry') return null;
  return clean({
    '@type': 'Dataset', '@id': `${abs(path)}#dataset`, name: d.name, alternateName: d.short_name !== d.name ? d.short_name : undefined,
    description: plain(description ?? d.description, 5000), url: abs(path), inLanguage: 'en',
    license: httpUrl(d.licence?.url), creator: { '@id': ORG_ID }, publisher: { '@id': ORG_ID }, includedInDataCatalog: undefined,
    dateModified: isoDate(d.data_as_of), citation: plain(d.citation?.text, 1000), version: d.version ?? undefined,
    isPartOf: { '@id': SITE_ID }, subjectOf: d.methodology_url ? { '@type': 'WebPage', url: abs(d.methodology_url) } : undefined,
  });
}

/** Verified group of the Law & Standards verification outcomes (= api eligibility VERIFIED_OUTCOMES). */
export const VERIFIED = ['verified_primary', 'verified_multiple'];
/**
 * A Law & Standards record. Legislation only for binding legal instruments whose verification is in the verified
 * group; otherwise null (the page keeps its WebPage block). Dates only as the record shows them.
 */
export function legislation(payload, { path }) {
  const r = payload?.record, vf = payload?.verification;
  if (!r || r.kind !== 'legal') return null;
  const outcome = vf?.outcome ?? r.verification_outcome;
  if (!VERIFIED.includes(outcome)) return null;
  return clean({
    '@type': 'Legislation', '@id': `${abs(path)}#legislation`, name: plain(r.title, 300), alternateName: r.original_title && r.original_title !== r.title ? plain(r.original_title, 300) : undefined,
    legislationJurisdiction: r.country_name ? { '@type': 'AdministrativeArea', name: r.country_name } : undefined,
    legislationDate: day(r.adopted_on), datePublished: day(r.published_on),
    legislationType: r.type_label ?? undefined, url: httpUrl(r.official_url), mainEntityOfPage: abs(path),
    isBasedOn: [httpUrl(r.official_url)].filter(Boolean),
  });
}

/** NewsArticle publisher with a sized logo (WP-4 fix of the 180 px touch icon without size). */
export const newsPublisher = () => ({ '@type': 'Organization', '@id': ORG_ID, name: BRAND, url: `${SITE}/`, logo: { '@type': 'ImageObject', url: `${SITE}/apple-touch-icon.png`, width: 180, height: 180 } });

/** One JSON-LD document from several nodes (null nodes are dropped). */
export function graph(nodes) {
  const list = (nodes ?? []).map(clean).filter(Boolean);
  return list.length ? { '@context': 'https://schema.org', '@graph': list } : null;
}
/** Safe for a <script type="application/ld+json"> body. */
export const ldJson = (doc) => JSON.stringify(doc).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16)}`);
