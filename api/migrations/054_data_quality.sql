-- M1.14: data quality report (brief §8, §19–21; docs/DATA-QUALITY.md).
--
-- The job "quality-report" (src/jobs/quality-report.ts → src/modules/quality/report.ts) checks every live record of the
-- four public datasets with the shared validation library: required fields, invalid values (controlled vocabularies,
-- dates, ISO country/jurisdiction codes, web addresses), records without sources, records whose last check is old
-- (outdated), and the dataset's licence. Read-only towards the datasets: nothing is corrected.
--
--   qa_runs    one row per run: per-dataset counts (by check and field), the run's settings and duration;
--   qa_issues  the issues of the LATEST run only (errors and warnings, one row per record × check × field; missing
--              optional fields are counted in qa_runs, not listed). Replaced at each run.
CREATE TABLE IF NOT EXISTS qa_runs (
  id           bigserial PRIMARY KEY,
  started_at   timestamptz NOT NULL DEFAULT now(),
  finished_at  timestamptz,
  run_by       text NOT NULL,
  stats        jsonb NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS qa_issues (
  id            bigserial PRIMARY KEY,
  run_id        bigint NOT NULL REFERENCES qa_runs(id) ON DELETE CASCADE,
  dataset       text NOT NULL,
  subject_type  text NOT NULL,
  subject_id    text NOT NULL,
  title         text,
  pub_state     text,
  check_id      text NOT NULL CHECK (check_id IN ('missing_required','invalid_date','invalid_country','invalid_url','unknown_value','no_source','no_licence','outdated','never_checked')),
  field         text,
  detail        text NOT NULL,
  severity      text NOT NULL CHECK (severity IN ('error','warning','info'))
);
CREATE INDEX IF NOT EXISTS qa_issues_run_idx ON qa_issues (run_id, dataset, check_id);
CREATE INDEX IF NOT EXISTS qa_issues_subject_idx ON qa_issues (subject_type, subject_id);
