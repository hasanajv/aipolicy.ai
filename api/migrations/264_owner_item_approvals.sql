-- The owner approves or rejects SINGLE items a monthly update brought in (owner, 25 Nov 2026: "I really need the panel
-- … to show me separate sections for each dataset, approvals, updates, rejections"; docs/ADMIN-CONTROL-CENTRE.md §13).
--
-- Migration 258 lets the owner approve one database's changes of a run as a whole. The workspace's Approvals tab now
-- also lets him approve (or reject) one item, or a selection of items, of that run. The monthly gate
-- (modules/publishing/monthly-gate.ts) accepts either: the database approved for the run, or the item approved.
-- Publication still runs through each database's own publication function and checklist.
--
--   mu_item_approvals   one decision per run, database and item: approved or rejected, by whom, when, the note.
--   mu_runs.options     unchanged column; a run started for some databases only carries {"datasets": [...]}.
--
-- Idempotent; rollback: DROP TABLE mu_item_approvals (the gate then needs the database approval again).
CREATE TABLE IF NOT EXISTS mu_item_approvals (
  run_id      bigint NOT NULL REFERENCES mu_runs(id) ON DELETE CASCADE,
  dataset     text NOT NULL,
  item_id     text NOT NULL,
  decision    text NOT NULL CHECK (decision IN ('approved','rejected')),
  staff_id    uuid NOT NULL REFERENCES staff_users(id),
  staff_name  text NOT NULL,
  staff_role  text NOT NULL,
  note        text,
  decided_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (run_id, dataset, item_id)
);
CREATE INDEX IF NOT EXISTS mu_item_approvals_item_idx ON mu_item_approvals (dataset, item_id);
