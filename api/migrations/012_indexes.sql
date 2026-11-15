-- Indexes for the queries the admin panel and the worker run most, so they stay fast as data grows.
CREATE INDEX IF NOT EXISTS news_items_source_fetched_idx ON news_items (source_id, fetched_at DESC);
CREATE INDEX IF NOT EXISTS news_items_fetched_idx ON news_items (fetched_at DESC);
CREATE INDEX IF NOT EXISTS news_item_texts_image_idx ON news_item_texts (image_url) WHERE image_url IS NOT NULL;
CREATE INDEX IF NOT EXISTS news_stories_drafted_idx ON news_stories (drafted_at DESC) WHERE drafted_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS hub_document_events_doc_idx ON hub_document_events (document_id, at);
CREATE INDEX IF NOT EXISTS hub_document_events_at_idx ON hub_document_events (at DESC);
CREATE INDEX IF NOT EXISTS page_views_story_idx ON page_views (story_id, at) WHERE story_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS subscriptions_confirmed_idx ON subscriptions (status, confirmed_at);
CREATE INDEX IF NOT EXISTS reports_submitted_idx ON reports (submitted_on DESC);
CREATE INDEX IF NOT EXISTS report_events_report_idx ON report_events (report_id, occurred_at);
CREATE INDEX IF NOT EXISTS experiment_responses_day_idx ON experiment_responses (experiment_id, submitted_on);
CREATE INDEX IF NOT EXISTS visitors_daily_day_idx ON visitors_daily (day);
