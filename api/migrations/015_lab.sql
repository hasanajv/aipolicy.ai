-- Experiments Lab: fieldwork tracking, data quality, private preview links, published results.
ALTER TABLE experiment_responses ADD COLUMN IF NOT EXISTS quality text[] NOT NULL DEFAULT '{}';   -- speeder, straightline, failed_check
ALTER TABLE experiment_responses ADD COLUMN IF NOT EXISTS source text;                             -- recruitment link code (newsletter, app, …)
ALTER TABLE experiment_responses ADD COLUMN IF NOT EXISTS code text;                               -- short random respondent label (R-7K2M), not linkable to a person
CREATE INDEX IF NOT EXISTS experiment_responses_code_idx ON experiment_responses (experiment_id, code);

-- Anonymous counts of people who started (per day, version and link), to measure completion.
CREATE TABLE IF NOT EXISTS experiment_starts (
  experiment_id  uuid NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
  condition      text NOT NULL,
  day            date NOT NULL DEFAULT current_date,
  source         text NOT NULL DEFAULT 'direct',
  n              integer NOT NULL DEFAULT 0,
  PRIMARY KEY (experiment_id, condition, day, source)
);

ALTER TABLE experiments ADD COLUMN IF NOT EXISTS preview_key text;             -- private link to try the study before launch (revocable)
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS results_public boolean NOT NULL DEFAULT false;
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS results_summary text NOT NULL DEFAULT '';
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS results_published_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS experiments_preview_key_idx ON experiments (preview_key) WHERE preview_key IS NOT NULL;
