-- Algorithm Register: the 21 coded-field corrections of the source audit of 24 Nov 2026 are PROPOSALS, not a person's
-- confirmations (docs/ALGORITHM-REGISTER.md "What is public of the coded fields").
--
-- The corrections (api/data/algorithm-register/coding-proposals-2026-11-24.json) were produced by automated
-- research-integrity reviews (AI agents), not by a person. Until now they were recorded in algo_coding_confirmations and
-- so published with the basis human_confirmed ("Confirmed by a person"), which was untrue.
--
-- 1. algo_coding_proposals: a proposed code of one coded field of one entry, with the register's quotation (evidence)
--    and a fixed note for the reviewer. A proposal is never public: the public value stays as migration 205 gives it
--    (a keyword-rule value withheld, basis not_checked). It is shown at the top of the admin's "Codes to check" list
--    with its proposed value; a staff member confirming or correcting the field there (POST
--    /admin/api/intel/register-coding/:id/confirm) records the normal confirmation in their name and closes the
--    proposal (closed_reason confirmed / corrected, confirmation_id). proposed_by names the automated review, never a
--    person or staff user.
-- 2. The confirmations written by that review (confirmed_by one of its two labels) are moved here as open proposals
--    (the current ones; the evidence is the note without its prefix) and removed from algo_coding_confirmations: no
--    automatic row remains among the confirmations of a person.
-- 3. The stored Excel exports were written with those values: their file rows are removed so that the next download
--    rebuilds the workbook (as in migration 205).

CREATE TABLE IF NOT EXISTS algo_coding_proposals (
  id              bigserial PRIMARY KEY,
  system_id       text NOT NULL REFERENCES algo_systems(id) ON DELETE CASCADE,
  field           text NOT NULL CHECK (field IN ('policy_area','function','technology','automation_level')),
  code            text NOT NULL CHECK (char_length(code) BETWEEN 2 AND 60),
  evidence        text NOT NULL CHECK (char_length(btrim(evidence)) >= 3),   -- the register's own words, quoted in full
  note            text NOT NULL,                                              -- shown to the reviewer
  proposed_by     text NOT NULL,                                              -- the automated review; never a person
  source_file     text,
  content_hash    text,                                                       -- the entry when proposed
  source_hash     text,
  proposed_at     timestamptz NOT NULL DEFAULT now(),
  closed_at       timestamptz,
  closed_reason   text CHECK (closed_reason IN ('confirmed','corrected','replaced')),
  confirmation_id bigint REFERENCES algo_coding_confirmations(id) ON DELETE SET NULL,
  CHECK ((closed_at IS NULL) = (closed_reason IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS algo_coding_proposals_open ON algo_coding_proposals (system_id, field) WHERE closed_at IS NULL;

INSERT INTO algo_coding_proposals (system_id, field, code, evidence, note, proposed_by, source_file, content_hash, source_hash, proposed_at)
  SELECT c.system_id, c.field, c.code, regexp_replace(c.note, '^Source audit 2026-11-24(, re-checked)?: ', ''),
    'Proposed by the 24 Nov 2026 source audit — confirm or correct',
    'source audit and independent re-check of 24 Nov 2026 (automated research-integrity reviews)',
    'coding-proposals-2026-11-24.json', c.content_hash, c.source_hash, c.confirmed_at
  FROM algo_coding_confirmations c
  WHERE c.superseded_at IS NULL
    AND c.confirmed_by IN ('source audit and independent re-check 2026-11-24 (research-integrity engineers)', 'source audit 2026-11-24 (research-integrity engineer)')
    AND NOT EXISTS (SELECT 1 FROM algo_coding_proposals p WHERE p.system_id = c.system_id AND p.field = c.field AND p.closed_at IS NULL);

DELETE FROM algo_coding_confirmations
  WHERE confirmed_by IN ('source audit and independent re-check 2026-11-24 (research-integrity engineers)', 'source audit 2026-11-24 (research-integrity engineer)');

DELETE FROM algo_files WHERE kind = 'workbook';
