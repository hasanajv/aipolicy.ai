-- Columns added after 021 and 022 were first applied (idempotent: already present on a fresh database).
ALTER TABLE news_items ADD COLUMN IF NOT EXISTS dated boolean NOT NULL DEFAULT true;     -- false: read from a listing page, no date of its own yet
ALTER TABLE newsletter_editions ADD COLUMN IF NOT EXISTS request text;
ALTER TABLE newsletter_editions ADD COLUMN IF NOT EXISTS request_arg jsonb;
ALTER TABLE newsletter_editions ADD COLUMN IF NOT EXISTS request_by text;
ALTER TABLE newsletter_editions ADD COLUMN IF NOT EXISTS requested_at timestamptz;
ALTER TABLE newsletter_editions ADD COLUMN IF NOT EXISTS last_error text;

-- Assessment model: gpt-5-mini separated important from routine stories far better than gpt-5-nano in a side-by-side
-- test on real candidates (about 5× the price, a few dollars a month at expected volumes). Only changed where the
-- setting is still the system default.
UPDATE settings SET value = jsonb_set(value, '{assess}', '"gpt-5-mini"') WHERE key = 'news.models' AND value->>'assess' = 'gpt-5-nano' AND updated_by = 'system';
UPDATE settings SET value = jsonb_set(value, '{select}', '"gpt-5-mini"') WHERE key = 'newsletter.models' AND value->>'select' = 'gpt-5-nano' AND updated_by = 'system';
