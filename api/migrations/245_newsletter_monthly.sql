-- aipolicy Monthly instead of the Weekly (owner, 24 Nov 2026; docs/architecture/DECISIONS.md "Monthly newsletter instead
-- of the Weekly"; docs/AIPOLICY-MONTHLY.md).
--
-- The newsletter becomes monthly. When a monthly update run (mu_runs) finishes, the worker drafts an edition for the
-- period since the previous monthly edition (or the calendar month) from what was actually PUBLISHED in each dataset and
-- the AI Policy News articles published in the period. Sending still needs the existing version-bound approval.
--
--   newsletter_editions.cadence      'weekly' for every edition that exists (the archive stays as published),
--                                    'monthly' for new editions (default)
--   newsletter_editions.mu_run_id    the monthly update run that triggered the automatic draft (NULL: made by hand)
--   newsletter_editions.request      + 'regenerate' (the owner asks for the automatic draft to be built again)
--   newsletter_auto_drafts           one row per finished run the newsletter has handled (idempotency; outcome shown
--                                    in the admin)
--   subscriptions.frequency          confirmed and pending subscribers carry over: 'weekly' becomes 'monthly'; the
--                                    default for new sign-ups is 'monthly'. Consent (status, confirmed_at, tokens,
--                                    source, topics) is untouched.
--   settings newsletter.schedule     monthly shape: draft after each monthly update; no weekday preparation
--   ds_datasets 'weekly'             the publication's name and frequency (the id stays 'weekly')
--
-- Idempotent. Rollback: DROP TABLE newsletter_auto_drafts; ALTER TABLE newsletter_editions DROP COLUMN mu_run_id,
-- DROP COLUMN cadence; restore the request CHECK of 022; UPDATE subscriptions SET frequency = 'weekly'.

ALTER TABLE newsletter_editions ADD COLUMN IF NOT EXISTS cadence text;
UPDATE newsletter_editions SET cadence = 'weekly' WHERE cadence IS NULL;
ALTER TABLE newsletter_editions ALTER COLUMN cadence SET DEFAULT 'monthly';
ALTER TABLE newsletter_editions ALTER COLUMN cadence SET NOT NULL;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'newsletter_editions_cadence_check') THEN
    ALTER TABLE newsletter_editions ADD CONSTRAINT newsletter_editions_cadence_check CHECK (cadence IN ('weekly','monthly'));
  END IF;
END $$;

ALTER TABLE newsletter_editions ADD COLUMN IF NOT EXISTS mu_run_id bigint REFERENCES mu_runs(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS newsletter_editions_mu_run_idx ON newsletter_editions (mu_run_id) WHERE mu_run_id IS NOT NULL;

ALTER TABLE newsletter_editions DROP CONSTRAINT IF EXISTS newsletter_editions_request_check;
ALTER TABLE newsletter_editions ADD CONSTRAINT newsletter_editions_request_check CHECK (request IN ('prepare','select','section','regenerate'));

CREATE TABLE IF NOT EXISTS newsletter_auto_drafts (
  run_id      bigint PRIMARY KEY REFERENCES mu_runs(id) ON DELETE CASCADE,
  edition_id  uuid REFERENCES newsletter_editions(id) ON DELETE SET NULL,
  outcome     text NOT NULL CHECK (outcome IN ('drafted','updated','skipped','failed')),
  note        text,
  at          timestamptz NOT NULL DEFAULT now()
);

UPDATE subscriptions SET frequency = 'monthly' WHERE frequency = 'weekly';
ALTER TABLE subscriptions ALTER COLUMN frequency SET DEFAULT 'monthly';

-- The stored schedule keeps the send time, length, language and notice choice; the weekday preparation is replaced.
UPDATE settings SET value = jsonb_build_object(
    'cadence', 'monthly', 'afterMonthlyUpdate', true, 'monthDay', NULL,
    'prepareAt', coalesce(value->>'prepareAt', '05:00'), 'sendAt', coalesce(value->>'sendAt', '08:00'),
    'targetPages', coalesce((value->>'targetPages')::int, 4), 'language', coalesce(value->>'language', 'en'),
    'notify', coalesce((value->>'notify')::boolean, true)),
  updated_by = 'migration 245', updated_at = now()
  WHERE key = 'newsletter.schedule' AND coalesce(value->>'cadence', '') <> 'monthly';

UPDATE ds_datasets SET name = 'aipolicy Monthly', short_name = 'Monthly', update_frequency = 'monthly' WHERE id = 'weekly';
