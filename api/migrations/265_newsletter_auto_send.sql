-- aipolicy Monthly is sent automatically (owner decision of 25 Nov 2026: "100% automated"; docs/AIPOLICY-MONTHLY.md §0.5).
--
-- After a monthly update has finished and the owner has decided every database of it, the edition is drafted from
-- published records and the month's published news (template, no AI), checked by the existing public check, and SENT on
-- the configured day and time to confirmed subscribers once the review window (default 48 hours) has passed. During the
-- window the owner can open, edit, pause or cancel it. The manual approval of an exact version stays available.
--
--   newsletter_auto_sends   one row per automatically drafted edition: the time the draft was ready, its state
--                           (waiting, paused, cancelled, sent, held) with who changed it and why, and the outcome.
--   settings newsletter.schedule gains autoSend (default true), reviewHours (default 48) and sendDay (null = the first
--                           send time after the window); defaults apply in code (weekly/settings.ts), no row is rewritten.
--
-- Idempotent; rollback: DROP TABLE newsletter_auto_sends (editions are then sent only after a manual approval).
CREATE TABLE IF NOT EXISTS newsletter_auto_sends (
  edition_id   uuid PRIMARY KEY REFERENCES newsletter_editions(id) ON DELETE CASCADE,
  run_id       bigint REFERENCES mu_runs(id) ON DELETE SET NULL,
  drafted_at   timestamptz NOT NULL DEFAULT now(),
  state        text NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting','paused','cancelled','sent','held')),
  note         text,
  changed_by   text,
  changed_at   timestamptz,
  sent_at      timestamptz,
  outcome      jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS newsletter_auto_sends_state_idx ON newsletter_auto_sends (state);
