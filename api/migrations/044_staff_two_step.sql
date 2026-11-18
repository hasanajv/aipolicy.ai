-- M1.3 — staff sign-in hardening (owner decision 18 Nov 2026: two-step sign-in is mandatory for every staff account;
-- the owner is the Super Administrator). Additive only.
--
--   * Role model: 'super_admin' joins the four existing roles. It has everything an admin has, plus the powers the brief
--     reserves for the system owner (granting the role, managing other super admins, signing every session out). The
--     full seven-role permission matrix is milestone M6.6. No existing account changes role here: the owner's account
--     is promoted from the command line (npm run admin:role -- <e-mail> super_admin).
--   * Two-step secrets get their own key (STAFF_TOTP_KEYS). `totp_key` says which key set encrypted the stored secret:
--     'report' (REPORT_ENCRYPTION_KEYS, every secret written before M1.3) or 'staff'. Old secrets are re-encrypted with
--     the staff key at the next sign-in, or all at once with npm run admin:rekey-totp.
--   * Recovery codes: ten per person, shown once, stored only as keyed hashes, each usable once.
--   * Sessions get a public id (the token hash is never sent to the browser) and a coarse device summary such as
--     "Firefox on Linux" (no IP address, no full user-agent string: security-and-governance.md §2).
ALTER TABLE staff_users DROP CONSTRAINT IF EXISTS staff_users_role_check;
ALTER TABLE staff_users ADD CONSTRAINT staff_users_role_check CHECK (role IN ('super_admin','admin','analyst','editor','advisor'));

ALTER TABLE staff_users ADD COLUMN IF NOT EXISTS totp_key text;
ALTER TABLE staff_users DROP CONSTRAINT IF EXISTS staff_users_totp_key_check;
ALTER TABLE staff_users ADD CONSTRAINT staff_users_totp_key_check CHECK (totp_key IS NULL OR totp_key IN ('report','staff'));
UPDATE staff_users SET totp_key = 'report' WHERE totp_secret_enc IS NOT NULL AND totp_key IS NULL;
ALTER TABLE staff_users ADD COLUMN IF NOT EXISTS totp_enabled_at timestamptz;

ALTER TABLE staff_sessions ADD COLUMN IF NOT EXISTS id uuid NOT NULL DEFAULT gen_random_uuid();
CREATE UNIQUE INDEX IF NOT EXISTS staff_sessions_id_idx ON staff_sessions (id);
ALTER TABLE staff_sessions ADD COLUMN IF NOT EXISTS device text;            -- "Firefox on Linux"; never the IP address
ALTER TABLE staff_sessions ADD COLUMN IF NOT EXISTS signed_in_with text;    -- password (before enrolment) | code | recovery_code
ALTER TABLE staff_sessions DROP CONSTRAINT IF EXISTS staff_sessions_signed_in_with_check;
ALTER TABLE staff_sessions ADD CONSTRAINT staff_sessions_signed_in_with_check CHECK (signed_in_with IS NULL OR signed_in_with IN ('password','code','recovery_code'));

CREATE TABLE IF NOT EXISTS staff_recovery_codes (
  id          bigserial PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES staff_users(id) ON DELETE CASCADE,
  code_hash   text NOT NULL,                 -- HMAC(HASH_SECRET, user|code); the code itself is shown once and never stored
  created_at  timestamptz NOT NULL DEFAULT now(),
  used_at     timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS staff_recovery_codes_hash_idx ON staff_recovery_codes (user_id, code_hash);
