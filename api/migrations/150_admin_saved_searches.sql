-- M6.5 — saved searches of the universal admin search (brief §14.6; docs/ADMIN-CONTROL-CENTRE.md §9).
--
-- One row per saved search of one staff member: a name and the query (text, scopes, dataset). A person sees, runs and
-- deletes only their own saved searches. The results are never stored: a saved search is run again each time, with the
-- capabilities the person holds at that moment (a search saved before a role change cannot show more than the new role
-- may see). M6.3 (dataset workspaces) and M6.4 (source health) need no table: they read the existing tables live.
-- Idempotent; rollback: drop the table (nothing else reads it).
CREATE TABLE IF NOT EXISTS adm_saved_searches (
  id            bigserial PRIMARY KEY,
  staff_id      uuid NOT NULL REFERENCES staff_users(id) ON DELETE CASCADE,
  name          text NOT NULL CHECK (btrim(name) <> '' AND length(name) <= 80),
  query         jsonb NOT NULL,                     -- {"q": "...", "scopes": ["records", ...], "dataset": "..."|null}
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_used_at  timestamptz,
  UNIQUE (staff_id, name)
);
CREATE INDEX IF NOT EXISTS adm_saved_searches_staff_idx ON adm_saved_searches (staff_id, created_at DESC);
