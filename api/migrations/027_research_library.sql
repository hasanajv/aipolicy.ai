-- The public Research library (/research/library/ on the website, GET /v1/research/outputs).
-- research_outputs (022_weekly.sql) gains what a library entry needs. Every column is nullable or has a default, so
-- existing rows stay valid, and nothing appears on the website until an admin publishes it (published_at is set).
-- The public API returns a row only when: published_at IS NOT NULL, status is published/completed and
-- classification = 'public'.
ALTER TABLE research_outputs ADD COLUMN IF NOT EXISTS slug text;                                   -- set from the title at first publication, then stable
ALTER TABLE research_outputs ADD COLUMN IF NOT EXISTS doi text;
ALTER TABLE research_outputs ADD COLUMN IF NOT EXISTS publisher text;                              -- journal, series or publishing body
ALTER TABLE research_outputs ADD COLUMN IF NOT EXISTS abstract text;                               -- the authors' own abstract; "summary" may be AI-assisted
ALTER TABLE research_outputs ADD COLUMN IF NOT EXISTS countries text[] NOT NULL DEFAULT '{}';      -- ISO alpha-2
ALTER TABLE research_outputs ADD COLUMN IF NOT EXISTS topics text[] NOT NULL DEFAULT '{}';
ALTER TABLE research_outputs ADD COLUMN IF NOT EXISTS related_record_ids uuid[] NOT NULL DEFAULT '{}';  -- intel_records
ALTER TABLE research_outputs ADD COLUMN IF NOT EXISTS ai_summary boolean NOT NULL DEFAULT false;   -- true when the summary text was drafted with AI
ALTER TABLE research_outputs ADD COLUMN IF NOT EXISTS reviewed_by text;                            -- the admin who published it (never shown publicly)
ALTER TABLE research_outputs ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;
ALTER TABLE research_outputs ADD COLUMN IF NOT EXISTS published_at timestamptz;                    -- on the website since; NULL = not in the library
ALTER TABLE research_outputs ADD COLUMN IF NOT EXISTS updated_note text;                           -- public correction or update note
CREATE UNIQUE INDEX IF NOT EXISTS research_outputs_slug_idx ON research_outputs (slug) WHERE slug IS NOT NULL;
CREATE INDEX IF NOT EXISTS research_outputs_library_idx ON research_outputs (published_at DESC) WHERE published_at IS NOT NULL;
