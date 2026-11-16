-- AIPolicy Weekly: the newsletter as editions with versions, an editorial selection over four modules, a
-- confidentiality layer before any AI call, version-bound approval and audited distribution.
--   draft → data_check → generating → quality_review → confidentiality_review → awaiting_approval → approved
--   → scheduled → sending → distributed; blocked (a check failed), failed (a job failed), archived.

-- ------------------------------------------------------------------ research outputs (Research module)
-- Publications, working papers, datasets, events, partnerships. Staff classify each one; only PUBLIC (and, after an
-- explicit approval, PUBLIC WITH APPROVAL) items can reach the newsletter. The default is INTERNAL.
CREATE TABLE IF NOT EXISTS research_outputs (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind            text NOT NULL CHECK (kind IN ('publication','working_paper','preprint','report','dataset','project_update','finding','event','partnership','resource','methodology','debate')),
  title           text NOT NULL,
  authors         text,                       -- as publicly credited
  institution     text,
  published_on    date,
  topic           text,
  summary         text,
  key_findings    text,
  url             text,
  peer_review     text NOT NULL DEFAULT 'not_applicable' CHECK (peer_review IN ('peer_reviewed','submitted','preprint','working_paper','not_peer_reviewed','not_applicable')),
  status          text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','in_progress','published','completed','cancelled')),
  classification  text NOT NULL DEFAULT 'internal' CHECK (classification IN ('public','public_with_approval','internal','confidential','restricted')),
  classified_by   text,
  classified_at   timestamptz,
  created_by      text NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------------ subscribers: preferences, segments, events
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS topics text[] NOT NULL DEFAULT '{}';     -- empty = everything
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS frequency text NOT NULL DEFAULT 'weekly' CHECK (frequency IN ('weekly','monthly'));
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'en';
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS segments text[] NOT NULL DEFAULT '{}';   -- e.g. 'test' (a small group for a first send)
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS last_sent_at timestamptz;
CREATE TABLE IF NOT EXISTS newsletter_events (
  id           bigserial PRIMARY KEY,
  email_hash   text NOT NULL,                 -- never the address
  kind         text NOT NULL CHECK (kind IN ('subscribed','confirmed','unsubscribed','bounced','complained','preferences')),
  edition_id   uuid,
  detail       text,
  at           timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS newsletter_events_at_idx ON newsletter_events (kind, at DESC);

-- ------------------------------------------------------------------ editions
CREATE SEQUENCE IF NOT EXISTS newsletter_edition_number;
CREATE TABLE IF NOT EXISTS newsletter_editions (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number            integer UNIQUE,                     -- assigned when the edition is distributed
  status            text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','data_check','generating','quality_review','confidentiality_review','awaiting_approval','approved','scheduled','sending','distributed','blocked','failed','archived')),
  period_start      date NOT NULL,
  period_end        date NOT NULL,
  language          text NOT NULL DEFAULT 'en',
  target_pages      smallint NOT NULL DEFAULT 4 CHECK (target_pages BETWEEN 2 AND 6),
  categories        text[] NOT NULL DEFAULT '{policy,research,society,watch}',
  editorial_note    text,
  excluded_refs     text[] NOT NULL DEFAULT '{}',       -- records an editor left out ("module:id")
  forced_refs       text[] NOT NULL DEFAULT '{}',       -- records an editor asked to include (never overrides confidentiality)
  current_version   integer NOT NULL DEFAULT 0,
  selection         jsonb,                               -- the editorial selection report
  checks            jsonb,                               -- quality and confidentiality results for the current version
  block_reason      text,
  approved_version  integer,
  approved_hash     text,                                -- sha256 of the approved version's content
  approved_by       text,
  approved_at       timestamptz,
  scheduled_for     timestamptz,
  segment           text NOT NULL DEFAULT 'all' CHECK (segment IN ('all','test','topics')),
  distributed_at    timestamptz,
  recipients        integer NOT NULL DEFAULT 0,
  failures          integer NOT NULL DEFAULT 0,
  pages             smallint,                            -- measured from the rendered PDF
  pdf               bytea,
  pdf_version       integer,
  created_by        text NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS newsletter_editions_status_idx ON newsletter_editions (status, created_at DESC);
CREATE TABLE IF NOT EXISTS newsletter_versions (
  id           bigserial PRIMARY KEY,
  edition_id   uuid NOT NULL REFERENCES newsletter_editions(id) ON DELETE CASCADE,
  version      integer NOT NULL,
  content      jsonb NOT NULL,
  content_hash text NOT NULL,
  source       text NOT NULL CHECK (source IN ('ai','ai_section','editor','system')),
  editor       text,
  note         text,
  words        integer,
  checks       jsonb,
  gen          jsonb,                                    -- model, tokens, cost, time
  at           timestamptz NOT NULL DEFAULT now(),
  UNIQUE (edition_id, version)
);
-- The candidates considered for an edition, with the decision and its reason. Only minimal, approved fields are kept.
CREATE TABLE IF NOT EXISTS newsletter_candidates (
  edition_id      uuid NOT NULL REFERENCES newsletter_editions(id) ON DELETE CASCADE,
  ref             text NOT NULL,                       -- "news:<id>", "hub_dev:<id>", "hub_record:<id>", "milestone:<id>", "research:<id>", "study:<id>", "registry:pulse:<id>"
  module          text NOT NULL CHECK (module IN ('news','hub','research','registry')),
  cite            text,                                -- short id given to the model (N1, H2 …)
  title           text NOT NULL,
  summary         text,
  country         text,
  region          text,
  topic           text,
  dev_type        text,
  status_label    text,                                -- e.g. legal status, peer review status
  event_date      date,
  published_date  date,
  url             text,
  internal_url    text,                                -- the platform page (country profile, article)
  classification  text NOT NULL CHECK (classification IN ('public','public_with_approval','internal','confidential','restricted','unknown')),
  eligible        boolean NOT NULL,
  eligibility_reason text,
  approved_by     text,                                -- for public_with_approval
  verification    text,
  score           real,
  dims            jsonb,
  cluster         text,                                -- duplicates share a cluster id
  included        boolean NOT NULL DEFAULT false,
  reason          text,
  section         text,
  pii             text[] NOT NULL DEFAULT '{}',
  PRIMARY KEY (edition_id, ref)
);
CREATE TABLE IF NOT EXISTS newsletter_deliveries (
  edition_id       uuid NOT NULL REFERENCES newsletter_editions(id) ON DELETE CASCADE,
  subscription_id  bigint NOT NULL,
  version          integer NOT NULL,
  kind             text NOT NULL DEFAULT 'subscriber' CHECK (kind IN ('subscriber','test')),
  status           text NOT NULL CHECK (status IN ('sent','failed')),
  error            text,
  attempts         smallint NOT NULL DEFAULT 1,
  at               timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (edition_id, subscription_id, kind)
);
CREATE TABLE IF NOT EXISTS newsletter_test_sends (
  id          bigserial PRIMARY KEY,
  edition_id  uuid NOT NULL REFERENCES newsletter_editions(id) ON DELETE CASCADE,
  version     integer NOT NULL,
  to_staff    text NOT NULL,                           -- the staff member's name, never an outside address
  sent_by     text NOT NULL,
  ok          boolean NOT NULL,
  error       text,
  at          timestamptz NOT NULL DEFAULT now()
);

INSERT INTO settings (key, value, updated_by) VALUES
  ('newsletter.weights', '{"global": 20, "policy": 20, "research": 15, "society": 15, "novelty": 10, "international": 10, "evidence": 10}', 'system'),
  ('newsletter.schedule', '{"weekday": 1, "prepareAt": "05:00", "sendAt": "08:00", "windowDays": 7, "targetPages": 4, "language": "en", "notify": true}', 'system'),
  ('newsletter.models', '{"select": "gpt-5-nano", "write": "gpt-5-mini", "complex": null, "maxCalls": 6, "maxOutputTokens": 14000, "fallback": false}', 'system'),
  ('newsletter.budget', '{"perEditionUsd": 2, "monthlyUsd": 10}', 'system')
ON CONFLICT (key) DO NOTHING;

-- Long steps (preparation, section rewrites) run in the worker: the admin panel only records the request.
ALTER TABLE newsletter_editions ADD COLUMN IF NOT EXISTS request text CHECK (request IN ('prepare','select','section'));
ALTER TABLE newsletter_editions ADD COLUMN IF NOT EXISTS request_arg jsonb;
ALTER TABLE newsletter_editions ADD COLUMN IF NOT EXISTS request_by text;
ALTER TABLE newsletter_editions ADD COLUMN IF NOT EXISTS requested_at timestamptz;
ALTER TABLE newsletter_editions ADD COLUMN IF NOT EXISTS last_error text;
