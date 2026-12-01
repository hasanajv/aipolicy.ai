-- AI Policy News — the daily "Top 5 in AI" digest WITHOUT AI (owner, 1 Dec 2026: "the news needs to be crawled as they
-- previously were, with 5 top global ai news per day. as planned before."; docs/NEWS-DIGEST.md).
--
-- While AI is off, the daily window cannot write articles. Instead it selects, by written rules (rule version in
-- news_digests.rule_version; code api/src/news/digest.ts), the day's five most important AI stories from the stories the
-- crawler already collected and clustered, and lists each one with the publisher's own headline and short description
-- (from the feed; never written by aipolicy, never by AI), the source, the date, a link to the original and the other
-- sources that reported it. Nothing is public until an editor approves the day (or a Super Administrator has switched
-- auto-publish on; off by default).
--
-- Compatible with the article pipeline: each digest item points at its news_stories row, so the same five can become
-- full articles once AI is switched on.
--
-- Additive only: two new tables and one settings row (inserted only when absent). Nothing existing changes.
-- Rollback: DROP TABLE news_digest_items; DROP TABLE news_digests; DELETE FROM settings WHERE key = 'news.digest' AND updated_by = 'migration 340'.
CREATE TABLE IF NOT EXISTS news_digests (
  day           date PRIMARY KEY,                       -- UTC day; one digest a day
  status        text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','published','empty')),
  rule_version  text NOT NULL,                          -- the selection rule used (digest.ts DIGEST_RULE_VERSION)
  built_at      timestamptz NOT NULL DEFAULT now(),
  built_by      text NOT NULL DEFAULT 'scheduler',
  candidates    integer NOT NULL DEFAULT 0,             -- stories considered
  sources       integer NOT NULL DEFAULT 0,             -- distinct sources behind the considered stories
  shortfall     text,                                   -- why fewer than five, in plain words (null when five)
  skipped       jsonb NOT NULL DEFAULT '{}'::jsonb,     -- counts per rule that set a candidate aside
  published_at  timestamptz,
  published_by  text
);
CREATE TABLE IF NOT EXISTS news_digest_items (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  day           date NOT NULL REFERENCES news_digests(day),
  rank          integer NOT NULL CHECK (rank BETWEEN 1 AND 5),
  story_id      uuid REFERENCES news_stories(id),       -- the clustered story: can become a full article later
  headline      text NOT NULL,                          -- the publisher's own headline
  description   text,                                   -- the publisher's own short description from the feed, or null
  language      text,
  source_id     text,
  source_name   text NOT NULL,
  url           text NOT NULL,                          -- the original
  published_at  timestamptz,
  also          jsonb NOT NULL DEFAULT '[]'::jsonb,     -- [{ name, url }] other sources that reported the same event
  score         numeric(8,2) NOT NULL DEFAULT 0,
  score_detail  jsonb NOT NULL DEFAULT '{}'::jsonb,     -- the points per rule, for the admin page
  status        text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  reject_reason text,
  reviewed_by   text,
  reviewed_at   timestamptz,
  UNIQUE (day, rank)
);
CREATE INDEX IF NOT EXISTS news_digest_items_day_idx ON news_digest_items (day DESC);
CREATE INDEX IF NOT EXISTS news_digest_items_story_idx ON news_digest_items (story_id);

-- Auto-publish is OFF: every day waits for an editor's approval. Only a Super Administrator can switch it on.
INSERT INTO settings (key, value, updated_by, updated_at) VALUES ('news.digest', '{"autoPublish": false}'::jsonb, 'migration 340', now())
ON CONFLICT (key) DO NOTHING;
