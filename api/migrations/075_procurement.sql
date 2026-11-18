-- M3.5: AI Procurement & Vendor Database (brief §4.6; data-architecture.md §10.2 row 6; docs/PROCUREMENT.md).
--
-- The second observatory on the shared scaffold (066). Common columns live in obs_records (record_type
-- 'pr_procurements'); this table holds the columns of one public procurement: a planned or published tender, an award
-- and, where one was published, the contract. The migration plan named three tables (pr_tenders, pr_contracts,
-- pr_parties); on the scaffold they are one record table: the stage of the procedure is a field, the parties are entity
-- mentions (ent_mentions), the notices are sources (obs_sources → doc_documents).
--
-- THE RULES, enforced here as well as in code and on every screen:
--   * A tender is not an award. A supplier, an award date, a contract status, a contract id and an awarded value exist
--     only where the sources show an award (procurement_stage 'award' or 'contract').
--   * An award is not a deployment. Whether the system is in use is its own field (deployment_status), 'not_evidenced'
--     unless a person records a source that states it; nothing derives it from an award or a contract status.
--   * A supplier is not the model developer. The developer is a separate field that needs its own source; nothing
--     copies the supplier into it.
--   * A value only with its currency, its kind (estimated, awarded, …) and the source that states it.
--   * Each disclosed clause (human oversight, audit rights, transparency, data protection, accountability) is either
--     disclosed — with the text as published and its source — or "not disclosed" in the documents consulted. Never
--     inferred: a text can only be stored with the status 'disclosed'.

CREATE TABLE IF NOT EXISTS pr_procurements (
  id                         text PRIMARY KEY REFERENCES obs_records(id) ON DELETE CASCADE,
  procurement_id             text,          -- the procedure's identifier as published (OCDS ocid, TED procedure id, notice number)
  notice_id                  text,          -- the notice the record was read from (TED publication number, OCDS release id)
  contract_id                text,          -- the contract or award identifier (only with an award)
  procurement_stage          text CHECK (procurement_stage IN ('planning','tender','award','contract')),
  tender_status              text CHECK (tender_status IN ('planned','active','complete','cancelled','unsuccessful','withdrawn','not_stated')),
  contract_status            text CHECK (contract_status IN ('pending','active','completed','terminated','cancelled','not_stated')),
  authority_name             text,          -- the contracting authority as the source names it
  authority_entity_id        text REFERENCES ent_entities(id) ON DELETE SET NULL,
  procuring_org_name         text,          -- the body that ran the procedure, where it is another (central purchasing body)
  procuring_org_entity_id    text REFERENCES ent_entities(id) ON DELETE SET NULL,
  supplier_name              text,
  supplier_entity_id         text REFERENCES ent_entities(id) ON DELETE SET NULL,
  other_suppliers            text[] NOT NULL DEFAULT '{}',   -- further awardees as published (a framework with several suppliers)
  subcontractor_name         text,
  subcontractor_entity_id    text REFERENCES ent_entities(id) ON DELETE SET NULL,
  ai_system_name             text,          -- optional: the system or technology as the documents name it
  ai_system_entity_id        text REFERENCES ent_entities(id) ON DELETE SET NULL,
  model_developer_name       text,          -- never the supplier by default; needs its own source
  model_developer_entity_id  text REFERENCES ent_entities(id) ON DELETE SET NULL,
  model_developer_source_url text,
  description_original       text,          -- the description as published, in its language
  description_language       text,
  procurement_category       text CHECK (procurement_category IN ('goods','services','works','mixed','not_stated')),
  classification_codes       text[] NOT NULL DEFAULT '{}',   -- as published, with their scheme: CPV:72212000, UNSPSC:43230000, PSC:DA01, NAICS:541512
  technology                 text CHECK (technology IN ('machine_learning','computer_vision','biometric_identification','natural_language','generative_ai','automated_decision','predictive_analytics','robotic_process_automation','ai_infrastructure','ai_services_general','other','not_stated')),
  technology_basis           text CHECK (technology_basis IN ('stated_by_source','keyword_rule','person')),
  value_amount               numeric CHECK (value_amount IS NULL OR value_amount >= 0),
  value_currency             text CHECK (value_currency IS NULL OR value_currency ~ '^[A-Z]{3}$'),
  value_type                 text CHECK (value_type IN ('estimated','framework_maximum','awarded','contract_total','obligated')),
  value_source_url           text,
  tender_published_on        text,          -- YYYY, YYYY-MM or YYYY-MM-DD
  tender_deadline            text,
  award_date                 text,
  contract_start             text,
  contract_end               text,
  duration                   text,          -- as published, e.g. "36 months"
  renewal_options            text,
  procurement_method         text CHECK (procurement_method IN ('open','selective','limited','direct','framework_call_off','other','not_stated')),
  purpose                    text,
  sector                     text CHECK (sector IN ('health','welfare','employment','education','migration','policing_justice','finance','tax','insurance','housing','public_administration','transport','defence','research','other','not_stated')),
  status_as_of               text,
  deployment_status          text NOT NULL DEFAULT 'not_evidenced' CHECK (deployment_status IN ('not_evidenced','evidenced')),
  deployment_source_url      text,
  oversight_clause_status    text CHECK (oversight_clause_status IN ('disclosed','not_disclosed')),
  oversight_clause_text      text,
  oversight_clause_source    text,
  audit_clause_status        text CHECK (audit_clause_status IN ('disclosed','not_disclosed')),
  audit_clause_text          text,
  audit_clause_source        text,
  transparency_clause_status text CHECK (transparency_clause_status IN ('disclosed','not_disclosed')),
  transparency_clause_text   text,
  transparency_clause_source text,
  data_protection_clause_status text CHECK (data_protection_clause_status IN ('disclosed','not_disclosed')),
  data_protection_clause_text   text,
  data_protection_clause_source text,
  accountability_clause_status  text CHECK (accountability_clause_status IN ('disclosed','not_disclosed')),
  accountability_clause_text    text,
  accountability_clause_source  text,
  selection_basis            text,          -- internal: which keyword and code rules selected a collected item
  -- a tender is not an award: award facts only where the sources show an award
  CONSTRAINT pr_tender_is_not_award CHECK (procurement_stage IN ('award','contract') OR (
        supplier_name IS NULL AND supplier_entity_id IS NULL AND other_suppliers = '{}' AND subcontractor_name IS NULL AND subcontractor_entity_id IS NULL
    AND award_date IS NULL AND contract_status IS NULL AND contract_id IS NULL AND (value_type IS NULL OR value_type IN ('estimated','framework_maximum')))),
  -- a value only with its currency, its kind and its source
  CONSTRAINT pr_value_with_currency_and_source CHECK (value_amount IS NULL OR (value_currency IS NOT NULL AND value_type IS NOT NULL AND value_source_url IS NOT NULL)),
  CONSTRAINT pr_no_currency_without_value CHECK (value_amount IS NOT NULL OR (value_currency IS NULL AND value_type IS NULL)),
  -- an award is not a deployment: "evidenced" only with the source that states it
  CONSTRAINT pr_award_is_not_deployment CHECK (deployment_status = 'not_evidenced' OR deployment_source_url IS NOT NULL),
  -- a supplier is not the model developer: the developer has its own source
  CONSTRAINT pr_supplier_is_not_developer CHECK ((model_developer_name IS NULL AND model_developer_entity_id IS NULL) OR model_developer_source_url IS NOT NULL),
  -- clauses: disclosed text with its source, or "not disclosed" without text; never a text without the status
  CONSTRAINT pr_clauses_never_inferred CHECK (
        (oversight_clause_status IS DISTINCT FROM 'disclosed' AND oversight_clause_text IS NULL OR oversight_clause_status = 'disclosed' AND oversight_clause_text IS NOT NULL AND oversight_clause_source IS NOT NULL)
    AND (audit_clause_status IS DISTINCT FROM 'disclosed' AND audit_clause_text IS NULL OR audit_clause_status = 'disclosed' AND audit_clause_text IS NOT NULL AND audit_clause_source IS NOT NULL)
    AND (transparency_clause_status IS DISTINCT FROM 'disclosed' AND transparency_clause_text IS NULL OR transparency_clause_status = 'disclosed' AND transparency_clause_text IS NOT NULL AND transparency_clause_source IS NOT NULL)
    AND (data_protection_clause_status IS DISTINCT FROM 'disclosed' AND data_protection_clause_text IS NULL OR data_protection_clause_status = 'disclosed' AND data_protection_clause_text IS NOT NULL AND data_protection_clause_source IS NOT NULL)
    AND (accountability_clause_status IS DISTINCT FROM 'disclosed' AND accountability_clause_text IS NULL OR accountability_clause_status = 'disclosed' AND accountability_clause_text IS NOT NULL AND accountability_clause_source IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS pr_procurements_stage_idx ON pr_procurements (procurement_stage);
CREATE INDEX IF NOT EXISTS pr_procurements_procid_idx ON pr_procurements (procurement_id);
CREATE INDEX IF NOT EXISTS pr_procurements_authority_idx ON pr_procurements (authority_entity_id);
CREATE INDEX IF NOT EXISTS pr_procurements_supplier_idx ON pr_procurements (supplier_entity_id);

-- ------------------------------------------------------------------ shared layers, extended additively
-- The record type joins the lists of record versions, verification dimensions and reader downloads. Each list is read
-- from its constraint and extended, so values added by another migration in the meantime are kept.
DO $$
DECLARE t record; def text; vals text[];
BEGIN
  FOR t IN SELECT * FROM (VALUES ('rec_versions','subject_type','pr_procurements'), ('ev_verification','subject_type','pr_procurements'),
      ('reader_downloads','database','procurement'), ('search_documents','doc_type','procurement')) AS v(tbl, col, val) LOOP
    SELECT pg_get_constraintdef(c.oid) INTO def FROM pg_constraint c WHERE c.conrelid = t.tbl::regclass AND c.contype = 'c' AND pg_get_constraintdef(c.oid) LIKE '%' || t.col || '%' LIMIT 1;
    IF def IS NOT NULL AND position(quote_literal(t.val) IN def) = 0 THEN
      -- the values appear either one by one ('a'::text, 'b'::text) or as one array literal ('{a,b}'::text[])
      SELECT array_agg(DISTINCT v ORDER BY v) INTO vals FROM (
        SELECT m[1] AS v FROM regexp_matches(def, '''([a-z_-]+)''::text', 'g') AS m
        UNION SELECT btrim(x, ' "') FROM unnest(string_to_array(substring(def from '''\{([^}]*)\}'''), ',')) AS x) y WHERE v IS NOT NULL AND v <> '';
      EXECUTE (SELECT 'ALTER TABLE ' || t.tbl || ' DROP CONSTRAINT ' || quote_ident(c.conname) FROM pg_constraint c
        WHERE c.conrelid = t.tbl::regclass AND c.contype = 'c' AND pg_get_constraintdef(c.oid) LIKE '%' || t.col || '%' LIMIT 1);
      EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (%I = ANY (%L::text[]))', t.tbl, t.tbl || '_' || t.col || '_check', t.col, array_append(vals, t.val));
    END IF;
  END LOOP;
END $$;

-- Related records (obs_links): a procurement may relate to a system of the Algorithm Register and, once the Impact
-- Assessment Registry exists, to an assessment (HAS_ASSESSMENT). The new basis records why a link was proposed: the same
-- authority entity and a matching supplier or system name. Proposed only; a person confirms.
ALTER TABLE obs_links DROP CONSTRAINT IF EXISTS obs_links_relation_check;
ALTER TABLE obs_links ADD CONSTRAINT obs_links_relation_check CHECK (relation IN ('RELATES_TO','ADDRESSED_BY','INVESTIGATES','APPLIES','HAS_ASSESSMENT'));
ALTER TABLE obs_links DROP CONSTRAINT IF EXISTS obs_links_basis_check;
ALTER TABLE obs_links ADD CONSTRAINT obs_links_basis_check CHECK (basis IN ('shared_source_document','seed_origin','person','shared_entity_and_name'));
-- A link can only be confirmed by a person (confirmed_by is set only for a person in modules/observatory/store.ts).
ALTER TABLE obs_links DROP CONSTRAINT IF EXISTS obs_links_confirmed_by_a_person;
ALTER TABLE obs_links ADD CONSTRAINT obs_links_confirmed_by_a_person CHECK (state <> 'confirmed' OR confirmed_by IS NOT NULL) NOT VALID;

-- The dataset leaves 'planned' (admin workspace, API and unlisted pages exist) but stays NOT public: not listed by
-- GET /v1/datasets, pages not linked, until the owner approves their wording (migration-plan M3.8 [COPY]). Licence and
-- citation per the owner's decision of 18 Nov 2026 (CC BY 4.0 for aipolicy's own work); notices keep their sources' terms.
UPDATE ds_datasets SET status = 'in_development', public = false,
  update_frequency = 'weekly',
  licence = coalesce(licence, 'CC-BY-4.0'), licence_name = coalesce(licence_name, 'Creative Commons Attribution 4.0 International'),
  licence_url = coalesce(licence_url, 'https://creativecommons.org/licenses/by/4.0/'),
  licence_scope = coalesce(licence_scope, $t$aipolicy's own work in this database (summaries, classifications, structure and codebook) is available under CC BY 4.0 — reuse with credit to aipolicy. Notices, contracts and other official documents remain their publishers' and keep their own terms; see Sources.$t$),
  citation = coalesce(citation, $t$aipolicy ({year}). AI Procurement & Vendor Database, {edition}. A Swiss-based research project. https://aipolicy.ai/procurement/ (accessed {accessed}).$t$),
  methodology_url = coalesce(methodology_url, '/procurement/methodology/'), page_url = coalesce(page_url, '/procurement/'), api_url = coalesce(api_url, '/v1/procurement'),
  record_unit = 'procurement', updated_by = 'migration 075', updated_at = now()
WHERE id = 'procurement' AND status = 'planned';
