-- Licence of the Bias Registry's published aggregate statistics (owner decision of 18 November 2026, "Data licence",
-- docs/architecture/DECISIONS.md: "when its aggregate statistics go public they follow the same CC BY 4.0 rule";
-- recorded with the database placement and finishing package of 24 November 2026, item 2).
--
-- The licence covers the published aggregate tables only (GET /v1/registry/stats and /v1/registry/aggregates.*: counts
-- and shares, small counts withheld). Individual reports are never published, under any licence. Nothing becomes public
-- through this migration: the publication threshold and the consent rules are unchanged.
-- Read by GET /v1/datasets, the data dictionary (/v1/registry/dictionary.json), the aggregate downloads (Link header,
-- the JSON's `licence`, the Excel "Read me" and the R package's README).
--
-- Additive. Only fills a row that has no licence yet (an edit made by a person is never overwritten).
-- Rollback: UPDATE ds_datasets SET licence = NULL, licence_name = NULL, licence_url = NULL, licence_scope = NULL
--           WHERE id = 'bias-registry' AND updated_by = 'migration 230';

UPDATE ds_datasets SET licence = 'CC-BY-4.0', licence_name = 'Creative Commons Attribution 4.0 International', licence_url = 'https://creativecommons.org/licenses/by/4.0/',
  licence_scope = $t$aipolicy's published aggregate statistics of the Bias Registry (counts and shares, never a single report) are available under CC BY 4.0 — reuse with credit to aipolicy. Individual reports are never published, under any licence.$t$,
  updated_by = 'migration 230', updated_at = now()
WHERE id = 'bias-registry' AND licence IS NULL;
