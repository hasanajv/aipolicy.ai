// GET /v1/news — AI Policy News for the website newsroom and the app's AI News tab.
// Public and cacheable. Filters: jurisdiction, topic, q (title search), before (cursor), limit.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps, Env } from '../app.js';
import { JURISDICTIONS, TOPICS } from '../news/classify.js';

const query = z.object({
  jurisdiction: z.enum(Object.keys(JURISDICTIONS) as [string, ...string[]]).optional(),
  topic: z.enum(Object.keys(TOPICS) as [string, ...string[]]).optional(),
  q: z.string().trim().min(2).max(80).optional(),
  before: z.string().regex(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z\|[0-9a-f]{32}$/).optional(), // "<published_at>|<id>"
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export function newsRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();

  app.get('/', async (c) => {
    const parsed = query.safeParse(c.req.query());
    if (!parsed.success) return c.json({ error: 'invalid' }, 400);
    const { jurisdiction, topic, q, before, limit } = parsed.data;
    const where = ['NOT n.hidden'], params: unknown[] = [];
    if (jurisdiction) { params.push(jurisdiction); where.push(`$${params.length} = ANY(n.jurisdictions)`); }
    if (topic) { params.push(topic); where.push(`$${params.length} = ANY(n.topics)`); }
    if (q) { params.push(`%${q.replace(/[%_\\]/g, (m) => '\\' + m)}%`); where.push(`n.title ILIKE $${params.length}`); }
    if (before) {
      const [at, id] = before.split('|');
      params.push(at, id); where.push(`(n.published_at, n.id) < ($${params.length - 1}::timestamptz, $${params.length})`);
    }
    params.push(limit + 1);
    const { rows } = await db.query<{ id: string; title: string; url: string; summary: string | null; published_at: string | Date; jurisdictions: string[]; topics: string[]; source: string; source_url: string }>(
      `SELECT n.id, n.title, n.url, n.summary, n.published_at, n.jurisdictions, n.topics, s.name AS source, s.homepage AS source_url
       FROM news_items n JOIN news_sources s ON s.id = n.source_id
       WHERE ${where.join(' AND ')} ORDER BY n.published_at DESC, n.id DESC LIMIT $${params.length}`, params);
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    const iso = (d: string | Date) => new Date(d).toISOString();
    c.header('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
    return c.json({
      items: page.map((r) => ({ id: r.id, title: r.title, url: r.url, summary: r.summary, publishedAt: iso(r.published_at), source: r.source, sourceUrl: r.source_url, jurisdictions: r.jurisdictions, topics: r.topics })),
      next: rows.length > limit && last ? `${iso(last.published_at)}|${last.id}` : null,
    });
  });

  return app;
}
