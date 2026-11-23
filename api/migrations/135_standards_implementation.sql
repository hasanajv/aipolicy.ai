-- M3.17: Standards Implementation Tracker (brief §4.11; migration-plan Phase 3 rows M3.17–M3.20; docs/STANDARDS-IMPLEMENTATION.md).
--
-- The fifth observatory on the shared scaffold (066). It COMPLEMENTS the Global AI Law & Standards Database (dataset 3),
-- which holds a standard as an instrument (what it is, who issued it, its status). This tracker holds what happened to a
-- standard afterwards, one record per piece of evidence: a standard referenced as harmonised in the EU Official Journal,
-- referenced or made mandatory by a law, adopted by another standards body as its own standard, recommended in official
-- guidance, stated as applied to a system by a public body in its algorithm register, a certification or a declaration of
-- conformity stated by a named body. Common columns live in obs_records (record_type 'std_adoptions'); this migration adds
-- the record table std_adoptions and the small catalogue std_standards (one row per standard VERSION, free public metadata
-- only — never the text of a standard, which is often sold).
--
-- THE RULES, enforced here as well as in code and on every screen:
--   * A standard's publication is not its adoption. Publishing a standard is never recorded as its adoption, and the body
--     that publishes a standard is never its "adopter" by publishing it (std_publication_is_not_adoption).
--   * An adoption, application, certification or conformity claim is recorded only with a source that names the adopting
--     body, and with that source's own words quoted (std_claim_names_its_adopter, std_adopter_has_its_source). It is never
--     inferred that an organisation complies with, or implements, a standard.
--   * A harmonised or referenced status in law is recorded only with the official reference — the act, its address and
--     the source that shows it (std_recognition_with_official_reference). The link to the Law & Standards record of that
--     law is PROPOSED (two signals) and confirmed by a person (obs_links_confirmed_by_a_person, migration 075).
--   * Versions are separate: a catalogue row is one version, a record names the version its source states or says that
--     the source does not state it (std_version_stated_with_source), and a record linked to a catalogue row carries that
--     row's version (trigger std_versions_separate).
--   * A certification is recorded only with the certifying body and its source (std_certification_with_certifier).
--   * Our own text never says that something "complies" or "conforms" (trigger std_never_says_complies on the dataset's
--     own obs_records rows); a source's own statement is quoted with its source.
--   * No standard text is copied: the catalogue has no text column, and a quotation is a short passage of the source of
--     the evidence (a law, a register entry, an official decision), at most 1500 characters (std_quote_is_short).

CREATE TABLE IF NOT EXISTS std_standards (
  id                 text PRIMARY KEY CHECK (id ~ '^[a-z0-9][a-z0-9.-]{2,80}$'),   -- e.g. iso-iec-42001-2023: one row per version
  reference          text NOT NULL,                -- as the body numbers it, without the version: "ISO/IEC 42001", "EN 18286", "NIST AI 100-1"
  version            text NOT NULL CHECK (btrim(version) <> ''),   -- "2023", "1.0", "2.2": versions are separate rows
  title              text NOT NULL,                -- the official title (free public metadata)
  body               text NOT NULL,                -- the body that publishes it
  standard_kind      text NOT NULL CHECK (standard_kind IN ('international_standard','european_standard','harmonised_standard','national_standard','framework_or_guidance',
                                                            'technical_specification','technical_report','web_standard','other')),
  standard_scope     text NOT NULL CHECK (standard_scope IN ('ai_specific','general_standard')),
  published_on       text,                         -- YYYY, YYYY-MM or YYYY-MM-DD as the metadata states it
  text_access        text NOT NULL DEFAULT 'not_stated' CHECK (text_access IN ('paid','free','not_stated')),   -- the standard's own text: never copied either way
  metadata_url       text,                         -- a free public page that states the metadata (catalogue, official journal, publisher's page)
  metadata_source_id text,                         -- src_sources id of that page's source, where registered
  superseded_by      text REFERENCES std_standards(id) ON DELETE SET NULL,
  patterns           text[] NOT NULL DEFAULT '{}', -- written match rules (regular expressions) for the reference as sources write it
  note               text,
  added_by           text NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (reference, version)
);

CREATE TABLE IF NOT EXISTS std_adoptions (
  id                        text PRIMARY KEY REFERENCES obs_records(id) ON DELETE CASCADE,
  -- the standard, as the source names it, and the version concerned
  standard_reference        text,          -- as the source writes it, e.g. "EN 18286:2026", "NIST AI RMF 1.0", "ISO 42001"
  standard_id               text REFERENCES std_standards(id) ON DELETE SET NULL,   -- the catalogue version (only with the version stated)
  standard_title            text,
  standard_body             text,          -- the body that publishes the standard
  standard_kind             text CHECK (standard_kind IN ('international_standard','european_standard','harmonised_standard','national_standard','framework_or_guidance',
                                                          'technical_specification','technical_report','web_standard','other','not_stated')),
  standard_scope            text CHECK (standard_scope IN ('ai_specific','general_standard')),
  version_status            text CHECK (version_status IN ('stated','not_stated')),
  standard_version          text,
  version_source            text,
  standard_published_on     text,
  text_access               text NOT NULL DEFAULT 'not_stated' CHECK (text_access IN ('paid','free','not_stated')),
  -- what the evidence is
  evidence_type             text CHECK (evidence_type IN ('legal_recognition','national_adoption','public_sector_application','policy_reference','implementation_guidance',
                                                          'certification_scheme','certification_stated','conformity_declared','other','not_stated')),
  evidence_basis            text CHECK (evidence_basis IN ('stated_by_source','keyword_rule','person')),
  adoption_status           text NOT NULL DEFAULT 'not_determined' CHECK (adoption_status IN ('stated_referenced','stated_required','stated_adopted','stated_recommended','stated_applied',
                                                                                              'stated_certified','stated_conformity_declared','stated_planned','stated_withdrawn','not_determined')),
  -- legal recognition: only with the official reference
  recognition_kind          text CHECK (recognition_kind IN ('harmonised_reference_published','referenced_in_law','mandatory_by_law','presumption_or_safe_harbour','recommended_in_official_guidance')),
  official_reference        text,          -- e.g. "Commission Implementing Decision (EU) 2026/2274"
  official_reference_url    text,
  official_reference_source text,
  -- who adopts, applies, references or certifies: only as a source names it
  adopting_body_name        text,
  adopting_body_entity_id   text REFERENCES ent_entities(id) ON DELETE SET NULL,
  adopting_body_kind        text CHECK (adopting_body_kind IN ('standards_body','national_standards_body','legislature','government','regulator','public_body','certification_body',
                                                               'accreditation_body','company','other')),
  adopter_source            text,
  adopter_basis             text CHECK (adopter_basis IN ('stated_by_source','person')),
  -- the source's own words (a short passage of the evidence, never the standard's text)
  evidence_text             text,
  evidence_source           text,
  -- certification and conformity references
  certification_body_name   text,
  certificate_reference     text,
  certification_source      text,
  -- what the evidence concerns (an organisation or system; never an adoption claim by itself)
  organisation_name         text,
  organisation_entity_id    text REFERENCES ent_entities(id) ON DELETE SET NULL,
  system_name               text,
  system_entity_id          text REFERENCES ent_entities(id) ON DELETE SET NULL,
  effective_on              text,          -- the date the source gives for the adoption, reference or application
  effective_source          text,
  sector                    text CHECK (sector IN ('health','welfare','employment','education','migration','policing_justice','finance','tax','insurance','housing','public_administration',
                                                   'transport','defence','research','cross_sector','other','not_stated')),
  status_as_of              text,
  selection_basis           text,          -- internal: which rule created a candidate

  -- a standard's publication is not its adoption: a status needs a kind of evidence, and the publishing body does not
  -- "adopt" or "apply" its own standard by publishing it
  CONSTRAINT std_publication_is_not_adoption CHECK (
        (adoption_status = 'not_determined' OR (evidence_type IS NOT NULL AND evidence_type <> 'not_stated'))
    AND NOT (adoption_status IN ('stated_adopted','stated_applied','stated_certified','stated_conformity_declared') AND adopting_body_name IS NOT NULL AND standard_body IS NOT NULL
             AND aip_fold(btrim(adopting_body_name)) = aip_fold(btrim(standard_body)))),
  -- any claim (referenced, required, adopted, recommended, applied, certified, conformity, planned, withdrawn) names the
  -- body, with the source that names it and that source's own words
  CONSTRAINT std_claim_names_its_adopter CHECK (
        adoption_status = 'not_determined'
     OR (adopting_body_name IS NOT NULL AND adopter_source IS NOT NULL AND evidence_text IS NOT NULL AND evidence_source IS NOT NULL)),
  CONSTRAINT std_adopter_has_its_source CHECK ((adopting_body_name IS NULL AND adopting_body_entity_id IS NULL AND adopting_body_kind IS NULL) OR adopter_source IS NOT NULL),
  -- harmonised or referenced in law only with the official reference
  CONSTRAINT std_recognition_with_official_reference CHECK (
        (recognition_kind IS NULL AND adoption_status NOT IN ('stated_referenced','stated_required'))
     OR (recognition_kind IS NOT NULL AND official_reference IS NOT NULL AND official_reference_url IS NOT NULL AND official_reference_source IS NOT NULL)),
  -- versions are separate: a stated version with its source; "not stated" without a version; a catalogue row only with its version
  CONSTRAINT std_version_stated_with_source CHECK (
        (version_status IS DISTINCT FROM 'stated' AND standard_version IS NULL AND standard_id IS NULL)
     OR (version_status = 'stated' AND standard_version IS NOT NULL AND version_source IS NOT NULL)),
  -- a certification only with the certifying body and its source
  CONSTRAINT std_certification_with_certifier CHECK (
        (adoption_status <> 'stated_certified' OR (certification_body_name IS NOT NULL AND certification_source IS NOT NULL))
    AND ((certification_body_name IS NULL AND certificate_reference IS NULL) OR certification_source IS NOT NULL)),
  -- a quotation with its source; a short passage of the evidence, never a standard's text
  CONSTRAINT std_quote_is_short CHECK ((evidence_text IS NULL OR (evidence_source IS NOT NULL AND length(evidence_text) <= 1500))),
  CONSTRAINT std_date_has_its_source CHECK (effective_on IS NULL OR effective_source IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS std_adoptions_standard_idx ON std_adoptions (standard_id);
CREATE INDEX IF NOT EXISTS std_adoptions_type_idx ON std_adoptions (evidence_type);
CREATE INDEX IF NOT EXISTS std_adoptions_status_idx ON std_adoptions (adoption_status);
CREATE INDEX IF NOT EXISTS std_adoptions_org_idx ON std_adoptions (organisation_entity_id);

-- Versions are separate: a record linked to a catalogue row carries that row's version (a record about ISO/IEC 42001:2023
-- is not one about a later edition, and a source that does not state the version is never linked to one).
CREATE OR REPLACE FUNCTION std_versions_separate() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
  IF NEW.standard_id IS NOT NULL THEN
    SELECT version INTO v FROM std_standards WHERE id = NEW.standard_id;
    IF v IS NOT NULL AND lower(btrim(coalesce(NEW.standard_version, ''))) <> lower(btrim(v)) THEN
      RAISE EXCEPTION 'Versions are separate: the catalogue entry % is version %, but the record states version %. Link the catalogue entry of the version the source states, or none. (std_versions_separate)',
        NEW.standard_id, v, coalesce(NEW.standard_version, '(not stated)') USING ERRCODE = '23514', CONSTRAINT = 'std_versions_separate';
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS std_versions_separate ON std_adoptions;
CREATE TRIGGER std_versions_separate BEFORE INSERT OR UPDATE ON std_adoptions FOR EACH ROW EXECUTE FUNCTION std_versions_separate();

-- Our own words never say that something complies or conforms. The tracker's own title and summary may not say that an
-- organisation, a system or a product "complies with", "is compliant with", "conforms to", "is in conformity with" or
-- "meets the requirements of" a standard or a law; a source's own statement is quoted with its source (evidence_text).
-- "presumption of conformity" and "declaration of conformity" (names of legal mechanisms) are allowed. Only the dataset's
-- own rows are checked; every other observatory is untouched. Word boundaries \m \M work in PGlite and PostgreSQL.
CREATE OR REPLACE FUNCTION std_never_says_complies() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.dataset = 'standards-implementation' AND (coalesce(NEW.title, '') || ' ' || coalesce(NEW.summary, '')) ~*
     '\m(complies|comply|complied|complying|compliant|in compliance with|conforms|conformed|conforming|conformant|in conformity with|meets the requirements of|fulfils the requirements of|fulfills the requirements of)\M'
  THEN
    RAISE EXCEPTION 'Our own words never say that something complies with or conforms to a standard. Say who states what (for example "the register entry states that …") and quote the source. (std_never_says_complies)'
      USING ERRCODE = '23514', CONSTRAINT = 'std_never_says_complies';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS std_never_says_complies ON obs_records;
CREATE TRIGGER std_never_says_complies BEFORE INSERT OR UPDATE OF title, summary ON obs_records
  FOR EACH ROW WHEN (NEW.dataset = 'standards-implementation') EXECUTE FUNCTION std_never_says_complies();

-- ------------------------------------------------------------------ shared layers, extended additively
-- The record type joins the lists of record versions, verification dimensions, reader downloads and the search index;
-- the link relations gain CONCERNS_STANDARD (a record → the Law & Standards record of the standard itself) and
-- REFERENCED_IN_LAW (a record → the Law & Standards record of the law or act that references the standard). Each list is
-- READ from its constraint in BOTH stored forms — `= ANY (ARRAY['a'::text, …])` (an IN list) and `= ANY ('{a,b}'::text[])`
-- (a list rebuilt by an earlier migration) — every value is kept, and the migration STOPS if a list cannot be read (it must
-- contain a value known to exist), so a value added by another migration is never lost.
DO $$
DECLARE t record; def text; cname text; vals text[];
BEGIN
  FOR t IN SELECT * FROM (VALUES
      ('rec_versions', 'subject_type', 'std_adoptions', 'intel_records'),
      ('ev_verification', 'subject_type', 'std_adoptions', 'intel_records'),
      ('reader_downloads', 'database', 'standards-implementation', 'intel'),
      ('search_documents', 'doc_type', 'standards-implementation', 'record'),
      ('obs_links', 'relation', 'CONCERNS_STANDARD', 'RELATES_TO'),
      ('obs_links', 'relation', 'REFERENCED_IN_LAW', 'RELATES_TO')) AS v(tbl, col, val, known) LOOP
    SELECT c.conname, pg_get_constraintdef(c.oid) INTO cname, def FROM pg_constraint c
      WHERE c.conrelid = t.tbl::regclass AND c.contype = 'c' AND pg_get_constraintdef(c.oid) ~ ('\(+' || t.col || ' = ANY') ORDER BY c.conname LIMIT 1;
    IF def IS NULL THEN RAISE EXCEPTION 'migration 135: no list constraint found on %.%', t.tbl, t.col; END IF;
    IF position(t.val IN def) > 0 AND (position(quote_literal(t.val) IN def) > 0 OR def ~ ('[{,]"?' || t.val || '"?[,}]')) THEN CONTINUE; END IF;
    SELECT array_agg(DISTINCT v ORDER BY v) INTO vals FROM (
      SELECT m[1] AS v FROM regexp_matches(def, '''([A-Za-z_-]+)''::text', 'g') AS m
      UNION SELECT btrim(x, ' "') FROM unnest(string_to_array(substring(def from '''\{([^}]*)\}'''), ',')) AS x) y WHERE v IS NOT NULL AND v <> '';
    IF vals IS NULL OR NOT (t.known = ANY (vals)) THEN RAISE EXCEPTION 'migration 135: % could not be read: %', cname, def; END IF;
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', t.tbl, cname);
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (%I = ANY (%L::text[]))', t.tbl, cname, t.col, array_append(vals, t.val));
  END LOOP;
END $$;

-- The dataset leaves 'planned' (admin workspace, API and unlisted pages exist) but stays NOT public: not listed by
-- GET /v1/datasets, pages not linked, until the owner approves their wording and the listing (migration-plan M3.20
-- [COPY]). Licence and citation per the owner's decision of 18 Nov 2026 (CC BY 4.0 for aipolicy's own work); sources keep
-- their own terms, and the standards themselves remain their bodies' (never reproduced).
UPDATE ds_datasets SET status = 'in_development', public = false,
  update_frequency = 'monthly',
  licence = coalesce(licence, 'CC-BY-4.0'), licence_name = coalesce(licence_name, 'Creative Commons Attribution 4.0 International'),
  licence_url = coalesce(licence_url, 'https://creativecommons.org/licenses/by/4.0/'),
  licence_scope = coalesce(licence_scope, $t$aipolicy's own work in this tracker (summaries, classifications, structure and codebook) is available under CC BY 4.0 — reuse with credit to aipolicy. Standards remain their publishers' and are never reproduced; laws, decisions and register entries keep their own terms; see Sources.$t$),
  citation = coalesce(citation, $t$aipolicy ({year}). Standards Implementation Tracker, {edition}. A Swiss-based research project. https://aipolicy.ai/standards-implementation/ (accessed {accessed}).$t$),
  methodology_url = coalesce(methodology_url, '/standards-implementation/methodology/'), page_url = coalesce(page_url, '/standards-implementation/'), api_url = coalesce(api_url, '/v1/standards-implementation'),
  record_unit = 'piece of implementation evidence', updated_by = 'migration 135', updated_at = now()
WHERE id = 'standards-implementation' AND status = 'planned';
