-- AI Law Provision Matrix, changes over time (S2), package P1: the mirror check is switched on.
-- Design: docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md §2.2 (lpm_cells_mirror), §2.4. Data only: one setting.
--
-- From package P1 on, store.ts writes every published answer through the ledger (lpm_cell_versions): updateCell on a
-- published answer publishes a `correction` version with its corrections-log entry, decideCells('approve') publishes a
-- `first_coding` (or a correction when the answer was published before on that text), and lpm_cells mirrors the row in
-- the same transaction. So the deferred check of migration 367 can hold: a writer that skips the ledger fails at commit.
--
-- The switch is set here only where it already holds: the data move of migration 368 has run (text versions exist) and
-- every published cell has its matching ledger row (migration 367's own trigger refuses the switch otherwise). On a
-- database where the move has not run yet, the release step `text-versions-backfill` switches it on right after the move
-- (api/src/jobs/law-text-versions-backfill.ts). It is never switched off again (rollback: DROP TRIGGER lpm_cells_mirror
-- ON lpm_cells).
UPDATE lpm_settings SET ledger_mirror = true
 WHERE id AND NOT ledger_mirror
   AND EXISTS (SELECT 1 FROM lpm_text_versions)
   AND NOT EXISTS (SELECT 1 FROM lpm_cells_unmirrored());
