-- Reverses 388: drops the field-level provenance table and the Register's first_published column.
-- The values a backfill filled into other columns stay (they are record values with their own versions).
DROP TABLE IF EXISTS rec_field_provenance;
ALTER TABLE algo_systems DROP COLUMN IF EXISTS first_published;
