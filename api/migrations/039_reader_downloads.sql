-- Bulk data downloads (CSV, JSON, Excel) of the three public databases need a free reader account
-- (api/src/account/downloads.ts). Each download is recorded so that staff can see which data is in demand:
-- the account, the database, the format, the filters that were asked for, and the time. No IP address, no user agent.
-- Deleting an account deletes its rows here at once (ON DELETE CASCADE), as for everything else linked to an account.

CREATE TABLE IF NOT EXISTS reader_downloads (
  id             bigserial PRIMARY KEY,
  user_id        uuid NOT NULL REFERENCES reader_users(id) ON DELETE CASCADE,
  database       text NOT NULL CHECK (database IN ('intel','algorithms','incidents')),
  format         text NOT NULL CHECK (format IN ('csv','json','xlsx')),
  filters        jsonb NOT NULL DEFAULT '{}'::jsonb,
  downloaded_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reader_downloads_time_idx ON reader_downloads (downloaded_at DESC);
CREATE INDEX IF NOT EXISTS reader_downloads_user_idx ON reader_downloads (user_id, downloaded_at DESC);
