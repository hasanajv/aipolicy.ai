-- Duties on the state: publication by a recorded OWNER DECISION, without a person's staff account (owner decision 17 of
-- 8 Dec 2026, docs/prompts/OWNER-DECISIONS-2026-12-08.md: "no human review queue"; every held or candidate record gets a
-- final publish/reject decision from independent judges). Found while applying the judges' decisions on Rules in Practice
-- (scripts/adjudication-apply-rules-in-practice-2026-12-08.mts): the four sd_ tables accepted the basis
-- 'owner_decision_batch' (migration 369) but required approved_by_staff, and the only non-person account (the AI-check
-- account) may approve first-release items only. Changes after a first release (a status change, a correction) could
-- therefore never be decided without a person.
--
-- Now, as for observatory records (migration 257, approval_basis 'owner_decision'): a published row (head or version) is
-- approved EITHER by an account (as before) OR by the owner's decision, which names the decision (approved_by_name) and
-- the reference it rests on (approval_ref) and has no staff account. The first-release guard is unchanged (the AI-check
-- account still approves first-release items only; an owner-decision row names no account, so the guard has nothing to
-- refuse). The public label of the basis says "approved by the owner's decision (not yet reviewed by a person)".
--
-- Rollback: migrations/down/393_sd_owner_decision_approval.down.sql restores the constraints of 369 (it fails while a row
-- published by an owner decision exists; such rows are unpublished with a reason first, never deleted).
ALTER TABLE sd_duties DROP CONSTRAINT IF EXISTS sd_duties_published_by_an_approving_account;
ALTER TABLE sd_duties ADD CONSTRAINT sd_duties_published_by_an_approving_account CHECK (state <> 'published' OR (approved_at IS NOT NULL AND (
     (approved_by_staff IS NOT NULL AND (approval_basis <> 'first_release_ai_checked' OR coalesce(btrim(approval_ref), '') <> ''))
  OR (approval_basis = 'owner_decision_batch' AND approved_by_staff IS NULL AND coalesce(btrim(approved_by_name), '') <> '' AND coalesce(btrim(approval_ref), '') <> ''))));

ALTER TABLE sd_duty_versions DROP CONSTRAINT IF EXISTS sd_dv_published_by_an_approving_account;
ALTER TABLE sd_duty_versions ADD CONSTRAINT sd_dv_published_by_an_approving_account CHECK (state NOT IN ('published','withdrawn') OR (approved_at IS NOT NULL AND published_at IS NOT NULL AND (
     (approved_by_staff IS NOT NULL AND (approval_basis <> 'first_release_ai_checked' OR coalesce(btrim(approval_ref), '') <> ''))
  OR (approval_basis = 'owner_decision_batch' AND approved_by_staff IS NULL AND coalesce(btrim(approved_by_name), '') <> '' AND coalesce(btrim(approval_ref), '') <> ''))));

ALTER TABLE sd_delivery DROP CONSTRAINT IF EXISTS sd_delivery_published_by_an_approving_account;
ALTER TABLE sd_delivery ADD CONSTRAINT sd_delivery_published_by_an_approving_account CHECK (state <> 'published' OR (approved_at IS NOT NULL AND (
     (approved_by_staff IS NOT NULL AND (approval_basis <> 'first_release_ai_checked' OR coalesce(btrim(approval_ref), '') <> ''))
  OR (approval_basis = 'owner_decision_batch' AND approved_by_staff IS NULL AND coalesce(btrim(approved_by_name), '') <> '' AND coalesce(btrim(approval_ref), '') <> ''))));

ALTER TABLE sd_delivery_versions DROP CONSTRAINT IF EXISTS sd_dlv_published_by_an_approving_account;
ALTER TABLE sd_delivery_versions ADD CONSTRAINT sd_dlv_published_by_an_approving_account CHECK (state NOT IN ('published','withdrawn') OR (approved_at IS NOT NULL AND published_at IS NOT NULL AND (
     (approved_by_staff IS NOT NULL AND (approval_basis <> 'first_release_ai_checked' OR coalesce(btrim(approval_ref), '') <> ''))
  OR (approval_basis = 'owner_decision_batch' AND approved_by_staff IS NULL AND coalesce(btrim(approved_by_name), '') <> '' AND coalesce(btrim(approval_ref), '') <> ''))));
