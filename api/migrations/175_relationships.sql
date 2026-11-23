-- M5.1 Typed relationships across every dataset (brief §5; docs/INTELLIGENCE.md §9).
--
-- ONE relationship layer for Law & Standards records and institutions, Algorithm Register entries, Incident Map cases,
-- every observatory record, research outputs and the canonical entities:
--
--   rel_types           the vocabulary: the brief's relation types (USES, PROVIDES, PUBLISHED, ASSOCIATED_WITH,
--                       ADDRESSED_BY, REGULATES, APPLIES_TO, HAS_ASSESSMENT, HAS_EVALUATION, AWARDED, INVESTIGATES,
--                       RELATES_TO, APPLIES_IN) and the more specific types the datasets already use (ASSESSES,
--                       EVALUATES, AMENDS, SAME_SYSTEM …), each mapped to the brief's type it belongs to. A table, not a
--                       CHECK list, so a later type is one INSERT and no shared constraint has to be rebuilt.
--   rel_end_types       the kinds of record a relationship can join (one row per table), with their dataset.
--   rel_native_types    how each existing link table's own relation value maps to the vocabulary (kept verbatim too).
--   rel_relationships   relationships made in this layer: relation, the two ends, direction, basis (a rule, with its
--                       name and version, or a person), risk, status proposed → confirmed / rejected by a PERSON (staff
--                       account, name, time, reason). The database refuses a decided row without a staff account: a rule
--                       or a job can only propose (never auto-confirmed).
--   rel_evidence        the evidence of a relationship: document, passage, claim, address, quotation, what it shows.
--   rel_decisions       every decision taken through this layer, for ANY origin, append-only (refused UPDATE/DELETE/
--                       TRUNCATE), with a snapshot of what was decided.
--   rel_all             the UNIFIED VIEW: rel_relationships + the existing link tables, which stay where they are because
--                       their own screens, public pages and tests write and read them:
--                         obs_links                  observatory record → any record (migration 066 and later)
--                         dd_links                   'same_system' / 'related' decided in duplicate review (095)
--                         research_output_links      research output → Evaluation record (161)
--                         intel_relationships        Law & Standards record → record (017)
--                         intel_record_institutions  Law & Standards institution → record, by role (017)
--                       Nothing is copied, so nothing can drift: a link changed in its own screen is changed here at once.
--                       Each row keeps its origin, its origin id and its native relation value.
--
-- Additive and idempotent: no existing table, constraint or row changes. Rollback: DROP VIEW rel_all; DROP TABLE
-- rel_decisions, rel_evidence, rel_relationships, rel_native_types, rel_end_types, rel_types; DROP FUNCTION
-- aip_rel_decisions_refuse().

CREATE TABLE IF NOT EXISTS rel_types (
  code            text PRIMARY KEY CHECK (code ~ '^[A-Z][A-Z_]{1,40}$'),
  in_brief        boolean NOT NULL,                     -- one of the brief's §5 relation types
  family          text,                                 -- the brief's type this one belongs to (itself for a brief type); NULL: an identity link (SAME_SYSTEM), not a relation between two things
  family_reverse  boolean NOT NULL DEFAULT false,       -- the brief's type reads the other way round (ASSESSES: the system HAS_ASSESSMENT the assessment)
  is_symmetric    boolean NOT NULL DEFAULT false,       -- no direction (RELATES_TO, SAME_SYSTEM): stored with the smaller end first
  label           text NOT NULL,                        -- admin labels (internal; public labels stay in the intelligence module's wording file)
  inverse_label   text NOT NULL,
  description     text NOT NULL
);

INSERT INTO rel_types (code, in_brief, family, family_reverse, is_symmetric, label, inverse_label, description) VALUES
  ('USES', true, 'USES', false, false, 'Uses', 'Used by', 'An organisation or authority uses an AI system.'),
  ('PROVIDES', true, 'PROVIDES', false, false, 'Provides', 'Provided by', 'An organisation develops or supplies an AI system.'),
  ('PUBLISHED', true, 'PUBLISHED', false, false, 'Published', 'Published by', 'An institution published a record (a law, a standard, an assessment).'),
  ('ASSOCIATED_WITH', true, 'ASSOCIATED_WITH', false, true, 'Associated with', 'Associated with', 'Two things are associated as the evidence states, without a more specific type.'),
  ('ADDRESSED_BY', true, 'ADDRESSED_BY', false, false, 'Addressed by', 'Addresses', 'An incident or concern is addressed by an action or decision.'),
  ('REGULATES', true, 'REGULATES', false, false, 'Regulates', 'Regulated by', 'An authority or law regulates an organisation, system or activity.'),
  ('APPLIES_TO', true, 'APPLIES_TO', false, false, 'Applies to', 'Subject to', 'A law, standard or decision applies to something.'),
  ('HAS_ASSESSMENT', true, 'HAS_ASSESSMENT', false, false, 'Has an impact assessment', 'Impact assessment of', 'A system or procurement has an impact assessment.'),
  ('HAS_EVALUATION', true, 'HAS_EVALUATION', false, false, 'Has an evaluation', 'Evaluation of', 'A system has an evaluation or audit.'),
  ('AWARDED', true, 'AWARDED', false, false, 'Awarded', 'Awarded by', 'A procuring body awarded a contract to a supplier.'),
  ('INVESTIGATES', true, 'INVESTIGATES', false, false, 'Investigates', 'Investigated in', 'An authority or proceeding investigates something.'),
  ('RELATES_TO', true, 'RELATES_TO', false, true, 'Related to', 'Related to', 'Two records are related, as the evidence states.'),
  ('APPLIES_IN', true, 'APPLIES_IN', false, false, 'Applies in', 'Jurisdiction of', 'Something applies in a jurisdiction.'),
  -- types the observatories already use (obs_links)
  ('APPLIES', false, 'APPLIES_TO', false, false, 'Applies', 'Applied in', 'An enforcement record applies a law (obs_links).'),
  ('ASSESSES', false, 'HAS_ASSESSMENT', true, false, 'Assesses', 'Assessed in', 'An impact assessment assesses a system (obs_links).'),
  ('EVALUATES', false, 'HAS_EVALUATION', true, false, 'Evaluates', 'Evaluated in', 'An evaluation evaluates a system (obs_links, research outputs).'),
  ('CONCERNS_STANDARD', false, 'RELATES_TO', false, false, 'Concerns the standard', 'Implementation evidence', 'Implementation evidence concerns a standard (obs_links).'),
  ('REFERENCED_IN_LAW', false, 'RELATES_TO', false, false, 'Referenced in the law', 'References', 'A standard is referenced in a law (obs_links).'),
  ('HAS_LEGAL_BASIS', false, 'RELATES_TO', false, false, 'Legal basis', 'Provides the legal basis for', 'A mechanism has its legal basis in a law (obs_links).'),
  -- identity (duplicate review): two source entries of one system
  ('SAME_SYSTEM', false, NULL, false, true, 'Same system as', 'Same system as', 'Two Algorithm Register entries describe one system (decided by a person in duplicate review).'),
  -- Law & Standards relationships between records (intel_relationships)
  ('AMENDS', false, 'RELATES_TO', false, false, 'Amends', 'Amended by', 'A legal record amends another.'),
  ('IMPLEMENTS', false, 'RELATES_TO', false, false, 'Implements', 'Implemented by', 'A record implements another.'),
  ('REPLACES', false, 'RELATES_TO', false, false, 'Replaces', 'Replaced by', 'A record replaces another.'),
  ('SUPERSEDES', false, 'RELATES_TO', false, false, 'Supersedes', 'Superseded by', 'A record supersedes another.'),
  ('REFERS_TO', false, 'RELATES_TO', false, false, 'Refers to', 'Referred to by', 'A record refers to another.'),
  ('IMPLEMENTS_AGREEMENT', false, 'RELATES_TO', false, false, 'Implements the agreement', 'Agreement implemented by', 'A record implements an international agreement.'),
  ('UPDATES', false, 'RELATES_TO', false, false, 'Updates', 'Updated by', 'A record updates another.'),
  ('CONSULTATION_FOR', false, 'RELATES_TO', false, false, 'Consultation for', 'Consulted on in', 'A consultation for a record.'),
  ('ENFORCES', false, 'APPLIES_TO', false, false, 'Enforces', 'Enforced by', 'A decision or institution enforces a law.'),
  ('INTERPRETS', false, 'RELATES_TO', false, false, 'Interprets', 'Interpreted by', 'A record interprets another.'),
  -- Law & Standards institutions and the records they are named in (intel_record_institutions, by role)
  ('ISSUED', false, 'PUBLISHED', false, false, 'Issued', 'Issued by', 'An institution issued a record.'),
  ('RESPONSIBLE_FOR', false, 'ASSOCIATED_WITH', false, false, 'Responsible for', 'Responsibility of', 'An institution is responsible for a record.'),
  ('SUPERVISES', false, 'REGULATES', false, false, 'Supervises', 'Supervised by', 'An institution supervises what a record governs.'),
  ('CONSULTED_ON', false, 'ASSOCIATED_WITH', false, false, 'Consulted on', 'Consulted', 'An institution was consulted on a record.'),
  -- research outputs → Evaluation records (research_output_links)
  ('DISCUSSES', false, 'RELATES_TO', false, false, 'Discusses', 'Discussed in', 'A research output discusses a record.'),
  ('CITES', false, 'RELATES_TO', false, false, 'Cites', 'Cited in', 'A research output cites a record.'),
  ('REPLICATES', false, 'RELATES_TO', false, false, 'Replicates', 'Replicated in', 'A research output replicates an evaluation.'),
  ('USES_DATA', false, 'RELATES_TO', false, false, 'Uses data of', 'Data used in', 'A research output uses the data of a record.')
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS rel_end_types (
  code     text PRIMARY KEY,                             -- the table holding the record
  dataset  text,                                         -- ds_datasets id; NULL: the record's own dataset column (obs_records) or not a dataset (entities)
  label    text NOT NULL
);
INSERT INTO rel_end_types (code, dataset, label) VALUES
  ('im_cases', 'incident-map', 'Incident Map case'),
  ('intel_records', 'law-and-standards', 'Law & Standards record'),
  ('intel_institutions', 'law-and-standards', 'Law & Standards institution'),
  ('algo_systems', 'algorithm-register', 'Algorithm Register entry'),
  ('obs_records', NULL, 'Observatory record'),
  ('research_outputs', NULL, 'Research output'),
  ('ent_entities', NULL, 'Canonical entity')
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS rel_native_types (
  origin    text NOT NULL,                               -- the link table
  native    text NOT NULL,                               -- its own relation value, verbatim
  relation  text NOT NULL REFERENCES rel_types(code),
  PRIMARY KEY (origin, native)
);
INSERT INTO rel_native_types (origin, native, relation) VALUES
  ('obs_links', 'RELATES_TO', 'RELATES_TO'), ('obs_links', 'ADDRESSED_BY', 'ADDRESSED_BY'), ('obs_links', 'INVESTIGATES', 'INVESTIGATES'),
  ('obs_links', 'APPLIES', 'APPLIES'), ('obs_links', 'HAS_ASSESSMENT', 'HAS_ASSESSMENT'), ('obs_links', 'ASSESSES', 'ASSESSES'),
  ('obs_links', 'EVALUATES', 'EVALUATES'), ('obs_links', 'CONCERNS_STANDARD', 'CONCERNS_STANDARD'), ('obs_links', 'REFERENCED_IN_LAW', 'REFERENCED_IN_LAW'),
  ('obs_links', 'HAS_LEGAL_BASIS', 'HAS_LEGAL_BASIS'),
  ('dd_links', 'related', 'RELATES_TO'), ('dd_links', 'same_system', 'SAME_SYSTEM'),
  ('research_output_links', 'discusses', 'DISCUSSES'), ('research_output_links', 'cites', 'CITES'), ('research_output_links', 'evaluates', 'EVALUATES'),
  ('research_output_links', 'replicates', 'REPLICATES'), ('research_output_links', 'uses_data', 'USES_DATA'),
  ('intel_relationships', 'amends', 'AMENDS'), ('intel_relationships', 'implements', 'IMPLEMENTS'), ('intel_relationships', 'replaces', 'REPLACES'),
  ('intel_relationships', 'supersedes', 'SUPERSEDES'), ('intel_relationships', 'refers_to', 'REFERS_TO'), ('intel_relationships', 'implements_agreement', 'IMPLEMENTS_AGREEMENT'),
  ('intel_relationships', 'updates', 'UPDATES'), ('intel_relationships', 'consultation_for', 'CONSULTATION_FOR'), ('intel_relationships', 'enforces', 'ENFORCES'),
  ('intel_relationships', 'interprets', 'INTERPRETS'), ('intel_relationships', 'related', 'RELATES_TO'),
  ('intel_record_institutions', 'issuer', 'ISSUED'), ('intel_record_institutions', 'responsible', 'RESPONSIBLE_FOR'), ('intel_record_institutions', 'supervisor', 'SUPERVISES'),
  ('intel_record_institutions', 'enforcer', 'ENFORCES'), ('intel_record_institutions', 'consulted', 'CONSULTED_ON')
ON CONFLICT (origin, native) DO NOTHING;

CREATE TABLE IF NOT EXISTS rel_relationships (
  id                bigserial PRIMARY KEY,
  relation          text NOT NULL REFERENCES rel_types(code),
  from_type         text NOT NULL REFERENCES rel_end_types(code),
  from_id           text NOT NULL CHECK (btrim(from_id) <> ''),
  to_type           text NOT NULL REFERENCES rel_end_types(code),
  to_id             text NOT NULL CHECK (btrim(to_id) <> ''),
  directed          boolean NOT NULL DEFAULT true,       -- false for a symmetric type (stored with the smaller end first)
  basis             text NOT NULL CHECK (basis IN ('rule','person')),
  rule              text,                                -- basis 'rule': the rule's code (register_public_body …)
  rules_version     integer,
  risk              text NOT NULL DEFAULT 'standard' CHECK (risk IN ('low','standard')),   -- 'low': may be decided in a batch
  status            text NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed','confirmed','rejected')),
  note              text CHECK (note IS NULL OR length(note) <= 2000),
  proposed_by       text NOT NULL,                       -- a person's name, or 'rule: <code>'
  proposed_at       timestamptz NOT NULL DEFAULT now(),
  decided_by        text,                                -- the person who confirmed or rejected it
  decided_by_staff  uuid REFERENCES staff_users(id),
  decided_at        timestamptz,
  decision_reason   text CHECK (decision_reason IS NULL OR length(decision_reason) <= 2000),
  gone_at           timestamptz,                         -- a proposal its rule no longer makes (the source changed); kept, out of the review list
  updated_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (relation, from_type, from_id, to_type, to_id),
  CHECK (NOT (from_type = to_type AND from_id = to_id)),
  CHECK ((status = 'proposed') = (decided_by IS NULL AND decided_at IS NULL)),
  -- never auto-confirmed: a decision needs a staff account (a person), and a reason
  CONSTRAINT rel_decided_by_a_person CHECK (status = 'proposed' OR (decided_by_staff IS NOT NULL AND decision_reason IS NOT NULL AND btrim(decision_reason) <> '')),
  CHECK (basis = 'person' OR rule IS NOT NULL),
  CHECK (risk = 'standard' OR basis = 'rule')
);
CREATE INDEX IF NOT EXISTS rel_relationships_from_idx ON rel_relationships (from_type, from_id);
CREATE INDEX IF NOT EXISTS rel_relationships_to_idx ON rel_relationships (to_type, to_id);
CREATE INDEX IF NOT EXISTS rel_relationships_status_idx ON rel_relationships (status, relation) WHERE gone_at IS NULL;

CREATE TABLE IF NOT EXISTS rel_evidence (
  id               bigserial PRIMARY KEY,
  relationship_id  bigint NOT NULL REFERENCES rel_relationships(id) ON DELETE CASCADE,
  document_id      uuid REFERENCES doc_documents(id) ON DELETE SET NULL,
  passage_id       bigint REFERENCES doc_passages(id) ON DELETE SET NULL,
  claim_id         bigint REFERENCES ev_claims(id) ON DELETE SET NULL,
  url              text,
  quotation        text CHECK (quotation IS NULL OR length(quotation) <= 4000),
  location         text,                                 -- page, section, field
  what             text NOT NULL,                        -- what this evidence shows, in words
  added_by         text NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  CHECK (document_id IS NOT NULL OR claim_id IS NOT NULL OR passage_id IS NOT NULL OR url IS NOT NULL OR quotation IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS rel_evidence_rel_idx ON rel_evidence (relationship_id);

CREATE TABLE IF NOT EXISTS rel_decisions (
  id                bigserial PRIMARY KEY,
  rel_key           text NOT NULL,                       -- the key in rel_all (rel:<id>, obs:<id>, rol:<id> …)
  origin            text NOT NULL,
  decision          text NOT NULL CHECK (decision IN ('confirmed','rejected','reopened')),
  reason            text NOT NULL CHECK (btrim(reason) <> '' AND length(reason) <= 2000),
  decided_by        text NOT NULL,
  decided_by_staff  uuid NOT NULL REFERENCES staff_users(id),
  batch_id          uuid,                                -- a batch decision: every row of the batch shares it
  snapshot          jsonb NOT NULL DEFAULT '{}',         -- the relationship as it was decided (ends, relation, basis, evidence)
  decided_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rel_decisions_key_idx ON rel_decisions (rel_key, id DESC);

CREATE OR REPLACE FUNCTION aip_rel_decisions_refuse() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'the relationship decisions record is append-only: % on % is refused', TG_OP, TG_TABLE_NAME USING ERRCODE = 'insufficient_privilege';
END $$;
DROP TRIGGER IF EXISTS rel_decisions_no_change ON rel_decisions;
CREATE TRIGGER rel_decisions_no_change BEFORE UPDATE OR DELETE ON rel_decisions FOR EACH ROW EXECUTE FUNCTION aip_rel_decisions_refuse();
DROP TRIGGER IF EXISTS rel_decisions_no_truncate ON rel_decisions;
CREATE TRIGGER rel_decisions_no_truncate BEFORE TRUNCATE ON rel_decisions FOR EACH STATEMENT EXECUTE FUNCTION aip_rel_decisions_refuse();

-- ------------------------------------------------------------------ the unified view
-- Columns: key, origin, origin_id, relation (vocabulary), native_relation (the origin's own value), directed, from_type,
-- from_id, to_type, to_id, basis (rule | person), basis_detail (the origin's own basis or rule), risk (low | standard),
-- status (proposed | confirmed | rejected), proposed_by, proposed_at, decided_by, decided_at, decision_reason, note,
-- document_id (the evidence document the origin records), decidable_here (decided in the relationships review list; the
-- others are decided in their own screen), gone (a proposal its rule no longer makes).
--
-- Status of the origins that have no proposed/confirmed state of their own, by fixed rules (never upgraded):
--   dd_links                    confirmed: a row exists only after a person decided the pair in duplicate review
--   intel_relationships         confirmed only when 'published' and created by a staff account's name; else proposed
--   intel_record_institutions   confirmed only when the record was verified by a staff account's name (a bulk snapshot
--                               publication is not a person's review); else proposed
CREATE OR REPLACE VIEW rel_all AS
  SELECT 'rel:' || r.id AS key, 'rel_relationships'::text AS origin, r.id::text AS origin_id, r.relation, r.relation AS native_relation, r.directed,
    r.from_type, r.from_id, r.to_type, r.to_id, r.basis, coalesce(r.rule || coalesce(' v' || r.rules_version, ''), 'person') AS basis_detail, r.risk, r.status,
    r.proposed_by, r.proposed_at, r.decided_by, r.decided_at, r.decision_reason, r.note,
    (SELECT e.document_id FROM rel_evidence e WHERE e.relationship_id = r.id AND e.document_id IS NOT NULL ORDER BY e.id LIMIT 1) AS document_id,
    true AS decidable_here, r.gone_at IS NOT NULL AS gone
  FROM rel_relationships r
  UNION ALL
  SELECT 'obs:' || l.id, 'obs_links', l.id::text, coalesce(m.relation, 'RELATES_TO'), l.relation, NOT coalesce(t.is_symmetric, false),
    'obs_records', l.record_id, l.target_type, l.target_id, CASE WHEN l.basis = 'person' THEN 'person' ELSE 'rule' END, l.basis,
    CASE WHEN l.basis = 'seed_origin' THEN 'low' ELSE 'standard' END, l.state,
    l.created_by, l.created_at,
    CASE WHEN l.state = 'proposed' THEN NULL ELSE coalesce(d.decided_by, l.confirmed_by) END,
    CASE WHEN l.state = 'proposed' THEN NULL ELSE d.decided_at END,
    CASE WHEN l.state = 'proposed' THEN NULL ELSE d.reason END, l.note, l.document_id, true, false
  FROM obs_links l
  LEFT JOIN rel_native_types m ON m.origin = 'obs_links' AND m.native = l.relation
  LEFT JOIN rel_types t ON t.code = m.relation
  LEFT JOIN LATERAL (SELECT x.decided_by, x.decided_at, x.reason FROM rel_decisions x WHERE x.rel_key = 'obs:' || l.id ORDER BY x.id DESC LIMIT 1) d ON true
  UNION ALL
  SELECT 'dd:' || k.subject_type || ':' || k.left_id || ':' || k.right_id, 'dd_links', k.subject_type || ':' || k.left_id || ':' || k.right_id,
    coalesce(m.relation, 'RELATES_TO'), k.relation, false, k.subject_type, k.left_id, k.subject_type, k.right_id,
    CASE WHEN k.candidate_id IS NULL THEN 'person' ELSE 'rule' END, CASE WHEN k.candidate_id IS NULL THEN 'person' ELSE 'duplicate review pair ' || k.candidate_id END,
    'standard', 'confirmed', coalesce((SELECT 'rule: dedup engine v' || c.rules_version FROM dd_candidates c WHERE c.id = k.candidate_id), k.created_by),
    coalesce((SELECT c.first_seen_at FROM dd_candidates c WHERE c.id = k.candidate_id), k.created_at), k.created_by, k.created_at, k.note, NULL, NULL::uuid, false, false
  FROM dd_links k
  LEFT JOIN rel_native_types m ON m.origin = 'dd_links' AND m.native = k.relation
  UNION ALL
  SELECT 'rol:' || o.id, 'research_output_links', o.id::text, coalesce(m.relation, 'RELATES_TO'), o.relation, true,
    'research_outputs', o.output_id::text, 'obs_records', o.record_id, o.origin, coalesce(o.rule, 'person'), 'standard', o.state,
    o.proposed_by, o.proposed_at, o.decided_by, o.decided_at, o.decision_note, o.note, NULL::uuid, true, false
  FROM research_output_links o
  LEFT JOIN rel_native_types m ON m.origin = 'research_output_links' AND m.native = o.relation
  UNION ALL
  SELECT 'ilr:' || x.id, 'intel_relationships', x.id::text, coalesce(m.relation, 'RELATES_TO'), x.type, x.type <> 'related',
    'intel_records', x.from_id::text, 'intel_records', x.to_id::text,
    CASE WHEN s.person THEN 'person' ELSE 'rule' END, CASE WHEN s.person THEN 'person' ELSE 'Law & Standards pipeline (' || x.created_by || ')' END, 'standard',
    CASE WHEN x.state = 'published' AND s.person THEN 'confirmed' WHEN x.state = 'rejected' THEN 'rejected' ELSE 'proposed' END,
    x.created_by, x.created_at,
    CASE WHEN x.state = 'published' AND s.person THEN x.created_by END, CASE WHEN x.state = 'published' AND s.person THEN x.created_at END, NULL, x.note, NULL::uuid, false, false
  FROM intel_relationships x
  CROSS JOIN LATERAL (SELECT EXISTS (SELECT 1 FROM staff_users u WHERE u.name = x.created_by) AS person) s
  LEFT JOIN rel_native_types m ON m.origin = 'intel_relationships' AND m.native = x.type
  UNION ALL
  SELECT 'iri:' || i.record_id || ':' || i.institution_id || ':' || i.role, 'intel_record_institutions', i.record_id || ':' || i.institution_id || ':' || i.role,
    coalesce(m.relation, 'ASSOCIATED_WITH'), i.role, true, 'intel_institutions', i.institution_id::text, 'intel_records', i.record_id::text,
    'rule', 'recorded with the Law & Standards record', 'standard',
    CASE WHEN s.person THEN 'confirmed' ELSE 'proposed' END, coalesce(r.created_by, 'Law & Standards'), r.created_at,
    CASE WHEN s.person THEN r.verified_by END, CASE WHEN s.person THEN r.last_verified_at END, NULL, NULL, NULL::uuid, false, false
  FROM intel_record_institutions i
  JOIN intel_records r ON r.id = i.record_id
  CROSS JOIN LATERAL (SELECT EXISTS (SELECT 1 FROM staff_users u WHERE u.name = r.verified_by) AS person) s
  LEFT JOIN rel_native_types m ON m.origin = 'intel_record_institutions' AND m.native = i.role;
