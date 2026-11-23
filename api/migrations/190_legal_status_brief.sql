-- M2.5 Law & Standards: the brief's legal status, DERIVED (docs/LAW-REVIEW.md §9; brief §4 dataset 3).
--
-- The native status vocabulary (taxonomy.ts: 14 legal values, policy, consultation, case and agreement values) is NOT
-- changed and no native value is rewritten. Next to it, every Law & Standards record gets the brief's status
-- (in force; adopted, not in force; draft / proposal; repealed; superseded; expired; withdrawn; guidance; standard;
-- strategy / policy) derived by the written rules of intel/review.ts suggestBriefStatus():
--
--   intel_status_briefs   one row per record: the derived status, whether the native values are ambiguous and why,
--                         the native inputs it was derived from (and their hash), and — where a person mapped an
--                         ambiguous record — that person's status, note, name and date. A person's mapping holds only
--                         while the native inputs are the ones it was made for (a later status change reopens it).
--   intel_legal_status_brief  view: the status in force for each current record and its basis
--                         (person = a mapping in this table; review_note = the M2.6 primary-source review note;
--                         rule = the derivation), and whether an ambiguous record still waits for a person.
--
-- Ambiguous published records become review tasks (queue legal_status_brief, modules/review/sync.ts). Filled by the
-- job `legal-status-brief` (idempotent). Additive; no public wording: the API field is behind a switch that is off.

CREATE TABLE IF NOT EXISTS intel_status_briefs (
  record_id       uuid PRIMARY KEY REFERENCES intel_records(id) ON DELETE CASCADE,
  derived_status  text CHECK (derived_status IS NULL OR derived_status IN ('in_force','adopted_not_in_force','draft_proposal','repealed','superseded','expired','withdrawn','guidance','standard','strategy_policy')),
  ambiguous       boolean NOT NULL DEFAULT false,
  reasons         text[] NOT NULL DEFAULT '{}',
  native          jsonb NOT NULL,                       -- kind, subtype, status, binding, in_force_on, ends_on as read
  inputs_hash     text NOT NULL,
  derived_at      timestamptz NOT NULL DEFAULT now(),
  mapped_status   text CHECK (mapped_status IS NULL OR mapped_status IN ('in_force','adopted_not_in_force','draft_proposal','repealed','superseded','expired','withdrawn','guidance','standard','strategy_policy')),
  mapped_note     text,
  mapped_by       text,
  mapped_at       timestamptz,
  mapped_inputs_hash text,
  CONSTRAINT intel_status_brief_mapped_by_a_person CHECK (mapped_status IS NULL
    OR (mapped_by IS NOT NULL AND mapped_at IS NOT NULL AND mapped_inputs_hash IS NOT NULL AND mapped_note IS NOT NULL AND char_length(btrim(mapped_note)) >= 3))
);
CREATE INDEX IF NOT EXISTS intel_status_briefs_ambiguous_idx ON intel_status_briefs (record_id) WHERE ambiguous;

CREATE OR REPLACE VIEW intel_legal_status_brief AS
  SELECT b.record_id, r.state AS record_state, r.status AS native_status,
    CASE WHEN b.mapped_status IS NOT NULL AND b.mapped_inputs_hash = b.inputs_hash THEN b.mapped_status
         WHEN lr.brief_status IS NOT NULL THEN lr.brief_status
         ELSE b.derived_status END AS legal_status_brief,
    CASE WHEN b.mapped_status IS NOT NULL AND b.mapped_inputs_hash = b.inputs_hash THEN 'person'
         WHEN lr.brief_status IS NOT NULL THEN 'review_note'
         WHEN b.derived_status IS NOT NULL THEN 'rule' END AS basis,
    b.derived_status, b.ambiguous, b.reasons,
    (b.ambiguous AND NOT (b.mapped_status IS NOT NULL AND b.mapped_inputs_hash = b.inputs_hash) AND lr.brief_status IS NULL) AS awaiting_person,
    b.mapped_status, b.mapped_note, b.mapped_by, b.mapped_at, (b.mapped_status IS NOT NULL AND b.mapped_inputs_hash IS DISTINCT FROM b.inputs_hash) AS mapping_stale,
    b.derived_at
  FROM intel_status_briefs b
  JOIN intel_records r ON r.id = b.record_id AND r.deleted_at IS NULL AND r.merged_into IS NULL
  LEFT JOIN law_reviews lr ON lr.record_id = b.record_id;
