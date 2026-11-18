-- Owner decision of 18 November 2026, evening (docs/architecture/DECISIONS.md, "Procurement decisions", item 1: the
-- observatory databases are listed on the website like the existing databases), applied to the AI Impact Assessment
-- Registry exactly as migration 110 did for the Enforcement & Litigation Tracker and the Procurement & Vendor Database.
-- Its draft wording (site/src/content/impact-assessments.json) is approved by that instruction. Records still appear only
-- after a person has checked and published them; nothing here publishes one.
--
--   * public = true: listed by GET /v1/datasets (status stays 'in_development'; rollback: status 'planned' and
--     public = false — the constraint ds_datasets_planned_not_public needs both — makes every public route answer 404).
--   * The internal "Planned (brief §4.5)…" description is replaced by the approved page texts, verbatim
--     (explorer.description as the description, common.devNote as the coverage; test/datasets.test.ts checks them).
--   * The name already is the pages' name ("AI Impact Assessment Registry"); the citation (migration 105) is unchanged.
-- Only a row still carrying the values of 042/105 is changed, so an edit made in the admin is never overwritten.

UPDATE ds_datasets SET public = true,
  description = CASE WHEN description IS NULL OR description LIKE 'Planned (brief%' THEN 'Impact assessments of AI and algorithmic systems, with their framework, completion, availability and contents, each with its source. In development.' ELSE description END,
  coverage = coalesce(coverage, 'The registry is in development. It lists only assessments that a person has checked against their sources and published. It is not a complete list.'),
  updated_by = 'migration 125', updated_at = now()
WHERE id = 'impact-assessments' AND status = 'in_development';
