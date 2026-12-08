-- 382: two public tools (Monday prompt of 7 Dec 2026, Phase 9; docs/OFFICE-LOOKUP.md, docs/CHART-EMBEDS.md).
--
-- A. "Look up a public office" (working name "Was an algorithm used on me?"): an index of the public bodies named in the
--    Global Algorithm Register (algo_systems.public_body), built by api/src/modules/office-lookup/build.ts from the
--    register's own rows. Nothing here is researched or written by AI; a person can correct names, abbreviations,
--    levels and merges (every change is logged in ofl_changes, never deleted).
--   * ofl_bodies: one public body per (country, level of government, region, normalised name). Rebuilt monthly; a body
--     with no live system any more is kept and marked (gone_at), never deleted. Fields a person set (edited) survive
--     the rebuild.
--   * ofl_aliases: every written form and abbreviation a person can search by.
--   * ofl_merges: merges of differently written names. 'auto_same_norm' = two written forms the existing normalisation
--     (body_norm, docs/DEDUPLICATION.md) makes equal; 'proposed' = a likely variant the rules found but did NOT merge.
--     An automatic merge counts as checked only when the independent checker marked it; unclear ones stay separate.
--   * ofl_coverage: the coverage note per country (which registers and levels of government our sources cover).
--     A "does not publish" claim needs a dated check of an official site (checks); otherwise the note says "no list
--     found in our sources".
--   * ofl_letter_templates: the letter to ask an office for information. A template is live only when both checks
--     (every sentence against the quoted law; the translations separately) passed with no open doubt (trigger).
--   * ofl_state: the go-live state written by `npm run office-lookup:live` (one row).
-- B. Charts others can embed:
--   * emb_loads: loads per chart, embedding site's domain (host only) and month. No cookie, no IP, no path, no person.

CREATE TABLE IF NOT EXISTS ofl_bodies (
  id               text PRIMARY KEY,                              -- 'PO-' + 10 hex of sha256(country|level|region|key)
  jurisdiction     text NOT NULL,                                 -- ISO country code as in the register (EU for EU institutions)
  level            text NOT NULL,                                 -- the register's level: national, regional, local, supranational, other_public
  region           text NOT NULL DEFAULT '',                      -- the register's subnational_unit ('' = none)
  key_norm         text NOT NULL,                                 -- the normalised name that groups the written forms
  name             text NOT NULL,                                 -- the written form used most often in the register
  names            jsonb NOT NULL DEFAULT '[]',                   -- [{ name, language, systems }] every written form, with its language
  abbreviations    text[] NOT NULL DEFAULT '{}',
  parent           text,                                          -- parent ministry or department: only where a person recorded it
  website          text,                                          -- official website: only where a person recorded it
  contact_page     text,                                          -- the office's official organisational contact page (never a person)
  body_type        text,                                          -- the register's public_body_type (most frequent)
  systems          integer NOT NULL DEFAULT 0,                    -- live published systems
  withdrawn        integer NOT NULL DEFAULT 0,                    -- systems withdrawn from their source (kept visible, marked)
  sources          text[] NOT NULL DEFAULT '{}',                  -- algo_sources ids
  first_seen       text,                                          -- the register snapshot the body first appeared in
  link_status      text CHECK (link_status IS NULL OR link_status IN ('ok','broken','not_checked')),
  link_checked_at  timestamptz,
  edited           jsonb NOT NULL DEFAULT '{}',                   -- fields a person set: they win over the rebuild
  built_at         timestamptz NOT NULL DEFAULT now(),
  gone_at          timestamptz,                                   -- no live system any more (kept, never deleted)
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS ofl_bodies_key ON ofl_bodies (jurisdiction, level, region, key_norm);
CREATE INDEX IF NOT EXISTS ofl_bodies_country_idx ON ofl_bodies (jurisdiction, level, region);

CREATE TABLE IF NOT EXISTS ofl_aliases (
  body_id     text NOT NULL REFERENCES ofl_bodies(id),
  alias       text NOT NULL,
  alias_norm  text NOT NULL,
  kind        text NOT NULL CHECK (kind IN ('name','abbreviation','staff')),
  PRIMARY KEY (body_id, alias_norm, kind)
);

CREATE TABLE IF NOT EXISTS ofl_merges (
  id           bigserial PRIMARY KEY,
  jurisdiction text NOT NULL,
  body_id      text,                                              -- the body the forms are (or would be) grouped in
  variant_a    text NOT NULL,
  variant_b    text NOT NULL,
  kind         text NOT NULL CHECK (kind IN ('auto_same_norm','proposed','staff')),
  status       text NOT NULL DEFAULT 'unchecked' CHECK (status IN ('unchecked','checked_same','checked_different','unclear')),
  checked_by   text,                                              -- 'checker: <model>' or 'admin: <name>'
  checked_at   timestamptz,
  note         text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (jurisdiction, variant_a, variant_b)
);

CREATE TABLE IF NOT EXISTS ofl_changes (
  id       bigserial PRIMARY KEY,
  body_id  text,
  field    text NOT NULL,
  old      jsonb,
  new      jsonb,
  by       text NOT NULL,
  note     text,
  at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ofl_coverage (
  jurisdiction  text PRIMARY KEY,
  levels        text[] NOT NULL DEFAULT '{}',                     -- levels of government our sources cover (computed)
  sources       jsonb NOT NULL DEFAULT '[]',                      -- [{ id, name, url }] (computed)
  note          text,                                             -- a person's factual addition (optional)
  checks        jsonb NOT NULL DEFAULT '[]',                      -- [{ claim, url, checked_on, by }] dated checks behind "does not publish"
  updated_at    timestamptz NOT NULL DEFAULT now(),
  updated_by    text NOT NULL DEFAULT 'build'
);

CREATE TABLE IF NOT EXISTS ofl_letter_templates (
  id                 text PRIMARY KEY,                            -- e.g. 'eu-gdpr', 'ch-federal-dsg', 'ch-zh'
  jurisdictions      text[] NOT NULL,                             -- countries it applies to ('EU' = EU institutions)
  levels             text[] NOT NULL DEFAULT '{}',                -- levels it applies to ('{}' = all)
  regions            text[] NOT NULL DEFAULT '{}',                -- regions it applies to ('{}' = all)
  law                text NOT NULL,
  articles           text NOT NULL,
  law_url            text NOT NULL,                               -- the official text
  version_date       text NOT NULL,                               -- the version of the law the sentences were checked against
  languages          jsonb NOT NULL DEFAULT '[]',                 -- [{ lang, official, sentences: [{ id, text, basis }] }]
  check_law          jsonb NOT NULL DEFAULT '{"status":"not_checked"}',          -- { status, by, date, notes, removed }
  check_translation  jsonb NOT NULL DEFAULT '{"status":"not_checked"}',
  lpm_law_id         text,                                        -- the law in the AI Law Provision Matrix, when it is there (its text signals)
  law_hash           text,                                        -- sha256 of the official text page when the checks ran (monthly comparison)
  law_read_at        timestamptz,
  status             text NOT NULL DEFAULT 'offline' CHECK (status IN ('offline','live','rechecking')),
  status_reason      text,
  updated_at         timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION ofl_template_live_rule() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'live' AND (coalesce(NEW.check_law->>'status', '') <> 'passed' OR coalesce(NEW.check_translation->>'status', '') <> 'passed') THEN
    RAISE EXCEPTION 'A letter template goes live only when both checks passed (the sentences against the law, and the translations). (ofl_template_checked)'
      USING ERRCODE = '23514', CONSTRAINT = 'ofl_template_checked';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ofl_template_live ON ofl_letter_templates;
CREATE TRIGGER ofl_template_live BEFORE INSERT OR UPDATE ON ofl_letter_templates FOR EACH ROW EXECUTE FUNCTION ofl_template_live_rule();

CREATE OR REPLACE FUNCTION ofl_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Rows of the office lookup are never deleted (a body with no live system is marked gone_at; a template is taken offline).'
    USING ERRCODE = '23514';
END $$;
DROP TRIGGER IF EXISTS ofl_bodies_no_delete ON ofl_bodies;
CREATE TRIGGER ofl_bodies_no_delete BEFORE DELETE ON ofl_bodies FOR EACH ROW EXECUTE FUNCTION ofl_no_delete();
DROP TRIGGER IF EXISTS ofl_changes_no_delete ON ofl_changes;
CREATE TRIGGER ofl_changes_no_delete BEFORE DELETE ON ofl_changes FOR EACH ROW EXECUTE FUNCTION ofl_no_delete();
DROP TRIGGER IF EXISTS ofl_templates_no_delete ON ofl_letter_templates;
CREATE TRIGGER ofl_templates_no_delete BEFORE DELETE ON ofl_letter_templates FOR EACH ROW EXECUTE FUNCTION ofl_no_delete();

CREATE TABLE IF NOT EXISTS ofl_state (
  id          integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  live        boolean NOT NULL DEFAULT false,
  status      jsonb NOT NULL DEFAULT '{}',
  updated_at  timestamptz NOT NULL DEFAULT now()
);
INSERT INTO ofl_state (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS emb_loads (
  chart_id  text NOT NULL,
  host      text NOT NULL,                                        -- the embedding site's domain only ('' = not sent)
  month     date NOT NULL CHECK (extract(day FROM month) = 1),
  n         integer NOT NULL DEFAULT 0,
  PRIMARY KEY (chart_id, host, month)
);
