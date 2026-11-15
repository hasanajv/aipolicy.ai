-- AI Policy News as a daily edition: when each story was drafted, and the edition target (8 to 12 stories a day).
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS drafted_at timestamptz;
CREATE INDEX IF NOT EXISTS news_stories_published_idx ON news_stories (published_at DESC) WHERE status = 'published';
INSERT INTO settings (key, value, updated_by) VALUES ('news.edition', '{"min": 8, "max": 12}', 'system') ON CONFLICT (key) DO NOTHING;
