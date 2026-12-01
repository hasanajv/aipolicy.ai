-- Site search covers the observatories' records once they are published and their datasets listed (usability hand-off,
-- 1 Dec 2026). Registers the record types of the Safety, Risk, Geopolitics, Socioeconomic and field-development trackers
-- with the shared adapter (obs_search_source, 066/281); its public filter (published record of a dataset listed publicly
-- and in development) is unchanged, so nothing is indexed before the owner lists a dataset.
-- The address of a search hit: an observatory record has no record page of its own. A Research Publications record opens
-- its database (/research-publications/?q=<id>, the database's own search for the id); a record of another observatory
-- dataset opens its observatory's trackers (page_url + '#trackers'). The databases keep page_url + 'record/?id=' as before.
-- No AI. Rollback: DELETE FROM search_sources WHERE doc_type IN (the ten
-- below) and re-run 281's view definition.
CREATE OR REPLACE VIEW obs_search_source AS
  SELECT o.dataset AS doc_type, o.id AS doc_id, o.dataset, o.title, NULL::text AS title_original, NULL::text AS title_en,
    '{}'::text[] AS aliases, aip_search_mention_names(o.record_type, o.id) AS related, ARRAY[o.id] AS ids,
    concat_ws(' ', o.summary, o.search_text) AS body, o.summary, o.country, array_remove(ARRAY[o.country], NULL) || coalesce(o.other_countries, '{}') AS countries,
    o.date_key AS date,
    CASE WHEN o.dataset = 'research-publications' THEN '/research-publications/?q=' || o.id
         WHEN d.page_url LIKE '/observatories/%' THEN d.page_url || '#trackers'
         ELSE coalesce(d.page_url, '/') || 'record/?id=' || o.id END AS url_path,
    o.card AS attrs
  FROM obs_records o JOIN ds_datasets d ON d.id = o.dataset
  WHERE o.state = 'published' AND d.public AND d.status = 'in_development';

SELECT aip_search_register('safety-commitments', 'obs_search_source', 'safety-commitments', 'observatories', 'obs_records', 112);
SELECT aip_search_register('safety-frameworks', 'obs_search_source', 'safety-frameworks', 'observatories', 'obs_records', 113);
SELECT aip_search_register('strategic-measures', 'obs_search_source', 'strategic-measures', 'observatories', 'obs_records', 114);
SELECT aip_search_register('ai-risk-register', 'obs_search_source', 'ai-risk-register', 'observatories', 'obs_records', 115);
SELECT aip_search_register('ai-security-incidents', 'obs_search_source', 'ai-security-incidents', 'observatories', 'obs_records', 116);
SELECT aip_search_register('ai-risk-assessments', 'obs_search_source', 'ai-risk-assessments', 'observatories', 'obs_records', 117);
SELECT aip_search_register('socioeconomic-evidence', 'obs_search_source', 'socioeconomic-evidence', 'observatories', 'obs_records', 118);
SELECT aip_search_register('socioeconomic-indicators', 'obs_search_source', 'socioeconomic-indicators', 'observatories', 'obs_records', 119);
SELECT aip_search_register('public-opinion-ai', 'obs_search_source', 'public-opinion-ai', 'observatories', 'obs_records', 120);
SELECT aip_search_register('observatory-developments', 'obs_search_source', 'observatory-developments', 'observatories', 'obs_records', 121);
