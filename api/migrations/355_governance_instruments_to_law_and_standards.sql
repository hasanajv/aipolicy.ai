-- Databases vs observatories: the dividing rule (owner decision of 1 Dec 2026, docs/architecture/DECISIONS.md): "anything that
-- is a legal or official governance instrument lives in a database, once; an observatory may show it only as a view that
-- links back, never stores it again." This migration moves the two governance tracks of the AI Geopolitics observatory's
-- Strategic Measures (migration 313) into the Global AI Law & Standards Database, with NO data loss:
--
--   1. COMPUTE THRESHOLDS IN LAW → lpm_threshold_values: the threshold values of the AI Law Provision Matrix's
--      `systemic_risk_threshold` provision (docs/LAW-PROVISION-MATRIX.md), attached to the Law & Standards record of the
--      instrument (record_id) — and to its matrix law (law_id) where the law is coded. An instrument without a Law & Standards
--      record gets a Law & Standards CANDIDATE through the normal intake (an intel_proposals row, status 'pending', decided by a
--      person in the verification queue); the value is attached to that proposal until it becomes a record (proposal_id).
--      One cell per law and provision stays the matrix's rule: a law with several thresholds (EO 14110: three) keeps them as
--      values of its one threshold provision.
--   2. EXPORT CONTROLS & CHIP MEASURES → Law & Standards records of the new subtypes `export_control` and `chip_policy`
--      (kind 'legal'; taxonomy.ts), each created as a CANDIDATE through intel_proposals with its official source and words as
--      evidence. A measure whose Law & Standards record already exists (BIS 2026-00789) is linked, not proposed again.
--   3. The moved observatory items are ARCHIVED (never deleted; obs_records.state = 'archived', state_reason says where they
--      went) and every move is listed in lsg_moves (old item → new store). Full copies of the rows before the move are kept in
--      ogm_measures_backup_355 and obs_records_backup_355.
--   4. From now on Strategic Measures holds only the observatory's own track, public AI investments (ogm_investments_only).
--   5. The Geopolitics observatory reads thresholds and export controls through two VIEWS over Law & Standards
--      (obsv_ls_thresholds, obsv_ls_export_controls): links back by record id, nothing stored again.
--
-- Verification carried across: the independent fact-check of 1 Dec 2026 (Fable 5.2: thresholds 6/6 confirmed; export
-- controls 15 kept after the corrections of migration-era §28b) is recorded on each value (verification) and proposal (checks).
-- Nothing is published here: every new row is a candidate (lpm_threshold_values.state 'candidate'; proposals 'pending').
-- Rollback: UPDATE obs_records o SET state = b.state, state_reason = b.state_reason FROM obs_records_backup_355 b WHERE o.id = b.id;
-- DROP TRIGGER ogm_investments_only ON ogm_measures; DROP VIEW obsv_ls_thresholds, obsv_ls_export_controls;
-- UPDATE intel_proposals SET status = 'superseded', decision_note = 'rollback of migration 355' WHERE extras->>'moved_by' = 'migration 355' AND status = 'pending';
-- (lpm_threshold_values and lsg_moves may stay: they reference, never replace.)

-- ------------------------------------------------------------------ backups (before any change)
CREATE TABLE IF NOT EXISTS ogm_measures_backup_355 AS SELECT * FROM ogm_measures WHERE false;
INSERT INTO ogm_measures_backup_355 SELECT m.* FROM ogm_measures m WHERE NOT EXISTS (SELECT 1 FROM ogm_measures_backup_355 b WHERE b.id = m.id);
CREATE TABLE IF NOT EXISTS obs_records_backup_355 AS SELECT id, dataset, key, title, state, state_reason, origin, origin_ref, created_at, updated_at FROM obs_records WHERE false;
INSERT INTO obs_records_backup_355 SELECT id, dataset, key, title, state, state_reason, origin, origin_ref, created_at, updated_at FROM obs_records o
  WHERE o.dataset = 'strategic-measures' AND NOT EXISTS (SELECT 1 FROM obs_records_backup_355 b WHERE b.id = o.id);

-- ------------------------------------------------------------------ threshold values of the Provision Matrix
CREATE TABLE IF NOT EXISTS lpm_threshold_values (
  id                 bigserial PRIMARY KEY,
  record_id          uuid REFERENCES intel_records(id) ON DELETE RESTRICT,        -- the instrument's Law & Standards record
  proposal_id        uuid REFERENCES intel_proposals(id) ON DELETE RESTRICT,      -- … or its pending Law & Standards candidate
  law_id             text REFERENCES lpm_laws(id) ON DELETE SET NULL,             -- the matrix law, where the instrument is coded
  provision_key      text NOT NULL DEFAULT 'systemic_risk_threshold',
  value_text         text NOT NULL,                                                -- as written ("10^25 floating-point operations …")
  value_log10        double precision NOT NULL,                                    -- 10^25 → 25 (one log scale for every threshold)
  unit               text NOT NULL CHECK (unit IN ('training_operations','operations_per_second','business_users','revenue','other')),
  triggers           text,                                                         -- what it triggers (our short words; the quote is the source's)
  article            text NOT NULL,
  quote              text NOT NULL,                                                -- the instrument's or its authority's exact words
  source_url         text NOT NULL CHECK (source_url ~ '^https://'),
  source_publisher   text,
  status             text CHECK (status IS NULL OR status IN ('in_force','applies_from','adopted','announced','guidance','revoked','rescinded')),
  status_quote       text,
  status_url         text,
  event_date         text CHECK (event_date IS NULL OR event_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'),
  effective_date     text CHECK (effective_date IS NULL OR effective_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'),
  date_basis         text,
  jurisdiction       text NOT NULL,
  title              text NOT NULL,                                                -- our neutral words ("EU AI Act — training-compute threshold …")
  verification       jsonb NOT NULL DEFAULT '{}',                                  -- e.g. {"fable_5_2": "confirmed", "checked_on": "2026-12-01"}
  state              text NOT NULL DEFAULT 'candidate' CHECK (state IN ('candidate','published','rejected','unpublished')),
  review_note        text,
  approved_by_staff  uuid REFERENCES staff_users(id),
  approved_by_name   text,
  approved_at        timestamptz,
  origin             text NOT NULL,                                                -- 'migration 355' | 'collector:<source id>' | 'manual'
  origin_key         text UNIQUE,                                                  -- stable key of a collected value (curated entry key)
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lpm_threshold_attached CHECK (record_id IS NOT NULL OR proposal_id IS NOT NULL),
  CONSTRAINT lpm_threshold_published_by_a_person CHECK (state <> 'published' OR (approved_by_staff IS NOT NULL AND approved_at IS NOT NULL AND record_id IS NOT NULL)),
  CONSTRAINT lpm_threshold_rejected_with_reason CHECK (state NOT IN ('rejected','unpublished') OR coalesce(btrim(review_note), '') <> ''),
  CONSTRAINT lpm_threshold_status_quoted CHECK (status IS NULL OR status NOT IN ('revoked','rescinded') OR (coalesce(btrim(status_quote), '') <> '' AND coalesce(btrim(status_url), '') <> ''))
);
CREATE INDEX IF NOT EXISTS lpm_threshold_values_record_idx ON lpm_threshold_values (record_id);
CREATE INDEX IF NOT EXISTS lpm_threshold_values_proposal_idx ON lpm_threshold_values (proposal_id);

-- Every move, old store → new store (no data loss, traceable both ways).
CREATE TABLE IF NOT EXISTS lsg_moves (
  obs_id         text PRIMARY KEY,                     -- the archived observatory item (GM-…)
  kind           text NOT NULL CHECK (kind IN ('threshold','export_control')),
  record_id      uuid REFERENCES intel_records(id),
  proposal_id    uuid REFERENCES intel_proposals(id),
  threshold_id   bigint REFERENCES lpm_threshold_values(id),
  moved_at       timestamptz NOT NULL DEFAULT now(),
  note           text
);

-- ------------------------------------------------------------------ 2. export controls & chip measures → proposals
-- (first, so that a threshold of the same instrument — the AI Diffusion rule — attaches to the same candidate)
INSERT INTO intel_proposals (target_type, action, target_id, country, kind, title, fields, extras, evidence, checks, confidence, impact, review_reasons, status)
SELECT 'record', 'create', NULL, CASE WHEN m.jurisdiction = 'EU' THEN 'EU' ELSE m.jurisdiction END, 'legal', m.instrument_title,
  jsonb_strip_nulls(jsonb_build_object('kind', 'legal', 'subtype', CASE WHEN m.measure_type = 'subsidy_industrial' THEN 'chip_policy' ELSE 'export_control' END,
    'title', m.instrument_title, 'status', CASE m.status WHEN 'in_force' THEN 'in_force' WHEN 'applies_from' THEN 'adopted' WHEN 'rescinded' THEN 'repealed' WHEN 'revoked' THEN 'repealed' ELSE NULL END,
    'published_on', CASE WHEN m.event_date ~ '^\d{4}-\d{2}-\d{2}$' THEN m.event_date END, 'in_force_on', CASE WHEN m.effective_date ~ '^\d{4}-\d{2}-\d{2}$' THEN m.effective_date END,
    'official_url', m.source_url, 'gazette_ref', CASE WHEN m.fr_document_number IS NOT NULL THEN 'Federal Register ' || m.fr_document_number END, 'summary', NULL)),
  jsonb_strip_nulls(jsonb_build_object('moved_by', 'migration 355', 'obs_id', m.id, 'fr_document_number', m.fr_document_number, 'measure_type', m.measure_type,
    'issuing_body', m.issuing_body, 'event_date', m.event_date, 'effective_date', m.effective_date, 'selection_basis', m.selection_basis)),
  jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('field', 'title', 'claim', m.instrument_title, 'quote', m.source_quote, 'url', m.source_url, 'source_title', m.instrument_title,
    'publisher', m.source_publisher, 'published_on', CASE WHEN m.event_date ~ '^\d{4}-\d{2}-\d{2}$' THEN m.event_date END, 'quote_found', true))),
  jsonb_build_object('fable_5_2', 'confirmed (export controls, after the corrections of 1 Dec 2026)', 'quote_rule', 'found word for word by the collector', 'checked_on', '2026-12-01'),
  'high', 'normal', ARRAY['moved from the AI Geopolitics observatory (owner rule: governance instruments live in a database)'], 'pending'
FROM ogm_measures m JOIN obs_records o ON o.id = m.id
WHERE m.track = 'export_control' AND o.state <> 'archived'
  AND NOT EXISTS (SELECT 1 FROM intel_records r WHERE r.id::text = m.ls_record_id AND r.deleted_at IS NULL)
  AND NOT EXISTS (SELECT 1 FROM intel_proposals p WHERE p.extras->>'obs_id' = m.id);

INSERT INTO lsg_moves (obs_id, kind, record_id, proposal_id, note)
SELECT m.id, 'export_control', r.id, p.id, CASE WHEN r.id IS NOT NULL THEN 'linked to the existing Law & Standards record' ELSE 'proposed as a Law & Standards candidate' END
FROM ogm_measures m JOIN obs_records o ON o.id = m.id
LEFT JOIN intel_records r ON r.id::text = m.ls_record_id AND r.deleted_at IS NULL
LEFT JOIN intel_proposals p ON p.extras->>'obs_id' = m.id
WHERE m.track = 'export_control' AND o.state <> 'archived'
ON CONFLICT (obs_id) DO NOTHING;

-- ------------------------------------------------------------------ 1. thresholds → threshold values (record, or a candidate)
-- An instrument without a record and without a candidate yet (none in the scratch data after the step above, but kept for
-- other environments): a proposal of its own.
INSERT INTO intel_proposals (target_type, action, country, kind, title, fields, extras, evidence, checks, confidence, impact, review_reasons, status)
SELECT 'record', 'create', m.jurisdiction, 'legal', m.instrument_title,
  jsonb_strip_nulls(jsonb_build_object('kind', 'legal', 'subtype', 'regulation', 'title', m.instrument_title, 'official_url', m.source_url)),
  jsonb_build_object('moved_by', 'migration 355', 'obs_id', m.id),
  jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('field', 'title', 'quote', m.source_quote, 'url', m.source_url, 'source_title', m.instrument_title, 'publisher', m.source_publisher, 'quote_found', true))),
  jsonb_build_object('fable_5_2', 'confirmed', 'checked_on', '2026-12-01'), 'high', 'normal', ARRAY['moved from the AI Geopolitics observatory: an instrument carrying a legal threshold'], 'pending'
FROM ogm_measures m JOIN obs_records o ON o.id = m.id
WHERE m.track = 'threshold' AND o.state <> 'archived'
  AND NOT EXISTS (SELECT 1 FROM intel_records r WHERE r.id::text = m.ls_record_id AND r.deleted_at IS NULL)
  AND NOT EXISTS (SELECT 1 FROM intel_proposals p WHERE p.extras->>'fr_document_number' IS NOT NULL AND m.source_url LIKE '%' || (p.extras->>'fr_document_number') || '%')
  AND NOT EXISTS (SELECT 1 FROM intel_proposals p WHERE p.extras->>'obs_id' = m.id);

INSERT INTO lpm_threshold_values (record_id, proposal_id, law_id, value_text, value_log10, unit, triggers, article, quote, source_url, source_publisher, status, status_quote, status_url,
    event_date, effective_date, date_basis, jurisdiction, title, verification, state, origin, origin_key)
SELECT r.id, CASE WHEN r.id IS NULL THEN coalesce(pf.id, po.id) END, l.id, m.threshold_text, m.threshold_log10, m.threshold_unit, m.threshold_triggers, m.article, m.source_quote, m.source_url, m.source_publisher,
  m.status, m.status_quote, m.status_url, m.event_date, m.effective_date, 'stated in the instrument or by its issuing authority', m.jurisdiction, o.title,
  jsonb_build_object('fable_5_2', 'confirmed', 'checked_on', '2026-12-01', 'quote_rule', 'found word for word by the collector'), 'candidate', 'migration 355', 'obs:' || m.id
FROM ogm_measures m JOIN obs_records o ON o.id = m.id
LEFT JOIN intel_records r ON r.id::text = m.ls_record_id AND r.deleted_at IS NULL
LEFT JOIN lpm_laws l ON l.record_id = r.id
LEFT JOIN LATERAL (SELECT p.id FROM intel_proposals p WHERE p.extras->>'fr_document_number' IS NOT NULL AND m.source_url LIKE '%' || (p.extras->>'fr_document_number') || '%' ORDER BY p.created_at LIMIT 1) pf ON true
LEFT JOIN LATERAL (SELECT p.id FROM intel_proposals p WHERE p.extras->>'obs_id' = m.id LIMIT 1) po ON true
WHERE m.track = 'threshold' AND o.state <> 'archived'
ON CONFLICT (origin_key) DO NOTHING;

INSERT INTO lsg_moves (obs_id, kind, record_id, proposal_id, threshold_id, note)
SELECT substring(v.origin_key from 5), 'threshold', v.record_id, v.proposal_id, v.id, 'threshold value of the Provision Matrix (systemic_risk_threshold)'
FROM lpm_threshold_values v WHERE v.origin = 'migration 355' ON CONFLICT (obs_id) DO NOTHING;

-- ------------------------------------------------------------------ 3. archive the moved observatory items (never deleted)
UPDATE obs_records o SET state = 'archived', state_reason = 'Moved to the Global AI Law & Standards Database (migration 355; see lsg_moves): governance instruments live in a database once.', updated_at = now()
WHERE o.id IN (SELECT obs_id FROM lsg_moves) AND o.state <> 'archived';

-- ------------------------------------------------------------------ 4. Strategic Measures: the observatory's own track only
CREATE OR REPLACE FUNCTION ogm_investments_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- read the row as it stands at commit (the scaffold inserts the id first and fills the columns in the same transaction)
  IF EXISTS (SELECT 1 FROM ogm_measures m WHERE m.id = NEW.id AND m.track IS DISTINCT FROM 'investment') AND NOT EXISTS (SELECT 1 FROM ogm_measures_backup_355 b WHERE b.id = NEW.id) THEN
    RAISE EXCEPTION 'Thresholds and export controls are governance instruments: they live in the Global AI Law & Standards Database (migration 355). Strategic Measures holds public AI investments only. (ogm_investments_only)'
      USING ERRCODE = '23514', CONSTRAINT = 'ogm_investments_only';
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS ogm_investments_only ON ogm_measures;
CREATE CONSTRAINT TRIGGER ogm_investments_only AFTER INSERT OR UPDATE OF track ON ogm_measures DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION ogm_investments_only();

-- ------------------------------------------------------------------ 5. the observatory's views over Law & Standards
-- Shaped like an observatory tracker's rows (id, state, title, record_type, origin, published_at, created_at, country) so the
-- tracker framework reads them unchanged; the state is the database's: published = the value (or record) was approved and
-- published by a person in Law & Standards; candidate = waiting there.
CREATE OR REPLACE VIEW obsv_ls_thresholds AS
SELECT 'TV-' || v.id::text AS id, CASE WHEN v.state = 'published' AND r.state = 'published' THEN 'published' WHEN v.state IN ('rejected','unpublished') THEN 'rejected' ELSE 'candidate' END AS state,
  v.title, 'lpm_threshold_values'::text AS record_type, v.origin, v.approved_at AS published_at, v.created_at, v.jurisdiction AS country,
  v.id AS value_id, v.record_id, v.proposal_id, coalesce(v.law_id, (SELECT l.id FROM lpm_laws l WHERE l.record_id = v.record_id)) AS law_id, coalesce(r.title, p.title) AS instrument_title, v.value_text, v.value_log10, v.unit, v.triggers, v.article, v.quote, v.source_url,
  v.source_publisher, v.status, v.status_quote, v.status_url, v.event_date, v.effective_date, v.jurisdiction, v.verification
FROM lpm_threshold_values v LEFT JOIN intel_records r ON r.id = v.record_id AND r.deleted_at IS NULL LEFT JOIN intel_proposals p ON p.id = v.proposal_id;

CREATE OR REPLACE VIEW obsv_ls_export_controls AS
SELECT 'LS-' || r.id::text AS id, CASE WHEN r.state = 'published' THEN 'published' WHEN r.state IN ('archived','rejected') THEN 'rejected' ELSE 'candidate' END AS state,
  r.title, 'intel_records'::text AS record_type, coalesce(r.origin, 'law-and-standards') AS origin, r.published_at, r.created_at, r.country,
  r.id AS record_id, NULL::uuid AS proposal_id, r.subtype, r.title AS instrument_title, coalesce(r.published_on::text, r.adopted_on::text, r.announced_on::text) AS event_date, r.in_force_on::text AS effective_date,
  r.status, r.official_url AS source_url, (SELECT e.quote FROM intel_evidence e WHERE e.record_id = r.id AND e.quote IS NOT NULL ORDER BY e.id LIMIT 1) AS quote,
  r.gazette_ref, NULL::text AS measure_type
FROM intel_records r WHERE r.deleted_at IS NULL AND ((r.kind = 'legal' AND r.subtype IN ('export_control','chip_policy'))
  OR r.id IN (SELECT m.record_id FROM lsg_moves m WHERE m.kind = 'export_control' AND m.record_id IS NOT NULL))
UNION ALL
SELECT 'LP-' || p.id::text, 'candidate', p.title, 'intel_proposals', 'law-and-standards intake', NULL::timestamptz, p.created_at, p.country,
  NULL::uuid, p.id, p.fields->>'subtype', p.title, coalesce(p.extras->>'event_date', p.fields->>'published_on'), coalesce(p.extras->>'effective_date', p.fields->>'in_force_on'),
  p.fields->>'status', p.fields->>'official_url', (p.evidence->0)->>'quote', p.fields->>'gazette_ref', p.extras->>'measure_type'
FROM intel_proposals p WHERE p.status IN ('pending','needs_research') AND p.action = 'create' AND p.fields->>'subtype' IN ('export_control','chip_policy');
