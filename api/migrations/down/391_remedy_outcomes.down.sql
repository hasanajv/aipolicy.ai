-- Reverses 391: drops the outcome columns of the AI Remedy Database record (the values recorded in them are lost; take a
-- copy of acc_mechanisms first if any record has an outcome).
DROP INDEX IF EXISTS acc_mechanisms_outcome_idx;
ALTER TABLE acc_mechanisms DROP CONSTRAINT IF EXISTS acc_outcome_amount_currency;
ALTER TABLE acc_mechanisms DROP CONSTRAINT IF EXISTS acc_outcome_has_its_source;
ALTER TABLE acc_mechanisms DROP CONSTRAINT IF EXISTS acc_outcome_type_code;
ALTER TABLE acc_mechanisms
  DROP COLUMN IF EXISTS outcome_type, DROP COLUMN IF EXISTS outcome_other_types, DROP COLUMN IF EXISTS outcome_amount, DROP COLUMN IF EXISTS outcome_currency,
  DROP COLUMN IF EXISTS outcome_amount_note, DROP COLUMN IF EXISTS outcome_people_covered, DROP COLUMN IF EXISTS outcome_people_note, DROP COLUMN IF EXISTS outcome_date,
  DROP COLUMN IF EXISTS outcome_status, DROP COLUMN IF EXISTS outcome_source_url, DROP COLUMN IF EXISTS outcome_source_quote, DROP COLUMN IF EXISTS outcome_quote_translation;
