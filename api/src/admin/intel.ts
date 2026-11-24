// Admin API for the Intelligence Hub (/admin/api/intel). Area "hub" (admins and research editors); crawler-wide
// controls, AI configuration and automatic publication rules are admin-only. Long work (crawling, AI processing,
// briefings) is never run inside a request: these endpoints queue jobs for the worker and report their state.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import type { AdminEnv } from './auth.js';
import { audit } from './auth.js';
import { loadPrompt } from '../ai/llm.js';
import { quoteIn } from '../ai/grounding.js';
import { enqueue, setCrawlerPaused, crawlerPaused, enqueueCountry } from '../intel/queue.js';
import { testSource } from '../intel/crawler.js';
import { applyProposal, rejectProposal, updateRecord, restoreVersion, mergeRecords, setRecordState, autoRules, EDITABLE } from '../intel/records.js';
import { coverage, countryFeatures } from '../intel/stats.js';
import { externalCoverage } from '../intel/oecd.js';
import { canonical, domainOf } from '../intel/fetch.js';
import { INSTITUTION_TYPES, KINDS, SUBTYPES, statusesFor, FINDINGS, DIMENSIONS, CRAWL_METHODS, GRADES, gradeOf, LANGUAGES, type Kind } from '../intel/taxonomy.js';
import { recordVersion } from '../modules/publishing/versions.js';

const uuid = /^[0-9a-f-]{36}$/;
const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
const PAGE = 50;
const page = (v?: string) => Math.max(1, Math.min(1000, Number(v) || 1));
const errOut = (c: any, e: any) => c.json({ error: e.code ?? 'failed', message: e.message }, e.code === 'not_found' ? 404 : e.code === 'decided' || e.code === 'monthly_approval_required' ? 409 : 400);
const PROMPTS = ['intel-extractor', 'intel-assistant', 'intel-briefing'];

export function intelAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const adminOnly = (c: any) => c.get('staff').role === 'admin';
  const body = async (c: any) => c.req.json().catch(() => null);

  // ---------------------------------------------------------------- overview
  app.get('/overview', async (c) => {
    const one = async (sql: string, p: unknown[] = []) => (await db.query<any>(sql, p)).rows[0];
    const counts = await one(`SELECT
      (SELECT count(*)::int FROM countries) AS countries,
      (SELECT count(*)::int FROM news_sources WHERE hub AND deleted_at IS NULL) AS sources,
      (SELECT count(*)::int FROM news_sources WHERE hub AND active AND deleted_at IS NULL) AS sources_active,
      (SELECT count(*)::int FROM intel_jobs WHERE status = 'running') AS jobs_running,
      (SELECT count(*)::int FROM intel_jobs WHERE status = 'queued') AS jobs_queued,
      (SELECT count(*)::int FROM intel_jobs WHERE status = 'succeeded' AND finished_at > now() - interval '24 hours') AS jobs_done_24h,
      (SELECT count(*)::int FROM intel_jobs WHERE status = 'failed' AND finished_at > now() - interval '24 hours') AS jobs_failed_24h,
      (SELECT count(*)::int FROM intel_documents WHERE first_seen_at >= date_trunc('day', now())) AS documents_today,
      (SELECT count(*)::int FROM intel_documents WHERE state IN ('discovered','retrieved','processing')) AS awaiting_processing,
      (SELECT count(*)::int FROM intel_proposals WHERE status = 'pending') AS awaiting_verification,
      (SELECT count(*)::int FROM intel_proposals WHERE status = 'pending' AND impact = 'high') AS awaiting_high,
      (SELECT count(*)::int FROM intel_records WHERE state = 'published' AND deleted_at IS NULL) AS published,
      (SELECT count(*)::int FROM intel_documents WHERE state = 'duplicate') AS duplicates,
      (SELECT count(*)::int FROM intel_documents WHERE state = 'failed') AS processing_errors,
      (SELECT max(last_success_at) FROM news_sources WHERE hub) AS last_success`);
    const cov = await coverage(db);
    const attention = (await db.query<any>(`SELECT id, name, country, last_status, last_error, robots_status, hub_crawls, hub_failures, last_success_at, frequency_hours FROM news_sources
      WHERE hub AND active AND deleted_at IS NULL AND (robots_status = 'disallowed' OR (hub_crawls >= 2 AND hub_failures::float / hub_crawls > 0.5) OR (last_success_at IS NOT NULL AND last_success_at < now() - (frequency_hours * 3 || ' hours')::interval) OR last_status = 'error')
      ORDER BY hub_failures DESC LIMIT 20`)).rows;
    const docsDaily = (await db.query<any>(`SELECT to_char(date_trunc('day', first_seen_at), 'YYYY-MM-DD') AS day, count(*)::int AS discovered, count(*) FILTER (WHERE state NOT IN ('failed','irrelevant','duplicate','discovered','retrieved','processing'))::int AS processed,
      count(*) FILTER (WHERE state = 'irrelevant')::int AS irrelevant FROM intel_documents WHERE first_seen_at > now() - interval '30 days' GROUP BY 1 ORDER BY 1`)).rows;
    const jobsDaily = (await db.query<any>(`SELECT to_char(date_trunc('day', created_at), 'YYYY-MM-DD') AS day, count(*) FILTER (WHERE status = 'succeeded')::int AS ok, count(*) FILTER (WHERE status = 'failed')::int AS failed
      FROM intel_jobs WHERE created_at > now() - interval '30 days' GROUP BY 1 ORDER BY 1`)).rows;
    const activity = (await db.query<any>(`SELECT actor_name AS actor, action, target, at FROM admin_audit WHERE action ILIKE '%intel%' OR action ILIKE '%hub%' OR action ILIKE '%source%' OR action ILIKE '%crawl%' ORDER BY at DESC LIMIT 15`)).rows;
    const errors = (await db.query<any>(`SELECT l.job_id, l.message, l.at, j.type, j.source_id FROM intel_job_logs l JOIN intel_jobs j ON j.id = l.job_id WHERE l.level = 'error' ORDER BY l.id DESC LIMIT 10`)).rows;
    return c.json({ ...counts, last_success: iso(counts.last_success), paused: await crawlerPaused(db),
      lowCoverage: cov.filter((x) => x.priority <= 2 && x.score < 25).map((x) => ({ code: x.code, name: x.name, score: x.score, gaps: x.gaps })).slice(0, 30), lowCoverageTotal: cov.filter((x) => x.score < 25).length,
      attention: attention.map((a) => ({ ...a, last_success_at: iso(a.last_success_at) })), docsDaily, jobsDaily, activity: activity.map((a) => ({ ...a, at: iso(a.at) })), errors: errors.map((e) => ({ ...e, at: iso(e.at) })) });
  });

  // ---------------------------------------------------------------- crawler control centre
  app.get('/crawler', async (c) => {
    const queue = (await db.query<any>(`SELECT type, status, count(*)::int AS n FROM intel_jobs WHERE status IN ('queued','running','paused') GROUP BY 1, 2 ORDER BY 1, 2`)).rows;
    const last = (await db.query<any>(`SELECT job, max(started_at) AS at FROM job_runs WHERE job LIKE 'hub%' GROUP BY 1`)).rows;
    return c.json({ paused: await crawlerPaused(db), queue, worker: Object.fromEntries(last.map((l) => [l.job, iso(l.at)])), methods: CRAWL_METHODS });
  });
  app.post('/crawler', async (c) => {
    if (!adminOnly(c)) return c.json({ error: 'not_allowed' }, 403);
    const b = z.object({ paused: z.boolean() }).safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    await setCrawlerPaused(db, b.data.paused, c.get('staff').name);
    await audit(deps, c.get('staff'), b.data.paused ? 'paused the Intelligence Hub crawler' : 'resumed the Intelligence Hub crawler');
    return c.json({ ok: true, paused: b.data.paused });
  });

  app.get('/jobs', async (c) => {
    const q = c.req.query();
    const params: unknown[] = [];
    const w: string[] = ['true'];
    if (q.status && /^[a-z]+$/.test(q.status)) { params.push(q.status); w.push(`j.status = $${params.length}`); }
    if (q.type && /^[a-z_]+$/.test(q.type)) { params.push(q.type); w.push(`j.type = $${params.length}`); }
    if (q.source) { params.push(q.source); w.push(`j.source_id = $${params.length}`); }
    if (q.country && /^[A-Z]{2,3}$/.test(q.country)) { params.push(q.country); w.push(`(j.country = $${params.length} OR s.country = $${params.length})`); }
    const where = w.join(' AND ');
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM intel_jobs j LEFT JOIN news_sources s ON s.id = j.source_id WHERE ${where}`, params)).rows[0]!.n;
    const rows = (await db.query<any>(`SELECT j.id, j.type, j.source_id, s.name AS source, coalesce(j.country, s.country) AS country, j.document_id, d.title AS document, j.mode, j.status, j.priority, j.attempts, j.max_attempts,
        j.run_after, j.started_at, j.finished_at, j.stats, j.error, j.requested_by, j.created_at, extract(epoch FROM (j.finished_at - j.started_at))::int AS seconds
      FROM intel_jobs j LEFT JOIN news_sources s ON s.id = j.source_id LEFT JOIN intel_documents d ON d.id = j.document_id WHERE ${where} ORDER BY j.id DESC LIMIT ${PAGE} OFFSET ${(page(q.page) - 1) * PAGE}`, params)).rows;
    return c.json({ items: rows.map((r) => ({ ...r, run_after: iso(r.run_after), started_at: iso(r.started_at), finished_at: iso(r.finished_at), created_at: iso(r.created_at) })), total, page: page(q.page), pageSize: PAGE });
  });
  app.get('/jobs/:id', async (c) => {
    const id = Number(c.req.param('id'));
    const j = (await db.query<any>(`SELECT j.*, s.name AS source FROM intel_jobs j LEFT JOIN news_sources s ON s.id = j.source_id WHERE j.id = $1`, [id])).rows[0];
    if (!j) return c.json({ error: 'not_found' }, 404);
    const logs = (await db.query<any>(`SELECT level, message, at FROM intel_job_logs WHERE job_id = $1 ORDER BY id`, [id])).rows.map((l) => ({ ...l, at: iso(l.at) }));
    return c.json({ job: { ...j, run_after: iso(j.run_after), started_at: iso(j.started_at), finished_at: iso(j.finished_at), created_at: iso(j.created_at), locked_until: iso(j.locked_until) }, logs });
  });
  // External policy databases (OECD.AI Policy Navigator, EC-OECD STIP Compass): admin-only references and per-country coverage.
  const EXTERNAL: Record<string, { name: string; url: string; download: string }> = {
    oecd_ai: { name: 'OECD.AI Policy Navigator', url: 'https://oecd.ai/en/dashboards/policy-initiatives', download: 'https://api.oecd.ai/policy-initiatives/public' },
    oecd_stip: { name: 'EC-OECD STIP Compass', url: 'https://stip.oecd.org', download: 'https://stip.oecd.org/assets/downloads/STIP_Survey.csv' },
  };
  app.get('/external', async (c) => {
    const country = c.req.query('country');
    const source = c.req.query('source') === 'oecd_stip' ? 'oecd_stip' : 'oecd_ai';
    const items = country && /^([A-Z]{2}|EU|INT)$/.test(country) ? (await db.query<any>(`SELECT x.*, r.title AS record_title, r.state AS record_state,
        (SELECT json_agg(json_build_object('id', d.id, 'url', d.url, 'state', d.state)) FROM intel_documents d WHERE d.external_ref_id = x.id) AS documents
      FROM intel_external_refs x LEFT JOIN intel_records r ON r.id = x.record_id WHERE x.country = $1 AND x.source = $2 ORDER BY x.start_year DESC NULLS LAST, x.name_en`, [country, source])).rows : [];
    const sources = (await db.query<any>(`SELECT source, max(imported_at) AS at, count(*)::int AS n, count(DISTINCT country)::int AS countries FROM intel_external_refs GROUP BY source`)).rows;
    const categories = (await db.query<any>(`SELECT coalesce(category, 'Not given') AS category, count(*)::int AS n FROM intel_external_refs WHERE source = $1 GROUP BY 1 ORDER BY 2 DESC`, [source])).rows;
    const list = Object.entries(EXTERNAL).map(([id, m]) => { const r = sources.find((x) => x.source === id); return { id, ...m, imported_at: iso(r?.at), initiatives: r?.n ?? 0, countries: r?.countries ?? 0 }; });
    return c.json({ source: list.find((x) => x.id === source), sources: list, categories,
      note: 'Used as a discovery index: the official pages and files each entry lists are read and verified by the Hub. OECD descriptions are kept internal until the reuse terms are confirmed.',
      coverage: await externalCoverage(db, source), items });
  });
  const jobSchema = z.object({ type: z.enum(['crawl_source', 'crawl_country', 'crawl_institution', 'discover', 'full_discovery', 'incremental', 'recheck', 'coverage', 'process_document', 'import_external', 'discover_sources']),
    source_id: z.string().max(80).optional(), country: z.string().regex(/^([A-Z]{2}|EU|INT)$/).optional(), institution_id: z.string().regex(uuid).optional(), document_id: z.string().regex(uuid).optional(), mode: z.enum(['incremental', 'full']).optional() }).strict();
  app.post('/jobs', async (c) => {
    const b = jobSchema.safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid', issues: b.error.issues.map((i) => i.message) }, 400);
    const s = c.get('staff'), d = b.data, by = s.name;
    let queued = 0;
    if (d.type === 'crawl_source') { if (!d.source_id) return c.json({ error: 'invalid' }, 400); queued = (await enqueue(db, { type: 'crawl_source', source_id: d.source_id, mode: d.mode, priority: 2, requested_by: by })) ? 1 : 0; }
    else if (d.type === 'crawl_country') { if (!d.country) return c.json({ error: 'invalid' }, 400); queued = await enqueueCountry(db, d.country, by, d.mode); }
    else if (d.type === 'crawl_institution') {
      const inst = (await db.query<{ website: string | null; country: string | null }>('SELECT website, country FROM intel_institutions WHERE id = $1', [d.institution_id])).rows[0];
      if (!inst?.website) return c.json({ error: 'invalid', message: 'This institution has no website recorded' }, 400);
      const srcs = (await db.query<{ id: string }>(`SELECT id FROM news_sources WHERE hub AND deleted_at IS NULL AND (homepage ILIKE $1 OR $2 = ANY(start_urls))`, [`%${domainOf(inst.website)}%`, inst.website])).rows;
      if (!srcs.length) return c.json({ error: 'no_source', message: 'No monitored source for this institution yet: add one under Sources.' }, 400);
      for (const x of srcs) if (await enqueue(db, { type: 'crawl_source', source_id: x.id, mode: d.mode, priority: 2, requested_by: by })) queued++;
    } else if (d.type === 'full_discovery' || d.type === 'incremental') {
      const srcs = (await db.query<{ id: string; priority: number }>(`SELECT id, priority FROM news_sources WHERE hub AND active AND deleted_at IS NULL`)).rows;
      for (const x of srcs) if (await enqueue(db, { type: 'crawl_source', source_id: x.id, mode: d.type === 'full_discovery' ? 'full' : 'incremental', priority: x.priority, requested_by: by })) queued++;
      await enqueue(db, { type: 'discover', priority: 6, requested_by: by });
    } else if (d.type === 'process_document') { queued = (await enqueue(db, { type: 'process_document', document_id: d.document_id, priority: 2, requested_by: by })) ? 1 : 0; }
    else queued = (await enqueue(db, { type: d.type as any, country: d.country, priority: 4, requested_by: by })) ? 1 : 0;
    await audit(deps, s, `queued Intelligence Hub job: ${d.type}`, d.source_id ?? d.country ?? null, { queued });
    return c.json({ ok: true, queued });
  });
  for (const [action, from, to] of [['cancel', ['queued', 'running', 'paused'], 'cancelled'], ['pause', ['queued'], 'paused'], ['resume', ['paused'], 'queued'], ['retry', ['failed', 'cancelled'], 'queued']] as const) {
    app.post(`/jobs/:id/${action}`, async (c) => {
      const id = Number(c.req.param('id'));
      const r = await db.query(`UPDATE intel_jobs SET status = $2, ${action === 'retry' ? "attempts = 0, run_after = now(), error = NULL, finished_at = NULL," : ''} ${action === 'cancel' ? 'finished_at = now(),' : ''} locked_until = NULL
        WHERE id = $1 AND status = ANY($3::text[]) RETURNING id`, [id, to, from]);
      if (!r.rows.length) return c.json({ error: 'wrong_status' }, 409);
      await audit(deps, c.get('staff'), `${action} Intelligence Hub job`, String(id));
      return c.json({ ok: true });
    });
  }
  app.post('/jobs/retry-failed', async (c) => {
    const r = await db.query(`UPDATE intel_jobs SET status = 'queued', attempts = 0, run_after = now(), error = NULL, finished_at = NULL WHERE status = 'failed' AND finished_at > now() - interval '7 days' RETURNING id`);
    await audit(deps, c.get('staff'), 'retried failed Intelligence Hub jobs', null, { n: r.rows.length });
    return c.json({ ok: true, retried: r.rows.length });
  });

  // ---------------------------------------------------------------- sources
  app.get('/sources', async (c) => {
    const q = c.req.query();
    const params: unknown[] = [];
    const w = ['s.hub', 's.deleted_at IS NULL'];
    if (q.country && /^([A-Z]{2}|EU|INT)$/.test(q.country)) { params.push(q.country); w.push(`(s.country = $${params.length} OR s.id IN (SELECT source_id FROM intel_source_countries WHERE country = $${params.length}))`); }
    if (q.grade && /^[A-E]$/.test(q.grade)) { params.push(q.grade); w.push(`coalesce(s.grade, '') = $${params.length}`); }
    if (q.method && q.method in CRAWL_METHODS) { params.push(q.method); w.push(`s.crawl_method = $${params.length}`); }
    if (q.q && q.q.trim().length >= 2) { params.push(`%${q.q.trim().slice(0, 80)}%`); w.push(`(s.name ILIKE $${params.length} OR s.homepage ILIKE $${params.length} OR s.id ILIKE $${params.length})`); }
    if (q.attention === '1') w.push(`(s.robots_status = 'disallowed' OR s.last_status = 'error' OR (s.hub_crawls >= 2 AND s.hub_failures::float / s.hub_crawls > 0.5))`);
    if (q.active === '0') w.push('NOT s.active'); else if (q.active === '1') w.push('s.active');
    const where = w.join(' AND ');
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM news_sources s WHERE ${where}`, params)).rows[0]!.n;
    const rows = (await db.query<any>(`SELECT s.id, s.name, s.homepage, s.country, s.region, s.institution, s.category, coalesce(s.grade, '') AS grade, s.language, s.languages, s.crawl_method, s.feed_url, s.start_urls, s.include_patterns,
        s.content_types, s.frequency_hours, s.priority, s.active, s.ai_only, s.robots_status, s.robots_checked_at, s.last_fetched_at, s.last_success_at, s.last_change_at, s.last_status, s.last_error, s.hub_crawls, s.hub_failures, s.notes, s.managed_in_admin,
        (SELECT array_agg(country) FROM intel_source_countries x WHERE x.source_id = s.id) AS countries,
        (SELECT count(*)::int FROM intel_documents d WHERE d.source_id = s.id) AS documents
      FROM news_sources s WHERE ${where} ORDER BY s.priority, s.country NULLS LAST, s.name LIMIT ${PAGE} OFFSET ${(page(q.page) - 1) * PAGE}`, params)).rows;
    return c.json({ items: rows.map((r) => ({ ...r, success_rate: r.hub_crawls ? Math.round((1 - r.hub_failures / r.hub_crawls) * 100) : null, robots_checked_at: iso(r.robots_checked_at), last_fetched_at: iso(r.last_fetched_at), last_success_at: iso(r.last_success_at), last_change_at: iso(r.last_change_at) })),
      total, page: page(q.page), pageSize: PAGE, methods: CRAWL_METHODS, grades: GRADES, languages: Object.fromEntries(Object.entries(LANGUAGES).map(([k, v]) => [k, v.name])) });
  });
  app.get('/sources/coverage', async (c) => {
    const rows = (await db.query<any>(`SELECT c.code, c.name, c.region, c.priority, count(DISTINCT s.id)::int AS sources, count(DISTINCT s.id) FILTER (WHERE coalesce(s.grade,'A') = 'A')::int AS official
      FROM countries c LEFT JOIN intel_source_countries x ON x.country = c.code LEFT JOIN news_sources s ON (s.id = x.source_id OR s.country = c.code) AND s.hub AND s.active AND s.deleted_at IS NULL
      GROUP BY c.code ORDER BY c.priority, c.name`)).rows;
    return c.json({ items: rows, summary: { none: rows.filter((r) => !r.sources).length, one: rows.filter((r) => r.official === 1).length, adequate: rows.filter((r) => r.official >= 3).length } });
  });
  app.get('/sources/:id', async (c) => {
    const s = (await db.query<any>(`SELECT * FROM news_sources WHERE id = $1`, [c.req.param('id')])).rows[0];
    if (!s) return c.json({ error: 'not_found' }, 404);
    const events = (await db.query<any>(`SELECT ok, http_status, message, found, new_docs, changed, at, job_id FROM intel_source_events WHERE source_id = $1 ORDER BY at DESC LIMIT 60`, [s.id])).rows.map((e) => ({ ...e, at: iso(e.at) }));
    const docs = (await db.query<any>(`SELECT id, title, title_en, url, state, language, first_seen_at FROM intel_documents WHERE source_id = $1 ORDER BY first_seen_at DESC LIMIT 30`, [s.id])).rows.map((d) => ({ ...d, first_seen_at: iso(d.first_seen_at) }));
    const failures = (await db.query<any>(`SELECT id, url, error, http_status, first_seen_at FROM intel_documents WHERE source_id = $1 AND state = 'failed' ORDER BY first_seen_at DESC LIMIT 20`, [s.id])).rows;
    const countries = (await db.query<{ country: string }>(`SELECT country FROM intel_source_countries WHERE source_id = $1`, [s.id])).rows.map((r) => r.country);
    return c.json({ source: { ...s, countries }, events, documents: docs, failures });
  });
  const sourceSchema = z.object({
    name: z.string().trim().min(2).max(200), homepage: z.string().url().max(500), country: z.string().regex(/^([A-Z]{2}|EU|INT)$/).nullable().optional(), countries: z.array(z.string().regex(/^([A-Z]{2}|EU|INT)$/)).max(60).optional(),
    institution: z.string().max(200).nullable().optional(), category: z.enum(['government', 'regulator', 'parliament', 'court', 'gazette', 'multilateral', 'standards', 'research', 'civil_society', 'media', 'specialist', 'wire', 'other']),
    grade: z.enum(['A', 'B', 'C', 'D', 'E']).optional(), language: z.string().max(5).optional(), languages: z.array(z.string().max(5)).max(10).optional(),
    crawl_method: z.enum(Object.keys(CRAWL_METHODS) as [string, ...string[]]), feed_url: z.string().url().max(500).nullable().optional(), start_urls: z.array(z.string().url().max(500)).max(10).optional(),
    include_patterns: z.array(z.string().max(200)).max(10).optional(), content_types: z.array(z.string().max(40)).max(10).optional(),
    frequency_hours: z.number().int().min(1).max(24 * 30).optional(), priority: z.number().int().min(1).max(9).optional(), active: z.boolean().optional(), ai_only: z.boolean().optional(), notes: z.string().max(2000).nullable().optional(),
  }).strict();
  const saveSource = async (id: string, d: z.infer<typeof sourceSchema>, actor: string, isNew: boolean) => {
    const grade = d.grade ?? gradeOf(d.category);
    if (isNew) await db.query(`INSERT INTO news_sources (id, name, homepage, kind, active, purpose, hub, managed_in_admin, added_by, tier, to_newsroom) VALUES ($1,$2,$3,'rss',true,'hub',true,true,$4,1,false)`, [id, d.name, d.homepage, actor]);
    await db.query(`UPDATE news_sources SET name = $2, homepage = $3, country = $4, jurisdiction = $4, institution = $5, category = $6, grade = $7, language = coalesce($8, language), languages = coalesce($9, languages), crawl_method = $10,
        feed_url = $11, start_urls = $12, include_patterns = $13, content_types = coalesce($14, content_types), frequency_hours = coalesce($15, frequency_hours), priority = coalesce($16, priority), active = coalesce($17, active),
        ai_only = coalesce($18, ai_only), notes = $19, managed_in_admin = true, hub = true WHERE id = $1`,
      [id, d.name, d.homepage, d.country ?? null, d.institution ?? null, d.category, grade, d.language ?? null, d.languages ?? (isNew ? [] : null), d.crawl_method, d.feed_url ?? null, d.start_urls ?? [], d.include_patterns ?? [], d.content_types ?? (isNew ? [] : null),
        d.frequency_hours ?? null, d.priority ?? null, d.active ?? null, d.ai_only ?? null, d.notes ?? null]);
    const cs = [...new Set([...(d.countries ?? []), ...(d.country ? [d.country] : [])])];
    await db.query('DELETE FROM intel_source_countries WHERE source_id = $1', [id]);
    for (const x of cs) await db.query('INSERT INTO intel_source_countries (source_id, country) SELECT $1, code FROM countries WHERE code = $2 ON CONFLICT DO NOTHING', [id, x]);
  };
  app.post('/sources', async (c) => {
    const b = sourceSchema.safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid', issues: b.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) }, 400);
    const base = `${(b.data.country ?? 'int').toLowerCase()}-${b.data.name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}`;
    let id = base;
    for (let i = 2; (await db.query('SELECT 1 FROM news_sources WHERE id = $1', [id])).rows.length; i++) id = `${base}-${i}`;
    await saveSource(id, b.data, c.get('staff').name, true);
    await audit(deps, c.get('staff'), 'added an Intelligence Hub source', b.data.name, { id });
    return c.json({ ok: true, id }, 201);
  });
  app.put('/sources/:id', async (c) => {
    const id = c.req.param('id');
    if (!(await db.query('SELECT 1 FROM news_sources WHERE id = $1 AND deleted_at IS NULL', [id])).rows.length) return c.json({ error: 'not_found' }, 404);
    const b = sourceSchema.safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid', issues: b.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) }, 400);
    const before = (await db.query<any>('SELECT name, homepage, crawl_method, frequency_hours, priority, active, grade FROM news_sources WHERE id = $1', [id])).rows[0];
    await saveSource(id, b.data, c.get('staff').name, false);
    await audit(deps, c.get('staff'), 'edited an Intelligence Hub source', b.data.name, { id, before });
    return c.json({ ok: true });
  });
  app.patch('/sources/:id', async (c) => {   // quick controls: active, priority, frequency
    const b = z.object({ active: z.boolean().optional(), priority: z.number().int().min(1).max(9).optional(), frequency_hours: z.number().int().min(1).max(720).optional() }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const r = await db.query(`UPDATE news_sources SET active = coalesce($2, active), priority = coalesce($3, priority), frequency_hours = coalesce($4, frequency_hours), managed_in_admin = true WHERE id = $1 AND deleted_at IS NULL RETURNING name`,
      [c.req.param('id'), b.data.active ?? null, b.data.priority ?? null, b.data.frequency_hours ?? null]);
    if (!r.rows.length) return c.json({ error: 'not_found' }, 404);
    await audit(deps, c.get('staff'), 'changed an Intelligence Hub source', (r.rows[0] as any).name, b.data);
    return c.json({ ok: true });
  });
  app.delete('/sources/:id', async (c) => {
    const r = await db.query(`UPDATE news_sources SET deleted_at = now(), active = false, managed_in_admin = true WHERE id = $1 AND deleted_at IS NULL RETURNING name`, [c.req.param('id')]);
    if (!r.rows.length) return c.json({ error: 'not_found' }, 404);
    await audit(deps, c.get('staff'), 'deleted an Intelligence Hub source', (r.rows[0] as any).name);
    return c.json({ ok: true });
  });
  // Testing a source fetches a few pages, so it is rate-limited by the crawler's politeness; it stores nothing.
  app.post('/sources/:id/test', async (c) => {
    const r = await testSource(db, c.req.param('id'), deps.newsFetcher ?? fetch);
    return r ? c.json(r) : c.json({ error: 'not_found' }, 404);
  });
  app.get('/suggestions', async (c) => {
    const rows = (await db.query<any>(`SELECT x.id, x.url, x.domain, x.country, c.name AS country_name, x.name, x.reason, x.seen, x.status, x.created_at FROM intel_source_suggestions x LEFT JOIN countries c ON c.code = x.country
      WHERE x.status = $1 ORDER BY x.seen DESC, x.created_at DESC LIMIT 200`, [c.req.query('status') === 'dismissed' ? 'dismissed' : 'pending'])).rows;
    return c.json({ items: rows.map((r) => ({ ...r, created_at: iso(r.created_at) })) });
  });
  app.post('/suggestions/:id', async (c) => {
    const b = z.object({ action: z.enum(['add', 'dismiss']), name: z.string().max(200).optional(), category: z.string().max(40).optional() }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const sg = (await db.query<any>(`SELECT * FROM intel_source_suggestions WHERE id = $1 AND status = 'pending'`, [Number(c.req.param('id'))])).rows[0];
    if (!sg) return c.json({ error: 'not_found' }, 404);
    let id: string | null = null;
    if (b.data.action === 'add') {
      id = `${(sg.country ?? 'int').toLowerCase()}-${sg.domain.replace(/[^a-z0-9]+/g, '-').slice(0, 50)}`;
      await saveSource(id, { name: b.data.name || sg.name || sg.domain, homepage: sg.url, country: sg.country, category: (b.data.category as any) || 'government', crawl_method: 'feed', start_urls: [], active: true }, c.get('staff').name, !(await db.query('SELECT 1 FROM news_sources WHERE id = $1', [id])).rows.length);
      await enqueue(db, { type: 'crawl_source', source_id: id, priority: 3, requested_by: c.get('staff').name });
    }
    await db.query(`UPDATE intel_source_suggestions SET status = $2, decided_by = $3 WHERE id = $1`, [sg.id, b.data.action === 'add' ? 'added' : 'dismissed', c.get('staff').name]);
    await audit(deps, c.get('staff'), b.data.action === 'add' ? 'added a suggested Intelligence Hub source' : 'dismissed a suggested source', sg.domain);
    return c.json({ ok: true, id });
  });

  // ---------------------------------------------------------------- documents (processing centre)
  app.get('/documents', async (c) => {
    const q = c.req.query();
    const params: unknown[] = [];
    const w = ['true'];
    if (q.state && /^[a-z_]+$/.test(q.state)) { params.push(q.state); w.push(`d.state = $${params.length}`); }
    if (q.source) { params.push(q.source); w.push(`d.source_id = $${params.length}`); }
    if (q.country && /^([A-Z]{2}|EU|INT)$/.test(q.country)) { params.push(q.country); w.push(`d.country = $${params.length}`); }
    if (q.lang && /^[a-z]{2,3}$/.test(q.lang)) { params.push(q.lang); w.push(`d.language = $${params.length}`); }
    if (q.q && q.q.trim().length >= 2) { params.push(`%${q.q.trim().slice(0, 80)}%`); w.push(`(d.title ILIKE $${params.length} OR d.title_en ILIKE $${params.length} OR d.url ILIKE $${params.length})`); }
    const where = w.join(' AND ');
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM intel_documents d WHERE ${where}`, params)).rows[0]!.n;
    const rows = (await db.query<any>(`SELECT d.id, d.title, d.title_en, d.url, d.state, d.doc_class, d.language, d.mime, d.pages, d.country, d.grade, d.relevance, d.confidence, d.needs_ocr, d.error, d.first_seen_at, d.processed_at, d.changed_at,
        d.discovered_via, s.name AS source, (SELECT count(*)::int FROM intel_proposals p WHERE p.document_id = d.id AND p.status = 'pending') AS pending
      FROM intel_documents d LEFT JOIN news_sources s ON s.id = d.source_id WHERE ${where} ORDER BY d.first_seen_at DESC LIMIT ${PAGE} OFFSET ${(page(q.page) - 1) * PAGE}`, params)).rows;
    const states = (await db.query<any>(`SELECT state, count(*)::int AS n FROM intel_documents GROUP BY 1`)).rows;
    return c.json({ items: rows.map((r) => ({ ...r, first_seen_at: iso(r.first_seen_at), processed_at: iso(r.processed_at), changed_at: iso(r.changed_at) })), total, page: page(q.page), pageSize: PAGE, states });
  });
  app.get('/documents/:id', async (c) => {
    const id = c.req.param('id');
    if (!uuid.test(id)) return c.json({ error: 'invalid' }, 400);
    const d = (await db.query<any>(`SELECT d.*, s.name AS source FROM intel_documents d LEFT JOIN news_sources s ON s.id = d.source_id WHERE d.id = $1`, [id])).rows[0];
    if (!d) return c.json({ error: 'not_found' }, 404);
    delete d.search;
    const versions = (await db.query<any>(`SELECT id, content_hash, fetched_at, length(text) AS length FROM intel_document_versions WHERE document_id = $1 ORDER BY fetched_at DESC`, [id])).rows.map((v) => ({ ...v, fetched_at: iso(v.fetched_at) }));
    const proposals = (await db.query<any>(`SELECT id, target_type, action, kind, title, status, confidence, impact, created_at FROM intel_proposals WHERE document_id = $1 ORDER BY created_at`, [id])).rows;
    const jobs = (await db.query<any>(`SELECT id, type, status, error, created_at, finished_at FROM intel_jobs WHERE document_id = $1 ORDER BY id DESC LIMIT 20`, [id])).rows;
    return c.json({ document: { ...d, first_seen_at: iso(d.first_seen_at), fetched_at: iso(d.fetched_at), processed_at: iso(d.processed_at), changed_at: iso(d.changed_at) }, versions, proposals, jobs });
  });
  app.post('/documents', async (c) => {   // add a document by address (it is fetched and processed by the worker)
    const b = z.object({ url: z.string().url().max(1000), country: z.string().regex(/^([A-Z]{2}|EU|INT)$/).optional(), grade: z.enum(['A', 'B', 'C', 'D', 'E']).optional() }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const cu = canonical(b.data.url);
    if (!cu) return c.json({ error: 'invalid' }, 400);
    const r = (await db.query<{ id: string }>(`INSERT INTO intel_documents (url, canonical_url, discovered_via, state, country, grade) VALUES ($1,$2,'manual','discovered',$3,$4)
      ON CONFLICT (canonical_url) DO UPDATE SET state = CASE WHEN intel_documents.state IN ('failed','irrelevant') THEN 'discovered' ELSE intel_documents.state END RETURNING id`, [b.data.url, cu, b.data.country ?? null, b.data.grade ?? null])).rows[0]!;
    await enqueue(db, { type: 'process_document', document_id: r.id, priority: 2, requested_by: c.get('staff').name });
    await audit(deps, c.get('staff'), 'added a document to the Intelligence Hub', b.data.url);
    return c.json({ ok: true, id: r.id }, 201);
  });
  app.post('/documents/:id/reprocess', async (c) => {
    const id = c.req.param('id');
    if (!uuid.test(id)) return c.json({ error: 'invalid' }, 400);
    await db.query(`UPDATE intel_documents SET state = CASE WHEN state IN ('irrelevant','failed','rejected') THEN 'retrieved' ELSE state END WHERE id = $1`, [id]);
    const q = await enqueue(db, { type: 'process_document', document_id: id, priority: 2, requested_by: c.get('staff').name });
    await audit(deps, c.get('staff'), 'requested reprocessing of a document', id);
    return c.json({ ok: true, queued: !!q });
  });
  app.post('/documents/:id/state', async (c) => {
    const b = z.object({ state: z.enum(['irrelevant', 'archived', 'rejected', 'retrieved']), reason: z.string().trim().min(3).max(500) }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const r = await db.query(`UPDATE intel_documents SET state = $2, error = CASE WHEN $2 = 'retrieved' THEN NULL ELSE $3 END WHERE id = $1 RETURNING id`, [c.req.param('id'), b.data.state, `Set by ${c.get('staff').name}: ${b.data.reason}`]);
    if (!r.rows.length) return c.json({ error: 'not_found' }, 404);
    await audit(deps, c.get('staff'), `marked a document as ${b.data.state}`, c.req.param('id'), { reason: b.data.reason });
    return c.json({ ok: true });
  });

  // ---------------------------------------------------------------- verification workspace
  app.get('/proposals', async (c) => {
    const q = c.req.query();
    const params: unknown[] = [];
    const w: string[] = [];
    params.push(['pending', 'approved', 'rejected', 'needs_research', 'superseded'].includes(q.status ?? '') ? q.status : 'pending'); w.push(`p.status = $${params.length}`);
    if (q.impact === 'high') w.push(`p.impact = 'high'`);
    if (q.country && /^([A-Z]{2}|EU|INT)$/.test(q.country)) { params.push(q.country); w.push(`p.country = $${params.length}`); }
    if (q.kind && /^[a-z_]+$/.test(q.kind)) { params.push(q.kind); w.push(`p.kind = $${params.length}`); }
    if (q.target && ['record', 'institution'].includes(q.target)) { params.push(q.target); w.push(`p.target_type = $${params.length}`); }
    if (q.origin === 'snapshot') w.push(`p.extras->'snapshot' IS NOT NULL`);   // imported from a research snapshot (intel/snapshot.ts)
    const where = w.join(' AND ');
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM intel_proposals p WHERE ${where}`, params)).rows[0]!.n;
    const rows = (await db.query<any>(`SELECT p.id, p.target_type, p.action, p.target_id, p.country, c.name AS country_name, p.kind, p.title, p.confidence, p.impact, p.review_reasons, p.status, p.created_at, p.decided_at, p.reviewer,
        jsonb_array_length(p.evidence) AS evidence, d.grade, p.extras->'snapshot'->>'id' AS snapshot, s.name AS source, (SELECT count(*) FROM jsonb_object_keys(p.fields))::int AS fields
      FROM intel_proposals p LEFT JOIN countries c ON c.code = p.country LEFT JOIN intel_documents d ON d.id = p.document_id LEFT JOIN news_sources s ON s.id = d.source_id
      WHERE ${where} ORDER BY CASE p.impact WHEN 'high' THEN 0 ELSE 1 END, p.created_at ${q.status && q.status !== 'pending' ? 'DESC' : 'ASC'} LIMIT ${PAGE} OFFSET ${(page(q.page) - 1) * PAGE}`, params)).rows;
    const counts = (await db.query<any>(`SELECT status, count(*)::int AS n FROM intel_proposals GROUP BY 1`)).rows;
    return c.json({ items: rows.map((r) => ({ ...r, created_at: iso(r.created_at), decided_at: iso(r.decided_at) })), total, page: page(q.page), pageSize: PAGE, counts });
  });
  app.get('/proposals/:id', async (c) => {
    const id = c.req.param('id');
    if (!uuid.test(id)) return c.json({ error: 'invalid' }, 400);
    const p = (await db.query<any>(`SELECT p.*, c.name AS country_name FROM intel_proposals p LEFT JOIN countries c ON c.code = p.country WHERE p.id = $1`, [id])).rows[0];
    if (!p) return c.json({ error: 'not_found' }, 404);
    const doc = p.document_id ? (await db.query<any>(`SELECT d.id, d.url, d.title, d.title_en, d.language, d.mime, d.pages, d.grade, d.published_on, d.fetched_at, d.text, d.content_hash, s.name AS source FROM intel_documents d LEFT JOIN news_sources s ON s.id = d.source_id WHERE d.id = $1`, [p.document_id])).rows[0] : null;
    const current = p.target_id && p.target_type === 'record' ? (await db.query<any>(`SELECT * FROM intel_records WHERE id = $1`, [p.target_id])).rows[0] : null;
    if (current) delete current.search;
    // Possible duplicates the reviewer may want to link to instead of creating a new record.
    const candidates = p.action === 'create' && p.target_type === 'record' ? (await db.query<any>(`SELECT id, title, original_title, status, state FROM intel_records WHERE coalesce(country,'INT') = coalesce($1,'INT') AND kind = $2 AND deleted_at IS NULL AND merged_into IS NULL ORDER BY updated_at DESC LIMIT 40`, [p.country, p.kind])).rows : [];
    const others = (p.extras?.documents ?? []).length ? (await db.query<any>(`SELECT id, url, title, grade FROM intel_documents WHERE id = ANY($1::uuid[])`, [p.extras.documents])).rows : [];
    return c.json({ proposal: { ...p, created_at: iso(p.created_at), decided_at: iso(p.decided_at) }, document: doc && { ...doc, fetched_at: iso(doc.fetched_at) }, current, candidates, otherDocuments: others,
      options: { kinds: KINDS, subtypes: SUBTYPES, statuses: Object.fromEntries(KINDS.map((k) => [k, statusesFor(k)])), institutionTypes: INSTITUTION_TYPES, editable: EDITABLE } });
  });
  const decisionSchema = z.object({ edits: z.record(z.string(), z.unknown()).optional(), publish: z.boolean().optional(), note: z.string().max(2000).optional() }).strict();
  app.post('/proposals/:id/approve', async (c) => {
    const b = decisionSchema.safeParse(await body(c) ?? {});
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    // A proposal whose source check says "contradicted" (a retrieved source states something different) is approved
    // only with a note saying why (QA F18). The note is kept on the proposal and in the activity log.
    const outcome = uuid.test(c.req.param('id')) ? (await db.query<{ o: string | null }>(`SELECT verification_outcome AS o FROM intel_proposals WHERE id = $1`, [c.req.param('id')])).rows[0]?.o ?? null : null;
    if (outcome === 'contradicted' && (b.data.note ?? '').trim().length < 3)
      return c.json({ error: 'note_required', message: 'A source check contradicts this proposal. Write a note saying why you approve it anyway.' }, 400);
    try {
      const target = await applyProposal(db, c.req.param('id'), { actor: c.get('staff').name, edits: b.data.edits, publish: b.data.publish !== false, note: b.data.note });
      await audit(deps, c.get('staff'), b.data.publish === false ? 'verified an Intelligence Hub proposal' : 'verified and published an Intelligence Hub proposal', target,
        { proposal: c.req.param('id'), edited: Object.keys(b.data.edits ?? {}), ...(outcome === 'contradicted' ? { source_check: outcome, note: b.data.note!.trim() } : {}) });
      return c.json({ ok: true, target });
    } catch (e) { return errOut(c, e); }
  });
  for (const [action, status] of [['reject', 'rejected'], ['research', 'needs_research']] as const) {
    app.post(`/proposals/:id/${action}`, async (c) => {
      const b = z.object({ note: z.string().trim().min(3).max(2000) }).strict().safeParse(await body(c));
      if (!b.success) return c.json({ error: 'invalid', message: 'A reason is required' }, 400);
      try { await rejectProposal(db, c.req.param('id'), c.get('staff').name, b.data.note, status); } catch (e) { return errOut(c, e); }
      await audit(deps, c.get('staff'), action === 'reject' ? 'rejected an Intelligence Hub proposal' : 'sent an Intelligence Hub proposal back for further research', c.req.param('id'), { note: b.data.note });
      return c.json({ ok: true });
    });
  }
  // "This is the same as an existing record": turn a create proposal into an update of that record.
  app.post('/proposals/:id/link', async (c) => {
    const b = z.object({ target_id: z.string().regex(uuid) }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const p = (await db.query<any>(`SELECT * FROM intel_proposals WHERE id = $1 AND status IN ('pending','needs_research') AND action = 'create' AND target_type = 'record'`, [c.req.param('id')])).rows[0];
    const cur = (await db.query<any>(`SELECT * FROM intel_records WHERE id = $1 AND deleted_at IS NULL`, [b.data.target_id])).rows[0];
    if (!p || !cur) return c.json({ error: 'not_found' }, 404);
    const { diffFields } = await import('../intel/process.js');
    const { changed, previous } = diffFields(cur, p.fields);
    await db.query(`UPDATE intel_proposals SET action = 'update', target_id = $2, fields = $3::jsonb, previous = $4::jsonb, title = $5 WHERE id = $1`, [p.id, cur.id, JSON.stringify(changed), JSON.stringify(previous), cur.title]);
    await audit(deps, c.get('staff'), 'linked a proposal to an existing record (duplicate)', cur.title, { proposal: p.id });
    return c.json({ ok: true, changed: Object.keys(changed) });
  });

  // ---------------------------------------------------------------- records
  app.get('/records', async (c) => {
    const q = c.req.query();
    const params: unknown[] = [];
    const w = ['r.deleted_at IS NULL'];
    if (q.state && /^[a-z_]+$/.test(q.state)) { params.push(q.state); w.push(`r.state = $${params.length}`); } else w.push(`r.merged_into IS NULL`);
    if (q.country && /^([A-Z]{2}|EU|INT)$/.test(q.country)) { params.push(q.country); w.push(`r.country = $${params.length}`); }
    if (q.kind && (KINDS as readonly string[]).includes(q.kind)) { params.push(q.kind); w.push(`r.kind = $${params.length}`); }
    if (q.q && q.q.trim().length >= 2) { params.push(`%${q.q.trim().slice(0, 80)}%`); w.push(`(r.title ILIKE $${params.length} OR r.original_title ILIKE $${params.length})`); }
    if (q.stale === '1') w.push(`r.state = 'published' AND (r.last_verified_at IS NULL OR r.last_verified_at < now() - interval '180 days')`);
    const where = w.join(' AND ');
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM intel_records r WHERE ${where}`, params)).rows[0]!.n;
    const rows = (await db.query<any>(`SELECT r.id, r.kind, r.subtype, r.title, r.country, c.name AS country_name, r.status, r.state, r.confidence, r.evidence_grade, r.verification, r.version, r.last_verified_at, r.updated_at, r.origin,
        (SELECT count(*)::int FROM intel_evidence e WHERE e.record_id = r.id) AS evidence, (SELECT count(*)::int FROM intel_proposals p WHERE p.target_id = r.id AND p.status = 'pending') AS pending
      FROM intel_records r LEFT JOIN countries c ON c.code = r.country WHERE ${where} ORDER BY r.updated_at DESC LIMIT ${PAGE} OFFSET ${(page(q.page) - 1) * PAGE}`, params)).rows;
    return c.json({ items: rows.map((r) => ({ ...r, last_verified_at: iso(r.last_verified_at), updated_at: iso(r.updated_at) })), total, page: page(q.page), pageSize: PAGE });
  });
  app.get('/records/:id', async (c) => {
    const id = c.req.param('id');
    if (!uuid.test(id)) return c.json({ error: 'invalid' }, 400);
    const r = (await db.query<any>(`SELECT r.*, c.name AS country_name, i.name AS institution_name FROM intel_records r LEFT JOIN countries c ON c.code = r.country LEFT JOIN intel_institutions i ON i.id = r.institution_id WHERE r.id = $1`, [id])).rows[0];
    if (!r) return c.json({ error: 'not_found' }, 404);
    delete r.search;
    const q = (sql: string) => db.query<any>(sql, [id]).then((x) => x.rows);
    return c.json({ record: r,
      versions: (await q(`SELECT version, changes, reason, actor, verification, proposal_id, at FROM intel_record_versions WHERE record_id = $1 ORDER BY version DESC`)).map((v) => ({ ...v, at: iso(v.at) })),
      evidence: await q(`SELECT * FROM intel_evidence WHERE record_id = $1 ORDER BY id`),
      relationships: await q(`SELECT x.id, x.type, x.from_id, x.to_id, x.state, a.title AS from_title, b.title AS to_title FROM intel_relationships x JOIN intel_records a ON a.id = x.from_id JOIN intel_records b ON b.id = x.to_id WHERE x.from_id = $1 OR x.to_id = $1`),
      milestones: await q(`SELECT * FROM intel_milestones WHERE record_id = $1 ORDER BY due_on`), provisions: await q(`SELECT * FROM intel_provisions WHERE record_id = $1 ORDER BY sort`),
      targets: await q(`SELECT * FROM intel_targets WHERE record_id = $1`), implementation: await q(`SELECT * FROM intel_implementation WHERE record_id = $1 ORDER BY happened_on`),
      institutions: await q(`SELECT i.id, i.name, x.role FROM intel_record_institutions x JOIN intel_institutions i ON i.id = x.institution_id WHERE x.record_id = $1`),
      proposals: await q(`SELECT id, action, status, confidence, impact, review_reasons, reviewer, created_at, decided_at FROM intel_proposals WHERE target_id = $1 ORDER BY created_at DESC`),
      documents: await q(`SELECT DISTINCT d.id, d.url, d.title, d.state, d.grade FROM intel_documents d WHERE d.record_id = $1 OR d.id IN (SELECT document_id FROM intel_evidence WHERE record_id = $1)`),
      options: { kinds: KINDS, subtypes: SUBTYPES, statuses: Object.fromEntries(KINDS.map((k) => [k, statusesFor(k)])), editable: EDITABLE } });
  });
  // One version's full snapshot, so the panel can compare any two versions field by field.
  app.get('/records/:id/versions/:v', async (c) => {
    const v = (await db.query<any>(`SELECT version, snapshot, changes, reason, actor, verification, at FROM intel_record_versions WHERE record_id = $1 AND version = $2`, [c.req.param('id'), Number(c.req.param('v'))])).rows[0];
    return v ? c.json({ ...v, at: iso(v.at) }) : c.json({ error: 'not_found' }, 404);
  });
  const reasonSchema = z.object({ reason: z.string().trim().min(5).max(2000) });
  app.put('/records/:id', async (c) => {
    const b = reasonSchema.extend({ patch: z.record(z.string(), z.unknown()) }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid', message: 'A reason for the change is required' }, 400);
    try {
      const changes = await updateRecord(db, c.req.param('id'), b.data.patch, { actor: c.get('staff').name, reason: b.data.reason, editor: true, verification: 'human' });
      await audit(deps, c.get('staff'), 'edited an Intelligence Hub record', c.req.param('id'), { changes, reason: b.data.reason });
      return c.json({ ok: true, changes });
    } catch (e) { return errOut(c, e); }
  });
  app.post('/records', async (c) => {   // an editor creates a record directly; evidence is required
    const b = z.object({ fields: z.record(z.string(), z.unknown()), country: z.string().regex(/^([A-Z]{2}|EU|INT)$/).nullable(), evidence: z.array(z.object({ url: z.string().url(), field: z.string().max(40), quote: z.string().max(1200).optional(), grade: z.enum(['A', 'B', 'C', 'D', 'E']) })).min(1).max(20), publish: z.boolean().optional(), reason: z.string().max(2000).optional() }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid', message: 'Kind, subtype, title and at least one source are required' }, 400);
    const { rows } = await db.query<{ id: string }>(`INSERT INTO intel_proposals (target_type, action, country, kind, title, fields, evidence, confidence, review_reasons) VALUES ('record','create',$1,$2,$3,$4::jsonb,$5::jsonb,'medium','{Entered by an editor}') RETURNING id`,
      [b.data.country, String(b.data.fields.kind ?? ''), String(b.data.fields.title ?? ''), JSON.stringify(b.data.fields), JSON.stringify(b.data.evidence.map((e) => ({ ...e, quote_found: null })))]);
    try {
      const id = await applyProposal(db, rows[0]!.id, { actor: c.get('staff').name, publish: b.data.publish !== false, note: b.data.reason || 'Entered by an editor' });
      await audit(deps, c.get('staff'), 'created an Intelligence Hub record', String(b.data.fields.title ?? ''), { id });
      return c.json({ ok: true, id }, 201);
    } catch (e) { await db.query(`DELETE FROM intel_proposals WHERE id = $1`, [rows[0]!.id]); return errOut(c, e); }
  });
  app.post('/records/:id/state', async (c) => {
    const b = reasonSchema.extend({ state: z.enum(['published', 'verified', 'archived', 'rejected', 'awaiting_verification']) }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    try { await setRecordState(db, c.req.param('id'), b.data.state, c.get('staff').name, b.data.reason); } catch (e) { return errOut(c, e); }
    await audit(deps, c.get('staff'), `set an Intelligence Hub record to ${b.data.state}`, c.req.param('id'), { reason: b.data.reason });
    return c.json({ ok: true });
  });
  app.post('/records/:id/restore', async (c) => {
    const b = reasonSchema.extend({ version: z.number().int().min(1) }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    try { const changes = await restoreVersion(db, c.req.param('id'), b.data.version, c.get('staff').name, b.data.reason); await audit(deps, c.get('staff'), `restored version ${b.data.version} of an Intelligence Hub record`, c.req.param('id')); return c.json({ ok: true, changes }); } catch (e) { return errOut(c, e); }
  });
  app.post('/records/:id/merge', async (c) => {
    const b = reasonSchema.extend({ into: z.string().regex(uuid) }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    try { await mergeRecords(db, b.data.into, c.req.param('id'), c.get('staff').name, b.data.reason); } catch (e) { return errOut(c, e); }
    await audit(deps, c.get('staff'), 'merged duplicate Intelligence Hub records', b.data.into, { merged: c.req.param('id') });
    return c.json({ ok: true });
  });
  app.post('/records/:id/recheck', async (c) => { await enqueue(db, { type: 'recheck', record_id: c.req.param('id'), priority: 2, requested_by: c.get('staff').name }); return c.json({ ok: true }); });
  app.post('/records/:id/evidence', async (c) => {
    const b = z.object({ url: z.string().url().max(1000), field: z.string().max(40), quote: z.string().max(1200).optional(), grade: z.enum(['A', 'B', 'C', 'D', 'E']), source_title: z.string().max(300).optional(), publisher: z.string().max(200).optional(), page: z.number().int().optional(), section: z.string().max(100).optional() }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const doc = (await db.query<{ id: string; text: string | null; content_hash: string | null }>(`SELECT id, text, content_hash FROM intel_documents WHERE canonical_url = $1`, [canonical(b.data.url)])).rows[0];
    const found = b.data.quote && doc?.text ? quoteIn(b.data.quote, doc.text) : null;
    await db.query(`INSERT INTO intel_evidence (record_id, document_id, field, quote, url, source_title, publisher, grade, page, section, retrieved_at, doc_hash, quote_found, human_verified, verified_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,now(),$11,$12,true,$13)`,
      [c.req.param('id'), doc?.id ?? null, b.data.field, b.data.quote ?? null, b.data.url, b.data.source_title ?? null, b.data.publisher ?? null, b.data.grade, b.data.page ?? null, b.data.section ?? null, doc?.content_hash ?? null, found, c.get('staff').name]);
    await audit(deps, c.get('staff'), 'added a source to an Intelligence Hub record', c.req.param('id'), { url: b.data.url });
    return c.json({ ok: true, quote_found: found });
  });
  app.delete('/records/:id/evidence/:eid', async (c) => {
    const r = await db.query(`DELETE FROM intel_evidence WHERE id = $1 AND record_id = $2 RETURNING url`, [Number(c.req.param('eid')), c.req.param('id')]);
    if (!r.rows.length) return c.json({ error: 'not_found' }, 404);
    await audit(deps, c.get('staff'), 'removed a source from an Intelligence Hub record', c.req.param('id'), { url: (r.rows[0] as any).url });
    return c.json({ ok: true });
  });
  app.post('/records/:id/relationships', async (c) => {
    const b = z.object({ to_id: z.string().regex(uuid), type: z.enum(['amends', 'implements', 'replaces', 'supersedes', 'refers_to', 'implements_agreement', 'updates', 'consultation_for', 'enforces', 'interprets', 'related']), note: z.string().max(300).optional() }).strict().safeParse(await body(c));
    if (!b.success || b.data.to_id === c.req.param('id')) return c.json({ error: 'invalid' }, 400);
    await db.query(`INSERT INTO intel_relationships (from_id, to_id, type, note, state, created_by) VALUES ($1,$2,$3,$4,'published',$5) ON CONFLICT (from_id, to_id, type) DO UPDATE SET state = 'published'`, [c.req.param('id'), b.data.to_id, b.data.type, b.data.note ?? null, c.get('staff').name]);
    await audit(deps, c.get('staff'), 'linked two Intelligence Hub records', c.req.param('id'), b.data);
    return c.json({ ok: true });
  });
  app.delete('/relationships/:rid', async (c) => { await db.query(`DELETE FROM intel_relationships WHERE id = $1`, [Number(c.req.param('rid'))]); await audit(deps, c.get('staff'), 'removed a link between records', c.req.param('rid')); return c.json({ ok: true }); });

  // Milestones, implementation updates and strategy targets: small structured lists under a record.
  const sub = {
    milestones: { table: 'intel_milestones', schema: z.object({ kind: z.enum(['entry_into_force', 'applicability', 'compliance_deadline', 'implementation_deadline', 'consultation_close', 'review', 'vote', 'reporting', 'event', 'other']), title: z.string().min(3).max(300), due_on: z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/), status: z.enum(['scheduled', 'met', 'missed', 'delayed', 'cancelled']).optional(), note: z.string().max(1000).nullable().optional(), source_url: z.string().url().nullable().optional() }).strict() },
    implementation: { table: 'intel_implementation', schema: z.object({ kind: z.enum(['implementing_act', 'secondary_legislation', 'guidance', 'appointment', 'capacity', 'enforcement', 'sandbox', 'public_sector', 'compliance', 'delay', 'gap', 'other']), title: z.string().min(3).max(300), happened_on: z.string().regex(/^\d{4}(-\d{2}(-\d{2})?)?$/).nullable().optional(), summary: z.string().max(2000).nullable().optional(), source_url: z.string().url().nullable().optional(), related_record_id: z.string().regex(uuid).nullable().optional() }).strict() },
    targets: { table: 'intel_targets', schema: z.object({ target: z.string().min(3).max(500), indicator: z.string().max(300).nullable().optional(), deadline: z.string().max(10).nullable().optional(), status: z.enum(['not_started', 'in_progress', 'achieved', 'missed', 'unknown']).optional(), progress: z.string().max(1000).nullable().optional(), source_url: z.string().url().nullable().optional() }).strict() },
  } as const;
  for (const [name, def] of Object.entries(sub)) {
    app.post(`/records/:id/${name}`, async (c) => {
      const b = def.schema.safeParse(await body(c));
      if (!b.success) return c.json({ error: 'invalid', issues: b.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) }, 400);
      const rec = (await db.query<{ country: string | null; state: string }>('SELECT country, state FROM intel_records WHERE id = $1', [c.req.param('id')])).rows[0];
      if (!rec) return c.json({ error: 'not_found' }, 404);
      const d: Record<string, unknown> = { ...b.data, record_id: c.req.param('id') };
      if (name !== 'targets') { d.country = rec.country; d.state = rec.state === 'published' ? 'published' : 'verified'; d.created_by = c.get('staff').name; }
      const cols = Object.keys(d);
      await db.query(`INSERT INTO ${def.table} (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')})`, cols.map((k) => d[k]));
      await audit(deps, c.get('staff'), `added to ${name} of an Intelligence Hub record`, c.req.param('id'), b.data as any);
      return c.json({ ok: true }, 201);
    });
    app.put(`/${name}/:sid`, async (c) => {
      const b = (def.schema as any).partial().safeParse(await body(c));
      if (!b.success) return c.json({ error: 'invalid' }, 400);
      const cols = Object.keys(b.data);
      if (!cols.length) return c.json({ ok: true });
      const r = await db.query(`UPDATE ${def.table} SET ${cols.map((k, i) => `${k} = $${i + 2}`).join(', ')} WHERE id = $1 RETURNING id`, [Number(c.req.param('sid')), ...cols.map((k) => b.data[k])]);
      if (!r.rows.length) return c.json({ error: 'not_found' }, 404);
      await audit(deps, c.get('staff'), `edited ${name} of an Intelligence Hub record`, c.req.param('sid'), b.data);
      return c.json({ ok: true });
    });
    app.delete(`/${name}/:sid`, async (c) => { await db.query(`DELETE FROM ${def.table} WHERE id = $1`, [Number(c.req.param('sid'))]); await audit(deps, c.get('staff'), `removed from ${name}`, c.req.param('sid')); return c.json({ ok: true }); });
  }

  // ---------------------------------------------------------------- institutions, commitments, developments, findings
  app.get('/institutions', async (c) => {
    const q = c.req.query();
    const params: unknown[] = [];
    const w = ['i.deleted_at IS NULL'];
    if (q.country && /^([A-Z]{2}|EU|INT)$/.test(q.country)) { params.push(q.country); w.push(`i.country = $${params.length}`); }
    if (q.state) { params.push(q.state); w.push(`i.state = $${params.length}`); }
    const rows = (await db.query<any>(`SELECT i.id, i.name, i.original_name, i.type, i.country, c.name AS country_name, i.state, i.website, i.supervisory_powers, i.enforcement_powers, i.mandate, i.legal_basis, i.established_on::text AS established_on, i.last_verified_at FROM intel_institutions i LEFT JOIN countries c ON c.code = i.country WHERE ${w.join(' AND ')} ORDER BY c.name NULLS FIRST, i.name LIMIT 500`, params)).rows;
    return c.json({ items: rows, types: INSTITUTION_TYPES });
  });
  const instSchema = z.object({ country: z.string().regex(/^([A-Z]{2}|EU|INT)$/).nullable(), name: z.string().min(2).max(200), original_name: z.string().max(200).nullable().optional(), type: z.enum(Object.keys(INSTITUTION_TYPES) as [string, ...string[]]),
    mandate: z.string().max(3000).nullable().optional(), legal_basis: z.string().max(1000).nullable().optional(), responsibilities: z.string().max(3000).nullable().optional(), supervisory_powers: z.enum(['yes', 'no', 'unknown']).optional(), enforcement_powers: z.enum(['yes', 'no', 'unknown']).optional(),
    powers_note: z.string().max(1000).nullable().optional(), website: z.string().url().nullable().optional(), established_on: z.string().max(10).nullable().optional(), status: z.enum(['active', 'planned', 'abolished', 'unknown']).optional(), state: z.enum(['published', 'verified', 'archived', 'awaiting_verification']).optional() }).strict();
  app.post('/institutions', async (c) => {
    const b = instSchema.safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid', issues: b.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) }, 400);
    const d: Record<string, unknown> = { ...b.data, state: b.data.state ?? 'published', created_by: c.get('staff').name, verified_by: c.get('staff').name };
    const cols = Object.keys(d);
    const r = await db.query<{ id: string }>(`INSERT INTO intel_institutions (${cols.join(', ')}, last_verified_at, published_at) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')}, now(), CASE WHEN $${cols.indexOf('state') + 1} = 'published' THEN now() END) RETURNING id`, cols.map((k) => d[k]));
    await recordVersion(db, 'intel_institutions', r.rows[0]!.id, { by: c.get('staff').name, reason: 'Added in the admin panel', origin: 'admin.intel.institutions' });
    await audit(deps, c.get('staff'), 'added an Intelligence Hub institution', b.data.name);
    return c.json({ ok: true, id: r.rows[0]!.id }, 201);
  });
  app.put('/institutions/:id', async (c) => {
    const b = instSchema.partial().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const before = (await db.query<any>('SELECT * FROM intel_institutions WHERE id = $1', [c.req.param('id')])).rows[0];
    if (!before) return c.json({ error: 'not_found' }, 404);
    const cols = Object.keys(b.data);
    if (cols.length) await db.query(`UPDATE intel_institutions SET ${cols.map((k, i) => `${k} = $${i + 2}`).join(', ')}, updated_at = now(), last_verified_at = now(), verified_by = $${cols.length + 2},
      published_at = CASE WHEN state = 'published' THEN coalesce(published_at, now()) END WHERE id = $1`, [c.req.param('id'), ...cols.map((k) => (b.data as any)[k]), c.get('staff').name]);
    delete before.search;
    await recordVersion(db, 'intel_institutions', c.req.param('id'), { by: c.get('staff').name, reason: 'Edited in the admin panel', origin: 'admin.intel.institutions' });
    await audit(deps, c.get('staff'), 'edited an Intelligence Hub institution', before.name, { before: Object.fromEntries(cols.map((k) => [k, before[k]])), after: b.data });
    return c.json({ ok: true });
  });
  app.get('/commitments', async (c) => c.json({ items: (await db.query<any>(`SELECT m.*, c.name AS country_name FROM intel_commitments m JOIN countries c ON c.code = m.country ORDER BY m.framework, c.name`)).rows }));
  const comSchema = z.object({ country: z.string().regex(/^[A-Z]{2}$/), framework: z.string().min(2).max(200), role: z.enum(['signatory', 'party', 'member', 'participant', 'observer', 'endorsed', 'implementing']), agreement_id: z.string().regex(uuid).nullable().optional(),
    signed_on: z.string().max(10).nullable().optional(), ratified_on: z.string().max(10).nullable().optional(), status: z.enum(['signed', 'ratified', 'in_force', 'implementing', 'endorsed', 'withdrawn', 'unknown']).optional(), note: z.string().max(1000).nullable().optional(), source_url: z.string().url(), state: z.enum(['published', 'verified', 'archived']).optional() }).strict();
  app.post('/commitments', async (c) => {
    const b = comSchema.safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid', message: 'Country, framework, role and an official source are required' }, 400);
    const d = { ...b.data, state: b.data.state ?? 'published', created_by: c.get('staff').name };
    const cols = Object.keys(d);
    await db.query(`INSERT INTO intel_commitments (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')}) ON CONFLICT (country, framework, role) DO UPDATE SET ${cols.filter((k) => !['country', 'framework', 'role'].includes(k)).map((k) => `${k} = EXCLUDED.${k}`).join(', ')}`, cols.map((k) => (d as any)[k]));
    await audit(deps, c.get('staff'), 'recorded an international commitment', `${b.data.country} · ${b.data.framework}`);
    return c.json({ ok: true }, 201);
  });
  app.delete('/commitments/:id', async (c) => { await db.query(`DELETE FROM intel_commitments WHERE id = $1`, [Number(c.req.param('id'))]); await audit(deps, c.get('staff'), 'removed an international commitment', c.req.param('id')); return c.json({ ok: true }); });
  app.get('/developments', async (c) => {
    const st = c.req.query('state');
    const rows = (await db.query<any>(`SELECT d.*, c.name AS country_name FROM intel_developments d LEFT JOIN countries c ON c.code = d.country ${st ? 'WHERE d.state = $1' : ''} ORDER BY d.created_at DESC LIMIT 200`, st ? [st] : [])).rows;
    return c.json({ items: rows });
  });
  app.put('/developments/:id', async (c) => {
    const b = z.object({ headline: z.string().min(5).max(300).optional(), summary: z.string().max(1000).nullable().optional(), significance: z.number().int().min(1).max(3).optional(), event_on: z.string().max(10).nullable().optional(), category: z.string().max(40).optional(), state: z.enum(['published', 'verified', 'archived', 'rejected']).optional() }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const cols = Object.keys(b.data);
    if (cols.length) await db.query(`UPDATE intel_developments SET ${cols.map((k, i) => `${k} = $${i + 2}`).join(', ')}, verified_by = $${cols.length + 2}, published_at = CASE WHEN state = 'published' THEN coalesce(published_at, now()) END WHERE id = $1`, [c.req.param('id'), ...cols.map((k) => (b.data as any)[k]), c.get('staff').name]);
    await audit(deps, c.get('staff'), 'edited a development', c.req.param('id'), b.data);
    return c.json({ ok: true });
  });
  app.put('/findings/:country/:dimension', async (c) => {
    const b = z.object({ finding: z.enum(Object.keys(FINDINGS) as [string, ...string[]]).nullable(), note: z.string().max(1000).nullable().optional(), source_url: z.string().url().nullable().optional() }).strict().safeParse(await body(c));
    const { country, dimension } = c.req.param();
    if (!b.success || !(dimension in DIMENSIONS)) return c.json({ error: 'invalid' }, 400);
    if (b.data.finding === 'none_exists' && !b.data.source_url) return c.json({ error: 'invalid', message: '"No regulation exists" needs an official source' }, 400);
    if (!b.data.finding) await db.query(`DELETE FROM intel_findings WHERE country = $1 AND dimension = $2`, [country, dimension]);
    else await db.query(`INSERT INTO intel_findings (country, dimension, finding, note, source_url, decided_by) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (country, dimension) DO UPDATE SET finding = EXCLUDED.finding, note = EXCLUDED.note, source_url = EXCLUDED.source_url, decided_by = EXCLUDED.decided_by, decided_at = now()`,
      [country, dimension, b.data.finding, b.data.note ?? null, b.data.source_url ?? null, c.get('staff').name]);
    await audit(deps, c.get('staff'), 'recorded a research finding', `${country} · ${dimension}`, b.data);
    return c.json({ ok: true });
  });

  // ---------------------------------------------------------------- country coverage
  app.get('/countries', async (c) => {
    const cov = await coverage(db);
    const feats = new Map((await countryFeatures(db)).map((f) => [f.code, f]));
    const findings = (await db.query<any>(`SELECT country, dimension, finding FROM intel_findings`)).rows;
    return c.json({ items: cov.map((x) => ({ ...x, stage: feats.get(x.code)?.stage, findings: Object.fromEntries(findings.filter((f) => f.country === x.code).map((f) => [f.dimension, f.finding])) })), dimensions: DIMENSIONS, findings: FINDINGS });
  });
  app.put('/countries/:code', async (c) => {
    const b = z.object({ priority: z.number().int().min(1).max(3).optional(), research_note: z.string().max(3000).nullable().optional() }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    const r = await db.query(`UPDATE countries SET priority = coalesce($2, priority), research_note = CASE WHEN $4 THEN $3 ELSE research_note END WHERE code = $1 RETURNING name`, [c.req.param('code'), b.data.priority ?? null, b.data.research_note ?? null, 'research_note' in b.data]);
    if (!r.rows.length) return c.json({ error: 'not_found' }, 404);
    await audit(deps, c.get('staff'), 'changed country research settings', (r.rows[0] as any).name, b.data);
    return c.json({ ok: true });
  });

  // ---------------------------------------------------------------- AI processing configuration
  app.get('/ai', async (c) => {
    const setting = async (k: string) => (await db.query<{ value: any; updated_by: string; updated_at: string }>(`SELECT value, updated_by, updated_at FROM settings WHERE key = $1`, [k])).rows[0] ?? null;
    const usage = (await db.query<any>(`SELECT task, provider, model, count(*)::int AS calls, count(*) FILTER (WHERE NOT ok)::int AS failures, sum(input_tokens)::int AS input_tokens, sum(output_tokens)::int AS output_tokens, round(avg(ms))::int AS avg_ms
      FROM ai_runs WHERE at > now() - interval '30 days' AND task LIKE 'intel.%' GROUP BY 1, 2, 3 ORDER BY 1`)).rows;
    const daily = (await db.query<any>(`SELECT to_char(date_trunc('day', at), 'YYYY-MM-DD') AS day, count(*)::int AS calls, sum(input_tokens)::int AS input_tokens, sum(output_tokens)::int AS output_tokens FROM ai_runs WHERE at > now() - interval '30 days' AND task LIKE 'intel.%' GROUP BY 1 ORDER BY 1`)).rows;
    const prices = (await setting('intel.prices'))?.value ?? {};
    const cost = usage.reduce((a, u) => { const p = prices[u.model] ?? prices['*']; return p ? a + (u.input_tokens / 1e6) * p.input + (u.output_tokens / 1e6) * p.output : a; }, 0);
    return c.json({
      providers: deps.ai?.status() ?? { enabled: false, providers: [] }, embeddings: !!deps.ai?.embed,
      prompts: PROMPTS.map((n) => { const p = loadPrompt(n); return { name: n, version: p.version, text: p.text, file: `api/prompts/${n}.md` }; }),
      rules: { ...(await autoRules(db)), updated: await setting('intel.rules') }, limits: (await setting('intel.limits'))?.value ?? { extractionsPerDay: 300 },
      prices, usage, daily, estimatedCost30d: Object.keys(prices).length ? Math.round(cost * 100) / 100 : null,
      notes: ['Prompts are files under api/prompts/ and are version-controlled with the code; every output stores the prompt version (a hash of its text).', 'API keys live in environment variables (OPENAI_API_KEY, ANTHROPIC_API_KEY) and are never sent to the browser.', 'Model selection: OPENAI_MODEL, ANTHROPIC_MODEL, OPENAI_EMBED_MODEL and AI_PROVIDER_ORDER in the server environment.'],
    });
  });
  app.put('/ai/rules', async (c) => {
    if (!adminOnly(c)) return c.json({ error: 'not_allowed' }, 403);
    const b = z.object({ autoPublish: z.boolean(), minConfidence: z.enum(['high', 'medium']), grades: z.array(z.enum(['A', 'B', 'C', 'D'])).min(1).max(4) }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    await db.query(`INSERT INTO settings (key, value, updated_by, updated_at) VALUES ('intel.rules', $1::jsonb, $2, now()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`, [JSON.stringify(b.data), c.get('staff').name]);
    await audit(deps, c.get('staff'), b.data.autoPublish ? 'switched ON automatic publication rules (Intelligence Hub)' : 'switched off automatic publication (Intelligence Hub)', null, b.data);
    return c.json({ ok: true });
  });
  for (const key of ['limits', 'prices'] as const) {
    app.put(`/ai/${key}`, async (c) => {
      if (!adminOnly(c)) return c.json({ error: 'not_allowed' }, 403);
      const schema = key === 'limits' ? z.object({ extractionsPerDay: z.number().int().min(0).max(20000) }).strict() : z.record(z.string().max(80), z.object({ input: z.number().min(0), output: z.number().min(0) }).strict());
      const b = schema.safeParse(await body(c));
      if (!b.success) return c.json({ error: 'invalid' }, 400);
      await db.query(`INSERT INTO settings (key, value, updated_by, updated_at) VALUES ($1, $2::jsonb, $3, now()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`, [`intel.${key}`, JSON.stringify(b.data), c.get('staff').name]);
      await audit(deps, c.get('staff'), `changed Intelligence Hub AI ${key}`, null, b.data as any);
      return c.json({ ok: true });
    });
  }

  // ---------------------------------------------------------------- analytics and system performance
  app.get('/analytics', async (c) => {
    const one = async (sql: string) => (await db.query<any>(sql)).rows[0];
    const crawl = await one(`SELECT count(*)::int AS n, count(*) FILTER (WHERE ok)::int AS ok FROM intel_source_events WHERE at > now() - interval '30 days'`);
    const proc = await one(`SELECT count(*) FILTER (WHERE status = 'succeeded')::int AS ok, count(*) FILTER (WHERE status = 'failed')::int AS failed FROM intel_jobs WHERE type = 'process_document' AND created_at > now() - interval '30 days'`);
    const docs = await one(`SELECT count(*)::int AS n, count(*) FILTER (WHERE state = 'duplicate')::int AS duplicates, count(*) FILTER (WHERE state = 'irrelevant')::int AS irrelevant FROM intel_documents`);
    const turnaround = await one(`SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM decided_at - created_at) / 3600) AS median_hours, count(*)::int AS decided,
      count(*) FILTER (WHERE status = 'approved')::int AS approved, count(*) FILTER (WHERE status = 'rejected')::int AS rejected, count(*) FILTER (WHERE auto)::int AS automatic FROM intel_proposals WHERE decided_at > now() - interval '30 days'`);
    const weekly = (await db.query<any>(`SELECT to_char(date_trunc('week', published_at), 'YYYY-MM-DD') AS week, count(*)::int AS n FROM intel_records WHERE published_at > now() - interval '26 weeks' GROUP BY 1 ORDER BY 1`)).rows;
    const reliability = (await db.query<any>(`SELECT s.id, s.name, count(e.id)::int AS crawls, count(e.id) FILTER (WHERE e.ok)::int AS ok FROM news_sources s JOIN intel_source_events e ON e.source_id = s.id AND e.at > now() - interval '30 days' GROUP BY s.id ORDER BY (count(e.id) FILTER (WHERE e.ok))::float / count(e.id) LIMIT 15`)).rows;
    const languages = (await db.query<any>(`SELECT coalesce(language, 'unknown') AS language, count(*)::int AS documents, count(*) FILTER (WHERE record_id IS NOT NULL)::int AS used FROM intel_documents GROUP BY 1 ORDER BY 2 DESC`)).rows;
    const cov = await coverage(db);
    const views = await db.query<any>(`SELECT count(*)::int AS views FROM page_views WHERE path LIKE '/intelligence-hub%' AND at > now() - interval '30 days'`).then((r) => r.rows[0]).catch(() => ({ views: null }));
    const ai = await one(`SELECT count(*)::int AS calls, sum(input_tokens)::int AS input_tokens, sum(output_tokens)::int AS output_tokens, count(*) FILTER (WHERE NOT ok)::int AS failures FROM ai_runs WHERE task LIKE 'intel.%' AND at > now() - interval '30 days'`);
    return c.json({
      crawlSuccessRate: crawl.n ? Math.round((crawl.ok / crawl.n) * 100) : null, crawls30d: crawl.n,
      processingSuccessRate: proc.ok + proc.failed ? Math.round((proc.ok / (proc.ok + proc.failed)) * 100) : null, processed30d: proc.ok, processingFailures30d: proc.failed,
      duplicateRate: docs.n ? Math.round((docs.duplicates / docs.n) * 100) : null, irrelevantRate: docs.n ? Math.round((docs.irrelevant / docs.n) * 100) : null, documents: docs.n,
      verification: { medianHours: turnaround.median_hours != null ? Math.round(turnaround.median_hours * 10) / 10 : null, decided: turnaround.decided, approved: turnaround.approved, rejected: turnaround.rejected, automatic: turnaround.automatic },
      publicationsPerWeek: weekly, sourceReliability: reliability, languages, ai,
      coverage: { distribution: [0, 25, 50, 75].map((lo) => ({ from: lo, to: lo + 25, countries: cov.filter((x) => x.score >= lo && x.score < lo + 25 + (lo === 75 ? 1 : 0)).length })), withVerified: cov.filter((x) => x.verified > 0).length, total: cov.length },
      engagement: { pageViews30d: views?.views ?? null }, searchPerformance: null,
      notes: ['Search queries are not logged (privacy), so search performance is not measured.', 'Page views come from the cookieless audience counter (paths under /intelligence-hub).'],
    });
  });

  // ---------------------------------------------------------------- AI briefings
  app.get('/briefings', async (c) => c.json({ items: (await db.query<any>(`SELECT b.id, b.scope, b.country, c.name AS country_name, b.title, b.status, b.data_cutoff, b.checks, b.created_by, b.approved_by, b.created_at, b.published_at FROM intel_briefings b LEFT JOIN countries c ON c.code = b.country ORDER BY b.created_at DESC LIMIT 100`)).rows }));
  app.get('/briefings/:id', async (c) => { const b = (await db.query<any>(`SELECT * FROM intel_briefings WHERE id = $1`, [c.req.param('id')])).rows[0]; return b ? c.json({ briefing: b }) : c.json({ error: 'not_found' }, 404); });
  app.post('/briefings', async (c) => {
    const b = z.object({ country: z.string().regex(/^([A-Z]{2}|EU|INT)$/).nullable() }).strict().safeParse(await body(c));
    if (!b.success) return c.json({ error: 'invalid' }, 400);
    await enqueue(db, { type: 'briefing', country: b.data.country, priority: 2, requested_by: c.get('staff').name });
    await audit(deps, c.get('staff'), 'requested an AI briefing', b.data.country ?? 'global');
    return c.json({ ok: true, queued: true });
  });
  for (const [action, status] of [['publish', 'published'], ['reject', 'rejected']] as const) {
    app.post(`/briefings/:id/${action}`, async (c) => {
      const br = (await db.query<any>(`SELECT * FROM intel_briefings WHERE id = $1 AND status = 'draft'`, [c.req.param('id')])).rows[0];
      if (!br) return c.json({ error: 'not_found' }, 404);
      if (status === 'published') await db.query(`UPDATE intel_briefings SET status = 'superseded' WHERE scope = $1 AND coalesce(country,'') = coalesce($2,'') AND status = 'published'`, [br.scope, br.country]);
      await db.query(`UPDATE intel_briefings SET status = $2, approved_by = $3, published_at = CASE WHEN $2 = 'published' THEN now() END WHERE id = $1`, [br.id, status, c.get('staff').name]);
      await audit(deps, c.get('staff'), `${action === 'publish' ? 'published' : 'rejected'} an AI briefing`, br.title);
      return c.json({ ok: true });
    });
  }

  // ---------------------------------------------------------------- audit trail (hub actions)
  app.get('/audit', async (c) => {
    const t = c.req.query('target');
    const rows = (await db.query<any>(`SELECT actor_name AS actor, action, target, detail, at FROM admin_audit WHERE (action ILIKE '%intelligence hub%' OR action ILIKE '%source%' OR action ILIKE '%briefing%' OR action ILIKE '%commitment%' OR action ILIKE '%finding%' OR action ILIKE '%record%' OR action ILIKE '%proposal%' OR action ILIKE '%institution%' OR action ILIKE '%document%' OR action ILIKE '%crawler%')
      ${t ? 'AND target = $1' : ''} ORDER BY at DESC LIMIT 300`, t ? [t] : [])).rows;
    return c.json({ items: rows.map((r) => ({ ...r, at: iso(r.at) })) });
  });

  app.get('/meta', (c) => c.json({ kinds: KINDS, subtypes: SUBTYPES, statuses: Object.fromEntries(KINDS.map((k) => [k, statusesFor(k as Kind)])), institutionTypes: INSTITUTION_TYPES, findings: FINDINGS, dimensions: DIMENSIONS, methods: CRAWL_METHODS, grades: GRADES, editable: EDITABLE }));

  return app;
}
