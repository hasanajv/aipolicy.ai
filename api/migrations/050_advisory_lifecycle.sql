-- M7.4 — Advisory lifecycle (brief §12; owner decision 18 Nov 2026: the "Certify" step is removed).
--
--   ENQUIRY → SCREENING → CONFLICT CHECK → SCOPING → PROPOSAL → APPROVAL → ENGAGEMENT → DELIVERY → REPORT → CLOSE
--   (plus "declined", reachable from every open stage with a reason).
--
-- Mapping of the stages that existed before (005_arms.sql), kept row by row in engagement_stage_map_050 so that it can
-- be reversed exactly (see "Reversal" at the end of this file):
--   enquiry   → enquiry                 scoping  → scoping            proposal → proposal
--   active    → delivery (step kept)    active with step 'Certify' → report (step 'Report')
--   delivered → report                  closed   → closed             declined → declined
-- No engagement, event or note is deleted. The work steps inside delivery follow the Advisory method on the website,
-- whose fifth step is now "Report" instead of "Certify".
--
-- Conflict check: every check is now a row in engagement_conflict_checks (who/what/when, the method and the result);
-- the name match against firewall_entries stays, and entity references (client_entity_ref, entity_ref) are added as
-- plain text for a later entity-based match. They deliberately carry no foreign key: the canonical entity tables are
-- being built in parallel (migrations 046–049) and this migration must not depend on them.
-- Approvals (proposal approval and independence decisions) are rows in engagement_approvals: approver, decision, reason.

CREATE TABLE IF NOT EXISTS engagement_stage_map_050 (
  engagement_id  uuid PRIMARY KEY REFERENCES engagements(id) ON DELETE CASCADE,
  old_stage      text NOT NULL,
  old_step       text,
  new_stage      text NOT NULL,
  new_step       text,
  mapped_at      timestamptz NOT NULL DEFAULT now()
);
INSERT INTO engagement_stage_map_050 (engagement_id, old_stage, old_step, new_stage, new_step)
SELECT id, stage, step,
  CASE WHEN stage = 'active' AND step = 'Certify' THEN 'report'
       WHEN stage = 'active' THEN 'delivery'
       WHEN stage = 'delivered' THEN 'report'
       ELSE stage END,
  CASE WHEN step = 'Certify' THEN 'Report'
       WHEN stage = 'active' THEN step
       WHEN stage = 'delivered' THEN 'Report'
       ELSE NULL END
FROM engagements
ON CONFLICT (engagement_id) DO NOTHING;

ALTER TABLE engagements DROP CONSTRAINT IF EXISTS engagements_stage_check;
ALTER TABLE engagements DROP CONSTRAINT IF EXISTS engagements_step_check;
UPDATE engagements e SET stage = m.new_stage, step = m.new_step FROM engagement_stage_map_050 m WHERE m.engagement_id = e.id AND (e.stage IS DISTINCT FROM m.new_stage OR e.step IS DISTINCT FROM m.new_step);
ALTER TABLE engagements ADD CONSTRAINT engagements_stage_check CHECK (stage IN
  ('enquiry','screening','conflict_check','scoping','proposal','approval','engagement','delivery','report','closed','declined'));
ALTER TABLE engagements ADD CONSTRAINT engagements_step_check CHECK (step IS NULL OR step IN ('Scope','Data audit','Measure','Remediate','Report'));
INSERT INTO engagement_events (engagement_id, actor, action, note)
SELECT engagement_id, 'system', 'stage mapped to the new lifecycle', old_stage || coalesce(' (' || old_step || ')', '') || ' → ' || new_stage || coalesce(' (' || new_step || ')', '')
FROM engagement_stage_map_050 WHERE old_stage IS DISTINCT FROM new_stage OR old_step IS DISTINCT FROM new_step;

-- Entity hook (no dependency on the entity tables): a stable reference such as an entity id or an organisation key.
ALTER TABLE engagements ADD COLUMN IF NOT EXISTS client_entity_ref text;
ALTER TABLE firewall_entries ADD COLUMN IF NOT EXISTS entity_ref text;
ALTER TABLE engagements ADD COLUMN IF NOT EXISTS conflict_checked_at timestamptz;   -- last completed conflict check
ALTER TABLE engagements ADD COLUMN IF NOT EXISTS conflict_checked_org text;         -- the client name it was run for
ALTER TABLE engagements ADD COLUMN IF NOT EXISTS screening_note text;               -- initial screening: why the request fits

CREATE TABLE IF NOT EXISTS engagement_conflict_checks (
  id               bigserial PRIMARY KEY,
  engagement_id    uuid NOT NULL REFERENCES engagements(id) ON DELETE CASCADE,
  client_org       text NOT NULL,                  -- the name that was checked
  client_entity_ref text,
  method           text NOT NULL CHECK (method IN ('name','name+entity','migrated')),
  result           text NOT NULL CHECK (result IN ('clear','match')),
  matches          jsonb NOT NULL DEFAULT '[]',    -- [{ firewall_entry_id, via: 'name'|'alias'|'entity', ... }] — admin-only
  checked_by       text NOT NULL,                  -- 'system' or the staff member who asked for it
  checked_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS engagement_conflict_checks_eng_idx ON engagement_conflict_checks (engagement_id, checked_at DESC);

-- The automatic check that ran at creation before this migration is recorded as such (result from the stored state).
INSERT INTO engagement_conflict_checks (engagement_id, client_org, method, result, checked_by, checked_at)
SELECT id, client_org, 'migrated', CASE WHEN independence IN ('clear','cleared_by_director') THEN 'clear' ELSE 'match' END, 'system', created_at
FROM engagements e WHERE independence <> 'pending' AND NOT EXISTS (SELECT 1 FROM engagement_conflict_checks c WHERE c.engagement_id = e.id);
UPDATE engagements SET conflict_checked_at = created_at, conflict_checked_org = client_org WHERE independence <> 'pending' AND conflict_checked_at IS NULL;

CREATE TABLE IF NOT EXISTS engagement_approvals (
  id             bigserial PRIMARY KEY,
  engagement_id  uuid NOT NULL REFERENCES engagements(id) ON DELETE CASCADE,
  kind           text NOT NULL CHECK (kind IN ('proposal','independence')),
  decision       text NOT NULL CHECK (decision IN ('approved','rejected','cleared','declined')),
  reason         text NOT NULL,
  approver_id    uuid REFERENCES staff_users(id) ON DELETE SET NULL,
  approver_name  text NOT NULL,
  approver_role  text NOT NULL,
  stage          text NOT NULL,                  -- the stage the engagement was in when the decision was taken
  at             timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS engagement_approvals_eng_idx ON engagement_approvals (engagement_id, at DESC);

-- Independence decisions taken before this migration are kept as approval rows (from the engagement's own history).
INSERT INTO engagement_approvals (engagement_id, kind, decision, reason, approver_name, approver_role, stage, at)
SELECT ev.engagement_id, 'independence', CASE WHEN ev.action = 'independence cleared' THEN 'cleared' ELSE 'declined' END,
  coalesce(ev.note, '(no reason recorded)'), ev.actor, 'admin', e.stage, ev.at
FROM engagement_events ev JOIN engagements e ON e.id = ev.engagement_id
WHERE ev.action IN ('independence cleared','independence declined')
  AND NOT EXISTS (SELECT 1 FROM engagement_approvals a WHERE a.engagement_id = ev.engagement_id AND a.kind = 'independence' AND a.at = ev.at);

-- Reversal (run by hand if this lifecycle is ever withdrawn; the map table keeps every original value):
--   ALTER TABLE engagements DROP CONSTRAINT engagements_stage_check;
--   ALTER TABLE engagements DROP CONSTRAINT engagements_step_check;
--   UPDATE engagements e SET stage = m.old_stage, step = m.old_step FROM engagement_stage_map_050 m WHERE m.engagement_id = e.id;
--   -- engagements created after this migration: screening/conflict_check → enquiry; approval → proposal;
--   -- engagement/delivery → active (step kept, 'Report' → 'Certify'); report → delivered
--   ALTER TABLE engagements ADD CONSTRAINT engagements_stage_check CHECK (stage IN ('enquiry','scoping','proposal','active','delivered','closed','declined'));
--   ALTER TABLE engagements ADD CONSTRAINT engagements_step_check CHECK (step IN ('Scope','Data audit','Measure','Remediate','Certify'));
