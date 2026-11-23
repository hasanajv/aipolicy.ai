-- M8.5 (parts without public wording) — versioned, reproducible snapshot metadata per dataset (brief §16; docs/API.md §6).
--
-- ds_snapshots (migration 042) has been empty until now. A snapshot records, for one public dataset at one moment, the
-- MANIFEST of what was published: every published record's identifier and the time of its latest public change (for the
-- Bias Registry, aggregates only: counts, never a report), the record counts the dataset metadata shows, the data date and
-- the version of the data dictionary. The manifest is stored as the exact bytes that were hashed (`manifest`), so anyone
-- can fetch it (GET /v1/datasets/{id}/snapshots/{version}) and check its SHA-256 against `checksum`.
-- A snapshot is never changed or deleted once written (trigger below): versions are stable identifiers.
-- Idempotent; rollback: drop the trigger and the three columns (the table returns to its 042 shape).
ALTER TABLE ds_snapshots ADD COLUMN IF NOT EXISTS manifest text;
ALTER TABLE ds_snapshots ADD COLUMN IF NOT EXISTS data_as_of text;
ALTER TABLE ds_snapshots ADD COLUMN IF NOT EXISTS dictionary_version text;
DO $$ BEGIN
  ALTER TABLE ds_snapshots ADD CONSTRAINT ds_snapshots_checksum_sha256 CHECK (checksum IS NULL OR checksum ~ '^sha256:[0-9a-f]{64}$');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE ds_snapshots ADD CONSTRAINT ds_snapshots_version_format CHECK (version ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}(\.[0-9]{1,3})?$');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE INDEX IF NOT EXISTS ds_snapshots_dataset_idx ON ds_snapshots (dataset, created_at DESC);

CREATE OR REPLACE FUNCTION aip_ds_snapshots_refuse() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'a dataset snapshot is never changed or deleted: % on % is refused', TG_OP, TG_TABLE_NAME USING ERRCODE = 'insufficient_privilege';
END $$;
DROP TRIGGER IF EXISTS ds_snapshots_frozen ON ds_snapshots;
CREATE TRIGGER ds_snapshots_frozen BEFORE UPDATE OR DELETE ON ds_snapshots FOR EACH ROW EXECUTE FUNCTION aip_ds_snapshots_refuse();
