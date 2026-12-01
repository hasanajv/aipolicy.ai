// aipolicy 2.0, Phase 2, WP2.2 — the knowledge graph (docs/KNOWLEDGE-ENGINE.md §3–§4; migrations 287, 288).
//
// Nodes: canonical entities (ent_entities, not merged or rejected) and the records of the common record layer
// (ke_records), each in a Pillar 3 category by fixed rules (view ke_nodes).
// Edges, two kinds, each with its provenance:
//   stated     what a record's own fields say (ke_edges), found by the fixed rules below and refreshed by `syncGraph`;
//              the record whose field states it, the field, the value as written, how it was matched, the record's source
//              address, the rule and its version, first/last seen.
//   confirmed  relationships a PERSON confirmed in the unified relationship layer (rel_all, status 'confirmed'): obs_links,
//              rel_relationships (incl. cross-database duplicate decisions), dd_links, Law & Standards relationships.
//              Proposed or rejected relationships never appear.
// Publication is decided when the graph is read: a stated edge only when the record that states it is public and its
// other end is public (a record: public; an entity: not merged or rejected); a confirmed edge only when both ends are.
// An entity is public when it is a country, or the end of at least one public edge.
//
// No AI; deterministic: the same data give the same graph. Co-mention is not a relationship: two records naming the same
// organisation meet at that organisation's node, never through an edge made up between them. Lists are ordered by
// relation and name, never by any measure of importance. Reads the dataset tables in SQL only (boundary rule R4).
import crypto from 'node:crypto';
import type { Db } from '../../db.js';
import { newEntityId, type EntityType } from '../entities/vocab.js';

// 2: aipolicy 2.0 Phase 3 (migration 290) — DEVELOPED_BY (AI model → developer), AFFILIATION (publication → institution by ROR
//    identifier), RISK_STATED (AI model → risk its source states). docs/OBSERVATORIES.md §8.
export const GRAPH_RULES_VERSION = 2;

/** A coding vocabulary turned into entities (risks, technologies): its key (table.column), entity type and labels. */
export interface Vocabulary { key: string; type: EntityType; labels: Record<string, string> }

// ------------------------------------------------------------------ the rules

/** What each mention field (ent_mentions, M1.7) states, by the record table and field. from_entity: the entity is the "from" end. */
export const MENTION_RULES: { subject: string; field: string; relation: string; from_entity: boolean }[] = [
  { subject: 'algo_systems', field: 'public_body', relation: 'USES', from_entity: true },
  { subject: 'algo_systems', field: 'developer', relation: 'PROVIDES', from_entity: true },
  { subject: 'algo_systems', field: 'subnational_unit', relation: 'APPLIES_IN', from_entity: false },
  { subject: 'im_cases', field: 'deployer', relation: 'USES', from_entity: true },
  { subject: 'im_cases', field: 'developer', relation: 'PROVIDES', from_entity: true },
  { subject: 'intel_records', field: 'institution_id', relation: 'ISSUED', from_entity: true },
  { subject: 'acc_mechanisms', field: 'institution_entity_id', relation: 'RESPONSIBLE_FOR', from_entity: true },
  { subject: 'enf_actions', field: 'respondent_entity_id', relation: 'APPLIES_TO', from_entity: false },
  { subject: 'evo_evaluations', field: 'deployer_entity_id', relation: 'USES', from_entity: true },
  { subject: 'ia_assessments', field: 'authority_entity_id', relation: 'PUBLISHED', from_entity: true },
  { subject: 'std_adoptions', field: 'organisation_entity_id', relation: 'IMPLEMENTS', from_entity: true },
  // aipolicy 2.0 Phase 3 (migration 290): an AI model's developer, as its record names it
  { subject: 'aim_models', field: 'developer_entity_id', relation: 'DEVELOPED_BY', from_entity: false },
];
/** Observatory record tables whose mentions belong to an obs_records record of the same id. */
const OBS_TABLES = ['acc_mechanisms', 'enf_actions', 'evo_evaluations', 'ia_assessments', 'std_adoptions', 'aim_models', 'rp_publications'];

/** Entity-id columns of the dataset tables that the mentions do not cover. */
export const FIELD_RULES: { table: string; column: string; relation: string; from_entity: boolean; array?: boolean; record: 'obs_records' | 'im_cases' }[] = [
  { table: 'enf_actions', column: 'authority_entity_id', relation: 'INVESTIGATES', from_entity: true, record: 'obs_records' },
  { table: 'enf_actions', column: 'ai_system_entity_id', relation: 'APPLIES_TO', from_entity: false, record: 'obs_records' },
  { table: 'enf_actions', column: 'legal_framework_entity_ids', relation: 'APPLIES', from_entity: false, array: true, record: 'obs_records' },
  { table: 'ia_assessments', column: 'ai_system_entity_id', relation: 'ASSESSES', from_entity: false, record: 'obs_records' },
  { table: 'ia_assessments', column: 'author_entity_id', relation: 'RESPONSIBLE_FOR', from_entity: true, record: 'obs_records' },
  { table: 'evo_evaluations', column: 'system_entity_id', relation: 'EVALUATES', from_entity: false, record: 'obs_records' },
  { table: 'evo_evaluations', column: 'developer_entity_id', relation: 'PROVIDES', from_entity: true, record: 'obs_records' },
  { table: 'evo_evaluations', column: 'evaluator_entity_id', relation: 'EVALUATED_BY', from_entity: false, record: 'obs_records' },
  { table: 'evo_evaluations', column: 'publisher_entity_id', relation: 'PUBLISHED', from_entity: true, record: 'obs_records' },
  { table: 'std_adoptions', column: 'adopting_body_entity_id', relation: 'IMPLEMENTS', from_entity: true, record: 'obs_records' },
  { table: 'std_adoptions', column: 'system_entity_id', relation: 'APPLIES_TO', from_entity: false, record: 'obs_records' },
  { table: 'im_cases', column: 'authority_entity_id', relation: 'INVESTIGATES', from_entity: true, record: 'im_cases' },
  // aipolicy 2.0 Phase 3 (migration 290): the institutions a publication gives as its authors' affiliations (matched by
  // their ROR identifier only, never by name)
  { table: 'rp_publications', column: 'institution_entity_ids', relation: 'AFFILIATION', from_entity: false, array: true, record: 'obs_records' },
];

/** The observatory origins whose origin_ref names the record a record was compiled from. */
export const ORIGIN_RULES: { origin: string; table: string; key: string }[] = [
  { origin: 'seed:incident-map', table: 'im_cases', key: 'id' },
  { origin: 'seed:algorithm-register', table: 'algo_systems', key: 'id' },
  { origin: 'seed:law-and-standards', table: 'intel_records', key: 'id::text' },
];

/** Codes that state no technology (Algorithm Register). */
const NO_TECHNOLOGY = ['not_stated', 'not_coded'];
/** Register coding bases a person or the register itself stands behind (keyword-rule codes stay off, as on the public site). */
const STATED_BASES = ['source_field', 'human_confirmed'];

const RESOLVE = (alias: string) => `coalesce(${alias}.merged_into, ${alias}.id)`;

/** The SQL that lists every edge the data state now (columns of ke_edges without ids and times). */
function statedSql(): string {
  const parts: string[] = [];
  const fieldOf = `CASE r.subject_type WHEN 'algo_systems' THEN 'algo_systems.jurisdiction' WHEN 'gov_observations' THEN 'gov_observations.jurisdiction' ELSE r.subject_type || '.country' END`;
  // 1. the record's country (and the other countries it names)
  parts.push(`SELECT 'record_country' AS rule, 'APPLIES_IN' AS relation, r.subject_type AS from_type, r.record_id AS from_id, 'ent_entities' AS to_type, c.eid AS to_id,
      r.subject_type AS subject_type, r.record_id AS subject_id, ${fieldOf} AS field, r.country AS raw_value, 'country_code' AS match, r.source_url
    FROM rec r JOIN ctry c ON c.code = r.country`);
  parts.push(`SELECT 'record_other_country', 'APPLIES_IN', r.subject_type, r.record_id, 'ent_entities', c.eid, r.subject_type, r.record_id, r.subject_type || '.other_countries', oc, 'country_code', r.source_url
    FROM rec r CROSS JOIN LATERAL unnest(r.other_countries) oc JOIN ctry c ON c.code = oc WHERE oc IS DISTINCT FROM r.country`);
  // 2. organisations, bodies and units the record's fields name (resolved mentions only; ambiguous names are not linked)
  const mr = MENTION_RULES.map((m) => `('${m.subject}','${m.field}','${m.relation}',${m.from_entity})`).join(',');
  parts.push(`SELECT 'mention', coalesce(mr.relation, 'ASSOCIATED_WITH'),
      CASE WHEN coalesce(mr.from_entity, true) THEN 'ent_entities' ELSE s.t END, CASE WHEN coalesce(mr.from_entity, true) THEN ${RESOLVE('e')} ELSE m.subject_id END,
      CASE WHEN coalesce(mr.from_entity, true) THEN s.t ELSE 'ent_entities' END, CASE WHEN coalesce(mr.from_entity, true) THEN m.subject_id ELSE ${RESOLVE('e')} END,
      s.t, m.subject_id, m.subject_type || '.' || m.field, m.raw_value, m.match, r.source_url
    FROM ent_mentions m
    JOIN ent_entities e ON e.id = m.entity_id AND e.status <> 'rejected'
    CROSS JOIN LATERAL (SELECT CASE WHEN m.subject_type = ANY(ARRAY['${OBS_TABLES.join("','")}']) THEN 'obs_records' ELSE m.subject_type END AS t) s
    JOIN rec r ON r.subject_type = s.t AND r.record_id = m.subject_id
    LEFT JOIN (VALUES ${mr}) AS mr(subject, field, relation, from_entity) ON mr.subject = m.subject_type AND (mr.field = m.field OR mr.field = m.role)
    WHERE m.gone_at IS NULL AND m.match NOT IN ('ambiguous', 'not_a_name')`);
  // 3. entity ids the observatory tables (and the Incident Map) record directly
  for (const f of FIELD_RULES) {
    const val = f.array ? 'v' : `x.${f.column}`;
    const from = f.array ? `${f.table} x CROSS JOIN LATERAL unnest(x.${f.column}) v` : `${f.table} x`;
    const ent = `${RESOLVE('e')}`;
    parts.push(`SELECT 'entity_field', '${f.relation}', ${f.from_entity ? `'ent_entities', ${ent}, '${f.record}', x.id` : `'${f.record}', x.id, 'ent_entities', ${ent}`},
        '${f.record}', x.id, '${f.table}.${f.column}', e.name, 'entity_id', r.source_url
      FROM ${from} JOIN ent_entities e ON e.id = ${val} AND e.status <> 'rejected' JOIN rec r ON r.subject_type = '${f.record}' AND r.record_id = x.id`);
  }
  // 4. the responsible institution of a Law & Standards record
  parts.push(`SELECT 'responsible_institution', 'RESPONSIBLE_FOR', 'intel_institutions', x.institution_id::text, 'intel_records', x.id::text, 'intel_records', x.id::text, 'intel_records.institution_id', i.name, 'record_id', r.source_url
    FROM intel_records x JOIN intel_institutions i ON i.id = x.institution_id AND i.deleted_at IS NULL JOIN rec r ON r.subject_type = 'intel_records' AND r.record_id = x.id::text`);
  // 5. the record an observatory record was compiled from (its recorded origin)
  for (const o of ORIGIN_RULES)
    parts.push(`SELECT 'origin_ref', 'DERIVED_FROM', 'obs_records', x.id, '${o.table}', x.origin_ref, 'obs_records', x.id, 'obs_records.origin_ref', x.origin_ref, 'record_id', r.source_url
      FROM obs_records x JOIN ${o.table} t ON t.${o.key} = x.origin_ref JOIN rec r ON r.subject_type = 'obs_records' AND r.record_id = x.id WHERE x.origin = '${o.origin}'`);
  // 6. the canonical entity a dataset record is the subject of
  parts.push(`SELECT 'dataset_ref', 'DESCRIBED_BY', 'ent_entities', e.id, s.t, s.rid, s.t, s.rid, 'ent_entities.dataset_ref', e.dataset_ref, 'dataset_ref', r.source_url
    FROM ent_entities e CROSS JOIN LATERAL (SELECT CASE split_part(e.dataset_ref, ':', 1) WHEN 'institutions' THEN 'intel_institutions' WHEN 'legal' THEN 'intel_records' END AS t,
      substr(e.dataset_ref, strpos(e.dataset_ref, ':') + 1) AS rid) s
    JOIN rec r ON r.subject_type = s.t AND r.record_id = s.rid WHERE e.dataset_ref IS NOT NULL AND e.status NOT IN ('merged', 'rejected')`);
  // 7. the harm types the Incident Map codes, and the technology an official register states (vocabulary entities)
  parts.push(`SELECT 'harm_type', 'DOCUMENTS_HARM', 'im_cases', x.id, 'ent_entities', e.id, 'im_cases', x.id, 'im_cases.harm_types', h, 'vocabulary_code', r.source_url
    FROM im_cases x CROSS JOIN LATERAL unnest(x.harm_types) h JOIN ent_entities e ON e.dataset_ref = 'vocab:im_cases.harm_types:' || h AND e.status NOT IN ('merged', 'rejected')
    JOIN rec r ON r.subject_type = 'im_cases' AND r.record_id = x.id`);
  // 8. a risk an AI model's source states (aim_models.risks_stated, only with its source: constraint aim_stated_with_source)
  parts.push(`SELECT 'stated_risk', 'RISK_STATED', 'obs_records', x.id, 'ent_entities', e.id, 'obs_records', x.id, 'aim_models.risks_stated', rk || ' (' || x.risks_source_url || ')', 'vocabulary_code', r.source_url
    FROM aim_models x CROSS JOIN LATERAL unnest(x.risks_stated) rk JOIN ent_entities e ON e.dataset_ref = 'vocab:obsv.risk_category:' || rk AND e.status NOT IN ('merged', 'rejected')
    JOIN rec r ON r.subject_type = 'obs_records' AND r.record_id = x.id WHERE x.risks_source_url IS NOT NULL`);
  parts.push(`SELECT 'technology', 'USES_TECHNOLOGY', 'algo_systems', x.id, 'ent_entities', e.id, 'algo_systems', x.id, 'algo_systems.technology', x.technology || ' (' || x.technology_basis || ')', 'vocabulary_code', r.source_url
    FROM algo_systems x JOIN ent_entities e ON e.dataset_ref = 'vocab:algo_systems.technology:' || x.technology AND e.status NOT IN ('merged', 'rejected')
    JOIN rec r ON r.subject_type = 'algo_systems' AND r.record_id = x.id
    WHERE x.technology_basis = ANY(ARRAY['${STATED_BASES.join("','")}']) AND NOT (x.technology = ANY(ARRAY['${NO_TECHNOLOGY.join("','")}']))`);
  return parts.join('\nUNION ALL\n');
}

// ------------------------------------------------------------------ the sync

/** Vocabulary entities (risks, technologies): one per code, found again by dataset_ref; a changed label renames it. */
export async function syncVocabularies(db: Db, vocabularies: Vocabulary[], by: string) {
  const stats = { created: 0, renamed: 0 };
  for (const v of vocabularies) for (const [code, label] of Object.entries(v.labels)) {
    if ((v.key === 'algo_systems.technology' && NO_TECHNOLOGY.includes(code)) || !label) continue;
    const ref = `vocab:${v.key}:${code}`;
    const cur = (await db.query<{ id: string; name: string; managed_by_person: boolean }>(`SELECT id, name, managed_by_person FROM ent_entities WHERE dataset_ref = $1`, [ref])).rows[0];
    if (!cur) {
      const id = newEntityId(v.type);
      await db.query(`INSERT INTO ent_entities (id, type, name, language, attributes, status, confidence, dataset_ref, origin, created_by, synced_at)
          VALUES ($1,$2,$3,'en',$4::jsonb,'active','high',$5,'vocabulary',$6, now())`, [id, v.type, label, JSON.stringify({ vocabulary: v.key, code }), ref, by]);
      await db.query(`INSERT INTO ent_aliases (entity_id, alias, language, kind, source, created_by) VALUES ($1,$2,'en','name',$3,$4)`, [id, label, `vocabulary ${v.key}`, by]);
      await db.query(`INSERT INTO ent_changes (entity_id, actor, action, changes, note) VALUES ($1,$2,'created',$3::jsonb,$4)`,
        [id, by, JSON.stringify({ name: [null, label], type: [null, v.type] }), `from the coding vocabulary ${v.key} (code ${code})`]);
      stats.created++;
    } else if (cur.name !== label && !cur.managed_by_person) {
      await db.query(`UPDATE ent_entities SET name = $2, updated_at = now(), synced_at = now() WHERE id = $1`, [cur.id, label]);
      await db.query(`UPDATE ent_aliases SET alias = $2 WHERE entity_id = $1 AND kind = 'name'`, [cur.id, label]);
      await db.query(`INSERT INTO ent_changes (entity_id, actor, action, changes, note) VALUES ($1,$2,'synced',$3::jsonb,'label of the coding vocabulary changed')`, [cur.id, by, JSON.stringify({ name: [cur.name, label] })]);
      stats.renamed++;
    }
  }
  return stats;
}

export interface GraphSyncResult { run_id: number; vocabularies: { created: number; renamed: number }; rules: Record<string, { stated: number; created: number; gone: number; back: number }>; edges_current: number; ms: number }

/**
 * Bring ke_edges in step with what the records state. Idempotent: a second run creates nothing and changes nothing
 * (except last_seen_at). One transaction: a failure leaves the graph as it was. Written to ke_runs.
 */
export async function syncGraph(outer: Db, o: { by: string; vocabularies?: Vocabulary[] }): Promise<GraphSyncResult> {
  const t0 = Date.now();
  const runId = Number((await outer.query<{ id: string }>(`INSERT INTO ke_runs (kind, run_by, rules_version) VALUES ('graph', $1, $2) RETURNING id`, [o.by, GRAPH_RULES_VERSION])).rows[0]!.id);
  try {
    const out = await outer.transaction(async (db) => {
      const vocab = await syncVocabularies(db, o.vocabularies ?? [], o.by);
      await db.exec(`DROP TABLE IF EXISTS ke_edges_new; CREATE TEMP TABLE ke_edges_new (rule text, relation text, from_type text, from_id text, to_type text, to_id text,
        subject_type text, subject_id text, field text, raw_value text, match text, source_url text)`);
      await db.query(`INSERT INTO ke_edges_new
        WITH rec AS MATERIALIZED (SELECT subject_type, record_id, country, other_countries, source_url FROM ke_records),
             ctry AS MATERIALIZED (SELECT DISTINCT ON (i.value) i.value AS code, ${RESOLVE('e')} AS eid FROM ent_identifiers i JOIN ent_entities e ON e.id = i.entity_id
               WHERE i.scheme = 'aipolicy:country' AND e.status <> 'rejected' ORDER BY i.value, e.id)
        SELECT DISTINCT ON (rule, relation, from_type, from_id, to_type, to_id, subject_type, subject_id) * FROM (${statedSql()}) s
        WHERE NOT (from_type = to_type AND from_id = to_id)
        ORDER BY rule, relation, from_type, from_id, to_type, to_id, subject_type, subject_id, field`);
      await db.exec(`CREATE INDEX ke_edges_new_idx ON ke_edges_new (rule, relation, from_type, from_id, to_type, to_id, subject_type, subject_id); ANALYZE ke_edges_new`);
      const KEY = `n.rule = x.rule AND n.relation = x.relation AND n.from_type = x.from_type AND n.from_id = x.from_id AND n.to_type = x.to_type AND n.to_id = x.to_id AND n.subject_type = x.subject_type AND n.subject_id = x.subject_id`;
      const per = async (sql: string, p: unknown[] = []) => Object.fromEntries((await db.query<{ rule: string; n: number }>(sql, p)).rows.map((r) => [r.rule, r.n]));
      // Edges stated again after being gone come back (counted before the update).
      const back = await per(`SELECT x.rule, count(*)::int AS n FROM ke_edges x JOIN ke_edges_new n ON ${KEY} WHERE x.gone_at IS NOT NULL GROUP BY x.rule`);
      await db.query(`UPDATE ke_edges x SET gone_at = NULL, last_seen_at = now(), raw_value = n.raw_value, match = n.match, field = n.field, source_url = n.source_url, rules_version = $1
          FROM ke_edges_new n WHERE ${KEY}`, [GRAPH_RULES_VERSION]);
      const created = await per(`WITH i AS (INSERT INTO ke_edges (rule, relation, from_type, from_id, to_type, to_id, subject_type, subject_id, field, raw_value, match, source_url, rules_version)
          SELECT n.rule, n.relation, n.from_type, n.from_id, n.to_type, n.to_id, n.subject_type, n.subject_id, n.field, n.raw_value, n.match, n.source_url, $1 FROM ke_edges_new n
          WHERE NOT EXISTS (SELECT 1 FROM ke_edges x WHERE ${KEY}) RETURNING rule) SELECT rule, count(*)::int AS n FROM i GROUP BY rule`, [GRAPH_RULES_VERSION]);
      const gone = await per(`WITH g AS (UPDATE ke_edges x SET gone_at = now() WHERE x.gone_at IS NULL AND NOT EXISTS (SELECT 1 FROM ke_edges_new n WHERE ${KEY}) RETURNING rule)
          SELECT rule, count(*)::int AS n FROM g GROUP BY rule`);
      const stated = await per(`SELECT rule, count(*)::int AS n FROM ke_edges_new GROUP BY rule`);
      await db.exec(`DROP TABLE IF EXISTS ke_edges_new`);
      return { vocab, stated, created, gone, back };
    });
    return await finish(outer, runId, t0, out);
  } catch (e) {
    await outer.query(`UPDATE ke_runs SET finished_at = now(), error = $2 WHERE id = $1`, [runId, (e as Error).message.slice(0, 2000)]);
    throw e;
  }
}

async function finish(db: Db, runId: number, t0: number, out: { vocab: { created: number; renamed: number }; stated: Record<string, number>; created: Record<string, number>; gone: Record<string, number>; back: Record<string, number> }): Promise<GraphSyncResult> {
  const rules: GraphSyncResult['rules'] = {};
  for (const k of new Set([...Object.keys(out.stated), ...Object.keys(out.created), ...Object.keys(out.gone)]))
    rules[k] = { stated: out.stated[k] ?? 0, created: out.created[k] ?? 0, gone: out.gone[k] ?? 0, back: out.back[k] ?? 0 };
  const edges = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ke_edges WHERE gone_at IS NULL`)).rows[0]!.n;
  const res = { run_id: runId, vocabularies: out.vocab, rules, edges_current: edges, ms: Date.now() - t0 };
  await db.query(`UPDATE ke_runs SET finished_at = now(), stats = $2::jsonb WHERE id = $1`, [runId, JSON.stringify(res)]);
  return res;
}

// ------------------------------------------------------------------ publication (decided at read time)

/** Of a set of node keys, those that are public: records in ke_public_records, entities not merged or rejected. */
export async function publicKeys(db: Db, keys: string[]): Promise<Set<string>> {
  const out = new Set<string>();
  const byType = new Map<string, string[]>();
  for (const k of new Set(keys)) { const i = k.indexOf(':'); const t = k.slice(0, i); (byType.get(t) ?? byType.set(t, []).get(t)!).push(k.slice(i + 1)); }
  for (const [t, ids] of byType) {
    if (t === 'ent_entities') {
      for (const r of (await db.query<{ id: string }>(`SELECT id FROM ent_entities WHERE id = ANY($1::text[]) AND status NOT IN ('merged','rejected')`, [ids])).rows) out.add(`ent_entities:${r.id}`);
    } else {
      for (const r of (await db.query<{ record_id: string }>(`SELECT record_id FROM ke_public_records WHERE subject_type = $1 AND record_id = ANY($2::text[])`, [t, ids])).rows) out.add(`${t}:${r.record_id}`);
    }
  }
  return out;
}

// ------------------------------------------------------------------ reading a node and its neighbours

export interface GraphNode { key: string; kind: 'entity' | 'record'; type: string; id: string; entity_type: string | null; title: string | null; country: string | null; category: string; dataset: string | null; api: string }
export interface Provenance { basis: 'stated' | 'confirmed'; rule?: string; rules_version?: number; stated_by?: string; field?: string; value?: string | null; match?: string; source_url?: string | null;
  first_seen_at?: string | null; origin?: string; relationship_key?: string; decided?: string; decided_at?: string | null; evidence_url?: string | null }
export interface GraphEdge { relation: string; label: string; direction: 'outgoing' | 'incoming'; other: GraphNode; provenance: Provenance[] }

const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : v == null ? null : String(v));
const apiOf = (n: { kind: string; node_type: string; node_id: string; dataset: string | null }) =>
  n.kind === 'entity' ? `/v1/graph/entities/${encodeURIComponent(n.node_id)}` : `/v1/graph/records/${n.node_type}/${encodeURIComponent(n.node_id)}`;

async function nodesOf(db: Db, keys: string[]): Promise<Map<string, GraphNode>> {
  const out = new Map<string, GraphNode>();
  const ents = keys.filter((k) => k.startsWith('ent_entities:')), recs = keys.filter((k) => !k.startsWith('ent_entities:'));
  const rows: any[] = [];
  if (ents.length) rows.push(...(await db.query<any>(`SELECT * FROM ke_nodes WHERE kind = 'entity' AND node_id = ANY($1::text[])`, [ents.map((k) => k.slice(13))])).rows);
  const byType = new Map<string, string[]>();
  for (const k of recs) { const i = k.indexOf(':'); (byType.get(k.slice(0, i)) ?? byType.set(k.slice(0, i), []).get(k.slice(0, i))!).push(k.slice(i + 1)); }
  for (const [t, ids] of byType) rows.push(...(await db.query<any>(`SELECT * FROM ke_nodes WHERE kind = 'record' AND node_type = $1 AND node_id = ANY($2::text[])`, [t, ids])).rows);
  for (const n of rows) out.set(n.node_key, { key: n.node_key, kind: n.kind, type: n.node_type, id: n.node_id, entity_type: n.entity_type ?? null, title: n.title ?? null, country: n.country ?? null,
    category: n.category, dataset: n.dataset ?? null, api: apiOf(n) });
  return out;
}

/** Every edge touching a node (stated: current; confirmed: rel_all), before the publication filter. */
async function rawEdges(db: Db, type: string, id: string) {
  const stated = (await db.query<any>(`SELECT e.*, l.label, l.inverse_label FROM ke_edges e JOIN rel_types l ON l.code = e.relation
      WHERE e.gone_at IS NULL AND ((e.from_type = $1 AND e.from_id = $2) OR (e.to_type = $1 AND e.to_id = $2))`, [type, id])).rows;
  const confirmed = (await db.query<any>(`SELECT a.key, a.origin, a.relation, a.from_type, a.from_id, a.to_type, a.to_id, a.basis, a.basis_detail, a.decided_at, l.label, l.inverse_label,
      (SELECT d.url FROM doc_documents d WHERE d.id = a.document_id) AS evidence_url
    FROM rel_all a JOIN rel_types l ON l.code = a.relation WHERE a.status = 'confirmed' AND NOT a.gone AND ((a.from_type = $1 AND a.from_id = $2) OR (a.to_type = $1 AND a.to_id = $2))`, [type, id])).rows;
  return { stated, confirmed };
}

/**
 * A node and its public neighbours, with the provenance of every edge. Null when the node is not public (or does not
 * exist); `{ moved_to }` for a merged entity. Edges with the same relation, direction and other end are one edge with
 * every provenance that states or confirms it.
 */
export async function nodeWithNeighbours(db: Db, type: string, id: string, q: { relation?: string; page?: number; pageSize?: number } = {}) {
  if (!id || id.length > 200) return null;
  if (type === 'ent_entities') {
    const e = (await db.query<{ status: string; merged_into: string | null; type: string }>(`SELECT status, merged_into, type FROM ent_entities WHERE id = $1`, [id])).rows[0];
    if (!e || e.status === 'rejected') return null;
    if (e.status === 'merged') return { moved_to: e.merged_into };
  } else if (!(await publicKeys(db, [`${type}:${id}`])).size) return null;
  const self = `${type}:${id}`;
  const { stated, confirmed } = await rawEdges(db, type, id);
  const other = (r: any) => (r.from_type === type && r.from_id === id ? `${r.to_type}:${r.to_id}` : `${r.from_type}:${r.from_id}`);
  const keys = new Set<string>([self]);
  for (const r of [...stated, ...confirmed]) { keys.add(other(r)); keys.add(`${r.from_type}:${r.from_id}`); keys.add(`${r.to_type}:${r.to_id}`); if (r.subject_type) keys.add(`${r.subject_type}:${r.subject_id}`); }
  const pub = await publicKeys(db, [...keys]);
  const okStated = stated.filter((r) => pub.has(`${r.subject_type}:${r.subject_id}`) && pub.has(`${r.from_type}:${r.from_id}`) && pub.has(`${r.to_type}:${r.to_id}`));
  const okConfirmed = confirmed.filter((r) => pub.has(`${r.from_type}:${r.from_id}`) && pub.has(`${r.to_type}:${r.to_id}`));
  // An entity is public only as a country or as the end of a public edge.
  if (type === 'ent_entities' && !okStated.length && !okConfirmed.length) {
    const isCountry = (await db.query(`SELECT 1 FROM ent_entities WHERE id = $1 AND type = 'CTRY'`, [id])).rows.length > 0;
    if (!isCountry) return null;
  }
  const nodes = await nodesOf(db, [...new Set([self, ...okStated.map(other), ...okConfirmed.map(other)])]);
  const grouped = new Map<string, GraphEdge>();
  const add = (r: any, p: Provenance) => {
    const outgoing = r.from_type === type && r.from_id === id;
    const o = nodes.get(other(r));
    if (!o) return;
    const k = `${r.relation}|${outgoing ? 'out' : 'in'}|${o.key}`;
    const g: GraphEdge = grouped.get(k) ?? { relation: r.relation, label: outgoing ? r.label : r.inverse_label, direction: outgoing ? 'outgoing' : 'incoming', other: o, provenance: [] };
    g.provenance.push(p);
    grouped.set(k, g);
  };
  for (const r of okStated) add(r, { basis: 'stated', rule: r.rule, rules_version: r.rules_version, stated_by: `${r.subject_type}:${r.subject_id}`, field: r.field, value: r.raw_value, match: r.match,
    source_url: r.source_url, first_seen_at: iso(r.first_seen_at) });
  for (const r of okConfirmed) add(r, { basis: 'confirmed', origin: r.origin, relationship_key: r.key, decided: r.basis === 'person' ? 'entered by a person' : 'proposed by a rule and confirmed by a person',
    decided_at: iso(r.decided_at), evidence_url: r.evidence_url ?? null });
  let edges = [...grouped.values()].sort((a, b) => a.relation.localeCompare(b.relation) || a.direction.localeCompare(b.direction) || (a.other.title ?? '').localeCompare(b.other.title ?? '', 'en') || a.other.key.localeCompare(b.other.key));
  const counts: Record<string, number> = {};
  for (const e of edges) counts[`${e.relation}:${e.direction}`] = (counts[`${e.relation}:${e.direction}`] ?? 0) + 1;
  if (q.relation) edges = edges.filter((e) => e.relation === q.relation);
  const pageSize = Math.min(500, Math.max(1, q.pageSize ?? 100)), page = Math.max(1, q.page ?? 1);
  const total = edges.length;
  return { node: nodes.get(self) ?? null, counts, total, page, pageSize, edges: edges.slice((page - 1) * pageSize, page * pageSize) };
}

// ------------------------------------------------------------------ figures (public meta and the admin page)

const PUBLIC_STATED = `
  p AS MATERIALIZED (SELECT subject_type, record_id FROM ke_public_records),
  ok AS MATERIALIZED (SELECT id FROM ent_entities WHERE status NOT IN ('merged','rejected')),
  ps AS MATERIALIZED (SELECT e.* FROM ke_edges e
    JOIN p s ON s.subject_type = e.subject_type AND s.record_id = e.subject_id
    LEFT JOIN p pf ON pf.subject_type = e.from_type AND pf.record_id = e.from_id LEFT JOIN ok xf ON e.from_type = 'ent_entities' AND xf.id = e.from_id
    LEFT JOIN p pt ON pt.subject_type = e.to_type AND pt.record_id = e.to_id LEFT JOIN ok xt ON e.to_type = 'ent_entities' AND xt.id = e.to_id
    WHERE e.gone_at IS NULL AND (pf.record_id IS NOT NULL OR xf.id IS NOT NULL) AND (pt.record_id IS NOT NULL OR xt.id IS NOT NULL)),
  pc AS MATERIALIZED (SELECT a.* FROM rel_all a
    LEFT JOIN p pf ON pf.subject_type = a.from_type AND pf.record_id = a.from_id LEFT JOIN ok xf ON a.from_type = 'ent_entities' AND xf.id = a.from_id
    LEFT JOIN p pt ON pt.subject_type = a.to_type AND pt.record_id = a.to_id LEFT JOIN ok xt ON a.to_type = 'ent_entities' AND xt.id = a.to_id
    WHERE a.status = 'confirmed' AND NOT a.gone AND (pf.record_id IS NOT NULL OR xf.id IS NOT NULL) AND (pt.record_id IS NOT NULL OR xt.id IS NOT NULL)),
  pe AS MATERIALIZED (SELECT from_id AS id FROM ps WHERE from_type = 'ent_entities' UNION SELECT to_id FROM ps WHERE to_type = 'ent_entities'
    UNION SELECT from_id FROM pc WHERE from_type = 'ent_entities' UNION SELECT to_id FROM pc WHERE to_type = 'ent_entities'
    UNION SELECT id FROM ent_entities WHERE type = 'CTRY' AND status NOT IN ('merged','rejected'))`;

/** Public figures: nodes per category (records and entities), edges per relation and basis. Never a ranking. */
export async function graphFigures(db: Db, o: { includeInternal?: boolean } = {}) {
  const nodes = (await db.query<any>(`WITH ${PUBLIC_STATED}
    SELECT n.category, n.kind, count(*)::int AS n FROM ke_nodes n
    WHERE (n.kind = 'record' AND EXISTS (SELECT 1 FROM p WHERE p.subject_type = n.node_type AND p.record_id = n.node_id)) OR (n.kind = 'entity' AND n.node_id IN (SELECT id FROM pe))
    GROUP BY 1, 2 ORDER BY 1, 2`)).rows;
  const edges = (await db.query<any>(`WITH ${PUBLIC_STATED}
    SELECT relation, 'stated' AS basis, count(*)::int AS n FROM ps GROUP BY 1 UNION ALL SELECT relation, 'confirmed', count(*)::int FROM pc GROUP BY 1 ORDER BY 1, 2`)).rows;
  const out: any = { public: { nodes, edges } };
  if (o.includeInternal) {
    out.all = {
      nodes: (await db.query<any>(`SELECT category, kind, count(*)::int AS n FROM ke_nodes GROUP BY 1, 2 ORDER BY 1, 2`)).rows,
      entities_by_type: (await db.query<any>(`SELECT type, status, count(*)::int AS n FROM ent_entities GROUP BY 1, 2 ORDER BY 1, 2`)).rows,
      stated_edges: (await db.query<any>(`SELECT rule, relation, count(*) FILTER (WHERE gone_at IS NULL)::int AS current, count(*) FILTER (WHERE gone_at IS NOT NULL)::int AS gone FROM ke_edges GROUP BY 1, 2 ORDER BY 1, 2`)).rows,
      relationships: (await db.query<any>(`SELECT origin, status, count(*)::int AS n FROM rel_all GROUP BY 1, 2 ORDER BY 1, 2`)).rows,
      last_run: (await db.query<any>(`SELECT id, kind, run_by, started_at, finished_at, stats, error FROM ke_runs ORDER BY id DESC LIMIT 1`)).rows.map((r) => ({ ...r, started_at: iso(r.started_at), finished_at: iso(r.finished_at) }))[0] ?? null,
    };
  }
  return out;
}

/** Public entity nodes of a category (list, by name), with an optional text filter and country. */
export async function listPublicEntities(db: Db, q: { category?: string; q?: string; country?: string; page?: number; pageSize?: number }) {
  const params: unknown[] = [];
  const where: string[] = [`n.kind = 'entity'`, `n.node_id IN (SELECT id FROM pe)`];
  if (q.category) { params.push(q.category); where.push(`n.category = $${params.length}`); }
  if (q.country) { params.push(q.country.toUpperCase()); where.push(`n.country = $${params.length}`); }
  if (q.q && q.q.trim().length >= 2) { params.push(`%${q.q.trim().toLowerCase()}%`); where.push(`lower(n.title) LIKE $${params.length}`); }
  const pageSize = Math.min(100, Math.max(1, q.pageSize ?? 50)), page = Math.max(1, q.page ?? 1);
  const rows = (await db.query<any>(`WITH ${PUBLIC_STATED}, sel AS (SELECT n.* FROM ke_nodes n WHERE ${where.join(' AND ')})
    SELECT sel.*, (SELECT count(*) FROM sel)::int AS total FROM sel ORDER BY lower(sel.title), sel.node_id LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`, params)).rows;
  return { total: rows[0]?.total ?? 0, page, pageSize,
    items: rows.map((n) => ({ key: n.node_key, kind: n.kind, type: n.node_type, id: n.node_id, entity_type: n.entity_type, title: n.title, country: n.country, category: n.category, dataset: n.dataset, api: apiOf(n) })) };
}

/** A content hash of the current stated edges (the test of determinism; also shown in the admin page). */
export async function graphHash(db: Db) {
  const rows = (await db.query<{ k: string }>(`SELECT rule || '|' || relation || '|' || from_type || ':' || from_id || '|' || to_type || ':' || to_id || '|' || subject_type || ':' || subject_id AS k
    FROM ke_edges WHERE gone_at IS NULL ORDER BY 1`)).rows;
  return crypto.createHash('sha256').update(rows.map((r) => r.k).join('\n')).digest('hex').slice(0, 16);
}
