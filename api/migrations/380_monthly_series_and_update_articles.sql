-- 380: Phase 4 of the Monday prompt (7 Dec 2026): monthly updates that keep enriching everything.
--   * ts_points: the monthly series of every database and observatory, counted from PUBLISHED records only.
--       kind 'a' "When it happened": by the date of the event as the source states it (never estimated). Recounted at every
--                count, so a record that was rejected drops out at the next count.
--       kind 'b' "What our record shows each month": counted from the monthly snapshot. Starts at the first snapshot, never
--                backfilled, and a month that has ended is never rewritten (trigger below).
--   * ts_notes: a published record that was later unpublished (rejected after review). The kind (b) months it was counted
--     in stay as they were; the chart notes the correction.
--   * rip_status_history: the dated status history of Rules in Practice items (standards adoptions, confirmed governance
--     values). Commitments keep theirs in ctr_status_history (migration 378). Append-only.
--   * news: the "aipolicy update" label (a news category readers can filter by) and news_update_articles, the short articles
--     about major updates in aipolicy's own records (written from fixed templates, no AI; never deleted).
--   * src_sources: the Phase 2 sources and search rules, registered with their datasets (research run where a source cannot
--     be collected automatically).
-- Derived tables only; no record is changed or deleted. docs/HOW-MONTHLY-UPDATES-WORK.md, docs/MONTHLY-UPDATE.md §9.

CREATE TABLE IF NOT EXISTS ts_points (
  id               bigserial PRIMARY KEY,
  dataset          text NOT NULL,                       -- the page key: a database, a part of one, or an observatory
  measure          text NOT NULL,                       -- e.g. 'decisions', 'fines_amount', 'routes'
  breakdown        text NOT NULL DEFAULT 'total',       -- the dimension: 'total', 'country', 'sector', 'status' …
  breakdown_value  text NOT NULL DEFAULT '',            -- its value ('' for the total)
  period           date NOT NULL CHECK (extract(day FROM period) = 1),   -- the month
  value            numeric NOT NULL CHECK (value >= 0),
  unit             text NOT NULL DEFAULT 'records',     -- 'records', or a currency code for amounts
  kind             text NOT NULL CHECK (kind IN ('a','b')),
  snapshot_id      text,                                -- kind b: '<dataset>@<version>' of the snapshots it was counted with
  run_id           bigint,                              -- the monthly update run that counted it (NULL: by hand or at approval)
  counted_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ts_points_b_needs_snapshot CHECK (kind = 'a' OR snapshot_id IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS ts_points_key ON ts_points (dataset, measure, breakdown, breakdown_value, period, kind);
CREATE INDEX IF NOT EXISTS ts_points_dataset_idx ON ts_points (dataset, kind, period);

-- Kind (b) history is never rewritten: a month that has ended keeps the value it was counted with.
CREATE OR REPLACE FUNCTION ts_points_b_frozen() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.kind = 'b' AND OLD.period < date_trunc('month', now())::date THEN
    RAISE EXCEPTION 'ts_points: kind (b) history of a past month is never rewritten (% % %)', OLD.dataset, OLD.measure, OLD.period USING ERRCODE = '23514';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
DROP TRIGGER IF EXISTS ts_points_b_frozen ON ts_points;
CREATE TRIGGER ts_points_b_frozen BEFORE UPDATE OR DELETE ON ts_points FOR EACH ROW EXECUTE FUNCTION ts_points_b_frozen();

CREATE TABLE IF NOT EXISTS ts_notes (
  id               bigserial PRIMARY KEY,
  source_dataset   text NOT NULL,                       -- obs_records.dataset, or 'incident-map'
  record_id        text NOT NULL,
  first_published  date,                                -- the month from which the record was counted
  unpublished_at   timestamptz NOT NULL DEFAULT now(),
  reason           text,
  UNIQUE (source_dataset, record_id, unpublished_at)
);

CREATE OR REPLACE FUNCTION ts_note_unpublished() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.state = 'published' AND NEW.state IN ('unpublished','withdrawn','rejected','archived') THEN
    INSERT INTO ts_notes (source_dataset, record_id, first_published, reason)
      VALUES (CASE WHEN TG_TABLE_NAME = 'im_cases' THEN 'incident-map' ELSE NEW.dataset END, NEW.id,
              date_trunc('month', coalesce(OLD.first_published_at, OLD.published_at, now()))::date, left(NEW.state_reason, 500))
      ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ts_note_unpublished ON obs_records;
CREATE TRIGGER ts_note_unpublished AFTER UPDATE OF state ON obs_records FOR EACH ROW EXECUTE FUNCTION ts_note_unpublished();
-- im_cases has no `dataset` column: its own function
CREATE OR REPLACE FUNCTION ts_note_unpublished_case() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.state = 'published' AND NEW.state IN ('unpublished','rejected') THEN
    INSERT INTO ts_notes (source_dataset, record_id, first_published, reason)
      VALUES ('incident-map', NEW.id, date_trunc('month', coalesce(OLD.first_published_at, OLD.published_at, now()))::date, left(NEW.state_reason, 500))
      ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ts_note_unpublished_case ON im_cases;
CREATE TRIGGER ts_note_unpublished_case AFTER UPDATE OF state ON im_cases FOR EACH ROW EXECUTE FUNCTION ts_note_unpublished_case();

-- ---------------------------------------------------------------- Rules in Practice: dated status history (append-only)
CREATE TABLE IF NOT EXISTS rip_status_history (
  id               bigserial PRIMARY KEY,
  dataset          text NOT NULL CHECK (dataset IN ('standards-implementation','governance-implementation')),
  record_id        text NOT NULL,                       -- std_adoptions.id, or '<indicator>:<jurisdiction>' for a governance value
  field            text NOT NULL,                       -- 'adoption_status' | 'value'
  from_status      text,
  to_status        text,
  evidence_url     text,
  evidence_date    text,                                -- as the source states it ("status as of", the value's own date)
  changed_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rip_status_history_record_idx ON rip_status_history (dataset, record_id, id);
CREATE OR REPLACE FUNCTION rip_status_history_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'rip_status_history is append-only' USING ERRCODE = '23514'; END $$;
DROP TRIGGER IF EXISTS rip_status_history_append_only ON rip_status_history;
CREATE TRIGGER rip_status_history_append_only BEFORE UPDATE OR DELETE ON rip_status_history FOR EACH ROW EXECUTE FUNCTION rip_status_history_append_only();

CREATE OR REPLACE FUNCTION rip_history_std() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' OR OLD.adoption_status IS DISTINCT FROM NEW.adoption_status THEN
    INSERT INTO rip_status_history (dataset, record_id, field, from_status, to_status, evidence_url, evidence_date)
      VALUES ('standards-implementation', NEW.id, 'adoption_status', CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE OLD.adoption_status END, NEW.adoption_status,
              coalesce(NEW.official_reference_url, NEW.evidence_source), NEW.status_as_of);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS rip_history_std ON std_adoptions;
CREATE TRIGGER rip_history_std AFTER INSERT OR UPDATE OF adoption_status ON std_adoptions FOR EACH ROW EXECUTE FUNCTION rip_history_std();

CREATE OR REPLACE FUNCTION rip_history_gov() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE prev text;
BEGIN
  IF NEW.review_state = 'confirmed' AND (TG_OP = 'INSERT' OR OLD.review_state IS DISTINCT FROM 'confirmed' OR OLD.value_code IS DISTINCT FROM NEW.value_code OR OLD.value_status IS DISTINCT FROM NEW.value_status) THEN
    SELECT h.to_status INTO prev FROM rip_status_history h WHERE h.dataset = 'governance-implementation' AND h.record_id = NEW.indicator_id || ':' || NEW.jurisdiction ORDER BY h.id DESC LIMIT 1;
    IF prev IS DISTINCT FROM coalesce(NEW.value_code, NEW.value_status) THEN
      INSERT INTO rip_status_history (dataset, record_id, field, from_status, to_status, evidence_url, evidence_date)
        VALUES ('governance-implementation', NEW.indicator_id || ':' || NEW.jurisdiction, 'value', prev, coalesce(NEW.value_code, NEW.value_status), NEW.source_url, coalesce(NEW.value_date, NEW.as_of));
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS rip_history_gov ON gov_observations;
CREATE TRIGGER rip_history_gov AFTER INSERT OR UPDATE ON gov_observations FOR EACH ROW EXECUTE FUNCTION rip_history_gov();

-- The history starts with what is already there (one first entry per item; never backdated).
INSERT INTO rip_status_history (dataset, record_id, field, from_status, to_status, evidence_url, evidence_date)
  SELECT 'standards-implementation', s.id, 'adoption_status', NULL, s.adoption_status, coalesce(s.official_reference_url, s.evidence_source), s.status_as_of FROM std_adoptions s
  WHERE NOT EXISTS (SELECT 1 FROM rip_status_history h WHERE h.dataset = 'standards-implementation' AND h.record_id = s.id);
INSERT INTO rip_status_history (dataset, record_id, field, from_status, to_status, evidence_url, evidence_date)
  SELECT DISTINCT ON (o.indicator_id, o.jurisdiction) 'governance-implementation', o.indicator_id || ':' || o.jurisdiction, 'value', NULL, coalesce(o.value_code, o.value_status), o.source_url, coalesce(o.value_date, o.as_of)
  FROM gov_observations o WHERE o.review_state = 'confirmed'
    AND NOT EXISTS (SELECT 1 FROM rip_status_history h WHERE h.dataset = 'governance-implementation' AND h.record_id = o.indicator_id || ':' || o.jurisdiction)
  ORDER BY o.indicator_id, o.jurisdiction, o.confirmed_at DESC NULLS LAST, o.id DESC;

-- ---------------------------------------------------------------- AI Policy News: "aipolicy update"
INSERT INTO news_categories (slug, name, description, ord) VALUES
  ('aipolicy-update', 'aipolicy update', 'Short notes on what changed in aipolicy''s own records: a database going live, the monthly round-up, a promise reaching a status, a bill moving a stage, a correction. Facts from our published records only, each linked.', 8)
ON CONFLICT (slug) DO NOTHING;

CREATE TABLE IF NOT EXISTS news_update_articles (
  id               bigserial PRIMARY KEY,
  story_id         uuid NOT NULL UNIQUE REFERENCES news_stories(id) ON DELETE RESTRICT,
  kind             text NOT NULL CHECK (kind IN ('launch','index_edition','roundup','promise_status','bill_stage','correction')),
  subject_key      text NOT NULL UNIQUE,                -- 'roundup:2026-12', 'launch:where-to-turn', 'promise:<id>:kept' …
  template_version integer NOT NULL DEFAULT 1,
  facts            jsonb NOT NULL,                      -- the figures and names the text was written from (read from published records)
  links            jsonb NOT NULL DEFAULT '[]',         -- [{ label, path, source_url }]
  check_result     jsonb NOT NULL,                      -- { ok, sentences: [{ text, ok, detail }] }
  held             boolean NOT NULL DEFAULT false,
  held_reason      text,
  state            text NOT NULL CHECK (state IN ('published','held','accepted','unpublished')),
  run_id           bigint,
  written_by       text NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  decided_by       text,
  decided_at       timestamptz,
  decision_note    text,
  CONSTRAINT news_update_held_reason CHECK (NOT held OR held_reason IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS news_update_articles_kind_idx ON news_update_articles (kind, created_at DESC);
CREATE OR REPLACE FUNCTION news_update_articles_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'news_update_articles: an update article is unpublished, never deleted' USING ERRCODE = '23514'; END $$;
DROP TRIGGER IF EXISTS news_update_articles_no_delete ON news_update_articles;
CREATE TRIGGER news_update_articles_no_delete BEFORE DELETE ON news_update_articles FOR EACH ROW EXECUTE FUNCTION news_update_articles_no_delete();

-- ---------------------------------------------------------------- Phase 2 sources and search rules in the source registry
-- Procurement portals: searched with the written, versioned search rules (ppr_search_rules) in the monthly research run
-- (docs/prompts/MONTHLY-RESEARCH.md). Not collected automatically: a match needs the notice's own AI words quoted and the
-- independent check. The official pages of published records (complaint pages, commitment instruments) are registered for
-- automatic change detection by the monthly step "phase2-sources" (api/src/modules/sources/phase2.ts).
INSERT INTO src_sources (id, name, country, jurisdiction, category, official, authority_tier, authority_basis, website, api_url, languages, datasets, connector, connector_config,
    collection, access, access_note, priority, enabled, trusted, notes, origin, managed_in_registry, added_by)
VALUES
  ('eu-ted-ai-procurement', 'Tenders Electronic Daily (TED): AI contract awards and tenders', NULL, 'EU', 'procurement_portal', true, 1, 'category:procurement_portal', 'https://ted.europa.eu', 'https://api.ted.europa.eu/v3/notices/search',
    ARRAY['en'], ARRAY['public-procurement'], 'search_api', '{"method":"research_run","search_rules":["EU-1"],"rules_table":"ppr_search_rules","period_from":"2024-01-01"}', 'manual', 'public',
    'Research run with the written search rules (EU-1); every candidate needs the notice''s own AI words and the independent check.', 3, false, true,
    'Phase 2 C. Searched in the monthly research run, newest first.', 'registry', true, 'Monday prompt, Phase 4'),
  ('gb-contracts-finder-ai-procurement', 'Contracts Finder: AI contract awards and tenders', 'GB', 'GB', 'procurement_portal', true, 1, 'category:procurement_portal', 'https://www.contractsfinder.service.gov.uk', 'https://www.contractsfinder.service.gov.uk/api/rest/2/search_notices/json',
    ARRAY['en'], ARRAY['public-procurement'], 'search_api', '{"method":"research_run","search_rules":["UK-2"],"rules_table":"ppr_search_rules","period_from":"2024-01-01"}', 'manual', 'public',
    'Research run with the written search rules (UK-2).', 3, false, true, 'Phase 2 C.', 'registry', true, 'Monday prompt, Phase 4'),
  ('gb-find-a-tender-ai-procurement', 'Find a Tender: AI contract awards and tenders', 'GB', 'GB', 'procurement_portal', true, 1, 'category:procurement_portal', 'https://www.find-tender.service.gov.uk', 'https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages',
    ARRAY['en'], ARRAY['public-procurement'], 'search_api', '{"method":"research_run","search_rules":["UK-2"],"rules_table":"ppr_search_rules","period_from":"2024-01-01"}', 'manual', 'public',
    'Research run with the written search rules (UK-2).', 3, false, true, 'Phase 2 C.', 'registry', true, 'Monday prompt, Phase 4'),
  ('us-sam-gov-ai-procurement', 'SAM.gov contract opportunities: AI', 'US', 'US', 'procurement_portal', true, 1, 'category:procurement_portal', 'https://sam.gov', 'https://api.sam.gov/opportunities/v2/search',
    ARRAY['en'], ARRAY['public-procurement'], 'search_api', '{"method":"research_run","search_rules":["US-1"],"rules_table":"ppr_search_rules","period_from":"2024-01-01"}', 'manual', 'free_registration',
    'Research run with the written search rules (US-1). The API needs a free key (api.data.gov); without it the public search pages are read.', 3, false, true, 'Phase 2 C.', 'registry', true, 'Monday prompt, Phase 4'),
  ('us-usaspending-ai-procurement', 'USAspending: AI contract awards', 'US', 'US', 'procurement_portal', true, 1, 'category:procurement_portal', 'https://www.usaspending.gov', 'https://api.usaspending.gov/api/v2/search/spending_by_award/',
    ARRAY['en'], ARRAY['public-procurement'], 'search_api', '{"method":"research_run","search_rules":["US-1"],"rules_table":"ppr_search_rules","period_from":"2024-01-01"}', 'manual', 'public',
    'Research run with the written search rules (US-1).', 3, false, true, 'Phase 2 C.', 'registry', true, 'Monday prompt, Phase 4'),
  ('eu-gdpr-official-text', 'Regulation (EU) 2016/679 (GDPR), official text (Publications Office)', NULL, 'EU', 'gazette', true, 1, 'category:gazette', 'https://publications.europa.eu', NULL,
    ARRAY['en'], ARRAY['where-to-turn'], 'manual', '{"method":"research_run","used_for":"legal basis of complaint routes (Art. 22, 77)"}', 'manual', 'public',
    'Legal basis of the data-protection routes; read in the research run (eur-lex.europa.eu refuses automated requests, docs BLOCKED.md).', 4, false, true, 'Phase 2 A.', 'registry', true, 'Monday prompt, Phase 4'),
  ('int-seoul-frontier-ai-safety-commitments', 'Frontier AI Safety Commitments, AI Seoul Summit 2024 (GOV.UK)', 'GB', 'INT', 'government', true, 1, 'category:government', 'https://www.gov.uk/government/publications/frontier-ai-safety-commitments-ai-seoul-summit-2024/frontier-ai-safety-commitments-ai-seoul-summit-2024', NULL,
    ARRAY['en'], ARRAY['commitments-tracker'], 'html_page', '{"method":"change_detection","note":"signatories and text; a change becomes a lead for the research run"}', 'automatic', 'public',
    NULL, 3, true, true, 'Phase 2 B. Re-read monthly for changes (signatory list).', 'registry', true, 'Monday prompt, Phase 4'),
  ('us-voluntary-ai-commitments-2023', 'Voluntary AI Commitments, July 2023 (White House archive)', 'US', 'US', 'government', true, 1, 'category:government', 'https://bidenwhitehouse.archives.gov/wp-content/uploads/2023/07/Ensuring-Safe-Secure-and-Trustworthy-AI.pdf', NULL,
    ARRAY['en'], ARRAY['commitments-tracker'], 'pdf', '{"method":"change_detection"}', 'automatic', 'public',
    NULL, 5, true, true, 'Phase 2 B. Archived text; re-read monthly.', 'registry', true, 'Monday prompt, Phase 4')
ON CONFLICT (id) DO NOTHING;
