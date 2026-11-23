-- M7.3 Research outputs: links from a research output (research_outputs, migration 022/027) to records of the AI System
-- Evaluation & Audit Observatory (obs_records, dataset 'evaluations'). docs/RESEARCH-LAB.md §7.
--
-- A link is PROPOSED — by a person in the Research area, or by a fixed rule (the output's address or DOI is a source
-- address of the evaluation record; no AI) — and becomes CONFIRMED (or rejected) only by a person, who is recorded with
-- the date. Nothing is shown publicly: the public Research library and the record pages are unchanged (no public copy
-- change); the links are internal until a later, approved step shows them.
--
-- Additive and idempotent. Rollback: DROP TABLE research_output_links; DROP FUNCTION aip_rol_evaluations_only().
CREATE TABLE IF NOT EXISTS research_output_links (
  id             bigserial PRIMARY KEY,
  output_id      uuid NOT NULL REFERENCES research_outputs(id) ON DELETE CASCADE,
  record_id      text NOT NULL REFERENCES obs_records(id) ON DELETE CASCADE,
  relation       text NOT NULL DEFAULT 'discusses' CHECK (relation IN ('discusses','cites','evaluates','replicates','uses_data')),
  state          text NOT NULL DEFAULT 'proposed' CHECK (state IN ('proposed','confirmed','rejected')),
  origin         text NOT NULL CHECK (origin IN ('person','rule')),
  rule           text,                                   -- origin 'rule': what matched (e.g. "same address: https://…")
  note           text CHECK (note IS NULL OR length(note) <= 1000),
  proposed_by    text NOT NULL,                          -- a person's name, or 'rule'
  proposed_at    timestamptz NOT NULL DEFAULT now(),
  decided_by     text,                                   -- the person who confirmed or rejected it
  decided_at     timestamptz,
  decision_note  text CHECK (decision_note IS NULL OR length(decision_note) <= 1000),
  UNIQUE (output_id, record_id),
  CHECK ((state = 'proposed') = (decided_by IS NULL AND decided_at IS NULL)),
  CHECK (origin = 'person' OR rule IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS research_output_links_record_idx ON research_output_links (record_id);

-- Only records of the Evaluation observatory can be linked (the scaffold's obs_records hold every observatory).
CREATE OR REPLACE FUNCTION aip_rol_evaluations_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM obs_records WHERE id = NEW.record_id AND dataset = 'evaluations') THEN
    RAISE EXCEPTION 'research_output_links: % is not a record of the Evaluation observatory', NEW.record_id USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS research_output_links_evaluations ON research_output_links;
CREATE TRIGGER research_output_links_evaluations BEFORE INSERT OR UPDATE OF record_id ON research_output_links
  FOR EACH ROW EXECUTE FUNCTION aip_rol_evaluations_only();
