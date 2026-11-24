// The newsroom's sources (news_sources: RSS/Atom feeds, listing pages, the GDELT and US Federal Register searches) as a
// connector (M4.3). Reading goes through previewSource — the newsroom's own reader, on the shared client (core/http.ts
// via web.ts) — so the rules are exactly the collector's: feed discovery, robots.txt, the AI-relevance filter. It
// stores nothing in the newsroom's tables (ingest.ts stays the collector that does) and returns what the source lists
// now. Headlines are not stored as documents: the newsroom keeps headline, link and excerpt only.
import type { Connector, ConnectorSource } from '../modules/connectors/types.js';
import { previewSource, type SourceRow } from './ingest.js';

export const newsSourceConnector: Connector = {
  id: 'news-source', label: 'AI Policy News / Intelligence Hub source (newsroom reader)', family: 'feed', methods: [], rowGuard: false,
  appliesTo: (s: ConnectorSource) => s.legacy_table === 'news_sources',
  async collect(src, ctx) {
    const row = (await ctx.db.query<SourceRow>(`SELECT * FROM news_sources WHERE id = $1`, [src.legacy_id])).rows[0];
    if (!row) throw Object.assign(new Error(`news source ${src.legacy_id} not found`), { errorClass: 'validation' });
    const r = await previewSource(row, ctx.fetcher);
    if (r.status !== 'ok') throw Object.assign(new Error(r.error ?? r.status), { errorClass: r.status === 'robots' ? 'robots' : /^http_5/.test(r.status) ? 'http_5xx' : /^http_/.test(r.status) ? 'http_4xx' : 'network' });
    return {
      documents: [], notes: [`method ${r.method}${r.feed ? ` (${r.feed})` : ''}: ${'total' in r ? r.total : r.items.length} items, ${r.items.length} about AI`],
      items: r.items.map((i) => ({ url: i.url, title: i.title, published: i.published ? new Date(i.published).toISOString() : null, summary: i.summary || null })),
    };
  },
};
