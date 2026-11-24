-- The AI Procurement & Vendor Database is removed from the public platform (owner decision of 24 November 2026:
-- "delete the Procurement & Vendor database", no records had been collected; docs/architecture/DECISIONS.md;
-- Changelog v1.14.24). Its row is set to 'retired' and not public: GET /v1/datasets no longer lists it, every public
-- route of /v1/procurement answers 404 (routes/observatory.ts: a dataset that is not 'in_development' has no public
-- routes), and the intelligence layer, the coverage view, the source registry and the research assistant leave it out
-- (they read only public datasets). Nothing is dropped: its tables, code, collectors and texts stay, dormant.
--
-- Rollback (the database returns once it has records checked against their sources):
--   UPDATE ds_datasets SET status = 'in_development', public = true, updated_by = 'rollback of migration 256', updated_at = now()
--   WHERE id = 'procurement';

UPDATE ds_datasets SET status = 'retired', public = false, updated_by = 'migration 256', updated_at = now()
WHERE id = 'procurement';
