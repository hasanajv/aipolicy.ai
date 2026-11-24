-- The owner approves each monthly update PER DATABASE (owner, 24 Nov 2026: "once monthly updates come, I should be able
-- to approve the new changes for each database"; docs/architecture/DECISIONS.md; docs/MONTHLY-UPDATE.md §4c).
--
-- A monthly run (mu_runs, migration 210) publishes nothing. Until this migration, what it found waited in each dataset's
-- review list and any editor could publish it item by item. From now on, for the databases whose new items pass through
-- the platform's own publication functions (the six observatories, Governance observations, Law & Standards proposals),
-- an item found by a run can be published only after the owner has APPROVED that database for that run
-- (modules/publishing/monthly-gate.ts; the gate is checked inside publishRecord, decideObservation and applyProposal).
-- One database can be approved without the others. Approving publishes, through the same publication functions, the
-- run's items of that database that pass the publication checklist (Law & Standards: the gate is released and each
-- proposal is still decided in Verify); declining publishes nothing and keeps the items in review.
--
--   mu_dataset_approvals   one decision per run and database: approved or declined, by whom (a Super Administrator's
--                          staff account), when, the note, and what was published or left in review.
--
-- Idempotent; rollback: DROP TABLE mu_dataset_approvals (nothing else refers to it; the gate then finds no approval and
-- keeps the run's items unpublishable — remove the gate calls first).
CREATE TABLE IF NOT EXISTS mu_dataset_approvals (
  id              bigserial PRIMARY KEY,
  run_id          bigint NOT NULL REFERENCES mu_runs(id) ON DELETE CASCADE,
  dataset         text NOT NULL,
  decision        text NOT NULL CHECK (decision IN ('approved','declined')),
  staff_id        uuid NOT NULL REFERENCES staff_users(id),
  staff_name      text NOT NULL,
  staff_role      text NOT NULL,
  note            text,
  outcome         jsonb NOT NULL DEFAULT '{}',          -- published / left in review / refused (with reasons)
  decided_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (run_id, dataset)
);
CREATE INDEX IF NOT EXISTS mu_dataset_approvals_run_idx ON mu_dataset_approvals (run_id);
