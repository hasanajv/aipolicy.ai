-- Reverses 387: removes the EU-2 rules version only while no search coverage row uses it.
DELETE FROM ppr_search_rules r WHERE r.version = 'EU-2' AND NOT EXISTS (SELECT 1 FROM ppr_search_coverage c WHERE c.rules_version = 'EU-2');
