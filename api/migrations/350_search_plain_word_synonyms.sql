-- Usability review of 1 Dec 2026 (docs/USABILITY-REVIEW-2026-12-01.md, fix 3): plain-word synonyms for the public search,
-- so that a visitor who types everyday words ("benefits", "fine", "rights") also finds the records written in the
-- databases' own terms ("welfare", "social security", "penalty", "sanction", "fundamental rights").
--
-- PROPOSED ONLY, like the seed of migration 194: a proposed row changes nothing in /v1/search until a person approves it
-- in the admin (Search synonyms; state 'approved' with name and date, constraint search_synonym_approved_by_a_person).
-- Each pair is written in the direction a visitor needs (the everyday word widens to the database term); nothing else
-- changes. No public wording: the terms are search keys, never shown as text. Idempotent (ON CONFLICT DO NOTHING on the
-- folded pair). Rollback: DELETE FROM search_synonyms WHERE proposed_by = 'migration 350' AND state = 'proposed'.

INSERT INTO search_synonyms (term, term_fold, expands_to, expands_fold, language, note, proposed_by) VALUES
  ('benefits', '', 'welfare', '', 'en', 'Everyday word for social benefits (usability review, persona 1)', 'migration 350'),
  ('benefits', '', 'social security', '', 'en', 'Everyday word for social benefits (usability review, persona 1)', 'migration 350'),
  ('benefits', '', 'social assistance', '', 'en', 'Everyday word for social benefits (usability review, persona 1)', 'migration 350'),
  ('benefit', '', 'welfare', '', 'en', 'Singular of "benefits"', 'migration 350'),
  ('fine', '', 'penalty', '', 'en', 'Everyday word for a monetary sanction (usability review, personas 2 and 5)', 'migration 350'),
  ('fine', '', 'sanction', '', 'en', 'Everyday word for a monetary sanction (usability review, personas 2 and 5)', 'migration 350'),
  ('fined', '', 'penalty', '', 'en', 'Everyday word for a monetary sanction', 'migration 350'),
  ('rights', '', 'fundamental rights', '', 'en', 'Everyday word (usability review, persona 1)', 'migration 350'),
  ('rights', '', 'remedy', '', 'en', 'A visitor looking for their rights also needs the remedy routes (AI Accountability & Remedy Database)', 'migration 350'),
  ('complain', '', 'complaint', '', 'en', 'Everyday verb for the noun used in the records', 'migration 350'),
  ('court case', '', 'litigation', '', 'en', 'Everyday words for litigation', 'migration 350'),
  ('lawsuit', '', 'litigation', '', 'en', 'Everyday word for litigation', 'migration 350'),
  ('chatbot', '', 'conversational agent', '', 'en', 'Everyday word', 'migration 350'),
  ('face recognition', '', 'facial recognition', '', 'en', 'Common variant', 'migration 350'),
  ('police', '', 'law enforcement', '', 'en', 'Everyday word for the sector name used in the records', 'migration 350'),
  ('job', '', 'employment', '', 'en', 'Everyday word for the sector name used in the records', 'migration 350'),
  ('hiring', '', 'recruitment', '', 'en', 'Common variant', 'migration 350')
ON CONFLICT DO NOTHING;
