-- M2.2 Incident Map: the brief's remaining case fields (docs/INCIDENT-MAP.md "Brief fields"; brief §4 dataset 2).
--
--   region, city              where in the country, as the sources state it (the existing `place` stays as it is)
--   investigation_date        when an investigation or proceeding was opened (YYYY, YYYY-MM or YYYY-MM-DD, as precise as the source)
--   proceeding                the proceeding as the source names it (court or regulator file number, case name of the proceeding)
--   subject_position_date     the date of the organisation's response: the response TEXT is the existing `subject_position`
--                             (organisation's position, required while a matter is not established); M7.5's published
--                             responses (corr_responses) are a separate, consented public record and are not copied here
--   authority_entity_id       the court, regulator or inquiry body as a canonical entity (ent_entities), with its role
--   authority_role            court / regulator / inquiry / ombudsman / other
--
-- Editable in the admin like every other field (history, record versions). Additive: nullable columns, no existing row
-- changes. Public API and CSV/Excel get them only when the configuration centre's
-- `publication.incident_brief_fields_public` is on (off: the field labels are a DRAFT awaiting the owner); the CSV/Excel
-- columns are then added AT THE END.

ALTER TABLE im_cases ADD COLUMN IF NOT EXISTS region text CHECK (region IS NULL OR char_length(region) <= 200);
ALTER TABLE im_cases ADD COLUMN IF NOT EXISTS city text CHECK (city IS NULL OR char_length(city) <= 200);
ALTER TABLE im_cases ADD COLUMN IF NOT EXISTS investigation_date text CHECK (investigation_date IS NULL OR investigation_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$');
ALTER TABLE im_cases ADD COLUMN IF NOT EXISTS proceeding text CHECK (proceeding IS NULL OR char_length(proceeding) <= 600);
ALTER TABLE im_cases ADD COLUMN IF NOT EXISTS subject_position_date text CHECK (subject_position_date IS NULL OR subject_position_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$');
ALTER TABLE im_cases ADD COLUMN IF NOT EXISTS authority_entity_id text REFERENCES ent_entities(id);
ALTER TABLE im_cases ADD COLUMN IF NOT EXISTS authority_role text CHECK (authority_role IS NULL OR authority_role IN ('court','regulator','inquiry','ombudsman','other'));
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'im_cases_authority_with_role') THEN
    ALTER TABLE im_cases ADD CONSTRAINT im_cases_authority_with_role CHECK ((authority_entity_id IS NULL) = (authority_role IS NULL));
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS im_cases_authority_idx ON im_cases (authority_entity_id) WHERE authority_entity_id IS NOT NULL;
