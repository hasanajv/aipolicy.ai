-- Reader accounts: sign-in by WhatsApp code as a second way into the same account (api/src/routes/account.ts).
-- A reader has an e-mail address, a mobile number, or both. The number is stored like the address: encrypted by the
-- app, and looked up through a keyed hash. One-time codes are stored only as keyed hashes; they expire after ten
-- minutes, work once, and stop after five wrong tries.

ALTER TABLE reader_users ALTER COLUMN email_hash DROP NOT NULL;
ALTER TABLE reader_users ALTER COLUMN email_enc DROP NOT NULL;
ALTER TABLE reader_users ADD COLUMN IF NOT EXISTS phone_hash text UNIQUE;
ALTER TABLE reader_users ADD COLUMN IF NOT EXISTS phone_enc bytea;
ALTER TABLE reader_users DROP CONSTRAINT IF EXISTS reader_users_method_chk;
ALTER TABLE reader_users ADD CONSTRAINT reader_users_method_chk CHECK (email_hash IS NOT NULL OR phone_hash IS NOT NULL);

-- link_user_id: the signed-in account this code (or link) adds a sign-in method to; NULL for an ordinary sign-in.
CREATE TABLE IF NOT EXISTS reader_phone_codes (
  id            bigserial PRIMARY KEY,
  phone_hash    text NOT NULL,
  code_hash     text NOT NULL,
  link_user_id  uuid REFERENCES reader_users(id) ON DELETE CASCADE,
  created_at    timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz NOT NULL DEFAULT now() + interval '10 minutes',
  attempts      int NOT NULL DEFAULT 0,
  used_at       timestamptz
);
CREATE INDEX IF NOT EXISTS reader_phone_codes_phone_idx ON reader_phone_codes (phone_hash, created_at DESC);
CREATE INDEX IF NOT EXISTS reader_phone_codes_expires_idx ON reader_phone_codes (expires_at);

ALTER TABLE reader_login_tokens ADD COLUMN IF NOT EXISTS link_user_id uuid REFERENCES reader_users(id) ON DELETE CASCADE;
