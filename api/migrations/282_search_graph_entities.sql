-- aipolicy 2.0, Phase 2, WP2.3 — global search, part 2: the knowledge-graph entities as a search source
-- (docs/SEARCH.md §9; docs/KNOWLEDGE-ENGINE.md §3).
--
--   ke_search_source   PUBLIC entities of the knowledge graph in the shape of search_source (061): canonical entities
--                      that are not merged or rejected and are the end of at least one public edge, with the same rule as
--                      the public graph API (modules/knowledge/graph.ts): a stated edge is public when the record that
--                      states it and its other end are public; a confirmed relationship when both ends are. Country
--                      entities are left out (the country profiles are already a search type). Indexed: the name, the
--                      name in the original language and the entity's other names (ent_aliases). Never: entity notes,
--                      attributes, identifiers, candidate links or proposals.
--   aip_ke_key_public, aip_ke_entity_public, aip_ke_entity_category
--                      the rule above as functions (PL/pgSQL, so they read ke_edges / ke_public_records / ke_nodes of
--                      migrations 286–288 only when those exist; before that no entity is public).
--   trigger            on ent_entities (name, original name, country, type, status): the one entity is re-indexed at once
--                      (a merge or a rejection removes it). New public edges (knowledge-sync) reach the index through the
--                      job "search-sync".
--
-- Address of an entity result: the public graph API (/v1/graph/entities/{id}); the website has no entity page yet.
-- No AI. Rollback: DELETE FROM search_sources WHERE doc_type = 'entity' (its documents go with it), SELECT
-- aip_search_rebuild_union(); DROP TRIGGER ent_entities_search ON ent_entities; DROP VIEW ke_search_source; DROP FUNCTION
-- aip_ent_search_trigger(), aip_ke_entity_category(text), aip_ke_entity_public(text), aip_ke_key_public(text, text).

CREATE OR REPLACE FUNCTION aip_ke_key_public(p_type text, p_id text) RETURNS boolean LANGUAGE plpgsql STABLE AS $f$
BEGIN
  IF p_type = 'ent_entities' THEN RETURN EXISTS (SELECT 1 FROM ent_entities WHERE id = p_id AND status NOT IN ('merged', 'rejected')); END IF;
  IF to_regclass('ke_public_records') IS NULL THEN RETURN false; END IF;
  RETURN EXISTS (SELECT 1 FROM ke_public_records WHERE subject_type = p_type AND record_id = p_id);
END $f$;

CREATE OR REPLACE FUNCTION aip_ke_entity_public(p_id text) RETURNS boolean LANGUAGE plpgsql STABLE AS $f$
BEGIN
  IF to_regclass('ke_edges') IS NULL THEN RETURN false; END IF;
  RETURN EXISTS (SELECT 1 FROM ke_edges x WHERE x.gone_at IS NULL AND x.from_type = 'ent_entities' AND x.from_id = p_id
                   AND aip_ke_key_public(x.subject_type, x.subject_id) AND aip_ke_key_public(x.to_type, x.to_id))
      OR EXISTS (SELECT 1 FROM ke_edges x WHERE x.gone_at IS NULL AND x.to_type = 'ent_entities' AND x.to_id = p_id
                   AND aip_ke_key_public(x.subject_type, x.subject_id) AND aip_ke_key_public(x.from_type, x.from_id))
      OR EXISTS (SELECT 1 FROM rel_all a WHERE a.status = 'confirmed' AND NOT a.gone
                   AND ((a.from_type = 'ent_entities' AND a.from_id = p_id AND aip_ke_key_public(a.to_type, a.to_id))
                     OR (a.to_type = 'ent_entities' AND a.to_id = p_id AND aip_ke_key_public(a.from_type, a.from_id))));
END $f$;

CREATE OR REPLACE FUNCTION aip_ke_entity_category(p_id text) RETURNS text LANGUAGE plpgsql STABLE AS $f$
BEGIN
  IF to_regclass('ke_nodes') IS NULL THEN RETURN NULL; END IF;
  RETURN (SELECT n.category FROM ke_nodes n WHERE n.kind = 'entity' AND n.node_id = p_id);
END $f$;

CREATE OR REPLACE VIEW ke_search_source AS
  SELECT 'entity'::text AS doc_type, e.id AS doc_id, 'knowledge-graph'::text AS dataset, e.name AS title, nullif(e.name_original, e.name) AS title_original, NULL::text AS title_en,
    coalesce((SELECT array_agg(DISTINCT a.alias ORDER BY a.alias) FROM ent_aliases a WHERE a.entity_id = e.id AND a.alias IS DISTINCT FROM e.name), '{}'::text[]) AS aliases,
    '{}'::text[] AS related, '{}'::text[] AS ids, NULL::text AS body, NULL::text AS summary, e.country, array_remove(ARRAY[e.country], NULL) AS countries, NULL::text AS date,
    '/v1/graph/entities/' || e.id AS url_path, jsonb_build_object('entity_type', e.type, 'category', aip_ke_entity_category(e.id)) AS attrs
  FROM ent_entities e
  WHERE e.status NOT IN ('merged', 'rejected') AND e.type <> 'CTRY' AND aip_ke_entity_public(e.id);

SELECT aip_search_register('entity', 'ke_search_source', 'knowledge-graph', NULL, 'ent_entities', 200);

CREATE OR REPLACE FUNCTION aip_ent_search_trigger() RETURNS trigger LANGUAGE plpgsql AS $f$
BEGIN
  PERFORM aip_search_refresh('entity', CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END);
  RETURN NULL;
END $f$;
DROP TRIGGER IF EXISTS ent_entities_search ON ent_entities;
CREATE TRIGGER ent_entities_search AFTER UPDATE ON ent_entities FOR EACH ROW
  WHEN (OLD.name IS DISTINCT FROM NEW.name OR OLD.name_original IS DISTINCT FROM NEW.name_original OR OLD.country IS DISTINCT FROM NEW.country
        OR OLD.type IS DISTINCT FROM NEW.type OR OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION aip_ent_search_trigger();
DROP TRIGGER IF EXISTS ent_entities_search_del ON ent_entities;
CREATE TRIGGER ent_entities_search_del AFTER DELETE ON ent_entities FOR EACH ROW EXECUTE FUNCTION aip_ent_search_trigger();
