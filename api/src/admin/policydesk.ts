// Policy desk — review what the crawler proposes for the country database. Mounted at /admin/api/policy (admin, editor).
// Approving applies a proposal to the Hub database (and, if it has a summary, publishes it). A proposal backed only by
// non-official sources cannot be approved until the reviewer gives the official source's address.
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { runPolicyPipeline } from '../policy/pipeline.js';
import { COUNTRY_BY_CODE } from '../countries.js';

const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());
const url = z.string().trim().max(600).refine((u) => { try { return ['https:', 'http:'].includes(new URL(u).protocol); } catch { return false; } }, 'a web address');

export function policyDesk(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();

  app.get('/proposals', async (c) => {
    const q = c.req.query();
    const status = ['pending', 'approved', 'rejected'].includes(q.status ?? '') ? q.status! : 'pending';
    const params: unknown[] = [status];
    let w = 'p.status = $1';
    if (q.country) { params.push(q.country.toUpperCase()); w += ` AND p.country = $${params.length}`; }
    if (q.official === '1') w += ' AND NOT p.needs_official_source';
    const { rows } = await db.query<any>(`SELECT p.*, c.name AS country_name, c.region, d.title AS current_title, d.stage AS current_stage, d.summary AS current_summary
      FROM policy_proposals p JOIN countries c ON c.code = p.country LEFT JOIN hub_documents d ON d.id = p.document_id
      WHERE ${w} ORDER BY p.needs_official_source, p.created_at DESC LIMIT 100`, params);
    const counts = Object.fromEntries((await db.query<{ status: string; n: number }>('SELECT status, count(*)::int AS n FROM policy_proposals GROUP BY status')).rows.map((r) => [r.status, r.n]));
    return c.json({ items: rows.map((r) => ({ ...r, created_at: iso(r.created_at), decided_at: iso(r.decided_at) })), counts });
  });

  const fieldsSchema = z.object({
    title: z.string().trim().min(3).max(300), original_title: z.string().trim().max(300).nullable(), doc_type: z.string().max(40), stage: z.string().max(40),
    binding: z.boolean().nullable(), topics: z.array(z.string().max(40)).max(10), authority: z.string().trim().max(200).nullable(),
    introduced_on: z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/).nullable(), adopted_on: z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/).nullable(),
    effective_on: z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/).nullable(), next_milestone: z.string().trim().max(200).nullable(),
    next_milestone_on: z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/).nullable(), summary: z.string().trim().max(900),
  }).partial();

  app.post('/proposals/:id/approve', async (c) => {
    const body = z.object({ fields: fieldsSchema.optional(), official_url: url.optional(), publish: z.boolean().default(true), note: z.string().trim().max(300).optional() }).strict().safeParse((await readJson(c)) ?? {});
    if (!body.success) return c.json({ error: 'invalid', fields: body.error.issues.map((i) => i.path.join('.')) }, 400);
    const p = (await db.query<any>(`SELECT * FROM policy_proposals WHERE id = $1 AND status = 'pending'`, [c.req.param('id')])).rows[0];
    if (!p) return c.json({ error: 'not_found' }, 404);
    if (p.needs_official_source && !body.data.official_url) return c.json({ error: 'official_source_required' }, 400);
    const s = c.get('staff');
    const f = { ...p.fields, ...(body.data.fields ?? {}) } as Record<string, any>;
    const ev = (p.evidence as any[]).filter((e) => e.verified);
    const sources = [...new Map(ev.map((e) => [e.url, { url: e.url, publisher: e.publisher, official: e.official }])).values()];
    if (body.data.official_url) sources.unshift({ url: body.data.official_url, publisher: 'Official source (added by reviewer)', official: true });
    const officialUrl = body.data.official_url ?? sources.find((x) => x.official)?.url ?? sources[0]?.url;
    let docId = p.document_id as string | null;
    if (p.action === 'new') {
      if (!f.title || !f.doc_type || !f.stage) return c.json({ error: 'incomplete', missing: ['Title, type and stage'] }, 400);
      const docDate = f.adopted_on ?? f.effective_on ?? f.introduced_on ?? new Date().toISOString().slice(0, 7);
      docId = (await db.query<{ id: string }>(`INSERT INTO hub_documents (title, original_title, jurisdiction, country, sector, doc_type, stage, doc_date, summary, source_url, frameworks, tags, topics, binding, authority,
          introduced_on, adopted_on, effective_on, next_milestone, next_milestone_on, sources, confidence, last_verified_at, published, created_by, updated_by)
        VALUES ($1,$2,$3,$3,'Cross-sector',$4,$5,$6,$7,$8,'{}','{}',$9,$10,$11,$12,$13,$14,$15,$16,$17::jsonb,$18,now(),$19,$20,$20) RETURNING id`,
        [f.title, f.original_title ?? null, p.country, f.doc_type, f.stage, docDate, f.summary ?? '', officialUrl, f.topics ?? [], f.binding ?? null, f.authority ?? null,
          f.introduced_on ?? null, f.adopted_on ?? null, f.effective_on ?? null, f.next_milestone ?? null, f.next_milestone_on ?? null, JSON.stringify(sources), p.confidence,
          body.data.publish && !!f.summary, s.name])).rows[0]!.id;
      await db.query(`INSERT INTO hub_document_events (document_id, actor, action, to_stage, note) VALUES ($1,$2,'created',$3,$4)`, [docId, s.name, f.stage, body.data.note ?? 'Approved from a crawler proposal']);
    } else {
      const cur = (await db.query<any>('SELECT * FROM hub_documents WHERE id = $1', [docId])).rows[0];
      if (!cur) return c.json({ error: 'not_found' }, 404);
      const cols = Object.keys(f).filter((k) => ['title', 'original_title', 'doc_type', 'stage', 'binding', 'topics', 'authority', 'introduced_on', 'adopted_on', 'effective_on', 'next_milestone', 'next_milestone_on', 'summary'].includes(k));
      const merged = [...(cur.sources ?? [])]; for (const x of sources) if (!merged.some((m: any) => m.url === x.url)) merged.push(x);
      await db.query(`UPDATE hub_documents SET ${[...cols.map((k, i) => `${k} = $${i + 2}`), `sources = $${cols.length + 2}::jsonb`, `last_verified_at = now()`, `updated_by = $${cols.length + 3}`, 'updated_at = now()'].join(', ')} WHERE id = $1`,
        [docId, ...cols.map((k) => f[k]), JSON.stringify(merged), s.name]);
      await db.query(`INSERT INTO hub_document_events (document_id, actor, action, from_stage, to_stage, note) VALUES ($1,$2,$3,$4,$5,$6)`,
        [docId, s.name, f.stage && f.stage !== cur.stage ? 'stage' : 'edited', f.stage && f.stage !== cur.stage ? cur.stage : null, f.stage && f.stage !== cur.stage ? f.stage : null, p.change_note ?? body.data.note ?? 'Updated from a crawler proposal']);
    }
    await db.query(`UPDATE policy_proposals SET status = 'approved', reviewer = $2, decided_at = now(), document_id = $3 WHERE id = $1`, [p.id, s.name, docId]);
    await audit(deps, s, p.action === 'new' ? 'added an instrument to the country database' : 'updated an instrument in the country database', `${p.country} · ${(f.title ?? '').slice(0, 100)}`);
    return c.json({ ok: true, documentId: docId });
  });

  app.post('/proposals/:id/reject', async (c) => {
    const body = z.object({ reason: z.string().trim().min(2).max(300) }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'reason_required' }, 400);
    const { rows } = await db.query<{ country: string }>(`UPDATE policy_proposals SET status = 'rejected', reviewer = $2, reason = $3, decided_at = now() WHERE id = $1 AND status = 'pending' RETURNING country`, [c.req.param('id'), c.get('staff').name, body.data.reason]);
    if (!rows[0]) return c.json({ error: 'not_found' }, 404);
    await audit(deps, c.get('staff'), 'rejected a policy proposal', rows[0].country, { reason: body.data.reason });
    return c.json({ ok: true });
  });

  /** Coverage of the database: every country, with what we hold and what is waiting. */
  app.get('/countries', async (c) => {
    const { rows } = await db.query<any>(`SELECT c.code, c.name, c.region, c.subregion, c.kind,
        count(d.id)::int AS instruments, count(d.id) FILTER (WHERE d.published)::int AS published,
        count(d.id) FILTER (WHERE d.stage = 'In force' AND d.published)::int AS in_force,
        max(d.updated_at) AS last_update,
        (SELECT count(*)::int FROM policy_proposals p WHERE p.country = c.code AND p.status = 'pending') AS pending,
        (SELECT count(*)::int FROM news_sources s WHERE s.country = c.code AND s.active) AS sources
      FROM countries c LEFT JOIN hub_documents d ON d.country = c.code GROUP BY c.code ORDER BY c.region, c.name`);
    return c.json({ items: rows.map((r) => ({ ...r, last_update: iso(r.last_update) })) });
  });

  app.get('/countries/:code', async (c) => {
    const code = c.req.param('code').toUpperCase();
    const country = (await db.query<any>('SELECT * FROM countries WHERE code = $1', [code])).rows[0];
    if (!country) return c.json({ error: 'not_found' }, 404);
    const docs = (await db.query<any>(`SELECT id, title, doc_type, stage, doc_date, published, summary, binding, topics, authority, introduced_on, adopted_on, effective_on, next_milestone, next_milestone_on, source_url, sources, confidence, last_verified_at, updated_at
      FROM hub_documents WHERE country = $1 ORDER BY doc_date DESC`, [code])).rows;
    const sources = (await db.query<any>(`SELECT id, name, category, kind, active, last_status, last_fetched_at FROM news_sources WHERE country = $1 ORDER BY tier, name`, [code])).rows;
    return c.json({ country, documents: docs.map((d) => ({ ...d, last_verified_at: iso(d.last_verified_at), updated_at: iso(d.updated_at) })), sources: sources.map((s) => ({ ...s, last_fetched_at: iso(s.last_fetched_at) })) });
  });

  /** Intelligence Hub at a glance: coverage, what waits, and the policy sources the daily country pass reads. */
  app.get('/overview', async (c) => {
    const one = async (sql: string) => (await db.query<any>(sql)).rows[0];
    const coverage = await one(`SELECT (SELECT count(*)::int FROM countries) AS countries,
        (SELECT count(DISTINCT country)::int FROM hub_documents WHERE published) AS covered,
        (SELECT count(*)::int FROM hub_documents WHERE published) AS instruments,
        (SELECT count(*)::int FROM hub_documents WHERE published AND stage = 'In force') AS in_force,
        (SELECT count(*)::int FROM hub_documents WHERE published AND binding) AS binding,
        (SELECT count(*)::int FROM policy_proposals WHERE status = 'pending') AS waiting,
        (SELECT count(*)::int FROM policy_proposals WHERE status = 'pending' AND needs_official_source) AS waiting_official,
        (SELECT count(*)::int FROM news_items WHERE review = 'new') AS crawler_finds`);
    const byRegion = (await db.query<any>(`SELECT c.region, count(DISTINCT c.code)::int AS countries, count(DISTINCT d.country)::int AS covered, count(d.id)::int AS instruments
      FROM countries c LEFT JOIN hub_documents d ON d.country = c.code AND d.published GROUP BY c.region ORDER BY c.region`)).rows;
    const byStage = (await db.query<any>(`SELECT stage AS k, count(*)::int AS n FROM hub_documents WHERE published GROUP BY 1 ORDER BY 2 DESC`)).rows;
    const recent = (await db.query<any>(`SELECT e.at, e.actor, e.action, e.to_stage, d.title, d.country, d.id FROM hub_document_events e JOIN hub_documents d ON d.id = e.document_id ORDER BY e.at DESC LIMIT 12`)).rows
      .map((r) => ({ ...r, at: iso(r.at) }));
    const sources = (await db.query<any>(`SELECT s.id, s.name, s.homepage, s.newsroom_url, s.category, s.region, s.country, s.tier, s.active, s.last_fetched_at, s.last_error,
        (SELECT count(*)::int FROM news_items i WHERE i.source_id = s.id AND i.fetched_at > now() - interval '7 days') AS items_7d
      FROM news_sources s WHERE s.purpose IN ('policy','both') AND s.id NOT LIKE 'policy-search-%' ORDER BY s.region NULLS LAST, s.tier, s.name`)).rows
      .map((s) => ({ ...s, last_fetched_at: iso(s.last_fetched_at), health: !s.active ? 'off' : !s.last_fetched_at ? 'unverified' : s.last_error ? 'failing' : 'ok' }));
    const searches = await one(`SELECT count(*)::int AS n, count(*) FILTER (WHERE last_fetched_at IS NOT NULL AND last_error IS NULL)::int AS ok, max(last_fetched_at) AS last FROM news_sources WHERE id LIKE 'policy-search-%'`);
    const lastRun = (await db.query<any>(`SELECT started_at, finished_at, ok, stats FROM job_runs WHERE job = 'policy' ORDER BY started_at DESC LIMIT 1`)).rows[0] ?? null;
    return c.json({ coverage, byRegion, byStage, recent, sources, searches: { ...searches, last: iso(searches.last) },
      lastRun: lastRun && { ...lastRun, started_at: iso(lastRun.started_at), finished_at: iso(lastRun.finished_at) } });
  });

  app.post('/run', async (c) => {
    const body = z.object({ country: z.string().regex(/^([A-Z]{2}|EU|INT)$/) }).strict().safeParse(await readJson(c));
    if (!body.success || !COUNTRY_BY_CODE.has(body.data.country)) return c.json({ error: 'invalid' }, 400);
    const r = await runPolicyPipeline(db, deps.ai ?? null, deps.newsFetcher ?? fetch, { countries: [body.data.country] });
    await audit(deps, c.get('staff'), 'checked a country for policy updates now', body.data.country, r);
    return c.json(r);
  });

  return app;
}
