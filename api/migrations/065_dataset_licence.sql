-- M8.5 (part): data licence of the three public databases (owner decision of 18 November 2026,
-- docs/architecture/DECISIONS.md "Data licence").
--
-- aipolicy's own work (summaries and classifications, coding and derived fields, the database structure, codebooks and
-- data dictionaries) is licensed CC BY 4.0. Third-party content keeps its source's terms: Register entries keep each
-- source register's licence (algo_sources.licence, shown per source), quotations and official texts remain their
-- authors'. The scope note is the wording approved by the owner for the public pages (site content files
-- incident-map.json dash.use.licence, hub/ui.json dash.licence, hub/ui-register.json dash.licence), without "Licence:".
--
-- ds_datasets.licence (042) holds the SPDX identifier; the name, URL and scope note get their own columns.
-- The citation templates are filled live (src/modules/publishing/datasets.ts citationFor): {year} and {date} from the
-- dataset's own data date, {edition} = "version <v>, data as of <date>" (or "data as of <date>" when the dataset has
-- no version), {accessed} = the day of the request. No DOI is given (none has been registered).
--
-- Additive. A row is only filled where nothing was set yet (an edit made since 042 is never overwritten); the Law &
-- Standards citation of 042 is replaced only if it is still the 042 text.

ALTER TABLE ds_datasets ADD COLUMN IF NOT EXISTS licence_name text;
ALTER TABLE ds_datasets ADD COLUMN IF NOT EXISTS licence_url text;
ALTER TABLE ds_datasets ADD COLUMN IF NOT EXISTS licence_scope text;

UPDATE ds_datasets SET licence = 'CC-BY-4.0', licence_name = 'Creative Commons Attribution 4.0 International', licence_url = 'https://creativecommons.org/licenses/by/4.0/',
  licence_scope = $t$aipolicy's own work in this database (summaries, classifications, structure and codebook) is available under CC BY 4.0 — reuse with credit to aipolicy. Texts and data from other sources keep their own terms; see Sources.$t$,
  updated_by = 'migration 065', updated_at = now()
WHERE id IN ('incident-map', 'law-and-standards') AND licence IS NULL;

UPDATE ds_datasets SET licence = 'CC-BY-4.0', licence_name = 'Creative Commons Attribution 4.0 International', licence_url = 'https://creativecommons.org/licenses/by/4.0/',
  licence_scope = $t$aipolicy's own work in this database (summaries, classifications, structure and codebook) is available under CC BY 4.0 — reuse with credit to aipolicy. Entries copied from official registers keep each register's licence, listed under Sources.$t$,
  updated_by = 'migration 065', updated_at = now()
WHERE id = 'algorithm-register' AND licence IS NULL;

UPDATE ds_datasets SET citation = $t$aipolicy ({year}). AI Incident Map, {edition}. A Swiss-based research project. https://aipolicy.ai/registry/incident-map/ (accessed {accessed}).$t$,
  updated_by = 'migration 065', updated_at = now()
WHERE id = 'incident-map' AND citation IS NULL;

UPDATE ds_datasets SET citation = $t$aipolicy ({year}). Global Algorithm Register, {edition}. A Swiss-based research project. https://aipolicy.ai/intelligence-hub/algorithm-register/ (accessed {accessed}).$t$,
  updated_by = 'migration 065', updated_at = now()
WHERE id = 'algorithm-register' AND citation IS NULL;

UPDATE ds_datasets SET citation = $t$aipolicy ({year}). Global AI Law & Standards Database, {edition}. A Swiss-based research project. https://aipolicy.ai/intelligence-hub/law-and-standards/ (accessed {accessed}).$t$,
  updated_by = 'migration 065', updated_at = now()
WHERE id = 'law-and-standards' AND (citation IS NULL
  OR citation = $t$aipolicy.ai Intelligence Hub. Global AI Policy and Regulation Database, dataset version {version}, extracted {date}. https://aipolicy.ai/intelligence-hub/$t$);
