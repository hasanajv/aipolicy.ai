-- Intelligence pipelines: AI usage log, news desk, country policy database, weekly briefing, scheduled jobs.

-- Every AI call, successful or not. No prompt or output text is stored here.
CREATE TABLE IF NOT EXISTS ai_runs (
  id              bigserial PRIMARY KEY,
  task            text NOT NULL,
  provider        text NOT NULL,
  model           text,
  ok              boolean NOT NULL,
  error           text,
  input_tokens    integer NOT NULL DEFAULT 0,
  output_tokens   integer NOT NULL DEFAULT 0,
  ms              integer NOT NULL DEFAULT 0,
  prompt_version  text,
  at              timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_runs_at_idx ON ai_runs (at DESC);

-- ------------------------------------------------------------------ sources
-- One register for news and policy sources. `discover` = find the RSS/Atom feed on `newsroom_url` (or the homepage)
-- at run time; if there is none, the listing page itself is read (kind 'page').
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS category text;          -- wire, media, specialist, government, regulator, parliament, court, multilateral, research, civil_society, standards, company, search
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS region text;            -- Africa, Americas, Asia, Europe, Oceania, Global
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS country text;           -- ISO 3166-1 alpha-2, EU or INT
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS tier smallint NOT NULL DEFAULT 2;   -- 1 primary/official or wire, 2 established newsroom, 3 specialist or discovery
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS purpose text NOT NULL DEFAULT 'news';
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS discover boolean NOT NULL DEFAULT false;
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS newsroom_url text;
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS feed_found_at timestamptz;
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS language text;

-- Text of the article behind an item, fetched only where robots.txt allows. Kept 30 days for drafting, then removed.
CREATE TABLE IF NOT EXISTS news_item_texts (
  item_id     text PRIMARY KEY REFERENCES news_items(id) ON DELETE CASCADE,
  text        text,
  status      text NOT NULL,       -- ok, robots, http_xxx, too_large, empty, error
  fetched_at  timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------------ news desk
CREATE TABLE IF NOT EXISTS news_stories (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  status          text NOT NULL DEFAULT 'candidate' CHECK (status IN ('candidate','proposed','published','rejected')),
  score           real NOT NULL DEFAULT 0,
  headline        text,
  dek             text,
  why_it_matters  text,
  kind            text,
  jurisdictions   text[] NOT NULL DEFAULT '{}',
  topics          text[] NOT NULL DEFAULT '{}',
  significance    smallint,
  key_facts       jsonb NOT NULL DEFAULT '[]',
  primary_item    text,
  grounding       jsonb,            -- { ok, issues[] }
  reject_reason   text,
  rejected_by_ai  boolean NOT NULL DEFAULT false,
  update_of       uuid REFERENCES news_stories(id) ON DELETE SET NULL,
  ai_provider     text,
  ai_model        text,
  prompt_version  text,
  edited          boolean NOT NULL DEFAULT false,
  decided_by      text,
  decided_at      timestamptz,
  published_at    timestamptz,
  first_seen_at   timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS news_stories_status_idx ON news_stories (status, updated_at DESC);
CREATE INDEX IF NOT EXISTS news_stories_pub_idx ON news_stories (published_at DESC) WHERE status = 'published';
ALTER TABLE news_items ADD COLUMN IF NOT EXISTS story_id uuid REFERENCES news_stories(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS news_items_story_idx ON news_items (story_id);

-- ------------------------------------------------------------------ country policy database
CREATE TABLE IF NOT EXISTS countries (
  code       text PRIMARY KEY,     -- ISO 3166-1 alpha-2, EU, INT
  name       text NOT NULL,
  region     text NOT NULL,
  subregion  text NOT NULL,
  kind       text NOT NULL DEFAULT 'country'
);

ALTER TABLE hub_documents DROP CONSTRAINT IF EXISTS hub_documents_doc_type_check;
ALTER TABLE hub_documents ADD CONSTRAINT hub_documents_doc_type_check CHECK (doc_type IN ('Regulation','Bill','Draft legislation','Executive order','Strategy','Regulatory guidance','Code of practice','Standard','Consultation','Enforcement action','Court decision','Institution','Policy statement'));
ALTER TABLE hub_documents ADD COLUMN IF NOT EXISTS country text;
ALTER TABLE hub_documents ADD COLUMN IF NOT EXISTS original_title text;
ALTER TABLE hub_documents ADD COLUMN IF NOT EXISTS binding boolean;
ALTER TABLE hub_documents ADD COLUMN IF NOT EXISTS topics text[] NOT NULL DEFAULT '{}';
ALTER TABLE hub_documents ADD COLUMN IF NOT EXISTS authority text;
ALTER TABLE hub_documents ADD COLUMN IF NOT EXISTS introduced_on text;
ALTER TABLE hub_documents ADD COLUMN IF NOT EXISTS adopted_on text;
ALTER TABLE hub_documents ADD COLUMN IF NOT EXISTS effective_on text;
ALTER TABLE hub_documents ADD COLUMN IF NOT EXISTS next_milestone text;
ALTER TABLE hub_documents ADD COLUMN IF NOT EXISTS next_milestone_on text;
ALTER TABLE hub_documents ADD COLUMN IF NOT EXISTS sources jsonb NOT NULL DEFAULT '[]';   -- [{url, publisher, official, quote, field}]
ALTER TABLE hub_documents ADD COLUMN IF NOT EXISTS confidence text;
ALTER TABLE hub_documents ADD COLUMN IF NOT EXISTS last_verified_at timestamptz;
ALTER TABLE hub_documents ADD COLUMN IF NOT EXISTS source_hash text;                       -- for change detection on the official page
UPDATE hub_documents SET country = split_part(jurisdiction, '-', 1) WHERE country IS NULL;
CREATE INDEX IF NOT EXISTS hub_documents_country_idx ON hub_documents (country, published);

-- What the crawler proposes. Nothing reaches the database until a person approves it.
CREATE TABLE IF NOT EXISTS policy_proposals (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  country                text NOT NULL,
  action                 text NOT NULL CHECK (action IN ('new','update')),
  document_id            uuid REFERENCES hub_documents(id) ON DELETE CASCADE,
  fields                 jsonb NOT NULL,
  change_note            text,
  evidence               jsonb NOT NULL DEFAULT '[]',     -- [{field, quote, url, publisher, official, verified}]
  grounding              jsonb,
  needs_official_source  boolean NOT NULL DEFAULT false,
  confidence             text,
  status                 text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  reviewer               text,
  reason                 text,
  ai_provider            text,
  ai_model               text,
  prompt_version         text,
  item_ids               text[] NOT NULL DEFAULT '{}',
  created_at             timestamptz NOT NULL DEFAULT now(),
  decided_at             timestamptz
);
CREATE INDEX IF NOT EXISTS policy_proposals_status_idx ON policy_proposals (status, created_at DESC);
ALTER TABLE news_items ADD COLUMN IF NOT EXISTS policy_checked_at timestamptz;

-- ------------------------------------------------------------------ weekly briefing
CREATE TABLE IF NOT EXISTS briefings (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  week_start      date NOT NULL,
  week_end        date NOT NULL,
  status          text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','sending','sent','cancelled')),
  title           text NOT NULL,
  content         jsonb NOT NULL,      -- { summary[], sections[{heading, intro, paragraphs[{text, cites[]}]}], watch[] }
  data_pack       jsonb NOT NULL,
  grounding       jsonb,
  ai_provider     text,
  ai_model        text,
  prompt_version  text,
  created_by      text NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  edited_by       text,
  edited_at       timestamptz,
  approved_by     text,
  approved_at     timestamptz,
  sent_at         timestamptz,
  recipients      integer NOT NULL DEFAULT 0,
  failures        integer NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS briefing_deliveries (
  briefing_id      uuid NOT NULL REFERENCES briefings(id) ON DELETE CASCADE,
  subscription_id  bigint NOT NULL,
  status           text NOT NULL CHECK (status IN ('sent','failed')),
  error            text,
  at               timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (briefing_id, subscription_id)
);

-- ------------------------------------------------------------------ jobs and switches
CREATE TABLE IF NOT EXISTS job_runs (
  id           bigserial PRIMARY KEY,
  job          text NOT NULL,
  started_at   timestamptz NOT NULL DEFAULT now(),
  finished_at  timestamptz,
  ok           boolean,
  stats        jsonb,
  error        text
);
CREATE INDEX IF NOT EXISTS job_runs_job_idx ON job_runs (job, started_at DESC);
CREATE TABLE IF NOT EXISTS job_locks (job text PRIMARY KEY, locked_until timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS settings (key text PRIMARY KEY, value jsonb NOT NULL, updated_by text, updated_at timestamptz NOT NULL DEFAULT now());
