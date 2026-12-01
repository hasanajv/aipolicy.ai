-- Methodology audit of 1 Dec 2026 (docs/METHODOLOGY-CODE-GAPS.md): catalogue texts and the search adapter. Texts and one
-- view only; no table, column or constraint changes. No AI.
--
--   D4  Research Publications is a database with its own page (/research-publications/) that is deliberately NOT listed in
--       the Databases index (ds_datasets.public stays false: IA decision of 1 Dec 2026 — it is shown through the AI Research
--       observatory's paper tracker). (a) Its citation, page and methodology addresses pointed to /observatories/; they
--       now point to its own page. (b) Its PUBLISHED records become searchable: the scaffold's search adapter admits a
--       dataset that is listed publicly OR is 'research-publications'. Nothing else changes for search: a record must be
--       published, and its dataset neither planned nor retired. (Compare and Trends count its published records through
--       the analysis engine's own loader; no change here.)
--   D3  The adapter's status test follows the trackers' rule: every catalogue status except 'planned' and 'retired' (today
--       only 'in_development'), so a later "live" status does not empty search.
--   D1  Governance Implementation: the catalogue's update_frequency said 'irregular' while its description (owner wording of
--       24 Nov 2026, migration 255) and its schedule say monthly. It becomes 'monthly'; the Target Registry now lets the
--       public label follow the schedule.
--   A2  The update_policy texts of the observatories' tracker record types said every candidate "is checked by a person".
--       The first release may be approved after an independent AI check (DECISIONS 1 Dec 2026, "Truthful verification
--       wording"); the sentence now states the actual basis. DRAFT wording, as before.
--
-- Rollback: UPDATE ds_datasets SET citation = replace(citation, '/research-publications/', '/observatories/'),
--   page_url = '/observatories/', methodology_url = '/observatories/methodology/' WHERE id = 'research-publications';
--   UPDATE ds_datasets SET update_frequency = 'irregular' WHERE id = 'governance-implementation'; re-run the view
--   definition of migration 338; the update_policy sentences are restored from migrations 290–319.

UPDATE ds_datasets SET citation = $t$aipolicy ({year}). Research Publications, {edition}. https://aipolicy.ai/research-publications/ (accessed {accessed}).$t$,
    page_url = '/research-publications/', methodology_url = '/research-publications/methodology/', updated_by = 'migration 365', updated_at = now()
  WHERE id = 'research-publications';

UPDATE ds_datasets SET update_frequency = 'monthly', updated_by = 'migration 365', updated_at = now()
  WHERE id = 'governance-implementation' AND update_frequency = 'irregular';

UPDATE ds_datasets SET update_policy = regexp_replace(update_policy,
      'every candidate is checked by a person( against its sources?)? before publication',
      'every candidate is checked against its source before publication (first release: an independent AI check or a person; monthly updates: approved by a person)'),
    updated_by = 'migration 365', updated_at = now()
  WHERE kind = 'observatory' AND update_policy ~ 'every candidate is checked by a person( against its sources?)? before publication';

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
  WHERE o.state = 'published' AND (d.public OR d.id = 'research-publications') AND d.status NOT IN ('planned', 'retired');
