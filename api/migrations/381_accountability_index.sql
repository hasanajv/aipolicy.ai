-- 381: the aipolicy AI Accountability Index (Monday prompt of 7 Dec 2026, Phase 6; docs/INDEX-METHOD.md,
-- docs/ACCOUNTABILITY-INDEX.md).
--   * aai_editions: one computed edition of the index (dated month + version). Computed ONLY from aipolicy's own
--     published records (api/src/modules/accountability-index). An edition is a draft until it is published; the first
--     public edition needs the owner's OK (aai_settings.first_edition_ok), later monthly editions publish by themselves
--     under decision P unless the owner withholds one. Never deleted; a published or withheld edition is never rewritten.
--   * aai_settings: the owner's switches (one row).
--   * aai_challenges: "Challenge a score" — a contact-form category, logged here (the sender's details stay in
--     contact_enquiries only). Never deleted.
--   * aai_corrections: accepted challenges and other corrections of a published score, shown publicly with their date.
-- The scores of published editions are also written to ts_points (dataset 'accountability-index', kind b), so every
-- jurisdiction gets an index time series. No record of any database is changed here.

CREATE TABLE IF NOT EXISTS aai_editions (
  id              bigserial PRIMARY KEY,
  edition         date NOT NULL CHECK (extract(day FROM edition) = 1),        -- the month of the edition
  version         integer NOT NULL CHECK (version > 0),                       -- recomputations within the month
  method_version  text NOT NULL,                                              -- docs/INDEX-METHOD.md version
  status          text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','withheld','superseded')),
  label           text NOT NULL DEFAULT 'Pilot edition',
  computed_at     timestamptz NOT NULL DEFAULT now(),
  computed_by     text NOT NULL,                                              -- 'monthly update #n', 'admin: <name>', 'test'
  run_id          bigint,                                                     -- the monthly update run, when computed by one
  data            jsonb NOT NULL,                                             -- units, indicator values with evidence, scores, robustness
  summary         jsonb NOT NULL DEFAULT '{}',                                -- counts for lists
  changes         jsonb NOT NULL DEFAULT '[]',                                -- what changed since the last published edition, and why
  published_at    timestamptz,
  published_by    text,
  withheld_at     timestamptz,
  withheld_by     text,
  withheld_reason text,
  UNIQUE (edition, version),
  CONSTRAINT aai_published_has_who CHECK (status <> 'published' OR (published_at IS NOT NULL AND published_by IS NOT NULL)),
  CONSTRAINT aai_withheld_has_reason CHECK (status <> 'withheld' OR (withheld_reason IS NOT NULL AND btrim(withheld_reason) <> ''))
);
CREATE INDEX IF NOT EXISTS aai_editions_status_idx ON aai_editions (status, edition DESC, version DESC);

-- Never deleted; the computed content of an edition never changes (only its status, forward).
CREATE OR REPLACE FUNCTION aai_editions_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'aai_editions: an edition is never deleted' USING ERRCODE = '23514'; END IF;
  IF NEW.data IS DISTINCT FROM OLD.data OR NEW.edition IS DISTINCT FROM OLD.edition OR NEW.version IS DISTINCT FROM OLD.version
     OR NEW.method_version IS DISTINCT FROM OLD.method_version THEN
    RAISE EXCEPTION 'aai_editions: a computed edition is never rewritten (compute a new version)' USING ERRCODE = '23514';
  END IF;
  IF OLD.status IN ('withheld','superseded') AND NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'aai_editions: a % edition stays %', OLD.status, OLD.status USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS aai_editions_guard ON aai_editions;
CREATE TRIGGER aai_editions_guard BEFORE UPDATE OR DELETE ON aai_editions FOR EACH ROW EXECUTE FUNCTION aai_editions_guard();

CREATE TABLE IF NOT EXISTS aai_settings (
  id                 boolean PRIMARY KEY DEFAULT true CHECK (id),
  first_edition_ok   boolean NOT NULL DEFAULT false,      -- the owner's OK for the first public edition (ASK, Phase 6)
  first_edition_id   bigint REFERENCES aai_editions(id),
  ok_by              text,
  ok_at              timestamptz,
  auto_publish       boolean NOT NULL DEFAULT true,       -- after the first public edition: monthly editions publish by themselves (decision P)
  updated_at         timestamptz NOT NULL DEFAULT now()
);
INSERT INTO aai_settings (id) VALUES (true) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS aai_challenges (
  id              bigserial PRIMARY KEY,
  enquiry_id      bigint,                                  -- contact_enquiries.id (the sender's details stay there)
  unit            text,                                    -- the jurisdiction named, as sent
  indicator_id    text,
  message         text NOT NULL DEFAULT '',
  received_at     timestamptz NOT NULL DEFAULT now(),
  status          text NOT NULL DEFAULT 'received' CHECK (status IN ('received','accepted','rejected')),
  decision_note   text,
  decided_by      text,
  decided_at      timestamptz,
  CONSTRAINT aai_challenge_decided CHECK (status = 'received' OR (decided_by IS NOT NULL AND decision_note IS NOT NULL AND btrim(decision_note) <> ''))
);
CREATE OR REPLACE FUNCTION aai_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION '%: never deleted', TG_TABLE_NAME USING ERRCODE = '23514'; END $$;
DROP TRIGGER IF EXISTS aai_challenges_no_delete ON aai_challenges;
CREATE TRIGGER aai_challenges_no_delete BEFORE DELETE ON aai_challenges FOR EACH ROW EXECUTE FUNCTION aai_no_delete();

CREATE TABLE IF NOT EXISTS aai_corrections (
  id              bigserial PRIMARY KEY,
  corrected_on    date NOT NULL DEFAULT current_date,
  unit            text NOT NULL,
  indicator_id    text,
  challenge_id    bigint REFERENCES aai_challenges(id),
  what            text NOT NULL CHECK (btrim(what) <> ''),          -- public text: what was corrected and why
  created_by      text NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);
DROP TRIGGER IF EXISTS aai_corrections_no_delete ON aai_corrections;
CREATE TRIGGER aai_corrections_no_delete BEFORE DELETE ON aai_corrections FOR EACH ROW EXECUTE FUNCTION aai_no_delete();
