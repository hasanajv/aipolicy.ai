-- Experiments Lab: the inbox (case review) task, screening gates and the AI-only benchmark.
-- Screening gates: people who were ineligible, counted by reason. Nothing else about them is kept.
CREATE TABLE IF NOT EXISTS experiment_screenouts (
  experiment_id  uuid NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
  reason         text NOT NULL,
  pilot          boolean NOT NULL DEFAULT false,
  n              integer NOT NULL DEFAULT 0,
  PRIMARY KEY (experiment_id, reason, pilot)
);
-- Server-side timing of single screens (a case in an inbox task): when it was first shown and when it was submitted.
-- Keyed by a hash of the respondent's one-time token; rows are deleted when the answers are submitted (the durations
-- move into the response) and after a day otherwise.
CREATE TABLE IF NOT EXISTS experiment_steps (
  experiment_id  uuid NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
  token_hash     text NOT NULL,
  screen         text NOT NULL,
  shown_at       timestamptz NOT NULL DEFAULT now(),
  done_at        timestamptz,
  PRIMARY KEY (token_hash, screen)
);
CREATE INDEX IF NOT EXISTS experiment_steps_age_idx ON experiment_steps (shown_at);
-- The AI-only benchmark: every call of every run, with exactly what was asked of which model and exactly what came back.
CREATE TABLE IF NOT EXISTS experiment_ai_runs (
  id             bigserial PRIMARY KEY,
  experiment_id  uuid NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
  run_id         text NOT NULL,                 -- one press of "Run"
  question       text NOT NULL,                 -- the inbox question
  provider       text NOT NULL,
  model_asked    text NOT NULL,                 -- the model id that was requested
  model          text,                          -- the model id the provider reports having used
  temperature    double precision NOT NULL,
  language       text NOT NULL DEFAULT 'en',
  case_code      text NOT NULL,
  profile_code   text NOT NULL,
  decision       text,                          -- approve | deny (null when the output could not be parsed)
  confidence     integer,
  rationale      text,
  raw            text,                          -- the model's output, unchanged
  parse_ok       boolean NOT NULL DEFAULT false,
  error          text,                          -- call failed, or why parsing failed
  input_tokens   integer, output_tokens integer, cost_usd numeric,
  started_by     text NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS experiment_ai_runs_exp_idx ON experiment_ai_runs (experiment_id, run_id);
