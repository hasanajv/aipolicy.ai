-- M4.8 change detection everywhere + M2.7 Law & Standards change monitoring (brief §4 dataset 3, §8, §19–21;
-- automation-architecture.md §7; docs/CHANGE-DETECTION.md).
--
--   doc_versions.paragraph_fp  compact paragraph fingerprints of a version's extracted text (12 hex characters per
--                              paragraph, concatenated). Kept for EVERY version, also when the licence allows metadata
--                              only: a fingerprint is not a copy, and it lets the next version be diffed paragraph by
--                              paragraph even when the earlier text could not be kept.
--   chg_changes                one row per detected change of a document: a new content version (checksum changed) or
--                              the source becoming unavailable (404/410) or available again. The paragraph-level diff is
--                              stored compactly (hunks of fingerprints; paragraph excerpts only where a copy of the text
--                              may be kept). Nothing here edits a record.
--   chg_suggestions            field-level SUGGESTIONS for the records whose claims rest on the changed document (a
--                              quotation no longer found, a claimed value that now differs, a detected legal event, a
--                              source no longer available), with the evidence (old passage, new passage). Never an edit:
--                              a Law & Standards suggestion becomes a proposal decided in Verify; the other datasets'
--                              suggestions are decided by a person in the record's own editor. The record version
--                              (rec_versions) is written only when a person applies it.
--   chg_legal_events           M2.7: legal events detected by deterministic rules (amendment, repeal, draft, consultation,
--                              guidance, entry-into-force date, institutional change) in changed official documents and
--                              in items listed by official legislative sources; each becomes a proposal.
--   chg_watches                M2.7: the official sources watched for each published Law & Standards record and
--                              institution (its official address and the primary sources its claims rest on).
--
-- rev_tasks gains the kinds 'source_change' and 'source_unavailable' (the CHECK is widened keeping every value already
-- allowed, so a migration that widened it before this one is not undone). Additive and idempotent; AI is not used.

ALTER TABLE doc_versions ADD COLUMN IF NOT EXISTS paragraph_fp text;
ALTER TABLE doc_versions ADD COLUMN IF NOT EXISTS paragraphs integer;

CREATE TABLE IF NOT EXISTS chg_changes (
  id               bigserial PRIMARY KEY,
  document_id      uuid NOT NULL REFERENCES doc_documents(id) ON DELETE CASCADE,
  kind             text NOT NULL CHECK (kind IN ('content_changed','unavailable','available_again')),
  change_key       text NOT NULL UNIQUE,                 -- document | from | to: one row per observed change, whichever path saw it first
  from_version_id  bigint REFERENCES doc_versions(id) ON DELETE SET NULL,
  to_version_id    bigint REFERENCES doc_versions(id) ON DELETE SET NULL,
  from_checksum    text,
  to_checksum      text,
  from_ref         text,                                 -- where the earlier text came from (doc_versions:<id>, intel_document_versions:<id>)
  to_ref           text,
  http_status      integer,                              -- the answer that made the source unavailable (404, 410)
  detected_at      timestamptz NOT NULL DEFAULT now(),
  detected_by      text NOT NULL,                        -- storeDocument (connector), change-scan, law-monitor, collector 404
  text_basis       text NOT NULL CHECK (text_basis IN ('stored_text','fingerprints','new_text_only','none')),
  diff             jsonb NOT NULL DEFAULT '[]',          -- [{a: old index, b: new index, del: n, add: n, del_text?: [...], add_text?: [...]}]
  stats            jsonb NOT NULL DEFAULT '{}',          -- {old_paragraphs, new_paragraphs, unchanged, removed, added}
  excerpts_kept    boolean NOT NULL DEFAULT false,       -- paragraph excerpts in diff only when the licence permits a copy
  affected         integer NOT NULL DEFAULT 0,           -- records with at least one suggestion
  material         boolean NOT NULL DEFAULT false,       -- at least one suggestion went to review
  state            text NOT NULL DEFAULT 'detected' CHECK (state IN ('detected','routed','no_records','failed')),
  routed_at        timestamptz,
  error            text
);
CREATE INDEX IF NOT EXISTS chg_changes_doc_idx ON chg_changes (document_id, detected_at DESC);
CREATE INDEX IF NOT EXISTS chg_changes_state_idx ON chg_changes (state, detected_at);

CREATE TABLE IF NOT EXISTS chg_legal_events (
  id             bigserial PRIMARY KEY,
  event_key      text NOT NULL UNIQUE,                   -- rule | subject | document or item | matched number/date: idempotent detection
  event_type     text NOT NULL CHECK (event_type IN ('amendment','repeal','draft','consultation','guidance','entry_into_force','institutional_change','new_instrument')),
  subject_type   text CHECK (subject_type IS NULL OR subject_type IN ('intel_records','intel_institutions')),
  subject_id     text,                                   -- NULL: a listed item not matched to any record (a possible new instrument)
  change_id      bigint REFERENCES chg_changes(id) ON DELETE SET NULL,
  document_id    uuid REFERENCES doc_documents(id) ON DELETE SET NULL,
  source_id      text REFERENCES src_sources(id) ON DELETE SET NULL,
  origin         text NOT NULL CHECK (origin IN ('document_change','listed_item','crawler_document')),
  item_url       text,
  item_title     text,
  language       text,
  rule           text NOT NULL,                          -- the deterministic rule that matched (e.g. repeal:fr)
  matched_text   text,                                   -- the sentence or title that matched (capped)
  detected_date  text,                                   -- a date stated next to the match (YYYY, YYYY-MM or YYYY-MM-DD)
  detected_number text,                                  -- an instrument number stated in the item (e.g. 2024/1689)
  match_basis    text,                                   -- how the item was tied to the record (official address, identifier, title 81%, claim document)
  proposal_id    uuid REFERENCES intel_proposals(id) ON DELETE SET NULL,
  state          text NOT NULL DEFAULT 'detected' CHECK (state IN ('detected','proposed','not_relevant','duplicate')),
  note           text,
  detected_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chg_legal_events_subject_idx ON chg_legal_events (subject_type, subject_id, detected_at DESC);

CREATE TABLE IF NOT EXISTS chg_suggestions (
  id               bigserial PRIMARY KEY,
  change_id        bigint REFERENCES chg_changes(id) ON DELETE CASCADE,
  legal_event_id   bigint REFERENCES chg_legal_events(id) ON DELETE CASCADE,
  suggestion_key   text NOT NULL UNIQUE,                 -- change | subject | field | claim | kind: idempotent
  dataset          text NOT NULL,                        -- law-and-standards, incident-map, algorithm-register, enforcement, …
  subject_type     text NOT NULL,
  subject_id       text NOT NULL,
  field            text NOT NULL,                        -- the record's field, or 'record' / 'source'
  claim_id         bigint REFERENCES ev_claims(id) ON DELETE SET NULL,
  kind             text NOT NULL CHECK (kind IN ('quote_missing','value_changed','value_missing','source_unavailable','legal_event','source_changed')),
  current_value    jsonb,                                -- the record's value now
  suggested_value  jsonb,                                -- a value read from the new text by a fixed rule; NULL = a person decides
  old_passage      text,                                 -- the passage the claim rested on (the recorded quotation or its paragraph)
  new_passage      text,                                 -- the closest paragraph of the new text (capped), or NULL when nothing is close
  old_version_id   bigint REFERENCES doc_versions(id) ON DELETE SET NULL,
  new_version_id   bigint REFERENCES doc_versions(id) ON DELETE SET NULL,
  rule             text NOT NULL,                        -- which fixed rule produced it
  material         boolean NOT NULL DEFAULT true,
  priority         smallint NOT NULL DEFAULT 5 CHECK (priority BETWEEN 1 AND 9),
  importance       text NOT NULL DEFAULT 'normal' CHECK (importance IN ('high','normal','low')),
  state            text NOT NULL DEFAULT 'open' CHECK (state IN ('open','proposed','applied','dismissed','superseded')),
  proposal_id      uuid REFERENCES intel_proposals(id) ON DELETE SET NULL,
  decided_by       text,
  decided_at       timestamptz,
  decision_note    text,
  applied_version  integer,                              -- rec_versions.version of the record when a person applied it
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chg_suggestions_subject_idx ON chg_suggestions (subject_type, subject_id, created_at DESC);
CREATE INDEX IF NOT EXISTS chg_suggestions_state_idx ON chg_suggestions (state, priority);
CREATE INDEX IF NOT EXISTS chg_suggestions_change_idx ON chg_suggestions (change_id);

CREATE TABLE IF NOT EXISTS chg_watches (
  id               bigserial PRIMARY KEY,
  subject_type     text NOT NULL CHECK (subject_type IN ('intel_records','intel_institutions')),
  subject_id       text NOT NULL,
  url              text NOT NULL,
  url_key          text NOT NULL,
  role             text NOT NULL CHECK (role IN ('official_url','website','claim_source')),
  document_id      uuid REFERENCES doc_documents(id) ON DELETE SET NULL,
  source_id        text REFERENCES src_sources(id) ON DELETE SET NULL,
  active           boolean NOT NULL DEFAULT true,        -- false when the record is no longer published or the address left it
  frequency_days   integer NOT NULL DEFAULT 7 CHECK (frequency_days BETWEEN 1 AND 365),
  next_check_at    timestamptz NOT NULL DEFAULT now(),
  last_checked_at  timestamptz,
  last_status      integer,
  last_outcome     text,                                 -- unchanged, changed, first_version, unavailable, not_judged: <reason>
  consecutive_errors integer NOT NULL DEFAULT 0,
  created_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (subject_type, subject_id, url_key)
);
CREATE INDEX IF NOT EXISTS chg_watches_due_idx ON chg_watches (active, next_check_at);

-- rev_tasks.kind: keep every value already allowed (another migration may have widened it) and add the two new kinds.
DO $$
DECLARE def text; vals text[];
BEGIN
  SELECT pg_get_constraintdef(c.oid) INTO def FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid
    WHERE t.relname = 'rev_tasks' AND c.contype = 'c' AND pg_get_constraintdef(c.oid) LIKE '%kind%' AND c.conname LIKE '%kind%' LIMIT 1;
  IF def IS NULL OR def NOT LIKE '%source_unavailable%' THEN
    SELECT coalesce(array_agg(DISTINCT m[1]), '{}') INTO vals FROM regexp_matches(coalesce(def, ''), '''([a-z_]+)''', 'g') AS m;
    vals := vals || ARRAY['new_record','update','editorial_review','held','candidate','duplicate','source_trust','triage','approval','independence','source_change','source_unavailable'];
    SELECT array_agg(DISTINCT v ORDER BY v) INTO vals FROM unnest(vals) AS v;
    EXECUTE 'ALTER TABLE rev_tasks DROP CONSTRAINT IF EXISTS rev_tasks_kind_check';
    EXECUTE 'ALTER TABLE rev_tasks ADD CONSTRAINT rev_tasks_kind_check CHECK (kind IN (' || (SELECT string_agg(quote_literal(v), ',') FROM unnest(vals) AS v) || '))';
  END IF;
END $$;
