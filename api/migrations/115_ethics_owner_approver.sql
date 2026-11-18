-- Owner decision of 18 November 2026, night (docs/architecture/DECISIONS.md, item 4): the owner, as Super
-- Administrator, signs each experiment's ethics approval himself. The ethics gate of the Research Lab (migration 051,
-- settings 'lab.gates') is configured accordingly:
--
--   * ethicsRequired = true: a soft or full launch is refused without an approved (or exempt) ethics record for the
--     study's CURRENT protocol fingerprint (approval per experiment and per protocol version, before launch);
--   * ethicsApprover = 'super_admin': only a Super Administrator records the decision, and only records he signed count
--     (api/src/admin/lab-gates.ts). The decision, its date and a reference are required; documents stay optional.
--
-- experiment_ethics.signed_by_owner marks a record made by a Super Administrator under this rule. Records made before
-- this migration (free-text approving body) are kept as they are and shown, but no longer clear the gate.
-- The other two gates (translation review, second review) are unchanged.

ALTER TABLE experiment_ethics ADD COLUMN IF NOT EXISTS signed_by_owner boolean NOT NULL DEFAULT false;

INSERT INTO settings (key, value, updated_by) VALUES
  ('lab.gates', '{"ethicsRequired": true, "translationReviewRequired": false, "secondReviewRequired": false, "ethicsApprover": "super_admin"}'::jsonb, 'migration 115')
ON CONFLICT (key) DO UPDATE SET value = settings.value || '{"ethicsRequired": true, "ethicsApprover": "super_admin"}'::jsonb,
  updated_by = 'migration 115', updated_at = now();
