-- Reverses 395: the topic basis 'independent_judges' is no longer allowed. Refused (the constraint fails) while a record
-- carries it; such records are not changed or deleted by this file.
ALTER TABLE rp_publications DROP CONSTRAINT IF EXISTS rp_topics_basis_known;
ALTER TABLE rp_publications ADD CONSTRAINT rp_publications_topics_basis_check CHECK (topics_basis IN ('source_category', 'keyword_rule', 'person'));
