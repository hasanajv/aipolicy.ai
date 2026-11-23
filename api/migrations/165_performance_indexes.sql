-- M8.10 — performance review: indexes for hot queries found by the index audit (docs/OPERATIONS.md §5).
--
-- Measured with EXPLAIN ANALYZE on a copy of the November 2026 database (9,821 Register entries, 3,449 documents),
-- PostgreSQL 16 and PGlite; before → after for the statement named:
--   * Global Algorithm Register, public search (/v1/algorithms/systems?q=…): every request runs 13 statements whose
--     WHERE has "aip_fold(column) ILIKE aip_fold('%text%')" on four columns. aip_fold (migration 037) is IMMUTABLE but
--     costly per row, so each statement was a sequential scan that folded 4 × 9,821 values: 1,458 ms → 5.5 ms per
--     statement (PostgreSQL; the whole request 19.2 s → see docs/OPERATIONS.md). With these trigram indexes the
--     planner combines the existing word indexes, these four and the primary key in one BitmapOr.
--   * Admin search, documents scope (/admin/api/search?q=…): the partial match over title, address and publisher
--     (FOLD_MATCH in admin/admin-search.ts): 190 ms → 2.2 ms per statement.
--   * Worker heartbeat (/v1/ready, Settings → System health): max(started_at) over job_runs, which grows by several
--     rows a minute and keeps 90 days (~300,000 rows): 21 ms (sequential scan) → 0.06 ms.
--
-- The trigram indexes exist only where pg_trgm is installed (migration 041: Supabase and PGlite offer it); without it
-- the queries work as before. The expressions must stay exactly as the queries write them, or the planner cannot use
-- them: aip_fold(<column>) in routes/algorithms.ts build(), and FOLD_MATCH(<expression>) in admin/admin-search.ts.
-- If aip_fold is ever redefined (CREATE OR REPLACE), these expression indexes must be rebuilt (REINDEX INDEX …): an
-- IMMUTABLE function's stored results are not recomputed by PostgreSQL.
--
-- Index-only migration: no table, column, row or view changes, so record snapshots, exports and versions are not
-- affected. Idempotent. Rollback: DROP INDEX IF EXISTS for each index below.

CREATE INDEX IF NOT EXISTS job_runs_started_idx ON job_runs (started_at DESC);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm') THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS algo_systems_name_fold_trgm_idx ON algo_systems USING gin (aip_fold(name_original) gin_trgm_ops)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS algo_systems_name_en_fold_trgm_idx ON algo_systems USING gin (aip_fold(name_en) gin_trgm_ops)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS algo_systems_body_fold_trgm_idx ON algo_systems USING gin (aip_fold(public_body) gin_trgm_ops)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS algo_systems_unit_fold_trgm_idx ON algo_systems USING gin (aip_fold(subnational_unit) gin_trgm_ops)';
    EXECUTE $i$CREATE INDEX IF NOT EXISTS doc_documents_find_trgm_idx ON doc_documents USING gin (lower(coalesce(title, '') || ' ' || url || ' ' || coalesce(publisher, '')) gin_trgm_ops)$i$;
    EXECUTE $i$CREATE INDEX IF NOT EXISTS doc_documents_find_fold_trgm_idx ON doc_documents USING gin (aip_fold(coalesce(title, '') || ' ' || url || ' ' || coalesce(publisher, '')) gin_trgm_ops)$i$;
  END IF;
END $$;

ANALYZE algo_systems;
ANALYZE doc_documents;
ANALYZE job_runs;
