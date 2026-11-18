-- M1.1 (test and CI foundation): text-matching extensions.
--
-- pg_trgm (similarity, partial-word and misspelling matches; used from M1.7 on for entity and duplicate matching) and
-- unaccent (query-time accent folding for scripts aip_fold does not cover). Both are "trusted" extensions since
-- PostgreSQL 13, so the database owner can create them without superuser rights; Supabase offers both; PGlite loads
-- them from its contrib bundle (src/db-pglite.ts).
--
-- Fallback: when a server does not offer one of them, the migration does not fail. Code asks
-- src/core/extensions.ts which extensions exist and falls back to aip_fold() + ILIKE (unaccent) or to exact folded
-- comparison (pg_trgm). Nothing in Phase 1 requires either extension to be present.
DO $$
BEGIN
  BEGIN
    CREATE EXTENSION IF NOT EXISTS pg_trgm;
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'pg_trgm not available: similarity matching falls back to folded exact/ILIKE matching';
  END;
  BEGIN
    CREATE EXTENSION IF NOT EXISTS unaccent;
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'unaccent not available: accent folding uses aip_fold()';
  END;
END $$;
