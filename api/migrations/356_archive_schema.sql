-- Backups and move ledgers of data migrations live in their own schema, `archive`, not in `public` (technical backbone
-- review of 1 Dec 2026, §3 rule 3 and §9; docs/architecture/MIGRATIONS.md). Nothing is copied, changed or deleted: the two
-- backup tables of migration 355 are MOVED (ALTER TABLE … SET SCHEMA keeps every row, column and the table's identity).
-- The runtime role is granted nothing in `archive` (db-roles.ts grants the public schema only), and Supabase's automatic
-- web API never exposes it. From now on a data migration writes its backups as archive.<table>_backup_<NNN>.
--
-- Rollback: ALTER TABLE archive.ogm_measures_backup_355 SET SCHEMA public; ALTER TABLE archive.obs_records_backup_355 SET SCHEMA public;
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
