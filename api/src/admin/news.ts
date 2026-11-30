// Admin: AIPolicy News control centre, mounted at /admin/api/news (area "news": admins and editors).
// Everything shown is read from the database at request time; crawling and writing run as background jobs on the
// queue (intel_jobs) — a request only queues work, it never crawls or calls the AI itself, except "test a source".
// Money settings (budgets, prices, models) can be changed by admins only.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { getSetting } from '../modules/config/store.js';
import { enqueue, setCrawlerPaused } from '../intel/queue.js';
import { previewSource, type SourceRow } from '../news/ingest.js';
import { publicHttpUrl } from '../news/web.js';
import { DEFAULTS, DIMENSIONS, DIMENSION_LABELS, newsSettings, setNewsSetting, newsSpend, aiPrices, type NewsSettings } from '../news/config.js';
import { NEWS_SOURCE_WHERE, scheduleNews } from '../news/jobs.js';
import { storyItems, REGIONS } from '../news/stages.js';
import { assessStories, activeTaxonomy } from '../news/assess.js';
import { recheckArticle } from '../news/write.js';
import { approve, archive, editStory, nextSlot, reject, saveVersion, unpublish } from '../news/publish.js';
import { approveImage, rejectImage, searchOpenverse, storeImage } from '../news/images.js';
import { getPrompt, promptHistory, savePrompt, activatePrompt } from '../ai/prompts.js';
import { costOf } from '../ai/llm.js';
import { readCatalogue, upsertModel } from '../ai/catalogue.js';
import { notify, pushConfigured } from '../news/push.js';
import { makeDailyBriefing } from '../news/daily.js';

const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());
const uuid = /^[0-9a-f-]{36}$/i;
const NEWS_TYPES = ['news_crawl', 'news_cycle', 'news_write', 'news_research', 'news_discover'];
const PROMPTS = ['news-writer', 'news-assessor', 'news-verifier', 'news-daily'] as const;
const STATUSES = ['discovered', 'duplicate', 'assessed', 'selected', 'awaiting_generation', 'generated', 'awaiting_verification', 'approved', 'scheduled', 'published', 'rejected', 'archived'] as const;
const SOURCE_CATEGORIES = ['wire', 'media', 'specialist', 'government', 'regulator', 'parliament', 'court', 'multilateral', 'standards', 'research', 'civil_society', 'company'] as const;

export function newsAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const fetcher = deps.newsFetcher ?? fetch;
  const isAdmin = (c: any) => c.get('staff').role === 'admin';
  const by = (c: any) => c.get('staff').name as string;
  const q1 = async <T = any>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows[0]!;

  // ================================================================ 9.1 dashboard
  app.get('/overview', async (c) => {
    const s = await newsSettings(db);
    const src = await q1(`SELECT count(*)::int AS total, count(*) FILTER (WHERE active)::int AS active,
        count(*) FILTER (WHERE active AND last_error IS NOT NULL)::int AS errors, count(*) FILTER (WHERE active AND last_fetched_at IS NULL)::int AS never
      FROM news_sources WHERE ${NEWS_SOURCE_WHERE}`);
    const today = await q1(`SELECT
        (SELECT count(*)::int FROM news_items WHERE fetched_at >= date_trunc('day', now())) AS discovered,
        (SELECT count(*)::int FROM news_items WHERE fetched_at >= date_trunc('day', now()) AND filtered IS NOT NULL) AS filtered,
        (SELECT count(*)::int FROM news_stories WHERE first_seen_at >= date_trunc('day', now())) AS stories,
        (SELECT count(*)::int FROM news_stories WHERE status = 'duplicate' AND updated_at >= date_trunc('day', now())) AS duplicates,
        (SELECT count(*)::int FROM news_stories WHERE assessed_at >= date_trunc('day', now())) AS assessed,
        (SELECT count(*)::int FROM news_stories WHERE selected_at >= date_trunc('day', now())) AS selected,
        (SELECT count(*)::int FROM news_stories WHERE generated_at >= date_trunc('day', now())) AS generated,
        (SELECT count(*)::int FROM news_stories WHERE published_at >= date_trunc('day', now())) AS published,
        (SELECT count(*)::int FROM news_stories WHERE status = 'rejected' AND updated_at >= date_trunc('day', now())) AS rejected`);
    const now = await q1(`SELECT
        (SELECT count(*)::int FROM news_stories WHERE status IN ('discovered','assessed') AND first_seen_at > now() - interval '4 days' AND filter_reason IS NULL) AS candidates,
        (SELECT count(*)::int FROM news_stories WHERE status = 'awaiting_verification') AS awaiting_review,
        (SELECT count(*)::int FROM news_stories WHERE status = 'scheduled') AS scheduled,
        (SELECT count(*)::int FROM news_stories WHERE status IN ('selected','awaiting_generation')) AS awaiting_generation,
        (SELECT round(avg(editorial_score)::numeric, 1) FROM news_stories WHERE assessed_at > now() - interval '7 days' AND editorial_score > 0) AS avg_score,
        (SELECT round(avg((gen->>'cost')::numeric), 5) FROM news_stories WHERE generated_at > now() - interval '30 days' AND gen->>'cost' IS NOT NULL) AS avg_article_cost,
        (SELECT max(finished_at) FROM intel_jobs WHERE type = 'news_cycle' AND status = 'succeeded') AS last_cycle,
        (SELECT count(*)::int FROM intel_jobs WHERE type = ANY($1::text[]) AND status = 'running') AS running,
        (SELECT count(*)::int FROM intel_jobs WHERE type = ANY($1::text[]) AND status = 'queued') AS queued`, [NEWS_TYPES]);
    const spend = await newsSpend(db);
    const series = async (sql: string, p: unknown[] = []) => (await db.query<any>(sql, p)).rows;
    return c.json({
      sources: src, today, now: { ...now, last_cycle: iso(now.last_cycle), avg_score: now.avg_score == null ? null : Number(now.avg_score), avg_article_cost: now.avg_article_cost == null ? null : Number(now.avg_article_cost) },
      spend: { today: spend.dayUsd, month: spend.monthUsd, callsToday: spend.dayCalls, unpricedToday: spend.unpricedDay, budget: s.budget },
      paused: s.crawler.paused, edition: s.edition,
      charts: {
        discovery: await series(`SELECT to_char(d, 'YYYY-MM-DD') AS day, (SELECT count(*)::int FROM news_items WHERE fetched_at >= d AND fetched_at < d + interval '1 day') AS items,
            (SELECT count(*)::int FROM news_stories WHERE first_seen_at >= d AND first_seen_at < d + interval '1 day') AS stories,
            (SELECT count(*)::int FROM news_stories WHERE published_at >= d AND published_at < d + interval '1 day') AS published
          FROM generate_series(date_trunc('day', now()) - interval '29 days', date_trunc('day', now()), interval '1 day') d ORDER BY d`),
        byCategory: await series(`SELECT coalesce(c.name, 'Uncategorised') AS label, count(*)::int AS n FROM news_stories s LEFT JOIN news_categories c ON c.slug = s.category WHERE s.status = 'published' AND s.published_at > now() - interval '90 days' GROUP BY 1 ORDER BY 2 DESC`),
        byCountry: await series(`SELECT k AS code, coalesce(c.name, k) AS label, count(*)::int AS n FROM news_stories s, unnest(s.jurisdictions) k LEFT JOIN countries c ON c.code = k WHERE s.status = 'published' AND s.published_at > now() - interval '90 days' GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 15`),
        sources: await series(`SELECT x.name AS label, count(DISTINCT i.story_id)::int AS n FROM news_items i JOIN news_sources x ON x.id = i.source_id JOIN news_stories s ON s.id = i.story_id
          WHERE s.status = 'published' AND s.published_at > now() - interval '90 days' GROUP BY 1 ORDER BY 2 DESC LIMIT 15`),
        costs: await series(`SELECT to_char(d, 'YYYY-MM-DD') AS day, (SELECT coalesce(sum(cost_usd), 0)::float FROM ai_runs WHERE task LIKE 'news.%' AND at >= d AND at < d + interval '1 day') AS usd,
            (SELECT count(*)::int FROM ai_runs WHERE task LIKE 'news.%' AND at >= d AND at < d + interval '1 day') AS calls
          FROM generate_series(date_trunc('day', now()) - interval '29 days', date_trunc('day', now()), interval '1 day') d ORDER BY d`),
        crawls: await series(`SELECT to_char(d, 'YYYY-MM-DD') AS day, count(j.id) FILTER (WHERE j.status = 'succeeded')::int AS ok, count(j.id) FILTER (WHERE j.status = 'failed')::int AS failed
          FROM generate_series(date_trunc('day', now()) - interval '13 days', date_trunc('day', now()), interval '1 day') d LEFT JOIN intel_jobs j ON j.type = 'news_crawl' AND j.finished_at >= d AND j.finished_at < d + interval '1 day'
          GROUP BY d ORDER BY d`),
      },
    });
  });

  // ================================================================ 9.2 live crawling control centre
  app.get('/jobs', async (c) => {
    const status = c.req.query('status');
    const where = [`j.type = ANY($1::text[])`];
    if (status && ['queued', 'running', 'succeeded', 'failed', 'cancelled'].includes(status)) where.push(`j.status = '${status}'`);
    const rows = (await db.query<any>(`SELECT j.*, x.name AS source_name, x.country AS source_country, x.kind AS method, s.headline AS story_headline,
        (SELECT message FROM intel_job_logs l WHERE l.job_id = j.id ORDER BY l.id DESC LIMIT 1) AS last_log
      FROM intel_jobs j LEFT JOIN news_sources x ON x.id = j.source_id LEFT JOIN news_stories s ON s.id = j.story_id
      WHERE ${where.join(' AND ')} ORDER BY CASE j.status WHEN 'running' THEN 0 WHEN 'queued' THEN 1 ELSE 2 END, coalesce(j.finished_at, j.started_at, j.created_at) DESC LIMIT 150`, [NEWS_TYPES])).rows;
    const counts = Object.fromEntries((await db.query<any>(`SELECT status, count(*)::int AS n FROM intel_jobs WHERE type = ANY($1::text[]) AND created_at > now() - interval '24 hours' GROUP BY 1`, [NEWS_TYPES])).rows.map((r) => [r.status, r.n]));
    return c.json({ paused: (await newsSettings(db)).crawler.paused, counts, items: rows.map((j) => ({ id: j.id, type: j.type, status: j.status, source: j.source_id ? { id: j.source_id, name: j.source_name, country: j.source_country, method: j.method } : null,
      story: j.story_id ? { id: j.story_id, headline: j.story_headline } : null, attempts: j.attempts, max_attempts: j.max_attempts, stats: j.stats, error: j.error, requested_by: j.requested_by, last_log: j.last_log,
      created_at: iso(j.created_at), run_after: iso(j.run_after), started_at: iso(j.started_at), finished_at: iso(j.finished_at),
      duration_ms: j.started_at ? (j.finished_at ? new Date(j.finished_at).getTime() : Date.now()) - new Date(j.started_at).getTime() : null })) });
  });
  app.get('/jobs/:id', async (c) => {
    const id = Number(c.req.param('id'));
    const j = (await db.query<any>(`SELECT * FROM intel_jobs WHERE id = $1 AND type = ANY($2::text[])`, [id, NEWS_TYPES])).rows[0];
    if (!j) return c.json({ error: 'not_found' }, 404);
    const logs = (await db.query<any>(`SELECT level, message, at FROM intel_job_logs WHERE job_id = $1 ORDER BY id`, [id])).rows.map((l) => ({ ...l, at: iso(l.at) }));
    return c.json({ job: { ...j, created_at: iso(j.created_at), started_at: iso(j.started_at), finished_at: iso(j.finished_at), run_after: iso(j.run_after) }, logs });
  });
  const runSchema = z.object({ action: z.enum(['crawl_all', 'crawl_due', 'crawl_country', 'crawl_sources', 'cycle', 'discover', 'daily_briefing']), country: z.string().regex(/^([A-Z]{2}|EU|INT)$/).optional(),
    source_ids: z.array(z.string().max(80)).max(200).optional() }).strict();
  app.post('/jobs', async (c) => {
    const b = runSchema.safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const d = b.data;
    let out: any;
    if (d.action === 'crawl_all') out = await scheduleNews(db, { all: true, by: by(c) });
    else if (d.action === 'crawl_due') out = await scheduleNews(db, { by: by(c) });
    else if (d.action === 'crawl_country') { if (!d.country) return c.json({ error: 'country_required' }, 400); out = await scheduleNews(db, { country: d.country, by: by(c) }); }
    else if (d.action === 'crawl_sources') { if (!d.source_ids?.length) return c.json({ error: 'sources_required' }, 400); out = await scheduleNews(db, { sourceIds: d.source_ids, by: by(c) }); }
    else if (d.action === 'cycle') out = { cycle: !!(await enqueue(db, { type: 'news_cycle', priority: 2, requested_by: by(c) })) };
    else if (d.action === 'discover') out = { discover: !!(await enqueue(db, { type: 'news_discover', priority: 6, requested_by: by(c) })) };
    else {
      if (!deps.ai) return c.json({ error: 'ai_unavailable' }, 503);
      try { out = await makeDailyBriefing(db, deps.ai); } catch (e) { return c.json({ error: 'failed', message: (e as Error).message }, 503); }
    }
    await audit(deps, c.get('staff'), `started a newsroom job: ${d.action}`, d.country ?? (d.source_ids?.join(', ') ?? null), out);
    return c.json(out);
  });
  app.post('/jobs/:id/cancel', async (c) => {
    const r = await db.query(`UPDATE intel_jobs SET status = 'cancelled', finished_at = now(), locked_until = NULL WHERE id = $1 AND type = ANY($2::text[]) AND status IN ('queued','running') RETURNING id`, [Number(c.req.param('id')), NEWS_TYPES]);
    return r.rows.length ? c.json({ ok: true }) : c.json({ error: 'not_found' }, 404);
  });
  app.post('/jobs/retry-failed', async (c) => {
    const r = await db.query(`UPDATE intel_jobs SET status = 'queued', attempts = 0, error = NULL, run_after = now() WHERE type = ANY($1::text[]) AND status = 'failed' AND finished_at > now() - interval '7 days' RETURNING id`, [NEWS_TYPES]);
    await audit(deps, c.get('staff'), 'restarted failed newsroom jobs', String(r.rows.length));
    return c.json({ restarted: r.rows.length });
  });
  app.post('/jobs/stop', async (c) => {
    const r = await db.query(`UPDATE intel_jobs SET status = 'cancelled', finished_at = now(), locked_until = NULL WHERE type = ANY($1::text[]) AND status = 'queued' RETURNING id`, [NEWS_TYPES]);
    await audit(deps, c.get('staff'), 'stopped queued newsroom jobs', String(r.rows.length));
    return c.json({ cancelled: r.rows.length });
  });
  app.post('/crawler', async (c) => {
    const b = z.object({ paused: z.boolean() }).safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    await setCrawlerPaused(db, b.data.paused, by(c), 'news.crawler');
    await audit(deps, c.get('staff'), b.data.paused ? 'paused the newsroom' : 'resumed the newsroom', null);
    return c.json({ paused: b.data.paused });
  });

  // ================================================================ 9.3 sources
  const srcOut = (r: any) => ({ ...r, last_fetched_at: iso(r.last_fetched_at), last_success_at: iso(r.last_success_at), last_item_at: iso(r.last_item_at), etag: undefined, last_modified: undefined,
    success_rate: r.news_crawls ? Math.round((1 - r.news_failures / r.news_crawls) * 100) : null, health: !r.active ? 'off' : !r.last_fetched_at ? 'unverified' : r.last_error ? 'failing' : 'ok' });
  app.get('/sources', async (c) => {
    const q = c.req.query();
    const where = [q.suggested === '1' ? `id LIKE 'web-%' AND notes LIKE 'Suggested:%'` : NEWS_SOURCE_WHERE], params: unknown[] = [];
    if (q.q) { params.push(`%${q.q.slice(0, 80)}%`); where.push(`(name ILIKE $${params.length} OR homepage ILIKE $${params.length})`); }
    if (q.country) { params.push(q.country); where.push(`country = $${params.length}`); }
    if (q.category) { params.push(q.category); where.push(`category = $${params.length}`); }
    if (q.health === 'failing') where.push(`active AND last_error IS NOT NULL`);
    if (q.health === 'off') where.push(`NOT active`);
    if (q.health === 'repeated') where.push(`active AND news_failures >= 3 AND news_failures::float / greatest(news_crawls, 1) > 0.5`);
    const page = Math.max(1, Number(q.page) || 1);
    const total = (await q1<{ n: number }>(`SELECT count(*)::int AS n FROM news_sources WHERE ${where.join(' AND ')}`, params)).n;
    const rows = (await db.query<any>(`SELECT s.*, (SELECT count(*)::int FROM news_items i WHERE i.source_id = s.id AND i.fetched_at > now() - interval '30 days') AS items_30d,
        (SELECT count(DISTINCT i.story_id)::int FROM news_items i JOIN news_stories t ON t.id = i.story_id WHERE i.source_id = s.id AND t.status = 'published') AS published_stories
      FROM news_sources s WHERE ${where.join(' AND ')} ORDER BY active DESC, tier, name LIMIT 50 OFFSET ${(page - 1) * 50}`, params)).rows;
    return c.json({ items: rows.map(srcOut), total, page, pageSize: 50, categories: SOURCE_CATEGORIES });
  });
  app.get('/sources/:id', async (c) => {
    const s = (await db.query<any>(`SELECT * FROM news_sources WHERE id = $1`, [c.req.param('id')])).rows[0];
    if (!s) return c.json({ error: 'not_found' }, 404);
    const jobs = (await db.query<any>(`SELECT id, status, stats, error, started_at, finished_at FROM intel_jobs WHERE type = 'news_crawl' AND source_id = $1 ORDER BY id DESC LIMIT 30`, [s.id])).rows.map((j) => ({ ...j, started_at: iso(j.started_at), finished_at: iso(j.finished_at) }));
    const items = (await db.query<any>(`SELECT i.id, i.title, i.url, i.published_at, i.filtered, i.language, t.status AS story_status, t.id AS story_id FROM news_items i LEFT JOIN news_stories t ON t.id = i.story_id WHERE i.source_id = $1 ORDER BY i.fetched_at DESC LIMIT 30`, [s.id])).rows.map((i) => ({ ...i, published_at: iso(i.published_at) }));
    return c.json({ source: srcOut(s), jobs, items });
  });
  const srcSchema = z.object({
    name: z.string().trim().min(2).max(120), homepage: z.string().url().max(400), kind: z.enum(['rss', 'page', 'gdelt', 'federal_register']),
    feed_url: z.string().url().max(600).nullable().optional(), newsroom_url: z.string().url().max(600).nullable().optional(), query: z.string().max(400).nullable().optional(),
    country: z.string().regex(/^([A-Z]{2}|EU|INT)$/).nullable().optional(), language: z.string().regex(/^[a-z]{2}$/).nullable().optional(), category: z.enum(SOURCE_CATEGORIES),
    tier: z.number().int().min(1).max(3), editorial_relevance: z.number().int().min(1).max(5).optional(), news_every_minutes: z.number().int().min(15).max(10080).optional(),
    priority: z.number().int().min(1).max(9).optional(), active: z.boolean().optional(), ai_only: z.boolean().optional(), discover: z.boolean().optional(),
    image_policy: z.enum(['none', 'licensed']).optional(), image_licence: z.string().max(200).nullable().optional(), image_licence_url: z.string().url().max(400).nullable().optional(), image_attribution: z.string().max(200).nullable().optional(),
    notes: z.string().max(1000).nullable().optional(),
  }).strict();
  app.post('/sources', async (c) => {
    const b = srcSchema.safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', fields: b.error.issues.map((i) => i.path.join('.')) }, 400);
    const d = b.data;
    if (!publicHttpUrl(d.homepage) || (d.feed_url && !publicHttpUrl(d.feed_url))) return c.json({ error: 'invalid', fields: ['homepage'] }, 400);
    if (d.image_policy === 'licensed' && (!d.image_licence || !d.image_attribution)) return c.json({ error: 'licence_required' }, 400);
    const id = `${d.category}-${new URL(d.homepage).hostname.replace(/^www\./, '').replace(/[^a-z0-9]+/g, '-')}`.slice(0, 70);
    const exists = (await db.query(`SELECT 1 FROM news_sources WHERE id = $1`, [id])).rows.length;
    if (exists) return c.json({ error: 'exists', id }, 409);
    await db.query(`INSERT INTO news_sources (id, name, homepage, kind, feed_url, newsroom_url, query, country, jurisdiction, language, category, tier, editorial_relevance, news_every_minutes, priority, active, ai_only, discover, purpose,
        image_policy, image_licence, image_licence_url, image_attribution, image_policy_set_by, notes, managed_in_admin, added_by, grade)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,'news',$18,$19,$20,$21,$22,$23,true,$24,$25)`,
      [id, d.name, d.homepage, d.kind, d.feed_url ?? null, d.newsroom_url ?? null, d.query ?? null, d.country ?? null, d.language ?? null, d.category, d.tier, d.editorial_relevance ?? 3, d.news_every_minutes ?? 60, d.priority ?? 5,
        d.active ?? true, d.ai_only ?? false, d.discover ?? (!d.feed_url && d.kind === 'rss'), d.image_policy ?? 'none', d.image_licence ?? null, d.image_licence_url ?? null, d.image_attribution ?? null,
        d.image_policy === 'licensed' ? by(c) : null, d.notes ?? null, by(c), ['government', 'regulator', 'parliament', 'court'].includes(d.category) ? 'A' : ['multilateral', 'standards'].includes(d.category) ? 'B' : ['research', 'civil_society'].includes(d.category) ? 'C' : d.tier <= 2 ? 'D' : 'E']);
    await audit(deps, c.get('staff'), 'added a news source', d.name);
    return c.json({ id }, 201);
  });
  app.put('/sources/:id', async (c) => {
    const id = c.req.param('id');
    const b = srcSchema.partial().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', fields: b.error.issues.map((i) => i.path.join('.')) }, 400);
    const d: any = { ...b.data };
    if (d.image_policy === 'licensed') { if (!d.image_licence || !d.image_attribution) return c.json({ error: 'licence_required' }, 400); d.image_policy_set_by = by(c); }
    if (d.country !== undefined) d.jurisdiction = d.country;
    if (d.active === true && id.startsWith('web-')) d.purpose = 'news';
    const cols = Object.keys(d);
    if (!cols.length) return c.json({ ok: true });
    const r = await db.query(`UPDATE news_sources SET ${cols.map((k, i) => `${k} = $${i + 2}`).join(', ')}, managed_in_admin = true WHERE id = $1 RETURNING id`, [id, ...cols.map((k) => d[k])]);
    if (!r.rows.length) return c.json({ error: 'not_found' }, 404);
    await audit(deps, c.get('staff'), 'edited a news source', id, { fields: cols });
    return c.json({ ok: true });
  });
  /** Test a source now: reads it once and reports what it would collect. Nothing is stored. */
  app.post('/sources/:id/test', async (c) => {
    const s = (await db.query<SourceRow & any>(`SELECT * FROM news_sources WHERE id = $1`, [c.req.param('id')])).rows[0];
    if (!s) return c.json({ error: 'not_found' }, 404);
    const r = await previewSource({ ...s, etag: null, last_modified: null }, fetcher);
    const known = new Set((await db.query<{ url: string }>(`SELECT url FROM news_items WHERE source_id = $1`, [s.id])).rows.map((x) => x.url));
    return c.json({ status: r.status, error: r.error, method: r.method, feed: r.feed, found: (r as any).total ?? r.items.length, aiRelated: r.items.length, new: r.items.filter((i) => !known.has(i.url)).length,
      sample: r.items.slice(0, 10).map((i) => ({ title: i.title, url: i.url, published_at: i.published.toISOString() })) });
  });

  // ---------------------------------------------------------------- raw items: an editor can hide a collected headline
  app.get('/items', async (c) => {
    const q = c.req.query();
    const where: string[] = [], params: unknown[] = [];
    if (q.show === 'hidden') where.push('n.hidden'); else if (q.show !== 'all') where.push('NOT n.hidden');
    if (q.q) { params.push(`%${q.q.slice(0, 100)}%`); where.push(`n.title ILIKE $${params.length}`); }
    if (q.source) { params.push(q.source); where.push(`n.source_id = $${params.length}`); }
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const page = Math.max(1, Number(q.page) || 1);
    const total = (await q1<{ n: number }>(`SELECT count(*)::int AS n FROM news_items n ${w}`, params)).n;
    const rows = (await db.query<any>(`SELECT n.id, n.title, n.title_en, n.url, n.language, n.published_at, n.filtered, n.hidden, n.story_id, s.name AS source FROM news_items n JOIN news_sources s ON s.id = n.source_id ${w}
      ORDER BY n.fetched_at DESC, n.id DESC LIMIT 50 OFFSET ${(page - 1) * 50}`, params)).rows;
    return c.json({ items: rows.map((r) => ({ ...r, published_at: iso(r.published_at) })), total, page, pageSize: 50 });
  });
  app.post('/items/:id', async (c) => {
    const b = z.object({ hidden: z.boolean() }).strict().safeParse(await readJson(c));
    if (!b.success || !/^[0-9a-f]{32}$/.test(c.req.param('id'))) return c.json({ error: 'invalid' }, 400);
    const r = (await db.query<{ title: string }>('UPDATE news_items SET hidden = $2 WHERE id = $1 RETURNING title', [c.req.param('id'), b.data.hidden])).rows[0];
    if (!r) return c.json({ error: 'not_found' }, 404);
    await audit(deps, c.get('staff'), b.data.hidden ? 'hid a headline' : 'restored a headline', r.title.slice(0, 120));
    return c.json({ ok: true });
  });

  // ================================================================ 9.4 editorial intelligence centre (candidates)
  const storyRow = async (r: any) => {
    const items = await storyItems(db, r.id);
    return { id: r.id, status: r.status, headline: r.headline, headline_en: r.assessment?.headline_en ?? null, original: items[0] ? { title: items[0].title, url: items[0].url, publisher: items[0].source, language: items[0].language } : null,
      sources: items.map((i) => ({ id: i.id, title: i.title, title_en: i.title_en, url: i.url, publisher: i.source, tier: i.tier, kind: i.category, language: i.language, country: i.country, published_at: iso(i.published_at) })),
      independent_sources: new Set(items.map((i) => i.source_id)).size, category: r.category, tags: r.tags, countries: r.jurisdictions, regions: r.regions, languages: [...new Set(items.map((i) => i.language).filter(Boolean))],
      pre_score: r.score, filter_reason: r.filter_reason, editorial_score: r.editorial_score, dims: r.dims, confidence: r.confidence, assessment: r.assessment, sensitivity: r.sensitivity, priority: r.priority, breaking: r.breaking,
      duplicate_of: r.duplicate_of, reject_reason: r.reject_reason, research_note: r.research_note, first_seen_at: iso(r.first_seen_at), assessed_at: iso(r.assessed_at), selected_at: iso(r.selected_at), updated_at: iso(r.updated_at),
      published_at: iso(items[0]?.published_at) };
  };
  app.get('/stories', async (c) => {
    const q = c.req.query();
    const view = q.view ?? 'candidates';
    const where: string[] = [], params: unknown[] = [];
    if (view === 'candidates') where.push(`s.status IN ('discovered','assessed','selected','awaiting_generation') AND s.first_seen_at > now() - interval '5 days'`);
    else if (STATUSES.includes(view as any)) { params.push(view); where.push(`s.status = $${params.length}`); }
    if (q.filtered === '0') where.push(`s.filter_reason IS NULL`);
    if (q.category) { params.push(q.category); where.push(`s.category = $${params.length}`); }
    if (q.country) { params.push(q.country); where.push(`$${params.length} = ANY(s.jurisdictions)`); }
    if (q.minScore) { params.push(Number(q.minScore)); where.push(`s.editorial_score >= $${params.length}`); }
    if (q.confidence) { params.push(q.confidence); where.push(`s.confidence = $${params.length}`); }
    if (q.language) { params.push(q.language); where.push(`EXISTS (SELECT 1 FROM news_items i WHERE i.story_id = s.id AND i.language = $${params.length})`); }
    if (q.q) { params.push(`%${q.q.slice(0, 80)}%`); where.push(`(s.headline ILIKE $${params.length} OR s.assessment->>'headline_en' ILIKE $${params.length} OR EXISTS (SELECT 1 FROM news_items i WHERE i.story_id = s.id AND i.title ILIKE $${params.length}))`); }
    const order = q.sort === 'recent' ? 's.first_seen_at DESC' : q.sort === 'prescore' ? 's.score DESC' : 's.editorial_score DESC NULLS LAST, s.score DESC';
    const page = Math.max(1, Number(q.page) || 1), size = Math.min(100, Number(q.size) || 40);
    const w = where.length ? where.join(' AND ') : 'true';
    const total = (await q1<{ n: number }>(`SELECT count(*)::int AS n FROM news_stories s WHERE ${w}`, params)).n;
    const rows = (await db.query<any>(`SELECT s.* FROM news_stories s WHERE ${w} ORDER BY ${order} LIMIT ${size} OFFSET ${(page - 1) * size}`, params)).rows;
    const counts = Object.fromEntries((await db.query<any>(`SELECT status, count(*)::int AS n FROM news_stories GROUP BY 1`)).rows.map((r) => [r.status, r.n]));
    return c.json({ items: await Promise.all(rows.map(storyRow)), total, page, pageSize: size, counts, weights: (await newsSettings(db)).weights, dimensions: DIMENSION_LABELS });
  });
  const load = async (id: string) => (uuid.test(id) ? (await db.query<any>('SELECT * FROM news_stories WHERE id = $1', [id])).rows[0] ?? null : null);
  const actSchema = z.object({ reason: z.string().trim().max(500).optional(), into: z.string().regex(uuid).optional(), priority: z.number().int().min(-5).max(5).optional(),
    category: z.string().max(40).optional(), note: z.string().trim().max(1000).optional() }).strict();
  app.post('/stories/:id/:action{select|reject|merge|priority|category|research|generate|assess|restore}', async (c) => {
    const s = await load(c.req.param('id'));
    if (!s) return c.json({ error: 'not_found' }, 404);
    const b = actSchema.safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const d = b.data, a = c.req.param('action');
    const label = (s.headline ?? s.assessment?.headline_en ?? s.id).slice(0, 120);
    // Published, approved or scheduled articles change only through the article editor (with a public note when published).
    const LIVE = ['published', 'approved', 'scheduled'];
    if (a === 'select') {
      if (!['assessed', 'selected', 'awaiting_generation', 'discovered'].includes(s.status)) return c.json({ error: 'wrong_status' }, 409);
      await db.query(`UPDATE news_stories SET status = 'awaiting_generation', selected_at = now(), selected_by = $2, updated_at = now() WHERE id = $1`, [s.id, by(c)]);
      await enqueue(db, { type: 'news_write', story_id: s.id, priority: 2, requested_by: by(c) });
    } else if (a === 'generate') {
      if (!['assessed', 'selected', 'awaiting_generation', 'generated', 'awaiting_verification', 'discovered'].includes(s.status)) return c.json({ error: 'wrong_status' }, 409);
      if (d.note) await db.query(`UPDATE news_stories SET research_note = $2 WHERE id = $1`, [s.id, d.note]);
      await db.query(`UPDATE news_stories SET status = 'awaiting_generation', selected_at = coalesce(selected_at, now()), selected_by = coalesce(selected_by, $2), updated_at = now() WHERE id = $1`, [s.id, by(c)]);
      await enqueue(db, { type: 'news_write', story_id: s.id, priority: 2, requested_by: by(c) });
    } else if (a === 'reject') {
      if (!d.reason || d.reason.length < 2) return c.json({ error: 'reason_required' }, 400);
      await reject(db, s.id, by(c), d.reason);
    } else if (a === 'restore') {
      if (!['rejected', 'duplicate'].includes(s.status)) return c.json({ error: 'wrong_status' }, 409);
      await db.query(`UPDATE news_stories SET status = CASE WHEN editorial_score IS NULL THEN 'discovered' ELSE 'assessed' END, reject_reason = NULL, duplicate_of = NULL, updated_at = now() WHERE id = $1`, [s.id]);
    } else if (a === 'merge') {
      const into = d.into && await load(d.into);
      if (!into || into.id === s.id) return c.json({ error: 'invalid' }, 400);
      if (LIVE.includes(s.status)) return c.json({ error: 'wrong_status' }, 409);
      await db.query(`UPDATE news_items SET story_id = $2 WHERE story_id = $1`, [s.id, into.id]);
      await db.query(`UPDATE news_stories SET status = 'duplicate', duplicate_of = $2, updated_at = now() WHERE id = $1`, [s.id, into.id]);
      await db.query(`UPDATE news_stories SET assessed_items = 0 WHERE id = $1`, [into.id]);
    } else if (a === 'priority') {
      await db.query(`UPDATE news_stories SET priority = $2, updated_at = now() WHERE id = $1`, [s.id, d.priority ?? 0]);
    } else if (a === 'category') {
      const ok = (await db.query(`SELECT 1 FROM news_categories WHERE slug = $1`, [d.category])).rows.length;
      if (!ok) return c.json({ error: 'invalid' }, 400);
      await db.query(`UPDATE news_stories SET category = $2, updated_at = now() WHERE id = $1`, [s.id, d.category]);
    } else if (a === 'research') {
      await db.query(`UPDATE news_stories SET research_note = $2, updated_at = now() WHERE id = $1`, [s.id, d.note ?? 'Find more coverage and official sources']);
      await enqueue(db, { type: 'news_research', story_id: s.id, priority: 3, requested_by: by(c) });
    } else if (a === 'assess') {
      if (!deps.ai) return c.json({ error: 'ai_unavailable' }, 503);
      try { await assessStories(db, deps.ai, await newsSettings(db), { ids: [s.id] }); } catch (e) { return c.json({ error: 'failed', message: (e as Error).message }, 503); }
    }
    await audit(deps, c.get('staff'), `news story: ${a}`, label, d);
    return c.json({ ok: true });
  });

  // ================================================================ 9.5 article generation centre
  const articleRow = async (r: any, full = false) => {
    const runs = (await db.query<any>(`SELECT task, model, input_tokens, output_tokens, cost_usd, ms, ok, at FROM ai_runs WHERE ref = $1 ORDER BY at`, [r.id])).rows;
    const cost = runs.reduce((a, x) => a + (x.cost_usd == null ? 0 : Number(x.cost_usd)), 0);
    const out: any = { id: r.id, slug: r.slug, status: r.status, headline: r.headline, subtitle: r.dek, body: r.body, words: r.words, category: r.category, tags: r.tags, countries: r.jurisdictions, regions: r.regions,
      event_date: r.event_date ? iso(r.event_date)!.slice(0, 10) : null, breaking: r.breaking, editorial_score: r.editorial_score, confidence: r.confidence, sensitivity: r.sensitivity, review_reasons: r.review_reasons,
      quality: r.quality, claims: r.claims, gen: r.gen, version: r.version, scheduled_for: iso(r.scheduled_for), published_at: iso(r.published_at), approved_by: r.approved_by, approved_at: iso(r.approved_at),
      generated_at: iso(r.generated_at), updated_at: iso(r.updated_at), public_updated_at: iso(r.public_updated_at), corrections: r.corrections, research_note: r.research_note,
      costs: { total: runs.some((x) => x.cost_usd != null) ? Math.round(cost * 1e6) / 1e6 : null, calls: runs.map((x) => ({ ...x, cost_usd: x.cost_usd == null ? null : Number(x.cost_usd), at: iso(x.at) })) },
      image: r.image_asset_id ? await adminImage(r.image_asset_id) : null };
    if (full) {
      out.sources = (await storyItems(db, r.id)).map((i) => ({ id: i.id, title: i.title, title_en: i.title_en, url: i.url, publisher: i.source, tier: i.tier, kind: i.category, language: i.language, published_at: iso(i.published_at) }));
      out.versions = (await db.query<any>(`SELECT version, source, editor, note, at FROM news_story_versions WHERE story_id = $1 ORDER BY version DESC`, [r.id])).rows.map((v) => ({ ...v, at: iso(v.at) }));
      out.images = (await db.query<any>(`SELECT * FROM news_image_assets WHERE story_id = $1 ORDER BY status = 'approved' DESC, created_at`, [r.id])).rows.map(imgOut);
      out.links = (await db.query<any>(`SELECT kind, ref, label, added_by FROM news_story_links WHERE story_id = $1`, [r.id])).rows;
      out.prompt = { version: r.prompt_version, model: r.ai_model };
    }
    return out;
  };
  app.get('/articles', async (c) => {
    const st = c.req.query('status');
    const statuses = st && STATUSES.includes(st as any) ? [st] : ['generated', 'awaiting_verification', 'approved', 'scheduled', 'published'];
    const page = Math.max(1, Number(c.req.query('page')) || 1);
    const rows = (await db.query<any>(`SELECT * FROM news_stories WHERE status = ANY($1::text[]) AND headline IS NOT NULL ORDER BY CASE status WHEN 'awaiting_verification' THEN 0 WHEN 'generated' THEN 1 WHEN 'approved' THEN 2 WHEN 'scheduled' THEN 3 ELSE 4 END,
      coalesce(published_at, scheduled_for, generated_at) DESC LIMIT 30 OFFSET ${(page - 1) * 30}`, [statuses])).rows;
    const total = (await q1<{ n: number }>(`SELECT count(*)::int AS n FROM news_stories WHERE status = ANY($1::text[]) AND headline IS NOT NULL`, [statuses])).n;
    return c.json({ items: await Promise.all(rows.map((r) => articleRow(r))), total, page, pageSize: 30 });
  });
  app.get('/articles/:id', async (c) => {
    const s = await load(c.req.param('id'));
    if (!s) return c.json({ error: 'not_found' }, 404);
    return c.json({ article: await articleRow(s, true), taxonomy: await activeTaxonomy(db), nextSlot: (await nextSlot(db)).toISOString() });
  });
  app.get('/articles/:id/versions/:v', async (c) => {
    const r = (await db.query<any>(`SELECT * FROM news_story_versions WHERE story_id = $1 AND version = $2`, [c.req.param('id'), Number(c.req.param('v'))])).rows[0];
    return r ? c.json({ ...r, at: iso(r.at) }) : c.json({ error: 'not_found' }, 404);
  });
  /** The public article exactly as the site would show it, for an unpublished draft. */
  app.get('/articles/:id/preview', async (c) => {
    const s = await load(c.req.param('id'));
    if (!s) return c.json({ error: 'not_found' }, 404);
    const sources = (await storyItems(db, s.id)).map((i) => ({ publisher: i.source, url: i.url, title: i.title, titleEn: i.title_en, language: i.language, official: ['government', 'regulator', 'parliament', 'court', 'multilateral', 'standards', 'hub'].includes(i.category ?? '') }));
    return c.json({ id: s.id, slug: s.slug, headline: s.headline, subtitle: s.dek, body: (s.body ?? '').split(/\n{2,}/).filter(Boolean), category: s.category, tags: s.tags, countries: s.jurisdictions, publishedAt: iso(s.published_at ?? s.scheduled_for ?? new Date()),
      updatedAt: iso(s.public_updated_at), image: s.image_asset_id ? await adminImage(s.image_asset_id) : null, sources, corrections: s.corrections, disclosure: { aiAssisted: true }, preview: true });
  });
  const editSchema = z.object({
    headline: z.string().trim().min(10).max(140).optional(), dek: z.string().trim().min(10).max(320).optional(), body: z.string().trim().min(50).max(4000).optional(),
    category: z.string().max(40).optional(), tags: z.array(z.string().max(40)).max(6).optional(), jurisdictions: z.array(z.string().regex(/^([A-Z]{2}|EU|INT)$/)).max(8).optional(),
    event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(), image_asset_id: z.number().int().nullable().optional(), breaking: z.boolean().optional(), priority: z.number().int().min(-5).max(5).optional(),
    note: z.object({ kind: z.enum(['correction', 'update']), text: z.string().trim().min(5).max(500) }).nullable().optional(),
  }).strict();
  app.put('/articles/:id', async (c) => {
    const s = await load(c.req.param('id'));
    if (!s) return c.json({ error: 'not_found' }, 404);
    const b = editSchema.safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', fields: b.error.issues.map((i) => i.path.join('.')) }, 400);
    const { note, ...patch } = b.data;
    // Unchanged text is not an edit (and needs no public note).
    if (patch.headline === s.headline) delete patch.headline;
    if (patch.dek === s.dek) delete patch.dek;
    if (patch.body === s.body) delete patch.body;
    if (patch.image_asset_id != null && !(await db.query(`SELECT 1 FROM news_image_assets WHERE id = $1 AND story_id = $2 AND status = 'approved'`, [patch.image_asset_id, s.id])).rows.length) return c.json({ error: 'image_not_approved' }, 400);
    if (s.status === 'published' && (patch.headline || patch.body || patch.dek) && !note) return c.json({ error: 'note_required', message: 'A published article changes only with a public correction or update note.' }, 400);
    const v = await editStory(db, s.id, patch as any, by(c), note ?? null);
    // The editor's text is checked again straight away (no AI), so a fixed problem no longer blocks approval.
    const recheck = (patch.headline || patch.dek || patch.body || patch.category || patch.event_date !== undefined) ? await recheckArticle(db, s.id, fetcher).catch(() => null) : null;
    await audit(deps, c.get('staff'), 'edited a news article', (patch.headline ?? s.headline ?? '').slice(0, 120), { fields: Object.keys(patch), version: v, note: note?.kind ?? null });
    return c.json({ ok: true, version: v, recheck });
  });
  app.post('/articles/:id/recheck', async (c) => {
    const s = await load(c.req.param('id'));
    if (!s) return c.json({ error: 'not_found' }, 404);
    const r = await recheckArticle(db, s.id, fetcher);
    await audit(deps, c.get('staff'), 'ran the checks again on a news article', (s.headline ?? '').slice(0, 120), r ?? undefined);
    return c.json(r ?? { error: 'no_text' });
  });
  app.post('/articles/:id/override', async (c) => {
    // An editor may accept a failed review check (not a blocking one about evidence) after reading it; recorded.
    const s = await load(c.req.param('id'));
    const b = z.object({ check: z.string().max(40), reason: z.string().trim().min(5).max(300) }).safeParse(await readJson(c));
    if (!s || !b.success) return c.json({ error: s ? 'invalid' : 'not_found' }, s ? 400 : 404);
    // Only review-level checks can be accepted; a blocking check (copying, evidence, numbers, dates…) must be fixed in the text.
    const target = (s.quality?.checks ?? []).find((x: any) => x.id === b.data.check && !x.ok);
    if (!target) return c.json({ error: 'not_found' }, 404);
    if (target.severity !== 'review') return c.json({ error: 'blocking_check', message: 'This check blocks publication: change the text so it passes.' }, 409);
    const checks = (s.quality?.checks ?? []).map((x: any) => (x === target ? { ...x, overridden: { by: by(c), reason: b.data.reason } } : x));
    await db.query(`UPDATE news_stories SET quality = jsonb_set(quality, '{checks}', $2::jsonb) WHERE id = $1`, [s.id, JSON.stringify(checks)]);
    await audit(deps, c.get('staff'), 'accepted a failed check on a news article', `${b.data.check}: ${(s.headline ?? '').slice(0, 80)}`, { reason: b.data.reason });
    return c.json({ ok: true });
  });
  app.post('/articles/:id/:action{approve|schedule|publish|unpublish|archive|regenerate|notify}', async (c) => {
    const s = await load(c.req.param('id'));
    if (!s) return c.json({ error: 'not_found' }, 404);
    const a = c.req.param('action');
    const b = z.object({ at: z.string().datetime().optional(), reason: z.string().trim().max(500).optional(), slot: z.boolean().optional() }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    try {
      if (a === 'approve' || a === 'publish') { const r = await approve(db, s.id, by(c), a === 'publish' ? 'now' : b.data.slot ? 'slot' : b.data.at ? new Date(b.data.at) : 'now'); await audit(deps, c.get('staff'), `${a === 'publish' ? 'published' : 'approved'} a news article`, s.headline.slice(0, 120), r); return c.json(r); }
      if (a === 'schedule') {
        const at = b.data.at ? new Date(b.data.at) : await nextSlot(db);
        if (at.getTime() < Date.now() - 60_000) return c.json({ error: 'past' }, 400);
        if (s.status === 'scheduled') { await db.query(`UPDATE news_stories SET scheduled_for = $2, updated_at = now() WHERE id = $1`, [s.id, at]); await saveVersion(db, s.id, 'editor', by(c), `Rescheduled to ${at.toISOString()}`); }
        else await approve(db, s.id, by(c), at);
        await audit(deps, c.get('staff'), 'scheduled a news article', s.headline.slice(0, 120), { at: at.toISOString() });
        return c.json({ status: 'scheduled', at: at.toISOString() });
      }
      if (a === 'unpublish') { if (!b.data.reason) return c.json({ error: 'reason_required' }, 400); await unpublish(db, s.id, by(c), b.data.reason); }
      if (a === 'archive') await archive(db, s.id, by(c));
      if (a === 'regenerate') {
        if (!b.data.reason) return c.json({ error: 'reason_required', message: 'Say why the article should be written again (articles are not regenerated without a reason).' }, 400);
        if (s.status === 'published') return c.json({ error: 'wrong_status', message: 'Unpublish it first, or edit it with a correction note.' }, 409);
        await db.query(`UPDATE news_stories SET status = 'awaiting_generation', research_note = $2 WHERE id = $1`, [s.id, b.data.reason]);
        await enqueue(db, { type: 'news_write', story_id: s.id, priority: 1, requested_by: by(c) });
      }
      if (a === 'notify') {
        if (s.status !== 'published') return c.json({ error: 'wrong_status' }, 409);
        const r = await notify(db, 'breaking', { title: s.headline, body: s.dek ?? '', url: `/news/${s.slug}/`, storyId: s.id }, by(c));
        await audit(deps, c.get('staff'), 'sent a breaking-news notification', s.headline.slice(0, 120), r);
        return c.json(r);
      }
    } catch (e: any) { return c.json({ error: e.code ?? 'failed', message: e.message, checks: e.checks }, e.code === 'wrong_status' ? 409 : 400); }
    await audit(deps, c.get('staff'), `news article: ${a}`, (s.headline ?? '').slice(0, 120), b.data);
    return c.json({ ok: true });
  });

  // ---------------------------------------------------------------- prompts (editable, versioned)
  app.get('/prompts', async (c) => c.json({ items: await Promise.all(PROMPTS.map(async (n) => { const p = await getPrompt(db, n); return { name: n, version: p.version, source: p.source }; })) }));
  app.get('/prompts/:name', async (c) => {
    const n = c.req.param('name');
    if (!(PROMPTS as readonly string[]).includes(n)) return c.json({ error: 'not_found' }, 404);
    return c.json({ ...(await promptHistory(db, n)), current: await getPrompt(db, n) });
  });
  app.post('/prompts/:name', async (c) => {
    const n = c.req.param('name');
    if (!(PROMPTS as readonly string[]).includes(n)) return c.json({ error: 'not_found' }, 404);
    const b = z.object({ text: z.string().trim().min(200).max(20000).optional(), note: z.string().trim().max(300).optional(), activate: z.number().int().nullable().optional() }).strict().safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    if (b.data.activate !== undefined) { try { await activatePrompt(db, n, b.data.activate); } catch { return c.json({ error: 'not_found' }, 404); } await audit(deps, c.get('staff'), 'changed the active prompt', `${n} → ${b.data.activate ?? 'file'}`); return c.json({ ok: true }); }
    if (!b.data.text) return c.json({ error: 'invalid' }, 400);
    const v = await savePrompt(db, n, b.data.text, b.data.note ?? null, by(c));
    await audit(deps, c.get('staff'), 'saved a new prompt version', `${n} v${v}`, { note: b.data.note ?? null });
    return c.json({ version: v });
  });

  // ================================================================ 9.6 images
  async function adminImage(id: number) { const a = (await db.query<any>(`SELECT * FROM news_image_assets WHERE id = $1`, [id])).rows[0]; return a ? imgOut(a) : null; }
  function imgOut(a: any) {
    return { id: a.id, story_id: a.story_id, kind: a.kind, url: a.url, page_url: a.page_url, source_name: a.source_name, creator: a.creator, copyright_holder: a.copyright_holder, licence: a.licence, licence_url: a.licence_url,
      attribution: a.attribution, width: a.width, height: a.height, status: a.status, reason: a.reason, alt: a.alt, decided_by: a.decided_by, decided_at: iso(a.decided_at), stored: !!a.sha256,
      preview: a.sha256 ? `/admin/api/news/images/file/${a.sha256}` : a.kind !== 'generated' ? `/admin/api/news/images/${a.id}/remote` : null };
  }
  app.get('/images', async (c) => {
    const st = c.req.query('status') ?? 'candidate';
    const rows = (await db.query<any>(`SELECT a.*, s.headline, s.status AS story_status, s.slug FROM news_image_assets a JOIN news_stories s ON s.id = a.story_id WHERE a.status = $1 ORDER BY a.created_at DESC LIMIT 100`, [st])).rows;
    const counts = Object.fromEntries((await db.query<any>(`SELECT status, count(*)::int AS n FROM news_image_assets GROUP BY 1`)).rows.map((r) => [r.status, r.n]));
    return c.json({ items: rows.map((r) => ({ ...imgOut(r), story: { id: r.story_id, headline: r.headline, status: r.story_status, slug: r.slug } })), counts, fallback: 'No usable image: the site shows the category cover.' });
  });
  app.get('/images/file/:sha', async (c) => {
    const v = (await db.query<{ data: Uint8Array }>(`SELECT data FROM news_image_variants WHERE sha256 = $1 AND format = 'webp' ORDER BY width LIMIT 1`, [c.req.param('sha')])).rows[0];
    return v ? c.body(Buffer.from(v.data), 200, { 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=600' }) : c.json({ error: 'not_found' }, 404);
  });
  /** An editor looks at a candidate image before deciding on its licence. Fetched for viewing only, never stored. */
  app.get('/images/:id/remote', async (c) => {
    const a = (await db.query<any>(`SELECT url FROM news_image_assets WHERE id = $1 AND kind <> 'generated'`, [Number(c.req.param('id'))])).rows[0];
    const u = a && publicHttpUrl(a.url);
    if (!u) return c.json({ error: 'not_found' }, 404);
    try {
      const res = await fetcher(u.toString(), { headers: { Accept: 'image/*' }, redirect: 'follow', signal: AbortSignal.timeout(15_000) } as any);
      const type = res.headers.get('content-type') ?? '';
      if (!res.ok || !/^image\/(jpeg|png|webp|avif|gif)/.test(type)) return c.json({ error: 'unavailable' }, 502);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > 15 * 1024 * 1024) return c.json({ error: 'too_large' }, 502);
      return c.body(buf, 200, { 'Content-Type': type.split(';')[0]!, 'Cache-Control': 'private, max-age=300', 'Content-Security-Policy': "default-src 'none'" });
    } catch { return c.json({ error: 'unavailable' }, 502); }
  });
  const licSchema = z.object({ licence: z.string().trim().min(2).max(200).optional(), licence_url: z.string().url().max(400).optional(), attribution: z.string().trim().min(2).max(200).optional(),
    creator: z.string().max(200).optional(), copyright_holder: z.string().max(200).optional(), alt: z.string().max(200).optional(), reason: z.string().max(300).optional() }).strict();
  app.post('/images/:id/approve', async (c) => {
    const b = licSchema.safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    try { const r = await approveImage(db, Number(c.req.param('id')), { by: by(c), ...b.data }, fetcher); await audit(deps, c.get('staff'), 'approved an image for a news article', String(c.req.param('id')), b.data); return c.json(r); }
    catch (e: any) { return c.json({ error: e.code ?? 'failed', message: e.message }, 400); }
  });
  app.post('/images/:id/reject', async (c) => {
    const b = z.object({ reason: z.string().trim().min(2).max(300) }).safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'reason_required' }, 400);
    const ok = await rejectImage(db, Number(c.req.param('id')), by(c), b.data.reason);
    await audit(deps, c.get('staff'), 'rejected an image for a news article', String(c.req.param('id')), b.data);
    return ok ? c.json({ ok: true }) : c.json({ error: 'not_found' }, 404);
  });
  app.post('/articles/:id/images/search', async (c) => {
    const s = await load(c.req.param('id'));
    const b = z.object({ query: z.string().trim().min(2).max(120) }).safeParse(await readJson(c));
    if (!s || !b.success) return c.json({ error: s ? 'invalid' : 'not_found' }, s ? 400 : 404);
    try { return c.json(await searchOpenverse(db, s.id, b.data.query, fetcher)); } catch (e) { return c.json({ error: 'failed', message: (e as Error).message }, 502); }
  });
  app.post('/articles/:id/images/url', async (c) => {
    const s = await load(c.req.param('id'));
    const b = licSchema.extend({ url: z.string().url().max(800), page_url: z.string().url().max(800).optional(), source_name: z.string().max(120).optional() }).safeParse(await readJson(c));
    if (!s || !b.success) return c.json({ error: s ? 'invalid' : 'not_found' }, s ? 400 : 404);
    const d = b.data;
    const r = (await db.query<{ id: number }>(`INSERT INTO news_image_assets (story_id, kind, url, page_url, source_name, creator, copyright_holder, licence, licence_url, attribution, alt, status, reason)
      VALUES ($1,'upload',$2,$3,$4,$5,$6,$7,$8,$9,$10,'candidate',$11) ON CONFLICT (story_id, url) DO UPDATE SET licence = EXCLUDED.licence RETURNING id`,
      [s.id, d.url, d.page_url ?? null, d.source_name ?? null, d.creator ?? null, d.copyright_holder ?? null, d.licence ?? null, d.licence_url ?? null, d.attribution ?? null, d.alt ?? null, d.reason ?? 'Added by an editor'])).rows[0]!;
    try { await storeImage(db, d.url, fetcher); } catch (e) { return c.json({ id: r.id, warning: (e as Error).message }); }
    await audit(deps, c.get('staff'), 'added an image to a news article', d.url.slice(0, 200));
    return c.json({ id: r.id });
  });
  /** An AI illustration for one story, only on an editor's explicit request; labelled as such wherever it appears. */
  app.post('/articles/:id/images/generate', async (c) => {
    const s = await load(c.req.param('id'));
    const b = z.object({ brief: z.string().trim().min(10).max(300), purpose: z.string().trim().min(5).max(300) }).safeParse(await readJson(c));
    if (!s || !b.success) return c.json({ error: s ? 'purpose_required' : 'not_found' }, s ? 400 : 404);
    if (!deps.ai?.image) return c.json({ error: 'ai_unavailable' }, 503);
    try {
      const img = await deps.ai.image({ task: 'news.image', prompt: `Editorial illustration for a policy news article. Calm, restrained, abstract and symbolic. No text, letters, logos, flags, real people or recognisable faces; not photorealistic. Subject: ${b.data.brief}` });
      const sharpMod = (await import('sharp')).default; const meta = await sharpMod(img.data).metadata();
      const crypto = await import('node:crypto'); const sha = crypto.createHash('sha256').update(img.data).digest('hex');
      for (const w of [480, 960, 1536]) for (const f of ['avif', 'webp', 'jpeg'] as const) {
        const { data, info } = await sharpMod(img.data).resize({ width: w })[f]({ quality: f === 'avif' ? 52 : 76 }).toBuffer({ resolveWithObject: true });
        await db.query(`INSERT INTO news_image_variants (sha256, width, format, data, height, bytes) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING`, [sha, info.width, f, data, info.height, data.length]);
      }
      const r = (await db.query<{ id: number }>(`INSERT INTO news_image_assets (story_id, kind, url, source_name, licence, attribution, width, height, mime, sha256, status, reason, alt, decided_by, decided_at, retrieved_at)
        VALUES ($1,'generated',$2,'AI Policy News','Created for AI Policy News','Illustration: AI-generated for AI Policy News',$3,$4,'image/webp',$5,'candidate',$6,$7,$8,now(),now()) RETURNING id`,
        [s.id, `generated:${sha}`, meta.width, meta.height, sha, `Requested by ${by(c)}: ${b.data.purpose}`, b.data.brief.slice(0, 200), by(c)])).rows[0]!;
      await audit(deps, c.get('staff'), 'asked for an AI illustration for a news article', (s.headline ?? '').slice(0, 120), { purpose: b.data.purpose });
      return c.json({ id: r.id });
    } catch (e) { return c.json({ error: 'failed', message: (e as Error).message }, 503); }
  });

  // ================================================================ 9.7 calendar
  app.get('/calendar', async (c) => {
    const from = /^\d{4}-\d{2}-\d{2}$/.test(c.req.query('from') ?? '') ? c.req.query('from')! : new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10);
    const to = /^\d{4}-\d{2}-\d{2}$/.test(c.req.query('to') ?? '') ? c.req.query('to')! : new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10);
    const rows = (await db.query<any>(`SELECT id, headline, status, breaking, category, published_at, scheduled_for, generated_at, editorial_score FROM news_stories
      WHERE (published_at >= $1::date AND published_at < $2::date + 1) OR (status = 'scheduled' AND scheduled_for >= $1::date AND scheduled_for < $2::date + 1) OR status IN ('awaiting_verification','approved')
      ORDER BY coalesce(published_at, scheduled_for, generated_at)`, [from, to])).rows;
    const s = await newsSettings(db);
    return c.json({ from, to, slots: s.slots.times, target: s.edition.target, items: rows.map((r) => ({ id: r.id, headline: r.headline, status: r.status, breaking: r.breaking, category: r.category, score: r.editorial_score,
      at: iso(r.status === 'scheduled' ? r.scheduled_for : r.published_at), waiting_since: iso(r.generated_at) })) });
  });

  // ================================================================ settings and taxonomy
  app.get('/settings', async (c) => c.json({ settings: await newsSettings(db), defaults: DEFAULTS, dimensions: DIMENSIONS.map((d) => ({ id: d, label: DIMENSION_LABELS[d] })), push: pushConfigured(),
    models: { available: await availableModels(), configured: deps.ai?.status() ?? null } }));
  const settingSchemas: { [K in keyof NewsSettings]: z.ZodType<NewsSettings[K]> } = {
    edition: z.object({ target: z.number().int().min(0).max(40), max: z.number().int().min(0).max(60), breakingMax: z.number().int().min(0).max(10) }),
    weights: z.object(Object.fromEntries(DIMENSIONS.map((d) => [d, z.number().min(0).max(100)]))) as any,
    thresholds: z.object({ preScore: z.number().min(-20).max(40), minScore: z.number().min(0).max(100), breakingScore: z.number().min(0).max(100), minConfidence: z.enum(['high', 'medium', 'low']), maxAgeHours: z.number().int().min(6).max(336), assessBatch: z.number().int().min(1).max(30), assessPerCycle: z.number().int().min(0).max(300) }),
    models: z.object({ assess: z.string().max(80).nullable(), write: z.string().max(80).nullable(), escalate: z.string().max(80).nullable(), verify: z.string().max(80).nullable(), fallback: z.boolean() }),
    generation: z.object({ minWords: z.number().int().min(80).max(600), maxWords: z.number().int().min(100).max(900), maxInputTokens: z.number().int().min(1000).max(100000), maxOutputTokens: z.number().int().min(500).max(32000), timeoutMs: z.number().int().min(10000).max(600000), maxAttempts: z.number().int().min(1).max(5), evidenceCharsPerSource: z.number().int().min(500).max(10000), aiReview: z.enum(['off', 'risky', 'always']) }),
    budget: z.object({ dailyUsd: z.number().min(0).max(10000).nullable(), monthlyUsd: z.number().min(0).max(100000).nullable(), maxCallsPerDay: z.number().int().min(0).max(100000).nullable() }),
    autopublish: z.object({ enabled: z.boolean(), minScore: z.number().min(0).max(100), maxTier: z.number().int().min(1).max(3) }),
    slots: z.object({ times: z.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)).min(1).max(24) }),
    crawler: z.object({ paused: z.boolean() }),
  };
  const ADMIN_ONLY = new Set(['models', 'budget', 'generation', 'autopublish']);
  app.put('/settings/:key', async (c) => {
    const k = c.req.param('key') as keyof NewsSettings;
    const schema = settingSchemas[k];
    if (!schema) return c.json({ error: 'not_found' }, 404);
    if (ADMIN_ONLY.has(k) && !isAdmin(c)) return c.json({ error: 'forbidden', message: 'Only admins change models, budgets, generation limits and automatic publication.' }, 403);
    const b = schema.safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', issues: b.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) }, 400);
    if (k === 'autopublish' && (b.data as any).enabled && (await getSetting<boolean>(db, 'news.editor_approves_every_article')))
      return c.json({ error: 'editor_approval_required', message: 'Owner decision (24 Nov 2026): an editor approves every article. Automatic publication stays off while "AI Policy News: an editor approves every article" is on (Settings → Configuration, owner only).' }, 409);
    await setNewsSetting(db, k, b.data as any, by(c));
    await audit(deps, c.get('staff'), 'changed AI Policy News settings', k, b.data);
    return c.json({ ok: true });
  });
  app.get('/taxonomy', async (c) => c.json({
    categories: (await db.query<any>(`SELECT c.*, (SELECT count(*)::int FROM news_stories s WHERE s.category = c.slug AND s.status = 'published') AS published FROM news_categories c ORDER BY ord`)).rows,
    tags: (await db.query<any>(`SELECT t.*, (SELECT count(*)::int FROM news_stories s WHERE t.slug = ANY(s.tags) AND s.status = 'published') AS published FROM news_tags t ORDER BY slug`)).rows, regions: REGIONS }));
  const taxSchema = z.object({ slug: z.string().regex(/^[a-z0-9-]{2,40}$/), name: z.string().trim().min(2).max(80), description: z.string().max(400).optional(), category: z.string().max(40).nullable().optional(), ord: z.number().int().optional(), active: z.boolean().optional() }).strict();
  app.post('/taxonomy/:kind{categories|tags}', async (c) => {
    const b = taxSchema.safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const d = b.data;
    if (c.req.param('kind') === 'categories') await db.query(`INSERT INTO news_categories (slug, name, description, ord, active) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, ord = EXCLUDED.ord, active = EXCLUDED.active`,
      [d.slug, d.name, d.description ?? '', d.ord ?? 50, d.active ?? true]);
    else await db.query(`INSERT INTO news_tags (slug, name, category, active) VALUES ($1,$2,$3,$4) ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, category = EXCLUDED.category, active = EXCLUDED.active`, [d.slug, d.name, d.category ?? null, d.active ?? true]);
    await audit(deps, c.get('staff'), `saved a news ${c.req.param('kind') === 'categories' ? 'category' : 'tag'}`, d.name);
    return c.json({ ok: true });
  });

  // ================================================================ 9.8 API and cost management
  async function availableModels() {
    const prices = await aiPrices(db);
    return Object.keys(prices).filter((m) => !m.startsWith('text-embedding')).map((m) => ({ id: m, price: prices[m] }));
  }
  app.get('/costs', async (c) => {
    const days = Math.min(90, Math.max(1, Number(c.req.query('days')) || 30));
    const byModel = (await db.query<any>(`SELECT model, count(*)::int AS calls, count(*) FILTER (WHERE NOT ok)::int AS failures, sum(input_tokens)::bigint AS input, sum(output_tokens)::bigint AS output, sum(cached_tokens)::bigint AS cached,
        sum(cost_usd)::float AS usd, count(*) FILTER (WHERE cost_usd IS NULL AND ok)::int AS unpriced FROM ai_runs WHERE task LIKE 'news.%' AND at > now() - make_interval(days => $1) GROUP BY model ORDER BY usd DESC NULLS LAST`, [days])).rows;
    const byTask = (await db.query<any>(`SELECT task, count(*)::int AS calls, sum(input_tokens)::bigint AS input, sum(output_tokens)::bigint AS output, sum(cost_usd)::float AS usd, round(avg(ms))::int AS avg_ms
      FROM ai_runs WHERE task LIKE 'news.%' AND at > now() - make_interval(days => $1) GROUP BY task ORDER BY usd DESC NULLS LAST`, [days])).rows;
    const daily = (await db.query<any>(`SELECT to_char(date_trunc('day', at), 'YYYY-MM-DD') AS day, sum(cost_usd)::float AS usd, count(*)::int AS calls, sum(input_tokens + output_tokens)::bigint AS tokens
      FROM ai_runs WHERE task LIKE 'news.%' AND at > now() - make_interval(days => $1) GROUP BY 1 ORDER BY 1`, [days])).rows;
    const perArticle = await q1<any>(`SELECT count(*)::int AS n, avg(t.usd)::float AS avg_usd FROM (SELECT ref, sum(cost_usd) AS usd FROM ai_runs WHERE task IN ('news.write','news.verify') AND ref ~ '^[0-9a-f-]{36}$' AND at > now() - make_interval(days => $1) GROUP BY ref) t`, [days]);
    const assessPerStory = await q1<any>(`SELECT sum(cost_usd)::float / nullif((SELECT count(*) FROM news_stories WHERE assessed_at > now() - make_interval(days => $1)), 0) AS usd FROM ai_runs WHERE task = 'news.assess' AND at > now() - make_interval(days => $1)`, [days]);
    const spend = await newsSpend(db);
    const s = await newsSettings(db);
    const note = (await db.query<any>(`SELECT value FROM settings WHERE key = 'ai.prices.note'`)).rows[0]?.value?.text ?? null;
    const groups = { classification: ['news.assess', 'news.embed'], generation: ['news.write'], verification: ['news.verify'], briefing: ['news.daily'] };
    return c.json({ days, spend, budget: s.budget, models: s.models, prices: await aiPrices(db), pricesNote: note,
      byModel: byModel.map((r) => ({ ...r, input: Number(r.input), output: Number(r.output), cached: Number(r.cached) })), byTask: byTask.map((r) => ({ ...r, input: Number(r.input), output: Number(r.output) })),
      groups: Object.fromEntries(Object.entries(groups).map(([g, tasks]) => [g, byTask.filter((t) => tasks.includes(t.task)).reduce((a, t) => a + (t.usd ?? 0), 0)])),
      daily: daily.map((d) => ({ ...d, tokens: Number(d.tokens) })), perArticle: { articles: perArticle.n, avgUsd: perArticle.avg_usd }, assessPerStory: assessPerStory.usd,
      imageStorage: await q1<any>(`SELECT count(DISTINCT sha256)::int AS images, coalesce(sum(bytes), 0)::bigint AS bytes FROM news_image_variants`).then((r) => ({ images: r.images, bytes: Number(r.bytes) })) });
  });
  app.put('/prices', async (c) => {
    if (!isAdmin(c)) return c.json({ error: 'forbidden' }, 403);
    const b = z.record(z.string().regex(/^[a-z0-9._-]{2,80}$/i), z.object({ input: z.number().min(0).max(1000), output: z.number().min(0).max(1000), cached: z.number().min(0).max(1000).optional(), per_image: z.number().min(0).max(100).optional() })).safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    // The model catalogue is the single price source (ai/catalogue.ts, migration 276): the prices given are written there
    // with today's "price last checked" date; a model left out of the list loses its availability (it was unpriced before).
    const cur = await readCatalogue(db);
    for (const [model, p] of Object.entries(b.data)) {
      const was = cur.find((m) => m.model === model);
      await upsertModel(db, model, { provider: was?.provider ?? (model.startsWith('claude') ? 'anthropic' : 'openai'), input_usd_per_mtok: p.input, output_usd_per_mtok: p.output, cached_usd_per_mtok: p.cached ?? null,
        per_image_usd: p.per_image ?? null, context_limit: was?.context_limit ?? null, max_output_tokens: was?.max_output_tokens ?? null, capabilities: was?.capabilities ?? [], available: true,
        status: was?.status === 'disabled' ? 'disabled' : was?.status ?? 'active', note: was?.note ?? null }, by(c));
    }
    await db.query(`UPDATE ai_models SET available = false, updated_by = $2, updated_at = now() WHERE available AND NOT (model = ANY($1::text[]))`, [Object.keys(b.data), by(c)]);
    await db.query(`UPDATE settings SET value = jsonb_build_object('text', 'Prices were last set by ' || $1 || ' on ' || to_char(now(), 'YYYY-MM-DD') || '.') WHERE key = 'ai.prices.note'`, [by(c)]);
    await audit(deps, c.get('staff'), 'changed AI prices', Object.keys(b.data).join(', '));
    return c.json({ ok: true });
  });
  /** Monthly cost estimate. Token counts per call come from measured averages of the last 30 days where there are
   *  at least 5 calls; otherwise from stated assumptions, which the response labels as such. */
  const simSchema = z.object({ sources: z.number().int().min(1).max(20000), crawlsPerDay: z.number().min(0.1).max(288), candidatesPerDay: z.number().min(0).max(100000), assessedShare: z.number().min(0).max(1),
    selectedPerDay: z.number().min(0).max(500), words: z.number().int().min(100).max(1500), assessModel: z.string().max(80), writeModel: z.string().max(80), verifyModel: z.string().max(80), verifyShare: z.number().min(0).max(1),
    imagesPerDay: z.number().min(0).max(500).default(0) }).strict();
  app.post('/costs/simulate', async (c) => {
    const b = simSchema.safeParse(await readJson(c));
    if (!b.success) return c.json({ error: 'invalid', issues: b.error.issues.map((i) => i.path.join('.')) }, 400);
    const d = b.data, s = await newsSettings(db), prices = await aiPrices(db);
    const measured = async (task: string) => (await q1<any>(`SELECT count(*)::int AS n, avg(input_tokens)::float AS i, avg(output_tokens)::float AS o FROM ai_runs WHERE task = $1 AND ok AND at > now() - interval '30 days'`, [task]));
    const ma = await measured('news.assess'), mw = await measured('news.write'), mv = await measured('news.verify');
    const perAssessCall = ma.n >= 5 ? { i: ma.i, o: ma.o, measured: true } : { i: 2400 + 260 * s.thresholds.assessBatch, o: 380 * s.thresholds.assessBatch, measured: false };
    const perWrite = mw.n >= 5 ? { i: mw.i * (d.words / 250), o: mw.o * (d.words / 250), measured: true } : { i: 3500 + 4 * s.generation.evidenceCharsPerSource * 0.3, o: 1200 + d.words * 4, measured: false };
    const perVerify = mv.n >= 5 ? { i: mv.i, o: mv.o, measured: true } : { i: 3000, o: 600, measured: false };
    const month = 30.4;
    const assessCalls = (d.candidatesPerDay * d.assessedShare / s.thresholds.assessBatch) * month;
    const line = (label: string, model: string, calls: number, t: { i: number; o: number; measured: boolean }) => {
      const usd = costOf(prices, model, t.i, t.o);
      return { label, model, calls: Math.round(calls), inputTokens: Math.round(calls * t.i), outputTokens: Math.round(calls * t.o), usd: usd == null ? null : Math.round(usd * calls * 100) / 100, basis: t.measured ? 'measured average, last 30 days' : 'assumption (fewer than 5 calls measured)', priced: usd != null };
    };
    const lines = [line('Assessment (batched)', d.assessModel, assessCalls, perAssessCall), line('Article writing', d.writeModel, d.selectedPerDay * month, perWrite), line('Second review', d.verifyModel, d.selectedPerDay * d.verifyShare * month, perVerify)];
    const requests = d.sources * d.crawlsPerDay * month;
    return c.json({ llm: { lines, totalUsd: lines.every((l) => l.priced) ? Math.round(lines.reduce((a, l) => a + (l.usd ?? 0), 0) * 100) / 100 : null, unpriced: lines.filter((l) => !l.priced).map((l) => l.model) },
      crawling: { requestsPerMonth: Math.round(requests), note: 'HTTP requests to feeds and pages. No per-request fee; the cost is the server and bandwidth you already run (typically well under 1 GB a month for feeds).', estimatedGb: Math.round(requests * 60_000 / 1e9 * 10) / 10 },
      images: { perMonth: Math.round(d.imagesPerDay * month), storageMb: Math.round(d.imagesPerDay * month * 0.45 * 10) / 10, note: 'Approved images only, stored once in three widths and three formats (about 0.45 MB each). No image generation.' },
      caveat: 'An estimate, not a measurement. Actual spend is recorded per call and shown above.' });
  });

  // ---------------------------------------------------------------- daily briefings (review)
  app.get('/briefings', async (c) => c.json({ items: (await db.query<any>(`SELECT * FROM news_briefings ORDER BY day DESC LIMIT 30`)).rows.map((b) => ({ ...b, day: iso(b.day)!.slice(0, 10), created_at: iso(b.created_at), published_at: iso(b.published_at) })) }));
  app.post('/briefings/:id/:action{publish|withdraw}', async (c) => {
    const pub = c.req.param('action') === 'publish';
    const r = await db.query(`UPDATE news_briefings SET status = $2, published_at = CASE WHEN $3 THEN now() ELSE published_at END, decided_by = $4 WHERE id = $1 RETURNING headline`, [c.req.param('id'), pub ? 'published' : 'withdrawn', pub, by(c)]);
    if (!r.rows.length) return c.json({ error: 'not_found' }, 404);
    await audit(deps, c.get('staff'), pub ? 'published a daily briefing' : 'withdrew a daily briefing', (r.rows[0] as any).headline);
    return c.json({ ok: true });
  });

  return app;
}
