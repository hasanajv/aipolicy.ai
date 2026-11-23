-- M3.21: AI Accountability & Remedy Observatory (brief §4.9; data-architecture.md §10.2 row 9; docs/ACCOUNTABILITY-REMEDY.md).
--
-- The sixth observatory on the shared scaffold (066). Common columns live in obs_records (record_type 'acc_mechanisms');
-- this table holds the columns of one MECHANISM: a right to explanation, a right to human review, a right to contest or
-- object, information and access rights, transparency obligations, a complaint route to a data protection authority, an
-- ombuds or an equality body, an administrative appeal, a judicial remedy, compensation, public reporting — in one country
-- or jurisdiction, with the institution that handles it. Laws, official pages and annual reports are sources
-- (obs_sources → doc_documents); institutions are entity mentions (ent_mentions).
--
-- THE RULES, enforced here as well as in code and on every screen:
--   * A mechanism that exists in law is not evidence that it is available or effective in practice. The legal basis and
--     the practical availability are SEPARATE fields, each with its OWN source; the source of the practical availability
--     is never the legal text itself (acc_legal_basis_has_its_source, acc_practice_separate_from_law).
--   * Eligibility, procedure, time limits, costs, human review, appeal, remedies (outcomes), languages and accessibility
--     are recorded only as a source states them — the text as published, with its source — or "not stated"; never
--     inferred (acc_stated_never_inferred). Codes for remedy types and languages only for a stated item
--     (acc_codes_only_when_stated).
--   * Evidence of use (case numbers, decisions, complaints received) only with its source AND the period it covers
--     (acc_use_with_source_and_period); "observed in use" needs that evidence (acc_practice_separate_from_law).
--   * The institution only as a source names it (acc_institution_has_its_source); a documented procedure needs the address
--     of the official page that documents it (acc_guidance_with_address).
--   * Never legal advice: our own title and summary never address the reader, never say what a person is entitled to or
--     should do (trigger acc_never_advises on the dataset's own obs_records rows). The public pages carry a standing note
--     that points to the official body.
-- Links to Law & Standards records (legal basis: HAS_LEGAL_BASIS), Enforcement records and Incident Map cases (RELATES_TO)
-- are PROPOSED (two signals), confirmed by a person (obs_links_confirmed_by_a_person, migration 075).

CREATE TABLE IF NOT EXISTS acc_mechanisms (
  id                        text PRIMARY KEY REFERENCES obs_records(id) ON DELETE CASCADE,
  mechanism_type            text CHECK (mechanism_type IN ('right_to_explanation','human_review','contest_or_object','information_notice','access_to_information','transparency_obligation',
                                                           'administrative_complaint','administrative_appeal','judicial_remedy','ombuds_complaint','equality_body_complaint','compensation',
                                                           'public_reporting','opt_out','other','not_stated')),
  type_basis                text CHECK (type_basis IN ('stated_by_source','keyword_rule','page_title','person')),
  other_types               text[] NOT NULL DEFAULT '{}',
  -- the institution that handles it (as a source names it), or only the kind of body a law designates
  institution_status        text NOT NULL DEFAULT 'not_stated' CHECK (institution_status IN ('named','kind_only','not_stated')),
  institution_name          text,
  institution_entity_id     text REFERENCES ent_entities(id) ON DELETE SET NULL,
  institution_kind          text CHECK (institution_kind IN ('data_protection_authority','ombuds','equality_body','human_rights_institution','ai_or_market_surveillance_authority',
                                                              'sector_regulator','court_or_tribunal','deploying_organisation','other_public_body','not_named')),
  institution_source        text,
  -- 1. the legal basis (formal right): as a source states it
  legal_basis_status        text NOT NULL DEFAULT 'not_checked' CHECK (legal_basis_status IN ('quoted','named','none_stated','not_checked')),
  legal_basis_instrument    text,          -- the law or instrument, as the source names it
  legal_basis_provision     text,          -- article, section, paragraph
  legal_basis_text          text,          -- the provision quoted from the official text
  legal_basis_source        text,          -- the official text (or the source that names it)
  formal_status             text NOT NULL DEFAULT 'not_stated' CHECK (formal_status IN ('in_force','adopted_not_yet_applicable','proposed','repealed','not_stated')),
  formal_status_source      text,
  -- 2. practical availability (documented procedure, observed in use): its OWN source, never the legal text
  practical_status          text NOT NULL DEFAULT 'not_assessed' CHECK (practical_status IN ('documented_procedure','observed_in_use','reported_unavailable','not_assessed')),
  practical_text            text,          -- what that source states, quoted
  practical_source          text,
  practical_checked_on      text,          -- YYYY-MM-DD: when a person (or the address check) last saw it
  guidance_url              text,          -- the official page or guidance that documents the procedure
  guidance_language         text,
  -- scope
  sector_scope              text NOT NULL DEFAULT 'not_stated' CHECK (sector_scope IN ('all_sectors','specific_sectors','not_stated')),
  sectors                   text[] NOT NULL DEFAULT '{}',
  sector_source             text,
  -- contents, as the source states them, or not stated
  eligibility_status        text CHECK (eligibility_status IN ('stated','not_stated')),    eligibility_text    text, eligibility_source    text,
  procedure_status          text CHECK (procedure_status IN ('stated','not_stated')),      procedure_text      text, procedure_source      text,
  time_limits_status        text CHECK (time_limits_status IN ('stated','not_stated')),    time_limits_text    text, time_limits_source    text,
  costs_status              text CHECK (costs_status IN ('stated','not_stated')),          costs_text          text, costs_source          text,
  human_review_status       text CHECK (human_review_status IN ('stated','not_stated')),   human_review_text   text, human_review_source   text,
  appeal_status             text CHECK (appeal_status IN ('stated','not_stated')),         appeal_text         text, appeal_source         text,
  remedies_status           text CHECK (remedies_status IN ('stated','not_stated')),       remedies_text       text, remedies_source       text,
  languages_status          text CHECK (languages_status IN ('stated','not_stated')),      languages_text      text, languages_source      text,
  accessibility_status      text CHECK (accessibility_status IN ('stated','not_stated')),  accessibility_text  text, accessibility_source  text,
  remedy_types              text[] NOT NULL DEFAULT '{}',
  language_codes            text[] NOT NULL DEFAULT '{}',
  -- 3. evidence of use (observed implementation): only with its source and its period
  use_status                text NOT NULL DEFAULT 'not_stated' CHECK (use_status IN ('stated','not_stated')),
  use_text                  text,          -- quoted, e.g. "In 2025 we received … complaints"
  use_count                 numeric CHECK (use_count IS NULL OR use_count >= 0),
  use_unit                  text,          -- what is counted, as the source says (complaints received, decisions, requests)
  use_period_from           text,          -- YYYY, YYYY-MM or YYYY-MM-DD
  use_period_to             text,
  use_source                text,
  status_as_of              text,
  selection_basis           text,          -- internal: which rule created a candidate

  CONSTRAINT acc_institution_has_its_source CHECK (
        (institution_status = 'named' AND institution_name IS NOT NULL AND institution_source IS NOT NULL)
     OR (institution_status = 'kind_only' AND institution_name IS NULL AND institution_kind IS NOT NULL AND institution_kind <> 'not_named')
     OR (institution_status = 'not_stated' AND institution_name IS NULL AND institution_entity_id IS NULL)),
  -- the formal right: quoted (instrument, provision, text, source), named by a source (instrument and source), none stated
  -- by a source (source), or not yet checked (no text)
  CONSTRAINT acc_legal_basis_has_its_source CHECK (
        (legal_basis_status = 'quoted' AND legal_basis_instrument IS NOT NULL AND legal_basis_provision IS NOT NULL AND legal_basis_text IS NOT NULL AND legal_basis_source IS NOT NULL)
     OR (legal_basis_status = 'named' AND legal_basis_instrument IS NOT NULL AND legal_basis_text IS NULL AND legal_basis_source IS NOT NULL)
     OR (legal_basis_status = 'none_stated' AND legal_basis_instrument IS NULL AND legal_basis_provision IS NULL AND legal_basis_text IS NULL AND legal_basis_source IS NOT NULL)
     OR (legal_basis_status = 'not_checked' AND legal_basis_text IS NULL)),
  CONSTRAINT acc_formal_status_has_its_source CHECK (formal_status = 'not_stated' OR formal_status_source IS NOT NULL),
  -- practice is separate from the law: its own source (never the legal text), its date; "observed in use" needs the
  -- evidence of use; "not assessed" carries nothing
  CONSTRAINT acc_practice_separate_from_law CHECK (
        (practical_status = 'not_assessed' AND practical_text IS NULL AND practical_source IS NULL)
     OR (practical_status <> 'not_assessed' AND practical_source IS NOT NULL AND practical_checked_on IS NOT NULL
         AND practical_source IS DISTINCT FROM legal_basis_source
         AND (practical_status <> 'observed_in_use' OR use_status = 'stated'))),
  CONSTRAINT acc_guidance_with_address CHECK (practical_status <> 'documented_procedure' OR guidance_url IS NOT NULL),
  CONSTRAINT acc_sectors_as_stated CHECK (
        (sector_scope = 'not_stated' AND cardinality(sectors) = 0)
     OR (sector_scope = 'all_sectors' AND cardinality(sectors) = 0 AND sector_source IS NOT NULL)
     OR (sector_scope = 'specific_sectors' AND cardinality(sectors) > 0 AND sector_source IS NOT NULL)),
  -- contents: stated text with its source, or "not stated" without text; never a text without the status
  CONSTRAINT acc_stated_never_inferred CHECK (
        (eligibility_status IS DISTINCT FROM 'stated' AND eligibility_text IS NULL OR eligibility_status IS NOT DISTINCT FROM 'stated' AND eligibility_text IS NOT NULL AND eligibility_source IS NOT NULL)
    AND (procedure_status IS DISTINCT FROM 'stated' AND procedure_text IS NULL OR procedure_status IS NOT DISTINCT FROM 'stated' AND procedure_text IS NOT NULL AND procedure_source IS NOT NULL)
    AND (time_limits_status IS DISTINCT FROM 'stated' AND time_limits_text IS NULL OR time_limits_status IS NOT DISTINCT FROM 'stated' AND time_limits_text IS NOT NULL AND time_limits_source IS NOT NULL)
    AND (costs_status IS DISTINCT FROM 'stated' AND costs_text IS NULL OR costs_status IS NOT DISTINCT FROM 'stated' AND costs_text IS NOT NULL AND costs_source IS NOT NULL)
    AND (human_review_status IS DISTINCT FROM 'stated' AND human_review_text IS NULL OR human_review_status IS NOT DISTINCT FROM 'stated' AND human_review_text IS NOT NULL AND human_review_source IS NOT NULL)
    AND (appeal_status IS DISTINCT FROM 'stated' AND appeal_text IS NULL OR appeal_status IS NOT DISTINCT FROM 'stated' AND appeal_text IS NOT NULL AND appeal_source IS NOT NULL)
    AND (remedies_status IS DISTINCT FROM 'stated' AND remedies_text IS NULL OR remedies_status IS NOT DISTINCT FROM 'stated' AND remedies_text IS NOT NULL AND remedies_source IS NOT NULL)
    AND (languages_status IS DISTINCT FROM 'stated' AND languages_text IS NULL OR languages_status IS NOT DISTINCT FROM 'stated' AND languages_text IS NOT NULL AND languages_source IS NOT NULL)
    AND (accessibility_status IS DISTINCT FROM 'stated' AND accessibility_text IS NULL OR accessibility_status IS NOT DISTINCT FROM 'stated' AND accessibility_text IS NOT NULL AND accessibility_source IS NOT NULL)),
  CONSTRAINT acc_codes_only_when_stated CHECK ((cardinality(remedy_types) = 0 OR remedies_status IS NOT DISTINCT FROM 'stated') AND (cardinality(language_codes) = 0 OR languages_status IS NOT DISTINCT FROM 'stated')),
  -- evidence of use: the source's words, the source and the period, or nothing (never a number without them)
  CONSTRAINT acc_use_with_source_and_period CHECK (
        (use_status = 'not_stated' AND use_text IS NULL AND use_count IS NULL AND use_unit IS NULL AND use_period_from IS NULL AND use_period_to IS NULL AND use_source IS NULL)
     OR (use_status = 'stated' AND use_text IS NOT NULL AND use_source IS NOT NULL AND coalesce(use_period_from, use_period_to) IS NOT NULL AND (use_count IS NULL OR use_unit IS NOT NULL)))
);
CREATE INDEX IF NOT EXISTS acc_mechanisms_type_idx ON acc_mechanisms (mechanism_type);
CREATE INDEX IF NOT EXISTS acc_mechanisms_institution_idx ON acc_mechanisms (institution_entity_id);
CREATE INDEX IF NOT EXISTS acc_mechanisms_practical_idx ON acc_mechanisms (practical_status);

-- Never legal advice. The observatory's own title and summary describe mechanisms as their sources state them; they never
-- address the reader ("you", "your"), never advise ("should/must/need to file, lodge, complain, appeal …", "we recommend")
-- and never promise ("guaranteed", "is entitled to", "will get"). A source's own words are quoted with their source in the
-- content fields. Only the dataset's own rows are checked; every other observatory is untouched. Word boundaries \m \M work
-- in PGlite and PostgreSQL.
CREATE OR REPLACE FUNCTION acc_never_advises() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.dataset = 'accountability' AND (coalesce(NEW.title, '') || ' ' || coalesce(NEW.summary, '')) ~*
     '(\m(you|your|yours|yourself)\M|\m(should|must|need to|ought to)\s+(file|lodge|submit|complain|appeal|contact|apply|seek|use|go|write|ask|request)\M|\mwe\s+(recommend|advise|suggest)\M|\m(is|are)\s+(guaranteed|entitled)\M|\mguarantees?\M|\mwill\s+(get|receive|obtain|win)\M)'
  THEN
    RAISE EXCEPTION 'Never legal advice: our own words describe the mechanism as its sources state it; they never address the reader or say what a person is entitled to or should do. Quote the source and name the official body instead. (acc_never_advises)'
      USING ERRCODE = '23514', CONSTRAINT = 'acc_never_advises';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS acc_never_advises ON obs_records;
CREATE TRIGGER acc_never_advises BEFORE INSERT OR UPDATE OF title, summary ON obs_records
  FOR EACH ROW WHEN (NEW.dataset = 'accountability') EXECUTE FUNCTION acc_never_advises();

-- ------------------------------------------------------------------ shared layers, extended additively
-- The record type joins the lists of record versions, verification dimensions, reader downloads and the search index; the
-- link relations gain HAS_LEGAL_BASIS (a mechanism → the Law & Standards record of the law that provides it). Each list is
-- READ from its constraint in BOTH stored forms — `= ANY (ARRAY['a'::text, …])` (an IN list) and `= ANY ('{a,b}'::text[])`
-- (a list rebuilt by an earlier migration) — every value is kept, and the migration STOPS if a list cannot be read (it must
-- contain a value known to exist), so a value added by another migration (e.g. 135) is never lost.
DO $$
DECLARE t record; def text; cname text; vals text[];
BEGIN
  FOR t IN SELECT * FROM (VALUES
      ('rec_versions', 'subject_type', 'acc_mechanisms', 'intel_records'),
      ('ev_verification', 'subject_type', 'acc_mechanisms', 'intel_records'),
      ('reader_downloads', 'database', 'accountability', 'intel'),
      ('search_documents', 'doc_type', 'accountability', 'record'),
      ('obs_links', 'relation', 'HAS_LEGAL_BASIS', 'RELATES_TO')) AS v(tbl, col, val, known) LOOP
    SELECT c.conname, pg_get_constraintdef(c.oid) INTO cname, def FROM pg_constraint c
      WHERE c.conrelid = t.tbl::regclass AND c.contype = 'c' AND pg_get_constraintdef(c.oid) ~ ('\(+' || t.col || ' = ANY') ORDER BY c.conname LIMIT 1;
    IF def IS NULL THEN RAISE EXCEPTION 'migration 140: no list constraint found on %.%', t.tbl, t.col; END IF;
    IF position(t.val IN def) > 0 AND (position(quote_literal(t.val) IN def) > 0 OR def ~ ('[{,]"?' || t.val || '"?[,}]')) THEN CONTINUE; END IF;
    SELECT array_agg(DISTINCT v ORDER BY v) INTO vals FROM (
      SELECT m[1] AS v FROM regexp_matches(def, '''([A-Za-z_-]+)''::text', 'g') AS m
      UNION SELECT btrim(x, ' "') FROM unnest(string_to_array(substring(def from '''\{([^}]*)\}'''), ',')) AS x) y WHERE v IS NOT NULL AND v <> '';
    IF vals IS NULL OR NOT (t.known = ANY (vals)) THEN RAISE EXCEPTION 'migration 140: % could not be read: %', cname, def; END IF;
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', t.tbl, cname);
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (%I = ANY (%L::text[]))', t.tbl, cname, t.col, array_append(vals, t.val));
  END LOOP;
END $$;

-- The dataset leaves 'planned' (admin workspace, API and unlisted pages exist) but stays NOT public: not listed by
-- GET /v1/datasets, pages not linked, until the owner approves their wording and the listing (migration-plan M3.24
-- [COPY]). Licence and citation per the owner's decision of 18 Nov 2026 (CC BY 4.0 for aipolicy's own work); laws, official
-- pages and reports keep their own terms.
UPDATE ds_datasets SET status = 'in_development', public = false,
  update_frequency = 'monthly',
  licence = coalesce(licence, 'CC-BY-4.0'), licence_name = coalesce(licence_name, 'Creative Commons Attribution 4.0 International'),
  licence_url = coalesce(licence_url, 'https://creativecommons.org/licenses/by/4.0/'),
  licence_scope = coalesce(licence_scope, $t$aipolicy's own work in this observatory (summaries, classifications, structure and codebook) is available under CC BY 4.0 — reuse with credit to aipolicy. Laws, official pages, guidance and reports remain their authors' and keep their own terms; see Sources.$t$),
  citation = coalesce(citation, $t$aipolicy ({year}). AI Accountability & Remedy Observatory, {edition}. A Swiss-based research project. https://aipolicy.ai/accountability/ (accessed {accessed}).$t$),
  methodology_url = coalesce(methodology_url, '/accountability/methodology/'), page_url = coalesce(page_url, '/accountability/'), api_url = coalesce(api_url, '/v1/accountability'),
  record_unit = 'mechanism', updated_by = 'migration 140', updated_at = now()
WHERE id = 'accountability' AND status = 'planned';
