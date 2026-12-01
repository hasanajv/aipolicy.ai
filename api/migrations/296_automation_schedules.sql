-- aipolicy 2.0 Phase 4, WP4.1 — operating modes and schedules (brief Part IV, Part V 5.2–5.4; docs/AUTOMATION.md §2).
--
--   auto_schedules         the frequency of each database, observatory, source, agent, collector job and analytical
--                          workflow. A missing row means the default: "monthly" = inside the monthly cycle (mode B) for
--                          everything that is not daily news. Rows are written when a frequency is changed or an interim
--                          run starts (last_run_at).
--   auto_schedule_changes  every proposed change with the cost estimate shown at the time. A change that runs something
--                          more often (or costs more) waits for a Super Administrator's confirmation; one that does not
--                          fit the remaining budget is refused (and recorded). Nothing is ever deleted.
--   ai_ledger_entries      new state 'held': the ONE budget reservation of a monthly cycle (never expired by the 15-minute
--                          rule of a single request, never settled by a request; released at the cycle's shutdown), and
--                          the attribution of every request made during a cycle (cycle_id, cycle_stage).
--   settings               automation.cycle: the cycle's day and hour (UTC) and the site rebuild hook; the schedule is
--                          OFF until the owner turns it on. AI itself stays paused (ai.control) whatever this says.
-- Idempotent. Rollback: drop the two tables and the two columns; the 'held' state can be removed once no row uses it.
CREATE TABLE IF NOT EXISTS auto_schedules (
  target_type  text NOT NULL CHECK (target_type IN ('database','observatory','source','agent','job','workflow')),
  target_id    text NOT NULL CHECK (char_length(target_id) BETWEEN 1 AND 200),
  frequency    text NOT NULL DEFAULT 'monthly' CHECK (frequency IN ('manual','monthly','biweekly','weekly','daily','custom')),
  custom_days  integer CHECK (custom_days IS NULL OR custom_days BETWEEN 1 AND 366),
  last_run_at  timestamptz,
  updated_by   text,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (target_type, target_id),
  CHECK (frequency <> 'custom' OR custom_days IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS auto_schedule_changes (
  id                    bigserial PRIMARY KEY,
  target_type           text NOT NULL,
  target_id             text NOT NULL,
  target_label          text,
  current_frequency     text NOT NULL,
  current_custom_days   integer,
  proposed_frequency    text NOT NULL CHECK (proposed_frequency IN ('manual','monthly','biweekly','weekly','daily','custom')),
  proposed_custom_days  integer CHECK (proposed_custom_days IS NULL OR proposed_custom_days BETWEEN 1 AND 366),
  increase              boolean NOT NULL,
  estimate              jsonb NOT NULL,
  permitted             boolean NOT NULL,
  status                text NOT NULL CHECK (status IN ('applied','awaiting_confirmation','confirmed','refused','cancelled','superseded')),
  reason                text NOT NULL CHECK (char_length(reason) BETWEEN 3 AND 1000),
  proposed_by           text NOT NULL,
  proposed_by_id        text,
  proposed_at           timestamptz NOT NULL DEFAULT now(),
  decided_by            text,
  decided_by_id         text,
  decided_at            timestamptz,
  decision_note         text
);
CREATE INDEX IF NOT EXISTS auto_schedule_changes_target_idx ON auto_schedule_changes (target_type, target_id, proposed_at DESC);
CREATE INDEX IF NOT EXISTS auto_schedule_changes_open_idx ON auto_schedule_changes (proposed_at) WHERE status = 'awaiting_confirmation';

ALTER TABLE ai_ledger_entries DROP CONSTRAINT IF EXISTS ai_ledger_entries_state_check;
ALTER TABLE ai_ledger_entries ADD CONSTRAINT ai_ledger_entries_state_check CHECK (state IN ('reserved','settled','released','expired','held'));
ALTER TABLE ai_ledger_entries ADD COLUMN IF NOT EXISTS cycle_id bigint;
ALTER TABLE ai_ledger_entries ADD COLUMN IF NOT EXISTS cycle_stage text;
CREATE INDEX IF NOT EXISTS ai_ledger_entries_cycle_idx ON ai_ledger_entries (cycle_id) WHERE cycle_id IS NOT NULL;

INSERT INTO settings (key, value, updated_by, updated_at)
VALUES ('automation.cycle', '{"enabled": false, "day": 1, "hour": 2, "minute": 0, "rebuildHookUrl": ""}'::jsonb, 'migration 296', now())
ON CONFLICT (key) DO NOTHING;
