-- M6.2 — review workspace decisions (brief §14.5; docs/ADMIN-CONTROL-CENTRE.md §2).
--
-- rev_tasks (M1.12) stays a mirror of the native queues: review-sync writes the queue's own fields (state, assignee,
-- priority, …) and never touches the columns added here. The workspace adds what no native queue records:
--   * an assignment to one staff member (who, by whom, when) — the person must be able to open the task's area;
--   * a deferral until a date, with a reason (the task stays open; its SLA clock is paused while deferred).
-- rev_decisions records every decision taken from the workspace (approve, reject, request changes, assign, unassign,
-- defer, undefer), the reason, the person, the native route that carried it out and its answer. Decisions on records
-- are always carried out by the dataset's own route (its rules, checks and activity-log line apply unchanged); this
-- table is the workspace's own record of them. Append-only (triggers refuse UPDATE, DELETE and TRUNCATE).
-- Idempotent; rollback: the columns and the table are unused when the decision routes are removed.

ALTER TABLE rev_tasks ADD COLUMN IF NOT EXISTS ws_assignee_id   uuid REFERENCES staff_users(id) ON DELETE SET NULL;
ALTER TABLE rev_tasks ADD COLUMN IF NOT EXISTS ws_assignee_name text;
ALTER TABLE rev_tasks ADD COLUMN IF NOT EXISTS ws_assigned_by   text;
ALTER TABLE rev_tasks ADD COLUMN IF NOT EXISTS ws_assigned_at   timestamptz;
ALTER TABLE rev_tasks ADD COLUMN IF NOT EXISTS deferred_until   timestamptz;
ALTER TABLE rev_tasks ADD COLUMN IF NOT EXISTS defer_reason     text;
ALTER TABLE rev_tasks ADD COLUMN IF NOT EXISTS deferred_by      text;
CREATE INDEX IF NOT EXISTS rev_tasks_ws_assignee_idx ON rev_tasks (ws_assignee_id) WHERE ws_assignee_id IS NOT NULL AND state <> 'resolved';

CREATE TABLE IF NOT EXISTS rev_decisions (
  id             bigserial PRIMARY KEY,
  task_id        bigint REFERENCES rev_tasks(id) ON DELETE SET NULL,
  queue          text NOT NULL,
  legacy_table   text NOT NULL,
  legacy_id      text NOT NULL,
  decision       text NOT NULL CHECK (decision IN ('approve','reject','request_changes','assign','unassign','defer','undefer')),
  reason         text,
  actor_id       uuid,
  actor_name     text NOT NULL,
  batch_id       uuid,                                 -- set when the decision was one of a batch
  native_route   text,                                 -- the dataset's own route that carried out a record decision
  native_status  integer,                              -- its HTTP answer
  outcome        text NOT NULL CHECK (outcome IN ('done','refused','failed')),
  detail         jsonb NOT NULL DEFAULT '{}',
  at             timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rev_decisions_task_idx ON rev_decisions (task_id, at DESC);
CREATE INDEX IF NOT EXISTS rev_decisions_at_idx ON rev_decisions (at DESC);

CREATE OR REPLACE FUNCTION aip_rev_decisions_refuse() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'the review decisions record is append-only: % on % is refused', TG_OP, TG_TABLE_NAME USING ERRCODE = 'insufficient_privilege';
END $$;
DROP TRIGGER IF EXISTS rev_decisions_no_change ON rev_decisions;
CREATE TRIGGER rev_decisions_no_change BEFORE UPDATE OR DELETE ON rev_decisions FOR EACH ROW EXECUTE FUNCTION aip_rev_decisions_refuse();
DROP TRIGGER IF EXISTS rev_decisions_no_truncate ON rev_decisions;
CREATE TRIGGER rev_decisions_no_truncate BEFORE TRUNCATE ON rev_decisions FOR EACH STATEMENT EXECUTE FUNCTION aip_rev_decisions_refuse();
