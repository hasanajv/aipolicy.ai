-- Audience figures without cookies or stored identifiers.
-- Page views carry no identifier at all. Unique visitors are counted with a hash of (address + browser + a random
-- salt for that day or week); the salt is deleted when the period ends, after which the hashes cannot be linked to
-- anyone or to each other. Addresses are never stored.
CREATE TABLE IF NOT EXISTS analytics_salts (period text PRIMARY KEY, salt text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS page_views (
  id        bigserial PRIMARY KEY,
  at        timestamptz NOT NULL DEFAULT now(),
  path      text NOT NULL,
  story_id  uuid,
  referrer  text,               -- the referring site's host only
  platform  text NOT NULL CHECK (platform IN ('web','app')),
  device    text NOT NULL CHECK (device IN ('mobile','tablet','desktop'))
);
CREATE INDEX IF NOT EXISTS page_views_at_idx ON page_views (at);
CREATE TABLE IF NOT EXISTS visitors_daily (day date NOT NULL, hash text NOT NULL, platform text NOT NULL, PRIMARY KEY (day, hash));
CREATE TABLE IF NOT EXISTS visitors_weekly (week date NOT NULL, hash text NOT NULL, platform text NOT NULL, PRIMARY KEY (week, hash));
