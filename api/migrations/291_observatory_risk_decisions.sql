-- aipolicy 2.0, Phase 3, WP3.1 — the AI Risk Intelligence Observatory keeps documented events, potential risks and
-- speculative scenarios apart as a FIELD of every record it draws (spec Pillar 2, 2.3: "Distinguish documented events from
-- potential risks and speculative scenarios"; docs/OBSERVATORIES.md §4.3).
--
-- The field is set by a WRITTEN RULE per source database (src/modules/observatories/risk.ts: an Incident Map case or an
-- enforcement action is a documented event; a risk an AI model's source states, or a bias evaluation, is a potential risk;
-- a research publication is not classified until a person decides), or by a PERSON here. Never by AI: the table refuses a
-- decision without a staff account and a reason, and the rule code is versioned. A person's decision supersedes the rule
-- for that record; an earlier decision is kept (superseded_at), never deleted.
--
-- Rollback: DROP TABLE obsv_risk_decisions.
CREATE TABLE IF NOT EXISTS obsv_risk_decisions (
  id                bigserial PRIMARY KEY,
  record_key        text NOT NULL CHECK (record_key ~ '^[a-z_]+:.+$'),   -- '<record table>:<id>', the key of ke_records
  evidence          text NOT NULL CHECK (evidence IN ('documented_event','potential_risk','speculative_scenario')),
  categories        text[] NOT NULL DEFAULT '{}' CHECK (categories <@ ARRAY['systemic_risk','cyber_risk','bio_chem_misuse','autonomous_systems_risk','misinformation_manipulation','algorithmic_discrimination','power_concentration','critical_infrastructure','incidents_failures']::text[]),
  reason            text NOT NULL CHECK (char_length(btrim(reason)) >= 10),
  source_url        text,                                                  -- the source the decision rests on, where it is not the record's own
  decided_by        text NOT NULL,
  decided_by_staff  uuid NOT NULL REFERENCES staff_users(id),
  decided_at        timestamptz NOT NULL DEFAULT now(),
  superseded_at     timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS obsv_risk_decisions_current_uq ON obsv_risk_decisions (record_key) WHERE superseded_at IS NULL;
