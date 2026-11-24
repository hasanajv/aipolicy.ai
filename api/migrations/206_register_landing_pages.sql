-- Algorithm Register: two landing pages of the 2026-11 snapshot pointed to a home page (source audit of 24 Nov 2026,
-- reports/SOURCE-AUDIT-REGISTER-SOURCES-2026-11-24.md section 8.3). The same corrections are applied by every snapshot
-- import (api/src/algorithms/source-corrections.ts); this migration brings a database imported before up to date.
-- Only a row that still holds the old address is changed; the data files (data_url) are unchanged. The source registry
-- (src_sources) follows through the hourly sources sync.

UPDATE algo_sources SET url = 'https://digitalservices.vermont.gov/ai',
  notes = concat_ws(' ', nullif(btrim(notes), ''), 'Landing page corrected on 24 Nov 2026: the Agency of Digital Services page that lists the Inventory of Automated Decision Systems (earlier recorded: the legislature''s home page).'),
  updated_at = now()
WHERE id = 'us-vt-ai-inventory' AND url = 'https://legislature.vermont.gov/';

UPDATE algo_sources SET url = 'https://www.cdt.ca.gov/resources/reports-to-the-state-legislature/',
  notes = concat_ws(' ', nullif(btrim(notes), ''), 'Landing page corrected on 24 Nov 2026: CDT publishes the inventory only as a report to the Legislature (the data file); there is no separate web page for it. Landing page: CDT''s page of reports to the Legislature, which links the report (earlier recorded: CDT''s home page).'),
  updated_at = now()
WHERE id = 'us-ca-high-risk-ads' AND url = 'https://cdt.ca.gov/';
