-- Rollback of migration 379 (Public AI Procurement Database). Run by hand; never deletes a record (rows are unpublished).
-- Not read by the migration runner (it reads only api/migrations/*.sql).
DROP TRIGGER IF EXISTS ppr_publish_rules ON obs_records;
DROP FUNCTION IF EXISTS ppr_publish_rules();
UPDATE obs_records SET state = 'unpublished', state_reason = 'migration 379 rolled back', published_at = NULL, published_by = NULL, published_by_staff = NULL,
  approved_by_staff = NULL, approved_at = NULL, approval_basis = 'person', approval_decision = NULL, updated_at = now()
  WHERE dataset = 'public-procurement' AND state = 'published';
UPDATE ds_datasets SET status = 'retired', public = false, updated_by = 'rollback of migration 379', updated_at = now() WHERE id = 'public-procurement';
UPDATE aip_targets SET retired_at = coalesce(retired_at, now()) WHERE id = 'public-procurement';
