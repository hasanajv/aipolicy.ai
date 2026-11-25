-- THE public rule for developments, in one place (final audit, 26 Nov 2026): a development is public only when it is
-- published AND the record it describes is itself public (published, not deleted, not merged into another record).
-- Before this, every reader tested the development's own state only, so 75 developments of records that were never
-- published (or were taken out of publication) stayed in the public feed, on country pages and in the counts.
-- Every public reader (the Hub API, statistics, search, reports, the workbook, alerts, the Weekly, the newsroom, the
-- sitemap) reads this view; the admin and the review screens keep reading intel_developments.
CREATE OR REPLACE VIEW intel_public_developments AS
  SELECT d.*
  FROM intel_developments d
  JOIN intel_records r ON r.id = d.record_id
  WHERE d.state = 'published' AND r.state = 'published' AND r.deleted_at IS NULL AND r.merged_into IS NULL;
