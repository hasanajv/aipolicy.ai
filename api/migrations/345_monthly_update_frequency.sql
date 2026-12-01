-- Update-frequency metadata (owner decision of 1 Dec 2026, docs/WORDING-PACK-HOME-2.md §12, item 8): Enforcement,
-- Impact Assessments and Evaluations are updated in the monthly cycle, as their public pages and the Databases cards
-- say ("Updates: Monthly"). Their ds_datasets.update_frequency still read 'weekly' (migrations 067, 105, 120), so
-- GET /v1/datasets and the pages disagreed. Additive UPDATE only: no other column, no record, no publication state.
--
-- Rollback: UPDATE ds_datasets SET update_frequency = 'weekly' WHERE id IN ('enforcement','impact-assessments','evaluations');

UPDATE ds_datasets SET update_frequency = 'monthly'
 WHERE id IN ('enforcement', 'impact-assessments', 'evaluations')
   AND update_frequency IS DISTINCT FROM 'monthly';
