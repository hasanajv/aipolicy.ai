-- 386: citations name the platform "AIPolicy" as author (owner decision 4 of 8 Dec 2026, "citation should name aipolicy
-- platform, not people"; docs/prompts/OWNER-DECISIONS-2026-12-08.md). Every citation template of ds_datasets reads
-- "AIPolicy ({year}). <dataset name>, {edition}. <URL> (accessed {accessed})." ({edition} = version and date of the data).
-- The descriptor "A Swiss-based research project." is left out of the citation (it stays on the About and method pages).
-- Licences: every dataset with a citation is CC BY 4.0 already (Where to turn 377, Commitments Tracker 378, Public
-- Procurement 379 included); set here as well wherever one is still empty, so no published dataset is without one.
-- Only the template text changes; no record is touched or removed.
UPDATE ds_datasets
   SET citation = replace('AIPolicy (' || substr(citation, 11), ' A Swiss-based research project.', ''),
       updated_at = now(), updated_by = 'migration 386'
 WHERE citation LIKE 'aipolicy (%';
UPDATE ds_datasets
   SET licence = 'CC-BY-4.0', licence_name = 'Creative Commons Attribution 4.0 International',
       licence_url = 'https://creativecommons.org/licenses/by/4.0/', updated_at = now(), updated_by = 'migration 386'
 WHERE licence IS NULL AND citation IS NOT NULL;
