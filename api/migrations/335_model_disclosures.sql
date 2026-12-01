-- Model Disclosure tracker (Frontier AI & Models observatory, step 2, 1 Dec 2026; docs/OBSERVATORIES.md §31).
-- For a model release: WHAT THE DEVELOPER PUBLISHED, as facts with their sources — the model or system card (the existing
-- aim_models.model_card_url), the training compute as stated, safety / dangerous-capability evaluation results as stated
-- (and the domains they cover: biology, cybersecurity, autonomy), external or government pre-deployment testing as stated,
-- a reference to the developer's safety framework, the licence (the existing aim_models.licence_stated) and the legal
-- regimes the developer says apply. No score, no ranking, no aggregation (a count per item at most).
--
-- The disclosure facts ATTACH TO THE MODEL RECORD (owner rule "no repetition": no parallel list). A fact is recorded only
-- with the source that states it and the source's words (aim_disclosure_with_source). An item without a stated fact reads
-- "not found in the developer's published materials we checked, as of <disclosure_checked_on>" — and only once a person (or
-- the verified backfill) has checked them: disclosure_materials lists the addresses read, disclosure_unread the ones
-- linked but not read (e.g. a PDF above the collector's size limit), so the public sees what "not found" rests on.
--
-- Also: the title-cleanup rule (listing-title.ts cleanTitle) applied once to the newsroom candidates collected before it:
-- the source title loses page clutter ("Read post :", a site suffix) and the text AS FETCHED is kept as the source quote.
--
-- No AI. Rollback: ALTER TABLE aim_models DROP CONSTRAINT aim_disclosure_with_source, DROP CONSTRAINT aim_eval_domains_known,
-- then DROP COLUMN for each column below (the cleaned source titles keep their original in obs_sources.quote).

ALTER TABLE aim_models
  ADD COLUMN IF NOT EXISTS disclosure_checked_on       text CHECK (disclosure_checked_on IS NULL OR disclosure_checked_on ~ '^\d{4}-\d{2}-\d{2}$'),
  ADD COLUMN IF NOT EXISTS disclosure_materials        text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS disclosure_unread           text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS compute_stated              text,
  ADD COLUMN IF NOT EXISTS compute_source_url          text,
  ADD COLUMN IF NOT EXISTS evals_stated                text,
  ADD COLUMN IF NOT EXISTS evals_domains               text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS evals_source_url            text,
  ADD COLUMN IF NOT EXISTS external_testing_stated     text,
  ADD COLUMN IF NOT EXISTS external_testing_source_url text,
  ADD COLUMN IF NOT EXISTS framework_stated            text,
  ADD COLUMN IF NOT EXISTS framework_source_url        text,
  ADD COLUMN IF NOT EXISTS legal_regimes_stated        text,
  ADD COLUMN IF NOT EXISTS legal_regimes_source_url    text;

DO $$ BEGIN
  ALTER TABLE aim_models ADD CONSTRAINT aim_eval_domains_known CHECK (evals_domains <@ ARRAY['bio','cyber','autonomy','other']::text[]);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE aim_models ADD CONSTRAINT aim_disclosure_with_source CHECK (
        (compute_stated IS NULL OR compute_source_url IS NOT NULL)
    AND (evals_stated IS NULL OR evals_source_url IS NOT NULL)
    AND (cardinality(evals_domains) = 0 OR evals_stated IS NOT NULL)
    AND (external_testing_stated IS NULL OR external_testing_source_url IS NOT NULL)
    AND (framework_stated IS NULL OR framework_source_url IS NOT NULL)
    AND (legal_regimes_stated IS NULL OR legal_regimes_source_url IS NOT NULL));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE INDEX IF NOT EXISTS aim_models_disclosure_idx ON aim_models (disclosure_checked_on) WHERE disclosure_checked_on IS NOT NULL;

-- Title cleanup of the newsroom candidates collected before the rule (the fetched text is kept as the quote).
UPDATE obs_sources x SET quote = coalesce(x.quote, x.title),
       title = btrim(regexp_replace(regexp_replace(x.title, '^\s*(read|view|see)\s+(the\s+)?(post|story|article|more|announcement)\s*[:\-–—|·>]+\s*', '', 'i'),
                                    '\s+[|\\]\s*(OpenAI|Anthropic|Google[^|\\]*|Meta[^|\\]*|Microsoft[^|\\]*|Mistral AI|xAI|SpaceX Super Intelligence|Cohere[^|\\]*|NVIDIA[^|\\]*|IBM[^|\\]*|AWS[^|\\]*)\s*$', '', 'i'))
 WHERE x.record_id IN (SELECT id FROM obs_records WHERE dataset IN ('ai-models','observatory-developments'))
   AND x.title ~* ('^\s*(read|view|see)\s+(the\s+)?(post|story|article|more|announcement)\s*[:\-–—|·>]|\s[|\\]\s*(OpenAI|Anthropic|Google|Meta|Microsoft|Mistral AI|xAI|SpaceX Super Intelligence|Cohere|NVIDIA|IBM|AWS)');
