-- 384: risk profiles of the AI Safety & Risk Observatory (Monday prompt of 7 Dec 2026, Phase 8 A2; docs/IN-NUMBERS.md §4).
--
-- A risk profile follows one risk category through the accountability chain (harm, rules, testing, enforcement, remedy)
-- using EXISTING records only. Linking a record to a risk is a judgement made by the taxonomy's written rules
-- (api/src/modules/numbers/risk-profiles.ts); an independent checker (Fable 5.2) or a person reviews the links. Each
-- verdict is kept here; the latest verdict per (risk, record) counts:
--   ok       the link is right
--   wrong    the record does not address the risk (counts as an error; the link is left out)
--   unclear  the record does not say enough (not an error; the link is left out, never guessed)
-- A page is public only when at least 20% of its links are checked and fewer than 10% of the checked links are wrong,
-- and at least two steps of its chain have records. Nothing here changes a record; verdicts are never deleted.
CREATE TABLE IF NOT EXISTS rp_link_checks (
  id          bigserial PRIMARY KEY,
  risk        text NOT NULL CHECK (risk ~ '^[a-z_]{3,40}$'),
  record_key  text NOT NULL CHECK (length(record_key) BETWEEN 3 AND 200),
  step        text NOT NULL CHECK (step IN ('harm','thresholds','rules','applied','testing','enforcement','remedy')),
  verdict     text NOT NULL CHECK (verdict IN ('ok','wrong','unclear')),
  note        text CHECK (note IS NULL OR length(note) <= 2000),
  checker     text NOT NULL CHECK (length(btrim(checker)) BETWEEN 2 AND 120),
  checker_kind text NOT NULL DEFAULT 'person' CHECK (checker_kind IN ('person','independent_check')),
  checked_by_staff uuid REFERENCES staff_users(id) ON DELETE RESTRICT,
  checked_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rp_link_checks_latest ON rp_link_checks (risk, record_key, id DESC);

CREATE OR REPLACE FUNCTION rp_link_checks_keep() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'rp_link_checks keeps every verdict: add a new verdict instead of changing or deleting one';
END $$;
DROP TRIGGER IF EXISTS rp_link_checks_keep ON rp_link_checks;
CREATE TRIGGER rp_link_checks_keep BEFORE UPDATE OR DELETE ON rp_link_checks FOR EACH ROW EXECUTE FUNCTION rp_link_checks_keep();
