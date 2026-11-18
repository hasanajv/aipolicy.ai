-- M1.7: canonical entities (brief §5, §8; data-architecture.md §2; docs/ENTITIES-AND-EVIDENCE.md).
--
-- One identity per country, jurisdiction, public authority, department, institution, organisation, company, AI system,
-- AI model, law and standard, with its names (aliases, translations, historical names, spellings, abbreviations, each
-- with a language), the identifiers other systems use (scheme + value), and the dataset records that name it
-- (ent_mentions). Entity resolution never merges an uncertain match: names that fold to the same text within the same
-- scope (same type group and country) are one entity; everything else that looks alike becomes a duplicate-review item
-- (ent_match_candidates) for a person to decide. Every merge is recorded with what it moved (ent_merges) and can be
-- undone; every edit is in ent_changes.
--
-- Nothing in the existing tables changes. The tables are filled by the idempotent sync step
-- (src/modules/entities/sync.ts, worker job "entities-sync", CLI `npm run entities:sync`), not by this migration.
-- The existing tables stay authoritative for their datasets; no public API reads these tables yet (Phase 5).

CREATE TABLE IF NOT EXISTS ent_entities (
  id               text PRIMARY KEY,                    -- E-<TYPE>-<10 hex>, random at creation, never reused
  type             text NOT NULL CHECK (type IN ('CTRY','JUR','AUTH','DEPT','INST','ORG','CO','SYS','MOD','LAW','STD','CASE','PUB')),
  name             text NOT NULL,                       -- preferred display name (as the source gives it; English where the source is English)
  name_original    text,                                -- name in the original language, when the source gives both
  language         text,                                -- ISO 639-1 of name_original (or of name when no original is given)
  country          text,                                -- countries.code (ISO 3166-1 alpha-2, EU, INT) or NULL when not stated by any source
  jurisdiction     text,                                -- free text as the source states it (e.g. a sub-national unit)
  parent_id        text REFERENCES ent_entities(id),    -- department → authority; sub-national jurisdiction → country
  attributes       jsonb NOT NULL DEFAULT '{}',          -- type-specific facts, each copied from a named source field (see the doc)
  status           text NOT NULL DEFAULT 'candidate' CHECK (status IN ('candidate','active','historical','merged','rejected')),
  confidence       text NOT NULL DEFAULT 'low' CHECK (confidence IN ('high','medium','low')),   -- how sure we are this is one real entity (see the doc)
  merged_into      text REFERENCES ent_entities(id),
  dataset_ref      text,                                -- 'institutions:<uuid>', 'legal:<uuid>' when the entity is a dataset record
  origin           text NOT NULL,                       -- countries, algo_systems, im_cases, intel_institutions, intel_records, admin
  pub_state        text NOT NULL DEFAULT 'internal' CHECK (pub_state IN ('internal','published','withdrawn','archived')),   -- no public API yet
  managed_by_person boolean NOT NULL DEFAULT false,     -- a person edited it: the sync no longer overwrites name, type, country or status
  notes            text,
  created_by       text NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  synced_at        timestamptz,
  name_fold        text GENERATED ALWAYS AS (aip_fold(name)) STORED,
  CONSTRAINT ent_merged_has_target CHECK ((status = 'merged') = (merged_into IS NOT NULL)),
  CONSTRAINT ent_not_self_parent CHECK (parent_id IS NULL OR parent_id <> id)
);
CREATE INDEX IF NOT EXISTS ent_entities_type_country_idx ON ent_entities (type, country);
CREATE INDEX IF NOT EXISTS ent_entities_status_idx ON ent_entities (status);
CREATE INDEX IF NOT EXISTS ent_entities_parent_idx ON ent_entities (parent_id) WHERE parent_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ent_entities_dataset_ref_idx ON ent_entities (dataset_ref) WHERE dataset_ref IS NOT NULL;
CREATE INDEX IF NOT EXISTS ent_entities_fold_idx ON ent_entities (name_fold);

-- Names. kind: name (the preferred name, one per entity), alias, spelling (another spelling found in a source),
-- translation, historical, abbreviation, legal_form_variant. A merge moves the aliases (ent_merges keeps which).
-- alias_loose: the folded name without bracketed parts, punctuation and common legal-form words; equal loose names
-- in the same scope become duplicate-review items, never automatic merges.
CREATE TABLE IF NOT EXISTS ent_aliases (
  id          bigserial PRIMARY KEY,
  entity_id   text NOT NULL REFERENCES ent_entities(id) ON DELETE CASCADE,
  alias       text NOT NULL,
  language    text,
  kind        text NOT NULL CHECK (kind IN ('name','alias','spelling','translation','historical','abbreviation','legal_form_variant')),
  valid_from  text,
  valid_to    text,
  source      text NOT NULL,                            -- where the name comes from: countries.name, algo_systems.public_body, Intl.DisplayNames(de), admin, …
  created_by  text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  alias_fold  text GENERATED ALWAYS AS (aip_fold(alias)) STORED,
  alias_loose text GENERATED ALWAYS AS (btrim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(aip_fold(alias),
                '\([^)]*\)', ' ', 'g'), '[^a-z0-9]+', ' ', 'g'),
                '(^| )(the|inc|incorporated|ltd|limited|llc|plc|corp|corporation|co|company|gmbh|ag|sa|sas|sarl|srl|spa|bv|nv|ab|as|asa|oy|oyj|pty|pte|kg|se|lp|llp)( |$)', ' ', 'g'),
                ' +', ' ', 'g'))) STORED,
  UNIQUE (entity_id, alias_fold, kind)
);
CREATE INDEX IF NOT EXISTS ent_aliases_entity_idx ON ent_aliases (entity_id);
CREATE INDEX IF NOT EXISTS ent_aliases_fold_idx ON ent_aliases (alias_fold);
CREATE INDEX IF NOT EXISTS ent_aliases_loose_idx ON ent_aliases (alias_loose);
CREATE UNIQUE INDEX IF NOT EXISTS ent_aliases_one_name_idx ON ent_aliases (entity_id) WHERE kind = 'name';

-- Identifiers other systems use. Only identifiers present in our own data (no external look-ups): aipolicy:country
-- (countries.code), iso3166-1-alpha2 (assigned ISO codes only), iso3166-1-alpha3 and -numeric (from the ISO table the
-- API already ships, i18n-iso-countries), aipolicy:institution / aipolicy:law-record (the dataset row id). Wikidata QIDs,
-- LEI, ROR, CELEX… are added when our data carry them (none in the preview database today).
CREATE TABLE IF NOT EXISTS ent_identifiers (
  scheme      text NOT NULL,
  value       text NOT NULL,
  entity_id   text NOT NULL REFERENCES ent_entities(id) ON DELETE CASCADE,
  source      text NOT NULL,
  verified    boolean NOT NULL DEFAULT false,           -- a person confirmed it (never set by the sync)
  created_by  text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (scheme, value)
);
CREATE INDEX IF NOT EXISTS ent_identifiers_entity_idx ON ent_identifiers (entity_id);

-- Which dataset records name an entity, and how the name was matched. One row per name found in a field of a record
-- (a field listing several organisations gives several rows, ordinal 0, 1, …). entity_id is NULL when the name could not
-- be resolved to exactly one entity (match = 'ambiguous') or is not an organisation name (match = 'not_a_name').
-- role is what the record says about the entity (public_body, deployer, developer, issuing_institution,
-- subnational_unit); it is an attribute of the mention, not a relationship (relationships with evidence: M5.1).
CREATE TABLE IF NOT EXISTS ent_mentions (
  id            bigserial PRIMARY KEY,
  entity_id     text REFERENCES ent_entities(id),
  subject_type  text NOT NULL,                          -- algo_systems, im_cases, intel_records
  subject_id    text NOT NULL,
  field         text NOT NULL,                          -- public_body, developer, deployer, institution_id, subnational_unit
  ordinal       integer NOT NULL DEFAULT 0,
  raw_value     text NOT NULL,                          -- the whole field, verbatim
  name          text NOT NULL,                          -- the part that names this entity
  role          text NOT NULL,
  country_scope text,                                   -- the country used for matching (NULL: not stated)
  match         text NOT NULL CHECK (match IN ('dataset_ref','same_name','created','ambiguous','not_a_name','person')),
  confidence    text NOT NULL CHECK (confidence IN ('high','medium','low')),
  signals       jsonb NOT NULL DEFAULT '{}',
  gone_at       timestamptz,                            -- the record or the name disappeared from the source table (kept)
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (subject_type, subject_id, field, ordinal)
);
CREATE INDEX IF NOT EXISTS ent_mentions_entity_idx ON ent_mentions (entity_id);
CREATE INDEX IF NOT EXISTS ent_mentions_match_idx ON ent_mentions (match) WHERE entity_id IS NULL;

-- The duplicate-review queue. left_id < right_id. Never merged automatically: a person decides merge, distinct or defer.
CREATE TABLE IF NOT EXISTS ent_match_candidates (
  id          bigserial PRIMARY KEY,
  left_id     text NOT NULL REFERENCES ent_entities(id),
  right_id    text NOT NULL REFERENCES ent_entities(id),
  score       real NOT NULL CHECK (score >= 0 AND score <= 1),
  signals     jsonb NOT NULL DEFAULT '{}',             -- {same_name, loose_name, name_trgm, same_country, method}
  state       text NOT NULL DEFAULT 'open' CHECK (state IN ('open','merged','distinct','deferred')),
  review_task_id bigint,                               -- rev_tasks (M1.12)
  decided_by  text,
  decided_at  timestamptz,
  decision_note text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (left_id < right_id),
  UNIQUE (left_id, right_id)
);
CREATE INDEX IF NOT EXISTS ent_match_candidates_state_idx ON ent_match_candidates (state, score DESC);

-- Merge history (reversible): what the merge moved from the merged entity to the one kept.
CREATE TABLE IF NOT EXISTS ent_merges (
  id           bigserial PRIMARY KEY,
  from_id      text NOT NULL REFERENCES ent_entities(id),   -- merged (status 'merged', merged_into = into_id)
  into_id      text NOT NULL REFERENCES ent_entities(id),   -- kept
  candidate_id bigint REFERENCES ent_match_candidates(id),
  moved        jsonb NOT NULL,                              -- {aliases:[{id,kind}], identifiers:[[scheme,value]], mentions:[ids], children:[ids], from_status}
  reason       text NOT NULL,
  actor        text NOT NULL,
  at           timestamptz NOT NULL DEFAULT now(),
  undone_at    timestamptz,
  undone_by    text,
  undo_reason  text,
  CHECK (from_id <> into_id)
);
CREATE INDEX IF NOT EXISTS ent_merges_from_idx ON ent_merges (from_id);
CREATE INDEX IF NOT EXISTS ent_merges_into_idx ON ent_merges (into_id);

-- History of every entity: created, synced, edited, alias_added, alias_removed, identifier_added, identifier_removed,
-- merged, merged_into, unmerged, split, split_from, mention_moved.
CREATE TABLE IF NOT EXISTS ent_changes (
  id         bigserial PRIMARY KEY,
  entity_id  text NOT NULL REFERENCES ent_entities(id) ON DELETE CASCADE,
  at         timestamptz NOT NULL DEFAULT now(),
  actor      text NOT NULL,
  action     text NOT NULL,
  changes    jsonb NOT NULL DEFAULT '{}',               -- {field: [before, after]}
  note       text
);
CREATE INDEX IF NOT EXISTS ent_changes_idx ON ent_changes (entity_id, at DESC);

-- Trigram indexes for similarity matching where pg_trgm exists (migration 041); without it the code falls back to
-- folded equality and folded LIKE (src/core/extensions.ts).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm') THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS ent_entities_trgm_idx ON ent_entities USING gin (name_fold gin_trgm_ops)';
    EXECUTE 'CREATE INDEX IF NOT EXISTS ent_aliases_trgm_idx ON ent_aliases USING gin (alias_fold gin_trgm_ops)';
  END IF;
END $$;

-- The source registry's publisher now has a table to point at (043 left the column without a foreign key until M1.7).
-- NOT VALID: rows written before are not re-checked; every new value is.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'src_sources_publisher_entity_fk') THEN
    ALTER TABLE src_sources ADD CONSTRAINT src_sources_publisher_entity_fk FOREIGN KEY (publisher_entity) REFERENCES ent_entities(id) ON DELETE SET NULL NOT VALID;
  END IF;
END $$;
