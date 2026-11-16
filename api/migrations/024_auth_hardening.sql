-- Two-step sign-in: wrong codes count towards a lock (like wrong passwords), and an accepted code cannot be used twice.
ALTER TABLE staff_users ADD COLUMN IF NOT EXISTS failed_codes int NOT NULL DEFAULT 0;
ALTER TABLE staff_users ADD COLUMN IF NOT EXISTS totp_last_step bigint;

-- AIPolicy Weekly: one sending run per edition at a time (a lease renewed while it runs), so a send that outlives the
-- worker's lock, or a send started by hand during a scheduled one, never mails anyone twice.
ALTER TABLE newsletter_editions ADD COLUMN IF NOT EXISTS send_lease_until timestamptz;

-- AIPolicy News: a story the model leaves out of its batch answer is retried at most three times (each try costs a call).
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS assess_misses smallint NOT NULL DEFAULT 0;
