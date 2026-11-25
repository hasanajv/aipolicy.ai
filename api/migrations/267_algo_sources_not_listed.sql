-- Accuracy audit 26 Nov 2026: a source of the Algorithm Register source list whose existence could not be confirmed (or
-- that duplicates another entry) is kept in the table, with the reason, but must not be presented publicly as a source
-- that exists. NULL = listed as before. The public source list filters on it (routes/algorithms.ts).
ALTER TABLE algo_sources ADD COLUMN IF NOT EXISTS not_listed_reason text;
