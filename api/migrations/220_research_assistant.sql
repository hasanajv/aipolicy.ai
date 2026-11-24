-- "Ask aipolicy" research assistant, guided mode (owner, 24 Nov 2026, finishing package item 9; brief §10;
-- docs/RESEARCH-ASSISTANT.md). Labelled "in build" everywhere (CLAUDE.md rule 4) and never part of a subscription.
--
--   ra_sessions      research sessions a signed-in READER chose to save: a title, the text they typed and their choices
--                    (databases, jurisdictions, sectors, years). This is the only place a research question is stored,
--                    and only because the reader pressed "Save". Deleted with the account (ON DELETE CASCADE) and on
--                    the reader's request. Staff screens show the number of saved sessions, never their content.
--   ra_usage_daily   counts only: one row per UTC day, event (mapped a question, showed results, exported, saved a
--                    session, AI answer given or refused) and dataset. No question text, no reader, no address, no
--                    filter value.
--   settings 'research_assistant.page'  {visible}: the administrators' switch that hides the page (the public API
--                    then answers 404 not_available, except a reader's own list and deletion of saved sessions).
--
-- Additive; nothing existing changes. The AI answering mode has its own task row (migration 221), switched off.

CREATE TABLE IF NOT EXISTS ra_sessions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES reader_users(id) ON DELETE CASCADE,
  title       text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  statement   text CHECK (statement IS NULL OR char_length(statement) <= 1000),
  choices     jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(choices) = 'object' AND octet_length(choices::text) <= 8000),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ra_sessions_user_idx ON ra_sessions (user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS ra_usage_daily (
  day      date NOT NULL,
  event    text NOT NULL CHECK (event IN ('plan','results','export_csv','export_xlsx','export_json','export_r','session_saved','session_deleted','answer','answer_refused')),
  dataset  text NOT NULL DEFAULT '' CHECK (dataset = '' OR dataset ~ '^[a-z][a-z0-9-]{1,40}$'),
  n        integer NOT NULL DEFAULT 0 CHECK (n >= 0),
  PRIMARY KEY (day, event, dataset)
);

INSERT INTO settings (key, value, updated_by) VALUES ('research_assistant.page', '{"visible": true}'::jsonb, 'migration 220')
ON CONFLICT (key) DO NOTHING;
