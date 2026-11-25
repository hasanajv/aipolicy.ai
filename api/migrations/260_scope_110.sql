-- Owner decision 25 Nov 2026: one scope figure everywhere, "110+ jurisdictions in scope" (Changelog v1.14.31).
-- Keeps /v1/datasets equal to the site text (api/test/datasets.test.ts). Only rows that still hold the earlier text change.
UPDATE ds_datasets SET coverage = $t$A living database, updated monthly, built to cover 110+ jurisdictions in scope.$t$, updated_by = 'migration 260', updated_at = now()
  WHERE id = 'law-and-standards' AND coverage = $t$A living database, updated monthly, built to cover 100+ jurisdictions in scope.$t$;
