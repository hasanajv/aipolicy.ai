-- Experiments Lab: a study's plan (planned dates, who can take part, announced as upcoming), the owner's launch
-- checklist, explicit consent refusals, and anonymous counts of how far respondents get (drop-off by screen).
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS scientific_title text NOT NULL DEFAULT '';     -- the full academic title (the public title stays short)
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS eligibility text NOT NULL DEFAULT '';          -- who can take part, shown on cards and the study page
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS duration_text text NOT NULL DEFAULT '';        -- e.g. "8 to 10 minutes"; empty = "About N min"
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'en';
-- Plans, not automation: nothing launches or closes by itself on these dates.
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS planned_soft_on date;
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS planned_full_on date;
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS planned_close_on date;
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS announce_upcoming boolean NOT NULL DEFAULT false;   -- show publicly as "upcoming" before the full launch
-- Things only the owner can confirm (ethics approval, data protection …): [{ id, text, done, by, at }]. All must be ticked before a launch.
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS launch_checklist jsonb NOT NULL DEFAULT '[]';

-- People who chose "I do not agree" on the consent screen: a count only, nothing else is kept.
ALTER TABLE experiment_starts ADD COLUMN IF NOT EXISTS declined integer NOT NULL DEFAULT 0;

-- How many respondents reached each screen (anonymous counts; pilot kept apart).
CREATE TABLE IF NOT EXISTS experiment_screens (
  experiment_id  uuid NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
  screen         text NOT NULL,              -- 'agreed', a question id, or '<question id>#<task>' inside a choice game
  pilot          boolean NOT NULL DEFAULT false,
  n              integer NOT NULL DEFAULT 0,
  PRIMARY KEY (experiment_id, screen, pilot)
);
