-- M8.10 follow-up (docs/OPERATIONS.md §7.4): stored sort keys for the Global Algorithm Register list.
--
-- The list (/v1/algorithms/systems) sorts by a NAME as the reader sees it: leading punctuation, quotes, brackets,
-- dashes and spaces ignored, capitals and accents ignored (aip_fold). The route used to compute that expression for
-- every entry on every request: about 0.5 s on PostgreSQL for the first page (all 9,821 entries folded, then sorted),
-- 1 s for "sort by public body". The same expression is now stored with each entry, written by PostgreSQL itself on
-- every INSERT and UPDATE (generated columns, like search_fold and start_sort of migration 037), so no write path of
-- the code base has to remember it and no stored value can be stale. The route orders by these columns; the order is
-- exactly the one it was (the expression is the same, character for character, as routes/algorithms.ts sortKey()).
--
-- They are derived values, not part of an entry: record versions leave them out (modules/publishing/versions.ts, as
-- start_sort and body_norm), the CSV and Excel exports list fixed columns (EXPORT_COLUMNS) and the public detail answer
-- names its fields, so neither shows them; change detection compares the source fields (DIFF_FIELDS) only.
--
-- If aip_fold is ever redefined, these columns must be recomputed (ALTER TABLE … DROP COLUMN, then this migration's
-- statements again under a new number), as the expression indexes of migration 165 must be rebuilt.
-- Idempotent. Rollback: DROP INDEX algo_systems_name_sort_idx, algo_systems_body_sort_idx; ALTER TABLE algo_systems
-- DROP COLUMN name_sort, DROP COLUMN body_sort (the route then needs its previous ORDER BY expressions back).
ALTER TABLE algo_systems ADD COLUMN IF NOT EXISTS name_sort text GENERATED ALWAYS AS (
    aip_fold(regexp_replace(coalesce(name_original, ''), '^[[:punct:][:space:]„“”‘’‚«»‹›–—‐‑‒―¿¡·•…]+', ''))) STORED;
ALTER TABLE algo_systems ADD COLUMN IF NOT EXISTS body_sort text GENERATED ALWAYS AS (
    aip_fold(regexp_replace(coalesce(public_body, ''), '^[[:punct:][:space:]„“”‘’‚«»‹›–—‐‑‒―¿¡·•…]+', ''))) STORED;
-- "Sort by name" (either direction) reads the first page straight from this index; the default order (kind, country
-- name, name) sorts the stored keys, which no longer costs a fold per entry.
CREATE INDEX IF NOT EXISTS algo_systems_name_sort_idx ON algo_systems (name_sort, id);
CREATE INDEX IF NOT EXISTS algo_systems_body_sort_idx ON algo_systems (body_sort, name_sort, id);
