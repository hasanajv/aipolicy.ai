-- 383: follow the big debates (Monday prompt of 7 Dec 2026, Phase 10 B-E; docs/DEBATES.md).
--
-- Four kinds of record, all written by Claude Code during research and checked independently (no AI on the platform):
--   bill         a bill step by step (AI Law & Standards Database, "Bills step by step"; also shown in the AI Policy
--                Pipeline Observatory): its steps with dates, quotes and official links, side states (attached to another
--                bill; dropped or expired).
--   compare_row  one row of "Compare proposals": a law, bill, government recommendation or proposal, with its cells
--                (Yes / Partly / No / Not addressed, each with its quote and link; "not researched" is never a finding).
--   debate       one page of "Where the debates stand": the question, what has happened, positions on record, what is next.
--   key_text     a "Key text explained" card (what it proposes, what is new, what has actually been done, the original).
--
-- p10_items keeps EVERY version: a change (a new bill stage, a new position, a correction) is a new row with the next
-- version number; the old row stays (is_current = false). Nothing is deleted (triggers). Decision P (owner, 2 Dec 2026):
-- an item that passed the independent check in a file that passed the 10% gate is published with the label
-- "not yet reviewed by a person" (human_review = 'not_individually_reviewed'); everything else is held. A rejected item is
-- unpublished with its reason, never deleted.
-- p10_history is the dated status history (append-only): created, stage_changed (a bill moved on), deadline_moved,
-- position_added, published / held / unpublished / reviewed.

CREATE TABLE IF NOT EXISTS p10_items (
  item_key          text NOT NULL CHECK (item_key ~ '^p10-[a-z0-9-]+$'),
  kind              text NOT NULL CHECK (kind IN ('bill', 'compare_row', 'debate', 'key_text')),
  version           integer NOT NULL CHECK (version >= 1),
  is_current        boolean NOT NULL DEFAULT true,
  state             text NOT NULL CHECK (state IN ('published', 'held', 'unpublished')),
  held_reason       text,
  unpublished_reason text,
  human_review      text NOT NULL DEFAULT 'not_individually_reviewed' CHECK (human_review IN ('not_individually_reviewed', 'individually_reviewed')),
  check_status      text NOT NULL CHECK (check_status IN ('passed', 'not_sampled', 'uncertain', 'failed', 'none')),
  gate              text NOT NULL CHECK (gate IN ('passed', 'failed', 'none')),
  data              jsonb NOT NULL,
  data_hash         text NOT NULL,
  source_file       text,
  change_note       text,
  created_by        text NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (item_key, version),
  CHECK (state <> 'held' OR held_reason IS NOT NULL),
  CHECK (state <> 'unpublished' OR unpublished_reason IS NOT NULL),
  -- decision P: nothing is published unless its check passed (or it was not sampled) in a file that passed the gate
  CHECK (state <> 'published' OR (check_status IN ('passed', 'not_sampled') AND gate = 'passed') OR human_review = 'individually_reviewed')
);
CREATE UNIQUE INDEX IF NOT EXISTS p10_items_current ON p10_items (item_key) WHERE is_current;
CREATE INDEX IF NOT EXISTS p10_items_kind ON p10_items (kind, state) WHERE is_current;

CREATE TABLE IF NOT EXISTS p10_history (
  id           bigserial PRIMARY KEY,
  item_key     text NOT NULL,
  kind         text NOT NULL,
  change       text NOT NULL CHECK (change IN ('created', 'version', 'stage_changed', 'deadline_moved', 'position_added', 'published', 'held', 'unpublished', 'reviewed')),
  from_value   text,
  to_value     text,
  change_date  text CHECK (change_date IS NULL OR change_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'),
  source_url   text CHECK (source_url IS NULL OR source_url ~ '^https?://'),
  note         text,
  run_id       integer,
  recorded_by  text NOT NULL,
  recorded_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS p10_history_item ON p10_history (item_key, id);

CREATE OR REPLACE FUNCTION p10_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'p10 records and their history are never deleted (unpublish with a reason instead)'; END $$;
CREATE OR REPLACE FUNCTION p10_history_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'p10_history is append-only'; END $$;
-- an old version is frozen: only is_current may change on it (set to false when the next version is written)
CREATE OR REPLACE FUNCTION p10_version_frozen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.data IS DISTINCT FROM OLD.data OR NEW.version <> OLD.version OR NEW.item_key <> OLD.item_key OR NEW.kind <> OLD.kind THEN
    RAISE EXCEPTION 'a version of a p10 record is never rewritten: write the next version';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS p10_items_no_delete ON p10_items;
CREATE TRIGGER p10_items_no_delete BEFORE DELETE ON p10_items FOR EACH ROW EXECUTE FUNCTION p10_no_delete();
DROP TRIGGER IF EXISTS p10_items_frozen ON p10_items;
CREATE TRIGGER p10_items_frozen BEFORE UPDATE ON p10_items FOR EACH ROW EXECUTE FUNCTION p10_version_frozen();
DROP TRIGGER IF EXISTS p10_history_no_delete ON p10_history;
CREATE TRIGGER p10_history_no_delete BEFORE DELETE OR UPDATE ON p10_history FOR EACH ROW EXECUTE FUNCTION p10_history_append_only();

-- Views the monthly series count (published, current versions only): bills by stage reached, and the dated stage steps.
CREATE OR REPLACE VIEW p10_bills AS
  SELECT i.item_key, coalesce(i.data->>'jurisdiction', 'not recorded') AS jurisdiction, coalesce(i.data->>'stage_reached', 'not recorded') AS stage
  FROM p10_items i WHERE i.kind = 'bill' AND i.is_current AND i.state = 'published';
CREATE OR REPLACE VIEW p10_bill_steps AS
  SELECT i.item_key, coalesce(i.data->>'jurisdiction', 'not recorded') AS jurisdiction, st->>'stage' AS stage, st->>'date' AS stage_date
  FROM p10_items i CROSS JOIN LATERAL jsonb_array_elements(coalesce(i.data->'steps', '[]'::jsonb)) AS st
  WHERE i.kind = 'bill' AND i.is_current AND i.state = 'published' AND (st->>'main')::boolean IS TRUE;
