// The Incident Map's intake feeds as a connector (M4.3). The regulator, court and DPA feeds and pages of im_feeds are
// read through the shared client and parsed exactly as the monthly intake does (itemsOf: RSS/Atom, the lenient feed
// reader for unescaped titles, or headline links of an HTML page); the items that match the keyword rules are returned
// with their keywords. The candidates table (im_candidates) is still written only by the monthly run (monthly.ts):
// this connector stores the feed as a document (M4.4) and reports what it found; it never creates or publishes a case.
import type { Connector, ConnectorSource } from '../modules/connectors/types.js';
import { incidentSettings } from './store.js';
import { itemsOf, keywordMatcher, INTAKE_DAYS } from './monthly.js';

export const incidentFeedConnector: Connector = {
  id: 'incident-feed', label: 'Incident Map intake feed (official feed or page, keyword rules)', family: 'feed', methods: [], rowGuard: false,
  appliesTo: (s: ConnectorSource) => s.legacy_table === 'im_feeds',
  async collect(src, ctx) {
    const kind = String(src.connector_config?.kind ?? (src.connector === 'html_listing' ? 'html' : 'rss'));
    const url = src.feed_url;
    if (!url) throw Object.assign(new Error('the feed has no address'), { errorClass: 'validation' });
    const res = await ctx.http.request(url, { accept: kind === 'html' ? 'text/html,*/*;q=0.5' : 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*;q=0.5', maxBytes: 6 * 1024 * 1024, timeoutMs: 45_000 });
    if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status, errorClass: res.status >= 500 ? 'http_5xx' : 'http_4xx' });
    const items = itemsOf(kind, res.body.toString('utf8'), url);
    if (!items.length) throw Object.assign(new Error(kind === 'html' ? 'the page has no links that look like news items' : 'the address did not return a feed with dated items'), { errorClass: 'parse' });
    const match = keywordMatcher((await incidentSettings(ctx.db)).keywords);
    const cutoff = ctx.now.getTime() - INTAKE_DAYS * 864e5;
    const matched = items.filter((it) => !(it.published && it.published.getTime() < cutoff)).map((it) => ({ it, kws: match(`${it.title} ${it.summary}`) })).filter((x) => x.kws.length);
    return {
      documents: [{ url, role: 'feed', retrieval: res }],
      notes: [`${items.length} items read, ${matched.length} match the keywords (candidates are created by the monthly intake)`],
      items: matched.map(({ it, kws }) => ({ url: it.url, title: it.title, published: it.published ? it.published.toISOString() : null, summary: it.summary || null, fields: { matched_keywords: kws } })),
    };
  },
};
