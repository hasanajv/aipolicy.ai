-- 388: field-level provenance of backfilled values (Track B1 of docs/prompts/DATASET-EXCELLENCE-PLAN.md, 8 Dec 2026).
--
-- A backfill fills an EMPTY field of an existing record from the record's own source (or an official source for the same
-- instrument), with a short verbatim quotation, the source address, an archived copy where archive.org has one, and the
-- verdict of the independent check (pass, or verified_via_proxy when the official site refused automated access).
-- One row per filled field of one record: what was filled, from where, how it was checked, and which record version the
-- fill created (rec_versions.version). The record itself carries the value; this table carries its evidence.
-- A filled field is never overwritten by a backfill (the importer only fills empty fields), so (subject, field) is unique.
-- Every backfilled value is labelled "not yet reviewed by a person" until a person confirms it (reviewed_by/at).
--
-- Also: the Algorithm Register's "first published in the register" date (algo_systems.first_published), a source date
-- that some registers publish (Netherlands first_publication_dt, GOV.UK first published). It is not a source column of the
-- monthly refresh (algorithms/constants.ts SPEC_FIELDS), so a refresh never overwrites it.
-- Rollback: migrations/down/388_field_provenance.down.sql.
ALTER TABLE algo_systems ADD COLUMN IF NOT EXISTS first_published text;

CREATE TABLE IF NOT EXISTS rec_field_provenance (
  id             bigserial PRIMARY KEY,
  subject_type   text NOT NULL,                       -- the version subject: algo_systems, ia_assessments, ... (publishing/versions.ts)
  subject_id     text NOT NULL,
  field          text NOT NULL,
  value          text NOT NULL,                       -- the value as filled (text form)
  quote          text NOT NULL CHECK (char_length(btrim(quote)) >= 3),   -- short verbatim quotation from the source
  translation    text,                                -- aipolicy's translation of the quotation, where the source is not in English
  source_url     text NOT NULL CHECK (source_url ~* '^https?://'),       -- where the value was read (the proxy, for verified_via_proxy)
  archive_url    text CHECK (archive_url IS NULL OR archive_url ~* '^https?://'),
  archive_note   text,                                -- e.g. "archive.org reports no snapshot of this address"
  basis          text,                                -- where in the source the value stands
  check_result   text NOT NULL CHECK (check_result IN ('pass','verified_via_proxy')),
  official_url   text CHECK (official_url IS NULL OR official_url ~* '^https?://'),   -- verified_via_proxy: the official address readers can open
  proxy_name     text,                                -- verified_via_proxy: the proxy source by name
  check_note     text,
  checked_on     date,
  checked_by     text,
  retrieved      date,
  research_file  text NOT NULL,                       -- the research file (api/data/research-...) and its line id
  research_line  text NOT NULL,
  version        integer,                             -- the record version this fill created (rec_versions.version)
  imported_by    text NOT NULL,
  imported_at    timestamptz NOT NULL DEFAULT now(),
  reviewed_by    text,                                -- NULL: "not yet reviewed by a person"
  reviewed_at    timestamptz,
  CHECK (check_result <> 'verified_via_proxy' OR (official_url IS NOT NULL AND proxy_name IS NOT NULL)),
  UNIQUE (subject_type, subject_id, field)
);
CREATE INDEX IF NOT EXISTS rec_field_provenance_subject_idx ON rec_field_provenance (subject_type, subject_id);
CREATE UNIQUE INDEX IF NOT EXISTS rec_field_provenance_line_idx ON rec_field_provenance (research_file, research_line);
