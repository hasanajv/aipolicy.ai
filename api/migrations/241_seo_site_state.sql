-- SEO programme (owner decisions D3 and D6, 24 Nov 2026): the state of the website rebuild after publication and of the
-- IndexNow notifications. One row.
--   D3: the website is rebuilt after a publication change at most every 6 hours, and only if something changed: the
--       worker compares the SEO manifest's hash with the hash of the last rebuild it asked for (modules/publishing/rebuild.ts).
--   D6: IndexNow is told about the addresses that were added, changed or removed, read from the LIVE site's sitemaps after
--       a deploy, so only addresses that really exist are sent (modules/seo/indexnow.ts). Nothing about visitors is kept.
CREATE TABLE IF NOT EXISTS seo_site_state (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  manifest_hash text,                    -- hash of the SEO manifest at the last rebuild request
  rebuild_requested_at timestamptz,      -- when the deploy hook was last called
  rebuild_status text,                   -- 'requested' | 'failed: …'
  rebuild_checked_at timestamptz,        -- the last time the worker compared hashes
  pending_reason text,                   -- a publication change that asked for a rebuild (news), until it is requested
  sitemap_snapshot jsonb,                -- {url: lastmod|null} of the live sitemaps at the last IndexNow notification
  indexnow_at timestamptz,
  indexnow_status text,
  indexnow_last jsonb                    -- counts of the last notification: {added, changed, removed, sent}
);
INSERT INTO seo_site_state (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
