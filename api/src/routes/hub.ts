// Compatibility endpoints for the first Intelligence Hub page (country explorer, search, charts). They now read the
// Intelligence Hub v2 records (/v1/intel) and translate them into the earlier shapes, so that page keeps working.
//   GET /v1/hub/documents?jurisdiction=EU&type=Regulation&stage=In%20force&q=…&page=1
//   GET /v1/hub/countries · /v1/hub/countries/:code · /v1/hub/stats
import { Hono } from 'hono';
import type { Deps, Env } from '../app.js';

export const DOC_TYPES = ['Regulation', 'Bill', 'Draft legislation', 'Executive order', 'Strategy', 'Regulatory guidance', 'Code of practice', 'Standard', 'Consultation', 'Enforcement action', 'Court decision', 'Institution', 'Policy statement'] as const;
export const STAGES = ['Proposed', 'In negotiation', 'Published', 'Enacted', 'In force', 'Amended', 'Repealed', 'Withdrawn'] as const;
const PAGE = 20;
const PUB = `r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL`;
const TYPE = `CASE WHEN r.kind = 'policy' AND r.subtype IN ('national_ai_strategy','action_plan','digital_strategy','public_sector_strategy','skills_strategy') THEN 'Strategy'
  WHEN r.kind = 'policy' THEN 'Policy statement' WHEN r.kind = 'consultation' THEN 'Consultation' WHEN r.kind = 'enforcement' THEN 'Enforcement action' WHEN r.kind = 'court' THEN 'Court decision'
  WHEN r.subtype IN ('law','regulation','provision','amendment','decree','ministerial_regulation','binding_decision') AND r.status IN ('adopted','published','in_force','partially_applicable','fully_applicable','amended') THEN 'Regulation'
  WHEN r.subtype = 'bill' THEN 'Bill' WHEN r.subtype IN ('draft','government_proposal') OR r.status IN ('drafted','introduced','under_review','announced','under_consultation') THEN 'Draft legislation'
  WHEN r.subtype = 'executive_order' THEN 'Executive order' WHEN r.subtype = 'guidance' THEN 'Regulatory guidance' WHEN r.subtype = 'code_of_practice' THEN 'Code of practice' WHEN r.subtype = 'standard' THEN 'Standard' ELSE 'Policy statement' END`;
const STAGE = `CASE WHEN r.status IN ('announced','under_consultation','drafted','introduced','in_preparation','upcoming','open') THEN 'Proposed' WHEN r.status = 'under_review' THEN 'In negotiation'
  WHEN r.status IN ('adopted') AND r.kind = 'legal' THEN 'Enacted' WHEN r.status IN ('in_force','partially_applicable','fully_applicable','being_implemented') THEN 'In force' WHEN r.status = 'amended' THEN 'Amended'
  WHEN r.status = 'repealed' THEN 'Repealed' WHEN r.status IN ('withdrawn','superseded','expired') THEN 'Withdrawn' ELSE 'Published' END`;
const DATE = `coalesce(r.adopted_on, r.published_on, r.introduced_on, r.announced_on, to_char(r.created_at, 'YYYY-MM-DD'))`;
const escapeLike = (s: string) => s.replace(/[%_\\]/g, (m) => '\\' + m);

export function hubRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();
  const base = `SELECT r.id, r.title, coalesce(r.country, 'INT') AS jurisdiction, coalesce(r.sectors[1], 'Cross-sector') AS sector, ${TYPE} AS type, ${STAGE} AS stage, ${DATE} AS date, coalesce(r.summary, '') AS summary,
    r.official_url AS "sourceUrl", '{}'::text[] AS frameworks, r.tags, r.updated_at AS "updatedAt" FROM intel_records r`;

  app.get('/documents', async (c) => {
    const q = c.req.query();
    const where = [PUB], params: unknown[] = [];
    if (q.jurisdiction && /^[A-Z]{2,3}(-[A-Z0-9]{1,4})?$/.test(q.jurisdiction)) { params.push(q.jurisdiction.split('-')[0]); where.push(`coalesce(r.country,'INT') = $${params.length}`); }
    if (q.type && (DOC_TYPES as readonly string[]).includes(q.type)) { params.push(q.type); where.push(`${TYPE} = $${params.length}`); }
    if (q.stage && (STAGES as readonly string[]).includes(q.stage)) { params.push(q.stage); where.push(`${STAGE} = $${params.length}`); }
    if (q.q && q.q.trim().length >= 2) { params.push(`%${escapeLike(q.q.trim().slice(0, 80))}%`); where.push(`(r.title ILIKE $${params.length} OR r.summary ILIKE $${params.length})`); }
    const w = 'WHERE ' + where.join(' AND ');
    const p = Math.max(1, Math.min(500, Number(q.page) || 1));
    const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM intel_records r ${w}`, params)).rows[0]!.n;
    const { rows } = await db.query(`${base} ${w} ORDER BY ${DATE} DESC, r.updated_at DESC LIMIT ${PAGE} OFFSET ${(p - 1) * PAGE}`, params);
    c.header('Cache-Control', 'public, max-age=300');
    return c.json({ items: rows, total, page: p, pageSize: PAGE });
  });

  app.get('/countries', async (c) => {
    const { rows } = await db.query<any>(`SELECT c.code, c.name, c.region, c.subregion, c.kind,
        count(r.id)::int AS instruments, count(r.id) FILTER (WHERE ${STAGE} = 'In force')::int AS in_force,
        count(r.id) FILTER (WHERE ${STAGE} IN ('Proposed','In negotiation','Enacted'))::int AS in_progress, count(r.id) FILTER (WHERE r.binding)::int AS binding,
        max(r.updated_at) AS last_update, coalesce((SELECT array_agg(DISTINCT t) FROM intel_records r2, unnest(r2.themes) t WHERE r2.country = c.code AND r2.state = 'published'), '{}') AS topics
      FROM countries c LEFT JOIN intel_records r ON r.country = c.code AND ${PUB} GROUP BY c.code ORDER BY c.region, c.name`);
    c.header('Cache-Control', 'public, max-age=300');
    return c.json({ items: rows.map((r) => ({ ...r, last_update: r.last_update ? new Date(r.last_update).toISOString() : null })) });
  });

  app.get('/countries/:code', async (c) => {
    const code = c.req.param('code').toUpperCase();
    if (!/^([A-Z]{2}|EU|INT)$/.test(code)) return c.json({ error: 'invalid' }, 400);
    const country = (await db.query<any>('SELECT code, name, region, subregion, kind, slug FROM countries WHERE code = $1', [code])).rows[0];
    if (!country) return c.json({ error: 'not_found' }, 404);
    const docs = (await db.query<any>(`SELECT r.id, r.title, r.original_title, ${TYPE} AS type, ${STAGE} AS stage, r.binding, r.themes AS topics, i.name AS authority, r.introduced_on, r.adopted_on, r.in_force_on AS effective_on,
        coalesce(r.summary,'') AS summary, r.official_url AS "sourceUrl", r.last_verified_at AS "lastVerifiedAt", r.updated_at AS "updatedAt"
      FROM intel_records r LEFT JOIN intel_institutions i ON i.id = r.institution_id WHERE r.country = $1 AND ${PUB} ORDER BY coalesce(r.in_force_on, r.adopted_on, r.introduced_on) DESC NULLS LAST`, [code])).rows;
    const ids = docs.map((d) => d.id);
    const ev = ids.length ? (await db.query<any>(`SELECT record_id, url, publisher, grade FROM intel_evidence WHERE record_id = ANY($1::uuid[])`, [ids])).rows : [];
    const ms = ids.length ? (await db.query<any>(`SELECT record_id, title, due_on FROM intel_milestones WHERE record_id = ANY($1::uuid[]) AND state = 'published' AND status = 'scheduled' ORDER BY due_on`, [ids])).rows : [];
    const vs = ids.length ? (await db.query<any>(`SELECT record_id, version, changes, at FROM intel_record_versions WHERE record_id = ANY($1::uuid[]) ORDER BY at`, [ids])).rows : [];
    c.header('Cache-Control', 'public, max-age=300');
    return c.json({ country, instruments: docs.map((d) => {
      const next = ms.find((m) => m.record_id === d.id);
      return { ...d, frameworks: [], next_milestone: next?.title ?? null, next_milestone_on: next?.due_on ?? null,
        sources: [...new Map(ev.filter((e) => e.record_id === d.id).map((e) => [e.url, { url: e.url, publisher: e.publisher, official: e.grade === 'A' || e.grade === 'B' }])).values()],
        timeline: vs.filter((v) => v.record_id === d.id).map((v) => { const st = (v.changes ?? []).find((x: any) => x.field === 'status'); return { action: v.version === 1 ? 'created' : st ? 'stage' : 'edited', from: st?.from ?? null, to: st?.to ?? null, note: null, at: new Date(v.at).toISOString() }; }) };
    }) });
  });

  app.get('/stats', async (c) => {
    const by = async (expr: string) => (await db.query<{ k: string; n: number }>(`SELECT ${expr} AS k, count(*)::int AS n FROM intel_records r WHERE ${PUB} GROUP BY 1 ORDER BY 1`)).rows;
    c.header('Cache-Control', 'public, max-age=300');
    return c.json({ byYear: await by(`substr(${DATE}, 1, 4)`), byStage: await by(STAGE), byType: await by(TYPE), byJurisdiction: await by(`coalesce(r.country, 'INT')`) });
  });

  return app;
}
