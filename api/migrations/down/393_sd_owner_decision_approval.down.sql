-- Reverses 393: restores the approval constraints of migration 369 (a published sd_ row names an approving account).
-- Fails while a row published by an owner decision exists (unpublish it with a reason first; nothing is deleted).
ALTER TABLE sd_duties DROP CONSTRAINT IF EXISTS sd_duties_published_by_an_approving_account;
ALTER TABLE sd_duties ADD CONSTRAINT sd_duties_published_by_an_approving_account CHECK (state <> 'published' OR (approved_by_staff IS NOT NULL AND approved_at IS NOT NULL
    AND (approval_basis <> 'first_release_ai_checked' OR coalesce(btrim(approval_ref), '') <> '')));
ALTER TABLE sd_duty_versions DROP CONSTRAINT IF EXISTS sd_dv_published_by_an_approving_account;
ALTER TABLE sd_duty_versions ADD CONSTRAINT sd_dv_published_by_an_approving_account CHECK (state NOT IN ('published','withdrawn') OR (approved_by_staff IS NOT NULL AND approved_at IS NOT NULL AND published_at IS NOT NULL
    AND (approval_basis <> 'first_release_ai_checked' OR coalesce(btrim(approval_ref), '') <> '')));
ALTER TABLE sd_delivery DROP CONSTRAINT IF EXISTS sd_delivery_published_by_an_approving_account;
ALTER TABLE sd_delivery ADD CONSTRAINT sd_delivery_published_by_an_approving_account CHECK (state <> 'published' OR (approved_by_staff IS NOT NULL AND approved_at IS NOT NULL
    AND (approval_basis <> 'first_release_ai_checked' OR coalesce(btrim(approval_ref), '') <> '')));
ALTER TABLE sd_delivery_versions DROP CONSTRAINT IF EXISTS sd_dlv_published_by_an_approving_account;
ALTER TABLE sd_delivery_versions ADD CONSTRAINT sd_dlv_published_by_an_approving_account CHECK (state NOT IN ('published','withdrawn') OR (approved_by_staff IS NOT NULL AND approved_at IS NOT NULL AND published_at IS NOT NULL
    AND (approval_basis <> 'first_release_ai_checked' OR coalesce(btrim(approval_ref), '') <> '')));
