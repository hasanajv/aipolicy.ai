-- AI Law Provision Matrix: changes over time (S2), SCHEMA ONLY. Design: docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md
-- §2.2; owner decisions of 1 Dec 2026 (D1: a back-coded text is released like a first release, once per text version;
-- D5: public history shows basis and date only). Additive: no existing row is changed, nothing is removed. The data move
-- is migration 368 (a separate file, docs/architecture/MIGRATIONS.md rule 3).
--
--   aip_partial_date        the shared partial-date domain of the record contract (D10): YYYY, YYYY-MM or YYYY-MM-DD.
--                           Every new date of a document has a GENERATED *_precision and an aip_date_basis *_basis sibling.
--   lpm_text_versions       one text of one law (proposal, adopted text, each amended or consolidated text); exactly one
--                           is current; its standing (law, draft of an adopted law, never law, …) with the quoted source.
--   lpm_text_files          the saved copies of a text version (repository file or evidence storage), with sha256.
--   lpm_cell_versions       THE LEDGER: every published state of an answer, tied to one text version, append-only. Each
--                           row says why it exists: first_coding | text_change | correction | codebook_change.
--   lpm_law_links           sourced links between different instruments (repealed and re-enacted, replaced, same subject).
--   lpm_text_signals        what the monthly text watch noticed (append-only).
--   lpm_recode_tasks        the queue: one open task per law.
--   lpm_text_validity       view: the join point for the AI Regulation Panel (law, text version, standing, effective dates).
--   lpm_cells               + text_version_id, current_version_id (the pointer to its ledger row), retrieved_at, text_file_sha256
--   lpm_laws                + matrix_role ('current' | 'history_only')
--   lpm_settings            + public_api_history (the second public switch, default off), ledger_mirror (see below)
--   lpm_cell_history.action + 'version_published'
--
-- Rules kept by the database:
--   lpm_cell_versions_guard            kind fits (a correction and a codebook change keep the text version; a text change
--                                      moves to a later text version of the same law); a published row never changes
--                                      except superseded_at / superseded_by and state → 'withdrawn' with a note; the
--                                      first-release guard PER TEXT VERSION (the AI-check account approves first_coding
--                                      only, never a run item, never after the text version's first release closed);
--                                      the monthly gate by run stamp (aip_gate_assert 'law-text-versions').
--   lpm_cells_mirror (deferred)        while lpm_settings.ledger_mirror is on: a published cell points to a published
--                                      ledger row with the same content hash. The switch is OFF here: store.ts does not
--                                      write the ledger yet (package P1). It can be switched on only when every published
--                                      cell already has its ledger row (lpm_settings_mirror_ready), and never off again
--                                      except by dropping the trigger (rollback).
--   lpm_text_versions_guard            identity frozen; first release closes once; a text whose standing is not 'law'
--                                      cannot be the current text of a law with matrix_role 'current'.
--   *_no_delete                        no row of the new tables is ever deleted (record contract rule 4); every foreign
--                                      key is ON DELETE RESTRICT.
--
-- Rollback: UPDATE lpm_settings SET public_api_history = false; DROP TRIGGER lpm_cells_mirror ON lpm_cells; the tables
-- and columns may stay (they only add information). Nothing is deleted.

-- ------------------------------------------------------------------ shared date helpers (record contract D10–D12)
DO $$ BEGIN
  CREATE DOMAIN aip_partial_date AS text CHECK (VALUE ~ '^[0-9]{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12][0-9]|3[01]))?)?$');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE OR REPLACE FUNCTION aip_date_precision(d text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE length(d) WHEN 4 THEN 'year' WHEN 7 THEN 'month' WHEN 10 THEN 'day' END
$$;
-- Compares two partial dates AT THE PRECISION BOTH HAVE (a month-only date is never read as its first or last day):
-- -1, 0 or 1; NULL when either is missing.
CREATE OR REPLACE FUNCTION aip_partial_date_cmp(a text, b text) RETURNS integer LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN a IS NULL OR b IS NULL THEN NULL
              WHEN left(a, least(length(a), length(b))) COLLATE "C" < left(b, least(length(a), length(b))) COLLATE "C" THEN -1
              WHEN left(a, least(length(a), length(b))) COLLATE "C" > left(b, least(length(a), length(b))) COLLATE "C" THEN 1
              ELSE 0 END
$$;
CREATE OR REPLACE FUNCTION aip_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'no_delete: rows of % are never deleted (withdraw, retire or supersede the row instead)', TG_TABLE_NAME USING ERRCODE = 'check_violation'; END $$;

-- ------------------------------------------------------------------ the target (the code registry seeds it too; here so
-- that an upgraded database has the row before aip_record_types references it)
INSERT INTO aip_targets (id, kind, label, ds_dataset, record_tables, collector, run, gated, default_frequency, label_follows_schedule, sla_days, expected_items_per_run, min_precision, datasets, first_release_open, fail_closed)
VALUES ('law-text-versions', 'matrix', 'AI Law Provision Matrix (text versions and answer history)', false, '{lpm_text_versions,lpm_cell_versions}',
        '{"kind":"step","step":"provision-matrix-text-watch"}'::jsonb, true, true, 'monthly', true, 10, NULL, 0.95, '{}', true, true)
ON CONFLICT (id) DO NOTHING;

-- ------------------------------------------------------------------ columns added to existing tables
ALTER TABLE lpm_settings ADD COLUMN IF NOT EXISTS public_api_history boolean NOT NULL DEFAULT false;
ALTER TABLE lpm_settings ADD COLUMN IF NOT EXISTS ledger_mirror boolean NOT NULL DEFAULT false;
ALTER TABLE lpm_laws ADD COLUMN IF NOT EXISTS matrix_role text NOT NULL DEFAULT 'current';
ALTER TABLE lpm_laws DROP CONSTRAINT IF EXISTS lpm_laws_matrix_role_check;
ALTER TABLE lpm_laws ADD CONSTRAINT lpm_laws_matrix_role_check CHECK (matrix_role IN ('current', 'history_only'));

DO $$
DECLARE c text;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint WHERE conrelid = 'lpm_cell_history'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%recheck_flagged%' LOOP
    EXECUTE format('ALTER TABLE lpm_cell_history DROP CONSTRAINT %I', c);
  END LOOP;
END $$;
ALTER TABLE lpm_cell_history ADD CONSTRAINT lpm_cell_history_action_check
  CHECK (action IN ('imported','edited','approved','rejected','unpublished','reopened','recheck_flagged','recheck_cleared','version_published'));

-- ------------------------------------------------------------------ lpm_text_versions
CREATE TABLE IF NOT EXISTS lpm_text_versions (
  id                        text PRIMARY KEY,                                   -- <law_id>@<slug>, stable: eu-ai-act@2024-oj
  law_id                    text NOT NULL REFERENCES lpm_laws(id) ON DELETE RESTRICT,
  seq                       integer NOT NULL CHECK (seq > 0),                   -- order inside the law, by the date of the text
  stage                     text NOT NULL CHECK (stage IN ('draft','adopted','amended')),
  text_form                 text CHECK (text_form IN ('official_journal','session_law_or_chaptered','code_as_published','official_consolidation','bill_print','gazette')),   -- NULL: not recorded yet (a law missing from the seed of migration 368; a review task is open)
  standing                  text NOT NULL CHECK (standing IN ('never_law','draft_of_adopted_law','pending_draft','law','enacted_never_applied')),
  standing_reason           text CHECK (standing_reason IN ('vetoed','rejected','lapsed','withdrawn','repealed_before_application')),
  standing_quote            text,                                               -- the official words that show the standing
  standing_url              text CHECK (standing_url IS NULL OR standing_url ~ '^https://'),
  standing_retrieved_at     timestamptz,
  official_ref              text,                                               -- CELEX, chapter number, act number, bill print number
  amending_act              text,                                               -- the act that produced an 'amended' text
  instrument_record_id      uuid REFERENCES intel_records(id) ON DELETE RESTRICT,   -- the amending act's own Law & Standards record (never a copy of its fields)
  text_date                 aip_partial_date,                                   -- date of this text (proposal, adoption, consolidation)
  text_date_precision       text GENERATED ALWAYS AS (aip_date_precision(text_date)) STORED,
  text_date_basis           aip_date_basis,
  effective_from            aip_partial_date,                                   -- when this text became the law's applicable text (NULL: never applied)
  effective_from_precision  text GENERATED ALWAYS AS (aip_date_precision(effective_from)) STORED,
  effective_from_basis      aip_date_basis,
  effective_to              aip_partial_date,
  effective_to_precision    text GENERATED ALWAYS AS (aip_date_precision(effective_to)) STORED,
  effective_to_basis        aip_date_basis,
  effective_quote           text,
  effective_articles        text,
  next_change_on            aip_partial_date,                                   -- a change already enacted that takes effect later (signal scheduled_change)
  next_change_on_precision  text GENERATED ALWAYS AS (aip_date_precision(next_change_on)) STORED,
  next_change_on_basis      aip_date_basis,
  next_change_note          text,
  next_change_url           text CHECK (next_change_url IS NULL OR next_change_url ~ '^https://'),
  language                  text NOT NULL CHECK (language ~ '^[a-z]{2,3}$'),
  language_note             text,
  source_url                text NOT NULL CHECK (source_url ~ '^https://'),
  source_note               text,
  text_style                text,                                               -- the article-cutting style of quote-check.ts
  retrieved_at              timestamptz NOT NULL,
  retrieved_at_estimated    boolean NOT NULL DEFAULT false,                     -- true: not recorded when the text was read; the coding date stands in
  amendment_check_on        date,
  amendment_check_on_precision text GENERATED ALWAYS AS (CASE WHEN amendment_check_on IS NULL THEN NULL ELSE 'day' END) STORED,
  amendment_check_on_basis  aip_date_basis,
  amendment_check_result    text CHECK (amendment_check_result IN ('complete','not_completed')),
  amendment_check_note      text,
  codebook_version          integer REFERENCES lpm_codebooks(version) ON DELETE RESTRICT,
  coded_on                  date,
  coded_on_precision        text GENERATED ALWAYS AS (CASE WHEN coded_on IS NULL THEN NULL ELSE 'day' END) STORED,
  coded_on_basis            aip_date_basis,
  coder                     text,
  is_current                boolean NOT NULL DEFAULT false,
  state                     text NOT NULL DEFAULT 'planned' CHECK (state IN ('planned','text_saved','coded','published','withheld')),
  first_release_open        boolean NOT NULL DEFAULT true,                      -- decision D1: per text version, closes once
  first_release_closed_at   timestamptz,
  first_release_closed_by   text,
  run_id                    bigint REFERENCES mu_runs(id) ON DELETE RESTRICT,
  collector_job_id          bigint,
  created_by_kind           text NOT NULL DEFAULT 'system' CHECK (created_by_kind IN ('person','system')),
  created_at                timestamptz NOT NULL DEFAULT now(),
  updated_at                timestamptz NOT NULL DEFAULT now(),
  UNIQUE (law_id, seq),
  UNIQUE (id, law_id),
  CONSTRAINT lpm_text_versions_id_names_the_law CHECK (id ~ '^[a-z0-9][a-z0-9-]{2,59}@[a-z0-9][a-z0-9.-]{1,59}$' AND split_part(id, '@', 1) = law_id),
  -- "Never law" and "enacted, never applied" are claims about a law: they need the reason and the official words.
  CONSTRAINT lpm_text_versions_standing_reason_fits CHECK (CASE standing
      WHEN 'never_law' THEN standing_reason IS NOT NULL AND standing_reason IN ('vetoed','rejected','lapsed','withdrawn')
      WHEN 'enacted_never_applied' THEN standing_reason IS NOT NULL AND standing_reason = 'repealed_before_application'
      ELSE standing_reason IS NULL END),
  CONSTRAINT lpm_text_versions_standing_sourced CHECK (standing_reason IS NULL
    OR (coalesce(btrim(standing_quote), '') <> '' AND standing_url IS NOT NULL AND standing_retrieved_at IS NOT NULL)),
  CONSTRAINT lpm_text_versions_amended_names_the_act CHECK (stage <> 'amended' OR coalesce(btrim(amending_act), '') <> ''),
  CONSTRAINT lpm_text_versions_date_bases CHECK ((text_date IS NULL OR text_date_basis IS NOT NULL) AND (effective_from IS NULL OR effective_from_basis IS NOT NULL)
    AND (effective_to IS NULL OR effective_to_basis IS NOT NULL) AND (next_change_on IS NULL OR next_change_on_basis IS NOT NULL)
    AND (amendment_check_on IS NULL OR amendment_check_on_basis IS NOT NULL) AND (coded_on IS NULL OR coded_on_basis IS NOT NULL)),
  CONSTRAINT lpm_text_versions_closed_has_who CHECK (first_release_open OR (first_release_closed_at IS NOT NULL AND first_release_closed_by IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS lpm_text_versions_one_current ON lpm_text_versions (law_id) WHERE is_current;
CREATE INDEX IF NOT EXISTS lpm_text_versions_run_idx ON lpm_text_versions (run_id) WHERE run_id IS NOT NULL;

CREATE OR REPLACE FUNCTION lpm_text_versions_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE role text;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id OR NEW.law_id IS DISTINCT FROM OLD.law_id THEN
      RAISE EXCEPTION 'text_version_identity: the id and the law of text version % never change', OLD.id USING ERRCODE = 'check_violation';
    END IF;
    IF OLD.first_release_open = false AND NEW.first_release_open = true THEN
      RAISE EXCEPTION 'first_release_closed: the first release of text version % is closed and cannot be reopened', OLD.id USING ERRCODE = 'check_violation';
    END IF;
    IF OLD.first_release_open AND NOT NEW.first_release_open THEN
      NEW.first_release_closed_at := coalesce(NEW.first_release_closed_at, now());
      NEW.first_release_closed_by := coalesce(NEW.first_release_closed_by, 'system');
    END IF;
    NEW.updated_at := now();
  END IF;
  IF NEW.is_current AND NEW.standing <> 'law' THEN
    SELECT matrix_role INTO role FROM lpm_laws WHERE id = NEW.law_id;
    IF role = 'current' THEN
      RAISE EXCEPTION 'never_law_not_current: text version % has standing "%" and cannot be the current text of a law counted in the matrix', NEW.id, NEW.standing USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS lpm_text_versions_guard ON lpm_text_versions;
CREATE TRIGGER lpm_text_versions_guard BEFORE INSERT OR UPDATE ON lpm_text_versions FOR EACH ROW EXECUTE FUNCTION lpm_text_versions_guard();

-- The same rule from the law's side: a history-only law cannot be made 'current' while its current text is not law.
CREATE OR REPLACE FUNCTION lpm_laws_matrix_role_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.matrix_role = 'current' AND EXISTS (SELECT 1 FROM lpm_text_versions t WHERE t.law_id = NEW.id AND t.is_current AND t.standing <> 'law') THEN
    RAISE EXCEPTION 'never_law_not_current: law % cannot be counted in the matrix while its current text is not law', NEW.id USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS lpm_laws_matrix_role_guard ON lpm_laws;
CREATE TRIGGER lpm_laws_matrix_role_guard BEFORE UPDATE OF matrix_role ON lpm_laws FOR EACH ROW EXECUTE FUNCTION lpm_laws_matrix_role_guard();

-- ------------------------------------------------------------------ lpm_text_files
CREATE TABLE IF NOT EXISTS lpm_text_files (
  id               bigserial PRIMARY KEY,
  text_version_id  text NOT NULL REFERENCES lpm_text_versions(id) ON DELETE RESTRICT,
  file_name        text NOT NULL,
  sha256           text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  bytes            integer NOT NULL CHECK (bytes >= 0),
  storage          text NOT NULL CHECK (storage IN ('repo','evidence')),     -- repo: api/data/law-provisions/texts/; evidence: api/storage/evidence/<sha256>.txt
  source_url       text CHECK (source_url IS NULL OR source_url ~ '^https://'),
  retrieved_at     timestamptz NOT NULL,
  position         integer NOT NULL DEFAULT 0,
  created_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (text_version_id, sha256)
);

-- ------------------------------------------------------------------ the ledger
-- One definition of "the content of an answer", used by the ledger's generated hash and by the mirror check.
CREATE OR REPLACE FUNCTION lpm_content_hash(p_value text, p_structured jsonb, p_articles text, p_quote text, p_translation text, p_note text, p_source_url text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT md5(coalesce(p_value, '') || E'\x1f' || coalesce(p_structured, '{}'::jsonb)::text || E'\x1f' || coalesce(p_articles, '') || E'\x1f' || coalesce(p_quote, '') || E'\x1f'
          || coalesce(p_translation, '') || E'\x1f' || coalesce(p_note, '') || E'\x1f' || coalesce(p_source_url, ''))
$$;

CREATE TABLE IF NOT EXISTS lpm_cell_versions (
  id                  bigserial PRIMARY KEY,                -- public id lpm:<law>/<provision>@<text-slug>#<version_no>; the pid in aip_verdicts
  law_id              text NOT NULL REFERENCES lpm_laws(id) ON DELETE RESTRICT,
  provision_key       text NOT NULL,
  codebook_version    integer NOT NULL,
  text_version_id     text NOT NULL,
  cell_id             bigint REFERENCES lpm_cells(id) ON DELETE RESTRICT,   -- answers of the current text; NULL for back-coded earlier texts
  version_no          integer NOT NULL CHECK (version_no > 0),              -- per (law, provision, text version); set by the trigger when left out
  change_kind         text NOT NULL CHECK (change_kind IN ('first_coding','text_change','correction','codebook_change')),
  prev_version_id     bigint REFERENCES lpm_cell_versions(id) ON DELETE RESTRICT,
  carried_forward     boolean NOT NULL DEFAULT false,       -- text_change only: identical answer, quotation found again in the cited article of the new text
  value               text NOT NULL CHECK (value IN ('present','partial','absent','not_applicable','unclear')),
  structured          jsonb NOT NULL DEFAULT '{}',
  articles            text,
  quote               text,
  quote_language      text CHECK (quote_language IS NULL OR quote_language ~ '^[a-z]{2,3}$'),
  quote_translation   text,
  source_url          text NOT NULL CHECK (source_url ~ '^https://'),
  note                text,
  coded_on            date NOT NULL,
  coded_on_precision  text GENERATED ALWAYS AS ('day') STORED,
  coded_on_basis      aip_date_basis NOT NULL DEFAULT 'person_entered',
  coder               text NOT NULL,
  second_pass         text CHECK (second_pass IN ('agree','changed')),
  content_hash        text GENERATED ALWAYS AS (lpm_content_hash(value, structured, articles, quote, quote_translation, note, source_url)) STORED,
  text_file_sha256    text CHECK (text_file_sha256 IS NULL OR text_file_sha256 ~ '^[0-9a-f]{64}$'),
  quote_check         text NOT NULL DEFAULT 'not_checked' CHECK (quote_check IN ('pass','fail','not_checked')),
  retrieved_at        timestamptz,
  change_reason       text,                                 -- public for corrections
  correction_entry_id bigint REFERENCES corr_entries(id) ON DELETE RESTRICT,
  state               text NOT NULL DEFAULT 'candidate' CHECK (state IN ('candidate','published','rejected','withdrawn')),
  approval_basis      text NOT NULL DEFAULT 'person_review' CHECK (approval_basis IN ('person_review','owner_decision_batch','first_release_ai_checked','migration_carry_over')),
  approval_ref        text,
  approved_by_staff   uuid REFERENCES staff_users(id) ON DELETE RESTRICT,
  approved_by_name    text,                                 -- internal (decision D5: the public history shows basis and date only)
  approved_at         timestamptz,
  review_note         text,
  published_at        timestamptz,
  superseded_at       timestamptz,
  superseded_by       bigint REFERENCES lpm_cell_versions(id) ON DELETE RESTRICT,
  reconstructed       boolean NOT NULL DEFAULT false,       -- built from lpm_cell_history by migration 368
  reconstructed_from  bigint,                               -- the lpm_cell_history line a row of the data move rests on
  run_id              bigint REFERENCES mu_runs(id) ON DELETE RESTRICT,
  collector_job_id    bigint,
  created_by_kind     text NOT NULL DEFAULT 'system' CHECK (created_by_kind IN ('person','system')),
  created_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (law_id, provision_key, text_version_id, version_no),
  FOREIGN KEY (codebook_version, provision_key) REFERENCES lpm_provisions(codebook_version, key) ON DELETE RESTRICT,
  FOREIGN KEY (text_version_id, law_id) REFERENCES lpm_text_versions(id, law_id) ON DELETE RESTRICT,
  -- the five rules of lpm_cells (migration 341), on every version
  CONSTRAINT lpm_cv_evidence_required CHECK (value NOT IN ('present','partial') OR (coalesce(btrim(articles), '') <> '' AND coalesce(btrim(quote), '') <> '')),
  CONSTRAINT lpm_cv_quote_has_article CHECK (coalesce(btrim(quote), '') = '' OR coalesce(btrim(articles), '') <> ''),
  CONSTRAINT lpm_cv_note_required CHECK (value IN ('present','partial') OR coalesce(btrim(note), '') <> ''),
  CONSTRAINT lpm_cv_quote_short CHECK (quote IS NULL OR length(quote) <= 600),
  CONSTRAINT lpm_cv_translation_marked CHECK (coalesce(btrim(quote), '') = '' OR coalesce(quote_language, 'en') = 'en' OR coalesce(btrim(quote_translation), '') <> ''),
  -- the kind of change
  CONSTRAINT lpm_cv_first_has_no_previous CHECK ((change_kind = 'first_coding') = (prev_version_id IS NULL)),
  CONSTRAINT lpm_cv_reason_required CHECK (change_kind NOT IN ('correction','codebook_change') OR coalesce(btrim(change_reason), '') <> ''),
  CONSTRAINT lpm_cv_carried_forward_is_a_text_change CHECK (NOT carried_forward OR change_kind = 'text_change'),
  -- A published correction has its public corrections-log entry (content rule 7). A row the data move of migration 368
  -- built from the old trail names its trail line instead (reconstructed_from).
  CONSTRAINT lpm_cv_correction_is_logged CHECK (NOT (state IN ('published','withdrawn') AND change_kind = 'correction' AND reconstructed_from IS NULL) OR correction_entry_id IS NOT NULL),
  CONSTRAINT lpm_cv_reconstructed_is_carry_over CHECK (NOT reconstructed OR (approval_basis = 'migration_carry_over' AND reconstructed_from IS NOT NULL)),
  -- approval
  CONSTRAINT lpm_cv_published_by_an_approving_account CHECK (state NOT IN ('published','withdrawn') OR (approved_at IS NOT NULL AND published_at IS NOT NULL
    AND (approved_by_staff IS NOT NULL OR approval_basis = 'migration_carry_over')
    AND (approval_basis <> 'first_release_ai_checked' OR coalesce(btrim(approval_ref), '') <> ''))),
  CONSTRAINT lpm_cv_rejected_with_reason CHECK (state NOT IN ('rejected','withdrawn') OR coalesce(btrim(review_note), '') <> ''),
  CONSTRAINT lpm_cv_superseded_pair CHECK ((superseded_at IS NULL) = (superseded_by IS NULL))
);
CREATE INDEX IF NOT EXISTS lpm_cell_versions_answer_idx ON lpm_cell_versions (law_id, provision_key, text_version_id, version_no);
CREATE INDEX IF NOT EXISTS lpm_cell_versions_text_idx ON lpm_cell_versions (text_version_id, state);
CREATE INDEX IF NOT EXISTS lpm_cell_versions_cell_idx ON lpm_cell_versions (cell_id) WHERE cell_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS lpm_cell_versions_published_idx ON lpm_cell_versions (published_at, change_kind) WHERE state = 'published';
CREATE INDEX IF NOT EXISTS lpm_cell_versions_run_idx ON lpm_cell_versions (run_id) WHERE run_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS lpm_cell_versions_prev_idx ON lpm_cell_versions (prev_version_id) WHERE prev_version_id IS NOT NULL;

ALTER TABLE lpm_cells ADD COLUMN IF NOT EXISTS text_version_id text REFERENCES lpm_text_versions(id) ON DELETE RESTRICT;
ALTER TABLE lpm_cells ADD COLUMN IF NOT EXISTS current_version_id bigint REFERENCES lpm_cell_versions(id) ON DELETE RESTRICT;
ALTER TABLE lpm_cells ADD COLUMN IF NOT EXISTS retrieved_at timestamptz;
ALTER TABLE lpm_cells ADD COLUMN IF NOT EXISTS text_file_sha256 text;
CREATE INDEX IF NOT EXISTS lpm_cells_text_version_idx ON lpm_cells (text_version_id) WHERE text_version_id IS NOT NULL;

-- A ledger row that only writes down a cell the existing guards of lpm_cells already let through (same content, same
-- approval) and that has no ledger row yet: the data move of migration 368, and the store while it still publishes the
-- cell first. Such a row makes no new approval, so the approval guards below have nothing to check.
CREATE OR REPLACE FUNCTION lpm_cv_mirrors_published_cell(v lpm_cell_versions) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT v.cell_id IS NOT NULL AND EXISTS (SELECT 1 FROM lpm_cells c WHERE c.id = v.cell_id AND c.state = 'published' AND c.current_version_id IS NULL
    AND c.law_id = v.law_id AND c.provision_key = v.provision_key
    AND lpm_content_hash(c.value, c.structured, c.articles, c.quote, c.quote_translation, c.note, c.source_url) = lpm_content_hash(v.value, v.structured, v.articles, v.quote, v.quote_translation, v.note, v.source_url)
    AND c.approved_at IS NOT DISTINCT FROM v.approved_at AND c.approved_by_staff IS NOT DISTINCT FROM v.approved_by_staff AND c.run_id IS NOT DISTINCT FROM v.run_id)
$$;

CREATE OR REPLACE FUNCTION lpm_cell_versions_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE prev record; t_new record; t_prev record; cell record; kind text; publishing boolean;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id OR NEW.law_id IS DISTINCT FROM OLD.law_id OR NEW.provision_key IS DISTINCT FROM OLD.provision_key
       OR NEW.text_version_id IS DISTINCT FROM OLD.text_version_id OR NEW.version_no IS DISTINCT FROM OLD.version_no OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'ledger_identity: the law, question, text version and number of answer version % never change', OLD.id USING ERRCODE = 'check_violation';
    END IF;
    -- append-only: a published, withdrawn or rejected row keeps its content
    IF OLD.state IN ('published','withdrawn','rejected') THEN
      -- (generated columns are not computed yet in a BEFORE trigger, so they are left out of the comparison)
      IF (to_jsonb(NEW) - ARRAY['superseded_at','superseded_by','state','review_note','content_hash','coded_on_precision']) IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['superseded_at','superseded_by','state','review_note','content_hash','coded_on_precision']) THEN
        RAISE EXCEPTION 'ledger_immutable: answer version % is % and its content never changes (publish a new version instead)', OLD.id, OLD.state USING ERRCODE = 'check_violation';
      END IF;
      IF NEW.state IS DISTINCT FROM OLD.state AND NOT (OLD.state = 'published' AND NEW.state = 'withdrawn') THEN
        RAISE EXCEPTION 'ledger_immutable: answer version % is %; the only later state is withdrawn', OLD.id, OLD.state USING ERRCODE = 'check_violation';
      END IF;
      IF NEW.review_note IS DISTINCT FROM OLD.review_note AND NOT (OLD.state = 'published' AND NEW.state = 'withdrawn') THEN
        RAISE EXCEPTION 'ledger_immutable: the note of answer version % changes only when it is withdrawn', OLD.id USING ERRCODE = 'check_violation';
      END IF;
      IF OLD.superseded_at IS NOT NULL AND (NEW.superseded_at IS DISTINCT FROM OLD.superseded_at OR NEW.superseded_by IS DISTINCT FROM OLD.superseded_by) THEN
        RAISE EXCEPTION 'ledger_immutable: answer version % was superseded once; the stamp never changes', OLD.id USING ERRCODE = 'check_violation';
      END IF;
      RETURN NEW;
    END IF;
  ELSE
    IF NEW.version_no IS NULL THEN
      SELECT coalesce(max(version_no), 0) + 1 INTO NEW.version_no FROM lpm_cell_versions WHERE law_id = NEW.law_id AND provision_key = NEW.provision_key AND text_version_id = NEW.text_version_id;
    END IF;
  END IF;

  -- the cell it belongs to is the same answer
  IF NEW.cell_id IS NOT NULL THEN
    SELECT law_id, provision_key INTO cell FROM lpm_cells WHERE id = NEW.cell_id;
    IF cell.law_id IS DISTINCT FROM NEW.law_id OR cell.provision_key IS DISTINCT FROM NEW.provision_key THEN
      RAISE EXCEPTION 'ledger_cell: cell % is not the answer %/%', NEW.cell_id, NEW.law_id, NEW.provision_key USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  -- lpm_cell_versions_kind_fits
  IF NEW.prev_version_id IS NOT NULL THEN
    SELECT law_id, provision_key, text_version_id, codebook_version, state INTO prev FROM lpm_cell_versions WHERE id = NEW.prev_version_id;
    IF prev.law_id IS DISTINCT FROM NEW.law_id OR prev.provision_key IS DISTINCT FROM NEW.provision_key THEN
      RAISE EXCEPTION 'kind_fits: answer version % follows a version of another law or question', coalesce(NEW.id::text, 'new') USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.change_kind IN ('correction','codebook_change') AND prev.text_version_id <> NEW.text_version_id THEN
      RAISE EXCEPTION 'kind_fits: a % keeps the text version of the answer it follows (% is not %); a new text is a text_change', NEW.change_kind, NEW.text_version_id, prev.text_version_id USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.change_kind = 'correction' AND prev.codebook_version <> NEW.codebook_version THEN
      RAISE EXCEPTION 'kind_fits: a correction keeps the codebook version (a redefined question is a codebook_change)' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.change_kind = 'codebook_change' AND prev.codebook_version = NEW.codebook_version THEN
      RAISE EXCEPTION 'kind_fits: a codebook_change needs another codebook version than the answer it follows' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.change_kind = 'text_change' THEN
      SELECT seq INTO t_new FROM lpm_text_versions WHERE id = NEW.text_version_id;
      SELECT seq INTO t_prev FROM lpm_text_versions WHERE id = prev.text_version_id;
      IF prev.text_version_id = NEW.text_version_id OR t_new.seq <= t_prev.seq THEN
        RAISE EXCEPTION 'kind_fits: a text_change moves to a later text version of the same law (a change of our reading of the same text is a correction)' USING ERRCODE = 'check_violation';
      END IF;
    END IF;
  END IF;

  publishing := NEW.state = 'published' AND (TG_OP = 'INSERT' OR OLD.state IS DISTINCT FROM 'published');
  IF publishing THEN
    NEW.published_at := coalesce(NEW.published_at, now());
    IF NOT NEW.reconstructed AND NOT lpm_cv_mirrors_published_cell(NEW) THEN
      -- lpm_cell_versions_first_release_guard: the first release PER TEXT VERSION (decision D1)
      SELECT account_kind INTO kind FROM staff_users WHERE id = NEW.approved_by_staff;
      IF NEW.approval_basis = 'first_release_ai_checked' THEN
        SELECT first_release_open INTO t_new FROM lpm_text_versions WHERE id = NEW.text_version_id;
        IF coalesce(kind, '') <> 'ai_check' THEN RAISE EXCEPTION 'first_release_guard: the AI-checked basis needs the AI-check account' USING ERRCODE = 'check_violation'; END IF;
        IF NEW.change_kind <> 'first_coding' THEN RAISE EXCEPTION 'first_release_guard: the AI-check account approves a first coding only; a % is approved by a person', NEW.change_kind USING ERRCODE = 'check_violation'; END IF;
        IF NEW.run_id IS NOT NULL THEN RAISE EXCEPTION 'first_release_guard: answer version % came in with monthly update %; a person approves it', NEW.id, NEW.run_id USING ERRCODE = 'check_violation'; END IF;
        IF EXISTS (SELECT 1 FROM lpm_cell_versions o WHERE o.law_id = NEW.law_id AND o.provision_key = NEW.provision_key AND o.text_version_id = NEW.text_version_id AND o.id <> NEW.id AND o.published_at IS NOT NULL) THEN
          RAISE EXCEPTION 'first_release_guard: this answer was published before for text version %; an AI-checked approval is for a first release only', NEW.text_version_id USING ERRCODE = 'check_violation';
        END IF;
        IF NOT coalesce(t_new.first_release_open, false) THEN RAISE EXCEPTION 'first_release_guard: the first release of text version % is closed; a person approves', NEW.text_version_id USING ERRCODE = 'check_violation'; END IF;
        IF coalesce(btrim(NEW.approval_ref), '') = '' THEN RAISE EXCEPTION 'first_release_guard: an AI-checked approval must name the verdicts it rests on' USING ERRCODE = 'check_violation'; END IF;
      ELSIF kind = 'ai_check' THEN
        RAISE EXCEPTION 'first_release_guard: the AI-check account approves nothing but first-release items (basis %)', NEW.approval_basis USING ERRCODE = 'check_violation';
      END IF;
      -- lpm_cell_versions_run_gate: the owner's approval of the monthly run (migration 358)
      PERFORM aip_gate_assert('law-text-versions', NEW.run_id, NEW.id::text, NULL, NEW.created_at);
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS lpm_cell_versions_guard ON lpm_cell_versions;
CREATE TRIGGER lpm_cell_versions_guard BEFORE INSERT OR UPDATE ON lpm_cell_versions FOR EACH ROW EXECUTE FUNCTION lpm_cell_versions_guard();

-- ------------------------------------------------------------------ the mirror: lpm_cells stays the current answer of the current text
CREATE OR REPLACE FUNCTION lpm_cells_unmirrored() RETURNS TABLE (cell_id bigint, problem text) LANGUAGE sql STABLE AS $$
  SELECT c.id, CASE WHEN c.current_version_id IS NULL THEN 'no ledger row' WHEN v.id IS NULL OR v.state <> 'published' THEN 'its ledger row is not published'
                    WHEN v.cell_id IS DISTINCT FROM c.id THEN 'its ledger row belongs to another cell' WHEN v.text_version_id IS DISTINCT FROM c.text_version_id THEN 'its ledger row is of another text version'
                    ELSE 'content differs from its ledger row' END
    FROM lpm_cells c LEFT JOIN lpm_cell_versions v ON v.id = c.current_version_id
   WHERE c.state = 'published' AND (c.current_version_id IS NULL OR v.id IS NULL OR v.state <> 'published' OR v.cell_id IS DISTINCT FROM c.id OR v.text_version_id IS DISTINCT FROM c.text_version_id
      OR v.content_hash <> lpm_content_hash(c.value, c.structured, c.articles, c.quote, c.quote_translation, c.note, c.source_url))
$$;
CREATE OR REPLACE FUNCTION lpm_cells_mirror() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE bad record;
BEGIN
  IF NOT coalesce((SELECT ledger_mirror FROM lpm_settings WHERE id), false) THEN RETURN NULL; END IF;
  SELECT u.* INTO bad FROM lpm_cells_unmirrored() u WHERE u.cell_id = NEW.id;   -- the row as it stands at commit
  IF FOUND THEN
    RAISE EXCEPTION 'ledger_mirror: published cell % (%/%): % — every published answer is written through the ledger (lpm_cell_versions)', NEW.id, NEW.law_id, NEW.provision_key, bad.problem USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS lpm_cells_mirror ON lpm_cells;
CREATE CONSTRAINT TRIGGER lpm_cells_mirror AFTER INSERT OR UPDATE ON lpm_cells DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION lpm_cells_mirror();

-- The mirror can be switched on only when it already holds, and is not switched off again.
CREATE OR REPLACE FUNCTION lpm_settings_mirror_ready() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE n integer;
BEGIN
  IF NEW.ledger_mirror AND NOT OLD.ledger_mirror THEN
    SELECT count(*)::int INTO n FROM lpm_cells_unmirrored();
    IF n > 0 THEN RAISE EXCEPTION 'ledger_mirror: % published cell(s) have no matching ledger row yet; run the data move (lpm_versions_backfill) first', n USING ERRCODE = 'check_violation'; END IF;
  ELSIF OLD.ledger_mirror AND NOT NEW.ledger_mirror THEN
    RAISE EXCEPTION 'ledger_mirror: the mirror check is not switched off (rollback: DROP TRIGGER lpm_cells_mirror ON lpm_cells)' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS lpm_settings_mirror_ready ON lpm_settings;
CREATE TRIGGER lpm_settings_mirror_ready BEFORE UPDATE OF ledger_mirror ON lpm_settings FOR EACH ROW EXECUTE FUNCTION lpm_settings_mirror_ready();

-- ------------------------------------------------------------------ lpm_law_links
CREATE TABLE IF NOT EXISTS lpm_law_links (
  id                 bigserial PRIMARY KEY,
  from_law_id        text NOT NULL REFERENCES lpm_laws(id) ON DELETE RESTRICT,     -- the earlier instrument
  to_law_id          text NOT NULL REFERENCES lpm_laws(id) ON DELETE RESTRICT,     -- the later instrument
  relation           text NOT NULL CHECK (relation IN ('repealed_and_reenacted_by','replaced_by','followed_by_same_subject')),
  basis              text NOT NULL CHECK (basis IN ('stated_in_the_later_text','stated_in_official_record','aipolicy_grouping')),
  quote              text,
  source_url         text CHECK (source_url IS NULL OR source_url ~ '^https://'),
  retrieved_at       timestamptz,
  relationship_id    uuid,                                  -- the intel_relationships row the link is derived from, when both laws have records (never typed twice)
  note               text,
  state              text NOT NULL DEFAULT 'candidate' CHECK (state IN ('candidate','published','rejected','withdrawn')),
  approval_basis     text NOT NULL DEFAULT 'person_review' CHECK (approval_basis IN ('person_review','owner_decision_batch','first_release_ai_checked','migration_carry_over')),
  approval_ref       text,
  approved_by_staff  uuid REFERENCES staff_users(id) ON DELETE RESTRICT,
  approved_by_name   text,
  approved_at        timestamptz,
  published_at       timestamptz,
  review_note        text,
  run_id             bigint REFERENCES mu_runs(id) ON DELETE RESTRICT,
  collector_job_id   bigint,
  created_by_kind    text NOT NULL DEFAULT 'system' CHECK (created_by_kind IN ('person','system')),
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (from_law_id, to_law_id, relation),
  CONSTRAINT lpm_law_links_two_laws CHECK (from_law_id <> to_law_id),
  -- A link an official text or record states carries those words; a grouping by aipolicy is labelled as such and has none to carry.
  CONSTRAINT lpm_law_links_stated_is_quoted CHECK (basis = 'aipolicy_grouping' OR (coalesce(btrim(quote), '') <> '' AND source_url IS NOT NULL AND retrieved_at IS NOT NULL)),
  CONSTRAINT lpm_law_links_published_by_a_person CHECK (state NOT IN ('published','withdrawn') OR (approved_by_staff IS NOT NULL AND approved_at IS NOT NULL AND published_at IS NOT NULL)),
  CONSTRAINT lpm_law_links_rejected_with_reason CHECK (state NOT IN ('rejected','withdrawn') OR coalesce(btrim(review_note), '') <> '')
);
-- A link is an editorial statement about two laws: a person publishes it, always (never the AI-check account).
CREATE OR REPLACE FUNCTION lpm_law_links_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.state = 'published' AND (TG_OP = 'INSERT' OR OLD.state IS DISTINCT FROM 'published') THEN
    IF NEW.approval_basis = 'first_release_ai_checked' OR EXISTS (SELECT 1 FROM staff_users WHERE id = NEW.approved_by_staff AND account_kind = 'ai_check') THEN
      RAISE EXCEPTION 'first_release_guard: a link between two laws is published by a person, never by the AI-check account' USING ERRCODE = 'check_violation';
    END IF;
    NEW.published_at := coalesce(NEW.published_at, now());
    PERFORM aip_gate_assert('law-text-versions', NEW.run_id, NEW.id::text, NULL, NEW.created_at);
  END IF;
  IF TG_OP = 'UPDATE' THEN NEW.updated_at := now(); END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS lpm_law_links_guard ON lpm_law_links;
CREATE TRIGGER lpm_law_links_guard BEFORE INSERT OR UPDATE ON lpm_law_links FOR EACH ROW EXECUTE FUNCTION lpm_law_links_guard();

-- ------------------------------------------------------------------ detection and queue
CREATE TABLE IF NOT EXISTS lpm_recode_tasks (
  id                    bigserial PRIMARY KEY,
  law_id                text NOT NULL REFERENCES lpm_laws(id) ON DELETE RESTRICT,
  from_text_version_id  text REFERENCES lpm_text_versions(id) ON DELETE RESTRICT,
  to_text_version_id    text REFERENCES lpm_text_versions(id) ON DELETE RESTRICT,
  status                text NOT NULL DEFAULT 'open' CHECK (status IN ('open','no_text_change','text_confirmed','awaiting_coding','coded','in_review','done')),
  scope                 jsonb NOT NULL DEFAULT '"all"',     -- "all" | "dates_only" | ["provision_key", …]
  decided_by_staff      uuid REFERENCES staff_users(id) ON DELETE RESTRICT,
  decided_by_name       text,
  decided_at            timestamptz,
  decision_note         text,
  run_id                bigint REFERENCES mu_runs(id) ON DELETE RESTRICT,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lpm_recode_tasks_scope_shape CHECK (scope IN ('"all"'::jsonb, '"dates_only"'::jsonb) OR jsonb_typeof(scope) = 'array'),
  -- "No text change" is a person's decision with its reason (for example: layout only).
  CONSTRAINT lpm_recode_tasks_no_change_reasoned CHECK (status <> 'no_text_change' OR (decided_by_staff IS NOT NULL AND decided_at IS NOT NULL AND coalesce(btrim(decision_note), '') <> ''))
);
CREATE UNIQUE INDEX IF NOT EXISTS lpm_recode_tasks_one_open ON lpm_recode_tasks (law_id) WHERE status NOT IN ('no_text_change','done');

CREATE TABLE IF NOT EXISTS lpm_text_signals (
  id               bigserial PRIMARY KEY,
  law_id           text NOT NULL REFERENCES lpm_laws(id) ON DELETE RESTRICT,
  text_version_id  text REFERENCES lpm_text_versions(id) ON DELETE RESTRICT,
  kind             text NOT NULL CHECK (kind IN ('document_changed','file_hash_changed','record_changed','relationship_added','scheduled_change','amendment_check_due','manual')),
  detail           text,
  evidence         jsonb NOT NULL DEFAULT '{}',             -- ids of chg_changes, old and new sha256, the record fields
  detected_at      timestamptz NOT NULL DEFAULT now(),
  run_id           bigint REFERENCES mu_runs(id) ON DELETE RESTRICT,
  task_id          bigint REFERENCES lpm_recode_tasks(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS lpm_text_signals_law_idx ON lpm_text_signals (law_id, detected_at);
CREATE INDEX IF NOT EXISTS lpm_text_signals_task_idx ON lpm_text_signals (task_id) WHERE task_id IS NOT NULL;
-- Append-only: a signal is what was seen on a day. Only its task may be set, once.
CREATE OR REPLACE FUNCTION lpm_text_signals_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (to_jsonb(NEW) - 'task_id') IS DISTINCT FROM (to_jsonb(OLD) - 'task_id') OR (OLD.task_id IS NOT NULL AND NEW.task_id IS DISTINCT FROM OLD.task_id) THEN
    RAISE EXCEPTION 'append_only: a text signal is never changed (only its task is set, once)' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS lpm_text_signals_append_only ON lpm_text_signals;
CREATE TRIGGER lpm_text_signals_append_only BEFORE UPDATE ON lpm_text_signals FOR EACH ROW EXECUTE FUNCTION lpm_text_signals_append_only();

-- ------------------------------------------------------------------ no delete, and the run stamp never changes
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['lpm_text_versions','lpm_text_files','lpm_cell_versions','lpm_law_links','lpm_recode_tasks','lpm_text_signals'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', t || '_no_delete', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE DELETE ON %I FOR EACH ROW EXECUTE FUNCTION aip_no_delete()', t || '_no_delete', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['lpm_text_versions','lpm_cell_versions','lpm_law_links'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', t || '_run_stamp_frozen', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OF run_id, collector_job_id ON %I FOR EACH ROW EXECUTE FUNCTION aip_run_stamp_frozen()', t || '_run_stamp_frozen', t);
  END LOOP;
END $$;

-- ------------------------------------------------------------------ the join point for the AI Regulation Panel (§2.11)
CREATE OR REPLACE VIEW lpm_text_validity AS
  SELECT t.law_id, t.id AS text_version_id, t.seq, t.standing, t.is_current, t.effective_from, t.effective_from_precision, t.effective_to, t.effective_to_precision
    FROM lpm_text_versions t;

-- ------------------------------------------------------------------ record types (record contract, migration 362)
INSERT INTO aip_record_types (code, family_table, id_prefix, dataset_id, is_database, is_observatory_view, note) VALUES
  ('lpm_text_versions', 'lpm_text_versions', NULL, 'law-text-versions', true, false, 'id <law>@<slug>'),
  ('lpm_cell_versions', 'lpm_cell_versions', NULL, 'law-text-versions', true, false, 'pid lpm:<law>/<provision>@<text-slug>#<version_no> in aip_verdicts'),
  ('lpm_law_links',     'lpm_law_links',     NULL, 'law-text-versions', true, false, 'bigserial ids')
ON CONFLICT (code) DO NOTHING;
