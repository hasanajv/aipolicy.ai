-- Phase 1 of the Monday prompt (owner, 7 Dec 2026; docs/PHASE1-PLAN.md): the platform is regrouped into 8 databases in 4
-- groups and 4 observatories. Presentation layer only: this migration changes LABELS of the dataset registry, nothing else.
-- Ids, kinds, addresses, tables and records stay as they are; no table is merged, nothing is deleted. The grouping itself
-- lives in code (api/src/modules/datasets/grouping.ts). Only datasets that map one to one onto a new database or
-- observatory are renamed; the parts of a merged database or observatory keep their own names (they label its sections).
--
--   law-and-standards            Global AI Law & Standards Database                  → AI Law & Standards Database
--   evaluations                  AI System Evaluation & Audit Database               → AI Evaluation & Audit Database
--   accountability               AI Accountability & Remedy Database                 → AI Remedy Database (short: Remedy)
--   frontier-ai-observatory      Frontier AI & Model Intelligence Observatory        → Frontier AI & Commitments Observatory
--   ai-geopolitics-observatory   AI Geopolitics & Strategic Intelligence Observatory → AI Policy Pipeline Observatory
--   ai-socioeconomic-observatory AI Socioeconomic Impact Observatory                 → AI & Society Observatory
--
-- The name, the short name and the citation template change. Each citation change is recorded in ds_text_changes
-- (migration 262) with the owner's decision as its note. Only rows that still carry the old name are changed (idempotent).
--
-- Rollback (reversible): the same loop with old and new swapped, e.g.
--   UPDATE ds_datasets SET name = '<old name>', short_name = '<old short>', citation = replace(citation, '<new name>', '<old name>') WHERE id = '<id>';
-- (ds_text_changes keeps both values of every citation.)
DO $$
DECLARE r record; cur_name text; old_cit text;
BEGIN
  FOR r IN SELECT * FROM (VALUES
      ('law-and-standards', 'Global AI Law & Standards Database', 'AI Law & Standards Database', 'AI Law & Standards', 'AI Law & Standards'),
      ('evaluations', 'AI System Evaluation & Audit Database', 'AI Evaluation & Audit Database', 'Evaluations', 'Evaluations'),
      ('accountability', 'AI Accountability & Remedy Database', 'AI Remedy Database', 'Accountability', 'Remedy'),
      ('frontier-ai-observatory', 'Frontier AI & Model Intelligence Observatory', 'Frontier AI & Commitments Observatory', 'Frontier AI & Models', 'Frontier AI & Commitments'),
      ('ai-geopolitics-observatory', 'AI Geopolitics & Strategic Intelligence Observatory', 'AI Policy Pipeline Observatory', 'AI Geopolitics & Strategy', 'AI Policy Pipeline'),
      ('ai-socioeconomic-observatory', 'AI Socioeconomic Impact Observatory', 'AI & Society Observatory', 'AI Socioeconomic Impact', 'AI & Society')
    ) AS v(id, old_name, new_name, old_short, new_short) LOOP
    SELECT d.name, d.citation INTO cur_name, old_cit FROM ds_datasets d WHERE d.id = r.id;
    IF cur_name IS DISTINCT FROM r.old_name THEN CONTINUE; END IF;
    UPDATE ds_datasets SET name = r.new_name,
           short_name = CASE WHEN short_name IS NOT DISTINCT FROM r.old_short THEN r.new_short ELSE short_name END,
           citation = replace(citation, r.old_name, r.new_name), updated_by = 'migration 375', updated_at = now()
     WHERE id = r.id;
    IF to_regclass('ds_text_changes') IS NOT NULL AND old_cit IS DISTINCT FROM replace(old_cit, r.old_name, r.new_name) THEN
      INSERT INTO ds_text_changes (dataset, field, before, after, changelog_note, changed_by)
        VALUES (r.id, 'citation', to_jsonb(old_cit), to_jsonb(replace(old_cit, r.old_name, r.new_name)),
                'Owner decision of 7 Dec 2026 (Phase 1): regrouped into 8 databases and 4 observatories; renamed (migration 375).', 'migration 375');
    END IF;
  END LOOP;
END $$;
