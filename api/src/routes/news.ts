// GET /v1/news — AI Policy News for the website newsroom and the app's AI News tab.
// Serves only stories an editor accepted on the News desk. Filters: jurisdiction, topic, q (headline search),
// before (cursor), limit. Public and cacheable.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps, Env } from '../app.js';
import { JURISDICTIONS, TOPICS } from '../news/classify.js';

const query = z.object({
  jurisdiction: z.enum(Object.keys(JURISDICTIONS) as [string, ...string[]]).optional(),
  topic: z.enum(Object.keys(TOPICS) as [string, ...string[]]).optional(),
  q: z.string().trim().min(2).max(80).optional(),
  before: z.string().regex(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z\|[0-9a-f-]{36}$/).optional(), // "<published_at>|<story id>"
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

// The site's filter chips use broad topics; stories carry a kind and fine-grained topics.
const TOPIC_SQL: Record<string, string> = {
  legislation: `s.kind IN ('legislation','regulation')`,
  enforcement: `s.kind IN ('enforcement','court')`,
  guidance: `s.kind = 'guidance'`,
  standards: `s.kind = 'standard'`,
  rights: `s.topics && ARRAY['non_discrimination','data_protection','biometrics','transparency','child_safety','elections']::text[]`,
};

export function newsRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();

  app.get('/', async (c) => {
    const parsed = query.safeParse(c.req.query());
    if (!parsed.success) return c.json({ error: 'invalid' }, 400);
    const { jurisdiction, topic, q, before, limit } = parsed.data;
    const where = [`s.status = 'published'`], params: unknown[] = [];
    if (jurisdiction) { params.push(jurisdiction === 'UK' ? 'GB' : jurisdiction); where.push(`($${params.length} = ANY(s.jurisdictions) OR ($${params.length} = 'GB' AND 'UK' = ANY(s.jurisdictions)))`); }
    if (topic) where.push(TOPIC_SQL[topic]!);
    if (q) { params.push(`%${q.replace(/[%_\\]/g, (m) => '\\' + m)}%`); where.push(`(s.headline ILIKE $${params.length} OR s.dek ILIKE $${params.length})`); }
    if (before) {
      const [at, id] = before.split('|');
      params.push(at, id); where.push(`(s.published_at, s.id) < ($${params.length - 1}::timestamptz, $${params.length}::uuid)`);
    }
    params.push(limit + 1);
    const { rows } = await db.query<any>(
      `SELECT s.id, s.headline, s.dek, s.why_it_matters, s.image, s.body IS NOT NULL AS has_body, s.kind, s.jurisdictions, s.topics, s.published_at, s.update_of,
         p.url AS url, ps.name AS source, ps.homepage AS source_url,
         (SELECT json_agg(json_build_object('name', x.name, 'url', i.url) ORDER BY x.tier, i.published_at)
            FROM news_items i JOIN news_sources x ON x.id = i.source_id WHERE i.story_id = s.id) AS sources
       FROM news_stories s
       LEFT JOIN news_items p ON p.id = s.primary_item LEFT JOIN news_sources ps ON ps.id = p.source_id
       WHERE ${where.join(' AND ')} ORDER BY s.published_at DESC, s.id DESC LIMIT $${params.length}`, params);
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    const iso = (d: string | Date) => new Date(d).toISOString();
    c.header('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
    return c.json({
      items: page.map((r) => ({ id: r.id, title: r.headline, url: r.url, summary: r.dek, why: r.why_it_matters || null, publishedAt: iso(r.published_at),
        source: r.source, sourceUrl: r.source_url, sources: (r.sources ?? []).slice(0, 6), kind: r.kind, jurisdictions: r.jurisdictions, topics: r.topics, updateOf: r.update_of,
        image: publicImage(r.image), hasArticle: r.has_body })),
      next: rows.length > limit && last ? `${iso(last.published_at)}|${last.id}` : null,
    });
  });

  /** One published story in full: the article, its picture and every source. */
  app.get('/:id', async (c) => {
    const id = c.req.param('id');
    if (!/^[0-9a-f-]{36}$/i.test(id)) return c.json({ error: 'invalid' }, 400);
    const s = (await db.query<any>(`SELECT s.*, p.url AS url, ps.name AS source FROM news_stories s LEFT JOIN news_items p ON p.id = s.primary_item LEFT JOIN news_sources ps ON ps.id = p.source_id
      WHERE s.id = $1 AND s.status = 'published'`, [id])).rows[0];
    if (!s) return c.json({ error: 'not_found' }, 404);
    const sources = (await db.query<any>(`SELECT x.name, i.url, i.title, x.category, x.tier FROM news_items i JOIN news_sources x ON x.id = i.source_id WHERE i.story_id = $1 ORDER BY x.tier, i.published_at`, [id])).rows;
    c.header('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
    return c.json({ id: s.id, title: s.headline, summary: s.dek, body: s.body, why: s.why_it_matters || null, publishedAt: new Date(s.published_at).toISOString(),
      updatedAt: new Date(s.updated_at).toISOString(), kind: s.kind, jurisdictions: s.jurisdictions, topics: s.topics, url: s.url, source: s.source, image: publicImage(s.image),
      sources: sources.map((x) => ({ name: x.name, url: x.url, title: x.title, official: ['government', 'regulator', 'parliament', 'court', 'multilateral', 'standards'].includes(x.category) })) });
  });

  /** The AI illustration of a published story. */
  app.get('/:id/image', async (c) => {
    const id = c.req.param('id');
    if (!/^[0-9a-f-]{36}$/i.test(id)) return c.json({ error: 'invalid' }, 400);
    const img = (await db.query<{ mime: string; data: Buffer | Uint8Array }>(`SELECT i.mime, i.data FROM news_images i JOIN news_stories s ON s.id = i.story_id WHERE i.story_id = $1 AND s.status = 'published'`, [id])).rows[0];
    if (!img) return c.json({ error: 'not_found' }, 404);
    return c.body(Buffer.from(img.data), 200, { 'Content-Type': img.mime, 'Cache-Control': 'public, max-age=86400' });
  });

  return app;
}

/** Generated pictures are served by the API (an absolute address, so the site and app can load them). */
function publicImage(img: any) {
  if (!img?.url) return null;
  return { url: img.url, credit: img.credit ?? null, alt: img.alt ?? '', kind: img.kind, page: img.page ?? null };
}
