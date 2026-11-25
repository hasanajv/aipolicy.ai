-- Owner approval of 25 Nov 2026 ("Yes, apply all", wording item W2; Changelog v1.14.33): the Intelligence Hub's
-- living-database note covers its six databases (it said "both databases are built to refresh on the first day of every
-- month"). Keeps GET /v1/datasets equal to the site text (site/src/content/hub/ui-register.json entrance.living.text;
-- api/test/datasets.test.ts). Only rows that still hold the earlier text change, so an owner edit made in the dataset
-- workspace is kept. Rollback: the same UPDATE with the two texts swapped.
UPDATE ds_datasets SET update_policy = $t$The Intelligence Hub is a living database. It is updated periodically: each of its six databases is built to be updated every month. Between one update and the next, records can be added, corrected or withdrawn, so a figure or a record you see today may read differently later. When you cite the Hub, give the date of the data.$t$, updated_by = 'migration 263', updated_at = now()
  WHERE id IN ('law-and-standards', 'algorithm-register') AND update_policy = $t$The Intelligence Hub is a living database. It is updated periodically: both databases are built to refresh on the first day of every month. Between one update and the next, records can be added, corrected or withdrawn, so a figure or a record you see today may read differently later. When you cite the Hub, give the date of the data.$t$;
