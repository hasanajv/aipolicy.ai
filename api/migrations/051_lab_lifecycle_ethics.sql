-- M7.1 — Research Lab lifecycle and the ethics-approval record (brief §11; owner decision 18 Nov 2026: the ethics
-- approver is decided later; build the record now, the gate is configurable and OFF until the owner decides).
--
--   DRAFT → PROTOCOL REVIEW → ETHICS APPROVAL → TRANSLATION REVIEW → PILOT → SECOND REVIEW → FULL LAUNCH → FIELDWORK
--   → ANALYSIS → PUBLICATION → ARCHIVE
--
-- Nothing about today's states changes: `status` (draft, review, approved, live, paused, closed) and `phase`
-- (soft, full) keep their meaning and every existing rule. The lifecycle stage is derived from them plus the gate
-- records below (api/src/experiments/lifecycle.ts):
--   draft → DRAFT · review → PROTOCOL REVIEW · approved → ETHICS APPROVAL / TRANSLATION REVIEW / PILOT (whichever is
--   still open) · live|paused + soft → PILOT, or SECOND REVIEW once recorded · live|paused + full → FIELDWORK
--   (FULL LAUNCH is the moment, full_launched_at) · closed → ANALYSIS · closed + results published → PUBLICATION
--   · archived_at set → ARCHIVE.
-- No study's design, materials, wording or translations are touched.

-- One row per decision; the latest row for a protocol fingerprint is the one that counts.
CREATE TABLE IF NOT EXISTS experiment_ethics (
  id                    bigserial PRIMARY KEY,
  experiment_id         uuid NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
  protocol_version      integer NOT NULL,
  protocol_fingerprint  text NOT NULL,             -- SHA-256 of the protocol the decision covers (design.ts protocolHash)
  approving_body        text NOT NULL,             -- free text until the owner decides who approves
  decision              text NOT NULL CHECK (decision IN ('approved','approved_with_conditions','not_approved','exempt')),
  exempt_reason         text,
  decided_on            date,
  reference             text,
  conditions            text,
  note                  text,
  recorded_by           text NOT NULL,
  recorded_by_id        uuid REFERENCES staff_users(id) ON DELETE SET NULL,
  recorded_at           timestamptz NOT NULL DEFAULT now(),
  CHECK (decision <> 'exempt' OR coalesce(btrim(exempt_reason), '') <> ''),
  CHECK (decision <> 'approved_with_conditions' OR coalesce(btrim(conditions), '') <> '')
);
CREATE INDEX IF NOT EXISTS experiment_ethics_exp_idx ON experiment_ethics (experiment_id, recorded_at DESC);

-- Documents (decision letters, applications): stored in the database like the Lab's other stored files, readable only
-- through the Research area of the admin API (admins and analysts; never advisors or editors). Every download is logged.
CREATE TABLE IF NOT EXISTS experiment_ethics_documents (
  id             bigserial PRIMARY KEY,
  ethics_id      bigint NOT NULL REFERENCES experiment_ethics(id) ON DELETE CASCADE,
  experiment_id  uuid NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
  filename       text NOT NULL,
  mime           text NOT NULL,
  bytes          integer NOT NULL,
  sha256         text NOT NULL,
  data           bytea NOT NULL,
  uploaded_by    text NOT NULL,
  uploaded_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS experiment_ethics_documents_idx ON experiment_ethics_documents (ethics_id);

-- Other gate records: who, when, for which protocol version. Protocol review = the existing approval (backfilled).
CREATE TABLE IF NOT EXISTS experiment_gate_records (
  id                    bigserial PRIMARY KEY,
  experiment_id         uuid NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
  gate                  text NOT NULL CHECK (gate IN ('protocol_review','second_review','archive','unarchive')),
  decision              text NOT NULL CHECK (decision IN ('approved','changes_requested','recorded')),
  note                  text,
  protocol_version      integer NOT NULL,
  protocol_fingerprint  text,
  recorded_by           text NOT NULL,
  recorded_at           timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS experiment_gate_records_idx ON experiment_gate_records (experiment_id, gate, recorded_at DESC);
INSERT INTO experiment_gate_records (experiment_id, gate, decision, note, protocol_version, protocol_fingerprint, recorded_by, recorded_at)
SELECT id, 'protocol_review', 'approved', 'Recorded from the approval made before migration 051', 1, prereg_hash, approved_by, approved_at
FROM experiments e WHERE approved_by IS NOT NULL AND approved_at IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM experiment_gate_records g WHERE g.experiment_id = e.id AND g.gate = 'protocol_review');

ALTER TABLE experiments ADD COLUMN IF NOT EXISTS archived_at timestamptz;   -- ARCHIVE: an admin label only; public pages are unchanged

-- The gates' switches (settings table, 006). OFF until the owner decides (DECISIONS.md, 18 Nov 2026, item 7).
INSERT INTO settings (key, value, updated_by) VALUES
  ('lab.gates', '{"ethicsRequired": false, "translationReviewRequired": false, "secondReviewRequired": false}'::jsonb, 'migration 051')
ON CONFLICT (key) DO NOTHING;
