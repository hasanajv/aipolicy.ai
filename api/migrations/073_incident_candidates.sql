-- M2.3: Incident Map discovery de-duplicated against existing cases, and manual-source submission in the admin panel.
--
--   origin               'feed' (the monthly intake) or 'manual' (a person submitted an address or uploaded a document)
--   document_id          the stored document (doc_documents) behind the candidate: the feed item's page is not
--                        fetched by the intake, so this is set for manual submissions
--   possible_duplicates  [{kind, case_id | candidate_id, detail}] found when the candidate was taken in: the same
--                        normalised title, or the same deployer within the date window. An exact match (the same address,
--                        the same normalised address, the same stored document) creates no candidate at all.
--   submitted_by, note   who submitted a manual candidate and why
-- A candidate is never published: promoting one starts a case in the state "candidate" (unchanged rule).
ALTER TABLE im_candidates ADD COLUMN IF NOT EXISTS origin              text NOT NULL DEFAULT 'feed';
DO $$ BEGIN
  ALTER TABLE im_candidates ADD CONSTRAINT im_candidates_origin_check CHECK (origin IN ('feed','manual'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
ALTER TABLE im_candidates ADD COLUMN IF NOT EXISTS document_id         uuid REFERENCES doc_documents(id) ON DELETE SET NULL;
ALTER TABLE im_candidates ADD COLUMN IF NOT EXISTS possible_duplicates jsonb NOT NULL DEFAULT '[]';
ALTER TABLE im_candidates ADD COLUMN IF NOT EXISTS submitted_by        text;
ALTER TABLE im_candidates ADD COLUMN IF NOT EXISTS note                text;
CREATE INDEX IF NOT EXISTS im_candidates_url_key_idx ON im_candidates (aip_url_key(url));
CREATE INDEX IF NOT EXISTS im_sources_url_key_idx ON im_sources (aip_url_key(url));
