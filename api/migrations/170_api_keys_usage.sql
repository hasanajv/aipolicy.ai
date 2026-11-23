-- M8.4 — optional API keys and API usage analytics (brief §16; docs/API.md §4–§5).
--
-- api_keys: keys for restricted or high-volume use of the public API, issued and revoked by administrators in the admin
--   panel (Settings → Public API). Anonymous access is unchanged: a request without a key is served exactly as before.
--   A key is shown ONCE, when it is issued; only its SHA-256 hash is stored (key_hash), with a short public prefix so a
--   person can tell keys apart. Keys are never deleted, only revoked (the usage history stays attributable).
--   Per key: a ceiling of requests per minute over the whole API, and a multiplier of every route's own limit (the
--   routes keep their per-client limits; with a key they are counted per key, times the multiplier).
-- api_usage_daily: requests per day, method, route PATTERN (never the address as sent, its query or its values) and key
--   (NULL = anonymous). No IP address, no client hash, no user agent, no reader id (privacy page; docs/API.md §5).
-- Idempotent; rollback: drop both tables (nothing else reads them; requests with a key would then be refused as invalid).
CREATE TABLE IF NOT EXISTS api_keys (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name                   text NOT NULL CHECK (btrim(name) <> '' AND length(name) <= 120),
  holder                 text CHECK (holder IS NULL OR length(holder) <= 200),     -- organisation or project (no e-mail address needed)
  purpose                text CHECK (purpose IS NULL OR length(purpose) <= 1000),
  prefix                 text NOT NULL UNIQUE CHECK (prefix ~ '^aip_[A-Za-z0-9_-]{8}$'),
  key_hash               text NOT NULL UNIQUE CHECK (key_hash ~ '^[0-9a-f]{64}$'),
  requests_per_minute    integer NOT NULL DEFAULT 600 CHECK (requests_per_minute BETWEEN 1 AND 100000),
  route_limit_multiplier integer NOT NULL DEFAULT 10 CHECK (route_limit_multiplier BETWEEN 1 AND 100),
  expires_at             timestamptz,
  created_at             timestamptz NOT NULL DEFAULT now(),
  created_by             uuid REFERENCES staff_users(id) ON DELETE SET NULL,
  created_by_name        text NOT NULL,
  revoked_at             timestamptz,
  revoked_by             uuid REFERENCES staff_users(id) ON DELETE SET NULL,
  revoked_by_name        text,
  revoke_reason          text CHECK (revoke_reason IS NULL OR length(revoke_reason) <= 300),
  last_used_at           timestamptz,
  CONSTRAINT api_keys_revoked_by_a_person CHECK (revoked_at IS NULL OR revoked_by_name IS NOT NULL)
);

-- A key is never deleted (its usage stays attributable) and its hash never changes.
CREATE OR REPLACE FUNCTION aip_api_keys_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'API keys are revoked, never deleted' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NEW.key_hash IS DISTINCT FROM OLD.key_hash OR NEW.prefix IS DISTINCT FROM OLD.prefix OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'the hash, prefix and issue date of an API key never change' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF OLD.revoked_at IS NOT NULL AND NEW.revoked_at IS DISTINCT FROM OLD.revoked_at THEN
    RAISE EXCEPTION 'a revoked API key stays revoked' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS api_keys_guard ON api_keys;
CREATE TRIGGER api_keys_guard BEFORE UPDATE OR DELETE ON api_keys FOR EACH ROW EXECUTE FUNCTION aip_api_keys_guard();

CREATE TABLE IF NOT EXISTS api_usage_daily (
  day            date NOT NULL,
  method         text NOT NULL CHECK (method IN ('GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE')),
  route          text NOT NULL CHECK (route = '(no route)' OR (route ~ '^/v[12]/' AND length(route) <= 200)),
  key_id         uuid REFERENCES api_keys(id),
  requests       bigint NOT NULL DEFAULT 0 CHECK (requests >= 0),
  client_errors  bigint NOT NULL DEFAULT 0 CHECK (client_errors >= 0),   -- 4xx other than 429
  rate_limited   bigint NOT NULL DEFAULT 0 CHECK (rate_limited >= 0),    -- 429
  server_errors  bigint NOT NULL DEFAULT 0 CHECK (server_errors >= 0),   -- 5xx
  CONSTRAINT api_usage_daily_one_row UNIQUE NULLS NOT DISTINCT (day, method, route, key_id)
);
CREATE INDEX IF NOT EXISTS api_usage_daily_day_idx ON api_usage_daily (day DESC);
CREATE INDEX IF NOT EXISTS api_usage_daily_key_idx ON api_usage_daily (key_id, day DESC) WHERE key_id IS NOT NULL;
