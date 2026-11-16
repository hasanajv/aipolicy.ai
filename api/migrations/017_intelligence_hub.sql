-- Intelligence Hub v2: an evidence-first global AI governance database.
--
-- Everything substantive is a row with structured columns (for filters, comparisons and reports) and is traceable to
-- evidence: intel_evidence links a field of a record to a quote in a retrieved document or an official URL.
-- Nothing the pipeline extracts is public until it is verified (by a person, or by an automatic rule an admin switched on).
-- Previous values are never overwritten silently: every change to a record writes intel_record_versions.
--
-- The earlier hub tables (hub_documents, hub_document_events, policy_proposals) are migrated into these tables at the
-- end of this file and kept, unused, for one release.

-- ------------------------------------------------------------------ taxonomy
ALTER TABLE countries ADD COLUMN IF NOT EXISTS slug text;
ALTER TABLE countries ADD COLUMN IF NOT EXISTS priority smallint NOT NULL DEFAULT 3;       -- 1 = researched first and most often
ALTER TABLE countries ADD COLUMN IF NOT EXISTS research_note text;                         -- coverage limitations, written by editors
CREATE UNIQUE INDEX IF NOT EXISTS countries_slug_idx ON countries (slug);

CREATE TABLE IF NOT EXISTS intel_groups (
  code         text PRIMARY KEY,                 -- eu, western_balkans, oecd, g7 …
  name         text NOT NULL,
  kind         text NOT NULL CHECK (kind IN ('region','organisation')),
  definition   text NOT NULL,                    -- how membership is defined (shown on the methodology page)
  source_url   text
);
CREATE TABLE IF NOT EXISTS intel_group_members (
  group_code   text NOT NULL REFERENCES intel_groups(code) ON DELETE CASCADE,
  country      text NOT NULL REFERENCES countries(code) ON DELETE CASCADE,
  role         text NOT NULL DEFAULT 'member',
  since        text,
  PRIMARY KEY (group_code, country)
);
CREATE TABLE IF NOT EXISTS intel_sectors (code text PRIMARY KEY, name text NOT NULL, description text NOT NULL DEFAULT '', sort smallint NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS intel_themes  (code text PRIMARY KEY, name text NOT NULL, description text NOT NULL DEFAULT '', sort smallint NOT NULL DEFAULT 0);

-- ------------------------------------------------------------------ sources (the existing registry, extended)
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS grade char(1);                     -- A official primary … E other
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS institution text;
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS hub boolean NOT NULL DEFAULT false;   -- monitored by the Intelligence Hub crawler
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS crawl_method text NOT NULL DEFAULT 'feed';
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS start_urls text[] NOT NULL DEFAULT '{}';
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS include_patterns text[] NOT NULL DEFAULT '{}';
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS content_types text[] NOT NULL DEFAULT '{}';
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS languages text[] NOT NULL DEFAULT '{}';
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS frequency_hours integer NOT NULL DEFAULT 24;
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS priority smallint NOT NULL DEFAULT 5;
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS robots_status text NOT NULL DEFAULT 'unknown';
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS robots_checked_at timestamptz;
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS last_success_at timestamptz;
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS last_change_at timestamptz;
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS hub_crawls integer NOT NULL DEFAULT 0;
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS hub_failures integer NOT NULL DEFAULT 0;
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS notes text;
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS added_by text;
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
CREATE INDEX IF NOT EXISTS news_sources_hub_idx ON news_sources (hub, active, priority);

CREATE TABLE IF NOT EXISTS intel_source_countries (
  source_id  text NOT NULL REFERENCES news_sources(id) ON DELETE CASCADE,
  country    text NOT NULL REFERENCES countries(code) ON DELETE CASCADE,
  PRIMARY KEY (source_id, country)
);
CREATE INDEX IF NOT EXISTS intel_source_countries_c_idx ON intel_source_countries (country);
CREATE TABLE IF NOT EXISTS intel_source_events (               -- crawl history and errors per source
  id          bigserial PRIMARY KEY,
  source_id   text NOT NULL REFERENCES news_sources(id) ON DELETE CASCADE,
  job_id      bigint,
  ok          boolean NOT NULL,
  http_status integer,
  message     text,
  found       integer NOT NULL DEFAULT 0,
  new_docs    integer NOT NULL DEFAULT 0,
  changed     integer NOT NULL DEFAULT 0,
  at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS intel_source_events_idx ON intel_source_events (source_id, at DESC);
CREATE TABLE IF NOT EXISTS intel_source_suggestions (           -- automatic source discovery: official sites cited in retrieved documents
  id           bigserial PRIMARY KEY,
  url          text NOT NULL,
  domain       text NOT NULL UNIQUE,
  country      text REFERENCES countries(code) ON DELETE SET NULL,
  name         text,
  reason       text NOT NULL,
  seen         integer NOT NULL DEFAULT 1,
  status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','added','dismissed')),
  decided_by   text,
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------------ institutions
CREATE TABLE IF NOT EXISTS intel_institutions (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  country             text REFERENCES countries(code),           -- null for international bodies
  name                text NOT NULL,                             -- English name
  original_name       text,
  type                text NOT NULL,
  mandate             text,
  legal_basis         text,
  responsibilities    text,
  supervisory_powers  text CHECK (supervisory_powers IN ('yes','no','unknown')) DEFAULT 'unknown',
  enforcement_powers  text CHECK (enforcement_powers IN ('yes','no','unknown')) DEFAULT 'unknown',
  powers_note         text,
  website             text,
  established_on      text,
  status              text NOT NULL DEFAULT 'active' CHECK (status IN ('active','planned','abolished','unknown')),
  state               text NOT NULL DEFAULT 'awaiting_verification',
  confidence          text,
  last_verified_at    timestamptz,
  verified_by         text,
  published_at        timestamptz,
  created_by          text NOT NULL DEFAULT 'pipeline',
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  deleted_at          timestamptz,
  search              tsvector GENERATED ALWAYS AS (to_tsvector('simple', coalesce(name,'') || ' ' || coalesce(original_name,'') || ' ' || coalesce(mandate,''))) STORED
);
CREATE INDEX IF NOT EXISTS intel_institutions_country_idx ON intel_institutions (country, state);
CREATE INDEX IF NOT EXISTS intel_institutions_search_idx ON intel_institutions USING gin (search);
CREATE UNIQUE INDEX IF NOT EXISTS intel_institutions_name_idx ON intel_institutions (coalesce(country,'INT'), lower(name)) WHERE deleted_at IS NULL;

-- ------------------------------------------------------------------ intelligence records
-- One table for every kind of record (class-table style: the columns that apply depend on `kind`), so evidence,
-- versions, relationships and verification work the same way for laws, strategies, debates and agreements.
CREATE TABLE IF NOT EXISTS intel_records (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind                 text NOT NULL CHECK (kind IN ('legal','policy','discussion','consultation','enforcement','court','agreement','research')),
  subtype              text NOT NULL,
  country              text REFERENCES countries(code),          -- null = international (agreements, multilateral frameworks)
  institution_id       uuid REFERENCES intel_institutions(id) ON DELETE SET NULL,
  title                text NOT NULL,                            -- English title (official English title or translation)
  original_title       text,
  original_language    text,
  title_machine_translated boolean NOT NULL DEFAULT false,
  status               text,                                     -- see taxonomy.ts: LEGAL_STATUSES / POLICY_STATUSES …
  ai_relation          text CHECK (ai_relation IN ('ai_specific','ai_provisions','indirect')),
  binding              boolean,
  -- dates, as precise as the evidence allows: YYYY, YYYY-MM or YYYY-MM-DD
  announced_on text, introduced_on text, adopted_on text, published_on text, in_force_on text, applicable_on text, enforcement_on text, ends_on text,
  -- legal substance
  scope                text,
  regulated_entities   text[] NOT NULL DEFAULT '{}',
  technologies         text[] NOT NULL DEFAULT '{}',
  risk_classification  text,
  main_obligations     text,
  transparency         text,
  human_oversight      text,
  data_governance      text,
  accountability       text,
  rights_implications  text,
  penalties            text,
  -- comparable yes / no / unknown flags (filled only with evidence; unknown is the default, never "no")
  f_risk_based         text NOT NULL DEFAULT 'unknown' CHECK (f_risk_based IN ('yes','no','unknown')),
  f_transparency       text NOT NULL DEFAULT 'unknown' CHECK (f_transparency IN ('yes','no','unknown')),
  f_human_oversight    text NOT NULL DEFAULT 'unknown' CHECK (f_human_oversight IN ('yes','no','unknown')),
  f_data_governance    text NOT NULL DEFAULT 'unknown' CHECK (f_data_governance IN ('yes','no','unknown')),
  f_accountability     text NOT NULL DEFAULT 'unknown' CHECK (f_accountability IN ('yes','no','unknown')),
  f_rights             text NOT NULL DEFAULT 'unknown' CHECK (f_rights IN ('yes','no','unknown')),
  f_penalties          text NOT NULL DEFAULT 'unknown' CHECK (f_penalties IN ('yes','no','unknown')),
  f_public_sector      text NOT NULL DEFAULT 'unknown' CHECK (f_public_sector IN ('yes','no','unknown')),
  f_sandbox            text NOT NULL DEFAULT 'unknown' CHECK (f_sandbox IN ('yes','no','unknown')),
  -- policies and strategies
  objectives           text,
  budget               text,
  budget_amount        numeric,
  budget_currency      text,
  responsibilities     text,
  -- discussions
  speaker              text,
  position_type        text CHECK (position_type IN ('official_government','regulator','parliamentary','political','stakeholder','media','academic')),
  main_positions       text,
  -- analysis (AI-generated unless edited; always labelled)
  summary              text,
  summary_detail       text,
  key_provisions       text,
  implications         text,
  analysis_origin      text NOT NULL DEFAULT 'ai' CHECK (analysis_origin IN ('ai','editor','mixed')),
  sectors              text[] NOT NULL DEFAULT '{}',
  themes               text[] NOT NULL DEFAULT '{}',
  tags                 text[] NOT NULL DEFAULT '{}',
  official_url         text,
  gazette_ref          text,
  state                text NOT NULL DEFAULT 'awaiting_verification' CHECK (state IN ('discovered','retrieved','processing','classified','awaiting_verification','verified','published','rejected','archived')),
  confidence           text CHECK (confidence IN ('high','medium','low')),
  evidence_grade       char(1),
  verification         text CHECK (verification IN ('human','automatic')),
  merged_into          uuid REFERENCES intel_records(id) ON DELETE SET NULL,
  version              integer NOT NULL DEFAULT 1,
  origin               text NOT NULL DEFAULT 'pipeline' CHECK (origin IN ('pipeline','editor','migrated')),
  last_verified_at     timestamptz,
  verified_by          text,
  published_at         timestamptz,
  created_by           text NOT NULL DEFAULT 'pipeline',
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  deleted_at           timestamptz,
  search               tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('simple', coalesce(title,'') || ' ' || coalesce(original_title,'')), 'A') ||
    setweight(to_tsvector('simple', coalesce(summary,'') || ' ' || coalesce(scope,'') || ' ' || coalesce(main_obligations,'') || ' ' || coalesce(objectives,'')), 'B') ||
    setweight(to_tsvector('simple', coalesce(summary_detail,'') || ' ' || coalesce(key_provisions,'') || ' ' || coalesce(main_positions,'')), 'C')) STORED
);
CREATE INDEX IF NOT EXISTS intel_records_country_idx ON intel_records (country, kind, state);
CREATE INDEX IF NOT EXISTS intel_records_state_idx ON intel_records (state, updated_at DESC);
CREATE INDEX IF NOT EXISTS intel_records_status_idx ON intel_records (kind, status);
CREATE INDEX IF NOT EXISTS intel_records_sectors_idx ON intel_records USING gin (sectors);
CREATE INDEX IF NOT EXISTS intel_records_themes_idx ON intel_records USING gin (themes);
CREATE INDEX IF NOT EXISTS intel_records_search_idx ON intel_records USING gin (search);
CREATE INDEX IF NOT EXISTS intel_records_url_idx ON intel_records (official_url);

CREATE TABLE IF NOT EXISTS intel_record_institutions (
  record_id       uuid NOT NULL REFERENCES intel_records(id) ON DELETE CASCADE,
  institution_id  uuid NOT NULL REFERENCES intel_institutions(id) ON DELETE CASCADE,
  role            text NOT NULL DEFAULT 'responsible',     -- responsible, issuer, supervisor, enforcer, consulted
  PRIMARY KEY (record_id, institution_id, role)
);

CREATE TABLE IF NOT EXISTS intel_provisions (               -- legal_provisions: articles that carry obligations
  id               bigserial PRIMARY KEY,
  record_id        uuid NOT NULL REFERENCES intel_records(id) ON DELETE CASCADE,
  ref              text NOT NULL,                          -- "Art. 50(1)", "§ 3", "Section 2.4"
  heading          text,
  text_original    text,                                   -- verbatim, original language
  text_en          text,
  machine_translated boolean NOT NULL DEFAULT false,
  obligation_type  text,                                   -- transparency, human_oversight, risk_management, prohibition, …
  page             integer,
  url              text,
  sort             integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS intel_provisions_record_idx ON intel_provisions (record_id, sort);

CREATE TABLE IF NOT EXISTS intel_targets (                  -- measurable strategy objectives and their progress
  id           bigserial PRIMARY KEY,
  record_id    uuid NOT NULL REFERENCES intel_records(id) ON DELETE CASCADE,
  target       text NOT NULL,
  indicator    text,
  deadline     text,
  status       text NOT NULL DEFAULT 'unknown' CHECK (status IN ('not_started','in_progress','achieved','missed','unknown')),
  progress     text,
  source_url   text,
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS intel_milestones (               -- implementation_milestones, the calendar
  id           bigserial PRIMARY KEY,
  record_id    uuid REFERENCES intel_records(id) ON DELETE CASCADE,
  country      text REFERENCES countries(code),
  kind         text NOT NULL CHECK (kind IN ('entry_into_force','applicability','compliance_deadline','implementation_deadline','consultation_close','review','vote','reporting','event','other')),
  title        text NOT NULL,
  due_on       text NOT NULL,
  status       text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','met','missed','delayed','cancelled')),
  note         text,
  source_url   text,
  state        text NOT NULL DEFAULT 'awaiting_verification',
  created_by   text NOT NULL DEFAULT 'pipeline',
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS intel_milestones_due_idx ON intel_milestones (due_on, state);

CREATE TABLE IF NOT EXISTS intel_implementation (           -- implementation_updates: from adoption to practice
  id                 bigserial PRIMARY KEY,
  record_id          uuid NOT NULL REFERENCES intel_records(id) ON DELETE CASCADE,
  country            text REFERENCES countries(code),
  kind               text NOT NULL CHECK (kind IN ('implementing_act','secondary_legislation','guidance','appointment','capacity','enforcement','sandbox','public_sector','compliance','delay','gap','other')),
  title              text NOT NULL,
  happened_on        text,
  summary            text,
  related_record_id  uuid REFERENCES intel_records(id) ON DELETE SET NULL,
  source_url         text,
  state              text NOT NULL DEFAULT 'awaiting_verification',
  created_by         text NOT NULL DEFAULT 'pipeline',
  created_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS intel_implementation_record_idx ON intel_implementation (record_id);

CREATE TABLE IF NOT EXISTS intel_commitments (              -- international_commitments
  id            bigserial PRIMARY KEY,
  country       text NOT NULL REFERENCES countries(code) ON DELETE CASCADE,
  agreement_id  uuid REFERENCES intel_records(id) ON DELETE CASCADE,
  framework     text NOT NULL,                             -- name, also when no agreement record exists yet
  role          text NOT NULL CHECK (role IN ('signatory','party','member','participant','observer','endorsed','implementing')),
  signed_on     text,
  ratified_on   text,
  status        text NOT NULL DEFAULT 'unknown' CHECK (status IN ('signed','ratified','in_force','implementing','endorsed','withdrawn','unknown')),
  note          text,
  source_url    text,
  state         text NOT NULL DEFAULT 'awaiting_verification',
  created_by    text NOT NULL DEFAULT 'pipeline',
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (country, framework, role)
);

CREATE TABLE IF NOT EXISTS intel_relationships (            -- document_relationships between records
  id           bigserial PRIMARY KEY,
  from_id      uuid NOT NULL REFERENCES intel_records(id) ON DELETE CASCADE,
  to_id        uuid NOT NULL REFERENCES intel_records(id) ON DELETE CASCADE,
  type         text NOT NULL CHECK (type IN ('amends','implements','replaces','supersedes','refers_to','implements_agreement','updates','consultation_for','enforces','interprets','related')),
  note         text,
  state        text NOT NULL DEFAULT 'awaiting_verification',
  created_by   text NOT NULL DEFAULT 'pipeline',
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (from_id, to_id, type),
  CHECK (from_id <> to_id)
);

-- ------------------------------------------------------------------ retrieved documents
CREATE TABLE IF NOT EXISTS intel_documents (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id       text REFERENCES news_sources(id) ON DELETE SET NULL,
  url             text NOT NULL,
  canonical_url   text NOT NULL UNIQUE,
  title           text,
  title_en        text,
  language        text,
  mime            text,
  bytes           integer,
  pages           integer,
  content_hash    text,
  text            text,                                     -- extracted text (capped); the original file stays at the URL
  needs_ocr       boolean NOT NULL DEFAULT false,
  http_status     integer,
  etag            text,
  last_modified   text,
  published_on    text,
  discovered_via  text NOT NULL DEFAULT 'link',             -- feed, sitemap, link, news, manual, record
  state           text NOT NULL DEFAULT 'discovered' CHECK (state IN ('discovered','retrieved','processing','classified','awaiting_verification','verified','published','rejected','archived','irrelevant','duplicate','failed')),
  doc_class       text,
  relevance       real,
  relevance_tags  text[] NOT NULL DEFAULT '{}',
  country         text REFERENCES countries(code),
  grade           char(1),
  extraction      jsonb,                                    -- the model's output after checks
  checks          jsonb,                                    -- quote checks, dropped fields, reasons for review
  confidence      text,
  duplicate_of    uuid REFERENCES intel_documents(id) ON DELETE SET NULL,
  record_id       uuid REFERENCES intel_records(id) ON DELETE SET NULL,
  ai_model        text,
  prompt_version  text,
  error           text,
  attempts        integer NOT NULL DEFAULT 0,
  first_seen_at   timestamptz NOT NULL DEFAULT now(),
  fetched_at      timestamptz,
  processed_at    timestamptz,
  changed_at      timestamptz,
  search          tsvector GENERATED ALWAYS AS (to_tsvector('simple', coalesce(title,'') || ' ' || coalesce(title_en,'') || ' ' || left(coalesce(text,''), 20000))) STORED
);
CREATE INDEX IF NOT EXISTS intel_documents_state_idx ON intel_documents (state, first_seen_at DESC);
CREATE INDEX IF NOT EXISTS intel_documents_source_idx ON intel_documents (source_id, first_seen_at DESC);
CREATE INDEX IF NOT EXISTS intel_documents_hash_idx ON intel_documents (content_hash);
CREATE INDEX IF NOT EXISTS intel_documents_search_idx ON intel_documents USING gin (search);

CREATE TABLE IF NOT EXISTS intel_document_versions (        -- change history of a retrieved document
  id            bigserial PRIMARY KEY,
  document_id   uuid NOT NULL REFERENCES intel_documents(id) ON DELETE CASCADE,
  content_hash  text NOT NULL,
  text          text,
  fetched_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS intel_document_versions_idx ON intel_document_versions (document_id, fetched_at DESC);

-- ------------------------------------------------------------------ evidence (extracted_claims + claim_evidence)
CREATE TABLE IF NOT EXISTS intel_evidence (
  id              bigserial PRIMARY KEY,
  record_id       uuid REFERENCES intel_records(id) ON DELETE CASCADE,
  institution_id  uuid REFERENCES intel_institutions(id) ON DELETE CASCADE,
  proposal_id     uuid,
  document_id     uuid REFERENCES intel_documents(id) ON DELETE SET NULL,
  field           text NOT NULL,                           -- which field it supports, or "record" for the record as a whole
  claim           text,                                    -- the value it supports
  quote           text,                                    -- verbatim, original language
  url             text NOT NULL,
  source_title    text,
  publisher       text,
  grade           char(1) CHECK (grade IN ('A','B','C','D','E')),
  published_on    text,
  retrieved_at    timestamptz,
  page            integer,
  section         text,
  doc_hash        text,
  quote_found     boolean,                                 -- automatic check: quote found word for word in the retrieved text
  human_verified  boolean NOT NULL DEFAULT false,
  verified_by     text,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS intel_evidence_record_idx ON intel_evidence (record_id);
CREATE INDEX IF NOT EXISTS intel_evidence_inst_idx ON intel_evidence (institution_id);

-- ------------------------------------------------------------------ verification queue
CREATE TABLE IF NOT EXISTS intel_proposals (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_type     text NOT NULL CHECK (target_type IN ('record','institution')),
  action          text NOT NULL CHECK (action IN ('create','update')),
  target_id       uuid,
  country         text,
  kind            text,
  title           text,
  fields          jsonb NOT NULL,                          -- proposed values (only the fields that change, for updates)
  previous        jsonb,                                   -- values before, for updates
  extras          jsonb NOT NULL DEFAULT '{}',              -- milestones, provisions, relationships, institutions, development
  evidence        jsonb NOT NULL DEFAULT '[]',
  checks          jsonb,
  confidence      text,
  impact          text NOT NULL DEFAULT 'normal' CHECK (impact IN ('high','normal')),
  review_reasons  text[] NOT NULL DEFAULT '{}',
  document_id     uuid REFERENCES intel_documents(id) ON DELETE SET NULL,
  status          text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','needs_research','superseded')),
  reviewer        text,
  decision_note   text,
  auto            boolean NOT NULL DEFAULT false,
  ai_provider     text,
  ai_model        text,
  prompt_version  text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  decided_at      timestamptz
);
CREATE INDEX IF NOT EXISTS intel_proposals_status_idx ON intel_proposals (status, impact, created_at DESC);
CREATE INDEX IF NOT EXISTS intel_proposals_target_idx ON intel_proposals (target_id);

-- ------------------------------------------------------------------ history
CREATE TABLE IF NOT EXISTS intel_record_versions (          -- source_change_history + versions of records
  id            bigserial PRIMARY KEY,
  record_id     uuid NOT NULL REFERENCES intel_records(id) ON DELETE CASCADE,
  version       integer NOT NULL,
  snapshot      jsonb NOT NULL,                           -- the whole record after this change
  changes       jsonb NOT NULL DEFAULT '[]',               -- [{field, from, to}]
  reason        text,
  evidence_ids  bigint[] NOT NULL DEFAULT '{}',
  proposal_id   uuid,
  actor         text NOT NULL,
  verification  text,
  at            timestamptz NOT NULL DEFAULT now(),
  UNIQUE (record_id, version)
);

-- ------------------------------------------------------------------ the developments feed
CREATE TABLE IF NOT EXISTS intel_developments (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  headline          text NOT NULL,
  country           text REFERENCES countries(code),
  category          text NOT NULL,
  institution_id    uuid REFERENCES intel_institutions(id) ON DELETE SET NULL,
  institution_name  text,
  event_on          text,                                   -- date of the underlying event
  published_on      text,                                   -- date the source published it
  summary           text,
  significance      smallint NOT NULL DEFAULT 2 CHECK (significance BETWEEN 1 AND 3),
  status_after      text,                                   -- e.g. the record's legal status after the event
  record_id         uuid REFERENCES intel_records(id) ON DELETE SET NULL,
  document_id       uuid REFERENCES intel_documents(id) ON DELETE SET NULL,
  source_url        text,
  source_title      text,
  grade             char(1),
  confidence        text,
  state             text NOT NULL DEFAULT 'awaiting_verification',
  sectors           text[] NOT NULL DEFAULT '{}',
  verified_by       text,
  last_checked_at   timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  published_at      timestamptz
);
CREATE INDEX IF NOT EXISTS intel_developments_idx ON intel_developments (state, coalesce(event_on, published_on) DESC);
CREATE INDEX IF NOT EXISTS intel_developments_country_idx ON intel_developments (country);

-- What the research found when nothing is recorded: the four findings must never be conflated.
CREATE TABLE IF NOT EXISTS intel_findings (
  country     text NOT NULL REFERENCES countries(code) ON DELETE CASCADE,
  dimension   text NOT NULL,                               -- ai_law, strategy, institution, sandbox, …
  finding     text NOT NULL CHECK (finding IN ('no_information','none_identified','none_exists','status_uncertain')),
  note        text,
  source_url  text,
  decided_by  text NOT NULL,
  decided_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (country, dimension)
);

-- ------------------------------------------------------------------ AI briefings (country_intelligence_summaries, global briefing)
CREATE TABLE IF NOT EXISTS intel_briefings (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope           text NOT NULL CHECK (scope IN ('country','global')),
  country         text REFERENCES countries(code),
  title           text NOT NULL,
  content         jsonb NOT NULL,                          -- { sections: [{ heading, paragraphs: [{ text, cites: [record ids] }] }], gaps: [] }
  data_cutoff     timestamptz NOT NULL,
  status          text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','superseded','rejected')),
  checks          jsonb,
  ai_provider     text,
  ai_model        text,
  prompt_version  text,
  created_by      text NOT NULL,
  approved_by     text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  published_at    timestamptz
);
CREATE INDEX IF NOT EXISTS intel_briefings_idx ON intel_briefings (scope, country, status, created_at DESC);

-- ------------------------------------------------------------------ background jobs (crawling, processing)
CREATE TABLE IF NOT EXISTS intel_jobs (
  id            bigserial PRIMARY KEY,
  type          text NOT NULL CHECK (type IN ('crawl_source','process_document','discover','recheck','embed','coverage','briefing')),
  source_id     text REFERENCES news_sources(id) ON DELETE CASCADE,
  country       text,
  document_id   uuid REFERENCES intel_documents(id) ON DELETE CASCADE,
  record_id     uuid REFERENCES intel_records(id) ON DELETE CASCADE,
  mode          text NOT NULL DEFAULT 'incremental' CHECK (mode IN ('incremental','full')),
  status        text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','succeeded','failed','paused','cancelled')),
  priority      smallint NOT NULL DEFAULT 5,               -- 1 first
  attempts      smallint NOT NULL DEFAULT 0,
  max_attempts  smallint NOT NULL DEFAULT 3,
  run_after     timestamptz NOT NULL DEFAULT now(),
  locked_until  timestamptz,
  started_at    timestamptz,
  finished_at   timestamptz,
  stats         jsonb NOT NULL DEFAULT '{}',
  error         text,
  requested_by  text NOT NULL DEFAULT 'scheduler',
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS intel_jobs_queue_idx ON intel_jobs (status, priority, run_after);
CREATE INDEX IF NOT EXISTS intel_jobs_created_idx ON intel_jobs (created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS intel_jobs_one_open_crawl ON intel_jobs (source_id) WHERE type = 'crawl_source' AND status IN ('queued','running');
CREATE UNIQUE INDEX IF NOT EXISTS intel_jobs_one_open_doc ON intel_jobs (document_id) WHERE type = 'process_document' AND status IN ('queued','running');
CREATE TABLE IF NOT EXISTS intel_job_logs (
  id       bigserial PRIMARY KEY,
  job_id   bigint NOT NULL REFERENCES intel_jobs(id) ON DELETE CASCADE,
  level    text NOT NULL CHECK (level IN ('info','warn','error')),
  message  text NOT NULL,
  at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS intel_job_logs_idx ON intel_job_logs (job_id, id);

-- ------------------------------------------------------------------ semantic search
-- Embeddings are stored as real[] everywhere; where the pgvector extension is installed, a vector column and an HNSW
-- index are added below and used instead (see src/intel/search.ts).
CREATE TABLE IF NOT EXISTS intel_chunks (
  id          bigserial PRIMARY KEY,
  owner_type  text NOT NULL CHECK (owner_type IN ('record','document','institution')),
  owner_id    text NOT NULL,
  chunk_no    integer NOT NULL,
  text        text NOT NULL,
  embedding   real[],
  model       text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_type, owner_id, chunk_no)
);
DO $$
BEGIN
  BEGIN
    CREATE EXTENSION IF NOT EXISTS vector;
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'pgvector not available; semantic search uses real[] embeddings';
  END;
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector') THEN
    EXECUTE 'ALTER TABLE intel_chunks ADD COLUMN IF NOT EXISTS embedding_v vector(1536)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS intel_chunks_hnsw ON intel_chunks USING hnsw (embedding_v vector_cosine_ops)';
  END IF;
END $$;

-- ------------------------------------------------------------------ coverage snapshots
CREATE TABLE IF NOT EXISTS intel_coverage (
  country        text NOT NULL REFERENCES countries(code) ON DELETE CASCADE,
  day            date NOT NULL,
  sources        integer NOT NULL,
  official_sources integer NOT NULL,
  documents_90d  integer NOT NULL,
  records        integer NOT NULL,
  verified       integer NOT NULL,
  pending        integer NOT NULL,
  last_document  timestamptz,
  last_verified  timestamptz,
  score          smallint NOT NULL,
  parts          jsonb NOT NULL,
  PRIMARY KEY (country, day)
);

-- ------------------------------------------------------------------ migrate the earlier hub
INSERT INTO intel_records (id, kind, subtype, country, title, original_title, status, binding, introduced_on, adopted_on, in_force_on, summary,
    official_url, sectors, themes, tags, state, confidence, origin, last_verified_at, published_at, created_by, created_at, updated_at, analysis_origin)
SELECT d.id,
  CASE d.doc_type WHEN 'Strategy' THEN 'policy' WHEN 'Policy statement' THEN 'policy' WHEN 'Consultation' THEN 'consultation'
    WHEN 'Enforcement action' THEN 'enforcement' WHEN 'Court decision' THEN 'court' ELSE 'legal' END,
  CASE d.doc_type WHEN 'Regulation' THEN 'regulation' WHEN 'Bill' THEN 'bill' WHEN 'Draft legislation' THEN 'draft' WHEN 'Executive order' THEN 'executive_order'
    WHEN 'Strategy' THEN 'national_ai_strategy' WHEN 'Regulatory guidance' THEN 'guidance' WHEN 'Code of practice' THEN 'code_of_practice' WHEN 'Standard' THEN 'standard'
    WHEN 'Consultation' THEN 'public_consultation' WHEN 'Enforcement action' THEN 'enforcement_decision' WHEN 'Court decision' THEN 'court_judgment'
    WHEN 'Institution' THEN 'other' ELSE 'policy_statement' END,
  CASE WHEN d.country IN (SELECT code FROM countries) THEN d.country END,
  d.title, d.original_title,
  CASE d.stage WHEN 'Proposed' THEN 'drafted' WHEN 'In negotiation' THEN 'under_review' WHEN 'Published' THEN 'published' WHEN 'Enacted' THEN 'adopted'
    WHEN 'In force' THEN 'in_force' WHEN 'Amended' THEN 'amended' WHEN 'Repealed' THEN 'repealed' ELSE 'withdrawn' END,
  d.binding, d.introduced_on, d.adopted_on, d.effective_on, nullif(d.summary, ''), d.source_url,
  '{}', d.topics, d.tags,
  CASE WHEN d.published THEN 'published' ELSE 'verified' END,
  d.confidence, 'migrated', d.last_verified_at, CASE WHEN d.published THEN d.updated_at END, d.created_by, d.created_at, d.updated_at, 'editor'
FROM hub_documents d
ON CONFLICT (id) DO NOTHING;

INSERT INTO intel_evidence (record_id, field, quote, url, publisher, grade, created_at)
SELECT d.id, coalesce(s->>'field', 'record'), s->>'quote', s->>'url', s->>'publisher', CASE WHEN (s->>'official')::boolean THEN 'A' ELSE 'D' END, d.created_at
FROM hub_documents d, jsonb_array_elements(d.sources) s
WHERE s->>'url' IS NOT NULL AND EXISTS (SELECT 1 FROM intel_records r WHERE r.id = d.id)
  AND NOT EXISTS (SELECT 1 FROM intel_evidence e WHERE e.record_id = d.id);

INSERT INTO intel_evidence (record_id, field, url, grade, created_at)
SELECT r.id, 'record', r.official_url, 'A', r.created_at FROM intel_records r
WHERE r.origin = 'migrated' AND r.official_url IS NOT NULL AND NOT EXISTS (SELECT 1 FROM intel_evidence e WHERE e.record_id = r.id);

INSERT INTO intel_record_versions (record_id, version, snapshot, reason, actor, verification, at)
SELECT r.id, 1, to_jsonb(r) - 'search', 'Migrated from the earlier hub document library', r.created_by, 'human', r.created_at
FROM intel_records r WHERE r.origin = 'migrated'
ON CONFLICT (record_id, version) DO NOTHING;
