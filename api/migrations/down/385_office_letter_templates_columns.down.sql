-- Rollback of migration 385. Run by hand; not read by the migration runner.
-- Nothing to undo: the three columns are part of migration 382 as it stands; dropping them would break the office
-- lookup's letter templates. Kept empty on purpose.
SELECT 1;
