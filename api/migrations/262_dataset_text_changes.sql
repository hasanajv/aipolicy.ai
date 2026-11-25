-- Database workspaces → Texts (owner, 25 Nov 2026: "Admin panel should give me a lot of freedom how to work with the
-- platform"; docs/ADMIN-CONTROL-CENTRE.md §12). The public texts of a dataset that live in the database (ds_datasets:
-- description, coverage, update policy, limitations, citation — what GET /v1/datasets publishes) can be edited by the
-- owner (Super Administrator) from the dataset's workspace, with a preview and a changelog note. Every change is kept here
-- (before and after, the note, who and when) and in the activity log. CLAUDE.md rule 7: a substantive change to a public
-- claim also needs a dated Changelog entry on the website; the note is what that entry is written from, and the workspace
-- lists the changes whose entry is not yet marked as written.
--
-- Idempotent; rollback: DROP TABLE ds_text_changes (ds_datasets keeps its current texts).
CREATE TABLE IF NOT EXISTS ds_text_changes (
  id              bigserial PRIMARY KEY,
  dataset         text NOT NULL REFERENCES ds_datasets(id),
  field           text NOT NULL CHECK (field IN ('description','coverage','update_policy','limitations','citation')),
  before          jsonb,
  after           jsonb,
  changelog_note  text NOT NULL CHECK (length(btrim(changelog_note)) >= 10),
  changelog_written boolean NOT NULL DEFAULT false,         -- set when the website's Changelog entry exists
  changed_by      text NOT NULL,
  changed_by_staff uuid REFERENCES staff_users(id) ON DELETE SET NULL,
  changed_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ds_text_changes_dataset_idx ON ds_text_changes (dataset, changed_at DESC);
