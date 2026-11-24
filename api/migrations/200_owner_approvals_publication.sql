-- Owner approval pack of 24 November 2026 (reports/OWNER-APPROVALS-2026-11-24.md; owner: "All recommended", recorded in
-- docs/architecture/DECISIONS.md, "24 November 2026"), item A5.1 "Extra public fields, built and hidden": approved.
--
-- The publication switches of the configuration centre (api/src/modules/config/registry.ts) are turned on:
--   publication.public_verification_dimensions   M1.10  Law & Standards record pages and Incident Map case pages
--   publication.legal_status_brief_public        M2.5   Law & Standards records (65 ambiguous records stay "awaiting
--                                                       review" until an editor maps them: no value is shown for them)
--   publication.incident_brief_fields_public     M2.2   Incident Map case pages and the CSV/Excel downloads
--   publication.register_provenance_public       M2.10  Algorithm Register entries (basis of each coded field)
-- Their defaults in registry.ts are true from today as well, so "back to default" keeps them on. The value is written
-- here (not by editing a database by hand) so that the configuration history shows who turned each switch on and why;
-- a Super Administrator can still turn any of them off in Settings → Configuration. A value a person stored after this
-- migration is never overwritten (the migration runs once). Labels: site/src/content/drafts/public-fields.json
-- (approved: true). Nothing here publishes a record: the fields appear only on records that are already public.

DO $$
DECLARE k text; prev jsonb;
BEGIN
  FOREACH k IN ARRAY ARRAY['publication.public_verification_dimensions', 'publication.legal_status_brief_public',
                           'publication.incident_brief_fields_public', 'publication.register_provenance_public'] LOOP
    SELECT value INTO prev FROM cfg_values WHERE key = k;
    IF prev IS NULL OR prev <> 'true'::jsonb THEN
      INSERT INTO cfg_values (key, value, updated_by_id, updated_by, updated_at) VALUES (k, 'true'::jsonb, NULL, 'migration 200', now())
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by_id = NULL, updated_by = EXCLUDED.updated_by, updated_at = now();
      INSERT INTO cfg_history (kind, key, action, previous, next, actor_id, actor_name, reason)
        VALUES ('setting', k, 'set', coalesce(prev, 'false'::jsonb), 'true'::jsonb, NULL, 'migration 200',
          'Owner approval of 24 November 2026 (approval pack item A5.1, "All recommended")');
    END IF;
  END LOOP;
END $$;
