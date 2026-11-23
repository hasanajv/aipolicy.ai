-- M4.7 AI task registry and limits (docs/AI-TASKS.md; brief §18 "AI never publishes, its outputs are kept apart").
--
--   ai_tasks       one row per AI task the code knows (the `task` name every call already carries into ai_runs). A row
--                  may set, per task: switched off, a model for the OpenAI provider, a cap on output tokens, a daily and
--                  a monthly spending limit and a daily call limit. Every column is NULL / true by default, so the seed
--                  changes NOTHING in behaviour: the owner's master control (ai.control: pause, daily and monthly
--                  ceiling for all AI together) stays the only limit until an administrator sets a task limit. A task
--                  name matches its row exactly or as a prefix ending at a dot ('intel.embed' covers 'intel.embed.records').
--   ai_task_history  every change of a row (previous and new values, person, reason): append-only.
--   ai_operations  AI OUTPUTS, kept apart from the records (an extraction, a draft, a suggested code): what was asked
--                  about (dataset, subject, field), the output as returned, prompt version, provider, model, the ai_runs
--                  row and the cost. The output is never edited; a person accepts or rejects it with a reason. Accepting
--                  an operation does NOT write anything into a record: the dataset's own reviewed flow does that.
--                  Nothing writes here while AI is paused (it is paused: AI stays off until the owner switches it on).
--
-- Additive; no existing row changes; the master control and its ceilings are not touched.

CREATE TABLE IF NOT EXISTS ai_tasks (
  task              text PRIMARY KEY CHECK (task ~ '^[a-z][a-z0-9_]*(\.[a-z0-9_]+)*$' AND char_length(task) <= 80),
  area              text NOT NULL,                       -- admin area of the work the task serves (news, hub, newsletter, experiments, incidents, …)
  label             text NOT NULL,
  automation_class  text NOT NULL DEFAULT 'B' CHECK (automation_class IN ('A','B','C')),   -- brief §18; AI output is never class A
  enabled           boolean NOT NULL DEFAULT true,       -- false: the task is refused (ai_unavailable); other tasks continue
  openai_model      text CHECK (openai_model IS NULL OR openai_model ~ '^[A-Za-z0-9._:-]{2,80}$'),
  max_output_tokens integer CHECK (max_output_tokens IS NULL OR max_output_tokens BETWEEN 100 AND 64000),
  daily_usd         numeric(10,4) CHECK (daily_usd IS NULL OR daily_usd >= 0),
  monthly_usd       numeric(12,4) CHECK (monthly_usd IS NULL OR monthly_usd >= 0),
  max_calls_per_day integer CHECK (max_calls_per_day IS NULL OR max_calls_per_day >= 0),
  note              text,
  updated_by        text,
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ai_task_history (
  id          bigserial PRIMARY KEY,
  task        text NOT NULL REFERENCES ai_tasks(task),
  previous    jsonb NOT NULL,
  next        jsonb NOT NULL,
  reason      text NOT NULL CHECK (char_length(btrim(reason)) >= 3),
  changed_by  text NOT NULL,
  changed_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_task_history_task_idx ON ai_task_history (task, changed_at DESC);

CREATE TABLE IF NOT EXISTS ai_operations (
  id             bigserial PRIMARY KEY,
  task           text NOT NULL,
  dataset        text,                                   -- ds_datasets id (or news, weekly, lab)
  subject_type   text CHECK (subject_type IS NULL OR subject_type ~ '^[a-z][a-z_]{2,40}$'),
  subject_id     text CHECK (subject_id IS NULL OR char_length(subject_id) <= 120),
  field          text CHECK (field IS NULL OR char_length(field) <= 80),
  output         jsonb NOT NULL,                         -- as returned by the model (after the schema check)
  prompt_version text,
  provider       text,
  model          text,
  ai_run_id      bigint REFERENCES ai_runs(id) ON DELETE SET NULL,
  cost_usd       numeric(12,6),
  state          text NOT NULL DEFAULT 'suggested' CHECK (state IN ('suggested','accepted','rejected','superseded')),
  decided_by     text,
  decided_at     timestamptz,
  decision_note  text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  -- A decision is a person's, with a reason; an open suggestion carries no decision.
  CONSTRAINT ai_operation_decided_by_a_person CHECK (
    (state IN ('suggested','superseded') AND decided_by IS NULL AND decided_at IS NULL)
    OR (state IN ('accepted','rejected') AND decided_by IS NOT NULL AND decided_at IS NOT NULL AND decision_note IS NOT NULL AND char_length(btrim(decision_note)) >= 3))
);
CREATE INDEX IF NOT EXISTS ai_operations_subject_idx ON ai_operations (subject_type, subject_id);
CREATE INDEX IF NOT EXISTS ai_operations_task_idx ON ai_operations (task, created_at DESC);
CREATE INDEX IF NOT EXISTS ai_operations_open_idx ON ai_operations (state) WHERE state = 'suggested';

-- The output and its provenance never change after insertion; only the decision columns may (once), and nothing is
-- deleted. Append-only history.
CREATE OR REPLACE FUNCTION aip_ai_operations_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'AI operations are kept: reject or supersede instead of deleting (ai_operations_kept)' USING ERRCODE = '23514';
  END IF;
  IF NEW.output IS DISTINCT FROM OLD.output OR NEW.task IS DISTINCT FROM OLD.task OR NEW.subject_type IS DISTINCT FROM OLD.subject_type
     OR NEW.subject_id IS DISTINCT FROM OLD.subject_id OR NEW.field IS DISTINCT FROM OLD.field OR NEW.prompt_version IS DISTINCT FROM OLD.prompt_version
     OR NEW.provider IS DISTINCT FROM OLD.provider OR NEW.model IS DISTINCT FROM OLD.model OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'An AI output is never edited (ai_operations_output_fixed)' USING ERRCODE = '23514';
  END IF;
  IF OLD.state IN ('accepted','rejected') AND NEW.state IS DISTINCT FROM OLD.state THEN
    RAISE EXCEPTION 'A decision on an AI output is final (ai_operations_decision_final)' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ai_operations_guard ON ai_operations;
CREATE TRIGGER ai_operations_guard BEFORE UPDATE OR DELETE ON ai_operations FOR EACH ROW EXECUTE FUNCTION aip_ai_operations_guard();

CREATE OR REPLACE FUNCTION aip_ai_task_history_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'The AI task history is append-only (ai_task_history_append_only)' USING ERRCODE = '23514';
END $$;
DROP TRIGGER IF EXISTS ai_task_history_guard ON ai_task_history;
CREATE TRIGGER ai_task_history_guard BEFORE UPDATE OR DELETE ON ai_task_history FOR EACH ROW EXECUTE FUNCTION aip_ai_task_history_guard();

-- The tasks the code makes calls for today (names as written to ai_runs). No limit is set: behaviour is unchanged.
INSERT INTO ai_tasks (task, area, label, automation_class, updated_by) VALUES
  ('news.assess',          'news',        'AIPolicy News: assess an item for the daily selection', 'B', 'migration 192'),
  ('news.daily',           'news',        'AIPolicy News: daily selection', 'B', 'migration 192'),
  ('news.write',           'news',        'AIPolicy News: draft an article (always to the editor)', 'B', 'migration 192'),
  ('news.verify',          'news',        'AIPolicy News: grounding check of a draft', 'B', 'migration 192'),
  ('news.image',           'news',        'AIPolicy News: illustration', 'B', 'migration 192'),
  ('news.embed',           'news',        'AIPolicy News: embeddings for related articles', 'B', 'migration 192'),
  ('intel.extract',        'hub',         'Law & Standards: extract a proposal from a document (always reviewed)', 'B', 'migration 192'),
  ('intel.verify',         'hub',         'Law & Standards: verification against the source', 'B', 'migration 192'),
  ('intel.search',         'hub',         'Law & Standards: search assistance', 'B', 'migration 192'),
  ('intel.ask',            'hub',         'Ask aipolicy (in build)', 'B', 'migration 192'),
  ('intel.briefing',       'hub',         'Law & Standards: briefings', 'B', 'migration 192'),
  ('intel.embed',          'hub',         'Law & Standards: embeddings for semantic search', 'B', 'migration 192'),
  ('weekly.select',        'newsletter',  'AIPolicy Weekly: select items', 'B', 'migration 192'),
  ('weekly.section',       'newsletter',  'AIPolicy Weekly: draft a section', 'B', 'migration 192'),
  ('weekly.write',         'newsletter',  'AIPolicy Weekly: draft the edition', 'B', 'migration 192'),
  ('experiments.summary',  'experiments', 'Research Lab: summaries of open answers', 'B', 'migration 192'),
  ('experiments.arm2',     'experiments', 'Research Lab: model benchmark arm (raw calls, recorded as made)', 'B', 'migration 192'),
  ('incidents.draft',      'incidents',   'Incident Map: structured draft from a candidate''s source (M2.4; not built while AI is off)', 'B', 'migration 192'),
  ('register.suggest',     'hub',         'Algorithm Register: suggested codes, shown only as suggestions (M2.10; not built while AI is off)', 'B', 'migration 192')
ON CONFLICT (task) DO NOTHING;
