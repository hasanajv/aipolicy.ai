-- Rollback of migration 384 (risk profile link checks). Run by hand; not read by the migration runner.
-- The verdicts are kept (never deleted): only the guard is removed, so a person can archive the table first.
DROP TRIGGER IF EXISTS rp_link_checks_keep ON rp_link_checks;
DROP FUNCTION IF EXISTS rp_link_checks_keep();
