-- M1.13 — tamper-evident activity log (owner decision 18 Nov 2026: the audit log is kept without a time limit).
--
-- Every row of admin_audit is chained: seq is gapless (1, 2, 3 …), prev_hash is the entry_hash of the row before, and
--   entry_hash = sha256( prev_hash || '|' || canonical JSON of {v, seq, actor {id, name}, action, object, time, details} )
-- where the canonical JSON is PostgreSQL's jsonb text (keys in a fixed order) and the time is UTC to the microsecond.
-- The chain is written by a BEFORE INSERT trigger, so every writer (the API, the worker, the command-line tools) is
-- chained, whatever it passes for seq or the hashes. audit_chain_head holds the latest seq and hash; its row lock
-- puts concurrent writers in order.
--
-- Append-only: triggers refuse UPDATE, DELETE and TRUNCATE of admin_audit for every role, administrators of the panel
-- included (the panel has no edit or delete path at all). What this cannot stop: the database owner or a superuser can
-- drop the trigger, rewrite rows and recompute every later hash. The remedy is outside the database: a daily job
-- (worker job "audit-anchor") verifies the chain and writes the latest seq, hash and count to the archive storage
-- (HUB_STORAGE_DIR/audit-anchors/); copies of those anchors kept off the server (backups) make a rewrite detectable,
-- because an anchored hash would no longer match. See docs/architecture/security-and-governance.md §3.
--
-- Existing rows are back-filled here, in insertion order (id), before the triggers are created.
-- The link from an entry to its actor stays as a plain id: deleting a staff account must not rewrite history
-- (the old foreign key would have set actor_id to NULL on existing rows, i.e. an UPDATE).
ALTER TABLE admin_audit DROP CONSTRAINT IF EXISTS admin_audit_actor_id_fkey;
ALTER TABLE admin_audit ADD COLUMN IF NOT EXISTS seq bigint;
ALTER TABLE admin_audit ADD COLUMN IF NOT EXISTS prev_hash text;
ALTER TABLE admin_audit ADD COLUMN IF NOT EXISTS entry_hash text;
CREATE UNIQUE INDEX IF NOT EXISTS admin_audit_seq_idx ON admin_audit (seq);

CREATE TABLE IF NOT EXISTS audit_chain_head (
  id          smallint PRIMARY KEY CHECK (id = 1),
  seq         bigint NOT NULL,
  hash        text NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION aip_audit_canonical(p_seq bigint, p_actor_id uuid, p_actor_name text, p_action text, p_target text, p_detail jsonb, p_at timestamptz)
RETURNS text LANGUAGE sql STABLE AS $$
  SELECT jsonb_build_object('v', 1, 'seq', p_seq, 'actor', jsonb_build_object('id', p_actor_id, 'name', p_actor_name),
    'action', p_action, 'object', p_target, 'time', to_char(p_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    'details', p_detail)::text
$$;

CREATE OR REPLACE FUNCTION aip_audit_hash(p_prev text, p_body text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT encode(sha256(convert_to(p_prev || '|' || p_body, 'UTF8')), 'hex')
$$;

-- Chains every row that has no seq yet, in id order, after the current head (all rows, the first time).
CREATE OR REPLACE FUNCTION aip_audit_backfill() RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE
  r record;
  n bigint;
  prev text;
  h text;
  done bigint := 0;
BEGIN
  SELECT seq, hash INTO n, prev FROM audit_chain_head WHERE id = 1 FOR UPDATE;
  IF NOT FOUND THEN
    SELECT seq, entry_hash INTO n, prev FROM admin_audit WHERE seq IS NOT NULL ORDER BY seq DESC LIMIT 1;
    n := coalesce(n, 0); prev := coalesce(prev, repeat('0', 64));
    INSERT INTO audit_chain_head (id, seq, hash) VALUES (1, n, prev);
  END IF;
  FOR r IN SELECT id, actor_id, actor_name, action, target, detail, at FROM admin_audit WHERE seq IS NULL ORDER BY id LOOP
    n := n + 1;
    h := aip_audit_hash(prev, aip_audit_canonical(n, r.actor_id, r.actor_name, r.action, r.target, r.detail, r.at));
    UPDATE admin_audit SET seq = n, prev_hash = prev, entry_hash = h WHERE id = r.id;
    prev := h; done := done + 1;
  END LOOP;
  UPDATE audit_chain_head SET seq = n, hash = prev, updated_at = now() WHERE id = 1;
  RETURN done;
END $$;

SELECT aip_audit_backfill();

CREATE OR REPLACE FUNCTION aip_audit_chain() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  n bigint;
  prev text;
BEGIN
  -- The row lock on the head orders concurrent writers; it is held until the writing transaction ends.
  UPDATE audit_chain_head SET seq = seq + 1 WHERE id = 1 RETURNING seq, hash INTO n, prev;
  IF NOT FOUND THEN
    LOCK TABLE audit_chain_head IN EXCLUSIVE MODE;
    PERFORM aip_audit_backfill();
    UPDATE audit_chain_head SET seq = seq + 1 WHERE id = 1 RETURNING seq, hash INTO n, prev;
  END IF;
  NEW.at := coalesce(NEW.at, now());
  NEW.seq := n;
  NEW.prev_hash := prev;
  NEW.entry_hash := aip_audit_hash(prev, aip_audit_canonical(n, NEW.actor_id, NEW.actor_name, NEW.action, NEW.target, NEW.detail, NEW.at));
  UPDATE audit_chain_head SET hash = NEW.entry_hash, updated_at = now() WHERE id = 1;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION aip_audit_refuse() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'the activity log is append-only: % on % is refused', TG_OP, TG_TABLE_NAME USING ERRCODE = 'insufficient_privilege';
END $$;

DROP TRIGGER IF EXISTS admin_audit_chain ON admin_audit;
CREATE TRIGGER admin_audit_chain BEFORE INSERT ON admin_audit FOR EACH ROW EXECUTE FUNCTION aip_audit_chain();
DROP TRIGGER IF EXISTS admin_audit_no_change ON admin_audit;
CREATE TRIGGER admin_audit_no_change BEFORE UPDATE OR DELETE ON admin_audit FOR EACH ROW EXECUTE FUNCTION aip_audit_refuse();
DROP TRIGGER IF EXISTS admin_audit_no_truncate ON admin_audit;
CREATE TRIGGER admin_audit_no_truncate BEFORE TRUNCATE ON admin_audit FOR EACH STATEMENT EXECUTE FUNCTION aip_audit_refuse();
-- The head may move forward (the chain trigger does that) but not disappear.
DROP TRIGGER IF EXISTS audit_chain_head_no_delete ON audit_chain_head;
CREATE TRIGGER audit_chain_head_no_delete BEFORE DELETE ON audit_chain_head FOR EACH ROW EXECUTE FUNCTION aip_audit_refuse();
DROP TRIGGER IF EXISTS audit_chain_head_no_truncate ON audit_chain_head;
CREATE TRIGGER audit_chain_head_no_truncate BEFORE TRUNCATE ON audit_chain_head FOR EACH STATEMENT EXECUTE FUNCTION aip_audit_refuse();

REVOKE UPDATE, DELETE, TRUNCATE ON admin_audit FROM PUBLIC;
