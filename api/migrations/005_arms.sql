-- Admin panel, second stage: one working area per arm.
--   Research   → experiments (survey-style studies), pre-registered and reviewed by a second person before launch.
--   Hub        → a crawler review queue and the Hub library of regulatory documents.
--   Advisory   → engagements, with a firewall register and an automatic independence check.

-- A fourth role. Advisory staff see client work only, never reports or unpublished research (methodology: the firewall).
ALTER TABLE staff_users DROP CONSTRAINT IF EXISTS staff_users_role_check;
ALTER TABLE staff_users ADD CONSTRAINT staff_users_role_check CHECK (role IN ('admin','analyst','editor','advisor'));

-- ------------------------------------------------------------------ Research: experiments
CREATE TABLE IF NOT EXISTS experiments (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug             text NOT NULL UNIQUE,
  title            text NOT NULL,                 -- public title shown to respondents
  summary          text NOT NULL DEFAULT '',      -- public one-paragraph description
  status           text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','review','approved','live','paused','closed')),
  -- Pre-registration (research step 2: "Method"). Locked when approved.
  question         text NOT NULL DEFAULT '',      -- research question
  hypotheses       text NOT NULL DEFAULT '',
  analysis_plan    text NOT NULL DEFAULT '',
  target_n         integer NOT NULL DEFAULT 300,
  minutes          integer NOT NULL DEFAULT 5,
  jurisdictions    text[] NOT NULL DEFAULT '{}',
  consent_text     text NOT NULL DEFAULT '',
  thanks_text      text NOT NULL DEFAULT '',
  design           jsonb NOT NULL DEFAULT '{"conditions":[{"id":"a","name":"Version A","intro":""}],"questions":[]}',
  created_by       text NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  submitted_by     text,
  approved_by      text,
  approved_at      timestamptz,
  prereg_hash      text,                          -- SHA-256 of the protocol at approval: proves it was not changed later
  launched_at      timestamptz,
  closed_at        timestamptz
);

CREATE TABLE IF NOT EXISTS experiment_responses (
  id             bigserial PRIMARY KEY,
  experiment_id  uuid NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
  condition      text NOT NULL,
  answers        jsonb NOT NULL,                  -- option codes and numbers; free text only where the design asks for it
  meta           jsonb,                           -- channel (web/app), duration bucket — never IP or device data
  submitted_on   date NOT NULL DEFAULT current_date
);
CREATE INDEX IF NOT EXISTS experiment_responses_exp_idx ON experiment_responses (experiment_id, condition);

CREATE TABLE IF NOT EXISTS experiment_events (
  id             bigserial PRIMARY KEY,
  experiment_id  uuid NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
  actor          text NOT NULL,
  action         text NOT NULL,
  note           text,
  at             timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------------ Intelligence Hub
-- Source kinds: official RSS/Atom feeds, the GDELT global news index (press coverage, worldwide),
-- and the US Federal Register API (official documents). Press coverage never goes to the public newsroom.
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'rss';
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS query text;
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS to_newsroom boolean NOT NULL DEFAULT true;

-- Every collected item can be reviewed for the Hub library.
ALTER TABLE news_items ADD COLUMN IF NOT EXISTS review text NOT NULL DEFAULT 'new' CHECK (review IN ('new','added','dismissed'));
ALTER TABLE news_items ADD COLUMN IF NOT EXISTS reviewed_by text;
ALTER TABLE news_items ADD COLUMN IF NOT EXISTS hub_document_id uuid;
CREATE INDEX IF NOT EXISTS news_items_review_idx ON news_items (review, published_at DESC);

CREATE TABLE IF NOT EXISTS hub_documents (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title         text NOT NULL,
  jurisdiction  text NOT NULL,                    -- e.g. EU, US, US-IL, UK, CH, INT
  sector        text NOT NULL DEFAULT 'Cross-sector',
  doc_type      text NOT NULL CHECK (doc_type IN ('Regulation','Draft legislation','Regulatory guidance','Standard','Enforcement action','Court decision','Policy statement')),
  stage         text NOT NULL CHECK (stage IN ('Proposed','In negotiation','Published','Enacted','In force','Amended','Repealed','Withdrawn')),
  doc_date      text NOT NULL,                    -- YYYY-MM or YYYY-MM-DD, as precise as the source allows
  summary       text NOT NULL DEFAULT '',         -- plain-language summary (Hub step 2: Annotate)
  source_url    text NOT NULL,
  frameworks    text[] NOT NULL DEFAULT '{}',     -- crosswalks (Hub step 3: Map): EU AI Act, ISO/IEC 42001, NIST AI RMF, …
  tags          text[] NOT NULL DEFAULT '{}',
  published     boolean NOT NULL DEFAULT false,   -- visible through the public Hub API
  created_by    text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_by    text,
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hub_documents_pub_idx ON hub_documents (published, doc_date DESC);

CREATE TABLE IF NOT EXISTS hub_document_events (
  id           bigserial PRIMARY KEY,
  document_id  uuid NOT NULL REFERENCES hub_documents(id) ON DELETE CASCADE,
  actor        text NOT NULL,
  action       text NOT NULL,                     -- created, stage, edited, published, unpublished
  from_stage   text,
  to_stage     text,
  note         text,
  at           timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------------ Advisory and the firewall
-- Organisations Research or the Registry is examining. Advisory staff never read this list; they only see
-- that an engagement is waiting for an independence review (methodology: no advance notice to clients).
CREATE TABLE IF NOT EXISTS firewall_entries (
  id            bigserial PRIMARY KEY,
  organisation  text NOT NULL,
  aliases       text[] NOT NULL DEFAULT '{}',
  reason        text NOT NULL CHECK (reason IN ('registry_investigation','research_study')),
  note          text,
  report_ref    text,
  opened_by     text NOT NULL,
  opened_at     timestamptz NOT NULL DEFAULT now(),
  closed_at     timestamptz,
  closed_by     text
);

CREATE TABLE IF NOT EXISTS engagements (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_org         text NOT NULL,
  contact_name       text,
  contact_email      text,
  service            text NOT NULL,
  system_desc        text NOT NULL DEFAULT '',
  stage              text NOT NULL DEFAULT 'enquiry' CHECK (stage IN ('enquiry','scoping','proposal','active','delivered','closed','declined')),
  step               text CHECK (step IN ('Scope','Data audit','Measure','Remediate','Certify')),
  owner_id           uuid REFERENCES staff_users(id) ON DELETE SET NULL,
  value_chf          integer,
  due_on             date,
  independence       text NOT NULL DEFAULT 'pending' CHECK (independence IN ('pending','clear','held','cleared_by_director','declined')),
  independence_note  text,                        -- admin-only: why a hold was cleared or declined
  no_veto_confirmed  boolean NOT NULL DEFAULT false, -- methodology: no client veto over findings
  enquiry_id         bigint,
  notes              text NOT NULL DEFAULT '',
  created_by         text NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS engagement_events (
  id             bigserial PRIMARY KEY,
  engagement_id  uuid NOT NULL REFERENCES engagements(id) ON DELETE CASCADE,
  actor          text NOT NULL,
  action         text NOT NULL,
  note           text,
  at             timestamptz NOT NULL DEFAULT now()
);
