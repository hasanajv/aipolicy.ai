-- Rollback of migration 382 (office lookup and chart embeds). Run by hand; not read by the migration runner.
-- The index, its change log, the templates and the embed counts are kept (never deleted): only the guards are removed and
-- the tool is switched off, so a person can archive the tables first.
UPDATE ofl_state SET live = false, updated_at = now();
UPDATE ofl_letter_templates SET status = 'offline', status_reason = 'migration 382 rolled back', updated_at = now() WHERE status <> 'offline';
DROP TRIGGER IF EXISTS ofl_template_live ON ofl_letter_templates;
DROP TRIGGER IF EXISTS ofl_bodies_no_delete ON ofl_bodies;
DROP TRIGGER IF EXISTS ofl_changes_no_delete ON ofl_changes;
DROP TRIGGER IF EXISTS ofl_templates_no_delete ON ofl_letter_templates;
