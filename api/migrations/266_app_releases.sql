-- The downloadable aipolicy app: its versions (owner, 25 Nov 2026: "I am not planning to produce an IOS app or android.
-- am planning to use a simple downloadable app … make sure that admin has a specific section which will help me manage
-- the app version"). Admin → aipolicy App; public GET /v1/app/latest and GET /v1/app/download.
--
--   app_releases   one row per version: the version string, release notes, the platform label (free text), the file
--                  (stored privately in the database like research draft uploads, or an outside file address), its size
--                  and SHA-256, its status (draft → current → retired; at most ONE current), who created and who made
--                  it current, and the number of downloads (a count only: nothing about the person is stored).
--
-- Idempotent; rollback: DROP TABLE app_releases (the /get-app/ page then shows "no release").
CREATE TABLE IF NOT EXISTS app_releases (
  id            bigserial PRIMARY KEY,
  version       text NOT NULL UNIQUE CHECK (version ~ '^[0-9A-Za-z][0-9A-Za-z.+_-]{0,39}$'),
  notes         text NOT NULL DEFAULT '',
  platform      text NOT NULL DEFAULT '' CHECK (char_length(platform) <= 120),
  status        text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','current','retired')),
  filename      text,
  mime          text,
  bytes         bigint CHECK (bytes IS NULL OR bytes > 0),
  sha256        text CHECK (sha256 IS NULL OR sha256 ~ '^[0-9a-f]{64}$'),
  data          bytea,
  file_url      text CHECK (file_url IS NULL OR file_url ~ '^https://'),
  downloads     integer NOT NULL DEFAULT 0,
  created_by    text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  published_by  text,
  published_at  timestamptz,
  retired_by    text,
  retired_at    timestamptz,
  CONSTRAINT app_releases_one_file CHECK (data IS NULL OR file_url IS NULL),
  CONSTRAINT app_releases_current_has_file CHECK (status <> 'current' OR data IS NOT NULL OR file_url IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS app_releases_one_current ON app_releases ((true)) WHERE status = 'current';
