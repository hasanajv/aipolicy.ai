// Intelligence Hub → review queue and library. Mounted at /admin/api/hub (roles: admin, editor).
//
// Follows the Hub method on the website: Ingest → Annotate → Map → Alert.
//   Ingest   the crawler collects items from official feeds, the GDELT world news index and the Federal Register
//   Annotate an editor turns a relevant item into a Hub document with a plain-language summary
//   Map      the document is tagged with the frameworks it relates to (EU AI Act, ISO/IEC 42001, NIST AI RMF, …)
//   Alert    published documents are served by GET /v1/hub/* (subscriber alerts are still in build)
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { DOC_TYPES, STAGES } from '../routes/hub.js';
import { runIngest, loadSources } from '../news/ingest.js';

export const FRAMEWORKS = ['EU AI Act', 'GDPR', 'ISO/IEC 42001', 'NIST AI RMF', 'OECD AI Principles', 'Council of Europe AI Convention', 'UNESCO Recommendation'];
const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());
const like = (q: string) => `%${q.replace(/[%_\\]/g, (m) => '\\' + m)}%`;
const PAGE = 25;

const docSchema = z.object({
  title: z.string().trim().min(3).max(300),
  jurisdiction: z.string().trim().regex(/^[A-Z]{2,3}(-[A-Z0-9]{1,4})?$/, 'like EU, US or US-IL'),
  sector: z.string().trim().min(2).max(80),
  doc_type: z.enum(DOC_TYPES),
  stage: z.enum(STAGES),
  doc_date: z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/, 'YYYY-MM or YYYY-MM-DD'),
  summary: z.string().trim().max(4000),
  source_url: z.string().trim().max(600).refine((u) => { try { return ['https:', 'http:'].includes(new URL(u).protocol); } catch { return false; } }, 'a web address'),
  frameworks: z.array(z.string().trim().max(60)).max(12),
  tags: z.array(z.string().trim().min(1).max(40)).max(20),
}).strict();

export function hubAdmin(deps: Deps) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const event = (id: string, actor: string, action: string, from?: string | null, to?: string | null, note?: string | null) =>
    db.query('INSERT INTO hub_document_events (document_id, actor, action, from_stage, to_stage, note) VALUES ($1,$2,$3,$4,$5,$6)', [id, actor, action, from ?? null, to ?? null, note ?? null]);

  // ---- review queue: everything the crawler found
  app.get('/found', async (c) => {
    const q = c.req.query();
    const review = ['new', 'added', 'dismissed'].includes(q.review ?? '') ? q.review! : 'new';
    const where = ['n.review = $1'], params: unknown[] = [review];
    if (q.q) { params.push(like(q.q.trim().slice(0, 100))); where.push(`n.title ILIKE $${params.length}`); }
    if (q.jurisdiction) { params.push(q.jurisdiction); where.push(`$${params.length} = ANY(n.jurisdictions)`); }
    if (q.kind) { params.push(q.kind); where.push(`s.kind = $${params.length}`); }
    const w = 'WHERE ' + where.join(' AND ');
    const p = Math.max(1, Number(q.page) || 1);
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM news_items n JOIN news_sources s ON s.id = n.source_id ${w}`, params)).rows[0]!.n;
    const { rows } = await db.query(`SELECT n.id, n.title, n.url, n.summary, n.published_at, n.jurisdictions, n.topics, n.review, n.reviewed_by, n.hub_document_id,
        s.name AS source, s.kind FROM news_items n JOIN news_sources s ON s.id = n.source_id ${w}
      ORDER BY n.published_at DESC, n.id DESC LIMIT ${PAGE} OFFSET ${(p - 1) * PAGE}`, params);
    const counts = (await db.query<{ review: string; n: number }>('SELECT review, count(*)::int AS n FROM news_items GROUP BY review')).rows;
    return c.json({ items: rows.map((r: any) => ({ ...r, published_at: iso(r.published_at) })), total, page: p, pageSize: PAGE, counts: Object.fromEntries(counts.map((r) => [r.review, r.n])) });
  });

  app.post('/found/:id/:action{dismiss|restore}', async (c) => {
    const to = c.req.param('action') === 'dismiss' ? 'dismissed' : 'new';
    const { rows } = await db.query<{ title: string }>('UPDATE news_items SET review = $2, reviewed_by = $3 WHERE id = $1 AND review <> \'added\' RETURNING title', [c.req.param('id'), to, c.get('staff').name]);
    if (!rows[0]) return c.json({ error: 'not_found' }, 404);
    return c.json({ ok: true });
  });

  /** Run every switched-on source now (the same job the schedule runs every 30–60 minutes). */
  app.post('/crawl', async (c) => {
    let sources: ReturnType<typeof loadSources> = [];
    try { sources = loadSources(); } catch { sources = []; }
    const result = await runIngest(db, sources, deps.newsFetcher);
    const added = Object.values(result).reduce((a, b) => a + b, 0);
    await audit(deps, c.get('staff'), 'ran the policy crawler now', null, { sources: Object.keys(result).length, added });
    return c.json({ sources: Object.keys(result).length, added, perSource: result });
  });

  // ---- library
  app.get('/documents', async (c) => {
    const q = c.req.query();
    const where: string[] = [], params: unknown[] = [];
    if (q.q) { params.push(like(q.q.trim().slice(0, 100))); where.push(`(title ILIKE $${params.length} OR summary ILIKE $${params.length})`); }
    if (q.jurisdiction) { params.push(q.jurisdiction); where.push(`split_part(jurisdiction, '-', 1) = $${params.length}`); }
    if (q.type) { params.push(q.type); where.push(`doc_type = $${params.length}`); }
    if (q.stage) { params.push(q.stage); where.push(`stage = $${params.length}`); }
    if (q.published === '1') where.push('published'); else if (q.published === '0') where.push('NOT published');
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const p = Math.max(1, Number(q.page) || 1);
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM hub_documents ${w}`, params)).rows[0]!.n;
    const { rows } = await db.query(`SELECT id, title, jurisdiction, sector, doc_type, stage, doc_date, published, frameworks, updated_at, updated_by, created_by,
        (summary = '') AS needs_summary FROM hub_documents ${w} ORDER BY updated_at DESC LIMIT ${PAGE} OFFSET ${(p - 1) * PAGE}`, params);
    const stats = (await db.query<{ total: number; published: number; drafts: number; no_summary: number }>(`SELECT count(*)::int AS total,
        count(*) FILTER (WHERE published)::int AS published, count(*) FILTER (WHERE NOT published)::int AS drafts,
        count(*) FILTER (WHERE summary = '')::int AS no_summary FROM hub_documents`)).rows[0];
    return c.json({ items: rows.map((r: any) => ({ ...r, updated_at: iso(r.updated_at) })), total, page: p, pageSize: PAGE, stats, types: DOC_TYPES, stages: STAGES, frameworks: FRAMEWORKS });
  });

  app.post('/documents', async (c) => {
    const { fromItem: from, ...rest } = ((await readJson(c)) ?? {}) as Record<string, unknown>;
    const fromItem = typeof from === 'string' && /^[0-9a-f]{32}$/.test(from) ? from : null;
    const body = docSchema.safeParse(rest);
    if (!body.success) return c.json({ error: 'invalid', fields: body.error.issues.map((i) => i.path.join('.')) }, 400);
    const d = body.data, s = c.get('staff');
    const { rows } = await db.query<{ id: string }>(`INSERT INTO hub_documents (title, jurisdiction, country, sector, doc_type, stage, doc_date, summary, source_url, frameworks, tags, created_by, updated_by)
      VALUES ($1,$2,split_part($2, '-', 1),$3,$4,$5,$6,$7,$8,$9,$10,$11,$11) RETURNING id`, [d.title, d.jurisdiction, d.sector, d.doc_type, d.stage, d.doc_date, d.summary, d.source_url, d.frameworks, d.tags, s.name]);
    const id = rows[0]!.id;
    await event(id, s.name, 'created', null, d.stage, fromItem ? 'from the crawler queue' : null);
    if (fromItem) await db.query(`UPDATE news_items SET review = 'added', reviewed_by = $2, hub_document_id = $3 WHERE id = $1`, [fromItem, s.name, id]);
    await audit(deps, s, 'added a Hub document', d.title.slice(0, 120));
    return c.json({ id }, 201);
  });

  const loadDoc = async (id: string) => (/^[0-9a-f-]{36}$/i.test(id) ? (await db.query<any>('SELECT * FROM hub_documents WHERE id = $1', [id])).rows[0] ?? null : null);

  app.get('/documents/:id', async (c) => {
    const d = await loadDoc(c.req.param('id'));
    if (!d) return c.json({ error: 'not_found' }, 404);
    const events = (await db.query<any>('SELECT actor, action, from_stage, to_stage, note, at FROM hub_document_events WHERE document_id = $1 ORDER BY at DESC, id DESC', [d.id])).rows;
    const items = (await db.query<any>('SELECT n.id, n.title, n.url, n.published_at, s.name AS source FROM news_items n JOIN news_sources s ON s.id = n.source_id WHERE n.hub_document_id = $1 ORDER BY n.published_at DESC', [d.id])).rows;
    return c.json({ ...d, created_at: iso(d.created_at), updated_at: iso(d.updated_at), events: events.map((e) => ({ ...e, at: iso(e.at) })), items: items.map((i) => ({ ...i, published_at: iso(i.published_at) })) });
  });

  app.put('/documents/:id', async (c) => {
    const d = await loadDoc(c.req.param('id'));
    if (!d) return c.json({ error: 'not_found' }, 404);
    const body = docSchema.partial().extend({ note: z.string().trim().max(1000).optional() }).safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid', fields: body.error.issues.map((i) => i.path.join('.')) }, 400);
    const { note, ...patch } = body.data;
    const cols = Object.keys(patch) as (keyof typeof patch)[];
    const s = c.get('staff');
    if (cols.length) {
      await db.query(`UPDATE hub_documents SET ${cols.map((k, i) => `${k} = $${i + 2}`).join(', ')}, country = split_part(jurisdiction, '-', 1), updated_by = $${cols.length + 2}, updated_at = now() WHERE id = $1`,
        [d.id, ...cols.map((k) => patch[k]), s.name]);
    }
    if (patch.stage && patch.stage !== d.stage) await event(d.id, s.name, 'stage', d.stage, patch.stage, note);
    else if (cols.length) await event(d.id, s.name, 'edited', null, null, note);
    await audit(deps, s, patch.stage && patch.stage !== d.stage ? `moved a Hub document to ${patch.stage}` : 'edited a Hub document', d.title.slice(0, 120));
    return c.json({ ok: true });
  });

  app.post('/documents/:id/publish', async (c) => {
    const body = z.object({ published: z.boolean() }).strict().safeParse(await readJson(c));
    const d = await loadDoc(c.req.param('id'));
    if (!body.success || !d) return c.json({ error: body.success ? 'not_found' : 'invalid' }, body.success ? 404 : 400);
    if (body.data.published && !d.summary) return c.json({ error: 'summary_required' }, 400);
    await db.query('UPDATE hub_documents SET published = $2, updated_at = now(), updated_by = $3 WHERE id = $1', [d.id, body.data.published, c.get('staff').name]);
    await event(d.id, c.get('staff').name, body.data.published ? 'published' : 'unpublished');
    await audit(deps, c.get('staff'), body.data.published ? 'published a Hub document' : 'unpublished a Hub document', d.title.slice(0, 120));
    return c.json({ ok: true });
  });

  app.delete('/documents/:id', async (c) => {
    const d = await loadDoc(c.req.param('id'));
    if (!d) return c.json({ error: 'not_found' }, 404);
    if (d.published) return c.json({ error: 'unpublish_first' }, 409);
    await db.query(`UPDATE news_items SET review = 'new', hub_document_id = NULL WHERE hub_document_id = $1`, [d.id]);
    await db.query('DELETE FROM hub_documents WHERE id = $1', [d.id]);
    await audit(deps, c.get('staff'), 'deleted a Hub draft', d.title.slice(0, 120));
    return c.body(null, 204);
  });

  return app;
}
