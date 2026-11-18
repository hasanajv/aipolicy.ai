-- M6.8 — system health alerts (brief §14.10; docs/ADMIN-CONTROL-CENTRE.md §3).
--
-- The health page reads the real tables every time it is opened; nothing here is needed for it. sys_alerts keeps the
-- problems the "system-health" job found, so that an alert is e-mailed once when it appears (if the configuration
-- centre's notification settings say so) and is closed when the check passes again, instead of an e-mail every 15
-- minutes. One row per problem key (e.g. "job:worker:news", "audit:chain", "worker:stale").
-- Idempotent; rollback: drop the table (the health page does not read it for its figures).
CREATE TABLE IF NOT EXISTS sys_alerts (
  key            text PRIMARY KEY CHECK (length(key) BETWEEN 1 AND 200),
  category       text NOT NULL CHECK (category IN ('jobs','security','platform')),
  severity       text NOT NULL CHECK (severity IN ('critical','warning')),
  title          text NOT NULL,
  detail         text,
  first_seen_at  timestamptz NOT NULL DEFAULT now(),
  last_seen_at   timestamptz NOT NULL DEFAULT now(),
  resolved_at    timestamptz,                       -- NULL while the problem is present
  notified_at    timestamptz,                       -- when an e-mail went out for this occurrence (NULL: none sent)
  notified_count integer NOT NULL DEFAULT 0         -- recipients of that e-mail (addresses are never stored here)
);
CREATE INDEX IF NOT EXISTS sys_alerts_open_idx ON sys_alerts (category) WHERE resolved_at IS NULL;
