-- M1.5 (read side) and M1.6 (write side): the central source registry (brief §6; data-architecture.md §3;
-- docs/SOURCE-REGISTRY.md).
--
-- One row per source. The existing tables stay the configuration of their collectors until Phase 4 moves them:
--   news_sources (News + Intelligence Hub crawler), algo_sources (Algorithm Register), im_feeds (Incident Map intake).
-- They gain a nullable registry_id; nothing in them is changed or removed here. The registry is filled and kept in
-- step by the sync step (src/modules/sources/sync.ts, worker job "sources-sync", CLI `npm run sources:sync`), not by
-- this migration, so start-up stays fast and the backfill can be re-run (it is idempotent).
--
-- Field ownership (docs/SOURCE-REGISTRY.md §3): fields a collector reads (name, address, feed, enabled, …) belong to
-- the legacy table and are mirrored here on every sync; an edit in the registry admin writes them through to the
-- legacy table in the same transaction. Registry-only fields (licence, terms, robots policy, rate limit, owner,
-- notes, access, authority tier override, …) live only here and are never overwritten by a sync.

CREATE TABLE IF NOT EXISTS src_sources (
  id                   text PRIMARY KEY,                -- existing ids kept (news / register / feed ids); new: <country>-<publisher>-<feed>
  name                 text NOT NULL,
  country              text,                            -- ISO 3166-1 alpha-2, EU, INT or NULL
  jurisdiction         text,
  institution          text,                            -- publishing institution (free text until canonical entities, M1.7)
  publisher_entity     text,                            -- ent_entities id (M1.7); no foreign key until that table exists
  category             text NOT NULL,                   -- vocab.ts CATEGORIES
  official             boolean NOT NULL DEFAULT false,  -- official / primary vs secondary
  authority_tier       smallint NOT NULL CHECK (authority_tier BETWEEN 1 AND 4),   -- the one platform scale (vocab.ts TIERS)
  authority_basis      text NOT NULL,                   -- rule that gave the tier: hub.grade:A, news.category:wire, register.kind:…, manual
  native_labels        jsonb NOT NULL DEFAULT '{}',     -- the existing scales' own labels, verbatim: {"news.tier":2,"hub.grade":"A","register.kind":…}
  website              text,
  api_url              text,
  feed_url             text,
  data_url             text,
  languages            text[] NOT NULL DEFAULT '{}',
  datasets             text[] NOT NULL DEFAULT '{}',    -- ds_datasets ids it feeds
  connector            text NOT NULL,                   -- vocab.ts CONNECTORS
  connector_config     jsonb NOT NULL DEFAULT '{}',     -- connector-specific settings (crawl method, query, generated family, …)
  collection           text NOT NULL DEFAULT 'automatic' CHECK (collection IN ('automatic','manual','none')),
  access               text NOT NULL DEFAULT 'public' CHECK (access IN ('public','free_registration','not_collected_paid','not_collected_terms',
                         'not_collected_robots','not_collected_login','not_collected_technical','not_collected_scope')),
  access_note          text,                            -- e.g. the Register's verbatim "not ingested" reason; "not collected: paid access"
  licence              text,
  terms_note           text,
  robots_policy        text,
  rate_limit_per_min   integer CHECK (rate_limit_per_min IS NULL OR rate_limit_per_min > 0),
  auth_secret_name     text,                            -- the NAME of a secret (cfg_secrets, M6.7), never its value
  frequency_hours      integer CHECK (frequency_hours IS NULL OR frequency_hours > 0),
  update_frequency_stated text,                         -- the source's own statement (Register)
  schedule_cron        text,
  priority             smallint NOT NULL DEFAULT 5 CHECK (priority BETWEEN 1 AND 9),
  enabled              boolean NOT NULL DEFAULT true,   -- automatic collection switched on
  trusted              boolean NOT NULL DEFAULT true,   -- discovered sources start untrusted (review before trusted)
  last_attempt_at      timestamptz,
  last_success_at      timestamptz,
  next_run_at          timestamptz,
  last_status          text,
  last_error           text,
  consecutive_failures integer NOT NULL DEFAULT 0,
  attempts_total       integer NOT NULL DEFAULT 0,
  failures_total       integer NOT NULL DEFAULT 0,
  reliability          real CHECK (reliability IS NULL OR reliability BETWEEN 0 AND 1),   -- share of successful attempts
  owner                text,                            -- person or team responsible
  notes                text,
  origin               text NOT NULL,                   -- news_sources | algo_sources | im_feeds | code | registry
  legacy_table         text,                            -- the connector table that holds this source's collector settings
  legacy_id            text,
  legacy_missing_at    timestamptz,                     -- the legacy row disappeared (kept here, never deleted)
  managed_in_registry  boolean NOT NULL DEFAULT false,  -- registry-only fields were set by a person: derived defaults no longer applied
  added_by             text NOT NULL,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  synced_at            timestamptz,
  CONSTRAINT src_sources_not_collected_off CHECK (access IN ('public','free_registration') OR NOT enabled)
);
CREATE UNIQUE INDEX IF NOT EXISTS src_sources_legacy_idx ON src_sources (legacy_table, legacy_id) WHERE legacy_table IS NOT NULL AND legacy_table <> 'code';
CREATE INDEX IF NOT EXISTS src_sources_due_idx ON src_sources (enabled, next_run_at);
CREATE INDEX IF NOT EXISTS src_sources_country_idx ON src_sources (country, category);
CREATE INDEX IF NOT EXISTS src_sources_datasets_idx ON src_sources USING gin (datasets);

-- Every collection attempt and every connectivity test (from M1.6 the admin's "Test" writes here; collectors move
-- their own attempt records here in Phase 4).
CREATE TABLE IF NOT EXISTS src_attempts (
  id           bigserial PRIMARY KEY,
  source_id    text NOT NULL REFERENCES src_sources(id) ON DELETE CASCADE,
  kind         text NOT NULL DEFAULT 'collection' CHECK (kind IN ('collection','test')),
  job_id       bigint,
  started_at   timestamptz NOT NULL DEFAULT now(),
  finished_at  timestamptz,
  ok           boolean,
  url          text,
  http_status  integer,
  error_class  text,                                    -- network, http_4xx, http_5xx, robots, refused, timeout, too_large
  message      text,
  content_type text,
  bytes        integer,
  ms           integer,
  found        integer,
  new_docs     integer,
  changed      integer,
  actor        text
);
CREATE INDEX IF NOT EXISTS src_attempts_idx ON src_attempts (source_id, started_at DESC);

-- History of the registry rows: who changed what, when (field before/after). The sync writes here too (actor 'sync').
CREATE TABLE IF NOT EXISTS src_changes (
  id         bigserial PRIMARY KEY,
  source_id  text NOT NULL REFERENCES src_sources(id) ON DELETE CASCADE,
  at         timestamptz NOT NULL DEFAULT now(),
  actor      text NOT NULL,
  action     text NOT NULL,                             -- created, edited, enabled, disabled, synced, legacy_missing, seeds_imported
  changes    jsonb NOT NULL DEFAULT '{}',               -- {field: [before, after]}
  note       text
);
CREATE INDEX IF NOT EXISTS src_changes_idx ON src_changes (source_id, at DESC);

-- The legacy connector tables point at their registry row. Nullable; the collectors do not read it.
ALTER TABLE news_sources ADD COLUMN IF NOT EXISTS registry_id text REFERENCES src_sources(id) ON DELETE SET NULL;
ALTER TABLE algo_sources ADD COLUMN IF NOT EXISTS registry_id text REFERENCES src_sources(id) ON DELETE SET NULL;
ALTER TABLE im_feeds     ADD COLUMN IF NOT EXISTS registry_id text REFERENCES src_sources(id) ON DELETE SET NULL;
