-- Free reader accounts: sign-in by e-mail link (no passwords, no payments), saved items, and e-mail updates for
-- followed countries and topics. Entirely separate from staff accounts (staff_users / staff_sessions): nothing here
-- grants access to the admin panel.
--
-- Privacy: the address is looked up by a keyed hash (as newsletter subscriptions are) and stored encrypted by the
-- app (AES-256-GCM, REPORT_ENCRYPTION_KEYS), so the database alone does not reveal who has an account. Tokens are
-- stored only as keyed hashes. Deleting an account deletes its rows here at once (ON DELETE CASCADE).

CREATE TABLE IF NOT EXISTS reader_users (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email_hash        text NOT NULL UNIQUE,
  email_enc         bytea NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  last_login_at     timestamptz,
  alert_frequency   text NOT NULL DEFAULT 'weekly' CHECK (alert_frequency IN ('daily','weekly','off')),
  alert_checked_at  timestamptz NOT NULL DEFAULT now(),   -- an update e-mail covers what was published after this moment
  deleted_at        timestamptz                           -- a closed account can no longer sign in (self-service deletion removes the row)
);

-- A sign-in link. No account exists until a link has been opened, so the row carries the (encrypted) address itself.
CREATE TABLE IF NOT EXISTS reader_login_tokens (
  token_hash  text PRIMARY KEY,
  email_hash  text NOT NULL,
  email_enc   bytea NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL DEFAULT now() + interval '15 minutes',
  used_at     timestamptz
);
CREATE INDEX IF NOT EXISTS reader_login_tokens_email_idx ON reader_login_tokens (email_hash);
CREATE INDEX IF NOT EXISTS reader_login_tokens_expires_idx ON reader_login_tokens (expires_at);

CREATE TABLE IF NOT EXISTS reader_sessions (
  token_hash    text PRIMARY KEY,
  user_id       uuid NOT NULL REFERENCES reader_users(id) ON DELETE CASCADE,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_seen_at  timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz NOT NULL DEFAULT now() + interval '60 days'
);
CREATE INDEX IF NOT EXISTS reader_sessions_user_idx ON reader_sessions (user_id);
CREATE INDEX IF NOT EXISTS reader_sessions_expires_idx ON reader_sessions (expires_at);

CREATE TABLE IF NOT EXISTS reader_saved (
  user_id   uuid NOT NULL REFERENCES reader_users(id) ON DELETE CASCADE,
  kind      text NOT NULL CHECK (kind IN ('news','record','institution','research','edition')),
  ref       text NOT NULL,
  title     text NOT NULL,
  path      text NOT NULL,
  saved_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, kind, ref)
);

CREATE TABLE IF NOT EXISTS reader_follows (
  user_id      uuid NOT NULL REFERENCES reader_users(id) ON DELETE CASCADE,
  kind         text NOT NULL CHECK (kind IN ('country','topic')),
  ref          text NOT NULL,
  followed_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, kind, ref)
);
CREATE INDEX IF NOT EXISTS reader_follows_ref_idx ON reader_follows (kind, ref);

CREATE TABLE IF NOT EXISTS reader_alert_log (
  id       bigserial PRIMARY KEY,
  user_id  uuid NOT NULL REFERENCES reader_users(id) ON DELETE CASCADE,
  sent_at  timestamptz NOT NULL DEFAULT now(),
  items    int NOT NULL
);
CREATE INDEX IF NOT EXISTS reader_alert_log_user_idx ON reader_alert_log (user_id, sent_at DESC);
