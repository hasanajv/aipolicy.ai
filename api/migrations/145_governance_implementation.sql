-- M3.25–M3.27: AI Governance Implementation Observatory (brief §4.10; migration-plan Phase 3; docs/GOVERNANCE-IMPLEMENTATION.md).
--
-- NOT a record observatory on the shared scaffold and NOT a ranking. It is a researcher-controlled INDICATOR FRAMEWORK:
--   gov_dimensions            the brief's dimensions (legislation … research capacity)
--   gov_indicators            the codebook: one row per indicator, with concept, operational definition, unit, source,
--                             coding rules, evidence requirements, missing-data treatment, update frequency, limitations,
--                             dimension, layer (de jure / institutional capacity / de facto), version and status
--   gov_indicator_versions    every saved version of an indicator's codebook entry
--   gov_indicator_approvals   append-only record of each researcher decision (person, date, methodology reference)
--   gov_observations          one observation of one indicator for one jurisdiction and period: a value with its source and
--                             evidence, or an explicit missing-data state (not collected, not applicable, no evidence found)
--   gov_scoring_methodologies the (disabled) framework for a future scoring methodology: records only, no scores
--   gov_public_observations   the ONLY view the public API reads
--
-- THE RULES, enforced here as well as in code and on every screen:
--   * An indicator is "draft" until a researcher approves it; the approval names the person, the date and the methodology
--     reference, and is recorded in gov_indicator_approvals (append-only). Editing an approved indicator's codebook makes a
--     new version that is a draft again (gov_indicator_approved_is_frozen). Only an approved indicator, and only observations
--     coded under its approved version and confirmed by a person, are public (gov_public_observations).
--   * A value only with its source and evidence (gov_obs_value_with_source_and_evidence) and of the indicator's type
--     (trigger gov_observation_matches_indicator). Missing data is a STATE, never a value: "not collected", "not applicable"
--     (with the reason), "no evidence found" (with what was searched and when) carry no value at all
--     (gov_obs_missing_has_no_value), so they can never be shown as 0 or "no".
--   * Derived observations (from the platform's own published data, by a written rule) are PROPOSALS; only a person confirms
--     (gov_obs_confirmed_by_a_person) and a derivation never records absence (gov_obs_derived_states_a_value).
--   * NO composite score, NO index, NO ranking. No table, view or column holds a score or a rank; an indicator cannot be a
--     score, index or ranking (gov_indicator_not_composite: value types are categorical, count, amount, date, text; the name
--     and unit may not describe a score, index, rank or composite). A scoring methodology can be recorded and approved by a
--     researcher, but nothing computes with it: the configuration gate governance.scoring_enabled is off, and even then no
--     code path computes or publishes an aggregate (test/governance-implementation.test.ts).
--
-- No AI. Shared constraint lists are NOT changed by this migration (no record versions, verification, downloads, search or
-- link relations): the observatory keeps its own version and approval tables.

CREATE TABLE IF NOT EXISTS gov_dimensions (
  id          text PRIMARY KEY,
  label       text NOT NULL,
  definition  text NOT NULL,
  position    integer NOT NULL
);

INSERT INTO gov_dimensions (id, label, definition, position) VALUES
  ('legislation', 'Legislation', 'Binding legal instruments and adopted policy instruments that govern artificial intelligence or automated decision-making.', 1),
  ('institutional_responsibilities', 'Institutional responsibilities', 'Which public bodies are formally responsible for AI governance, supervision and coordination.', 2),
  ('regulatory_capacity', 'Regulatory capacity', 'The powers, staff and resources of the bodies responsible for supervising AI, as official sources state them.', 3),
  ('public_sector_transparency', 'Public-sector transparency', 'What public bodies are required to disclose, and actually disclose, about their own use of algorithmic and AI systems.', 4),
  ('registers', 'Registers', 'Public registers of algorithmic or AI systems used by public bodies, and obligations to keep them.', 5),
  ('impact_assessment', 'Impact-assessment requirements and publication', 'Requirements to assess the impact of algorithmic or AI systems, and the publication of completed assessments.', 6),
  ('procurement_transparency', 'Procurement transparency', 'Rules for buying AI systems in the public sector and the publication of notices, awards and contracts.', 7),
  ('oversight_requirements', 'Oversight requirements', 'Legal requirements of human oversight, record-keeping and prohibited practices for AI systems.', 8),
  ('complaint_appeal', 'Complaint and appeal mechanisms', 'Rights and routes to explanation, human review, complaint and appeal against decisions involving AI, as law and official bodies state them.', 9),
  ('enforcement', 'Enforcement', 'Powers to sanction breaches of AI rules and their use in published decisions.', 10),
  ('standards_adoption', 'Standards adoption', 'The reference to, adoption of and stated use of technical standards for AI.', 11),
  ('independent_oversight', 'Independent oversight', 'Bodies independent of the government (ombuds, audit institutions, data protection authorities) with a mandate over AI use.', 12),
  ('participation', 'Participation', 'Public consultation and standing participation of civil society in AI policy.', 13),
  ('research_capacity', 'Research capacity', 'Public research programmes and public institutes for AI, as official sources state them.', 14)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS gov_indicators (
  id                       text PRIMARY KEY CHECK (id ~ '^GOV-[A-Z]{3}-[0-9]{2}$'),
  dimension                text NOT NULL REFERENCES gov_dimensions(id),
  layer                    text NOT NULL CHECK (layer IN ('de_jure','institutional_capacity','de_facto')),
  name                     text NOT NULL,
  concept                  text NOT NULL DEFAULT '',
  operational_definition   text NOT NULL DEFAULT '',
  unit                     text NOT NULL DEFAULT '',
  value_type               text NOT NULL CHECK (value_type IN ('categorical','count','amount','date','text')),
  allowed_values           jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(allowed_values) = 'array'),   -- categorical: [{code, label, definition}]
  source_description       text NOT NULL DEFAULT '',     -- where the evidence comes from
  coding_rules             text NOT NULL DEFAULT '',
  evidence_requirements    text NOT NULL DEFAULT '',
  missing_data_treatment   text NOT NULL DEFAULT '',
  update_frequency         text NOT NULL CHECK (update_frequency IN ('continuous','monthly','quarterly','annually','irregular')),
  limitations              text NOT NULL DEFAULT '',
  derivation               text CHECK (derivation IS NULL OR derivation ~ '^[a-z_]+$'),   -- the written rule that proposes values from the platform's own published data
  version                  integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  status                   text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','withdrawn')),
  approved_version         integer,
  approved_by_staff        uuid REFERENCES staff_users(id),
  approved_by_name         text,
  approved_at              timestamptz,
  methodology_ref          text,
  approval_note            text,
  origin                   text NOT NULL DEFAULT 'person',   -- 'seed:<what>' or 'person'
  position                 integer NOT NULL DEFAULT 0,
  created_by               text NOT NULL,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_by               text NOT NULL,
  updated_at               timestamptz NOT NULL DEFAULT now(),
  -- only a person approves, with the date and the methodology reference, and for the version as it stands
  CONSTRAINT gov_indicator_approved_by_a_person CHECK (status <> 'approved' OR (approved_by_staff IS NOT NULL AND approved_by_name IS NOT NULL AND approved_at IS NOT NULL
    AND methodology_ref IS NOT NULL AND btrim(methodology_ref) <> '' AND approved_version = version)),
  -- an approved codebook entry is complete
  CONSTRAINT gov_indicator_complete_when_approved CHECK (status <> 'approved' OR (btrim(concept) <> '' AND btrim(operational_definition) <> '' AND btrim(unit) <> ''
    AND btrim(source_description) <> '' AND btrim(coding_rules) <> '' AND btrim(evidence_requirements) <> '' AND btrim(missing_data_treatment) <> '' AND btrim(limitations) <> '')),
  CONSTRAINT gov_indicator_categorical_has_values CHECK (value_type <> 'categorical' OR jsonb_array_length(allowed_values) >= 1),
  -- never a composite score, an index or a ranking (the value types above have none either)
  CONSTRAINT gov_indicator_not_composite CHECK (NOT (lower(name || ' ' || unit) ~ '\m(score|scores|scoring|index|indices|indexes|rank|ranks|ranked|ranking|rankings|composite|league)\M'))
);
CREATE INDEX IF NOT EXISTS gov_indicators_dimension_idx ON gov_indicators (dimension, layer, position);

-- An approved entry is frozen: changing its codebook fields needs a new version, which is a draft until approved again.
CREATE OR REPLACE FUNCTION gov_indicator_approved_is_frozen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'approved' AND NEW.status = 'approved' AND (
       NEW.name IS DISTINCT FROM OLD.name OR NEW.concept IS DISTINCT FROM OLD.concept OR NEW.operational_definition IS DISTINCT FROM OLD.operational_definition
    OR NEW.unit IS DISTINCT FROM OLD.unit OR NEW.value_type IS DISTINCT FROM OLD.value_type OR NEW.allowed_values IS DISTINCT FROM OLD.allowed_values
    OR NEW.source_description IS DISTINCT FROM OLD.source_description OR NEW.coding_rules IS DISTINCT FROM OLD.coding_rules
    OR NEW.evidence_requirements IS DISTINCT FROM OLD.evidence_requirements OR NEW.missing_data_treatment IS DISTINCT FROM OLD.missing_data_treatment
    OR NEW.update_frequency IS DISTINCT FROM OLD.update_frequency OR NEW.limitations IS DISTINCT FROM OLD.limitations OR NEW.dimension IS DISTINCT FROM OLD.dimension
    OR NEW.layer IS DISTINCT FROM OLD.layer OR NEW.derivation IS DISTINCT FROM OLD.derivation OR NEW.version IS DISTINCT FROM OLD.version) THEN
    RAISE EXCEPTION 'An approved indicator is frozen: a change to its codebook makes a new version, which is a draft until a researcher approves it. (gov_indicator_approved_is_frozen)'
      USING ERRCODE = '23514', CONSTRAINT = 'gov_indicator_approved_is_frozen';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS gov_indicator_approved_is_frozen ON gov_indicators;
CREATE TRIGGER gov_indicator_approved_is_frozen BEFORE UPDATE ON gov_indicators FOR EACH ROW EXECUTE FUNCTION gov_indicator_approved_is_frozen();

CREATE TABLE IF NOT EXISTS gov_indicator_versions (
  indicator_id  text NOT NULL REFERENCES gov_indicators(id) ON DELETE CASCADE,
  version       integer NOT NULL,
  snapshot      jsonb NOT NULL,          -- the codebook entry as saved
  saved_by      text NOT NULL,
  saved_at      timestamptz NOT NULL DEFAULT now(),
  change_note   text,
  PRIMARY KEY (indicator_id, version)
);

CREATE TABLE IF NOT EXISTS gov_indicator_approvals (
  id              bigserial PRIMARY KEY,
  indicator_id    text NOT NULL REFERENCES gov_indicators(id) ON DELETE RESTRICT,
  version         integer NOT NULL,
  decision        text NOT NULL CHECK (decision IN ('approved','withdrawn')),
  staff_id        uuid NOT NULL REFERENCES staff_users(id),
  staff_name      text NOT NULL,
  staff_role      text NOT NULL,
  decided_at      timestamptz NOT NULL DEFAULT now(),
  methodology_ref text NOT NULL CHECK (btrim(methodology_ref) <> ''),
  note            text,
  FOREIGN KEY (indicator_id, version) REFERENCES gov_indicator_versions(indicator_id, version)
);
CREATE INDEX IF NOT EXISTS gov_indicator_approvals_idx ON gov_indicator_approvals (indicator_id, decided_at);

-- The record of decisions is append-only.
CREATE OR REPLACE FUNCTION gov_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'The record of researcher decisions is append-only. (gov_append_only)' USING ERRCODE = '23514', CONSTRAINT = 'gov_append_only';
END $$;
DROP TRIGGER IF EXISTS gov_indicator_approvals_append_only ON gov_indicator_approvals;
CREATE TRIGGER gov_indicator_approvals_append_only BEFORE UPDATE OR DELETE ON gov_indicator_approvals FOR EACH ROW EXECUTE FUNCTION gov_append_only();

CREATE TABLE IF NOT EXISTS gov_observations (
  id                  bigserial PRIMARY KEY,
  indicator_id        text NOT NULL REFERENCES gov_indicators(id) ON DELETE RESTRICT,
  indicator_version   integer NOT NULL,
  jurisdiction        text NOT NULL REFERENCES countries(code),
  period              text NOT NULL CHECK (period ~ '^[0-9]{4}(-[0-9]{2}(-[0-9]{2})?)?$'),    -- the year (or date) the observation describes
  as_of               text CHECK (as_of IS NULL OR as_of ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),     -- the date the status was last confirmed in a source
  value_status        text NOT NULL CHECK (value_status IN ('value','not_collected','not_applicable','no_evidence_found')),
  value_code          text,
  value_number        numeric,
  value_currency      text CHECK (value_currency IS NULL OR value_currency ~ '^[A-Z]{3}$'),
  value_date          text CHECK (value_date IS NULL OR value_date ~ '^[0-9]{4}(-[0-9]{2}(-[0-9]{2})?)?$'),
  value_text          text,
  source_url          text,
  source_title        text,
  source_publisher    text,
  evidence_quote      text CHECK (evidence_quote IS NULL OR length(evidence_quote) <= 1500),
  evidence_refs       jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(evidence_refs) = 'array'),   -- the platform's published records the value rests on
  coding_note         text,
  search_note         text,             -- "no evidence found": which sources were searched, with which terms
  searched_on         text CHECK (searched_on IS NULL OR searched_on ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  review_state        text NOT NULL CHECK (review_state IN ('proposed','confirmed','rejected','withdrawn')),
  origin              text NOT NULL CHECK (origin = 'person' OR origin ~ '^derived:[a-z_]+$'),
  created_by          text NOT NULL,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  confirmed_by_staff  uuid REFERENCES staff_users(id),
  confirmed_by_name   text,
  confirmed_at        timestamptz,
  decision_note       text,             -- internal: why a proposal was rejected, withdrawn or changed
  recheck_reason      text,             -- internal: set when the platform's data no longer gives the confirmed derived value
  CONSTRAINT gov_obs_value_with_source_and_evidence CHECK (value_status <> 'value' OR (num_nonnulls(value_code, value_number, value_date, value_text) = 1
    AND source_url IS NOT NULL AND (evidence_quote IS NOT NULL OR jsonb_array_length(evidence_refs) > 0))),
  CONSTRAINT gov_obs_missing_has_no_value CHECK (value_status = 'value' OR num_nonnulls(value_code, value_number, value_currency, value_date, value_text) = 0),
  CONSTRAINT gov_obs_no_evidence_found_documented CHECK (value_status <> 'no_evidence_found' OR (search_note IS NOT NULL AND btrim(search_note) <> '' AND searched_on IS NOT NULL)),
  CONSTRAINT gov_obs_not_applicable_explained CHECK (value_status <> 'not_applicable' OR (coding_note IS NOT NULL AND btrim(coding_note) <> '')),
  CONSTRAINT gov_obs_confirmed_by_a_person CHECK (review_state <> 'confirmed' OR (confirmed_by_staff IS NOT NULL AND confirmed_by_name IS NOT NULL AND confirmed_at IS NOT NULL)),
  CONSTRAINT gov_obs_derived_states_a_value CHECK (origin = 'person' OR value_status = 'value')
);
-- One confirmed observation per indicator, jurisdiction and period; one open proposal per rule.
CREATE UNIQUE INDEX IF NOT EXISTS gov_observations_confirmed_uq ON gov_observations (indicator_id, jurisdiction, period) WHERE review_state = 'confirmed';
CREATE UNIQUE INDEX IF NOT EXISTS gov_observations_proposed_uq ON gov_observations (indicator_id, jurisdiction, period, origin) WHERE review_state = 'proposed';
CREATE INDEX IF NOT EXISTS gov_observations_jurisdiction_idx ON gov_observations (jurisdiction, indicator_id);

-- The value has the indicator's type: a code of its list, a whole count, an amount with its currency, a date, a text.
CREATE OR REPLACE FUNCTION gov_observation_matches_indicator() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE i record;
BEGIN
  SELECT value_type, allowed_values, version INTO i FROM gov_indicators WHERE id = NEW.indicator_id;
  IF NEW.indicator_version > i.version THEN
    RAISE EXCEPTION 'The observation names a version of the indicator that does not exist. (gov_observation_matches_indicator)' USING ERRCODE = '23514', CONSTRAINT = 'gov_observation_matches_indicator';
  END IF;
  IF NEW.value_status = 'value' AND NOT (
       (i.value_type = 'categorical' AND NEW.value_code IS NOT NULL AND EXISTS (SELECT 1 FROM jsonb_array_elements(i.allowed_values) v WHERE v->>'code' = NEW.value_code))
    OR (i.value_type = 'count' AND NEW.value_number IS NOT NULL AND NEW.value_number >= 0 AND NEW.value_number = trunc(NEW.value_number) AND NEW.value_currency IS NULL)
    OR (i.value_type = 'amount' AND NEW.value_number IS NOT NULL AND NEW.value_number >= 0 AND NEW.value_currency IS NOT NULL)
    OR (i.value_type = 'date' AND NEW.value_date IS NOT NULL)
    OR (i.value_type = 'text' AND NEW.value_text IS NOT NULL AND btrim(NEW.value_text) <> '')) THEN
    RAISE EXCEPTION 'The value does not have the indicator''s type (a code of its list, a whole count, an amount with its currency, a date or a text). (gov_observation_matches_indicator)'
      USING ERRCODE = '23514', CONSTRAINT = 'gov_observation_matches_indicator';
  END IF;
  IF NEW.value_currency IS NOT NULL AND i.value_type <> 'amount' THEN
    RAISE EXCEPTION 'A currency belongs to an amount only. (gov_observation_matches_indicator)' USING ERRCODE = '23514', CONSTRAINT = 'gov_observation_matches_indicator';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS gov_observation_matches_indicator ON gov_observations;
CREATE TRIGGER gov_observation_matches_indicator BEFORE INSERT OR UPDATE ON gov_observations FOR EACH ROW EXECUTE FUNCTION gov_observation_matches_indicator();

-- Scoring support: a disabled framework. A methodology can be recorded and approved by a researcher; NOTHING computes
-- with it and nothing stores a score (no table, view or column for scores exists). The gate governance.scoring_enabled
-- (configuration centre, Super Administrator) is off.
CREATE TABLE IF NOT EXISTS gov_scoring_methodologies (
  id                 text PRIMARY KEY CHECK (id ~ '^[a-z0-9-]{3,60}$'),
  name               text NOT NULL,
  description        text NOT NULL,
  reference          text,                 -- the methodology document (publication, protocol)
  indicator_ids      text[] NOT NULL DEFAULT '{}',
  status             text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','withdrawn')),
  approved_by_staff  uuid REFERENCES staff_users(id),
  approved_by_name   text,
  approved_at        timestamptz,
  created_by         text NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT gov_methodology_approved_by_a_person CHECK (status <> 'approved' OR (approved_by_staff IS NOT NULL AND approved_by_name IS NOT NULL AND approved_at IS NOT NULL
    AND reference IS NOT NULL AND btrim(reference) <> ''))
);

-- THE public rule, in one place: confirmed by a person, the indicator approved, coded under its approved version, the
-- dataset in development (a planned or retired dataset publishes nothing).
CREATE OR REPLACE VIEW gov_public_observations AS
  SELECT o.id, o.indicator_id, o.indicator_version, o.jurisdiction, o.period, o.as_of, o.value_status, o.value_code, o.value_number, o.value_currency, o.value_date, o.value_text,
         o.source_url, o.source_title, o.source_publisher, o.evidence_quote, o.evidence_refs, o.coding_note, o.search_note, o.searched_on, o.origin, o.confirmed_at
  FROM gov_observations o
  JOIN gov_indicators i ON i.id = o.indicator_id
  JOIN ds_datasets d ON d.id = 'governance-implementation'
  WHERE o.review_state = 'confirmed' AND i.status = 'approved' AND o.indicator_version = i.approved_version AND d.status = 'in_development';

-- The dataset leaves 'planned' (admin workspace, API and unlisted pages exist) but stays NOT public: not listed by
-- GET /v1/datasets, pages not linked, until the owner approves their wording and the listing (migration-plan M3.27 [COPY]).
-- Licence per the owner's decision of 18 Nov 2026 (CC BY 4.0 for aipolicy's own work: the codebook and the coding).
UPDATE ds_datasets SET status = 'in_development', public = false,
  update_frequency = 'irregular',
  licence = coalesce(licence, 'CC-BY-4.0'), licence_name = coalesce(licence_name, 'Creative Commons Attribution 4.0 International'),
  licence_url = coalesce(licence_url, 'https://creativecommons.org/licenses/by/4.0/'),
  licence_scope = coalesce(licence_scope, $t$aipolicy's own work in this observatory (the indicator codebook and the coding of observations) is available under CC BY 4.0 — reuse with credit to aipolicy. Laws, official pages and reports cited as evidence remain their authors' and keep their own terms.$t$),
  citation = coalesce(citation, $t$aipolicy ({year}). AI Governance Implementation Observatory, {edition}. A Swiss-based research project. https://aipolicy.ai/governance-implementation/ (accessed {accessed}).$t$),
  methodology_url = coalesce(methodology_url, '/governance-implementation/codebook/'), page_url = coalesce(page_url, '/governance-implementation/'), api_url = coalesce(api_url, '/v1/governance-implementation'),
  record_unit = 'observation', updated_by = 'migration 145', updated_at = now()
WHERE id = 'governance-implementation' AND status = 'planned';
