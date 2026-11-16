-- AI Policy News v2: an editorial pipeline with separate, observable stages.
--   discovered → (duplicate) → assessed → selected → awaiting_generation → generated → awaiting_verification
--   → approved → scheduled → published, with rejected and archived as exits.
-- A story is a cluster of source items (news_items.story_id) reporting one event. Source items are never edited:
-- the original headline, link, date and publisher stay as collected, whatever happens to the article.

-- ------------------------------------------------------------------ AI usage: cost per call, per article
ALTER TABLE ai_runs ADD COLUMN IF NOT EXISTS ref text;                     -- story id, edition id … what the call was for
ALTER TABLE ai_runs ADD COLUMN IF NOT EXISTS cached_tokens integer NOT NULL DEFAULT 0;
ALTER TABLE ai_runs ADD COLUMN IF NOT EXISTS cost_usd numeric(12,6);       -- null when no price is set for the model
CREATE INDEX IF NOT EXISTS ai_runs_task_at_idx ON ai_runs (task, at DESC);
CREATE INDEX IF NOT EXISTS ai_runs_ref_idx ON ai_runs (ref) WHERE ref IS NOT NULL;

-- ------------------------------------------------------------------ taxonomy (editable in the admin panel)
CREATE TABLE IF NOT EXISTS news_categories (
  slug        text PRIMARY KEY,
  name        text NOT NULL,
  description text NOT NULL DEFAULT '',
  ord         smallint NOT NULL DEFAULT 0,
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);
INSERT INTO news_categories (slug, name, description, ord) VALUES
  ('policy',     'AI Policy & Regulation',  'AI laws, regulation, national strategies, regulators, governance frameworks, accountability, transparency, public administration.', 1),
  ('politics',   'Global AI Politics',      'Government decisions, international competition, US–China, European governance, AI diplomacy, defence and national security, cooperation.', 2),
  ('technology', 'Technology & Innovation', 'Major model releases, infrastructure and compute, chips, generative AI, robotics, agents, breakthroughs, partnerships and acquisitions.', 3),
  ('research',   'AI Research',             'Academic research, scientific discoveries, evaluation, fundamental capabilities, AI in science.', 4),
  ('business',   'AI Business',             'Investment, start-ups, markets, infrastructure investment, adoption, corporate strategy, economic developments.', 5),
  ('society',    'AI & Society',            'Employment, inequality, education, healthcare, democracy, human rights, public services, social protection, development.', 6),
  ('safety',     'AI Safety & Ethics',      'AI safety research and regulation, alignment, algorithmic discrimination, incidents, ethics.', 7)
ON CONFLICT (slug) DO NOTHING;

CREATE TABLE IF NOT EXISTS news_tags (
  slug        text PRIMARY KEY,
  name        text NOT NULL,
  category    text REFERENCES news_categories(slug) ON DELETE SET NULL,   -- where the tag usually belongs (a hint)
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);
INSERT INTO news_tags (slug, name, category) VALUES
  ('ai-act','EU AI Act','policy'), ('legislation','Legislation','policy'), ('regulators','Regulators','policy'), ('national-strategy','National AI strategy','policy'),
  ('governance-frameworks','Governance frameworks','policy'), ('accountability','Accountability','policy'), ('transparency','Transparency','policy'),
  ('public-administration','Public administration','policy'), ('copyright','Copyright','policy'), ('data-protection','Data protection','policy'), ('competition','Competition','policy'),
  ('international-agreements','International agreements','politics'), ('us-china','US–China','politics'), ('european-governance','European governance','politics'),
  ('diplomacy','AI diplomacy','politics'), ('defence','Defence and security','politics'), ('export-controls','Export controls','politics'), ('elections','Elections','politics'),
  ('frontier-models','Frontier models','technology'), ('compute','Compute and infrastructure','technology'), ('chips','Chips','technology'), ('generative-ai','Generative AI','technology'),
  ('robotics','Robotics','technology'), ('agents','AI agents','technology'), ('open-models','Open models','technology'), ('acquisitions','Partnerships and acquisitions','business'),
  ('evaluation','Evaluation','research'), ('ai-for-science','AI for science','research'), ('capabilities','Capabilities','research'),
  ('investment','Investment','business'), ('startups','Start-ups','business'), ('adoption','Adoption','business'), ('markets','Markets','business'),
  ('employment','Employment and labour','society'), ('inequality','Inequality','society'), ('education','Education','society'), ('healthcare','Healthcare','society'),
  ('democracy','Democracy','society'), ('human-rights','Human rights','society'), ('public-services','Public services','society'), ('social-protection','Social protection','society'),
  ('development','Economic development','society'), ('child-safety','Child safety','society'),
  ('ai-safety','AI safety','safety'), ('alignment','Alignment','safety'), ('discrimination','Algorithmic discrimination','safety'), ('incidents','Incidents','safety'),
  ('biometrics','Biometrics and surveillance','safety'), ('ethics','Ethics','safety')
ON CONFLICT (slug) DO NOTHING;

-- ------------------------------------------------------------------ sources: monitoring and image permission
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS news_every_minutes integer NOT NULL DEFAULT 60;
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS editorial_relevance smallint NOT NULL DEFAULT 3 CHECK (editorial_relevance BETWEEN 1 AND 5);
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS news_crawls integer NOT NULL DEFAULT 0;
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS news_failures integer NOT NULL DEFAULT 0;
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS last_item_at timestamptz;            -- newest publication date seen
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS image_policy text NOT NULL DEFAULT 'none' CHECK (image_policy IN ('none','licensed'));
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS image_licence text;                  -- e.g. "Public domain (US federal government work)"
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS image_licence_url text;
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS image_attribution text;              -- e.g. "Photo: European Commission"
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS image_policy_set_by text;

-- ------------------------------------------------------------------ source items: normalisation and filtering
ALTER TABLE news_items ADD COLUMN IF NOT EXISTS language text;
ALTER TABLE news_items ADD COLUMN IF NOT EXISTS title_norm text;
ALTER TABLE news_items ADD COLUMN IF NOT EXISTS fingerprint text;                      -- simhash of title + summary (hex)
ALTER TABLE news_items ADD COLUMN IF NOT EXISTS embedding real[];
ALTER TABLE news_items ADD COLUMN IF NOT EXISTS title_en text;                         -- English title from the assessment, original kept in `title`
ALTER TABLE news_items ADD COLUMN IF NOT EXISTS filtered text;                          -- why the rule-based filter dropped it (null = kept)
ALTER TABLE news_items ADD COLUMN IF NOT EXISTS normalised_at timestamptz;
ALTER TABLE news_items ADD COLUMN IF NOT EXISTS dated boolean NOT NULL DEFAULT true;            -- false: read from a listing page, no date of its own yet
CREATE INDEX IF NOT EXISTS news_items_unnormalised_idx ON news_items (fetched_at) WHERE normalised_at IS NULL;

-- ------------------------------------------------------------------ stories: the editorial workflow
ALTER TABLE news_stories DROP CONSTRAINT IF EXISTS news_stories_status_check;
UPDATE news_stories SET status = 'discovered' WHERE status = 'candidate';
UPDATE news_stories SET status = 'awaiting_verification' WHERE status = 'proposed';
ALTER TABLE news_stories ADD CONSTRAINT news_stories_status_check CHECK (status IN ('discovered','duplicate','assessed','selected','awaiting_generation','generated','awaiting_verification','approved','scheduled','published','rejected','archived'));
ALTER TABLE news_stories ALTER COLUMN status SET DEFAULT 'discovered';
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS slug text;
CREATE UNIQUE INDEX IF NOT EXISTS news_stories_slug_idx ON news_stories (slug) WHERE slug IS NOT NULL;
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS category text REFERENCES news_categories(slug) ON DELETE SET NULL;
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}';
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS regions text[] NOT NULL DEFAULT '{}';
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS breaking boolean NOT NULL DEFAULT false;
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS priority smallint NOT NULL DEFAULT 0;      -- editor's nudge, -5 … +5
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS filter_reason text;                        -- rule-based pre-filter outcome
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS editorial_score real;                      -- 0–100, weighted dimensions
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS dims jsonb;                                -- { global, policy, technology, society, novelty, credibility, audience } 0–10
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS confidence text CHECK (confidence IN ('high','medium','low'));
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS assessment jsonb;                          -- headline_en, reasons, flags, entities …
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS assessed_at timestamptz;
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS assessed_items integer NOT NULL DEFAULT 0;   -- items in the cluster when assessed (reassess only when it grows)
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS sensitivity text[] NOT NULL DEFAULT '{}';   -- legal, political, allegation, conflicting, health, security
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS review_reasons text[] NOT NULL DEFAULT '{}';
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS quality jsonb;                             -- { ok, checks: [{ id, ok, severity, detail }] }
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS claims jsonb NOT NULL DEFAULT '[]';
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS words integer;
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS gen jsonb;                                 -- { model, input, output, cost, ms, attempts, prompt_version }
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS gen_attempts smallint NOT NULL DEFAULT 0;
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS generated_at timestamptz;
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS selected_at timestamptz;
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS selected_by text;
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS scheduled_for timestamptz;
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS approved_by text;
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS approved_at timestamptz;
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS archived_at timestamptz;
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS event_date date;
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1;
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS corrections jsonb NOT NULL DEFAULT '[]';   -- [{ at, kind: correction|update, text }] shown on the article
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS duplicate_of uuid REFERENCES news_stories(id) ON DELETE SET NULL;
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS research_note text;
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS hub_development_id uuid;
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS public_updated_at timestamptz;             -- last substantive change after publication
CREATE INDEX IF NOT EXISTS news_stories_status2_idx ON news_stories (status, editorial_score DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS news_stories_category_idx ON news_stories (category, published_at DESC) WHERE status = 'published';
CREATE INDEX IF NOT EXISTS news_stories_scheduled_idx ON news_stories (scheduled_for) WHERE status = 'scheduled';
UPDATE news_stories SET category = CASE WHEN kind IN ('legislation','regulation','guidance','standard','enforcement','court','government') THEN 'policy'
  WHEN kind = 'multilateral' THEN 'politics' WHEN kind = 'safety' THEN 'safety' WHEN kind = 'research' THEN 'research' WHEN kind = 'industry' THEN 'technology' ELSE 'policy' END
  WHERE category IS NULL AND headline IS NOT NULL;

CREATE TABLE IF NOT EXISTS news_story_versions (
  id          bigserial PRIMARY KEY,
  story_id    uuid NOT NULL REFERENCES news_stories(id) ON DELETE CASCADE,
  version     integer NOT NULL,
  data        jsonb NOT NULL,             -- headline, dek, body, category, tags, jurisdictions, image, scheduled_for …
  source      text NOT NULL CHECK (source IN ('ai','editor','system')),
  editor      text,
  note        text,
  at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (story_id, version)
);

-- Links from a story to what the Intelligence Hub already holds. Existing records only: never created from news.
CREATE TABLE IF NOT EXISTS news_story_links (
  story_id    uuid NOT NULL REFERENCES news_stories(id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('country','record','institution','development','story')),
  ref         text NOT NULL,
  label       text,
  added_by    text NOT NULL DEFAULT 'auto',
  PRIMARY KEY (story_id, kind, ref)
);

-- ------------------------------------------------------------------ images: permission before publication
CREATE TABLE IF NOT EXISTS news_image_assets (
  id               bigserial PRIMARY KEY,
  story_id         uuid NOT NULL REFERENCES news_stories(id) ON DELETE CASCADE,
  kind             text NOT NULL CHECK (kind IN ('publisher','official','licensed_api','upload','generated')),
  url              text NOT NULL,                    -- where the image came from
  page_url         text,                             -- the page it was published on
  source_name      text,
  creator          text,
  copyright_holder text,
  licence          text,
  licence_url      text,
  attribution      text,                             -- the credit line shown under the image
  width            integer,
  height           integer,
  mime             text,
  sha256           text,                             -- stored file (deduplicated across stories)
  status           text NOT NULL DEFAULT 'candidate' CHECK (status IN ('candidate','approved','rejected')),
  reason           text,                             -- why approved automatically, or why rejected
  alt              text,
  decided_by       text,
  decided_at       timestamptz,
  retrieved_at     timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (story_id, url)
);
CREATE INDEX IF NOT EXISTS news_image_assets_status_idx ON news_image_assets (status, created_at DESC);
CREATE TABLE IF NOT EXISTS news_image_variants (
  sha256   text NOT NULL,
  width    integer NOT NULL,
  format   text NOT NULL CHECK (format IN ('webp','avif','jpeg')),
  data     bytea NOT NULL,
  height   integer NOT NULL,
  bytes    integer NOT NULL,
  PRIMARY KEY (sha256, width, format)
);
ALTER TABLE news_stories ADD COLUMN IF NOT EXISTS image_asset_id bigint REFERENCES news_image_assets(id) ON DELETE SET NULL;
-- AI illustrations are no longer made automatically; an editor may still ask for one for a specific story.
UPDATE settings SET value = '{"auto": false}' WHERE key = 'news.pictures';
-- Publisher preview images were attached without a licence check: they stay on record as candidates, not on the site.
INSERT INTO news_image_assets (story_id, kind, url, page_url, source_name, status, reason, alt)
  SELECT id, CASE WHEN image->>'kind' = 'generated' THEN 'generated' ELSE 'publisher' END, image->>'url', image->>'page', replace(replace(coalesce(image->>'credit', ''), 'Photo: ', ''), 'Image: ', ''),
    CASE WHEN image->>'kind' = 'generated' THEN 'approved' ELSE 'candidate' END,
    CASE WHEN image->>'kind' = 'generated' THEN 'AI illustration made before v2, labelled as such' ELSE 'Attached before licence checks: needs a licence decision' END, image->>'alt'
  FROM news_stories WHERE image IS NOT NULL AND image->>'url' IS NOT NULL ON CONFLICT DO NOTHING;

-- ------------------------------------------------------------------ daily briefing (from published articles only)
CREATE TABLE IF NOT EXISTS news_briefings (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  day          date NOT NULL UNIQUE,
  headline     text NOT NULL,
  intro        text NOT NULL,
  items        jsonb NOT NULL,              -- [{ story_id, text }]
  status       text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','withdrawn')),
  checks       jsonb,
  model        text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  decided_by   text
);

-- ------------------------------------------------------------------ editable, versioned prompts
CREATE TABLE IF NOT EXISTS prompt_versions (
  id          bigserial PRIMARY KEY,
  name        text NOT NULL,
  version     integer NOT NULL,
  text        text NOT NULL,
  note        text,
  active      boolean NOT NULL DEFAULT false,
  created_by  text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (name, version)
);
CREATE UNIQUE INDEX IF NOT EXISTS prompt_versions_active_idx ON prompt_versions (name) WHERE active;

-- ------------------------------------------------------------------ web push (opt-in on a device; no account)
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id            bigserial PRIMARY KEY,
  endpoint      text NOT NULL UNIQUE,
  keys          jsonb NOT NULL,
  topics        text[] NOT NULL DEFAULT '{breaking}',
  platform      text NOT NULL DEFAULT 'web',
  failures      integer NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_sent_at  timestamptz
);
CREATE TABLE IF NOT EXISTS push_sends (
  id          bigserial PRIMARY KEY,
  story_id    uuid REFERENCES news_stories(id) ON DELETE SET NULL,
  topic       text NOT NULL,
  title       text NOT NULL,
  sent        integer NOT NULL DEFAULT 0,
  failed      integer NOT NULL DEFAULT 0,
  sent_by     text NOT NULL,
  at          timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------------ jobs: news stages on the shared queue
ALTER TABLE intel_jobs ADD COLUMN IF NOT EXISTS story_id uuid REFERENCES news_stories(id) ON DELETE CASCADE;
ALTER TABLE intel_jobs DROP CONSTRAINT IF EXISTS intel_jobs_type_check;
ALTER TABLE intel_jobs ADD CONSTRAINT intel_jobs_type_check CHECK (type IN ('crawl_source','process_document','discover','discover_sources','import_external','recheck','embed','coverage','briefing',
  'news_crawl','news_cycle','news_write','news_research','news_discover'));
CREATE UNIQUE INDEX IF NOT EXISTS intel_jobs_one_open_news_crawl ON intel_jobs (source_id) WHERE type = 'news_crawl' AND status IN ('queued','running');
CREATE UNIQUE INDEX IF NOT EXISTS intel_jobs_one_open_news_write ON intel_jobs (story_id) WHERE type IN ('news_write','news_research') AND status IN ('queued','running');
CREATE UNIQUE INDEX IF NOT EXISTS intel_jobs_one_open_news_cycle ON intel_jobs (type) WHERE type IN ('news_cycle','news_discover') AND status IN ('queued','running');

-- ------------------------------------------------------------------ settings
UPDATE settings SET value = '{"target": 5, "max": 8, "breakingMax": 2}' WHERE key = 'news.edition';
INSERT INTO settings (key, value, updated_by) VALUES
  ('news.edition', '{"target": 5, "max": 8, "breakingMax": 2}', 'system'),
  ('news.weights', '{"global": 20, "policy": 20, "technology": 15, "society": 15, "novelty": 15, "credibility": 10, "audience": 5}', 'system'),
  ('news.thresholds', '{"preScore": 4, "minScore": 60, "breakingScore": 88, "minConfidence": "medium", "maxAgeHours": 72, "assessBatch": 15, "assessPerCycle": 45}', 'system'),
  ('news.models', '{"assess": "gpt-5-nano", "write": "gpt-5-mini", "escalate": null, "verify": "gpt-5-mini", "fallback": false}', 'system'),
  ('news.generation', '{"minWords": 200, "maxWords": 300, "maxInputTokens": 12000, "maxOutputTokens": 6000, "timeoutMs": 120000, "maxAttempts": 2, "evidenceCharsPerSource": 2500, "aiReview": "risky"}', 'system'),
  ('news.budget', '{"dailyUsd": 3, "monthlyUsd": 60, "maxCallsPerDay": 400}', 'system'),
  ('news.autopublish', '{"enabled": false, "minScore": 75, "maxTier": 2}', 'system'),
  ('news.slots', '{"times": ["06:30", "09:30", "12:30", "15:30", "18:30"]}', 'system'),
  ('news.crawler', '{"paused": false}', 'system')
ON CONFLICT (key) DO NOTHING;
-- Prices are an admin's to confirm. These are OpenAI's published list prices per million tokens as of August 2025.
INSERT INTO settings (key, value, updated_by) VALUES
  ('ai.prices', '{"gpt-5-nano": {"input": 0.05, "cached": 0.005, "output": 0.40}, "gpt-5-mini": {"input": 0.25, "cached": 0.025, "output": 2.00}, "gpt-5": {"input": 1.25, "cached": 0.125, "output": 10.00}, "gpt-4.1-mini": {"input": 0.40, "cached": 0.10, "output": 1.60}, "gpt-4o-mini": {"input": 0.15, "cached": 0.075, "output": 0.60}, "text-embedding-3-small": {"input": 0.02, "output": 0}}', 'system'),
  ('ai.prices.note', '{"text": "Pre-filled with OpenAI list prices as published in August 2025. Confirm against your OpenAI pricing page and add any model you use; calls to a model without a price are counted but not costed."}', 'system')
ON CONFLICT (key) DO NOTHING;
