-- aipolicy 2.0, Phase 2, WP2.4 — duplicates ACROSS databases and provenance of the graph (docs/KNOWLEDGE-ENGINE.md §5;
-- extends the deduplication engine of migration 095, which compares records within one database).
--
--   ke_cross_candidates  pairs of records in two DIFFERENT databases that may describe the same thing, proposed by the
--                        same explained rules as the engine (same source document, same official identifier, same title in
--                        the same jurisdiction, organisations, dates; no AI), with score, band and reasons. A pair where one
--                        record was compiled from the other (its recorded origin: obs_records.origin_ref) is never proposed:
--                        it is a known link (ke_edges DERIVED_FROM), not a duplicate.
--                        A PERSON decides each pair in the review list (rev_tasks queue "cross_duplicate"):
--                          same       both records describe the same thing → a confirmed SAME_SUBJECT relationship; the two
--                                     records stay in their databases unchanged (records of different databases are never
--                                     merged: their fields and rules differ)
--                          related    a confirmed RELATES_TO relationship
--                          different  remembered: never proposed again
--                          defer      later
--                        The database refuses a decided pair without a staff account and a reason. Every decision is also
--                        written to dd_decisions (subject_type 'ke_cross') and the admin activity log.
--   rel_types            SAME_SUBJECT (identity across databases; decided by a person only).
--
-- No AI; nothing is merged or published automatically. Additive. Rollback: DROP TABLE ke_cross_candidates; DELETE FROM
-- rel_types WHERE code = 'SAME_SUBJECT' (only while no relationship uses it).

CREATE TABLE IF NOT EXISTS ke_cross_candidates (
  id                bigserial PRIMARY KEY,
  left_type         text NOT NULL,                   -- record tables (rel_end_types codes); left = the smaller record key
  left_id           text NOT NULL,
  right_type        text NOT NULL,
  right_id          text NOT NULL,
  left_dataset      text NOT NULL,
  right_dataset     text NOT NULL,
  score             real NOT NULL CHECK (score >= 0 AND score <= 1),
  band              text NOT NULL CHECK (band IN ('high', 'medium', 'low')),
  reasons           jsonb NOT NULL DEFAULT '[]',      -- [{code, label, weight, detail}], the engine's vocabulary
  block             text,
  rules_version     integer NOT NULL,
  state             text NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'deferred', 'same', 'different', 'related', 'superseded')),
  decided_by        text,
  decided_by_staff  uuid REFERENCES staff_users(id),
  decided_at        timestamptz,
  decision_note     text CHECK (decision_note IS NULL OR length(decision_note) <= 2000),
  relationship_id   bigint REFERENCES rel_relationships(id),   -- the confirmed relationship a 'same' / 'related' decision made
  superseded_reason text,
  first_seen_at     timestamptz NOT NULL DEFAULT now(),
  last_seen_at      timestamptz NOT NULL DEFAULT now(),
  last_run_id       bigint,
  CHECK (left_dataset <> right_dataset),
  CHECK ((left_type || ':' || left_id) < (right_type || ':' || right_id)),
  -- never decided by a rule: a decision names a staff account and gives a reason
  CONSTRAINT ke_cross_decided_by_a_person CHECK (state IN ('open', 'superseded') OR (decided_by_staff IS NOT NULL AND decision_note IS NOT NULL AND btrim(decision_note) <> '')),
  UNIQUE (left_type, left_id, right_type, right_id)
);
CREATE INDEX IF NOT EXISTS ke_cross_candidates_state_idx ON ke_cross_candidates (state, score DESC);

INSERT INTO rel_types (code, in_brief, family, family_reverse, is_symmetric, label, inverse_label, description) VALUES
  ('SAME_SUBJECT', false, NULL, false, true, 'Same subject as', 'Same subject as', 'Two records in different databases describe the same thing (decided by a person in cross-database duplicate review); both stay in their databases.')
ON CONFLICT (code) DO NOTHING;
