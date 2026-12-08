-- 390: Source registry, Public AI Procurement Database: AusTender (Australian Government, Department of Finance), a new
-- official portal searched in research round 2 (8 Dec 2026; api/data/research-2026-12/procurement/deep-r2-procurement.md and
-- SEARCH-RULES-round2.md). Read in the research run (manual, off), like the other procurement portals registered by 380.
-- Rollback: migrations/down/390_procurement_source_austender.down.sql.
INSERT INTO src_sources (id, name, country, jurisdiction, category, official, authority_tier, authority_basis, website, api_url, languages, datasets, connector, connector_config,
    collection, access, access_note, priority, enabled, trusted, notes, origin, managed_in_registry, added_by)
VALUES
  ('au-austender-ai-procurement', 'AusTender: AI contract notices (Australian Government)', 'AU', 'AU', 'procurement_portal', true, 1, 'category:procurement_portal', 'https://www.tenders.gov.au', 'https://api.tenders.gov.au/ocds/findByDates/contractPublished/',
    ARRAY['en'], ARRAY['public-procurement'], 'search_api', '{"method":"research_run","search_rules":"api/data/research-2026-12/procurement/SEARCH-RULES-round2.md","period_from":"2026-03-01"}', 'manual', 'public',
    'Research run: the official OCDS API (findByDates/contractPublished per day, then findById); the contract description is tested with the batch-2 English terms plus the whole words AI, LLM, NLP. Notice pages at www.tenders.gov.au answer HTTP 403 to scripts. Open approaches to market are not in the API routes used.', 3, false, true,
    'Deep research round 2 (8 Dec 2026). Complete back to 1 Mar 2026 for contract notices.', 'registry', true, 'Deep research round 2, procurement import')
ON CONFLICT (id) DO NOTHING;
