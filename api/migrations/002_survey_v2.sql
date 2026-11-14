-- Survey v2: coded answers for research use.
--   * answers holds option CODES only (never labels, never free text), validated against the instrument.
--   * research_id is a random identifier used in exports. It is unrelated to ref/claim code, so an export row
--     cannot be linked back to a reporter's reference ID.
--   * contact_enc is encrypted like the narrative and destroyed by the retention job.
ALTER TABLE reports ADD COLUMN IF NOT EXISTS instrument_version text NOT NULL DEFAULT '1';
ALTER TABLE reports ADD COLUMN IF NOT EXISTS answers jsonb;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS meta jsonb;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS research_id uuid NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE reports ADD COLUMN IF NOT EXISTS contact_enc bytea;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS consent_share boolean NOT NULL DEFAULT false;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS consent_quote boolean NOT NULL DEFAULT false;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS consent_text_hash text;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS story_fingerprint text;
CREATE UNIQUE INDEX IF NOT EXISTS reports_research_id_idx ON reports (research_id);
CREATE INDEX IF NOT EXISTS reports_fingerprint_idx ON reports (story_fingerprint);

-- Who exported what, when (accountability for research data releases).
CREATE TABLE IF NOT EXISTS research_exports (
  id          bigserial PRIMARY KEY,
  scope       text NOT NULL CHECK (scope IN ('internal','external')),
  k           integer NOT NULL,
  row_count   integer NOT NULL,
  purpose     text NOT NULL,
  exported_at timestamptz NOT NULL DEFAULT now()
);
