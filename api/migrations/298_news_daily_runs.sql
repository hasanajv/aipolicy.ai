-- aipolicy 2.0, Phase 4, WP4.3 — Mode A: daily AI news (docs/NEWS-DAILY.md; brief Part IV Mode A, Part III 6.1/6.3,
-- Part VI 6.3).
--
-- AI Policy News makes its AI calls (assessment, selection, writing, second review) in ONE daily window: up to five
-- verified articles a day, charged to the daily-news share (US$20 of the US$40 operational ledger) through the central
-- gateway. Crawling, rules and clustering stay frequent (no AI). Every day the window runs, one row here says what it
-- produced, what it cost and, when fewer than five, why (budget, not enough verified stories, duplicates, source
-- failures, AI switched off). The primary key on the day is what makes it ONE window a day.
--
-- Additive only: a new table and two settings rows (inserted only when absent; nothing existing is changed or deleted).
-- Rollback: DROP TABLE news_daily_runs; DELETE FROM settings WHERE key IN ('news.window','news.briefing') AND updated_by = 'migration 298'.
CREATE TABLE IF NOT EXISTS news_daily_runs (
  day              date PRIMARY KEY,                    -- UTC day; one window a day
  status           text NOT NULL DEFAULT 'running' CHECK (status IN ('running','completed','skipped','failed')),
  window_label     text NOT NULL,                       -- the configured window, e.g. '06:30 UTC'
  started_at       timestamptz NOT NULL DEFAULT now(),
  finished_at      timestamptz,
  triggered_by     text NOT NULL DEFAULT 'scheduler',
  target           integer NOT NULL DEFAULT 5 CHECK (target BETWEEN 0 AND 5),
  produced         integer NOT NULL DEFAULT 0 CHECK (produced >= 0),   -- drafts that passed the automatic checks (await an editor)
  held             integer NOT NULL DEFAULT 0,          -- written but held by the writer or failing a check (also await an editor)
  selected         integer NOT NULL DEFAULT 0,
  assessed         integer NOT NULL DEFAULT 0,
  candidates       integer NOT NULL DEFAULT 0,
  duplicates       integer NOT NULL DEFAULT 0,          -- stories set aside because they repeat a published or rejected story
  source_failures  integer NOT NULL DEFAULT 0,
  shortfall        text[] NOT NULL DEFAULT '{}',        -- ai_off · budget · not_enough_verified · duplicates · source_failures
  reason           text,                                -- the same in plain words, for the admin page
  ai_calls         integer NOT NULL DEFAULT 0,
  cost_usd         numeric(12,6) NOT NULL DEFAULT 0,
  budget_usd       numeric(12,6),                       -- what the window could spend at its start (daily limit and share left)
  stories          uuid[] NOT NULL DEFAULT '{}',
  detail           jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT news_daily_runs_shortfall_check CHECK (shortfall <@ ARRAY['ai_off','budget','not_enough_verified','duplicates','source_failures']::text[])
);
CREATE INDEX IF NOT EXISTS news_daily_runs_started_idx ON news_daily_runs (started_at DESC);

-- The window (UTC). Off-the-hour default, outside the busy hours; one window a day, at most five articles.
INSERT INTO settings (key, value, updated_by, updated_at) VALUES
  ('news.window', '{"hour": 5, "minute": 41, "maxArticles": 5, "lookbackDays": 60}'::jsonb, 'migration 298', now()),
  -- The Daily Briefing (a second daily AI product) stays OFF (audit §4; its task news.daily is switched off in 268).
  ('news.briefing', '{"enabled": false}'::jsonb, 'migration 298', now())
ON CONFLICT (key) DO NOTHING;
