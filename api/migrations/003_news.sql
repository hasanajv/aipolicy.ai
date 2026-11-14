-- AI Policy News (newsroom). Headlines are collected from official RSS/Atom feeds listed in
-- news-sources.json. We store the headline, link, publisher, date and a short excerpt only — the full
-- text stays with the publisher. Nothing here is personal data.
CREATE TABLE IF NOT EXISTS news_sources (
  id              text PRIMARY KEY,
  name            text NOT NULL,
  homepage        text NOT NULL,
  feed_url        text,
  jurisdiction    text,
  ai_only         boolean NOT NULL DEFAULT false,
  active          boolean NOT NULL DEFAULT true,
  etag            text,
  last_modified   text,
  last_fetched_at timestamptz,
  last_status     text,
  last_error      text
);

CREATE TABLE IF NOT EXISTS news_items (
  id            text PRIMARY KEY,               -- sha256 of the canonical URL (first 32 hex)
  source_id     text NOT NULL REFERENCES news_sources(id) ON DELETE CASCADE,
  title         text NOT NULL,
  url           text NOT NULL,
  summary       text,
  published_at  timestamptz NOT NULL,
  fetched_at    timestamptz NOT NULL DEFAULT now(),
  jurisdictions text[] NOT NULL DEFAULT '{}',
  topics        text[] NOT NULL DEFAULT '{}',
  hidden        boolean NOT NULL DEFAULT false   -- editorial takedown without deleting the record
);
CREATE INDEX IF NOT EXISTS news_items_published_idx ON news_items (published_at DESC, id DESC) WHERE NOT hidden;
CREATE INDEX IF NOT EXISTS news_items_jur_idx ON news_items USING gin (jurisdictions);
CREATE INDEX IF NOT EXISTS news_items_topic_idx ON news_items USING gin (topics);
