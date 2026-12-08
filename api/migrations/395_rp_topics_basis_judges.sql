-- Research Publications: a topic basis for topics set by the independent judges (owner decision 17 of 8 Dec 2026,
-- docs/prompts/OWNER-DECISIONS-2026-12-08.md: "no human review queue"; every held or candidate record gets a final
-- publish/reject decision from independent judges). Found while applying the judges' decisions on the observatories
-- (scripts/adjudication-apply-observatories-2026-12-08.mts): the judges corrected the topics of 63 publications, and the
-- three bases allowed so far ('source_category', 'keyword_rule', 'person') would each be untrue for them (the judges are
-- not a person, and their topics are not the keyword rule's), while rp_topics_with_basis requires a basis for any topic.
--
-- Adds the basis 'independent_judges'. Nothing else changes: a record's topics still need a basis, the keyword-rule
-- reclassification (jobs/observatories-backfill.ts) leaves such topics as they are, as it does a person's, and the public
-- label of the record stays "not yet reviewed by a person" (approval basis owner_decision).
--
-- Rollback: migrations/down/395_rp_topics_basis_judges.down.sql (refused while a record carries the new basis; nothing is
-- deleted).
DO $$
DECLARE c record;
BEGIN
  FOR c IN SELECT con.conname FROM pg_constraint con JOIN pg_class rel ON rel.oid = con.conrelid
    WHERE rel.relname = 'rp_publications' AND con.contype = 'c' AND pg_get_constraintdef(con.oid) ILIKE '%topics_basis%' AND pg_get_constraintdef(con.oid) ILIKE '%keyword_rule%'
  LOOP
    EXECUTE format('ALTER TABLE rp_publications DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;
ALTER TABLE rp_publications ADD CONSTRAINT rp_topics_basis_known CHECK (topics_basis IN ('source_category', 'keyword_rule', 'person', 'independent_judges'));
