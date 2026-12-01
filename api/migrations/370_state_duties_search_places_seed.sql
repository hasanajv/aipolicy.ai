-- Duties on the state (S3): the seed of the declared search places — the LOADER ONLY (a data migration is its own file:
-- docs/architecture/MIGRATIONS.md rule 3). The places themselves are content: a hand-checked file,
-- api/data/state-duties/release-1/search-places.json, written with the first release (design §3.3, §3.9: one official place per
-- unit plus the Commission's pages). It is read at data-release time by the release step `state-duties-search-places`
-- (api/src/jobs/state-duties-seed.ts), not typed into SQL, so the schema can land before the content.
--
-- sd_search_places_seed(places jsonb, by text) → jsonb report. Idempotent:
--   * a place that does not exist is added;
--   * a place that exists keeps its id; its name, address, kind, language, terms, required flag and note are brought up
--     to date from the file;
--   * NO place is ever deleted and none is retired here: a place missing from the file is left as it is and listed in
--     the report (`not_in_file`); retiring a place (active = false) is a person's decision in the admin.
-- Each entry: { id, jurisdiction, unit_code, body, name, url, kind, language?, search_terms?: [], required?: true,
--               duty_ids?: [], src_source_id?, note? }. `unit_code` is 'self', a member's code, or 'each …' (every member unit).
-- Rollback: nothing to undo (rows may stay; set active = false to stop a place being searched).
CREATE OR REPLACE FUNCTION sd_search_places_seed(p_places jsonb, p_by text DEFAULT 'seed') RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE e jsonb; added integer := 0; updated integer := 0; n integer; missing text[];
BEGIN
  IF jsonb_typeof(p_places) <> 'array' THEN RAISE EXCEPTION 'sd_search_places_seed: the seed is a JSON array of places' USING ERRCODE = 'check_violation'; END IF;
  FOR e IN SELECT x FROM jsonb_array_elements(p_places) x LOOP
    IF EXISTS (SELECT 1 FROM sd_search_places WHERE id = e->>'id') THEN
      UPDATE sd_search_places p SET body = e->>'body', name = e->>'name', url = e->>'url', kind = e->>'kind', language = e->>'language',
          duty_ids = CASE WHEN jsonb_typeof(e->'duty_ids') = 'array' THEN (SELECT array_agg(t) FROM jsonb_array_elements_text(e->'duty_ids') t) END,
          search_terms = coalesce((SELECT array_agg(t) FROM jsonb_array_elements_text(coalesce(e->'search_terms', '[]'::jsonb)) t), '{}'),
          required = coalesce((e->>'required')::boolean, true), src_source_id = e->>'src_source_id', note = e->>'note', updated_at = now()
        WHERE p.id = e->>'id' AND (p.body, p.name, p.url, p.kind, p.language, p.duty_ids, p.search_terms, p.required, p.src_source_id, p.note)
          IS DISTINCT FROM (e->>'body', e->>'name', e->>'url', e->>'kind', e->>'language',
            CASE WHEN jsonb_typeof(e->'duty_ids') = 'array' THEN (SELECT array_agg(t) FROM jsonb_array_elements_text(e->'duty_ids') t) END,
            coalesce((SELECT array_agg(t) FROM jsonb_array_elements_text(coalesce(e->'search_terms', '[]'::jsonb)) t), '{}'::text[]),
            coalesce((e->>'required')::boolean, true), e->>'src_source_id', e->>'note');
      GET DIAGNOSTICS n = ROW_COUNT; updated := updated + n;
    ELSE
      INSERT INTO sd_search_places (id, jurisdiction, unit_code, duty_ids, body, name, url, kind, language, search_terms, required, src_source_id, note)
        VALUES (e->>'id', e->>'jurisdiction', e->>'unit_code', CASE WHEN jsonb_typeof(e->'duty_ids') = 'array' THEN (SELECT array_agg(t) FROM jsonb_array_elements_text(e->'duty_ids') t) END,
          e->>'body', e->>'name', e->>'url', e->>'kind', e->>'language',
          coalesce((SELECT array_agg(t) FROM jsonb_array_elements_text(coalesce(e->'search_terms', '[]'::jsonb)) t), '{}'),
          coalesce((e->>'required')::boolean, true), e->>'src_source_id', coalesce(e->>'note', NULL));
      added := added + 1;
    END IF;
  END LOOP;
  SELECT coalesce(array_agg(p.id ORDER BY p.id), '{}') INTO missing FROM sd_search_places p WHERE NOT EXISTS (SELECT 1 FROM jsonb_array_elements(p_places) x WHERE x->>'id' = p.id);
  RETURN jsonb_build_object('places_in_file', jsonb_array_length(p_places), 'added', added, 'updated', updated, 'not_in_file', to_jsonb(missing), 'by', p_by);
END $$;
