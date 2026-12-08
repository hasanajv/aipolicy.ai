-- Rollback of migration 383 (debates, bills, compare proposals, key texts). Run by hand; not read by the migration runner.
-- The records and their history are kept (never deleted): only the views and guards are removed, so a person can archive
-- the tables first. The site hides the pages by itself when site/src/content/debates-live.json has empty lists.
DROP VIEW IF EXISTS p10_bill_steps;
DROP VIEW IF EXISTS p10_bills;
DROP TRIGGER IF EXISTS p10_items_no_delete ON p10_items;
DROP TRIGGER IF EXISTS p10_items_frozen ON p10_items;
DROP TRIGGER IF EXISTS p10_history_no_delete ON p10_history;
