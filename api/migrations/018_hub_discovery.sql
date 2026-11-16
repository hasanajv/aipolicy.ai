-- Intelligence Hub: country-specific source discovery (Wikidata institutions and press, GDELT press and debate searches,
-- automatic promotion of outlets that keep covering a country's AI policy).
ALTER TABLE countries ADD COLUMN IF NOT EXISTS languages text[] NOT NULL DEFAULT '{}';      -- ISO 639-1 official languages
ALTER TABLE countries ADD COLUMN IF NOT EXISTS discovered_at timestamptz;                  -- last automatic source discovery
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS discovery_role text;                     -- parliament, government, ministry, regulator, newspaper, ai_org, press, search_policy, search_debate, search_eu
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS wikidata_id text;
CREATE INDEX IF NOT EXISTS news_sources_role_idx ON news_sources (country, discovery_role);
ALTER TABLE intel_jobs DROP CONSTRAINT IF EXISTS intel_jobs_type_check;
ALTER TABLE intel_jobs ADD CONSTRAINT intel_jobs_type_check CHECK (type IN ('crawl_source','process_document','discover','discover_sources','recheck','embed','coverage','briefing'));
CREATE UNIQUE INDEX IF NOT EXISTS intel_jobs_one_open_discovery ON intel_jobs (country) WHERE type = 'discover_sources' AND status IN ('queued','running');
