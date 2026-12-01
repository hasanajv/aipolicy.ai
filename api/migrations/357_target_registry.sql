-- The Target Registry in the database (technical backbone review of 1 Dec 2026, §2.1 and §7 item 7). One row per database,
-- tracker, observatory view, matrix and workflow the platform keeps up to date. The rows are SEEDED from the code registry
-- (api/src/modules/targets/registry.ts) and verified at every start-up (modules/targets/seed.ts): the code is the source of
-- the list; this table lets SQL (views, triggers, checks) read it. One column is state, not code: `first_release_open`
-- (owner decision of 1 Dec 2026: AI-checked approval only for the first release). It is seeded once and then changed
-- only by closeFirstRelease (an audited decision); the seed never reopens it.
--
-- Rollback: DROP TABLE aip_targets (nothing references it yet outside migrations 358–362).
CREATE TABLE IF NOT EXISTS aip_targets (
  id                      text PRIMARY KEY CHECK (id ~ '^[a-z0-9][a-z0-9-]{1,63}$'),
  kind                    text NOT NULL CHECK (kind IN ('database','observatory_view','tracker','matrix','workflow','publication')),
  label                   text NOT NULL,
  ds_dataset              boolean NOT NULL,
  record_tables           text[] NOT NULL DEFAULT '{}',
  collector               jsonb NOT NULL,
  run                     boolean NOT NULL,
  gated                   boolean NOT NULL,
  default_frequency       text NOT NULL CHECK (default_frequency IN ('manual','monthly','biweekly','weekly','daily','custom')),
  label_follows_schedule  boolean NOT NULL DEFAULT true,
  sla_days                integer NOT NULL DEFAULT 10 CHECK (sla_days >= 0),
  expected_items_per_run  integer,
  min_precision           numeric(4,3) CHECK (min_precision IS NULL OR min_precision BETWEEN 0 AND 1),
  datasets                text[] NOT NULL DEFAULT '{}',
  first_release_open      boolean NOT NULL DEFAULT false,
  fail_closed             boolean NOT NULL DEFAULT true,   -- migration 358: unstamped collector items refused after the first release
  first_release_closed_at timestamptz,
  first_release_closed_by text,
  retired_at              timestamptz,                 -- no longer in the code registry (rows are never deleted)
  seeded_at               timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT aip_targets_closed_has_who CHECK (first_release_open OR first_release_closed_at IS NULL OR first_release_closed_by IS NOT NULL)
);

-- The first release can only be closed, never reopened (a reopening would let the AI-checked account approve again).
CREATE OR REPLACE FUNCTION aip_targets_first_release_once() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.first_release_open = false AND NEW.first_release_open = true THEN
    RAISE EXCEPTION 'first_release_closed: the first release of % is closed and cannot be reopened', OLD.id USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.first_release_open = true AND NEW.first_release_open = false AND NEW.first_release_closed_at IS NULL THEN
    NEW.first_release_closed_at := now();
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS aip_targets_first_release_once ON aip_targets;
CREATE TRIGGER aip_targets_first_release_once BEFORE UPDATE OF first_release_open ON aip_targets FOR EACH ROW EXECUTE FUNCTION aip_targets_first_release_once();
CREATE OR REPLACE FUNCTION aip_targets_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'aip_targets rows are never deleted (set retired_at)' USING ERRCODE = 'check_violation'; END $$;
DROP TRIGGER IF EXISTS aip_targets_no_delete ON aip_targets;
CREATE TRIGGER aip_targets_no_delete BEFORE DELETE ON aip_targets FOR EACH ROW EXECUTE FUNCTION aip_targets_no_delete();
