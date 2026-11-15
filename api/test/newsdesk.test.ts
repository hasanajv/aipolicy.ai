import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { hashSecret } from '../src/crypto.js';
import { fakeAi } from '../src/ai/llm.js';
import { runNewsPipeline, tokens, similarity, scoreStory } from '../src/news/pipeline.js';
import { runIngest, type SourceConfig } from '../src/news/ingest.js';

const W = { 'x-admin-request': '1' };
const now = new Date().toUTCString();
const feed = (items: [string, string, string][]) => `<rss><channel>${items.map(([t, u, d]) => `<item><title>${t}</title><link>${u}</link><pubDate>${now}</pubDate><description>${d}</description></item>`).join('')}</channel></rss>`;
const ARTICLE = 'The European Commission fined Example Corp €35 million on 12 November 2026 for deploying a hiring algorithm that breached the AI Act. The company said it would appeal.';
const SOURCES: SourceConfig[] = [
  { id: 'commission', name: 'European Commission', homepage: 'https://ec.example', feed: 'https://ec.example/rss', jurisdiction: 'EU', active: true, aiOnly: true, tier: 1, category: 'government' },
  { id: 'wire', name: 'Example Wire', homepage: 'https://wire.example', feed: 'https://wire.example/rss', active: true, aiOnly: true, tier: 1, category: 'wire' },
  { id: 'blog', name: 'Example Blog', homepage: 'https://blog.example', feed: 'https://blog.example/rss', active: true, aiOnly: true, tier: 3, category: 'specialist' },
];
const fetcher = async (url: string) => {
  if (url.endsWith('/robots.txt')) return new Response(url.includes('wire') ? 'User-agent: *\nDisallow: /a/' : 'User-agent: *\nAllow: /');
  if (url === 'https://ec.example/rss') return new Response(feed([['Commission fines Example Corp €35 million over hiring algorithm under AI Act', 'https://ec.example/press/fine', 'AI Act fine.']]));
  if (url === 'https://wire.example/rss') return new Response(feed([['EU fines Example Corp 35 million euros over hiring algorithm, AI Act', 'https://wire.example/a/1', 'Fine under the AI Act.']]));
  if (url === 'https://blog.example/rss') return new Response(feed([['Ten prompts to boost your productivity with AI', 'https://blog.example/p/ten', 'Tips for AI chatbots.']]));
  if (url === 'https://ec.example/press/fine') return new Response(`<html><head><meta property="og:image" content="/img/fine.jpg"></head><body><p>${ARTICLE}</p></body></html>`);
  return new Response('<p>Tips for using chatbots at work, nothing more to say here really.</p>');
};

async function editor(ctx: Awaited<ReturnType<typeof setup>>) {
  await ctx.db.query(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ('ed@x.org','Edith','editor',$1,false)`, [await hashSecret('correct horse battery')]);
  const res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email: 'ed@x.org', password: 'correct horse battery' }) });
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
  return (method: string, path: string, body?: unknown) => ctx.app.request('/admin/api' + path, { method, headers: { 'content-type': 'application/json', cookie, ...W }, body: body === undefined ? undefined : JSON.stringify(body) });
}

// The fake model: writes a story for the fine (one real quote, one invented quote, one invented number in the dek)
// and rejects the productivity listicle.
const ai = fakeAi((task, input) => {
  const titles = input.items.map((i: { title: string }) => i.title).join(' ');
  if (/prompts/.test(titles)) return { decision: 'reject', reject_reason: 'promotional', headline: '', dek: '', why_it_matters: '', body: '', image_brief: '', kind: null, jurisdictions: [], topics: [], significance: 1, key_facts: [], primary_source: null, update_of: null };
  const ec = input.items.findIndex((i: { publisher: string }) => i.publisher === 'European Commission');
  return {
    decision: 'publish', reject_reason: null,
    headline: 'Commission fines Example Corp €35 million under the AI Act',
    dek: 'The European Commission fined Example Corp over a hiring algorithm on 12 November 2026. The company said it would appeal; 40 staff were affected.',
    why_it_matters: 'It is the first fine under the AI Act reported in our sources.',
    body: 'The European Commission fined Example Corp €35 million on 12 November 2026 for deploying a hiring algorithm that breached the AI Act. The company said it would appeal. ' .repeat(1) + 'Commission officials said the decision followed a review of the system. '.repeat(14),
    image_brief: 'A balance scale beside a stack of job applications and a circuit pattern',
    kind: 'enforcement', jurisdictions: ['EU'], topics: ['non_discrimination', 'labour'], significance: 4,
    key_facts: [
      { text: 'Fine of €35 million', quote: 'fined Example Corp €35 million on 12 November 2026', source: ec },
      { text: 'Invented', quote: 'the fine was the largest in EU history', source: ec },
    ],
    primary_source: ec, update_of: null,
  };
});

describe('news pipeline', () => {
  it('groups coverage of one event and ranks it above a weak single-source item', () => {
    const a = tokens('Commission fines Example Corp €35 million over hiring algorithm under AI Act');
    const b = tokens('EU fines Example Corp 35 million euros over hiring algorithm, AI Act');
    expect(similarity(a, b)).toBeGreaterThanOrEqual(0.6);
    expect(similarity(a, tokens('Ten prompts to boost your productivity with AI'))).toBeLessThan(0.2);
    const it = (source: string, tier: number, category: string) => ({ id: source, title: '', url: '', summary: null, published_at: new Date().toISOString(), topics: ['enforcement'], source, homepage: '', tier, category, kind: 'rss' });
    expect(scoreStory([it('EC', 1, 'government'), it('Wire', 1, 'wire')])).toBeGreaterThan(scoreStory([it('Blog', 3, 'specialist')]));
  });

  it('drafts, verifies against sources, and publishes only what an editor accepts', async () => {
    const ctx = await setup({}, { newsFetcher: fetcher as never, ai });
    await runIngest(ctx.db, SOURCES, fetcher as never);
    const r = await runNewsPipeline(ctx.db, ai, fetcher as never, { minScore: -10 });   // draft everything, so the AI rejection path is exercised too
    expect(r).toEqual(expect.objectContaining({ clustered: 3, newStories: 2, drafted: 2, proposed: 1, rejected: 1 }));
    // The wire's robots.txt forbids reading its article; it was respected.
    expect((await ctx.db.query<{ status: string }>(`SELECT t.status FROM news_item_texts t JOIN news_items i ON i.id = t.item_id WHERE i.source_id = 'wire'`)).rows[0]?.status).toBe('robots');

    const ed = await editor(ctx);
    const desk = await (await ed('GET', '/desk/stories')).json() as { items: any[]; counts: Record<string, number> };
    expect(desk.counts).toEqual(expect.objectContaining({ proposed: 1, rejected: 1 }));
    const story = desk.items[0];
    expect(story.items).toHaveLength(2);                                    // two publishers, one story
    expect(story.key_facts).toHaveLength(1);                                // the invented quote was dropped
    expect(story.grounding.ok).toBe(false);
    expect(story.grounding.issues.join(' ')).toMatch(/could not be found word for word/);
    expect(story.grounding.issues.join(' ')).toMatch(/Numbers not found in any source: 40/);
    const rejected = await (await ed('GET', '/desk/stories?status=rejected')).json() as { items: any[] };
    expect(rejected.items[0]).toEqual(expect.objectContaining({ reject_reason: 'promotional', rejected_by_ai: true }));

    expect(((await (await ctx.call('GET', '/v1/news')).json()) as { items: unknown[] }).items).toHaveLength(0);
    // The editor removes the unsupported number, then accepts.
    expect((await ed('PUT', `/desk/stories/${story.id}`, { dek: 'The European Commission fined Example Corp over a hiring algorithm on 12 November 2026. The company said it would appeal.' })).status).toBe(200);
    expect((await ed('POST', `/desk/stories/${story.id}/accept`)).status).toBe(200);
    const pub = await (await ctx.call('GET', '/v1/news')).json() as { items: any[] };
    expect(pub.items).toHaveLength(1);
    expect(pub.items[0]).toEqual(expect.objectContaining({ title: 'Commission fines Example Corp €35 million under the AI Act', source: 'European Commission', url: 'https://ec.example/press/fine', kind: 'enforcement' }));
    expect(pub.items[0].sources.map((s: { name: string }) => s.name)).toEqual(['European Commission', 'Example Wire']);
    // The full story: article, AI illustration (served only once published) and sources.
    // Publisher's photo first (an illustration only when no source has one).
    expect(pub.items[0].image).toEqual(expect.objectContaining({ kind: 'source', url: 'https://ec.example/img/fine.jpg', credit: 'Photo: European Commission' }));
    const full = await (await ctx.call('GET', `/v1/news/${story.id}`)).json() as any;
    expect(full.body).toMatch(/fined Example Corp/);
    // The editor can swap in an AI illustration; it is served only once published.
    expect((await ed('POST', `/desk/stories/${story.id}/image`, { kind: 'generate' })).status).toBe(200);
    const pic = await ctx.call('GET', `/v1/news/${story.id}/image`);
    expect(pic.status).toBe(200);
    expect(pic.headers.get('content-type')).toBe('image/webp');
    expect(((await (await ctx.call('GET', '/v1/news?topic=enforcement&jurisdiction=EU')).json()) as { items: unknown[] }).items).toHaveLength(1);
    expect(((await (await ctx.call('GET', '/v1/news?topic=standards')).json()) as { items: unknown[] }).items).toHaveLength(0);

    expect((await ed('POST', `/desk/stories/${story.id}/unpublish`)).status).toBe(200);
    expect((await ctx.call('GET', `/v1/news/${story.id}/image`)).status).toBe(404);   // drafts' pictures are not public
    expect((await ctx.call('GET', `/v1/news/${story.id}`)).status).toBe(404);
    expect((await ed('GET', `/desk/stories/${story.id}/picture`)).status).toBe(200);  // editors still see it
    expect(((await (await ctx.call('GET', '/v1/news')).json()) as { items: unknown[] }).items).toHaveLength(0);
    expect((await ed('POST', `/desk/stories/${story.id}/reject`, { reason: 'Waiting for the official decision text' })).status).toBe(200);
  });

  it('without an AI provider, stories wait as candidates and nothing is published', async () => {
    const ctx = await setup({}, { newsFetcher: fetcher as never });
    await runIngest(ctx.db, SOURCES, fetcher as never);
    const r = await runNewsPipeline(ctx.db, null, fetcher as never);
    expect(r).toEqual(expect.objectContaining({ newStories: 2, drafted: 0 }));
    expect(((await ctx.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM news_stories WHERE status = 'candidate'`)).rows[0]!.n)).toBe(2);
  });
});

describe('ranking', () => {
  it('puts policy news above product news and never treats one shared word as the same event', () => {
    const it2 = (topics: string[], category = 'media', tier = 2) => ({ id: 'x', title: '', url: '', summary: null, published_at: new Date().toISOString(), topics, source: 'S' + Math.random(), homepage: '', tier, category, kind: 'rss' });
    expect(scoreStory([it2(['enforcement'], 'regulator', 1)])).toBeGreaterThan(scoreStory([it2([], 'company', 1), it2([], 'media')]));
    expect(similarity(tokens('Introducing Mistral Large 4'), tokens('Introducing Cohere North Translate'))).toBe(0);
  });
});

describe('no repeats', () => {
  it('skips a candidate that repeats a story already drafted this week', async () => {
    const { isRepeat } = await import('../src/news/pipeline.js');
    const ctx = await setup();
    await ctx.db.query(`INSERT INTO news_sources (id, name, homepage, kind, active, ai_only) VALUES ('a','A','https://a.example','rss',true,true), ('b','B','https://b.example','rss',true,true)`);
    const s1 = (await ctx.db.query<{ id: string }>(`INSERT INTO news_stories (status, headline, drafted_at) VALUES ('proposed','Acronis reports AI-agent campaign targeting emergency services', now()) RETURNING id`)).rows[0]!.id;
    const s2 = (await ctx.db.query<{ id: string }>(`INSERT INTO news_stories (status) VALUES ('candidate') RETURNING id`)).rows[0]!.id;
    await ctx.db.query(`INSERT INTO news_items (id, source_id, title, url, published_at, story_id) VALUES ('i1','a','Acronis: AI agents targeted emergency services in 11 countries','https://a.example/1', now(), $1),
      ('i2','b','Acronis researchers say AI agents targeted emergency services in 11 countries','https://b.example/2', now(), $2)`, [s1, s2]);
    expect(await isRepeat(ctx.db, s2)).toBe(true);
    expect((await ctx.db.query<any>('SELECT status, reject_reason FROM news_stories WHERE id = $1', [s2])).rows[0]).toEqual({ status: 'rejected', reject_reason: 'duplicate' });
  });
});
