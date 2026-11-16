-- External policy databases used as a discovery index (first: the EC-OECD STIP Compass survey, the data behind the
-- national AI policies on OECD.AI). Admin-only: entries point the crawler at the official pages they list; the Hub's own
-- records are built from those primary sources. Their descriptions are not republished (reuse terms to be confirmed).
CREATE TABLE IF NOT EXISTS intel_external_refs (
  id               bigserial PRIMARY KEY,
  source           text NOT NULL,                      -- oecd_stip
  external_id      text NOT NULL,                      -- the initiative's URI in the source
  country          text REFERENCES countries(code),
  jurisdiction     text,                               -- as given (e.g. BEVLG for Flanders)
  name_en          text,
  name_original    text,
  instrument_types text[] NOT NULL DEFAULT '{}',
  start_year       text,
  end_year         text,
  responsible      text,
  links            text[] NOT NULL DEFAULT '{}',
  tags             text[] NOT NULL DEFAULT '{}',
  source_modified  text,
  survey_year      text,
  record_id        uuid REFERENCES intel_records(id) ON DELETE SET NULL,   -- the Hub record it corresponds to, once verified
  imported_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source, external_id)
);
CREATE INDEX IF NOT EXISTS intel_external_refs_country_idx ON intel_external_refs (source, country);
ALTER TABLE intel_documents ADD COLUMN IF NOT EXISTS external_ref_id bigint REFERENCES intel_external_refs(id) ON DELETE SET NULL;
ALTER TABLE intel_jobs DROP CONSTRAINT IF EXISTS intel_jobs_type_check;
ALTER TABLE intel_jobs ADD CONSTRAINT intel_jobs_type_check CHECK (type IN ('crawl_source','process_document','discover','discover_sources','import_external','recheck','embed','coverage','briefing'));
