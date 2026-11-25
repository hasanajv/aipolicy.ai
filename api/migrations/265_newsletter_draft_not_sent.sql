-- aipolicy Monthly: drafted automatically, published only by the owner (owner decision of 25 Nov 2026: "newsletter can be
-- produced automatically after the dataset updates, but I need to be able to read and edit and then publish it from
-- admin"; docs/AIPOLICY-MONTHLY.md §0.5; docs/architecture/DECISIONS.md).
--
-- This replaces an earlier, never deployed version of migration 265 (file 265_newsletter_auto_send.sql) that sent the
-- draft by itself after a review window. That is withdrawn: nothing is ever sent without the owner's approval of one
-- exact version and the send from the admin. The record of automatically drafted editions stays where it has been since
-- migration 245: newsletter_auto_drafts (run_id, edition_id, outcome, at = when it was drafted).
--
-- Safe on a database where the earlier 265 already ran (the local preview database) and a no-op elsewhere:
--   newsletter_auto_sends          dropped (no row of it was ever used outside the preview database)
--   settings newsletter.schedule   the keys autoSend, reviewHours and sendDay are removed if a save stored them
--   schema_migrations              the earlier file's record is removed, so the records match the files shipped
-- Idempotent. Rollback: none needed (nothing here holds data that is still used).
DROP TABLE IF EXISTS newsletter_auto_sends;
UPDATE settings SET value = value - 'autoSend' - 'reviewHours' - 'sendDay', updated_by = 'migration 265', updated_at = now()
  WHERE key = 'newsletter.schedule' AND (value ? 'autoSend' OR value ? 'reviewHours' OR value ? 'sendDay');
DELETE FROM schema_migrations WHERE version = '265_newsletter_auto_send.sql';
