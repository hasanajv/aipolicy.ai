-- 391: outcome fields on the AI Remedy Database record (owner decision 6 of 8 Dec 2026, "add what you think is credible
-- and relevant"; docs/prompts/OWNER-DECISIONS-2026-12-08.md).
--
-- A record of the AI Remedy Database (acc_mechanisms, migration 140) describes a ROUTE to a remedy. Some records describe
-- what people actually got back after an AI or automated system harmed them: compensation paid or offered, a settlement,
-- fines repaid, a system taken out of use, an apology. Those OUTCOMES are recorded in these columns of the same record:
--   outcome_type          the main kind of outcome (one code), outcome_other_types further kinds (codes)
--   outcome_amount        the amount as the source states it (never converted), outcome_currency its ISO 4217 code,
--   outcome_amount_note   what the amount is, in the source's terms (a total reserved, an expected cost, a sum per person)
--   outcome_people_covered the number of people as the source states it, outcome_people_note its qualifier ("more than", "about")
--   outcome_date          the date of the outcome (decision, order, announcement), YYYY, YYYY-MM or YYYY-MM-DD
--   outcome_status        where the outcome stands, as the sources read show it ("offer announced", "proposed order")
--   outcome_source_url    the official source of the outcome, outcome_source_quote a short verbatim quotation from it,
--   outcome_quote_translation aipolicy's translation of the quotation where the source is not in English
-- THE RULES, enforced here as well as in code:
--   * an outcome is recorded only with its official source and a quotation from it (acc_outcome_has_its_source);
--   * no outcome value without an outcome type (a route to a remedy keeps every outcome column empty);
--   * an amount only with its currency, never negative; a number of people never negative (acc_outcome_amount_currency).
-- Every condition is written NULL-safe (coalesce), so a missing value fails the check instead of passing it as unknown.
-- Additive: existing records are unchanged (every new column is empty). Rollback: migrations/down/391_remedy_outcomes.down.sql.
ALTER TABLE acc_mechanisms ADD COLUMN IF NOT EXISTS outcome_type text;
ALTER TABLE acc_mechanisms ADD COLUMN IF NOT EXISTS outcome_other_types text[] NOT NULL DEFAULT '{}';
ALTER TABLE acc_mechanisms ADD COLUMN IF NOT EXISTS outcome_amount numeric;
ALTER TABLE acc_mechanisms ADD COLUMN IF NOT EXISTS outcome_currency text;
ALTER TABLE acc_mechanisms ADD COLUMN IF NOT EXISTS outcome_amount_note text;
ALTER TABLE acc_mechanisms ADD COLUMN IF NOT EXISTS outcome_people_covered numeric;
ALTER TABLE acc_mechanisms ADD COLUMN IF NOT EXISTS outcome_people_note text;
ALTER TABLE acc_mechanisms ADD COLUMN IF NOT EXISTS outcome_date text;
ALTER TABLE acc_mechanisms ADD COLUMN IF NOT EXISTS outcome_status text;
ALTER TABLE acc_mechanisms ADD COLUMN IF NOT EXISTS outcome_source_url text;
ALTER TABLE acc_mechanisms ADD COLUMN IF NOT EXISTS outcome_source_quote text;
ALTER TABLE acc_mechanisms ADD COLUMN IF NOT EXISTS outcome_quote_translation text;

ALTER TABLE acc_mechanisms DROP CONSTRAINT IF EXISTS acc_outcome_type_code;
ALTER TABLE acc_mechanisms ADD CONSTRAINT acc_outcome_type_code CHECK (
      (outcome_type IS NULL OR outcome_type IN ('compensation','settlement','refund','reinstatement','apology','policy_change','other'))
  AND outcome_other_types <@ ARRAY['compensation','settlement','refund','reinstatement','apology','policy_change','other']::text[]);
ALTER TABLE acc_mechanisms DROP CONSTRAINT IF EXISTS acc_outcome_has_its_source;
ALTER TABLE acc_mechanisms ADD CONSTRAINT acc_outcome_has_its_source CHECK (
      (outcome_type IS NULL AND cardinality(outcome_other_types) = 0 AND outcome_amount IS NULL AND outcome_currency IS NULL AND outcome_amount_note IS NULL
        AND outcome_people_covered IS NULL AND outcome_people_note IS NULL AND outcome_date IS NULL AND outcome_status IS NULL
        AND outcome_source_url IS NULL AND outcome_source_quote IS NULL AND outcome_quote_translation IS NULL)
   OR (outcome_type IS NOT NULL AND coalesce(outcome_source_url, '') ~* '^https?://' AND char_length(btrim(coalesce(outcome_source_quote, ''))) >= 3));
ALTER TABLE acc_mechanisms DROP CONSTRAINT IF EXISTS acc_outcome_amount_currency;
ALTER TABLE acc_mechanisms ADD CONSTRAINT acc_outcome_amount_currency CHECK (
      (outcome_amount IS NULL OR (outcome_amount >= 0 AND coalesce(outcome_currency, '') ~ '^[A-Z]{3}$'))
  AND (outcome_currency IS NULL OR outcome_amount IS NOT NULL)
  AND (outcome_people_covered IS NULL OR outcome_people_covered >= 0)
  AND (outcome_date IS NULL OR outcome_date ~ '^\d{4}(-\d{2}(-\d{2})?)?$'));
CREATE INDEX IF NOT EXISTS acc_mechanisms_outcome_idx ON acc_mechanisms (outcome_type) WHERE outcome_type IS NOT NULL;
