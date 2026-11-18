-- M4.9: one deduplication engine for all datasets (brief §4 dataset 4, §8, §27; docs/DEDUPLICATION.md).
--
-- The engine (src/modules/dedup/*; worker job "dedup" → queue job "dedup_run"; CLI `npm run dedup:run`) proposes pairs of
-- records that may be the same thing, with a score and the reasons that produced it (fixed rules, no AI). A person
-- decides each pair in the review queue (rev_tasks queue "record_duplicate"):
--   same       the two records are one: field-by-field choice, the losing record kept as a redirect (dd_redirects) and
--              archived by its dataset's own functions (record versions, publication events); publication states are
--              respected (a published record is never merged into an unpublished one). For the Algorithm Register the
--              source-level entries are kept as they are and the pair is recorded as the same system (dd_links).
--   different  remembered: the pair is never proposed again.
--   related    linked (dd_links), both records unchanged.
--   defer      later.
-- Nothing is ever merged automatically, whatever the score.
--
-- Canonical entities (ent_*) use the same engine and flow; their pairs stay in ent_match_candidates (M1.7), which gains
-- the explained reasons and the decision "related".

CREATE TABLE IF NOT EXISTS dd_candidates (
  id             bigserial PRIMARY KEY,
  dataset        text NOT NULL,                       -- ds_datasets id: law-and-standards, incident-map, algorithm-register, enforcement, procurement, …
  subject_type   text NOT NULL,                       -- intel_records, im_cases, algo_systems, obs_records
  left_id        text NOT NULL,
  right_id       text NOT NULL,
  score          real NOT NULL CHECK (score >= 0 AND score <= 1),
  band           text NOT NULL CHECK (band IN ('high','medium','low')),
  reasons        jsonb NOT NULL DEFAULT '[]',         -- [{code, label, weight, detail}] — every rule that added to or took from the score
  block          text,                                -- the blocking key that brought the two records together
  rules_version  integer NOT NULL,
  state          text NOT NULL DEFAULT 'open' CHECK (state IN ('open','deferred','same','different','related','superseded')),
  decided_by     text,
  decided_at     timestamptz,
  decision_note  text,
  kept_id        text,                                -- for 'same': the record kept
  superseded_reason text,                             -- a record of the pair was deleted, merged or rejected elsewhere
  first_seen_at  timestamptz NOT NULL DEFAULT now(),
  last_seen_at   timestamptz NOT NULL DEFAULT now(),
  last_run_id    bigint,
  CHECK (left_id < right_id),
  UNIQUE (subject_type, left_id, right_id)
);
CREATE INDEX IF NOT EXISTS dd_candidates_state_idx ON dd_candidates (state, dataset, score DESC);
CREATE INDEX IF NOT EXISTS dd_candidates_left_idx ON dd_candidates (subject_type, left_id);
CREATE INDEX IF NOT EXISTS dd_candidates_right_idx ON dd_candidates (subject_type, right_id);

-- Every decision, append-only (the candidate row holds only the latest state).
CREATE TABLE IF NOT EXISTS dd_decisions (
  id            bigserial PRIMARY KEY,
  candidate_id  bigint,                               -- dd_candidates.id, or ent_match_candidates.id when subject_type = 'ent_entities'
  subject_type  text NOT NULL,
  left_id       text NOT NULL,
  right_id      text NOT NULL,
  decision      text NOT NULL CHECK (decision IN ('same','different','related','defer','reopen')),
  kept_id       text,
  merged_id     text,
  fields        jsonb NOT NULL DEFAULT '{}',          -- {field: 'left'|'right'} as chosen by the person
  applied       jsonb NOT NULL DEFAULT '{}',          -- what the dataset's functions changed: fields copied, sources added, state moves, versions
  reason        text NOT NULL,
  actor         text NOT NULL,
  at            timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS dd_decisions_candidate_idx ON dd_decisions (subject_type, candidate_id);

-- The losing record of a merge, kept as a redirect to the record kept (a record's old address and id keep working).
CREATE TABLE IF NOT EXISTS dd_redirects (
  subject_type  text NOT NULL,
  from_id       text NOT NULL,
  to_id         text NOT NULL,
  candidate_id  bigint,
  created_by    text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (subject_type, from_id),
  CHECK (from_id <> to_id)
);

-- Confirmed links between two records decided by a person: 'related' (both kept, linked) or 'same_system' (Algorithm
-- Register: two source-level entries describe one system; both entries stay as the sources publish them).
CREATE TABLE IF NOT EXISTS dd_links (
  subject_type  text NOT NULL,
  left_id       text NOT NULL,
  right_id      text NOT NULL,
  relation      text NOT NULL CHECK (relation IN ('related','same_system')),
  candidate_id  bigint,
  note          text,
  created_by    text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (left_id < right_id),
  PRIMARY KEY (subject_type, left_id, right_id)
);

-- One row per engine run (the daily job, the CLI or "Run now").
CREATE TABLE IF NOT EXISTS dd_runs (
  id           bigserial PRIMARY KEY,
  started_at   timestamptz NOT NULL DEFAULT now(),
  finished_at  timestamptz,
  run_by       text NOT NULL,
  rules_version integer,
  stats        jsonb NOT NULL DEFAULT '{}',          -- per dataset: records read, blocks, pairs compared, created, updated, superseded, open
  error        text
);

-- Canonical entities: explained reasons on the existing review pairs, and the decision "related".
ALTER TABLE ent_match_candidates ADD COLUMN IF NOT EXISTS reasons jsonb;
DO $$
DECLARE c text;
BEGIN
  SELECT conname INTO c FROM pg_constraint WHERE conrelid = 'ent_match_candidates'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%deferred%' LIMIT 1;
  IF c IS NOT NULL THEN EXECUTE format('ALTER TABLE ent_match_candidates DROP CONSTRAINT %I', c); END IF;
  ALTER TABLE ent_match_candidates ADD CONSTRAINT ent_match_candidates_state_check CHECK (state IN ('open','merged','distinct','deferred','related'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Incident Map: a case merged into another keeps its id as a redirect (the public API answers 301 with the case kept).
ALTER TABLE im_cases ADD COLUMN IF NOT EXISTS merged_into text REFERENCES im_cases(id);
