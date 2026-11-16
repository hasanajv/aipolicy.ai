-- OECD.AI Policy Navigator (the national AI policy database on oecd.ai, ~2,650 initiatives), read from the public JSON
-- endpoint its own pages load. Stored next to the STIP Compass entries as source 'oecd_ai'. The richer fields
-- (classification, sectors, principles, budget, evaluation, related initiatives, OECD source files) go in `details`.
ALTER TABLE intel_external_refs ADD COLUMN IF NOT EXISTS url            text;          -- the entry's page on the source site
ALTER TABLE intel_external_refs ADD COLUMN IF NOT EXISTS status         text;          -- Active / Inactive / …, as given
ALTER TABLE intel_external_refs ADD COLUMN IF NOT EXISTS category       text;          -- e.g. "National – Strategy", "Regulations, guidelines and standards"
ALTER TABLE intel_external_refs ADD COLUMN IF NOT EXISTS binding        text;          -- extent binding, as given
ALTER TABLE intel_external_refs ADD COLUMN IF NOT EXISTS summary        text;          -- the source's short description (internal until reuse terms are confirmed)
ALTER TABLE intel_external_refs ADD COLUMN IF NOT EXISTS details        jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE intel_external_refs ADD COLUMN IF NOT EXISTS files          text[] NOT NULL DEFAULT '{}';   -- documents the source hosts (PDFs)
ALTER TABLE intel_external_refs ADD COLUMN IF NOT EXISTS source_updated timestamptz;
CREATE INDEX IF NOT EXISTS intel_external_refs_category_idx ON intel_external_refs (source, category);
