-- Owner decision of 18 November 2026, evening (docs/architecture/DECISIONS.md, "Procurement decisions", item 1):
-- the AI Enforcement & Litigation Tracker and the AI Procurement & Vendor Database are listed on the website like the
-- existing databases. Their draft wording (site/src/content/enforcement.json, procurement.json) is approved by that
-- instruction. Records still appear only after a person has checked and published them; nothing here publishes one.
--
--   * public = true: listed by GET /v1/datasets (status stays 'in_development'; the rollback is unchanged: status
--     'planned' makes every public route answer 404, and the constraint ds_datasets_planned_not_public then needs
--     public = false as well).
--   * The internal "Planned (brief §4.x)…" descriptions are replaced by the approved page texts, verbatim
--     (explorer.description as the description, common.devNote as the coverage; test/datasets.test.ts checks them).
--   * The tracker's public name is the one on its pages ("AI Enforcement & Litigation Tracker"); its citation follows.
-- Only rows still carrying the values of 042/067/075 are changed, so an edit made in the admin is never overwritten.

UPDATE ds_datasets SET public = true,
  name = CASE WHEN name = 'AI Regulatory Enforcement & Litigation Tracker' THEN 'AI Enforcement & Litigation Tracker' ELSE name END,
  description = CASE WHEN description IS NULL OR description LIKE 'Planned (brief%' THEN 'Regulatory enforcement and court cases concerning AI systems, with official sources and procedural status. In development.' ELSE description END,
  coverage = coalesce(coverage, 'The tracker is in development. It lists only actions that a person has checked against their official sources and published. It is not a complete list.'),
  citation = replace(citation, 'AI Regulatory Enforcement & Litigation Tracker', 'AI Enforcement & Litigation Tracker'),
  updated_by = 'migration 110', updated_at = now()
WHERE id = 'enforcement' AND status = 'in_development';

UPDATE ds_datasets SET public = true,
  description = CASE WHEN description IS NULL OR description LIKE 'Planned (brief%' THEN 'Public procurement of AI systems and services, with stages, suppliers, values and disclosed clauses, each with its source. In development.' ELSE description END,
  coverage = coalesce(coverage, 'The database is in development. It lists only procurement records that a person has checked against their sources and published. It is not a complete list.'),
  updated_by = 'migration 110', updated_at = now()
WHERE id = 'procurement' AND status = 'in_development';

-- Decision item 4 (SAM.gov: include). The link made by the procurement step (075 era) had collection off; it is
-- switched on here only while it is still as that step left it (a person's change is kept). Nothing is requested
-- until the owner stores the api.data.gov key in the configuration centre: the collector reads it with
-- resolveSecret('api_data_gov_key') (the API_DATA_GOV_KEY environment variable wins) and skips the source without it.
UPDATE obs_dataset_sources SET collect = true, note = 'included — switches on when the owner stores the api.data.gov key in the configuration centre'
WHERE dataset = 'procurement' AND source_id = 'us-sam-opportunities-api' AND NOT collect AND added_by = 'procurement sources';
-- Decision items 2 and 3 (Rwanda, Prozorro, Kenya PPRA, Croatia: include). Their registry rows follow from the code
-- definitions at the next sources-sync; the dataset links' notes are brought up to date here.
UPDATE obs_dataset_sources SET note = CASE source_id
    WHEN 'rw-rppa-ocds' THEN 'OCDS bulk file, read by a person; records keep CC BY-NC-SA 4.0 (shown per record and in downloads)'
    ELSE 'OCDS bulk file, read by a person; licence not stated by the publisher (shown per record)' END
WHERE dataset = 'procurement' AND source_id IN ('rw-rppa-ocds','ua-prozorro-ocds','ke-ppra-ocds','hr-narodne-novine-ocds') AND note LIKE 'not collected:%';
