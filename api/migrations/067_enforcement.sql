-- M3.1: AI Regulatory Enforcement & Litigation Tracker (brief §4.8; data-architecture.md §10.2 row 8; docs/ENFORCEMENT.md).
--
-- The first observatory on the shared scaffold (066). Common columns live in obs_records (record_type 'enf_actions');
-- this table holds the columns of an enforcement action or a court case. Related to, but separate from, the Incident
-- Map: an action is linked to an incident through obs_links (a shared source document), never merged with it, and its
-- text is about the legal action, not the harm.
--
-- THE RULE: an investigation is never a finding of wrongdoing. The procedural status says how far a matter has got
-- (investigation, complaint, preliminary finding, final decision, under appeal, overturned, settled, closed without a
-- finding); `finding` says what the deciding body found. The constraints below make a finding impossible where no body
-- has decided, and a sanction impossible where nothing was decided (an annulled fine is not a sanction).

CREATE TABLE IF NOT EXISTS enf_actions (
  id                     text PRIMARY KEY REFERENCES obs_records(id) ON DELETE CASCADE,
  action_type            text CHECK (action_type IN ('regulatory','litigation','other')),
  authority_name         text,                          -- the authority or court as the source names it
  authority_entity_id    text REFERENCES ent_entities(id) ON DELETE SET NULL,
  respondent_name        text,                          -- the organisation the action is against (or the defendant)
  respondent_entity_id   text REFERENCES ent_entities(id) ON DELETE SET NULL,
  ai_system_name         text,                          -- optional
  ai_system_entity_id    text REFERENCES ent_entities(id) ON DELETE SET NULL,
  legal_frameworks       text[] NOT NULL DEFAULT '{}', -- as cited, e.g. "GDPR Art. 22", "FTC Act s. 5"
  legal_framework_entity_ids text[] NOT NULL DEFAULT '{}',   -- LAW entities (ent_entities) where resolved
  alleged_violation      text,
  opened_on              text,                          -- YYYY, YYYY-MM or YYYY-MM-DD
  decided_on             text,
  status_as_of           text,                          -- the date the procedural status was last confirmed in a source
  procedural_status      text CHECK (procedural_status IN ('investigation','complaint','preliminary_finding','final_decision','under_appeal','overturned','settled','closed_without_finding')),
  finding                text CHECK (finding IN ('none','preliminary_violation','violation','no_violation','not_stated')),
  outcome                text,
  sanction_type          text CHECK (sanction_type IN ('fine','order','ban','warning','reprimand','damages','settlement_payment','other','none')),
  sanction_amount        numeric CHECK (sanction_amount IS NULL OR sanction_amount >= 0),
  sanction_currency      text CHECK (sanction_currency IS NULL OR sanction_currency ~ '^[A-Z]{3}$'),
  remedy                 text,
  appeal_status          text CHECK (appeal_status IN ('none_known','possible','lodged','decided','not_applicable')),
  appeal_note            text,
  final_status           text CHECK (final_status IN ('pending','final','unknown')),
  official_decision_url  text,
  case_reference         text,                          -- docket number, ECLI, decision number
  respondent_position    text,                          -- what the respondent said (required while nothing is final)
  -- an investigation or a complaint is never a finding; a settlement or an overturned decision is not one either
  CONSTRAINT enf_no_finding_without_decision CHECK (
       procedural_status IS NULL OR finding IS NULL
    OR (procedural_status IN ('investigation','complaint','settled','closed_without_finding','overturned') AND finding = 'none')
    OR (procedural_status = 'preliminary_finding' AND finding IN ('none','preliminary_violation','no_violation'))
    OR (procedural_status IN ('final_decision','under_appeal') AND finding IN ('violation','no_violation','not_stated'))),
  -- a sanction exists only where a body decided (or a settlement was paid); an annulled or proposed amount is told in the outcome
  CONSTRAINT enf_sanction_only_when_decided CHECK (sanction_amount IS NULL OR procedural_status IN ('final_decision','under_appeal','settled')),
  CONSTRAINT enf_amount_has_currency CHECK (sanction_amount IS NULL OR sanction_currency IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS enf_actions_status_idx ON enf_actions (procedural_status);
CREATE INDEX IF NOT EXISTS enf_actions_authority_idx ON enf_actions (authority_entity_id);
CREATE INDEX IF NOT EXISTS enf_actions_respondent_idx ON enf_actions (respondent_entity_id);

-- The dataset leaves 'planned' (its admin workspace, API and unlisted pages exist) but stays NOT public: it is not listed
-- by GET /v1/datasets and its pages are not linked until the owner approves their wording (migration-plan M3.4 [COPY]).
-- Licence and citation follow the owner's decision of 18 Nov 2026 (CC BY 4.0 for aipolicy's own work). The texts that
-- will be public are drafts in site/src/content/enforcement.json (marked DRAFT); here only internal descriptions.
UPDATE ds_datasets SET status = 'in_development', public = false,
  update_frequency = 'weekly',
  licence = coalesce(licence, 'CC-BY-4.0'), licence_name = coalesce(licence_name, 'Creative Commons Attribution 4.0 International'),
  licence_url = coalesce(licence_url, 'https://creativecommons.org/licenses/by/4.0/'),
  licence_scope = coalesce(licence_scope, $t$aipolicy's own work in this tracker (summaries, classifications, structure and codebook) is available under CC BY 4.0 — reuse with credit to aipolicy. Decisions, judgments and other official texts remain their authors'; see Sources.$t$),
  citation = coalesce(citation, $t$aipolicy ({year}). AI Regulatory Enforcement & Litigation Tracker, {edition}. A Swiss-based research project. https://aipolicy.ai/enforcement/ (accessed {accessed}).$t$),
  methodology_url = coalesce(methodology_url, '/enforcement/methodology/'), page_url = coalesce(page_url, '/enforcement/'), api_url = coalesce(api_url, '/v1/enforcement'),
  record_unit = 'action', updated_by = 'migration 067', updated_at = now()
WHERE id = 'enforcement' AND status = 'planned';
