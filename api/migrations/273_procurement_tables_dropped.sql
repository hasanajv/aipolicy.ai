-- The AI Procurement & Vendor Database is removed for good (owner decision of 25 November 2026:
-- docs/architecture/DECISIONS.md, "Clean-up before publication"). Migration 256 had retired it and kept its table and
-- code; the code is now deleted, so what only this database owned goes as well. A new database and an existing one end
-- the same: on a new database every statement below finds nothing to delete and drops an empty table.
--
--   1. Its records (candidates only: nothing of this database was ever published) are deleted from obs_records. Their
--      sources, events, links, history and changes go with them (obs_sources, obs_events, obs_links, obs_history,
--      obs_changes and pr_procurements all reference obs_records ON DELETE CASCADE).
--   2. Its record table pr_procurements (migration 075) is dropped. Nothing references it: no foreign key, no view.
--   3. Its links to registered sources (obs_dataset_sources) are deleted.
--   4. The sources that the code had registered for this database alone (origin 'code', datasets exactly
--      {procurement}: EU TED, UK Contracts Finder and Find a Tender, USAspending, SAM.gov, the OCDS publishers, the
--      commercial tender aggregators) are deleted: the code no longer lists them, so a new database never has them.
--      Their attempt and test records go with them (ON DELETE CASCADE); jobs, change records and record sources that
--      named one keep their row with the source emptied (ON DELETE SET NULL). A source that also feeds another dataset,
--      or that a person added, is kept and only loses 'procurement' from its list of datasets.
--
-- Left as they are, on purpose (the same in a new database and in an existing one):
--   * the row 'procurement' of ds_datasets, status 'retired', not public (migrations 042, 075, 256);
--   * the values 'pr_procurements' / 'procurement' in the allowed-value lists of rec_versions, ev_verification,
--     search_documents and reader_downloads (migration 075), and the relation HAS_ASSESSMENT of obs_links: lists only
--     ever grow, and no row can use them any more.
-- An existing database that had collected procurement candidates may keep rows about them in the shared layers
-- (record versions, review tasks, entity mentions, quality issues). No code reads them: every shared layer works per
-- defined dataset, and this dataset has no definition any more.
--
-- No rollback: the database would be rebuilt from migration 075 and the code in the Git history.

DELETE FROM obs_records WHERE dataset = 'procurement';
DROP TABLE IF EXISTS pr_procurements;
DELETE FROM obs_dataset_sources WHERE dataset = 'procurement';
DELETE FROM src_sources WHERE origin = 'code' AND datasets = ARRAY['procurement']::text[];
UPDATE src_sources SET datasets = array_remove(datasets, 'procurement'), updated_at = now() WHERE 'procurement' = ANY (datasets);
