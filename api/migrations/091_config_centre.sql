-- M6.7 — configuration centre: typed settings with change history, and write-only secrets encrypted at rest.
--
--   * cfg_values: the stored value of a typed setting (schema, default, validation and who may change it are defined in
--     code: api/src/modules/config/registry.ts). A key without a row has its default. Only keys of the registry are
--     written (checked in code).
--   * cfg_history: one row per change of a setting or a secret, with the previous value (settings only; for a secret
--     only that it was set, cleared or re-encrypted: never a value). Append-only: UPDATE, DELETE and TRUNCATE are
--     refused for every role, as for the activity log. Every change is also an admin_audit entry.
--   * cfg_secrets: AES-256-GCM ciphertexts (layout [key version][iv][tag][ciphertext], AAD binds each to its name) with
--     the key from CONFIG_SECRETS_KEY, which never reaches the database. Values are never returned to the browser.
--   * Existing settings that already have their own screen (AI control and limits, News, Weekly, Lab gates, Law &
--     Standards rules, Incident Map, schedules) stay in the `settings` table and on their screens; the configuration
--     centre lists where each one lives. AI stays paused: nothing here touches ai.control or the AI ceilings.
CREATE TABLE IF NOT EXISTS cfg_values (
  key            text PRIMARY KEY,
  value          jsonb NOT NULL,
  updated_by_id  text,
  updated_by     text NOT NULL,
  updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS cfg_history (
  id          bigserial PRIMARY KEY,
  kind        text NOT NULL CHECK (kind IN ('setting','secret')),
  key         text NOT NULL,
  action      text NOT NULL CHECK (action IN ('set','reset','cleared','rotated')),
  previous    jsonb,
  next        jsonb,
  actor_id    text,
  actor_name  text NOT NULL,
  reason      text,
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cfg_history_key_idx ON cfg_history (kind, key, at DESC);

CREATE OR REPLACE FUNCTION aip_cfg_history_refuse() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'the configuration history is append-only: % on % is refused', TG_OP, TG_TABLE_NAME USING ERRCODE = 'insufficient_privilege';
END $$;
DROP TRIGGER IF EXISTS cfg_history_no_change ON cfg_history;
CREATE TRIGGER cfg_history_no_change BEFORE UPDATE OR DELETE ON cfg_history FOR EACH ROW EXECUTE FUNCTION aip_cfg_history_refuse();
DROP TRIGGER IF EXISTS cfg_history_no_truncate ON cfg_history;
CREATE TRIGGER cfg_history_no_truncate BEFORE TRUNCATE ON cfg_history FOR EACH STATEMENT EXECUTE FUNCTION aip_cfg_history_refuse();
REVOKE UPDATE, DELETE, TRUNCATE ON cfg_history FROM PUBLIC;

CREATE TABLE IF NOT EXISTS cfg_secrets (
  name         text PRIMARY KEY,
  ciphertext   bytea NOT NULL,
  key_version  int NOT NULL CHECK (key_version BETWEEN 1 AND 255),
  set_by_id    text,
  set_by       text NOT NULL,
  set_at       timestamptz NOT NULL DEFAULT now(),
  rotated_at   timestamptz
);
