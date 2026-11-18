-- M2.1: record-keeping fields of an Incident Map case (brief §4 "last checked, next review, reviewer"; §19–21
-- stale-record detection). All internal: the public API and pages do not show them.
--
--   reviewer          the member of staff the case is assigned to for its periodic review (a name, as elsewhere in the
--                     Incident Map's trail); set in the admin panel
--   last_reviewed_at  when a person last marked the case reviewed (and last_reviewed_by who)
--   next_review_at    derived: (last review, else first publication, else creation) + the review interval of the
--                     case's status group (settings "incidents.settings".reviewMonths, editable by admins; defaults
--                     alleged or pending 6 months, established 12, reported 12, not upheld 24)
--   last_checked_at   derived: the latest link check of any of its sources
--   review_overdue    derived: a published case whose next review date has passed (feeds the review tasks and the
--                     data quality report)
-- The derived columns are computed by the application (incidents/review.ts) on every worker tick of the monthly job
-- and after link checks; this migration only adds the columns (no backfill here).
ALTER TABLE im_cases ADD COLUMN IF NOT EXISTS reviewer         text;
ALTER TABLE im_cases ADD COLUMN IF NOT EXISTS last_reviewed_at timestamptz;
ALTER TABLE im_cases ADD COLUMN IF NOT EXISTS last_reviewed_by text;
ALTER TABLE im_cases ADD COLUMN IF NOT EXISTS next_review_at   timestamptz;
ALTER TABLE im_cases ADD COLUMN IF NOT EXISTS last_checked_at  timestamptz;
ALTER TABLE im_cases ADD COLUMN IF NOT EXISTS review_overdue   boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS im_cases_next_review_idx ON im_cases (next_review_at) WHERE state = 'published';

