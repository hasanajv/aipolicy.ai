-- Rollback of migration 378 (Commitments Tracker). Run by hand; never deletes a record or a history entry (rows are
-- unpublished; the tables stay). Not read by the migration runner (it reads only api/migrations/*.sql).
DROP TRIGGER IF EXISTS ctr_publish_rules ON obs_records;
DROP FUNCTION IF EXISTS ctr_publish_rules();
UPDATE obs_records SET state = 'unpublished', state_reason = 'migration 378 rolled back', published_at = NULL, published_by = NULL, published_by_staff = NULL,
  approved_by_staff = NULL, approved_at = NULL, approval_basis = 'person', approval_decision = NULL, updated_at = now()
  WHERE dataset = 'commitments-tracker' AND state = 'published';
DROP TRIGGER IF EXISTS ctr_status_log ON ctr_promises;
DROP FUNCTION IF EXISTS ctr_status_log();
DROP TRIGGER IF EXISTS ctr_promise_status ON ctr_promises;
DROP FUNCTION IF EXISTS ctr_promise_status();
UPDATE ds_datasets SET status = 'retired', public = false, updated_by = 'rollback of migration 378', updated_at = now() WHERE id = 'commitments-tracker';
UPDATE aip_targets SET retired_at = coalesce(retired_at, now()) WHERE id = 'commitments-tracker';
