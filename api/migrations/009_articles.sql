-- AI Policy News as full articles: a ~200-word body and a picture for each story.
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS body text;
-- image: { kind: 'source' | 'generated', url, credit, alt, page } — 'source' is the publisher's own preview image (rights: check before use);
-- 'generated' is an AI illustration stored in news_images and labelled as such.
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS image jsonb;
ALTER TABLE news_item_texts ADD COLUMN IF NOT EXISTS image_url text;
CREATE TABLE IF NOT EXISTS news_images (
  story_id    uuid PRIMARY KEY REFERENCES news_stories(id) ON DELETE CASCADE,
  mime        text NOT NULL,
  data        bytea NOT NULL,
  prompt      text,
  model       text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
-- The edition aims at 10 stories a day.
UPDATE settings SET value = '{"min": 10, "max": 12}' WHERE key = 'news.edition' AND value = '{"min": 8, "max": 12}'::jsonb;
INSERT INTO settings (key, value, updated_by) VALUES ('news.pictures', '{"auto": true}', 'system') ON CONFLICT (key) DO NOTHING;
