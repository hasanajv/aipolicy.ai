-- aipolicy 2.0 Phase 4, WP4.4: the Update Approval Centre (brief Part VII 7.7; docs/AGENTS-AND-APPROVALS.md).
-- A batch decision in the centre is a LOOP over the existing per-item decision of each queue (the database's own
-- Approvals route, the owner's per-database decision of a monthly run, the Knowledge Engine pair decision, the AI output
-- decision, the held-record decision, the news article decision), each forwarded with the person's own session so that
-- route's capability, checks and activity-log line apply unchanged. These two tables only RECORD what the batch did:
--   ua_batches       one row per batch: decision, reason, person, counts
--   ua_batch_items   one row per item of the batch: which queue, which item, the route it went through, its answer
-- Both are append-only (no update, no delete). Nothing here publishes anything.
-- Rollback: DROP TABLE ua_batch_items; DROP TABLE ua_batches; DROP FUNCTION aip_ua_append_only.

CREATE TABLE IF NOT EXISTS ua_batches (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  decision      text NOT NULL CHECK (decision IN ('approve','reject')),
  reason        text NOT NULL CHECK (char_length(btrim(reason)) >= 3 AND char_length(reason) <= 1000),
  decided_by    text NOT NULL,
  decided_by_id uuid,
  items         integer NOT NULL CHECK (items >= 0),
  done          integer NOT NULL CHECK (done >= 0),
  refused       integer NOT NULL CHECK (refused >= 0),
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ua_batches_created_idx ON ua_batches (created_at DESC);

CREATE TABLE IF NOT EXISTS ua_batch_items (
  id        bigserial PRIMARY KEY,
  batch_id  uuid NOT NULL REFERENCES ua_batches(id),
  source    text NOT NULL CHECK (source IN ('database','held','cycle','news','newsletter','knowledge','ai_output')),
  database  text,
  item_id   text NOT NULL CHECK (char_length(item_id) <= 120),
  run_id    integer,
  route     text,                                         -- the existing admin route the decision went through (NULL: not sent)
  status    integer,                                      -- its HTTP answer
  outcome   text NOT NULL CHECK (outcome IN ('done','refused','failed','not_batchable')),
  message   text CHECK (message IS NULL OR char_length(message) <= 400)
);
CREATE INDEX IF NOT EXISTS ua_batch_items_batch_idx ON ua_batch_items (batch_id);

CREATE OR REPLACE FUNCTION aip_ua_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Update Approval Centre batches are kept as recorded (ua_append_only)' USING ERRCODE = '23514';
END $$;
DROP TRIGGER IF EXISTS ua_batches_append_only ON ua_batches;
CREATE TRIGGER ua_batches_append_only BEFORE UPDATE OR DELETE ON ua_batches FOR EACH ROW EXECUTE FUNCTION aip_ua_append_only();
DROP TRIGGER IF EXISTS ua_batch_items_append_only ON ua_batch_items;
CREATE TRIGGER ua_batch_items_append_only BEFORE UPDATE OR DELETE ON ua_batch_items FOR EACH ROW EXECUTE FUNCTION aip_ua_append_only();
