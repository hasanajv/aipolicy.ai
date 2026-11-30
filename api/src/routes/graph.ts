// Public API of the knowledge graph (aipolicy 2.0 Phase 2, WP2.2; docs/KNOWLEDGE-ENGINE.md §4), mounted at /v1/graph.
// Read-only; no AI. Only PUBLIC nodes and edges: a stated edge only when the record that states it and its other end are
// public; a relationship only when a person confirmed it and both ends are public (proposals never appear). Every edge
// carries its provenance. Lists are ordered by relation and name, never by any measure of importance. Labels are DRAFT
// wording (`wording: 'draft'`).
//
//   GET /meta                               node categories and relation types with public counts; the rules
//   GET /entities                           public entity nodes ?category=&q=&country=&page=&pageSize=
//   GET /entities/{id}                      an entity and its neighbours (?relation=&page=&pageSize=); 404 `merged` + moved_to
//   GET /records/{type}/{id}                a published record and its neighbours (type: intel_records, intel_institutions,
//                                           im_cases, algo_systems, obs_records, gov_observations)
import { Hono } from 'hono';
import type { Deps, Env } from '../app.js';
import { hit } from '../ratelimit.js';
import { graphFigures, listPublicEntities, nodeWithNeighbours, GRAPH_RULES_VERSION, MENTION_RULES, FIELD_RULES } from '../modules/knowledge/graph.js';
import { isRecordTable } from '../modules/knowledge/records.js';

const num = (v: string | undefined) => (v && /^\d{1,6}$/.test(v) ? Number(v) : undefined);
const REL = /^[A-Z][A-Z_]{1,40}$/;

export const GRAPH_RULES_TEXT = [
  'record_country: a record\'s country (and the other countries it names) → the country (APPLIES_IN).',
  'mention: an organisation, body or unit a record\'s field names, resolved to one canonical entity (ambiguous names are not linked).',
  'entity_field: an entity a database table records directly (authority, AI system, legal framework, evaluator, adopting body …).',
  'responsible_institution: the institution a Law & Standards record names as responsible.',
  'origin_ref: the record of another database an observatory record was compiled from (DERIVED_FROM).',
  'dataset_ref: the dataset record a canonical entity is the subject of (DESCRIBED_BY).',
  'harm_type: the types of harm an Incident Map case is coded with (the database\'s codebook).',
  'technology: the technology an official register states for an entry (keyword-rule codes are not used).',
  'confirmed: a relationship a person confirmed in the relationship layer (never a proposal).',
];

export function graphRoutes(deps: Deps) {
  const { db } = deps;
  const app = new Hono<Env>();
  app.use('*', async (c, next) => {
    if (!(await hit(db, deps.cfg.hashSecret, 'graph', c.get('clientKey'), 240, 10))) return c.json({ error: 'rate_limited' }, 429);
    await next();
    if (c.res.status === 200) c.header('Cache-Control', 'public, max-age=300');
  });

  app.get('/meta', async (c) => {
    const f = await graphFigures(db);
    const categories = (await db.query<any>(`SELECT code, label, in_pillar3, rule FROM ke_categories ORDER BY position`)).rows;
    const relations = (await db.query<any>(`SELECT code, label, inverse_label, description, is_symmetric FROM rel_types ORDER BY code`)).rows;
    return c.json({
      wording: 'draft', rules_version: GRAPH_RULES_VERSION, rules: GRAPH_RULES_TEXT,
      mention_fields: MENTION_RULES.map((m) => `${m.subject}.${m.field} → ${m.relation}`), entity_fields: FIELD_RULES.map((m) => `${m.table}.${m.column} → ${m.relation}`),
      categories: categories.map((k) => ({ ...k, public_nodes: f.public.nodes.filter((n: any) => n.category === k.code).reduce((s: number, n: any) => s + n.n, 0) })),
      relations: relations.map((r) => ({ ...r, public_edges: Object.fromEntries(f.public.edges.filter((e: any) => e.relation === r.code).map((e: any) => [e.basis, e.n])) }))
        .filter((r) => Object.keys(r.public_edges).length),
      notes: ['Counts of public nodes and edges only; never a ranking, a score or a weighting.', 'A stated edge repeats what a published record says in its own fields; it is not a finding.',
        'Proposed relationships are never shown; a relationship appears once a person has confirmed it.', 'The Bias Registry is never part of the graph.'],
    });
  });

  app.get('/entities', async (c) => {
    const q = c.req.query();
    if (q.category && !/^[a-z_]{3,40}$/.test(q.category)) return c.json({ error: 'invalid', field: 'category' }, 400);
    if (q.country && !/^[A-Za-z]{2,3}$/.test(q.country)) return c.json({ error: 'invalid', field: 'country' }, 400);
    return c.json({ wording: 'draft', ...(await listPublicEntities(db, { category: q.category, q: q.q?.slice(0, 120), country: q.country, page: num(q.page), pageSize: num(q.pageSize) })) });
  });

  const node = async (c: any, type: string, id: string) => {
    const q = c.req.query();
    if (q.relation && !REL.test(q.relation)) return c.json({ error: 'invalid', field: 'relation' }, 400);
    const r = await nodeWithNeighbours(db, type, id, { relation: q.relation, page: num(q.page), pageSize: num(q.pageSize) });
    if (!r) return c.json({ error: 'not_found' }, 404);
    if ('moved_to' in r) return c.json({ error: 'merged', moved_to: r.moved_to }, 404);
    return c.json({ wording: 'draft', ...r });
  };
  app.get('/entities/:id', (c) => {
    const id = c.req.param('id');
    if (!/^E-[A-Z]{2,6}-[0-9A-F]{6,20}$/.test(id)) return c.json({ error: 'not_found' }, 404);
    return node(c, 'ent_entities', id);
  });
  app.get('/records/:type/:id', (c) => {
    const type = c.req.param('type');
    if (!isRecordTable(type)) return c.json({ error: 'not_found' }, 404);
    return node(c, type, c.req.param('id'));
  });
  return app;
}
