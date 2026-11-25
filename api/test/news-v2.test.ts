import { describe, it, expect } from 'vitest';
import sharp from 'sharp';
import { setup } from './helpers.js';
import { hashSecret } from '../src/crypto.js';
import { fakeAi, costOf } from '../src/ai/llm.js';
import { syncSources, type SourceConfig } from '../src/news/ingest.js';
import { scheduleNews } from '../src/news/jobs.js';
import { runQueue } from '../src/intel/runner.js';
import { filterReason, simhash, hamming, regionOf } from '../src/news/stages.js';
import { choose, weightedScore } from '../src/news/assess.js';
import { checkArticle, longestShared } from '../src/news/quality.js';
import { DEFAULTS, budgetGate, BudgetExceeded } from '../src/news/config.js';
import { publishDue } from '../src/news/publish.js';
import { enqueue } from '../src/intel/queue.js';

const W = { 'x-admin-request': '1' };
const now = new Date().toUTCString();
const feed = (items: [string, string, string][]) => `<rss><channel>${items.map(([t, u, d]) => `<item><title>${t}</title><link>${u}</link><pubDate>${now}</pubDate><description>${d}</description></item>`).join('')}</channel></rss>`;
const ARTICLE = 'The European Commission fined Example Corp €35 million on 12 November 2026 for deploying a hiring algorithm that breached the AI Act. The company said it would appeal.';
const SOURCES: SourceConfig[] = [
  { id: 'commission', name: 'European Commission', homepage: 'https://ec.example', feed: 'https://ec.example/rss', jurisdiction: 'EU', country: 'EU', active: true, aiOnly: true, tier: 1, category: 'government', purpose: 'news' },
  { id: 'wire', name: 'Example Wire', homepage: 'https://wire.example', feed: 'https://wire.example/rss', active: true, aiOnly: true, tier: 1, category: 'wire', purpose: 'news' },
  { id: 'blog', name: 'Example Blog', homepage: 'https://blog.example', feed: 'https://blog.example/rss', active: true, aiOnly: true, tier: 3, category: 'specialist', purpose: 'news' },
];
let png: Buffer;
const fetcher = async (url: string) => {
  if (url.endsWith('/robots.txt')) return new Response(url.includes('wire') ? 'User-agent: *\nDisallow: /a/' : 'User-agent: *\nAllow: /');
  if (url === 'https://ec.example/rss') return new Response(feed([['Commission fines Example Corp €35 million over hiring algorithm under AI Act', 'https://ec.example/press/fine', 'AI Act fine.']]));
  if (url === 'https://wire.example/rss') return new Response(feed([['EU fines Example Corp 35 million euros over hiring algorithm, AI Act', 'https://wire.example/a/1', 'Fine under the AI Act.']]));
  if (url === 'https://blog.example/rss') return new Response(feed([['10 prompts to boost your productivity with AI', 'https://blog.example/p/ten', 'Tips for AI chatbots.']]));
  if (url === 'https://ec.example/press/fine') return new Response(`<html><head><meta property="og:image" content="https://ec.example/img/fine.png"></head><body><p>${ARTICLE}</p></body></html>`);
  if (url === 'https://ec.example/img/fine.png') return new Response(png as BodyInit, { headers: { 'content-type': 'image/png' } });
  return new Response('<p>Nothing here.</p>');
};

const BODY = [
  'The European Commission fined Example Corp €35 million on 12 November 2026 after finding that a hiring algorithm the company deployed breached the AI Act, according to the Commission’s announcement. The company said it would appeal the decision.',
  'The decision is among the first penalties announced under the regulation, which sets obligations for systems used in recruitment and other areas the law treats as high risk. Employers and software vendors across the European Union have been preparing for these rules for several years.',
  'Example Wire also reported the fine, describing it as a penalty imposed under the AI Act. Neither report set out how the amount was calculated, and the Commission has not published the full decision. Officials did not say when the company must pay.',
  'For regulators in other jurisdictions, the case offers an early signal of how European enforcement may work in practice. Companies that build or buy automated hiring tools will be watching whether the appeal succeeds, and whether national authorities follow with their own investigations. Legal specialists expect further guidance from the Commission on how employers should document their use of such systems. Trade unions have long argued that automated screening can disadvantage some applicants, and the outcome of the appeal may shape how strictly these protections are applied across member states.',
];
const ai = fakeAi((task, input) => {
  if (task === 'news.assess') return { assessments: input.candidates.map((c: any) => ({
    id: c.id, is_news: true, not_news_reason: 'none', headline_en: 'European Commission fines Example Corp over hiring algorithm under the AI Act',
    scores: { global: 8, policy: 9, technology: 4, society: 7, novelty: 8, credibility: 9, audience: 9 }, confidence: 'high', confidence_reason: 'Official source and a wire agency',
    category: 'policy', tags: ['ai-act', 'employment'], countries: ['EU'], event_date: '2026-11-12', sensitivity: ['legal'], organisations: ['European Commission', 'Example Corp'], reason: 'First AI Act fine.' })) };
  if (task === 'news.write') {
    const ec = input.evidence.findIndex((e: any) => e.publisher === 'European Commission');
    return { decision: 'write', hold_reason: null, headline: 'European Commission fines Example Corp over hiring algorithm under the AI Act', subtitle: 'The company says it will appeal the penalty, one of the first imposed under the EU’s AI rules.',
      paragraphs: BODY, category: 'policy', tags: ['ai-act', 'employment'], countries: ['EU'], event_date: '2026-11-12',
      claims: [{ text: 'The Commission fined Example Corp €35 million', type: 'official_statement', source: ec, quote: 'fined Example Corp €35 million on 12 November 2026' },
        { text: 'The company will appeal', type: 'fact', source: ec, quote: 'The company said it would appeal' }],
      attributions: [ec], sources_disagree: null, related_records: [], image_alt: 'The European Commission building in Brussels' };
  }
  if (task === 'news.verify') return { unsupported: [] };
  throw new Error(`unexpected task ${task}`);
});

async function editor(ctx: Awaited<ReturnType<typeof setup>>, role = 'editor') {
  await ctx.db.query(`INSERT INTO staff_users (email, name, role, password_hash, must_change_password) VALUES ($1,'Edith',$2,$3,false)`, [`${role}@x.org`, role, await hashSecret('correct horse battery')]);
  const res = await ctx.app.request('/admin/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', ...W }, body: JSON.stringify({ email: `${role}@x.org`, password: 'correct horse battery' }) });
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0]!;
  return (method: string, path: string, body?: unknown) => ctx.app.request('/admin/api' + path, { method, headers: { 'content-type': 'application/json', cookie, ...W }, body: body === undefined ? undefined : JSON.stringify(body) });
}

describe('AI Policy News v2: rules', () => {
  it('filters promotional, listicle and old items; fingerprints near-duplicates; maps regions', () => {
    const t = new Date().toISOString();
    expect(filterReason({ title: '10 AI tools you need this week', summary: null, published_at: t }, 72)).toBe('explainer_or_listicle');
    expect(filterReason({ title: 'Black Friday deal on AI assistant subscriptions', summary: null, published_at: t }, 72)).toBe('promotional');
    expect(filterReason({ title: 'Parliament adopts national AI law', summary: null, published_at: new Date(Date.now() - 100 * 3.6e6).toISOString() }, 72)).toBe('old');
    expect(filterReason({ title: 'Parliament adopts national AI law after long debate', summary: null, published_at: t }, 72)).toBeNull();
    const a = simhash('The European Commission fined Example Corp 35 million euros for a hiring algorithm under the AI Act'), b = simhash('The European Commission fined Example Corp 35 million euros for a hiring algorithm under the AI Act.');
    expect(hamming(a, b)).toBeLessThanOrEqual(2);
    expect(hamming(a, simhash('Japan announces a national compute programme for universities'))).toBeGreaterThan(10);
    expect([regionOf('US'), regionOf('BR'), regionOf('SA'), regionOf('KE'), regionOf('JP'), regionOf('DE'), regionOf('EU'), regionOf('INT')]).toEqual(['north_america', 'latin_america', 'middle_east', 'africa', 'asia_pacific', 'europe', 'europe', 'global']);
  });

  it('weights scores, and selects for importance with diversity, never below the minimum', () => {
    expect(weightedScore({ global: 10, policy: 10, technology: 10, society: 10, novelty: 10, credibility: 10, audience: 10 }, DEFAULTS.weights)).toBe(100);
    const p = (id: string, score: number, org: string, category = 'technology', commercial = false) => ({ id, score, category, countries: ['US'], regions: ['north_america'], orgs: [org], commercial, breaking: false, headline: { a: "Acme launches model", b: "Acme opens datacentre", c: "Senate passes oversight bill", d: "Lab publishes benchmark results", e: "Survey finds worker concern" }[id]! });
    const picked = choose([p('a', 80, 'acme', 'technology', true), p('b', 70, 'acme', 'technology', true), p('c', 72, 'senate', 'policy'), p('d', 70, 'lab', 'research'), p('e', 55, 'x', 'society')], [], DEFAULTS);
    expect(picked.map((x) => x.id)).toEqual(['a', 'c', 'd']);   // b: same company and commercial cap; e: below the minimum score
  });

  it('prices exact models and dated snapshots only', () => {
    const prices = { 'gpt-5-mini': { input: 0.25, output: 2 }, 'gpt-5': { input: 1.25, output: 10 } };
    expect(costOf(prices, 'gpt-5-mini-2025-08-07', 1_000_000, 0)).toBe(0.25);
    expect(costOf(prices, 'gpt-5.4-mini', 1000, 1000)).toBeNull();
    expect(costOf(prices, 'gpt-5', 1_000_000, 100_000)).toBe(2.25);
  });

  it('checks articles: invented numbers and dates, copying, missing quotes', () => {
    const ev = [{ index: 0, publisher: 'European Commission', url: 'u', text: ARTICLE, date: '2026-11-12', official: true }];
    const base = { headline: 'European Commission fines Example Corp over hiring algorithm under the AI Act', subtitle: 'The company says it will appeal the penalty, one of the first under the AI Act.', category: 'policy', event_date: '2026-11-12', attributions: [0],
      claims: [{ text: 'fine', type: 'fact', source: 0, quote: 'fined Example Corp €35 million' }] };
    const ok = checkArticle({ ...base, paragraphs: BODY }, ev, { minWords: 200, maxWords: 300, categories: ['policy'], recentHeadlines: [] });
    expect(ok.checks.filter((c) => !c.ok).map((c) => c.id)).toEqual([]);
    const bad = checkArticle({ ...base, paragraphs: [...BODY.slice(0, 3), `${BODY[3]} The fine equals 4% of turnover and takes effect on 3 March.`, ARTICLE], claims: [{ text: 'x', type: 'fact', source: 0, quote: 'a quote that is not there at all' }] }, ev,
      { minWords: 200, maxWords: 300, categories: ['policy'], recentHeadlines: [] });
    const failed = bad.checks.filter((c) => !c.ok).map((c) => c.id);
    expect(failed).toEqual(expect.arrayContaining(['numbers', 'dates', 'claims_quoted', 'copying']));
    expect(bad.ok).toBe(false);
    expect(longestShared('a b c d e f', 'x a b c d y')).toBe(4);
  });
});

describe('AI Policy News v2: pipeline', () => {
  it('crawls, filters, clusters, assesses, selects, writes, checks, waits for an editor, then publishes', async () => {
    png = await sharp({ create: { width: 1200, height: 800, channels: 3, background: { r: 40, g: 60, b: 90 } } }).png().toBuffer();
    const ctx = await setup({}, { newsFetcher: fetcher as any, ai });
    await syncSources(ctx.db, SOURCES);
    const sch = await scheduleNews(ctx.db, { by: 'test' });
    expect(sch.crawls).toBe(3);
    await ctx.db.query(`UPDATE intel_jobs SET run_after = now() WHERE type = 'news_cycle'`);
    await runQueue(ctx.db, ai, fetcher as any, { types: ['news_crawl', 'news_cycle'] });
    const items = (await ctx.db.query<any>(`SELECT source_id, filtered, story_id IS NOT NULL AS clustered FROM news_items ORDER BY source_id`)).rows;
    expect(items).toEqual([{ source_id: 'blog', filtered: 'explainer_or_listicle', clustered: false }, { source_id: 'commission', filtered: null, clustered: true }, { source_id: 'wire', filtered: null, clustered: true }]);
    const stories = (await ctx.db.query<any>(`SELECT id, status, editorial_score, confidence, category FROM news_stories`)).rows;
    expect(stories).toHaveLength(1);   // the Commission and the wire report the same event
    expect(stories[0]).toMatchObject({ status: 'awaiting_generation', confidence: 'high', category: 'policy' });
    expect(Number(stories[0].editorial_score)).toBeGreaterThan(75);

    await runQueue(ctx.db, ai, fetcher as any, { types: ['news_write'] });
    const s = (await ctx.db.query<any>(`SELECT * FROM news_stories`)).rows[0];
    expect(s.status).toBe('awaiting_verification');                          // legal development: a person decides
    expect(s.review_reasons).toEqual(expect.arrayContaining(['sensitive_legal', 'legal_development']));
    expect(s.quality.ok).toBe(true);
    expect(s.words).toBeGreaterThanOrEqual(200);
    expect(s.slug).toBe('european-commission-fines-example-corp-over-hiring-algorithm-under-the');
    expect(((await ctx.call('GET', '/v1/news/front')).json() as any)).toBeTruthy();
    expect((await (await ctx.call('GET', `/v1/news/article/${s.slug}`)).json())).toEqual({ error: 'not_found' });   // nothing public before approval

    // The publisher's image is recorded but not used: no licence on record.
    const imgs = (await ctx.db.query<any>(`SELECT id, status, kind FROM news_image_assets WHERE story_id = $1`, [s.id])).rows;
    expect(imgs).toEqual([{ id: imgs[0].id, status: 'candidate', kind: 'official' }]);

    const call = await editor(ctx);
    expect((await call('PUT', '/news/settings/budget', { dailyUsd: 1, monthlyUsd: 1, maxCallsPerDay: 1 })).status).toBe(403);   // money settings: admins only
    expect((await call('POST', `/news/images/${imgs[0].id}/approve`, {})).status).toBe(400);   // a licence and credit are required
    expect((await call('POST', `/news/images/${imgs[0].id}/approve`, { licence: 'CC BY 4.0', licence_url: 'https://creativecommons.org/licenses/by/4.0/', attribution: 'Photo: European Commission' })).status).toBe(200);
    const pub = await (await call('POST', `/news/articles/${s.id}/publish`, {})).json() as any;
    expect(pub.status).toBe('published');

    const art = await (await ctx.call('GET', `/v1/news/article/${s.slug}`)).json() as any;
    expect(art.headline).toContain('Example Corp');
    expect(art.body).toHaveLength(4);
    expect(art.sources.map((x: any) => x.publisher).sort()).toEqual(['European Commission', 'Example Wire']);
    expect(art.sources.find((x: any) => x.publisher === 'European Commission').official).toBe(true);
    expect(art.disclosure.aiAssisted).toBe(true);
    expect(art.image.credit).toBe('Photo: European Commission');
    expect(art.relatedIntelligence.countries.map((c: any) => c.code)).toEqual(['EU']);
    expect((await ctx.call('GET', `${art.image.src.replace('/v1', '/v1')}/960.webp`)).status).toBe(200);
    const front = await (await ctx.call('GET', '/v1/news/front')).json() as any;
    expect(front.lead.slug).toBe(s.slug);
    expect(front.mostRead).toBeNull();                                       // no fabricated readership
    const search = await (await ctx.call('GET', '/v1/news?q=hiring&sort=relevance')).json() as any;
    expect(search.items.map((i: any) => i.slug)).toEqual([s.slug]);
    expect(await (await ctx.call('GET', '/v1/news/sitemap.xml')).text()).toContain(`/news/${s.slug}/`);

    // A published article changes only with a public note; every change is a version.
    expect((await call('PUT', `/news/articles/${s.id}`, { headline: 'European Commission fines Example Corp under the AI Act over hiring tool' })).status).toBe(400);
    expect((await call('PUT', `/news/articles/${s.id}`, { headline: 'European Commission fines Example Corp under the AI Act over hiring tool', note: { kind: 'correction', text: 'An earlier headline misdescribed the system.' } })).status).toBe(200);
    const after = await (await ctx.call('GET', `/v1/news/article/${s.slug}`)).json() as any;
    expect(after.corrections[0].kind).toBe('correction');
    expect(after.updatedAt).not.toBeNull();
    expect(after.slug).toBe(s.slug);                                         // links keep working
    const detail = await (await call('GET', `/news/articles/${s.id}`)).json() as any;
    expect(detail.article.versions.map((v: any) => v.source)).toEqual(expect.arrayContaining(['ai', 'editor', 'system']));
    const ov = await (await call('GET', '/news/overview')).json() as any;
    expect(ov.today.published).toBe(1);
    expect(ov.sources.total).toBe(3);
  });

  it('stops AI calls at the budget and postpones the job instead of failing it', async () => {
    const ctx = await setup({}, { newsFetcher: fetcher as any, ai });
    await ctx.db.query(`INSERT INTO ai_runs (task, provider, model, ok, input_tokens, output_tokens, ms, cost_usd) VALUES ('news.write','openai','gpt-5-mini',true,1000,1000,1,5)`);
    const s = { ...DEFAULTS, budget: { dailyUsd: 3, monthlyUsd: 60, maxCallsPerDay: 400 } };
    await expect(budgetGate(ctx.db, s, 'gpt-5-mini')).rejects.toBeInstanceOf(BudgetExceeded);
    await expect(budgetGate(ctx.db, { ...s, budget: { dailyUsd: null, monthlyUsd: 100, maxCallsPerDay: null } }, 'unpriced-model')).rejects.toThrow(/no price/);
    const sid = (await ctx.db.query<{ id: string }>(`INSERT INTO news_stories (status, headline) VALUES ('awaiting_generation', 'x') RETURNING id`)).rows[0]!.id;
    await ctx.db.query(`INSERT INTO news_sources (id, name, homepage) VALUES ('s1','S','https://s.example')`);
    await ctx.db.query(`INSERT INTO news_items (id, source_id, title, url, published_at, story_id) VALUES ('aaaa', 's1', 'A story', 'https://s.example/a', now(), $1)`, [sid]);
    await enqueue(ctx.db, { type: 'news_write', story_id: sid });
    await runQueue(ctx.db, ai, fetcher as any, { types: ['news_write'] });
    const j = (await ctx.db.query<any>(`SELECT status, attempts, run_after > now() + interval '1 minute' AS later FROM intel_jobs WHERE type = 'news_write'`)).rows[0];
    expect(j).toEqual({ status: 'queued', attempts: 0, later: true });
    expect((await publishDue(ctx.db)).published).toBe(0);
  });
});
