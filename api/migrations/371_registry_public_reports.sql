-- Bias Registry: public statistics count REVIEWED reports only (owner decision of 1 Dec 2026, "Bias Registry statistics
-- count reviewed reports only", with D6: a report a reviewer coded "Unverified" counts; design §4 of
-- docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md).
--
-- Until now the statistics counted a report on arrival: the rule was typed four times as
--   LEFT JOIN report_coding c … coalesce(c.verification, '') <> 'not_credible'
-- (routes/registry.ts, registry/pulse.ts, modules/publishing/datasets.ts, modules/coverage/public.ts).
-- A row in report_coding does not prove a review either: `verification` defaults to 'unverified' and the duplicate route
-- inserts a row without any coding. From this migration:
--   1. report_coding.coded_at / coded_by: when a reviewer first saved a coding, and who. Set by PUT /reports/:id/coding
--      (admin/registry.ts), never by the duplicate route. BACKFILLED from the event log, the existing proof of a
--      reviewer's act: the first report_events row with action 'coded'. No report row is changed or removed; the table
--      as it stood is copied to archive.report_coding_backup_371 first.
--   2. ONE definition, the view registry_public_reports: a report is in the public statistics when
--        (a) its author agreed to an aggregated summary (consent_publish),
--        (b) it is not declined or merged (status NOT IN ('rejected','merged')),
--        (c) a reviewer has saved a coding for it (coded_at IS NOT NULL), and
--        (d) that coding is not "Not credible".
--      All four readers select from the view (a view, not a TypeScript constant: modules/publishing and modules/coverage
--      may not import from src/registry, scripts/check-boundaries.mjs; they read the registry in SQL only).
-- The thresholds are unchanged and now apply to coded reports (REGISTRY_PUBLIC_MIN, REGISTRY_CELL_MIN).
-- The view lists the columns of `reports` as they are today: a migration that adds a column the statistics need
-- re-creates the view (CREATE OR REPLACE VIEW, new columns at the end).
--
-- Rollback: point the four readers back at the old WHERE clause; the columns and the view may stay.
CREATE TABLE IF NOT EXISTS archive.report_coding_backup_371 AS SELECT * FROM report_coding;

ALTER TABLE report_coding ADD COLUMN IF NOT EXISTS coded_at timestamptz;
ALTER TABLE report_coding ADD COLUMN IF NOT EXISTS coded_by text;

UPDATE report_coding c SET coded_at = e.occurred_at, coded_by = e.actor
  FROM (SELECT DISTINCT ON (report_id) report_id, occurred_at, actor FROM report_events WHERE action = 'coded' ORDER BY report_id, occurred_at, id) e
 WHERE e.report_id = c.report_id AND c.coded_at IS NULL;

CREATE INDEX IF NOT EXISTS report_coding_coded_idx ON report_coding (report_id) WHERE coded_at IS NOT NULL;

CREATE OR REPLACE VIEW registry_public_reports AS
  SELECT r.* FROM reports r JOIN report_coding c ON c.report_id = r.id
   WHERE r.consent_publish AND r.status NOT IN ('rejected','merged') AND c.coded_at IS NOT NULL AND c.verification <> 'not_credible';
COMMENT ON VIEW registry_public_reports IS 'The reports the public Bias Registry statistics may count: consented, not declined or merged, coded by a reviewer, and not coded "Not credible" (owner decision of 1 Dec 2026). The one definition read by registryStats, computePulse, the dataset catalogue and the coverage page.';
