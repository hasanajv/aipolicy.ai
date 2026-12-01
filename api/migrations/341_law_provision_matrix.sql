-- AI Law Provision Matrix (owner decision of 1 Dec 2026; docs/LAW-PROVISION-MATRIX.md): major AI laws coded clause by
-- clause against one codebook, every cell supported by the article and the exact words of the official text.
--
-- The matrix ATTACHES to Law & Standards records (lpm_laws.record_id → intel_records.id, one row per law); it never
-- repeats a law record: title, status, dates and the official address stay in intel_records and are read live.
--
--   lpm_settings       one row: the public API switch (rollback: public_api = false → every public route answers 404)
--   lpm_codebooks      codebook versions (a released version is never edited: api/src/modules/datasets/law-provisions/codebook.ts)
--   lpm_provisions     the provisions of each codebook version (theme, question, definition, structured fields)
--   lpm_laws           a coded law: which Law & Standards record, which text version and language were read, where, when
--   lpm_cells          one cell per law × provision: value, structured values, article, exact quotation, address, date
--                      coded, coder note; its review state; the re-check flag
--   lpm_cell_history   every change of a cell (who, what, the fields before and after, the cell as it stood)
--
-- Same rules as the observatory scaffold (066), kept by the database: a cell is a CANDIDATE until a person with a staff
-- account approves it (lpm_published_by_a_person); the import and every system step have no staff account. A cell that
-- says "present" or "partly" must carry its article, quotation and address (lpm_evidence_required). No AI.
-- The cells are not obs_records on purpose: a cell is not a record (no title, country or source list of its own), and
-- hundreds of cells in the shared record table would flood search, the duplicate engine and the dataset counts.
-- Rollback: UPDATE lpm_settings SET public_api = false; (nothing is deleted).

CREATE TABLE IF NOT EXISTS lpm_settings (
  id          boolean PRIMARY KEY DEFAULT true CHECK (id),
  public_api  boolean NOT NULL DEFAULT true,
  updated_by  text NOT NULL DEFAULT 'migration',
  updated_at  timestamptz NOT NULL DEFAULT now()
);
INSERT INTO lpm_settings (id) VALUES (true) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS lpm_codebooks (
  version      integer PRIMARY KEY CHECK (version > 0),
  title        text NOT NULL,
  released_on  date NOT NULL,
  notes        text,
  content_hash text NOT NULL,          -- of the provisions as released; the sync refuses a silent change
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS lpm_provisions (
  codebook_version integer NOT NULL REFERENCES lpm_codebooks(version) ON DELETE RESTRICT,
  key              text NOT NULL CHECK (key ~ '^[a-z][a-z0-9_]{2,40}$'),
  theme            text NOT NULL CHECK (theme IN ('scope','risk','obligations','gpai','rights','governance')),
  position         integer NOT NULL,
  label            text NOT NULL,
  question         text NOT NULL,
  definition       text NOT NULL,
  structured       jsonb NOT NULL DEFAULT '[]',
  depends_on       text,
  PRIMARY KEY (codebook_version, key)
);

CREATE TABLE IF NOT EXISTS lpm_laws (
  id                 text PRIMARY KEY CHECK (id ~ '^[a-z0-9][a-z0-9-]{2,59}$'),          -- stable key, e.g. 'eu-ai-act'
  record_id          uuid NOT NULL UNIQUE REFERENCES intel_records(id) ON DELETE RESTRICT,   -- the Law & Standards record
  short_name         text NOT NULL,                                                       -- column heading only
  jurisdiction       text NOT NULL,                                                       -- as shown in the matrix (a US state law names its state)
  text_version       text NOT NULL,                                                       -- which version of the text was read
  language           text NOT NULL CHECK (language ~ '^[a-z]{2,3}$'),                    -- language of the text coded
  language_note      text,
  source_url         text NOT NULL CHECK (source_url ~ '^https://'),
  source_note        text,
  codebook_version   integer NOT NULL REFERENCES lpm_codebooks(version) ON DELETE RESTRICT,
  coded_on           date NOT NULL,
  coder              text NOT NULL,
  position           integer NOT NULL DEFAULT 0,
  record_fingerprint text,                                                                -- the record's legal fields when coded or last re-checked
  recheck_reason     text,
  recheck_at         timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS lpm_cells (
  id                bigserial PRIMARY KEY,
  law_id            text NOT NULL REFERENCES lpm_laws(id) ON DELETE CASCADE,
  codebook_version  integer NOT NULL,
  provision_key     text NOT NULL,
  value             text NOT NULL CHECK (value IN ('present','partial','absent','not_applicable','unclear')),
  structured        jsonb NOT NULL DEFAULT '{}',
  articles          text,                    -- article or section numbers as cited
  quote             text,                    -- the exact words of the official text
  quote_language    text CHECK (quote_language IS NULL OR quote_language ~ '^[a-z]{2,3}$'),
  quote_translation text,                    -- aipolicy working translation of a non-English quotation (never official)
  source_url        text NOT NULL CHECK (source_url ~ '^https://'),
  coded_on          date NOT NULL,
  coder             text NOT NULL,
  note              text,
  second_pass       text CHECK (second_pass IN ('agree','changed')),   -- result of the coder's second reading of the cell against its quotation
  state             text NOT NULL DEFAULT 'candidate' CHECK (state IN ('candidate','published','rejected','unpublished')),
  review_note       text,
  approved_by_staff uuid REFERENCES staff_users(id),
  approved_by_name  text,
  approved_at       timestamptz,
  recheck           boolean NOT NULL DEFAULT false,
  recheck_reason    text,
  recheck_at        timestamptz,
  version           integer NOT NULL DEFAULT 1,
  created_by_kind   text NOT NULL DEFAULT 'system' CHECK (created_by_kind IN ('person','system')),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (law_id, provision_key),
  FOREIGN KEY (codebook_version, provision_key) REFERENCES lpm_provisions(codebook_version, key) ON DELETE RESTRICT,
  -- "Present" and "partly" are claims about the text: they need the article, the words and the address.
  CONSTRAINT lpm_evidence_required CHECK (value NOT IN ('present','partial')
    OR (coalesce(btrim(articles), '') <> '' AND coalesce(btrim(quote), '') <> '')),
  CONSTRAINT lpm_quote_has_article CHECK (coalesce(btrim(quote), '') = '' OR coalesce(btrim(articles), '') <> ''),
  -- Every other value says in words what was looked for and not found, or why the coder did not choose.
  CONSTRAINT lpm_note_required CHECK (value IN ('present','partial') OR coalesce(btrim(note), '') <> ''),
  CONSTRAINT lpm_quote_short CHECK (quote IS NULL OR length(quote) <= 600),
  CONSTRAINT lpm_translation_marked CHECK (coalesce(btrim(quote), '') = '' OR coalesce(quote_language, 'en') = 'en' OR coalesce(btrim(quote_translation), '') <> ''),
  CONSTRAINT lpm_published_by_a_person CHECK (state <> 'published' OR (approved_by_staff IS NOT NULL AND approved_at IS NOT NULL)),
  CONSTRAINT lpm_rejected_with_reason CHECK (state NOT IN ('rejected','unpublished') OR coalesce(btrim(review_note), '') <> '')
);
CREATE INDEX IF NOT EXISTS lpm_cells_state_idx ON lpm_cells (state, law_id);
CREATE INDEX IF NOT EXISTS lpm_cells_provision_idx ON lpm_cells (provision_key);

CREATE TABLE IF NOT EXISTS lpm_cell_history (
  id          bigserial PRIMARY KEY,
  cell_id     bigint NOT NULL REFERENCES lpm_cells(id) ON DELETE CASCADE,
  version     integer NOT NULL,
  at          timestamptz NOT NULL DEFAULT now(),
  actor       text NOT NULL,
  actor_kind  text NOT NULL CHECK (actor_kind IN ('person','system')),
  action      text NOT NULL CHECK (action IN ('imported','edited','approved','rejected','unpublished','reopened','recheck_flagged','recheck_cleared')),
  fields      jsonb NOT NULL DEFAULT '[]',     -- [{field, from, to}]
  snapshot    jsonb,                           -- the cell after the change
  note        text
);
CREATE INDEX IF NOT EXISTS lpm_cell_history_cell_idx ON lpm_cell_history (cell_id, id);
