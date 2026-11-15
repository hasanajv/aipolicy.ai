// AI Policy News in the admin panel: the day's edition and the international source register.
// Mounted at /admin/api/newsroom (area: news). Story decisions (accept, edit, reject) stay on /admin/api/desk.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { editionTarget } from '../news/pipeline.js';
import { ingestSource } from '../news/ingest.js';
import { publicHttpUrl } from '../news/web.js';

const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());
const REGIONS = ['Africa', 'Americas', 'Asia', 'Europe', 'Oceania', 'Global'] as const;
const CATEGORIES = ['wire', 'media', 'specialist', 'government', 'regulator', 'parliament', 'court', 'multilateral', 'standards', 'research', 'civil_society', 'company'] as const;
const health = (s: any) => (!s.active ? 'off' : !s.last_fetched_at ? 'unverified' : s.last_error ? 'failing' : 'ok');

export function newsroomAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();

  /** The day's edition: what is published, what waits, and what the crawler brought in. Dates are UTC days. */
  app.get('/today', async (c) => {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(c.req.query('date') ?? '') ? c.req.query('date')! : new Date().toISOString().slice(0, 10);
    const target = await editionTarget(db);
    const one = async <T>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows[0]!;
    const published = (await db.query<any>(`SELECT s.id, s.headline, s.kind, s.jurisdictions, s.significance, s.published_at, s.decided_by,
        (SELECT count(*)::int FROM news_items i WHERE i.story_id = s.id) AS sources
      FROM news_stories s WHERE s.status = 'published' AND s.published_at >= $1::date AND s.published_at < $1::date + 1 ORDER BY s.published_at DESC`, [date])).rows
      .map((r) => ({ ...r, published_at: iso(r.published_at) }));
    const counts = await one<any>(`SELECT
        (SELECT count(*)::int FROM news_stories WHERE status = 'proposed') AS waiting,
        (SELECT count(*)::int FROM news_stories WHERE status = 'candidate' AND first_seen_at > now() - interval '5 days') AS candidates,
        (SELECT count(*)::int FROM news_stories WHERE drafted_at >= $1::date AND drafted_at < $1::date + 1) AS drafted,
        (SELECT count(*)::int FROM news_stories WHERE rejected_by_ai AND drafted_at >= $1::date AND drafted_at < $1::date + 1) AS rejected_by_ai,
        (SELECT count(*)::int FROM news_items WHERE fetched_at >= $1::date AND fetched_at < $1::date + 1) AS collected`, [date]);
    const sources = await one<any>(`SELECT count(*)::int AS total, count(*) FILTER (WHERE active)::int AS active,
        count(*) FILTER (WHERE active AND last_fetched_at IS NOT NULL AND last_error IS NULL)::int AS ok,
        count(*) FILTER (WHERE active AND last_error IS NOT NULL)::int AS failing,
        count(*) FILTER (WHERE active AND last_fetched_at IS NULL)::int AS unverified
      FROM news_sources WHERE purpose IN ('news','both') AND id NOT LIKE 'policy-search-%'`);
    const byRegion = (await db.query<{ region: string; n: number }>(`SELECT coalesce(s.region, 'Global') AS region, count(i.id)::int AS n
      FROM news_items i JOIN news_sources s ON s.id = i.source_id WHERE i.fetched_at >= $1::date AND i.fetched_at < $1::date + 1 GROUP BY 1`, [date])).rows;
    const lastRun = (await db.query<any>(`SELECT started_at, finished_at, ok, stats FROM job_runs WHERE job = 'news' ORDER BY started_at DESC LIMIT 1`)).rows[0];
    return c.json({ date, target, published, counts, sources,
      byRegion: REGIONS.map((r) => ({ region: r, n: byRegion.find((x) => x.region === r)?.n ?? 0 })),
      lastRun: lastRun ? { ...lastRun, started_at: iso(lastRun.started_at), finished_at: iso(lastRun.finished_at) } : null,
      ai: deps.ai?.status() ?? null });
  });

  app.put('/target', async (c) => {
    const body = z.object({ min: z.number().int().min(1).max(40), max: z.number().int().min(1).max(40) }).strict().refine((v) => v.min <= v.max).safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    await db.query(`INSERT INTO settings (key, value, updated_by) VALUES ('news.edition', $1::jsonb, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
      [JSON.stringify(body.data), c.get('staff').name]);
    await audit(deps, c.get('staff'), 'changed the daily news target', `${body.data.min}–${body.data.max} stories`);
    return c.json({ ok: true });
  });

  /** The international source register for AI Policy News, with what each source contributed. */
  app.get('/sources', async (c) => {
    const { rows } = await db.query<any>(`SELECT s.id, s.name, s.homepage, s.newsroom_url, s.feed_url, s.kind, s.discover, s.category, s.region, s.country, s.tier, s.language, s.purpose,
        s.active, s.last_fetched_at, s.last_status, s.last_error, s.managed_in_admin,
        (SELECT count(*)::int FROM news_items i WHERE i.source_id = s.id AND i.fetched_at >= date_trunc('day', now())) AS items_today,
        (SELECT count(*)::int FROM news_items i WHERE i.source_id = s.id AND i.fetched_at > now() - interval '7 days') AS items_7d,
        (SELECT count(DISTINCT i.story_id)::int FROM news_items i JOIN news_stories t ON t.id = i.story_id WHERE i.source_id = s.id AND t.status = 'published' AND t.published_at > now() - interval '30 days') AS stories_30d
      FROM news_sources s WHERE s.purpose IN ('news','both') AND s.id NOT LIKE 'policy-search-%' ORDER BY s.tier, s.region NULLS LAST, s.name`);
    return c.json({ items: rows.map((s) => ({ ...s, last_fetched_at: iso(s.last_fetched_at), health: health(s) })) });
  });

  const addSchema = z.object({
    name: z.string().trim().min(2).max(120), url: z.string().trim().max(500), region: z.enum(REGIONS), country: z.string().regex(/^([A-Z]{2}|EU|INT)$/).nullable(),
    category: z.enum(CATEGORIES), tier: z.number().int().min(1).max(3), language: z.string().regex(/^[a-z]{2}$/).default('en'), aiOnly: z.boolean().default(false),
  }).strict();
  /** Adds a publisher by its homepage or newsroom page; the crawler finds its feed, or reads its list of articles. */
  app.post('/sources', async (c) => {
    const body = addSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid', fields: body.error.issues.map((i) => i.path.join('.')) }, 400);
    const d = body.data;
    if (!publicHttpUrl(d.url)) return c.json({ error: 'invalid', fields: ['url'] }, 400);
    const home = new URL(d.url).origin;
    const id = d.name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'source';
    const { rows } = await db.query<{ id: string }>(`INSERT INTO news_sources (id, name, homepage, newsroom_url, kind, discover, to_newsroom, jurisdiction, country, region, category, tier, language, purpose, ai_only, active, managed_in_admin)
      VALUES ($1,$2,$3,$4,'rss',true,true,$5,$5,$6,$7,$8,$9,'news',$10,true,true) ON CONFLICT (id) DO NOTHING RETURNING id`,
      [id, d.name, home, d.url, d.country, d.region, d.category, d.tier, d.language, d.aiOnly]);
    if (!rows[0]) return c.json({ error: 'exists' }, 409);
    await audit(deps, c.get('staff'), 'added a news source', d.name);
    return c.json({ id }, 201);
  });

  app.put('/sources/:id', async (c) => {
    const body = z.object({ active: z.boolean().optional(), tier: z.number().int().min(1).max(3).optional() }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const { rows } = await db.query<{ name: string }>(`UPDATE news_sources SET active = coalesce($2, active), tier = coalesce($3, tier), managed_in_admin = true WHERE id = $1 RETURNING name`,
      [c.req.param('id'), body.data.active ?? null, body.data.tier ?? null]);
    if (!rows[0]) return c.json({ error: 'not_found' }, 404);
    await audit(deps, c.get('staff'), body.data.active === false ? 'switched a news source off' : body.data.active ? 'switched a news source on' : 'changed a news source', rows[0].name);
    return c.json({ ok: true });
  });

  /** What one source brought in: its latest headlines, newest first. */
  app.get('/sources/:id/items', async (c) => {
    const { rows } = await db.query<any>(`SELECT i.id, i.title, i.url, i.published_at, i.fetched_at, i.story_id, s.status AS story_status, s.headline
      FROM news_items i LEFT JOIN news_stories s ON s.id = i.story_id WHERE i.source_id = $1 ORDER BY i.published_at DESC LIMIT 60`, [c.req.param('id')]);
    return c.json({ items: rows.map((r) => ({ ...r, published_at: iso(r.published_at), fetched_at: iso(r.fetched_at) })) });
  });

  /** Reads one source now, so an editor can see straight away whether it works. */
  app.post('/sources/:id/check', async (c) => {
    const src = (await db.query<any>(`SELECT id, name, kind, feed_url, query, jurisdiction, ai_only, etag, last_modified, homepage, newsroom_url, discover FROM news_sources WHERE id = $1`, [c.req.param('id')])).rows[0];
    if (!src) return c.json({ error: 'not_found' }, 404);
    const { added } = await ingestSource(db, src, deps.newsFetcher);
    const after = (await db.query<any>('SELECT kind, feed_url, last_status, last_error FROM news_sources WHERE id = $1', [src.id])).rows[0];
    await audit(deps, c.get('staff'), 'checked a news source now', src.name, { added, status: after.last_status });
    return c.json({ added, status: after.last_status, error: after.last_error, feed: after.feed_url, kind: after.kind });
  });

  return app;
}
