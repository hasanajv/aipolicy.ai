-- M4.10: unified source discovery (brief §6 "automated source discovery suggesting new sources; review before trusted";
-- docs/SOURCE-REGISTRY.md §10).
--
-- One table of suggested sources, fed by every discovery path of the platform:
--   hub_link            official-looking sites linked from pages the Hub crawler read (intel/crawler.ts; the earlier
--                       intel_source_suggestions rows are imported once, their status kept in step)
--   hub_wikidata        country institutions, press and AI organisations found on Wikidata (intel/discovery.ts)
--   hub_press           outlets that keep appearing in a country's press-search results (intel/discovery.ts promoteDomains)
--   news_discovery      domains that keep reporting assessed news stories (news/jobs.ts newsDiscover)
--   document_link       addresses of registers, regulators, legislative, procurement and standards portals named in
--                       documents collected from official sources (modules/discovery/run.ts)
--   rss_autodiscovery   <link rel="alternate"> feeds declared by a registered or suggested site
--   sitemap             sitemaps declared in robots.txt or at /sitemap.xml
--   url_pattern         publication pages (news, press, decisions, publications, consultations …) found by fixed
--                       URL and link-text patterns on a registered or suggested site
--   open_data_catalogue datasets found by searching free CKAN and Socrata catalogue APIs (algorithm register, AI
--                       inventory, procurement, …)
--   manual              added by a person
-- No AI anywhere: every rule is deterministic and recorded with its evidence.
--
-- A suggestion is never a trusted source. A person decides (automation class C): accept (a src_sources row is created,
-- SWITCHED OFF until a person switches it on), reject, or merge with an existing source (only empty fields of the source
-- may be filled). Paid, login-only, robots- or terms-refused addresses are recorded with that access value and can only
-- ever be registered as "not collected".
CREATE TABLE IF NOT EXISTS src_suggestions (
  id                bigserial PRIMARY KEY,
  url               text NOT NULL,                      -- the proposed address (site, feed, sitemap, dataset or API)
  url_key           text NOT NULL UNIQUE,               -- host without www, lower case, path without trailing slash, query kept
  domain            text NOT NULL,
  name              text,
  kind              text NOT NULL DEFAULT 'website' CHECK (kind IN ('website','feed','sitemap','publication_page','dataset','api','catalogue')),
  connector         text,                               -- proposed collection method (modules/sources/vocab.ts CONNECTORS)
  feed_url          text, data_url text, api_url text,
  country           text,                               -- ISO 3166-1 alpha-2, EU, INT or NULL (unknown)
  jurisdiction      text,
  category          text,                               -- proposed registry category (vocab.ts CATEGORIES)
  datasets          text[] NOT NULL DEFAULT '{}',       -- proposed ds_datasets ids
  languages         text[] NOT NULL DEFAULT '{}',
  official          boolean,                            -- the address looks official (fixed host rules); NULL = not judged
  official_basis    text,                               -- the rule that judged it (host:.gov.uk, category:regulator, …)
  found_by          text[] NOT NULL DEFAULT '{}',       -- every discovery path that proposed it (see above)
  rules             text[] NOT NULL DEFAULT '{}',       -- the deterministic rules that matched (pattern:press, ckan:query:"algorithm register", …)
  evidence          jsonb NOT NULL DEFAULT '[]',        -- [{method, rule, found_on, text, at, detail}] (newest first, at most 20)
  seen              integer NOT NULL DEFAULT 1,
  -- What the probe found (robots.txt, terms, licence); never a decision.
  robots_status     text NOT NULL DEFAULT 'not_checked' CHECK (robots_status IN ('not_checked','allowed','disallowed','none','error')),
  robots_checked_at timestamptz,
  terms_url         text,
  terms_note        text,
  licence           text,
  licence_basis     text,
  access            text NOT NULL DEFAULT 'public',     -- proposed src_sources.access (public, free_registration, not_collected_*)
  free_public       text NOT NULL DEFAULT 'unknown' CHECK (free_public IN ('yes','no','unknown')),
  free_public_basis text,
  probe_status      text NOT NULL DEFAULT 'not_probed' CHECK (probe_status IN ('not_probed','probed','failed','skipped')),
  probe_error       text,
  probed_at         timestamptz,
  -- Matching against the registry.
  matched_source_id text REFERENCES src_sources(id) ON DELETE SET NULL,   -- a registered source on the same site (merge candidate)
  match_kind        text CHECK (match_kind IS NULL OR match_kind IN ('same_site','same_institution')),
  -- The person's decision.
  status            text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','rejected','merged')),
  decided_by        text,
  decided_at        timestamptz,
  decision_note     text,
  source_id         text REFERENCES src_sources(id) ON DELETE SET NULL,   -- created (accepted) or merged into
  origin_refs       text[] NOT NULL DEFAULT '{}',       -- legacy rows behind it: intel_source_suggestions:<id>, news_sources:<id>
  first_seen_at     timestamptz NOT NULL DEFAULT now(),
  last_seen_at      timestamptz NOT NULL DEFAULT now(),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT src_suggestions_decided CHECK (status = 'pending' OR (decided_by IS NOT NULL AND decided_at IS NOT NULL)),
  CONSTRAINT src_suggestions_source CHECK (status NOT IN ('accepted','merged') OR source_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS src_suggestions_status_idx ON src_suggestions (status, last_seen_at DESC);
CREATE INDEX IF NOT EXISTS src_suggestions_country_idx ON src_suggestions (country);
CREATE INDEX IF NOT EXISTS src_suggestions_domain_idx ON src_suggestions (domain);
CREATE INDEX IF NOT EXISTS src_suggestions_found_idx ON src_suggestions USING gin (found_by);

-- Which registered sites the deterministic probe has looked at, and when (so each is probed again only after its interval).
CREATE TABLE IF NOT EXISTS src_discovery_probes (
  target        text PRIMARY KEY,                     -- src:<source id> or sg:<suggestion id> or catalogue:<portal id>
  probed_at     timestamptz NOT NULL DEFAULT now(),
  ok            boolean NOT NULL,
  found         integer NOT NULL DEFAULT 0,
  message       text
);
