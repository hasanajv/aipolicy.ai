-- aipolicy 2.0, Phase 2, WP2.3 — global search, part 3: the first fill of the new columns (arm, evidence class, record
-- key, regions, date range) and of the knowledge-graph entities, through the registry of migration 281.
--
-- A fresh database: nothing to fill. An existing one: every document is rebuilt from its registered source in one
-- statement (the text indexes are dropped first and built again afterwards, which is much faster than filling a GIN
-- index row by row). What is indexed does not change except for the additions (public graph entities). The job
-- "search-sync" (modules/search/sync.ts) does the same comparison every night and reconciles per type.
-- No AI. Rollback: none needed (the rows are rebuilt from their sources; search-sync rebuilds them at any time).

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM search_documents LIMIT 1) OR EXISTS (SELECT 1 FROM intel_records LIMIT 1) OR EXISTS (SELECT 1 FROM algo_systems LIMIT 1) THEN
    PERFORM aip_search_build_new();
    DROP INDEX IF EXISTS search_documents_tsv_idx;
    DROP INDEX IF EXISTS search_documents_name_tsv_idx;
    DELETE FROM search_documents;
    EXECUTE 'INSERT INTO search_documents (' || aip_search_cols() || ') SELECT ' || aip_search_cols() || ' FROM search_new';
    DROP TABLE IF EXISTS search_new;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS search_documents_tsv_idx ON search_documents USING gin (tsv);
CREATE INDEX IF NOT EXISTS search_documents_name_tsv_idx ON search_documents USING gin (name_tsv);
ANALYZE search_documents;
