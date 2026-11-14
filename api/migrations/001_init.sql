-- aipolicy API — initial schema.
-- Design rules:
--   * No raw IP addresses anywhere. Rate limiting uses keyed hashes that expire within 24 h.
--   * Free text in reports (story, notes, organisation, system, link) is encrypted by the application
--     (AES-256-GCM, keys held by the app, not the database). A read-only database leak yields coded fields only.
--   * The reporter's claim code is never stored; only its Argon2id hash.
--   * Demographics are stored as the coarse bands the form offers, never exact values.
--   * Submission time is stored to the day, not the second, to reduce re-identification risk.

CREATE TABLE IF NOT EXISTS schema_migrations (
  version text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS reports (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ref                text NOT NULL UNIQUE,
  claim_hash         text NOT NULL,
  status             text NOT NULL DEFAULT 'received'
                     CHECK (status IN ('received','screening','triage','in_review','verifying','published','held','merged','rejected')),
  sector             text NOT NULL,
  decision_outcome   text NOT NULL,
  country            text NOT NULL,
  timing             text,
  ai_involvement     text NOT NULL,
  confidence         text,
  reporter_role      text,
  age_band           text,
  gender             text,
  people_affected    text,
  human_review       text,
  severity           smallint NOT NULL CHECK (severity BETWEEN 1 AND 5),
  bias_basis         text[] NOT NULL DEFAULT '{}',      -- special-category data (GDPR Art. 9)
  evidence_types     text[] NOT NULL DEFAULT '{}',
  desired_outcomes   text[] NOT NULL DEFAULT '{}',
  org_enc            bytea,
  system_enc         bytea,
  link_enc           bytea,
  story_enc          bytea,
  notes_enc          bytea,
  want_help          boolean NOT NULL DEFAULT false,
  consent_research   boolean NOT NULL DEFAULT false,
  consent_publish    boolean NOT NULL DEFAULT false,
  consent_contact    boolean NOT NULL DEFAULT false,
  consent_version    text NOT NULL,
  submitted_on       date NOT NULL DEFAULT current_date,
  expires_on         date NOT NULL,
  redacted_at        timestamptz
);
CREATE INDEX IF NOT EXISTS reports_status_idx ON reports (status);
CREATE INDEX IF NOT EXISTS reports_expires_idx ON reports (expires_on) WHERE redacted_at IS NULL;

-- Append-only verification trail (who moved a report, when, why).
CREATE TABLE IF NOT EXISTS report_events (
  id           bigserial PRIMARY KEY,
  report_id    uuid NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  actor        text NOT NULL,
  action       text NOT NULL,
  from_status  text,
  to_status    text,
  rationale    text,
  occurred_at  timestamptz NOT NULL DEFAULT now()
);

-- Claim-code inbox: the only channel between reporter and analyst. No email involved.
CREATE TABLE IF NOT EXISTS report_messages (
  id          bigserial PRIMARY KEY,
  report_id   uuid NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  direction   text NOT NULL CHECK (direction IN ('inbound','outbound')),
  body_enc    bytea NOT NULL,
  sent_at     timestamptz NOT NULL DEFAULT now(),
  read_at     timestamptz
);
CREATE INDEX IF NOT EXISTS report_messages_report_idx ON report_messages (report_id, sent_at);

-- Prevents double submission on retry without linking the key to the report.
CREATE TABLE IF NOT EXISTS idempotency_keys (
  key_hash    text PRIMARY KEY,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Newsletter: double opt-in, one-click unsubscribe, suppression by hash only.
CREATE TABLE IF NOT EXISTS subscriptions (
  id                  bigserial PRIMARY KEY,
  email               text NOT NULL,
  email_hash          text NOT NULL UNIQUE,
  status              text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed')),
  confirm_token_hash  text,
  unsub_token_hash    text NOT NULL,
  source              text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  confirmed_at        timestamptz
);
CREATE TABLE IF NOT EXISTS suppressions (
  email_hash  text PRIMARY KEY,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS contact_enquiries (
  id            bigserial PRIMARY KEY,
  name          text NOT NULL,
  email         text NOT NULL,
  organisation  text,
  country       text,
  interest      text,
  message       text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rate_limits (
  bucket        text NOT NULL,
  key_hash      text NOT NULL,
  window_start  timestamptz NOT NULL,
  hits          integer NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket, key_hash, window_start)
);
