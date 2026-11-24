-- Publication by the owner's decision of 24 November 2026 (docs/architecture/DECISIONS.md, "Publish the initial
-- collections after checking"; reports/PUBLICATION-2026-11-24.md). The owner decided that the initial collections of the
-- observatories are published after an independent source check (reports/VERIFY-*-2026-11-24.md), without a
-- person-by-person review. Until now the database accepted a published observatory record, an approved Governance
-- indicator and a confirmed Governance observation only with a person's staff account. That rule stays for every normal
-- publication. This migration adds ONE second, explicit basis — 'owner_decision' — that names the decision instead of a
-- person, so the approval is recorded honestly: never as a person's individual review.
--
--   obs_records.approval_basis              'person' (default; the staff accounts are required, as before) or
--   obs_records.approval_decision           'owner_decision' (the decision's reference is required instead)
--   gov_indicators.approval_basis           the same for an indicator's approval
--   gov_indicator_approvals.basis           the same in the append-only record of decisions (staff_id may be NULL only here)
--   gov_observations.confirmation_basis     the same for a confirmed observation
--   gov_observations.confirmation_decision
--
-- A later decision by a person (publish again, unpublish, approve a new version, confirm again) sets the basis back to
-- 'person' in code (observatory/store.ts, governance-implementation/store.ts). The verification dimension human_review of
-- such a record reads 'bulk_published_no_individual_review', never 'individually_reviewed'.
--
-- Also: pub_holds, the records the independent source check HELD, with the verifier's reason, the addresses it checked,
-- its proposed fixes and evidence. They stay unpublished and appear in the admin Review list (queue publication_held)
-- until a person decides: approve and publish (the normal publication path, recorded as that person's own review), edit
-- then publish, or keep held / reject.
--
-- Rollback: ALTER TABLE ... DROP COLUMN for the five columns, restore the three constraints of migrations 066 and 145,
-- ALTER TABLE gov_indicator_approvals ALTER COLUMN staff_id SET NOT NULL (after removing decision rows), DROP TABLE pub_holds.

ALTER TABLE obs_records ADD COLUMN IF NOT EXISTS approval_basis text NOT NULL DEFAULT 'person';
ALTER TABLE obs_records ADD COLUMN IF NOT EXISTS approval_decision text;
ALTER TABLE obs_records DROP CONSTRAINT IF EXISTS obs_approval_basis_check;
ALTER TABLE obs_records ADD CONSTRAINT obs_approval_basis_check CHECK (approval_basis IN ('person','owner_decision'));
ALTER TABLE obs_records DROP CONSTRAINT IF EXISTS obs_published_by_a_person;
ALTER TABLE obs_records ADD CONSTRAINT obs_published_by_a_person CHECK (state <> 'published' OR (approved_at IS NOT NULL AND published_at IS NOT NULL AND (
    (approval_basis = 'person' AND approved_by_staff IS NOT NULL AND published_by_staff IS NOT NULL)
 OR (approval_basis = 'owner_decision' AND approval_decision IS NOT NULL AND btrim(approval_decision) <> '' AND approved_by IS NOT NULL AND published_by IS NOT NULL))));

ALTER TABLE gov_indicators ADD COLUMN IF NOT EXISTS approval_basis text NOT NULL DEFAULT 'person';
ALTER TABLE gov_indicators DROP CONSTRAINT IF EXISTS gov_indicator_approval_basis_check;
ALTER TABLE gov_indicators ADD CONSTRAINT gov_indicator_approval_basis_check CHECK (approval_basis IN ('person','owner_decision'));
ALTER TABLE gov_indicators DROP CONSTRAINT IF EXISTS gov_indicator_approved_by_a_person;
ALTER TABLE gov_indicators ADD CONSTRAINT gov_indicator_approved_by_a_person CHECK (status <> 'approved' OR (approved_by_name IS NOT NULL AND approved_at IS NOT NULL
  AND methodology_ref IS NOT NULL AND btrim(methodology_ref) <> '' AND approved_version = version
  AND (approved_by_staff IS NOT NULL OR (approval_basis = 'owner_decision' AND approval_note IS NOT NULL AND btrim(approval_note) <> ''))));

ALTER TABLE gov_indicator_approvals ADD COLUMN IF NOT EXISTS basis text NOT NULL DEFAULT 'person';
ALTER TABLE gov_indicator_approvals ALTER COLUMN staff_id DROP NOT NULL;
ALTER TABLE gov_indicator_approvals DROP CONSTRAINT IF EXISTS gov_indicator_approvals_basis_check;
ALTER TABLE gov_indicator_approvals ADD CONSTRAINT gov_indicator_approvals_basis_check CHECK (basis IN ('person','owner_decision')
  AND (staff_id IS NOT NULL OR (basis = 'owner_decision' AND note IS NOT NULL AND btrim(note) <> '')));

ALTER TABLE gov_observations ADD COLUMN IF NOT EXISTS confirmation_basis text NOT NULL DEFAULT 'person';
ALTER TABLE gov_observations ADD COLUMN IF NOT EXISTS confirmation_decision text;
ALTER TABLE gov_observations DROP CONSTRAINT IF EXISTS gov_obs_confirmation_basis_check;
ALTER TABLE gov_observations ADD CONSTRAINT gov_obs_confirmation_basis_check CHECK (confirmation_basis IN ('person','owner_decision'));
ALTER TABLE gov_observations DROP CONSTRAINT IF EXISTS gov_obs_confirmed_by_a_person;
ALTER TABLE gov_observations ADD CONSTRAINT gov_obs_confirmed_by_a_person CHECK (review_state <> 'confirmed' OR (confirmed_by_name IS NOT NULL AND confirmed_at IS NOT NULL
  AND (confirmed_by_staff IS NOT NULL OR (confirmation_basis = 'owner_decision' AND confirmation_decision IS NOT NULL AND btrim(confirmation_decision) <> ''))));

-- Records held by an independent source check, until a person decides.
CREATE TABLE IF NOT EXISTS pub_holds (
  id             bigserial PRIMARY KEY,
  subject_type   text NOT NULL CHECK (subject_type IN ('obs_records','gov_observations')),
  subject_id     text NOT NULL,                       -- obs_records.id, or gov_observations.id as text
  dataset        text NOT NULL,                       -- ds_datasets id
  title          text NOT NULL,
  check_name     text NOT NULL,                       -- e.g. 'independent source check 2026-11-24'
  checked_on     date NOT NULL,
  verdict        text NOT NULL,                       -- the verifier's verdict ('hold')
  reason         text NOT NULL CHECK (btrim(reason) <> ''),
  checked_urls   jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(checked_urls) = 'array'),
  fixes          jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(fixes) = 'object'),   -- proposed corrections, if any (pre-filled for editing)
  evidence       text,
  report         text,                                -- the report that explains the verdict
  state          text NOT NULL DEFAULT 'held' CHECK (state IN ('held','published','rejected')),
  decided_by     text,
  decided_by_staff uuid REFERENCES staff_users(id) ON DELETE SET NULL,
  decided_at     timestamptz,
  decision_note  text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (subject_type, subject_id, check_name),
  CHECK (state = 'held' OR (decided_by IS NOT NULL AND decided_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS pub_holds_open_idx ON pub_holds (dataset, state);
