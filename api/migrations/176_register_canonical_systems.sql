-- M2.8 Canonical Register system records (brief §4 dataset 4: "source-level entries plus canonical system records";
-- docs/DEDUPLICATION.md §8, docs/ALGORITHM-REGISTER.md).
--
-- A canonical system groups the Algorithm Register entries that a PERSON confirmed describe one system: the confirmed
-- SAME_SYSTEM relationships of the unified layer (rel_all: duplicate-review decisions in dd_links, and confirmed
-- SAME_SYSTEM rows of rel_relationships). Groups are the connected sets of those links. Nothing is inferred: an open
-- duplicate pair, a proposal or a rule never forms or changes a system.
--
-- The source entries are NEVER edited: algo_systems is only read (no trigger, no column, no write on it). A member row
-- points at the entry; the entry stays exactly as its official register publishes it.
--
-- Stable id 'SYS-' + 10 hex, derived once from the first member (smallest entry id) when the system is formed, and never
-- changed or reused: when two systems join, the older one keeps its id and the other is recorded as merged into it
-- (merged_into, its id keeps resolving); when links are removed and a group splits, the system keeps the part with its
-- anchor entry and the rest forms new systems; a system left with fewer than two entries is 'dissolved' (kept, never
-- deleted). Every change is in algo_canonical_history (append-only).
--
-- Admin only for now: a public page or endpoint needs new wording ("the same system in other sources", migration-plan
-- M2.8 [COPY]) and waits for the owner's approval.
--
-- Additive and idempotent. Rollback: DROP TABLE algo_canonical_history, algo_canonical_members, algo_canonical_systems;
-- DROP FUNCTION aip_algo_canonical_history_refuse().

CREATE TABLE IF NOT EXISTS algo_canonical_systems (
  id            text PRIMARY KEY CHECK (id ~ '^SYS-[0-9A-F]{10}(-[0-9]+)?$'),
  anchor_entry  text NOT NULL REFERENCES algo_systems(id),     -- the entry the id was derived from
  status        text NOT NULL DEFAULT 'active' CHECK (status IN ('active','merged','dissolved')),
  merged_into   text REFERENCES algo_canonical_systems(id),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CHECK ((status = 'merged') = (merged_into IS NOT NULL)),
  CHECK (merged_into IS NULL OR merged_into <> id)
);

CREATE TABLE IF NOT EXISTS algo_canonical_members (
  entry_id    text PRIMARY KEY REFERENCES algo_systems(id),     -- an entry belongs to at most one system
  system_id   text NOT NULL REFERENCES algo_canonical_systems(id),
  added_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS algo_canonical_members_system_idx ON algo_canonical_members (system_id);

CREATE TABLE IF NOT EXISTS algo_canonical_history (
  id          bigserial PRIMARY KEY,
  system_id   text NOT NULL REFERENCES algo_canonical_systems(id),
  event       text NOT NULL CHECK (event IN ('formed','entry_added','entry_removed','merged_into','absorbed','dissolved','revived')),
  entry_id    text,
  other_id    text,                                              -- the other system (merged_into / absorbed)
  detail      jsonb NOT NULL DEFAULT '{}',
  by          text NOT NULL,
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS algo_canonical_history_system_idx ON algo_canonical_history (system_id, id);

CREATE OR REPLACE FUNCTION aip_algo_canonical_history_refuse() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'the canonical system history is append-only: % on % is refused', TG_OP, TG_TABLE_NAME USING ERRCODE = 'insufficient_privilege';
END $$;
DROP TRIGGER IF EXISTS algo_canonical_history_no_change ON algo_canonical_history;
CREATE TRIGGER algo_canonical_history_no_change BEFORE UPDATE OR DELETE ON algo_canonical_history FOR EACH ROW EXECUTE FUNCTION aip_algo_canonical_history_refuse();
DROP TRIGGER IF EXISTS algo_canonical_history_no_truncate ON algo_canonical_history;
CREATE TRIGGER algo_canonical_history_no_truncate BEFORE TRUNCATE ON algo_canonical_history FOR EACH STATEMENT EXECUTE FUNCTION aip_algo_canonical_history_refuse();
