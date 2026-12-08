-- 387: Public procurement search rules EU-2 (P2.C.6, 8 Dec 2026). The translation check of the EU-1 keyword lists found
-- every translation correct; EU-2 adds the inflected, plural and spelling forms that notices use. A rules version is never
-- edited: EU-2 replaces EU-1 with the reason (docs/PROCUREMENT.md §3; site/src/content/public-procurement.json).
-- Rollback: migrations/down/387_procurement_rules_eu2.down.sql.
INSERT INTO ppr_search_rules (version, jurisdiction, written_on, replaces, change_reason, document) VALUES
  ('EU-2', 'EU', '2026-12-08', 'EU-1', 'Translation check of the EU-1 keyword lists before the first EU search (P2.C.6, 8 Dec 2026): every translation is correct; the inflected forms that notices commonly use, plural forms, Romanian spellings with cedilla and without diacritics, and a few common variants were added, because a search for the dictionary form alone misses them. No search had been run under EU-1.',
   'docs/PROCUREMENT.md §3 (EU-2); site/src/content/public-procurement.json methodology.searchRules[EU-2]')
ON CONFLICT (version) DO NOTHING;
