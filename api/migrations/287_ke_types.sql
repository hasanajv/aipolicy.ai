-- aipolicy 2.0, Phase 2, WP2.2 — entity and relationship types of the knowledge graph (docs/KNOWLEDGE-ENGINE.md §3;
-- spec Pillar 3 "Knowledge graph": countries, governments, regulators, international organisations, companies, AI models,
-- research institutions, researchers, publications, legislation, standards, incidents, enforcement decisions, AI systems,
-- risks, policies, technologies).
--
--   ent_types       the canonical entity types as a TABLE (was a CHECK list in migration 046), so a later type is one
--                   INSERT. The thirteen existing codes are kept unchanged; added: GOV, REG, IO, RINST, PERS, RISK, POL,
--                   TECH. ent_entities.type now references this table (same values allowed as before, plus the new ones).
--   ke_categories   the graph's node categories: the seventeen of Pillar 3 plus three the data needs that the list does
--                   not name (other organisations, assessments and evaluations, implementation evidence/indicators). Which
--                   node falls in which category is a fixed rule over the data (view ke_nodes, migration 288).
--   rel_types       eight more relation types (in_brief = false; the brief's thirteen are unchanged).
--
-- No AI. Nothing is merged or re-typed: existing entities keep their type. Rollback (in this order):
--   ALTER TABLE ent_entities DROP CONSTRAINT ent_entities_type_fk;
--   ALTER TABLE ent_entities ADD CONSTRAINT ent_entities_type_check CHECK (type IN ('CTRY','JUR','AUTH','DEPT','INST','ORG','CO','SYS','MOD','LAW','STD','CASE','PUB'));
--     (fails, as it should, while an entity of a new type exists)
--   DELETE FROM rel_types WHERE code IN (<the codes below>) — only while no relationship uses them; DROP TABLE ke_categories, ent_types.

CREATE TABLE IF NOT EXISTS ent_types (
  code         text PRIMARY KEY CHECK (code ~ '^[A-Z]{2,6}$'),
  label        text NOT NULL,
  description  text NOT NULL,
  since        text NOT NULL                                -- the migration that introduced it
);
INSERT INTO ent_types (code, label, description, since) VALUES
  ('CTRY', 'Country', 'A state in the countries reference list.', '046'),
  ('JUR', 'Jurisdiction', 'A sub-national, supranational or international jurisdiction.', '046'),
  ('AUTH', 'Public authority', 'A public authority named by a record.', '046'),
  ('DEPT', 'Department', 'A department or unit of an authority.', '046'),
  ('INST', 'Institution', 'An institution whose public-authority status is not coded.', '046'),
  ('ORG', 'Organisation', 'An organisation whose legal form is not established.', '046'),
  ('CO', 'Company', 'A company.', '046'),
  ('SYS', 'AI system', 'An AI or algorithmic system.', '046'),
  ('MOD', 'AI model', 'An AI model.', '046'),
  ('LAW', 'Law or regulation', 'A law, regulation or other legal instrument.', '046'),
  ('STD', 'Standard', 'A technical or management standard.', '046'),
  ('CASE', 'Legal case', 'A court or regulatory case.', '046'),
  ('PUB', 'Research publication', 'A research publication.', '046'),
  ('GOV', 'Government', 'A national or sub-national government as a whole.', '287'),
  ('REG', 'Regulator', 'A body with supervisory or enforcement powers over AI, data or markets.', '287'),
  ('IO', 'International organisation', 'An intergovernmental or international organisation.', '287'),
  ('RINST', 'Research institution', 'A university, research institute or laboratory.', '287'),
  ('PERS', 'Researcher or named person', 'A person named in a published bibliographic or official record (never from a confidential report).', '287'),
  ('RISK', 'Risk or type of harm', 'A risk or type of harm from a published coding vocabulary of a database.', '287'),
  ('POL', 'Policy', 'A policy instrument (strategy, plan, guideline) as an entity.', '287'),
  ('TECH', 'Technology', 'A technology from a published coding vocabulary of a database.', '287')
ON CONFLICT (code) DO NOTHING;

-- Replace the CHECK list of migration 046 by a reference to the table (the allowed values only grow).
DO $$
DECLARE c text;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint WHERE conrelid = 'ent_entities'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%CTRY%' AND pg_get_constraintdef(oid) LIKE '%PUB%' LOOP
    EXECUTE format('ALTER TABLE ent_entities DROP CONSTRAINT %I', c);
  END LOOP;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ent_entities_type_fk') THEN
    ALTER TABLE ent_entities ADD CONSTRAINT ent_entities_type_fk FOREIGN KEY (type) REFERENCES ent_types(code);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS ke_categories (
  code        text PRIMARY KEY,
  position    integer NOT NULL,
  label       text NOT NULL,                 -- admin / API label (DRAFT wording)
  in_pillar3  boolean NOT NULL,              -- one of the seventeen node kinds Pillar 3 names
  rule        text NOT NULL                  -- which nodes fall in it, in words (the rule itself: view ke_nodes, migration 288)
);
INSERT INTO ke_categories (code, position, label, in_pillar3, rule) VALUES
  ('countries', 1, 'Countries and jurisdictions', true, 'Country entities (CTRY) and top-level jurisdictions (JUR without a parent: EU, international).'),
  ('governments', 2, 'Governments and public bodies', true, 'GOV, sub-national JUR and DEPT entities; public authorities (AUTH) not identified as regulators; Law & Standards institutions of type ministry.'),
  ('regulators', 3, 'Regulators', true, 'REG entities; any entity named as the authority of an enforcement record or as a regulatory accountability body; Law & Standards institutions recorded with supervisory or enforcement powers ("yes") or a regulator type.'),
  ('international_organisations', 4, 'International organisations', true, 'IO entities; authorities, institutions and organisations whose country is EU or INT.'),
  ('companies', 5, 'Companies', true, 'Company entities (CO).'),
  ('ai_models', 6, 'AI models', true, 'AI model entities (MOD).'),
  ('research_institutions', 7, 'Research institutions', true, 'RINST entities.'),
  ('researchers', 8, 'Researchers', true, 'PERS entities.'),
  ('publications', 9, 'Publications', true, 'PUB entities.'),
  ('legislation', 10, 'Legislation', true, 'LAW entities; Law & Standards records of class legal (not standards) and treaties.'),
  ('standards', 11, 'Standards', true, 'STD entities; Law & Standards records of type standard or standardisation.'),
  ('incidents', 12, 'Incidents', true, 'AI Incident Map cases.'),
  ('enforcement_decisions', 13, 'Enforcement decisions', true, 'Enforcement & Litigation records; legal case entities (CASE).'),
  ('ai_systems', 14, 'AI systems', true, 'AI system entities (SYS); Algorithm Register entries.'),
  ('risks', 15, 'Risks', true, 'RISK entities (types of harm from the Incident Map codebook).'),
  ('policies', 16, 'Policies', true, 'POL entities; Law & Standards records of class policy and agreements other than treaties.'),
  ('technologies', 17, 'Technologies', true, 'TECH entities (technologies the official registers state).'),
  ('organisations', 18, 'Other organisations', false, 'Organisations (ORG) and institutions (INST) not identified as anything more specific.'),
  ('assessments_and_evaluations', 19, 'Impact assessments and evaluations', false, 'Impact Assessment and Evaluation & Audit records.'),
  ('implementation', 20, 'Implementation evidence and indicators', false, 'Standards Implementation and Accountability & Remedy records; Governance Implementation observations.')
ON CONFLICT (code) DO NOTHING;

-- More relation types (none of them is one of the brief's thirteen). Inverse labels read from the other end.
INSERT INTO rel_types (code, in_brief, family, family_reverse, is_symmetric, label, inverse_label, description) VALUES
  ('DEVELOPED_BY', false, 'PROVIDES', true, false, 'Developed by', 'Developed', 'An AI model or system is developed by an organisation.'),
  ('RELEASED', false, 'PROVIDES', false, false, 'Released', 'Released by', 'An organisation released an AI model or system.'),
  ('EVALUATED_BY', false, 'HAS_EVALUATION', true, false, 'Evaluated by', 'Evaluated', 'An evaluation record names the organisation that carried out the evaluation.'),
  ('ADDRESSES_RISK', false, 'RELATES_TO', false, false, 'Addresses the risk', 'Risk addressed by', 'A law, policy or standard addresses a risk.'),
  ('DOCUMENTS_HARM', false, 'RELATES_TO', false, false, 'Documents the harm', 'Harm documented in', 'An incident record documents a type of harm (the database''s own coding).'),
  ('USES_TECHNOLOGY', false, 'RELATES_TO', false, false, 'Uses the technology', 'Technology used in', 'A system record states the technology it uses (stated by its official register).'),
  ('DERIVED_FROM', false, 'RELATES_TO', false, false, 'Compiled from', 'Source record of', 'A record was compiled from a record of another database (its recorded origin).'),
  ('DESCRIBED_BY', false, NULL, false, false, 'Described by the record', 'Describes the entity', 'A canonical entity is the subject of a dataset record (identity, not a relation between two things).')
ON CONFLICT (code) DO NOTHING;

-- Governance Implementation observations can be the end of a relationship (cross-database duplicate decisions, 289).
INSERT INTO rel_end_types (code, dataset, label) VALUES ('gov_observations', 'governance-implementation', 'Governance Implementation observation')
ON CONFLICT (code) DO NOTHING;
