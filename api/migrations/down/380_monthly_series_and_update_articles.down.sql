-- Rollback of migration 380 (Phase 4: monthly series, status history, aipolicy update articles, Phase 2 sources).
-- Run by hand; not read by the migration runner. Never deletes a record: the derived tables are dropped; update articles
-- are unpublished first (their stories go back to review); the registered sources are switched off, not removed.
UPDATE news_stories SET status = 'awaiting_verification', review_reasons = array_append(review_reasons, 'migration 380 rolled back'), updated_at = now()
  WHERE category = 'aipolicy-update' AND status = 'published';
UPDATE news_categories SET active = false WHERE slug = 'aipolicy-update';
DROP TRIGGER IF EXISTS ts_note_unpublished ON obs_records;
DROP TRIGGER IF EXISTS ts_note_unpublished_case ON im_cases;
DROP TRIGGER IF EXISTS rip_history_std ON std_adoptions;
DROP TRIGGER IF EXISTS rip_history_gov ON gov_observations;
DROP FUNCTION IF EXISTS ts_note_unpublished(); DROP FUNCTION IF EXISTS ts_note_unpublished_case();
DROP FUNCTION IF EXISTS rip_history_std(); DROP FUNCTION IF EXISTS rip_history_gov();
DROP TABLE IF EXISTS ts_points; DROP FUNCTION IF EXISTS ts_points_b_frozen();
DROP TABLE IF EXISTS ts_notes;
UPDATE src_sources SET enabled = false, notes = coalesce(notes, '') || ' (migration 380 rolled back)' WHERE added_by = 'Monday prompt, Phase 4';
-- rip_status_history and news_update_articles are kept (append-only history; articles are never deleted).
