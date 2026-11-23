-- Owner decision of 18 November 2026, evening (docs/architecture/DECISIONS.md, "Procurement decisions", item 1: the
-- observatory databases are listed on the website like the existing databases), applied to the AI Accountability & Remedy
-- Observatory exactly as migration 136 did for the Standards Implementation Tracker (130 for the AI System Evaluation &
-- Audit Observatory, 125 for the AI Impact Assessment Registry, 110 for the Enforcement & Litigation Tracker and the
-- Procurement & Vendor Database). Its draft wording (site/src/content/accountability.json) is approved by that
-- instruction. Records still appear only after a person has checked and published them; nothing here publishes one.
--
--   * public = true: listed by GET /v1/datasets (status stays 'in_development'; rollback: status 'planned' and
--     public = false — the constraint ds_datasets_planned_not_public needs both — makes every public route answer 404).
--   * The internal "Planned (brief §4.9)…" description is replaced by the approved page texts, verbatim
--     (explorer.description as the description, common.devNote as the coverage; test/datasets.test.ts checks them).
--   * The name already is the pages' name ("AI Accountability & Remedy Observatory"); the citation (migration 140) is
--     unchanged.
-- Only a row still carrying the values of 042/140 is changed, so an edit made in the admin is never overwritten.

UPDATE ds_datasets SET public = true,
  description = CASE WHEN description IS NULL OR description LIKE 'Planned (brief%' THEN 'Rights to explanation and human review, complaint routes to data protection authorities, ombuds and equality bodies, appeals, judicial remedies and transparency obligations, each with its legal basis and its practical availability as the sources state them. In development.' ELSE description END,
  coverage = coalesce(coverage, 'The observatory is in development. It lists only records that a person has checked against their sources and published. It is not a complete list.'),
  updated_by = 'migration 141', updated_at = now()
WHERE id = 'accountability' AND status = 'in_development';
