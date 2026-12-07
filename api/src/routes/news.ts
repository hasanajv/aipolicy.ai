// GET /v1/news/* — AIPolicy News for the website and the app. Serves only published articles (status 'published');
// nothing in draft, review or schedule is reachable here. Public and cacheable.
//
//   /front                 the home page: breaking strip, lead, top stories, latest, sections, regions, most read, briefing
//   /                      list and search: category, tag, region, country, q, from, to, sort (date|relevance), page
//   /article/:slug         one article with sources, corrections, related articles and Related Intelligence
//   /meta                  categories, tags, regions and countries that have published articles
//   /briefing, /briefings  the Daily Briefing
//   /digest, /digests      the daily "Top 5 in AI" digest without AI (news/digest.ts): approved days and items only
//   /sitemap.xml, /feed.xml   Google News sitemap (last 48 hours) and RSS
//   /images/:sha/:w.:fmt   approved images (AVIF, WebP, JPEG)
//   /push/*                web push opt-in
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps, Env } from '../app.js';
import { readJson } from '../app.js';
import { publicImageOf } from '../news/images.js';
import { REGIONS } from '../news/stages.js';
import { pushConfigured, subscribe, unsubscribe } from '../news/push.js';
import { publicDigest, publicDigestDays } from '../news/digest.js';

const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());
/** The first paragraph, cut at a word (never mid-word) when it is long. */
const excerptOf = (body: string | null) => { const p = (body ?? '').split('\n\n')[0] ?? ''; if (p.length <= 320) return p; const cut = p.slice(0, 320); return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,;:–-]+$/, '')}…`; };
const readMin = (body: string | null) => Math.max(1, Math.round((body ?? '').split(/\s+/).length / 220));
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const CARD = `s.id, s.slug, s.headline, s.dek, s.category, s.tags, s.jurisdictions, s.regions, s.published_at, s.public_updated_at, s.breaking, s.image_asset_id, s.body, s.editorial_score,
  (SELECT x.name FROM news_items i JOIN news_sources x ON x.id = i.source_id WHERE i.id = s.primary_item) AS primary_source,
  (SELECT x.name FROM news_items i JOIN news_sources x ON x.id = i.source_id WHERE i.story_id = s.id ORDER BY x.tier, i.published_at LIMIT 1) AS first_source,
  (SELECT count(DISTINCT i.source_id)::int FROM news_items i WHERE i.story_id = s.id) AS sources_count`;
const PUBLISHED = `s.status = 'published' AND s.slug IS NOT NULL`;

const listQuery = z.object({
  category: z.string().regex(/^[a-z0-9-]{2,40}$/).optional(),
  tag: z.string().regex(/^[a-z0-9-]{2,40}$/).optional(),
  region: z.enum(Object.keys(REGIONS) as [string, ...string[]]).optional(),
  country: z.string().regex(/^([A-Z]{2}|EU|INT)$/).optional(),
  q: z.string().trim().min(2).max(100).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  sort: z.enum(['date', 'relevance']).default('date'),
  page: z.coerce.number().int().min(1).max(500).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  before: z.string().regex(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z\|[0-9a-f-]{36}$/).optional(),   // the app's older cursor
  jurisdiction: z.string().regex(/^([A-Z]{2}|EU|INT|UK)$/).optional(),                     // older parameter name
});

export function newsRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();
  const cats = async () => (await db.query<{ slug: string; name: string; description: string }>(`SELECT slug, name, description FROM news_categories WHERE active ORDER BY ord`)).rows;
  const tagNames = async () => new Map((await db.query<{ slug: string; name: string }>(`SELECT slug, name FROM news_tags`)).rows.map((t) => [t.slug, t.name]));
  const countryNames = async () => new Map((await db.query<{ code: string; name: string; slug: string | null }>(`SELECT code, name, slug FROM countries`)).rows.map((c) => [c.code, c]));

  const card = async (r: any, ctx: { cats: Map<string, string>; withImage?: boolean }) => ({
    id: r.id, slug: r.slug, path: `/news/${r.slug}/`, headline: r.headline, subtitle: r.dek, category: r.category ? { slug: r.category, name: ctx.cats.get(r.category) ?? r.category } : null,
    tags: r.tags ?? [], countries: r.jurisdictions ?? [], regions: r.regions ?? [], publishedAt: iso(r.published_at), updatedAt: iso(r.public_updated_at), breaking: !!r.breaking,
    source: r.primary_source ?? r.first_source ?? null, sourcesCount: r.sources_count ?? 0, readingMinutes: readMin(r.body), image: ctx.withImage === false ? null : await publicImageOf(db, r.image_asset_id),
    excerpt: excerptOf(r.body),
  });
  const cache = (c: any, s = 120) => c.header('Cache-Control', `public, max-age=${s}, stale-while-revalidate=${s * 5}`);

  // ---------------------------------------------------------------- front page
  app.get('/front', async (c) => {
    const cm = new Map((await cats()).map((x) => [x.slug, x.name]));
    const recent = (await db.query<any>(`SELECT ${CARD} FROM news_stories s WHERE ${PUBLISHED} AND s.published_at > now() - interval '30 days' ORDER BY s.published_at DESC LIMIT 120`)).rows;
    // Importance first for the lead and top stories: score, decayed by age (a day-old story at 90 ranks with a fresh 72).
    const now = Date.now();
    const weight = (r: any) => Number(r.editorial_score ?? 50) * Math.pow(0.8, (now - new Date(r.published_at).getTime()) / 86_400_000);
    const ranked = [...recent].sort((a, b) => weight(b) - weight(a));
    const lead = ranked[0] ?? null;
    const top = ranked.slice(1, 7);
    const used = new Set([lead?.id, ...top.map((t) => t.id)]);
    const breaking = recent.filter((r) => r.breaking && r.id !== lead?.id && now - new Date(r.published_at).getTime() < 24 * 3600_000).slice(0, 2);
    const sections: Record<string, any[]> = {};
    for (const k of cm.keys()) {
      const rows = (await db.query<any>(`SELECT ${CARD} FROM news_stories s WHERE ${PUBLISHED} AND s.category = $1 ORDER BY s.published_at DESC LIMIT 5`, [k])).rows;
      if (rows.length) sections[k] = await Promise.all(rows.map((r) => card(r, { cats: cm, withImage: true })));
    }
    const regions = (await db.query<{ r: string; n: number }>(`SELECT r, count(*)::int AS n FROM news_stories s, unnest(s.regions) r WHERE ${PUBLISHED} AND s.published_at > now() - interval '90 days' GROUP BY r`)).rows;
    // Most read: real page views of the last 7 days; shown only when there are enough views to mean something.
    const mr = (await db.query<any>(`SELECT ${CARD}, v.n AS views FROM (SELECT story_id, count(*)::int AS n FROM page_views WHERE story_id IS NOT NULL AND at > now() - interval '7 days' GROUP BY story_id) v
      JOIN news_stories s ON s.id = v.story_id WHERE ${PUBLISHED} ORDER BY v.n DESC LIMIT 5`)).rows;
    const totalViews = mr.reduce((a, r) => a + r.views, 0);
    const briefing = (await db.query<any>(`SELECT * FROM news_briefings WHERE status = 'published' ORDER BY day DESC LIMIT 1`)).rows[0];
    cache(c, 120);
    return c.json({
      generatedAt: new Date().toISOString(),
      breaking: await Promise.all(breaking.map((r) => card(r, { cats: cm }))),
      lead: lead ? await card(lead, { cats: cm }) : null,
      top: await Promise.all(top.map((r) => card(r, { cats: cm }))),
      latest: await Promise.all(recent.filter((r) => !used.has(r.id)).slice(0, 12).map((r) => card(r, { cats: cm }))),
      sections, categories: [...cm].map(([slug, name]) => ({ slug, name })),
      regions: Object.entries(REGIONS).map(([slug, name]) => ({ slug, name, count: regions.find((x) => x.r === slug)?.n ?? 0 })),
      mostRead: totalViews >= 30 && mr.length >= 3 ? await Promise.all(mr.map(async (r) => ({ ...(await card(r, { cats: cm, withImage: false })) }))) : null /* view numbers stay in the admin only (owner, 18 Nov 2026) */,
      briefing: briefing ? await briefingOut(briefing) : null,
    });
  });

  // ---------------------------------------------------------------- list and search
  app.get('/', async (c) => {
    const p = listQuery.safeParse(c.req.query());
    if (!p.success) return c.json({ error: 'invalid' }, 400);
    const q = p.data;
    const where = [PUBLISHED], params: unknown[] = [];
    const add = (sql: string, v: unknown) => { params.push(v); where.push(sql.replace('$$', `$${params.length}`)); };
    if (q.category) add(`s.category = $$`, q.category);
    if (q.tag) add(`$$ = ANY(s.tags)`, q.tag);
    if (q.region) add(`$$ = ANY(s.regions)`, q.region);
    const country = q.country ?? (q.jurisdiction === 'UK' ? 'GB' : q.jurisdiction);
    if (country) add(`$$ = ANY(s.jurisdictions)`, country);
    if (q.from) add(`s.published_at >= $$::date`, q.from);
    if (q.to) add(`s.published_at < $$::date + 1`, q.to);
    let rank = '0';
    if (q.q) {
      params.push(q.q);
      const tsv = `to_tsvector('simple', coalesce(s.headline,'') || ' ' || coalesce(s.dek,'') || ' ' || coalesce(s.body,'') || ' ' || array_to_string(s.tags, ' '))`;
      where.push(`(${tsv} @@ plainto_tsquery('simple', $${params.length}) OR s.headline ILIKE '%' || $${params.length} || '%')`);
      rank = `ts_rank(${tsv}, plainto_tsquery('simple', $${params.length}))`;
    }
    if (q.before) { const [at, id] = q.before.split('|'); params.push(at, id); where.push(`(s.published_at, s.id) < ($${params.length - 1}::timestamptz, $${params.length}::uuid)`); }
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM news_stories s WHERE ${where.join(' AND ')}`, params)).rows[0]!.n;
    const order = q.sort === 'relevance' && q.q ? `${rank} DESC, s.published_at DESC` : `s.published_at DESC, s.id DESC`;
    const rows = (await db.query<any>(`SELECT ${CARD} FROM news_stories s WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ${q.limit} OFFSET ${q.before ? 0 : (q.page - 1) * q.limit}`, params)).rows;
    const cm = new Map((await cats()).map((x) => [x.slug, x.name]));
    const items = await Promise.all(rows.map((r) => card(r, { cats: cm })));
    const last = rows[rows.length - 1];
    cache(c, 120);
    return c.json({ items, total, page: q.page, pages: Math.max(1, Math.ceil(total / q.limit)),
      next: rows.length === q.limit && last ? `${iso(last.published_at)}|${last.id}` : null,
      // older clients read these field names
      ...(q.before !== undefined || q.jurisdiction ? {} : {}) });
  });

  // ---------------------------------------------------------------- one article
  const article = async (s: any) => {
    const cm = new Map((await cats()).map((x) => [x.slug, x.name]));
    const tn = await tagNames(), cn = await countryNames();
    const sources = (await db.query<any>(`SELECT x.name, x.category, x.tier, x.homepage, i.url, i.title, i.title_en, i.language, i.published_at FROM news_items i JOIN news_sources x ON x.id = i.source_id
      WHERE i.story_id = $1 ORDER BY x.tier, i.published_at`, [s.id])).rows;
    const used = new Set<string>((s.quality?.attributions ?? []) as string[]);
    const links = (await db.query<any>(`SELECT kind, ref, label FROM news_story_links WHERE story_id = $1`, [s.id])).rows;
    const recIds = links.filter((l) => l.kind === 'record').map((l) => l.ref);
    const records = recIds.length ? (await db.query<any>(`SELECT r.id, r.title, r.kind, r.subtype, r.status, r.country, c.name AS country_name, c.slug AS country_slug FROM intel_records r LEFT JOIN countries c ON c.code = r.country
      WHERE r.id = ANY($1::uuid[]) AND r.state = 'published'`, [recIds])).rows : [];
    const devIds = links.filter((l) => l.kind === 'development').map((l) => l.ref);
    const devs = devIds.length ? (await db.query<any>(`SELECT id, headline, country, event_on, source_url FROM intel_public_developments WHERE id = ANY($1::uuid[]) AND state = 'published'`, [devIds])).rows : [];
    const countries = (s.jurisdictions ?? []).map((k: string) => cn.get(k)).filter(Boolean).map((x: any) => ({ code: x.code, name: x.name, slug: x.slug, hubPath: x.slug ? `/intelligence-hub/countries/${x.slug}/` : null }));
    // Recent developments in the same countries, from the Hub (already verified there).
    const more = (s.jurisdictions ?? []).length ? (await db.query<any>(`SELECT id, headline, country, event_on, source_url FROM intel_public_developments WHERE state = 'published' AND country = ANY($1::text[]) AND NOT (id = ANY($2::uuid[]))
      ORDER BY coalesce(event_on, published_on) DESC NULLS LAST LIMIT 4`, [s.jurisdictions, devIds.length ? devIds : ['00000000-0000-0000-0000-000000000000']])).rows : [];
    const related = (await db.query<any>(`SELECT ${CARD} FROM news_stories s WHERE ${PUBLISHED} AND s.id <> $1 AND (s.category = $2 OR s.jurisdictions && $3::text[] OR s.tags && $4::text[])
      ORDER BY (CASE WHEN s.jurisdictions && $3::text[] THEN 2 ELSE 0 END + CASE WHEN s.tags && $4::text[] THEN 2 ELSE 0 END + CASE WHEN s.category = $2 THEN 1 ELSE 0 END) DESC, s.published_at DESC LIMIT 4`,
      [s.id, s.category, s.jurisdictions ?? [], s.tags ?? []])).rows;
    const prev = (await db.query<any>(`SELECT slug, headline FROM news_stories s WHERE ${PUBLISHED} AND s.published_at < $1 ORDER BY s.published_at DESC LIMIT 1`, [s.published_at])).rows[0] ?? null;
    const next = (await db.query<any>(`SELECT slug, headline FROM news_stories s WHERE ${PUBLISHED} AND s.published_at > $1 ORDER BY s.published_at LIMIT 1`, [s.published_at])).rows[0] ?? null;
    const upd = s.category === 'aipolicy-update' ? (await db.query<any>(`SELECT links FROM news_update_articles WHERE story_id = $1`, [s.id])).rows[0] ?? null : null;
    const OFFICIAL = ['government', 'regulator', 'parliament', 'court', 'multilateral', 'standards', 'hub'];
    return {
      id: s.id, slug: s.slug, path: `/news/${s.slug}/`, headline: s.headline, subtitle: s.dek, body: (s.body ?? '').split(/\n{2,}/).filter(Boolean),
      category: s.category ? { slug: s.category, name: cm.get(s.category) ?? s.category } : null, tags: (s.tags ?? []).map((t: string) => ({ slug: t, name: tn.get(t) ?? t })),
      countries, regions: (s.regions ?? []).map((r: string) => ({ slug: r, name: REGIONS[r] ?? r })), publishedAt: iso(s.published_at), updatedAt: iso(s.public_updated_at), eventDate: s.event_date ? iso(s.event_date)!.slice(0, 10) : null,
      corrections: s.corrections ?? [], breaking: !!s.breaking, readingMinutes: readMin(s.body), words: s.words,
      image: await publicImageOf(db, s.image_asset_id),
      sources: sources.map((x) => ({ publisher: x.name, url: x.url, title: x.title, titleEn: x.title_en && x.title_en !== x.title ? x.title_en : null, language: x.language, official: OFFICIAL.includes(x.category), publishedAt: iso(x.published_at), cited: used.has(x.url) })),
      disclosure: upd ? { aiAssisted: false, reviewedBy: 'automatic', update: true } : { aiAssisted: true, reviewedBy: s.approved_by === 'automatic publication' ? 'automatic' : 'editor' },
      // "aipolicy update" (Phase 4): the records the article is written from, each linked (the official source is on the record page)
      updateLinks: upd ? (upd.links ?? []).map((l: any) => ({ label: String(l.label), path: String(l.path) })) : [],
      related: await Promise.all(related.map((r) => card(r, { cats: cm }))),
      relatedIntelligence: { countries, records: records.map((r) => ({ id: r.id, title: r.title, kind: r.kind, subtype: r.subtype, status: r.status, country: r.country, countryName: r.country_name, path: `/intelligence-hub/record/?id=${r.id}` })),
        developments: [...devs, ...more].map((d) => ({ id: d.id, headline: d.headline, country: d.country, date: d.event_on ? iso(d.event_on)!.slice(0, 10) : null, sourceUrl: d.source_url })) },
      prev: prev ? { slug: prev.slug, headline: prev.headline, path: `/news/${prev.slug}/` } : null, next: next ? { slug: next.slug, headline: next.headline, path: `/news/${next.slug}/` } : null,
    };
  };
  app.get('/article/:slug', async (c) => {
    const slug = c.req.param('slug');
    if (!/^[a-z0-9-]{1,120}$/.test(slug)) return c.json({ error: 'invalid' }, 400);
    const s = (await db.query<any>(`SELECT * FROM news_stories s WHERE s.slug = $1 AND ${PUBLISHED}`, [slug])).rows[0];
    if (!s) return c.json({ error: 'not_found' }, 404);
    cache(c, 300);
    return c.json(await article(s));
  });
  /** Every published article in full, for the site build (static article pages). */
  app.get('/all', async (c) => {
    const rows = (await db.query<any>(`SELECT * FROM news_stories s WHERE ${PUBLISHED} ORDER BY s.published_at DESC LIMIT 2000`)).rows;
    cache(c, 60);
    return c.json({ items: await Promise.all(rows.map(article)) });
  });

  app.get('/meta', async (c) => {
    const tags = (await db.query<any>(`SELECT t.slug, t.name, count(*)::int AS n FROM news_stories s, unnest(s.tags) x JOIN news_tags t ON t.slug = x WHERE ${PUBLISHED} GROUP BY t.slug, t.name ORDER BY 3 DESC`)).rows;
    const countries = (await db.query<any>(`SELECT k AS code, c.name, count(*)::int AS n FROM news_stories s, unnest(s.jurisdictions) k LEFT JOIN countries c ON c.code = k WHERE ${PUBLISHED} GROUP BY k, c.name ORDER BY 3 DESC`)).rows;
    const byCat = (await db.query<any>(`SELECT category, count(*)::int AS n FROM news_stories s WHERE ${PUBLISHED} GROUP BY 1`)).rows;
    cache(c, 600);
    // "aipolicy update" (Phase 4) is listed only once it has a published article (only show what operates)
    return c.json({ categories: (await cats()).map((x) => ({ ...x, count: byCat.find((b) => b.category === x.slug)?.n ?? 0 })).filter((x) => x.slug !== 'aipolicy-update' || x.count > 0), tags, countries, regions: Object.entries(REGIONS).map(([slug, name]) => ({ slug, name })) });
  });

  // ---------------------------------------------------------------- daily briefing
  const briefingOut = async (b: any) => {
    const ids = (b.items ?? []).map((i: any) => i.story_id);
    const rows = ids.length ? (await db.query<any>(`SELECT id, slug, headline, category FROM news_stories WHERE id = ANY($1::uuid[]) AND status = 'published'`, [ids])).rows : [];
    return { day: iso(b.day)!.slice(0, 10), headline: b.headline, intro: b.intro, publishedAt: iso(b.published_at),
      items: (b.items ?? []).map((i: any) => { const r = rows.find((x) => x.id === i.story_id); return r ? { text: i.text, slug: r.slug, path: `/news/${r.slug}/`, headline: r.headline, category: r.category } : null; }).filter(Boolean) };
  };
  app.get('/briefing', async (c) => {
    const day = c.req.query('day');
    const b = (await db.query<any>(`SELECT * FROM news_briefings WHERE status = 'published' ${day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? 'AND day = $1' : ''} ORDER BY day DESC LIMIT 1`, day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? [day] : [])).rows[0];
    // No briefing yet (or none that day): an empty briefing, not an error (QA F12). The page shows "no briefing yet".
    if (!b) { cache(c, 60); return c.json({ day: null, headline: null, intro: null, publishedAt: null, items: [], none: true }); }
    cache(c, 300);
    return c.json(await briefingOut(b));
  });
  app.get('/briefings', async (c) => {
    const rows = (await db.query<any>(`SELECT day, headline FROM news_briefings WHERE status = 'published' ORDER BY day DESC LIMIT 60`)).rows;
    cache(c, 300);
    return c.json({ items: rows.map((r) => ({ day: iso(r.day)!.slice(0, 10), headline: r.headline })) });
  });

  // ---------------------------------------------------------------- the daily digest (no AI; approved days and items only)
  app.get('/digest', async (c) => {
    const day = c.req.query('day');
    const d = await publicDigest(db, day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null);
    cache(c, d ? 300 : 60);
    return c.json(d ?? { day: null, sources: 0, items: [], none: true });
  });
  app.get('/digests', async (c) => {
    cache(c, 300);
    return c.json({ items: await publicDigestDays(db) });
  });

  // ---------------------------------------------------------------- feeds
  const site = deps.cfg.publicSiteUrl.replace(/\/$/, '');
  app.get('/sitemap.xml', async (c) => {
    const rows = (await db.query<any>(`SELECT slug, headline, published_at, jurisdictions FROM news_stories s WHERE ${PUBLISHED} AND s.published_at > now() - interval '48 hours' ORDER BY s.published_at DESC LIMIT 1000`)).rows;
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n${rows.map((r) =>
      `<url><loc>${esc(`${site}/news/${r.slug}/`)}</loc><news:news><news:publication><news:name>aipolicy News</news:name><news:language>en</news:language></news:publication><news:publication_date>${iso(r.published_at)}</news:publication_date><news:title>${esc(r.headline)}</news:title></news:news></url>`).join('\n')}\n</urlset>\n`;
    return c.body(xml, 200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' });
  });
  app.get('/feed.xml', async (c) => {
    const cat = c.req.query('category');
    const rows = (await db.query<any>(`SELECT slug, headline, dek, published_at, category FROM news_stories s WHERE ${PUBLISHED} ${cat && /^[a-z0-9-]+$/.test(cat) ? 'AND s.category = $1' : ''} ORDER BY s.published_at DESC LIMIT 50`, cat && /^[a-z0-9-]+$/.test(cat) ? [cat] : [])).rows;
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>aipolicy News</title><link>${esc(site)}/news/</link><description>The most important AI developments worldwide.</description><language>en</language>
<atom:link href="${esc(deps.cfg.publicApiUrl)}/v1/news/feed.xml" rel="self" type="application/rss+xml"/>
${rows.map((r) => `<item><title>${esc(r.headline)}</title><link>${esc(`${site}/news/${r.slug}/`)}</link><guid isPermaLink="true">${esc(`${site}/news/${r.slug}/`)}</guid><pubDate>${new Date(r.published_at).toUTCString()}</pubDate>${r.category ? `<category>${esc(r.category)}</category>` : ''}<description>${esc(r.dek ?? '')}</description></item>`).join('\n')}
</channel></rss>\n`;
    return c.body(xml, 200, { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' });
  });

  // ---------------------------------------------------------------- images
  app.get('/images/:sha/:file', async (c) => {
    const sha = c.req.param('sha'), m = /^(\d{2,4})\.(avif|webp|jpeg|jpg)$/.exec(c.req.param('file'));
    if (!/^[0-9a-f]{64}$/.test(sha) || !m) return c.json({ error: 'invalid' }, 400);
    const ok = (await db.query(`SELECT 1 FROM news_image_assets a JOIN news_stories s ON s.image_asset_id = a.id WHERE a.sha256 = $1 AND a.status = 'approved' AND s.status = 'published' LIMIT 1`, [sha])).rows.length;
    if (!ok) return c.json({ error: 'not_found' }, 404);
    const fmt = m[2] === 'jpg' ? 'jpeg' : m[2]!;
    const v = (await db.query<{ data: Uint8Array; width: number }>(`SELECT data, width FROM news_image_variants WHERE sha256 = $1 AND format = $2 ORDER BY abs(width - $3) LIMIT 1`, [sha, fmt, Number(m[1])])).rows[0];
    if (!v) return c.json({ error: 'not_found' }, 404);
    return c.body(Buffer.from(v.data), 200, { 'Content-Type': `image/${fmt}`, 'Cache-Control': 'public, max-age=31536000, immutable' });
  });

  // ---------------------------------------------------------------- push
  app.get('/push/key', (c) => c.json({ configured: pushConfigured(), key: process.env.VAPID_PUBLIC_KEY ?? null, topics: ['breaking', 'briefing'] }));
  const subSchema = z.object({ subscription: z.object({ endpoint: z.string().url().max(800).refine((u) => u.startsWith('https://')), keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }) }),
    topics: z.array(z.enum(['breaking', 'briefing'])).min(1).max(2), platform: z.enum(['web', 'app']).default('web') }).strict();
  app.post('/push/subscribe', async (c) => {
    if (!pushConfigured()) return c.json({ error: 'not_configured' }, 503);
    const b = subSchema.safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    await subscribe(db, b.data.subscription, b.data.topics, b.data.platform);
    return c.json({ ok: true });
  });
  app.post('/push/unsubscribe', async (c) => {
    const b = z.object({ endpoint: z.string().url().max(800) }).safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    await unsubscribe(db, b.data.endpoint);
    return c.json({ ok: true });
  });

  // ---------------------------------------------------------------- older addresses
  /** /v1/news/:id — the app's and Hub's older links by id; returns the same article. */
  app.get('/:id', async (c) => {
    const id = c.req.param('id');
    if (!/^[0-9a-f-]{36}$/i.test(id)) return c.json({ error: 'invalid' }, 400);
    const s = (await db.query<any>(`SELECT * FROM news_stories s WHERE s.id = $1 AND ${PUBLISHED}`, [id])).rows[0];
    if (!s) return c.json({ error: 'not_found' }, 404);
    cache(c, 300);
    const a = await article(s);
    return c.json({ ...a, title: a.headline, summary: a.subtitle, body: a.body.join('\n\n'), paragraphs: a.body });
  });

  return app;
}
