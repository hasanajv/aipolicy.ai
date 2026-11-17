-- Experiments Lab: studies in several languages. Translations are keyed to the same question / option codes as the
-- source, so answers, codes and exports are identical whatever language a respondent saw; the language is recorded.
ALTER TABLE experiments ADD COLUMN IF NOT EXISTS translations jsonb NOT NULL DEFAULT '{}';   -- { de: { review, reviewed_by, reviewed_at, offer, stale[], texts{key: text} }, … }
ALTER TABLE experiment_responses ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'en';  -- the language the respondent answered in
