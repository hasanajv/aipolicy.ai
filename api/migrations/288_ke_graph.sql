-- aipolicy 2.0, Phase 2, WP2.2 — knowledge graph read support (docs/KNOWLEDGE-ENGINE.md §3–§4).
--
--   ke_edges   links a published record STATES in its own fields, found by fixed rules (no AI): its country, the
--              organisations its fields name (resolved canonical entities, ent_mentions, and the *_entity_id columns of the
--              observatory tables), its responsible institution, the instrument it cites, the record it was compiled from,
--              the entity it describes, the harm types its codebook records and the technology its register states.
--              Each row carries its provenance: the record whose field states it, the field, the value as written, how
--              the value was matched, the record's source address, the rule and its version, and when it was first and
--              last seen. Written only by the idempotent sync (src/modules/knowledge/graph.ts; CLI `npm run knowledge:sync`,
--              admin "Run now"): an edge whose field no longer states it is marked gone (kept), and comes back if it does.
--              A stated edge is a fact about what a record says, not a judgement: relationships that need a judgement stay
--              PROPOSALS in rel_relationships / obs_links until a person decides them, and the graph shows only confirmed ones.
--   ke_runs    one row per sync run with its statistics.
--   ke_nodes   every node of the graph (canonical entities not merged or rejected, and the records of the common record
--              layer) with its Pillar 3 category by fixed rules (ke_categories, migration 287).
--
-- Publication is decided at READ time (src/modules/knowledge/graph.ts): an edge is public only when the record that states
-- it is public (ke_public_records) and its other end is public; confirmed relationships (rel_all) only when both ends are.
-- The Bias Registry is never a node. No AI. Additive. Rollback: DROP VIEW ke_nodes; DROP TABLE ke_edges, ke_runs.

CREATE TABLE IF NOT EXISTS ke_edges (
  id             bigserial PRIMARY KEY,
  rule           text NOT NULL,                   -- record_country, record_other_country, mention, entity_field, responsible_institution, origin_ref, dataset_ref, harm_type, technology
  relation       text NOT NULL REFERENCES rel_types(code),
  from_type      text NOT NULL,                   -- ent_entities or a record table (rel_end_types codes)
  from_id        text NOT NULL,
  to_type        text NOT NULL,
  to_id          text NOT NULL,
  subject_type   text NOT NULL,                   -- the record whose own field states the link
  subject_id     text NOT NULL,
  field          text NOT NULL,                   -- table.column the link was read from
  raw_value      text,                            -- the value as the record writes it
  match          text NOT NULL,                   -- how the value was matched: country_code, dataset_ref, same_name, created, person, entity_id, record_id, vocabulary_code
  source_url     text,                            -- the stating record's source address when the edge was last seen
  rules_version  integer NOT NULL,
  first_seen_at  timestamptz NOT NULL DEFAULT now(),
  last_seen_at   timestamptz NOT NULL DEFAULT now(),
  gone_at        timestamptz,                     -- the field no longer states it (kept; comes back if stated again)
  CHECK (NOT (from_type = to_type AND from_id = to_id)),
  UNIQUE (rule, relation, from_type, from_id, to_type, to_id, subject_type, subject_id)
);
CREATE INDEX IF NOT EXISTS ke_edges_from_idx ON ke_edges (from_type, from_id) WHERE gone_at IS NULL;
CREATE INDEX IF NOT EXISTS ke_edges_to_idx ON ke_edges (to_type, to_id) WHERE gone_at IS NULL;
CREATE INDEX IF NOT EXISTS ke_edges_subject_idx ON ke_edges (subject_type, subject_id);
CREATE INDEX IF NOT EXISTS ke_edges_relation_idx ON ke_edges (relation) WHERE gone_at IS NULL;

CREATE TABLE IF NOT EXISTS ke_runs (
  id           bigserial PRIMARY KEY,
  kind         text NOT NULL DEFAULT 'graph' CHECK (kind IN ('graph', 'cross_duplicates')),
  started_at   timestamptz NOT NULL DEFAULT now(),
  finished_at  timestamptz,
  run_by       text NOT NULL,
  rules_version integer NOT NULL,
  stats        jsonb NOT NULL DEFAULT '{}',
  error        text
);
CREATE INDEX IF NOT EXISTS ke_runs_kind_idx ON ke_runs (kind, id DESC);

-- ------------------------------------------------------------------ nodes and their categories
-- node_key = 'ent_entities:<id>' or '<record table>:<id>' (the same ends as ke_edges and rel_all).
CREATE OR REPLACE VIEW ke_nodes AS
  SELECT 'ent_entities:' || e.id AS node_key, 'entity'::text AS kind, 'ent_entities'::text AS node_type, e.id AS node_id, e.type AS entity_type, NULL::text AS dataset,
    e.name AS title, e.country,
    CASE
      WHEN e.type = 'CTRY' OR (e.type = 'JUR' AND e.parent_id IS NULL) THEN 'countries'
      WHEN e.type = 'REG' OR f.regulator THEN 'regulators'
      WHEN e.type = 'IO' OR (e.type IN ('AUTH', 'INST', 'ORG', 'GOV') AND e.country IN ('EU', 'INT')) THEN 'international_organisations'
      WHEN e.type IN ('GOV', 'JUR', 'DEPT', 'AUTH') OR f.ministry THEN 'governments'
      WHEN e.type = 'CO' THEN 'companies'
      WHEN e.type = 'MOD' THEN 'ai_models'
      WHEN e.type = 'RINST' THEN 'research_institutions'
      WHEN e.type = 'PERS' THEN 'researchers'
      WHEN e.type = 'PUB' THEN 'publications'
      WHEN e.type = 'LAW' THEN 'legislation'
      WHEN e.type = 'STD' THEN 'standards'
      WHEN e.type = 'CASE' THEN 'enforcement_decisions'
      WHEN e.type = 'SYS' THEN 'ai_systems'
      WHEN e.type = 'RISK' THEN 'risks'
      WHEN e.type = 'POL' THEN 'policies'
      WHEN e.type = 'TECH' THEN 'technologies'
      ELSE 'organisations'
    END AS category,
    e.status AS state
  FROM ent_entities e
  LEFT JOIN LATERAL (SELECT
      (EXISTS (SELECT 1 FROM enf_actions a WHERE a.authority_entity_id = e.id)
       OR EXISTS (SELECT 1 FROM acc_mechanisms m WHERE m.institution_entity_id = e.id AND m.institution_kind IN ('data_protection_authority', 'ai_or_market_surveillance_authority', 'equality_body', 'ombuds'))
       OR EXISTS (SELECT 1 FROM intel_institutions i WHERE e.dataset_ref = 'institutions:' || i.id::text
                  AND (i.enforcement_powers = 'yes' OR i.supervisory_powers = 'yes'
                       OR i.type IN ('ai_regulator', 'data_protection_authority', 'digital_regulator', 'oversight_body', 'independent_agency')))) AS regulator,
      EXISTS (SELECT 1 FROM intel_institutions i WHERE e.dataset_ref = 'institutions:' || i.id::text AND i.type = 'ministry') AS ministry) f ON true
  WHERE e.status NOT IN ('merged', 'rejected')
UNION ALL
  SELECT 'intel_records:' || r.id::text, 'record', 'intel_records', r.id::text, NULL, 'law-and-standards', r.title, r.country,
    CASE WHEN r.subtype IN ('standard', 'standardisation') THEN 'standards' WHEN r.kind = 'legal' OR r.subtype = 'treaty' THEN 'legislation' ELSE 'policies' END, r.state
  FROM intel_records r WHERE r.deleted_at IS NULL
UNION ALL
  SELECT 'intel_institutions:' || i.id::text, 'record', 'intel_institutions', i.id::text, NULL, 'law-and-standards', i.name, i.country,
    CASE WHEN i.enforcement_powers = 'yes' OR i.supervisory_powers = 'yes'
              OR i.type IN ('ai_regulator', 'data_protection_authority', 'digital_regulator', 'oversight_body', 'independent_agency') THEN 'regulators'
         WHEN i.country IN ('EU', 'INT') THEN 'international_organisations'
         WHEN i.type = 'ministry' THEN 'governments' ELSE 'organisations' END, i.state
  FROM intel_institutions i WHERE i.deleted_at IS NULL
UNION ALL
  SELECT 'im_cases:' || c.id, 'record', 'im_cases', c.id, NULL, 'incident-map', c.title, c.country, 'incidents', c.state FROM im_cases c
UNION ALL
  SELECT 'algo_systems:' || a.id, 'record', 'algo_systems', a.id, NULL, 'algorithm-register', coalesce(a.name_en, a.name_original), a.jurisdiction, 'ai_systems',
    CASE WHEN a.hidden_at IS NOT NULL THEN 'hidden' WHEN a.withdrawn_at IS NOT NULL THEN 'withdrawn_by_source' ELSE 'listed' END FROM algo_systems a
UNION ALL
  SELECT 'obs_records:' || o.id, 'record', 'obs_records', o.id, NULL, o.dataset, o.title, o.country,
    CASE o.dataset WHEN 'enforcement' THEN 'enforcement_decisions' WHEN 'impact-assessments' THEN 'assessments_and_evaluations' WHEN 'evaluations' THEN 'assessments_and_evaluations' ELSE 'implementation' END, o.state
  FROM obs_records o
UNION ALL
  SELECT 'gov_observations:' || g.id::text, 'record', 'gov_observations', g.id::text, NULL, 'governance-implementation', i.name || ' — ' || g.jurisdiction, g.jurisdiction, 'implementation', g.review_state
  FROM gov_observations g JOIN gov_indicators i ON i.id = g.indicator_id;
