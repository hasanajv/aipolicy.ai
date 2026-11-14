import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { setup } from './helpers.js';
import { parseFeed, runIngest, canonicalUrl, type SourceConfig } from '../src/news/ingest.js';
import { classify, isAiRelated } from '../src/news/classify.js';

const fixture = (n: string) => fs.readFileSync(new URL(`./fixtures/${n}`, import.meta.url), 'utf8');
const sources: SourceConfig[] = [
  { id: 'reg', name: 'Example regulator', homepage: 'https://regulator.example', feed: 'https://regulator.example/rss', jurisdiction: 'EU', active: true },
  { id: 'std', name: 'Standards body', homepage: 'https://standards.example', feed: 'https://standards.example/atom', aiOnly: true, active: true },
  { id: 'off', name: 'Not configured', homepage: 'https://off.example', feed: '', active: true },
];
const fakeFetch = (calls: string[] = []) => async (url: string, init: RequestInit) => {
  calls.push(url + ' ' + JSON.stringify(init.headers));
  if (url.endsWith('/rss')) return new Response(fixture('rss.xml'), { headers: { etag: '"v1"' } });
  if (url.endsWith('/atom')) return new Response(fixture('atom.xml'));
  return new Response('nope', { status: 404 });
};

describe('news parsing and tagging', () => {
  it('parses RSS and Atom, cleans HTML, resolves relative links, drops undated items', () => {
    const rss = parseFeed(fixture('rss.xml'), 'https://regulator.example/rss');
    expect(rss.map((i) => i.url)).toEqual(['https://regulator.example/news/ai-guidance', 'https://regulator.example/news/parking', 'https://regulator.example/news/fine']);
    expect(rss[0]!.summary).toBe('The regulator published draft guidance on the use of artificial intelligence in the EU.');
    const atom = parseFeed(fixture('atom.xml'), 'https://standards.example/atom');
    expect(atom[0]!.url).toBe('https://standards.example/news/iso-ai');
  });
  it('strips tracking parameters and rejects non-http links', () => {
    expect(canonicalUrl('https://a.example/x?utm_medium=y&id=3#z', 'https://a.example')).toBe('https://a.example/x?id=3');
    expect(canonicalUrl('javascript:alert(1)', 'https://a.example')).toBeNull();
  });
  it('tags jurisdictions and topics transparently', () => {
    expect(isAiRelated('Annual report on parking permits')).toBe(false);
    const t = classify('Fine issued over biased algorithm in hiring in the UK', 'EU');
    expect(t.jurisdictions).toEqual(['EU', 'UK']);
    expect(t.topics).toEqual(expect.arrayContaining(['enforcement', 'rights']));
  });
});

describe('ingest + GET /v1/news', () => {
  it('stores only AI items, deduplicates across sources, and serves them newest first', async () => {
    const { db, call } = await setup();
    const calls: string[] = [];
    const res = await runIngest(db, sources, fakeFetch(calls));
    expect(res).toEqual({ reg: 2, std: 1 }); // parking dropped (not AI), duplicate fine dropped, unconfigured source skipped
    expect(calls.some((c) => c.includes('aipolicy-newsroom'))).toBe(true);

    const body = await (await call('GET', '/v1/news')).json() as { items: { title: string; source: string; jurisdictions: string[]; topics: string[] }[]; next: string | null };
    expect(body.items.map((i) => i.title)).toEqual([
      'New AI management system standard published',
      'Fine issued over biased algorithm in hiring',
      'Regulator opens consultation on AI guidance for automated decision-making',
    ]);
    expect(body.items[1]!.source).toBe('Example regulator');
    expect(body.next).toBeNull();

    // second run sends the stored ETag (conditional request)
    const calls2: string[] = [];
    await runIngest(db, sources, fakeFetch(calls2));
    expect(calls2.find((c) => c.includes('/rss'))).toContain('If-None-Match');
  });

  it('filters by jurisdiction, topic and text, paginates with a cursor, and is cacheable', async () => {
    const { db, call } = await setup();
    await runIngest(db, sources, fakeFetch());
    const get = async (q: string) => (await call('GET', '/v1/news' + q)).json() as Promise<{ items: { title: string }[]; next: string | null }>;
    expect((await get('?jurisdiction=UK')).items.map((i) => i.title)).toEqual(['Fine issued over biased algorithm in hiring']);
    expect((await get('?topic=standards')).items).toHaveLength(1);
    expect((await get('?q=consultation')).items).toHaveLength(1);
    const p1 = await get('?limit=2');
    expect(p1.items).toHaveLength(2);
    const p2 = await get('?limit=2&before=' + encodeURIComponent(p1.next!));
    expect(p2.items.map((i) => i.title)).toEqual(['Regulator opens consultation on AI guidance for automated decision-making']);
    const r = await call('GET', '/v1/news');
    expect(r.headers.get('cache-control')).toContain('public');
    expect((await call('GET', '/v1/news?jurisdiction=XX')).status).toBe(400);
  });

  it('hidden items are not served', async () => {
    const { db, call } = await setup();
    await runIngest(db, sources, fakeFetch());
    await db.query(`UPDATE news_items SET hidden = true WHERE title LIKE 'Fine%'`);
    const body = await (await call('GET', '/v1/news')).json() as { items: unknown[] };
    expect(body.items).toHaveLength(2);
  });
});
