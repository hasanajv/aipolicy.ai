-- Backups and move ledgers of data migrations live in their own schema, `archive`, not in `public` (technical backbone
-- review of 1 Dec 2026, §3 rule 3 and §9; docs/architecture/MIGRATIONS.md). Nothing is copied, changed or deleted: the two
-- backup tables of migration 355 are MOVED (ALTER TABLE … SET SCHEMA keeps every row, column and the table's identity).
-- The runtime role is granted nothing in `archive` (db-roles.ts grants the public schema only), and Supabase's automatic
-- web API never exposes it. From now on a data migration writes its backups as archive.<table>_backup_<NNN>.
--
-- Rollback: ALTER TABLE archive.ogm_measures_backup_355 SET SCHEMA public; ALTER TABLE archive.obs_records_backup_355 SET SCHEMA public;
-- and re-run the CREATE FUNCTION ogm_investments_only of migration 355.
CREATE SCHEMA IF NOT EXISTS archive;
COMMENT ON SCHEMA archive IS 'Backups and move ledgers of data migrations (never deleted; read by engineers only).';

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['ogm_measures_backup_355', 'obs_records_backup_355'] LOOP
    IF to_regclass('public.' || t) IS NOT NULL AND to_regclass('archive.' || t) IS NULL THEN
      EXECUTE format('ALTER TABLE public.%I SET SCHEMA archive', t);
    END IF;
  END LOOP;
END $$;

-- The guard of migration 355 reads the moved backup: point it at archive.ogm_measures_backup_355 (same rule, same name).
CREATE OR REPLACE FUNCTION ogm_investments_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- read the row as it stands at commit (the scaffold inserts the id first and fills the columns in the same transaction)
  IF EXISTS (SELECT 1 FROM ogm_measures m WHERE m.id = NEW.id AND m.track IS DISTINCT FROM 'investment') AND NOT EXISTS (SELECT 1 FROM archive.ogm_measures_backup_355 b WHERE b.id = NEW.id) THEN
    RAISE EXCEPTION 'Thresholds and export controls are governance instruments: they live in the Global AI Law & Standards Database (migration 355). Strategic Measures holds public AI investments only. (ogm_investments_only)'
      USING ERRCODE = '23514', CONSTRAINT = 'ogm_investments_only';
  END IF;
  RETURN NULL;
END $$;
