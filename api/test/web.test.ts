import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { parseRobots, robotsAllows, findFeeds, parseListing, articleText, publicHttpUrl } from '../src/news/web.js';
import { ingestSource } from '../src/news/ingest.js';

describe('crawler rules', () => {
  it('honours robots.txt: our own group first, longest rule wins', () => {
    const txt = 'User-agent: *\nDisallow: /private\nAllow: /private/press\n\nUser-agent: GPTBot\nDisallow: /\n';
    const r = parseRobots(txt);
    expect(robotsAllows(r, '/news/item')).toBe(true);
    expect(robotsAllows(r, '/private/x')).toBe(false);
    expect(robotsAllows(r, '/private/press/1')).toBe(true);
    expect(robotsAllows(parseRobots('User-agent: aipolicy-newsroom\nDisallow: /\nUser-agent: *\nAllow: /'), '/a')).toBe(false);
  });

  it('refuses private and local addresses', () => {
    for (const u of ['http://localhost/x', 'http://127.0.0.1/', 'http://10.0.0.5/', 'http://192.168.1.1/', 'http://169.254.169.254/latest', 'file:///etc/passwd']) expect(publicHttpUrl(u)).toBeNull();
    expect(publicHttpUrl('https://www.edpb.europa.eu/news')).not.toBeNull();
  });

  it('finds feeds, reads listing pages and article text', () => {
    const page = `<html><head><link rel="alternate" type="application/rss+xml" title="News" href="/feed.xml"></head><body>
      <nav><a href="/news/menu-item-that-is-long-enough">Navigation link that is long enough</a></nav>
      <a href="/news/2026/11/regulator-opens-consultation">Regulator opens consultation on AI transparency rules</a>
      <a href="/news/2026/11/regulator-opens-consultation">Regulator opens consultation on AI transparency rules</a>
      <a href="https://other.example/news/x/y">An external headline that should be ignored here</a>
      <a href="/tag/ai">Everything tagged with AI on this website</a></body></html>`;
    expect(findFeeds(page, 'https://reg.example/news')).toEqual(['https://reg.example/feed.xml']);
    expect(parseListing(page, 'https://reg.example/news')).toEqual([{ title: 'Regulator opens consultation on AI transparency rules', url: 'https://reg.example/news/2026/11/regulator-opens-consultation' }]);
    const art = `<script type="application/ld+json">{"@type":"NewsArticle","articleBody":"${'The authority said the rules apply from 2027. '.repeat(6)}"}</script><p>cookie banner text that is long enough to count</p>`;
    expect(articleText(art)).toMatch(/^The authority said the rules apply from 2027\./);
    expect(articleText('<p>Short</p><p>The regulator published its guidance on automated decision-making today.</p>')).toBe('The regulator published its guidance on automated decision-making today.');
  });

  it('discovers a feed on first run, and reads the page when a site has none', async () => {
    const rss = `<rss><channel><item><title>Authority adopts AI guidance</title><link>https://reg.example/news/a</link><pubDate>${new Date().toUTCString()}</pubDate><description>Artificial intelligence guidance adopted.</description></item></channel></rss>`;
    const { db } = await setup({}, {});
    const fetcher = async (url: string) => new Response(url.endsWith('/robots.txt') ? 'User-agent: *\nAllow: /' : url.endsWith('/feed.xml') ? rss
      : url.includes('nofeed') ? '<a href="/news/2026/ai-office-publishes-code-of-practice">AI Office publishes general-purpose AI code of practice</a>' : '<link rel="alternate" type="application/atom+xml" href="/feed.xml">', { status: 200 });
    await db.query(`INSERT INTO news_sources (id, name, homepage, kind, discover, newsroom_url, ai_only, active) VALUES ('a','A','https://reg.example','rss',true,'https://reg.example/news',false,true), ('b','B','https://nofeed.example','rss',true,'https://nofeed.example/news',true,true)`);
    const row = (id: string) => db.query<any>('SELECT id, kind, feed_url, query, jurisdiction, ai_only, etag, last_modified, homepage, newsroom_url, discover FROM news_sources WHERE id = $1', [id]).then((r) => r.rows[0]);
    expect((await ingestSource(db, await row('a'), fetcher as never)).added).toBe(1);
    expect(await row('a')).toEqual(expect.objectContaining({ kind: 'rss', feed_url: 'https://reg.example/feed.xml' }));
    expect((await ingestSource(db, await row('b'), fetcher as never)).added).toBe(1);
    expect((await row('b')).kind).toBe('page');
  });
});
