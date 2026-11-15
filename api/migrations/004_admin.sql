-- Admin panel: staff accounts, sessions and an append-only activity log.
--   * Passwords are Argon2id hashes. Two-step sign-in (TOTP) secrets are encrypted with the report keys.
--   * Session tokens are stored only as HMACs; the cookie holds the raw token.
--   * Every action that reads protected text or changes data writes one row to admin_audit.
CREATE TABLE IF NOT EXISTS staff_users (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email                 text NOT NULL UNIQUE,
  name                  text NOT NULL,
  role                  text NOT NULL CHECK (role IN ('admin','analyst','editor')),
  password_hash         text NOT NULL,
  must_change_password  boolean NOT NULL DEFAULT true,
  totp_secret_enc       bytea,
  totp_enabled          boolean NOT NULL DEFAULT false,
  active                boolean NOT NULL DEFAULT true,
  failed_logins         integer NOT NULL DEFAULT 0,
  locked_until          timestamptz,
  created_at            timestamptz NOT NULL DEFAULT now(),
  last_login_at         timestamptz
);

CREATE TABLE IF NOT EXISTS staff_sessions (
  token_hash    text PRIMARY KEY,
  user_id       uuid NOT NULL REFERENCES staff_users(id) ON DELETE CASCADE,
  stage         text NOT NULL DEFAULT 'full' CHECK (stage IN ('totp','full')),  -- 'totp' = password ok, code pending
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_seen_at  timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS staff_sessions_user_idx ON staff_sessions (user_id);

CREATE TABLE IF NOT EXISTS admin_audit (
  id         bigserial PRIMARY KEY,
  actor_id   uuid REFERENCES staff_users(id) ON DELETE SET NULL,
  actor_name text NOT NULL,
  action     text NOT NULL,
  target     text,
  detail     jsonb,
  at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_audit_at_idx ON admin_audit (at DESC);

-- Report assignment, so the team can see who is handling what.
ALTER TABLE reports ADD COLUMN IF NOT EXISTS assignee_id uuid REFERENCES staff_users(id) ON DELETE SET NULL;

-- Contact enquiries get a simple open/done state and an internal note.
ALTER TABLE contact_enquiries ADD COLUMN IF NOT EXISTS handled_at timestamptz;
ALTER TABLE contact_enquiries ADD COLUMN IF NOT EXISTS handled_by text;
ALTER TABLE contact_enquiries ADD COLUMN IF NOT EXISTS note text;

-- Research exports record who ran them.
ALTER TABLE research_exports ADD COLUMN IF NOT EXISTS exported_by text;

-- News sources edited in the admin panel are no longer overwritten by news-sources.json.
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS managed_in_admin boolean NOT NULL DEFAULT false;
