// Public Intelligence Hub endpoints: the documents an editor has published from the admin panel.
//   GET /v1/hub/documents?jurisdiction=EU&type=Regulation&stage=In%20force&q=…&page=1
//   GET /v1/hub/stats      counts by year, stage, type and jurisdiction — the same shapes as the Hub charts
import { Hono } from 'hono';
import type { Deps, Env } from '../app.js';

export const DOC_TYPES = ['Regulation', 'Bill', 'Draft legislation', 'Executive order', 'Strategy', 'Regulatory guidance', 'Code of practice', 'Standard', 'Consultation', 'Enforcement action', 'Court decision', 'Institution', 'Policy statement'] as const;
export const STAGES = ['Proposed', 'In negotiation', 'Published', 'Enacted', 'In force', 'Amended', 'Repealed', 'Withdrawn'] as const;
const PAGE = 20;
const escapeLike = (s: string) => s.replace(/[%_\\]/g, (m) => '\\' + m);

export function hubRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();

  app.get('/documents', async (c) => {
    const q = c.req.query();
    const where = ['published'], params: unknown[] = [];
    if (q.jurisdiction && /^[A-Z]{2,3}(-[A-Z0-9]{1,4})?$/.test(q.jurisdiction)) {
      params.push(q.jurisdiction);
      where.push(`(jurisdiction = $${params.length} OR jurisdiction LIKE $${params.length} || '-%')`);
    }
    if (q.type && (DOC_TYPES as readonly string[]).includes(q.type)) { params.push(q.type); where.push(`doc_type = $${params.length}`); }
    if (q.stage && (STAGES as readonly string[]).includes(q.stage)) { params.push(q.stage); where.push(`stage = $${params.length}`); }
    if (q.q && q.q.trim().length >= 2) {
      params.push(`%${escapeLike(q.q.trim().slice(0, 80))}%`);
      where.push(`(title ILIKE $${params.length} OR summary ILIKE $${params.length})`);
    }
    const w = 'WHERE ' + where.join(' AND ');
    const p = Math.max(1, Math.min(500, Number(q.page) || 1));
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM hub_documents ${w}`, params)).rows[0]!.n;
    const { rows } = await db.query(`SELECT id, title, jurisdiction, sector, doc_type AS type, stage, doc_date AS date, summary,
        source_url AS "sourceUrl", frameworks, tags, updated_at AS "updatedAt"
      FROM hub_documents ${w} ORDER BY doc_date DESC, updated_at DESC LIMIT ${PAGE} OFFSET ${(p - 1) * PAGE}`, params);
    c.header('Cache-Control', 'public, max-age=300');
    return c.json({ items: rows, total, page: p, pageSize: PAGE });
  });

  // The living country database: every country, with what is published for it.
  app.get('/countries', async (c) => {
    const { rows } = await db.query<any>(`SELECT c.code, c.name, c.region, c.subregion, c.kind,
        count(d.id)::int AS instruments,
        count(d.id) FILTER (WHERE d.stage = 'In force')::int AS in_force,
        count(d.id) FILTER (WHERE d.stage IN ('Proposed','In negotiation','Enacted'))::int AS in_progress,
        count(d.id) FILTER (WHERE d.binding)::int AS binding,
        max(d.updated_at) AS last_update,
        coalesce((SELECT array_agg(DISTINCT t) FROM hub_documents d2, unnest(d2.topics) t WHERE d2.country = c.code AND d2.published), '{}') AS topics
      FROM countries c LEFT JOIN hub_documents d ON d.country = c.code AND d.published
      GROUP BY c.code ORDER BY c.region, c.name`);
    c.header('Cache-Control', 'public, max-age=300');
    return c.json({ items: rows.map((r) => ({ ...r, last_update: r.last_update ? new Date(r.last_update).toISOString() : null })) });
  });

  app.get('/countries/:code', async (c) => {
    const code = c.req.param('code').toUpperCase();
    if (!/^([A-Z]{2}|EU|INT)$/.test(code)) return c.json({ error: 'invalid' }, 400);
    const country = (await db.query<any>('SELECT code, name, region, subregion, kind FROM countries WHERE code = $1', [code])).rows[0];
    if (!country) return c.json({ error: 'not_found' }, 404);
    const docs = (await db.query<any>(`SELECT id, title, original_title, doc_type AS type, stage, binding, topics, authority, introduced_on, adopted_on, effective_on,
        next_milestone, next_milestone_on, summary, source_url AS "sourceUrl", sources, frameworks, last_verified_at AS "lastVerifiedAt", updated_at AS "updatedAt"
      FROM hub_documents WHERE country = $1 AND published ORDER BY coalesce(effective_on, adopted_on, introduced_on, doc_date) DESC`, [code])).rows;
    const events = docs.length ? (await db.query<any>(`SELECT document_id, action, from_stage, to_stage, note, at FROM hub_document_events
      WHERE document_id = ANY($1::uuid[]) AND action IN ('created','stage','published') ORDER BY at`, [docs.map((d) => d.id)])).rows : [];
    c.header('Cache-Control', 'public, max-age=300');
    return c.json({ country, instruments: docs.map((d) => ({ ...d, sources: (d.sources ?? []).map((s: any) => ({ url: s.url, publisher: s.publisher, official: !!s.official })),
      timeline: events.filter((e) => e.document_id === d.id).map((e) => ({ action: e.action, from: e.from_stage, to: e.to_stage, note: e.action === 'stage' ? e.note : null, at: new Date(e.at).toISOString() })) })) });
  });

  app.get('/stats', async (c) => {
    const by = async (expr: string) => (await db.query<{ k: string; n: number }>(
      `SELECT ${expr} AS k, count(*)::int AS n FROM hub_documents WHERE published GROUP BY 1 ORDER BY 1`)).rows;
    c.header('Cache-Control', 'public, max-age=300');
    return c.json({ byYear: await by('substr(doc_date, 1, 4)'), byStage: await by('stage'), byType: await by('doc_type'), byJurisdiction: await by("split_part(jurisdiction, '-', 1)") });
  });

  return app;
}
