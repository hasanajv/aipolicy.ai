-- aipolicy 2.0, Phase 3 — naming (owner, 30 Nov 2026, DECISIONS.md "aipolicy 2.0: hosting, AI provider, naming"):
-- "Observatory" is reserved for the six intelligence observatories of the Observatories arm (migration 290). The three
-- databases of Pillar 1 that carried the word are renamed "… Database" in the dataset registry, exactly as the website
-- names them (site/src/content/{evaluations,accountability,governance-implementation}.json common.name):
--   evaluations                 AI System Evaluation & Audit Observatory   → AI System Evaluation & Audit Database
--   accountability              AI Accountability & Remedy Observatory     → AI Accountability & Remedy Database
--   governance-implementation   AI Governance Implementation Observatory   → AI Governance Implementation Database
-- The name and the citation template change; addresses, ids, kind and every other text stay. Each change is recorded in
-- ds_text_changes (the workspace's text history, migration 262) with the owner's decision as its note. Only rows that
-- still carry the old name are changed (idempotent).
--
-- Rollback (reversible): the same UPDATE with the two names swapped, e.g.
--   UPDATE ds_datasets SET name = replace(name, ' Database', ' Observatory'), citation = replace(citation, '<new name>', '<old name>')
--    WHERE id IN ('evaluations','accountability','governance-implementation');
-- (ds_text_changes keeps both values of every field.)
DO $$
DECLARE r record; old_name text; new_name text; old_cit text;
BEGIN
  FOR r IN SELECT * FROM (VALUES
      ('evaluations', 'AI System Evaluation & Audit Observatory', 'AI System Evaluation & Audit Database'),
      ('accountability', 'AI Accountability & Remedy Observatory', 'AI Accountability & Remedy Database'),
      ('governance-implementation', 'AI Governance Implementation Observatory', 'AI Governance Implementation Database')) AS v(id, old_name, new_name) LOOP
    SELECT d.name, d.citation INTO old_name, old_cit FROM ds_datasets d WHERE d.id = r.id;
    IF old_name IS DISTINCT FROM r.old_name THEN CONTINUE; END IF;
    UPDATE ds_datasets SET name = r.new_name, citation = replace(citation, r.old_name, r.new_name), updated_by = 'migration 293', updated_at = now() WHERE id = r.id;
    IF to_regclass('ds_text_changes') IS NOT NULL AND old_cit IS DISTINCT FROM replace(old_cit, r.old_name, r.new_name) THEN
      INSERT INTO ds_text_changes (dataset, field, before, after, changelog_note, changed_by)
        VALUES (r.id, 'citation', to_jsonb(old_cit), to_jsonb(replace(old_cit, r.old_name, r.new_name)),
                'Owner decision of 30 Nov 2026: "Observatory" is reserved for the six observatories; this database is renamed "… Database" (migration 293).', 'migration 293');
    END IF;
  END LOOP;
END $$;
