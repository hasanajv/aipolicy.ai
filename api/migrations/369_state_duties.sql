-- Duties on the state (S3), SCHEMA ONLY. Design: docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md §3.3–3.4; lead
-- decisions D3 (a separate codebook and record type, not matrix questions) and D4 (a part of the AI Law Provision Matrix:
-- no new catalogue entry). Additive: no existing table is changed.
--
-- A duty on the state is an act the text of a law requires a government body to perform, with the deadline the text sets
-- and the text's own words. A delivery record says whether an OFFICIAL source shows the act was performed (date, the
-- source's words), or that no official notice was found on a stated date in a stated list of places.
--
--   sd_settings            one row: the public API switch, OFF until the first release is approved (content rule 1)
--   sd_law_scope           the laws covered, each with its own first release (closes once; pattern of migration 363)
--   sd_duties              head row per duty (SD-<law>-<nnn>): type, addressee, article, exact quotation, deadline
--   sd_duty_versions       append-only ledger of the published states of a duty (first_coding | text_change |
--                          correction | codebook_change)
--   sd_units               who must deliver: 'self', or each member of a named group (DE, FR, …)
--   sd_delivery            head row per duty × unit × period: status, evidence, "as of"
--   sd_delivery_versions   append-only: every published status with its evidence and approval (the time series)
--   sd_search_places       the declared places searched for a unit (retired with active = false, never deleted)
--   sd_searches            what was looked at, where and when (append-only)
--
-- Rules kept by the database:
--   sd_delivery_evidenced      done / done_after_deadline / partly / as_reported_by_commission need the official address,
--                              its words, the kind of source and the retrieval time, and EITHER the delivery date with its
--                              basis OR the statement that the date is not established (delivered_on_not_established:
--                              "Done (date not established)"; lead decision 1–2 of the release-1 content run). partly
--                              says which part.
--   sd_commission_report_fits  as_reported_by_commission: the ONLY evidence is the European Commission's statement, so
--                              the source is an EU institution's page (lead decision 3; never "done" on that list alone).
--   sd_after_deadline_fits     done_after_deadline only when an ESTABLISHED delivery date is after the due date AT THE
--                              PRECISION BOTH DATES HAVE (never derived from evidence_date, the date of the page); done
--                              never when its delivery date is after (a month-only date is not read as a day).
--   sd_absence_listed          (deferred) no_official_notice_found needs a search on its "as of" day, and a search that
--                              found nothing in EVERY required place of the unit on that day. An unreachable required
--                              place, or a possible notice, blocks the status.
--   first-release guard        the AI-check account approves a first coding / first record only, never an item of a
--                              monthly run, and only while the law's first release is open (sd_law_scope).
--   monthly gate               aip_gate_assert('state-duties', run stamp) on every publication (migration 358).
--   ledgers                    a published version never changes except superseded_at / superseded_by and
--                              state → 'withdrawn' with a note.
--   no delete                  on every sd_ table; every foreign key is ON DELETE RESTRICT.
-- Lead decisions of the release-1 content run (api/data/state-duties/release-1/LEAD-DECISIONS.md) that shaped this schema:
--   "date not established" is its own column, not a value of the shared enum aip_date_basis (a new enum value cannot be
--   used in the transaction that adds it, and the enum is the record contract's closed list of how a date is KNOWN);
--   evidence_date (the page date) beside delivered_on; status as_reported_by_commission; origin ai_research;
--   sd_search_places.duty_ids; recurrence allowed with deadline_kind none_stated ("every year; no first date stated");
--   a relative deadline may count BACK from its anchor (offset -P9M).
-- "Missed" is not a status: a passed deadline with no_official_notice_found is shown exactly as that.
--
-- Rollback: UPDATE sd_settings SET public_api = false (already the default); the tables may stay. Nothing is deleted.

INSERT INTO aip_targets (id, kind, label, ds_dataset, record_tables, collector, run, gated, default_frequency, label_follows_schedule, sla_days, expected_items_per_run, min_precision, datasets, first_release_open, fail_closed)
VALUES ('state-duties', 'matrix', 'Duties on the state (deadlines and delivery)', false, '{sd_duties,sd_delivery}',
        '{"kind":"jobs","step":"state-duties-check","jobTypes":["state_duties_check_unit"]}'::jsonb, true, true, 'monthly', true, 10, NULL, 0.95, '{}', true, true)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS sd_settings (
  id          boolean PRIMARY KEY DEFAULT true CHECK (id),
  public_api  boolean NOT NULL DEFAULT false,
  updated_by  text NOT NULL DEFAULT 'migration',
  updated_at  timestamptz NOT NULL DEFAULT now()
);
INSERT INTO sd_settings (id) VALUES (true) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS sd_law_scope (
  law_id                   text PRIMARY KEY REFERENCES lpm_laws(id) ON DELETE RESTRICT,
  first_release_open       boolean NOT NULL DEFAULT true,
  first_release_closed_at  timestamptz,
  first_release_closed_by  text,
  note                     text,
  created_at               timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sd_law_scope_closed_has_who CHECK (first_release_open OR (first_release_closed_at IS NOT NULL AND first_release_closed_by IS NOT NULL))
);
CREATE OR REPLACE FUNCTION sd_law_scope_first_release_once() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.law_id IS DISTINCT FROM OLD.law_id THEN RAISE EXCEPTION 'sd_law_scope: the law of a scope row never changes' USING ERRCODE = 'check_violation'; END IF;
  IF OLD.first_release_open = false AND NEW.first_release_open = true THEN
    RAISE EXCEPTION 'first_release_closed: the first release of the state duties of law % is closed and cannot be reopened', OLD.law_id USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.first_release_open AND NOT NEW.first_release_open THEN
    NEW.first_release_closed_at := coalesce(NEW.first_release_closed_at, now());
    NEW.first_release_closed_by := coalesce(NEW.first_release_closed_by, 'system');
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS sd_law_scope_first_release_once ON sd_law_scope;
CREATE TRIGGER sd_law_scope_first_release_once BEFORE UPDATE ON sd_law_scope FOR EACH ROW EXECUTE FUNCTION sd_law_scope_first_release_once();

-- ------------------------------------------------------------------ duties
CREATE TABLE IF NOT EXISTS sd_duties (
  id                          text PRIMARY KEY CHECK (id ~ '^SD-[a-z0-9][a-z0-9-]{2,59}-[0-9]{3}$'),      -- SD-<law>-<nnn>, stable
  law_id                      text NOT NULL REFERENCES sd_law_scope(law_id) ON DELETE RESTRICT,
  text_version_id             text NOT NULL,                                 -- deadlines are read from this text (a moved deadline is a text_change version)
  codebook_version            integer NOT NULL CHECK (codebook_version > 0), -- of the state-duties codebook (modules/datasets/state-duties/codebook.ts)
  duty_type                   text NOT NULL CHECK (duty_type IN ('authority_designation','implementing_rules','guidance','sandbox_or_facility','register_or_publication','report_or_review','institution_setup','plan_or_strategy','other')),
  addressee_as_written        text NOT NULL,
  addressee_kind              text NOT NULL CHECK (addressee_kind IN ('single_body','each_of_group')),
  addressee_group             text,                                          -- e.g. "the 27 EU Member States"
  addressee_entity_id         text REFERENCES ent_entities(id) ON DELETE RESTRICT,
  what                        text NOT NULL,                                 -- what must be done, in one neutral sentence
  articles                    text NOT NULL,
  quote                       text NOT NULL,
  quote_language              text CHECK (quote_language IS NULL OR quote_language ~ '^[a-z]{2,3}$'),
  quote_translation           text,
  source_url                  text NOT NULL CHECK (source_url ~ '^https://'),
  deadline_kind               text NOT NULL CHECK (deadline_kind IN ('absolute','relative','recurring','none_stated')),
  deadline_on                 aip_partial_date,                              -- as written, or computed for a relative deadline; the first due date of a recurring one
  deadline_on_precision       text GENERATED ALWAYS AS (aip_date_precision(deadline_on)) STORED,
  deadline_on_basis           aip_date_basis,
  deadline_computed           boolean NOT NULL DEFAULT false,                -- true: "computed by aipolicy" from the rule and the anchor
  deadline_rule_text          text,                                          -- "within twelve months of entry into force"
  deadline_anchor             text CHECK (deadline_anchor IN ('entry_into_force','publication','application','other_event')),
  deadline_offset             text CHECK (deadline_offset IS NULL OR deadline_offset ~ '^-?P(?=.)([0-9]+Y)?([0-9]+M)?([0-9]+W)?([0-9]+D)?$'),   -- ISO 8601: P12M; -P9M counts back from the anchor
  deadline_anchor_version_id  bigint REFERENCES lpm_cell_versions(id) ON DELETE RESTRICT,   -- the matrix answer the anchor date was read from
  deadline_articles           text,
  deadline_quote              text,
  recurrence                  text CHECK (recurrence IS NULL OR recurrence ~ '^P(?=.)([0-9]+Y)?([0-9]+M)?([0-9]+W)?([0-9]+D)?$'),             -- P2Y; also with deadline_kind none_stated: "every year; no first date stated"
  note                        text,
  coded_on                    date NOT NULL,
  coded_on_precision          text GENERATED ALWAYS AS ('day') STORED,
  coded_on_basis              aip_date_basis NOT NULL DEFAULT 'person_entered',
  coder                       text NOT NULL,
  retrieved_at                timestamptz NOT NULL,
  text_file_sha256            text CHECK (text_file_sha256 IS NULL OR text_file_sha256 ~ '^[0-9a-f]{64}$'),
  quote_check                 text NOT NULL DEFAULT 'not_checked' CHECK (quote_check IN ('pass','fail','not_checked')),
  state                       text NOT NULL DEFAULT 'candidate' CHECK (state IN ('candidate','published','rejected','unpublished')),
  approval_basis              text NOT NULL DEFAULT 'person_review' CHECK (approval_basis IN ('person_review','owner_decision_batch','first_release_ai_checked','migration_carry_over')),
  approval_ref                text,
  approved_by_staff           uuid REFERENCES staff_users(id) ON DELETE RESTRICT,
  approved_by_name            text,
  approved_at                 timestamptz,
  first_published_at          timestamptz,
  review_note                 text,
  recheck                     boolean NOT NULL DEFAULT false,
  recheck_reason              text,
  version                     integer NOT NULL DEFAULT 1,
  current_version_id          bigint,                                        -- → sd_duty_versions (foreign key added below)
  run_id                      bigint REFERENCES mu_runs(id) ON DELETE RESTRICT,
  collector_job_id            bigint,
  created_by_kind             text NOT NULL DEFAULT 'system' CHECK (created_by_kind IN ('person','system','ai_model')),
  created_at                  timestamptz NOT NULL DEFAULT now(),
  updated_at                  timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (text_version_id, law_id) REFERENCES lpm_text_versions(id, law_id) ON DELETE RESTRICT,
  CONSTRAINT sd_duties_id_names_the_law CHECK (id = 'SD-' || law_id || '-' || right(id, 3)),
  CONSTRAINT sd_duties_evidence_required CHECK (btrim(articles) <> '' AND btrim(quote) <> '' AND btrim(what) <> '' AND btrim(addressee_as_written) <> ''),
  CONSTRAINT sd_duties_quote_short CHECK (length(quote) <= 600 AND (deadline_quote IS NULL OR length(deadline_quote) <= 600)),
  CONSTRAINT sd_duties_translation_marked CHECK (coalesce(quote_language, 'en') = 'en' OR coalesce(btrim(quote_translation), '') <> ''),
  CONSTRAINT sd_duties_group_named CHECK (addressee_kind <> 'each_of_group' OR coalesce(btrim(addressee_group), '') <> ''),
  CONSTRAINT sd_duties_absolute_deadline CHECK (deadline_kind <> 'absolute' OR (deadline_on IS NOT NULL AND coalesce(btrim(deadline_quote), '') <> '' AND NOT deadline_computed)),
  CONSTRAINT sd_duties_relative_deadline CHECK (deadline_kind <> 'relative' OR (coalesce(btrim(deadline_rule_text), '') <> '' AND deadline_anchor IS NOT NULL AND deadline_offset IS NOT NULL AND (deadline_on IS NULL OR deadline_computed))),
  CONSTRAINT sd_duties_recurring_deadline CHECK (deadline_kind <> 'recurring' OR (deadline_on IS NOT NULL AND recurrence IS NOT NULL)),
  CONSTRAINT sd_duties_no_deadline CHECK (deadline_kind <> 'none_stated' OR deadline_on IS NULL),
  CONSTRAINT sd_duties_other_has_note CHECK (duty_type <> 'other' OR coalesce(btrim(note), '') <> ''),
  CONSTRAINT sd_duties_date_bases CHECK (deadline_on IS NULL OR deadline_on_basis IS NOT NULL),
  CONSTRAINT sd_duties_published_by_an_approving_account CHECK (state <> 'published' OR (approved_by_staff IS NOT NULL AND approved_at IS NOT NULL
    AND (approval_basis <> 'first_release_ai_checked' OR coalesce(btrim(approval_ref), '') <> ''))),
  CONSTRAINT sd_duties_rejected_with_reason CHECK (state NOT IN ('rejected','unpublished') OR coalesce(btrim(review_note), '') <> '')
);
CREATE INDEX IF NOT EXISTS sd_duties_law_idx ON sd_duties (law_id, state);
CREATE INDEX IF NOT EXISTS sd_duties_run_idx ON sd_duties (run_id) WHERE run_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS sd_duty_versions (
  id                  bigserial PRIMARY KEY,
  duty_id             text NOT NULL REFERENCES sd_duties(id) ON DELETE RESTRICT,
  law_id              text NOT NULL,
  text_version_id     text NOT NULL,
  codebook_version    integer NOT NULL CHECK (codebook_version > 0),
  version_no          integer NOT NULL CHECK (version_no > 0),              -- per duty; set by the trigger when left out
  change_kind         text NOT NULL CHECK (change_kind IN ('first_coding','text_change','correction','codebook_change')),
  prev_version_id     bigint REFERENCES sd_duty_versions(id) ON DELETE RESTRICT,
  content             jsonb NOT NULL,                                       -- the duty's coded fields as published (type, addressee, what, article, quotation, deadline …)
  content_hash        text GENERATED ALWAYS AS (md5(content::text)) STORED,
  deadline_on         aip_partial_date,                                     -- copied out of content: the deadline series can be read without opening it
  deadline_on_precision text GENERATED ALWAYS AS (aip_date_precision(deadline_on)) STORED,
  deadline_on_basis   aip_date_basis,
  change_reason       text,
  correction_entry_id bigint REFERENCES corr_entries(id) ON DELETE RESTRICT,
  state               text NOT NULL DEFAULT 'candidate' CHECK (state IN ('candidate','published','rejected','withdrawn')),
  approval_basis      text NOT NULL DEFAULT 'person_review' CHECK (approval_basis IN ('person_review','owner_decision_batch','first_release_ai_checked','migration_carry_over')),
  approval_ref        text,
  approved_by_staff   uuid REFERENCES staff_users(id) ON DELETE RESTRICT,
  approved_by_name    text,
  approved_at         timestamptz,
  review_note         text,
  published_at        timestamptz,
  superseded_at       timestamptz,
  superseded_by       bigint REFERENCES sd_duty_versions(id) ON DELETE RESTRICT,
  run_id              bigint REFERENCES mu_runs(id) ON DELETE RESTRICT,
  collector_job_id    bigint,
  created_by_kind     text NOT NULL DEFAULT 'system' CHECK (created_by_kind IN ('person','system','ai_model')),
  created_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (duty_id, version_no),
  FOREIGN KEY (text_version_id, law_id) REFERENCES lpm_text_versions(id, law_id) ON DELETE RESTRICT,
  CONSTRAINT sd_dv_content_is_an_object CHECK (jsonb_typeof(content) = 'object'),
  CONSTRAINT sd_dv_first_has_no_previous CHECK ((change_kind = 'first_coding') = (prev_version_id IS NULL)),
  CONSTRAINT sd_dv_reason_required CHECK (change_kind NOT IN ('correction','codebook_change') OR coalesce(btrim(change_reason), '') <> ''),
  CONSTRAINT sd_dv_correction_is_logged CHECK (NOT (state IN ('published','withdrawn') AND change_kind = 'correction') OR correction_entry_id IS NOT NULL),
  CONSTRAINT sd_dv_date_bases CHECK (deadline_on IS NULL OR deadline_on_basis IS NOT NULL),
  CONSTRAINT sd_dv_published_by_an_approving_account CHECK (state NOT IN ('published','withdrawn') OR (approved_by_staff IS NOT NULL AND approved_at IS NOT NULL AND published_at IS NOT NULL
    AND (approval_basis <> 'first_release_ai_checked' OR coalesce(btrim(approval_ref), '') <> ''))),
  CONSTRAINT sd_dv_rejected_with_reason CHECK (state NOT IN ('rejected','withdrawn') OR coalesce(btrim(review_note), '') <> ''),
  CONSTRAINT sd_dv_superseded_pair CHECK ((superseded_at IS NULL) = (superseded_by IS NULL))
);
CREATE INDEX IF NOT EXISTS sd_duty_versions_run_idx ON sd_duty_versions (run_id) WHERE run_id IS NOT NULL;
ALTER TABLE sd_duties DROP CONSTRAINT IF EXISTS sd_duties_current_version_fk;
ALTER TABLE sd_duties ADD CONSTRAINT sd_duties_current_version_fk FOREIGN KEY (current_version_id) REFERENCES sd_duty_versions(id) ON DELETE RESTRICT;

-- ------------------------------------------------------------------ units and delivery
CREATE TABLE IF NOT EXISTS sd_units (
  duty_id       text NOT NULL REFERENCES sd_duties(id) ON DELETE RESTRICT,
  unit_code     text NOT NULL CHECK (unit_code ~ '^(self|[A-Z0-9][A-Z0-9-]{1,11})$'),   -- 'self' for a single body, or the member's code (DE, FR, …)
  unit_name     text NOT NULL,
  jurisdiction  text NOT NULL,                                -- the unit's own jurisdiction as its search places name it (sd_search_places.jurisdiction): the law's for 'self', the member's for a member
  country       text REFERENCES countries(code) ON DELETE RESTRICT,
  tracked       boolean NOT NULL DEFAULT true,                -- false: shown as "not yet checked by aipolicy"
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (duty_id, unit_code)
);

CREATE TABLE IF NOT EXISTS sd_search_places (
  id             text PRIMARY KEY CHECK (id ~ '^[A-Za-z0-9][A-Za-z0-9._-]{2,79}$'),
  jurisdiction   text NOT NULL,
  unit_code      text NOT NULL,                               -- 'self', a member's code, or 'each …' ("each Member State"): a place for EVERY member unit of the duties of that jurisdiction's law
  duty_ids       text[],                                      -- NULL: a place for every duty of the unit; set: for these duties only (ids of sd_duties)
  body           text NOT NULL,
  name           text NOT NULL,
  url            text NOT NULL CHECK (url ~ '^https://'),
  kind           text NOT NULL CHECK (kind IN ('official_gazette','government_site','regulator_site','parliament_record','eu_institution')),
  language       text CHECK (language IS NULL OR language ~ '^[a-z]{2,3}$'),
  search_terms   text[] NOT NULL DEFAULT '{}',
  required       boolean NOT NULL DEFAULT true,               -- a required place must be read before "no official notice found" can be said
  src_source_id  text REFERENCES src_sources(id) ON DELETE RESTRICT,
  active         boolean NOT NULL DEFAULT true,               -- a place is retired, never deleted
  retired_at     timestamptz,
  note           text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sd_search_places_retired_has_date CHECK (active OR retired_at IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS sd_search_places_unit_idx ON sd_search_places (jurisdiction, unit_code) WHERE active;

CREATE TABLE IF NOT EXISTS sd_delivery (
  id                     bigserial PRIMARY KEY,
  duty_id                text NOT NULL,
  unit_code              text NOT NULL,
  period                 text NOT NULL DEFAULT 'once' CHECK (period = 'once' OR period ~ '^[0-9]{4}(-[0-9]{2}(-[0-9]{2})?)?$'),   -- 'once' or the period's due date
  due_on                 aip_partial_date,                    -- copied from the duty at coding time
  due_on_precision       text GENERATED ALWAYS AS (aip_date_precision(due_on)) STORED,
  due_on_basis           aip_date_basis,
  status                 text NOT NULL DEFAULT 'not_assessed' CHECK (status IN ('done','done_after_deadline','partly','as_reported_by_commission','no_official_notice_found','not_yet_due','not_assessed')),
  delivered_on           aip_partial_date,
  delivered_on_precision text GENERATED ALWAYS AS (aip_date_precision(delivered_on)) STORED,
  delivered_on_basis     aip_date_basis,
  delivered_on_not_established boolean NOT NULL DEFAULT false,   -- true: an official source shows the act, not when it was done ("date not established"); delivered_on is then NULL
  delivered_on_note      text,                                -- how the date was read, or why none is established
  evidence_url           text CHECK (evidence_url IS NULL OR evidence_url ~ '^https://'),
  evidence_title         text,
  evidence_publisher     text,
  evidence_kind          text CHECK (evidence_kind IN ('official_gazette','government_site','regulator_site','parliament_record','eu_institution')),   -- official sources only
  evidence_quote         text,
  evidence_language      text CHECK (evidence_language IS NULL OR evidence_language ~ '^[a-z]{2,3}$'),
  evidence_translation   text,
  evidence_date          aip_partial_date,                    -- the date of the page itself ("page dated …"); never the delivery date, and never the ground of done_after_deadline
  evidence_date_precision text GENERATED ALWAYS AS (aip_date_precision(evidence_date)) STORED,
  evidence_date_basis    aip_date_basis,
  evidence_retrieved_at  timestamptz,
  evidence_sha256        text CHECK (evidence_sha256 IS NULL OR evidence_sha256 ~ '^[0-9a-f]{64}$'),
  part_note              text,
  as_of                  date,                                -- the day the status was last established
  state                  text NOT NULL DEFAULT 'candidate' CHECK (state IN ('candidate','published','rejected','unpublished')),
  approval_basis         text NOT NULL DEFAULT 'person_review' CHECK (approval_basis IN ('person_review','owner_decision_batch','first_release_ai_checked','migration_carry_over')),
  approval_ref           text,
  approved_by_staff      uuid REFERENCES staff_users(id) ON DELETE RESTRICT,
  approved_by_name       text,
  approved_at            timestamptz,
  first_published_at     timestamptz,
  review_note            text,
  version                integer NOT NULL DEFAULT 1,
  current_version_id     bigint,                              -- → sd_delivery_versions (foreign key added below)
  run_id                 bigint REFERENCES mu_runs(id) ON DELETE RESTRICT,
  collector_job_id       bigint,
  origin                 text NOT NULL DEFAULT 'person' CHECK (origin IN ('collector','person','government_response','ai_research')),
  created_at             timestamptz NOT NULL DEFAULT now(),
  updated_at             timestamptz NOT NULL DEFAULT now(),
  UNIQUE (duty_id, unit_code, period),
  FOREIGN KEY (duty_id, unit_code) REFERENCES sd_units(duty_id, unit_code) ON DELETE RESTRICT,
  CONSTRAINT sd_delivery_evidenced CHECK (status NOT IN ('done','done_after_deadline','partly','as_reported_by_commission') OR (evidence_url IS NOT NULL AND coalesce(btrim(evidence_quote), '') <> ''
    AND evidence_kind IS NOT NULL AND evidence_retrieved_at IS NOT NULL AND ((delivered_on IS NOT NULL AND delivered_on_basis IS NOT NULL) OR delivered_on_not_established))),
  CONSTRAINT sd_delivery_date_or_not_established CHECK (NOT (delivered_on_not_established AND delivered_on IS NOT NULL)),
  CONSTRAINT sd_commission_report_fits CHECK (status <> 'as_reported_by_commission' OR evidence_kind = 'eu_institution'),
  CONSTRAINT sd_delivery_part_named CHECK (status <> 'partly' OR coalesce(btrim(part_note), '') <> ''),
  CONSTRAINT sd_delivery_quote_short CHECK (evidence_quote IS NULL OR length(evidence_quote) <= 1500),
  CONSTRAINT sd_delivery_translation_marked CHECK (coalesce(btrim(evidence_quote), '') = '' OR coalesce(evidence_language, 'en') = 'en' OR coalesce(btrim(evidence_translation), '') <> ''),
  CONSTRAINT sd_after_deadline_fits CHECK ((status <> 'done_after_deadline' OR coalesce(aip_partial_date_cmp(delivered_on, due_on) = 1, false))
    AND (status <> 'done' OR due_on IS NULL OR delivered_on IS NULL OR aip_partial_date_cmp(delivered_on, due_on) <= 0)),
  CONSTRAINT sd_delivery_as_of_stated CHECK (status IN ('not_yet_due','not_assessed') OR as_of IS NOT NULL),
  CONSTRAINT sd_delivery_date_bases CHECK ((due_on IS NULL OR due_on_basis IS NOT NULL) AND (delivered_on IS NULL OR delivered_on_basis IS NOT NULL) AND (evidence_date IS NULL OR evidence_date_basis IS NOT NULL)),
  CONSTRAINT sd_delivery_published_by_an_approving_account CHECK (state <> 'published' OR (approved_by_staff IS NOT NULL AND approved_at IS NOT NULL
    AND (approval_basis <> 'first_release_ai_checked' OR coalesce(btrim(approval_ref), '') <> ''))),
  CONSTRAINT sd_delivery_rejected_with_reason CHECK (state NOT IN ('rejected','unpublished') OR coalesce(btrim(review_note), '') <> '')
);
CREATE INDEX IF NOT EXISTS sd_delivery_status_idx ON sd_delivery (status, state);
CREATE INDEX IF NOT EXISTS sd_delivery_run_idx ON sd_delivery (run_id) WHERE run_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS sd_delivery_versions (
  id                     bigserial PRIMARY KEY,
  delivery_id            bigint NOT NULL REFERENCES sd_delivery(id) ON DELETE RESTRICT,
  version_no             integer NOT NULL CHECK (version_no > 0),            -- per delivery; set by the trigger when left out
  change_kind            text NOT NULL CHECK (change_kind IN ('first_record','status_change','as_of_renewal','correction')),
  prev_version_id        bigint REFERENCES sd_delivery_versions(id) ON DELETE RESTRICT,
  due_on                 aip_partial_date,
  due_on_precision       text GENERATED ALWAYS AS (aip_date_precision(due_on)) STORED,
  due_on_basis           aip_date_basis,
  status                 text NOT NULL CHECK (status IN ('done','done_after_deadline','partly','as_reported_by_commission','no_official_notice_found','not_yet_due','not_assessed')),
  delivered_on           aip_partial_date,
  delivered_on_precision text GENERATED ALWAYS AS (aip_date_precision(delivered_on)) STORED,
  delivered_on_basis     aip_date_basis,
  delivered_on_not_established boolean NOT NULL DEFAULT false,   -- true: an official source shows the act, not when it was done ("date not established"); delivered_on is then NULL
  delivered_on_note      text,                                -- how the date was read, or why none is established
  evidence_url           text CHECK (evidence_url IS NULL OR evidence_url ~ '^https://'),
  evidence_title         text,
  evidence_publisher     text,
  evidence_kind          text CHECK (evidence_kind IN ('official_gazette','government_site','regulator_site','parliament_record','eu_institution')),
  evidence_quote         text,
  evidence_language      text CHECK (evidence_language IS NULL OR evidence_language ~ '^[a-z]{2,3}$'),
  evidence_translation   text,
  evidence_date          aip_partial_date,                    -- the date of the page itself ("page dated …"); never the delivery date, and never the ground of done_after_deadline
  evidence_date_precision text GENERATED ALWAYS AS (aip_date_precision(evidence_date)) STORED,
  evidence_date_basis    aip_date_basis,
  evidence_retrieved_at  timestamptz,
  evidence_sha256        text CHECK (evidence_sha256 IS NULL OR evidence_sha256 ~ '^[0-9a-f]{64}$'),
  part_note              text,
  as_of                  date,
  change_reason          text,
  correction_entry_id    bigint REFERENCES corr_entries(id) ON DELETE RESTRICT,
  state                  text NOT NULL DEFAULT 'candidate' CHECK (state IN ('candidate','published','rejected','withdrawn')),
  approval_basis         text NOT NULL DEFAULT 'person_review' CHECK (approval_basis IN ('person_review','owner_decision_batch','first_release_ai_checked','migration_carry_over')),
  approval_ref           text,
  approved_by_staff      uuid REFERENCES staff_users(id) ON DELETE RESTRICT,
  approved_by_name       text,
  approved_at            timestamptz,
  review_note            text,
  published_at           timestamptz,
  superseded_at          timestamptz,
  superseded_by          bigint REFERENCES sd_delivery_versions(id) ON DELETE RESTRICT,
  run_id                 bigint REFERENCES mu_runs(id) ON DELETE RESTRICT,
  collector_job_id       bigint,
  origin                 text NOT NULL DEFAULT 'person' CHECK (origin IN ('collector','person','government_response','ai_research')),
  created_at             timestamptz NOT NULL DEFAULT now(),
  UNIQUE (delivery_id, version_no),
  CONSTRAINT sd_dlv_first_has_no_previous CHECK ((change_kind = 'first_record') = (prev_version_id IS NULL)),
  CONSTRAINT sd_dlv_reason_required CHECK (change_kind <> 'correction' OR coalesce(btrim(change_reason), '') <> ''),
  CONSTRAINT sd_dlv_correction_is_logged CHECK (NOT (state IN ('published','withdrawn') AND change_kind = 'correction') OR correction_entry_id IS NOT NULL),
  CONSTRAINT sd_dlv_evidenced CHECK (status NOT IN ('done','done_after_deadline','partly','as_reported_by_commission') OR (evidence_url IS NOT NULL AND coalesce(btrim(evidence_quote), '') <> ''
    AND evidence_kind IS NOT NULL AND evidence_retrieved_at IS NOT NULL AND ((delivered_on IS NOT NULL AND delivered_on_basis IS NOT NULL) OR delivered_on_not_established))),
  CONSTRAINT sd_dlv_date_or_not_established CHECK (NOT (delivered_on_not_established AND delivered_on IS NOT NULL)),
  CONSTRAINT sd_dlv_commission_report_fits CHECK (status <> 'as_reported_by_commission' OR evidence_kind = 'eu_institution'),
  CONSTRAINT sd_dlv_part_named CHECK (status <> 'partly' OR coalesce(btrim(part_note), '') <> ''),
  CONSTRAINT sd_dlv_quote_short CHECK (evidence_quote IS NULL OR length(evidence_quote) <= 1500),
  CONSTRAINT sd_dlv_translation_marked CHECK (coalesce(btrim(evidence_quote), '') = '' OR coalesce(evidence_language, 'en') = 'en' OR coalesce(btrim(evidence_translation), '') <> ''),
  CONSTRAINT sd_dlv_after_deadline_fits CHECK ((status <> 'done_after_deadline' OR coalesce(aip_partial_date_cmp(delivered_on, due_on) = 1, false))
    AND (status <> 'done' OR due_on IS NULL OR delivered_on IS NULL OR aip_partial_date_cmp(delivered_on, due_on) <= 0)),
  CONSTRAINT sd_dlv_as_of_stated CHECK (status IN ('not_yet_due','not_assessed') OR as_of IS NOT NULL),
  CONSTRAINT sd_dlv_date_bases CHECK ((due_on IS NULL OR due_on_basis IS NOT NULL) AND (delivered_on IS NULL OR delivered_on_basis IS NOT NULL) AND (evidence_date IS NULL OR evidence_date_basis IS NOT NULL)),
  CONSTRAINT sd_dlv_published_by_an_approving_account CHECK (state NOT IN ('published','withdrawn') OR (approved_by_staff IS NOT NULL AND approved_at IS NOT NULL AND published_at IS NOT NULL
    AND (approval_basis <> 'first_release_ai_checked' OR coalesce(btrim(approval_ref), '') <> ''))),
  CONSTRAINT sd_dlv_rejected_with_reason CHECK (state NOT IN ('rejected','withdrawn') OR coalesce(btrim(review_note), '') <> ''),
  CONSTRAINT sd_dlv_superseded_pair CHECK ((superseded_at IS NULL) = (superseded_by IS NULL))
);
CREATE INDEX IF NOT EXISTS sd_delivery_versions_series_idx ON sd_delivery_versions (delivery_id, version_no);
CREATE INDEX IF NOT EXISTS sd_delivery_versions_run_idx ON sd_delivery_versions (run_id) WHERE run_id IS NOT NULL;
ALTER TABLE sd_delivery DROP CONSTRAINT IF EXISTS sd_delivery_current_version_fk;
ALTER TABLE sd_delivery ADD CONSTRAINT sd_delivery_current_version_fk FOREIGN KEY (current_version_id) REFERENCES sd_delivery_versions(id) ON DELETE RESTRICT;

CREATE TABLE IF NOT EXISTS sd_searches (
  id                bigserial PRIMARY KEY,
  delivery_id       bigint NOT NULL REFERENCES sd_delivery(id) ON DELETE RESTRICT,
  place_id          text NOT NULL REFERENCES sd_search_places(id) ON DELETE RESTRICT,
  searched_on       date NOT NULL,
  terms             text[] NOT NULL DEFAULT '{}',
  result            text NOT NULL CHECK (result IN ('nothing_found','possible_notice','unreachable')),
  http_status       integer,
  retrieved_at      timestamptz NOT NULL DEFAULT now(),
  page_sha256       text CHECK (page_sha256 IS NULL OR page_sha256 ~ '^[0-9a-f]{64}$'),
  hit_passage       text,
  run_id            bigint REFERENCES mu_runs(id) ON DELETE RESTRICT,
  collector_job_id  bigint,
  created_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sd_searches_hit_has_passage CHECK (result <> 'possible_notice' OR coalesce(btrim(hit_passage), '') <> '')
);
CREATE INDEX IF NOT EXISTS sd_searches_delivery_idx ON sd_searches (delivery_id, searched_on);

-- ------------------------------------------------------------------ approval guards
-- The first release of a law's state duties (owner decision of 1 Dec 2026, as for the matrix: AI-checked approval for a
-- first release only; every monthly change is a person's).
CREATE OR REPLACE FUNCTION sd_first_release_check(p_law text, p_basis text, p_staff uuid, p_first boolean, p_run bigint, p_ref text, p_what text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE kind text; open boolean;
BEGIN
  SELECT account_kind INTO kind FROM staff_users WHERE id = p_staff;
  IF p_basis = 'first_release_ai_checked' THEN
    SELECT first_release_open INTO open FROM sd_law_scope WHERE law_id = p_law;
    IF coalesce(kind, '') <> 'ai_check' THEN RAISE EXCEPTION 'first_release_guard: the AI-checked basis needs the AI-check account' USING ERRCODE = 'check_violation'; END IF;
    IF NOT p_first THEN RAISE EXCEPTION 'first_release_guard: % was published before or is a change; an AI-checked approval is for a first release only', p_what USING ERRCODE = 'check_violation'; END IF;
    IF p_run IS NOT NULL THEN RAISE EXCEPTION 'first_release_guard: % came in with monthly update %; a person approves it', p_what, p_run USING ERRCODE = 'check_violation'; END IF;
    IF NOT coalesce(open, false) THEN RAISE EXCEPTION 'first_release_guard: the first release of the state duties of law % is closed; a person approves', p_law USING ERRCODE = 'check_violation'; END IF;
    IF coalesce(btrim(p_ref), '') = '' THEN RAISE EXCEPTION 'first_release_guard: an AI-checked approval must name the verdicts it rests on' USING ERRCODE = 'check_violation'; END IF;
  ELSIF kind = 'ai_check' THEN
    RAISE EXCEPTION 'first_release_guard: the AI-check account approves nothing but first-release items (basis %)', p_basis USING ERRCODE = 'check_violation';
  END IF;
END $$;
-- The run stamp the gate reads: a collected row is 'collector:…' for the fail-closed rule of migration 358.
CREATE OR REPLACE FUNCTION sd_gate_origin(p_origin text) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT CASE WHEN p_origin = 'collector' THEN 'collector:state-duties-check' END $$;

CREATE OR REPLACE FUNCTION sd_duties_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id OR NEW.law_id IS DISTINCT FROM OLD.law_id THEN RAISE EXCEPTION 'sd_duties: the id and the law of duty % never change', OLD.id USING ERRCODE = 'check_violation'; END IF;
    NEW.updated_at := now();
  END IF;
  IF NEW.state = 'published' AND (TG_OP = 'INSERT' OR OLD.state IS DISTINCT FROM 'published') THEN
    PERFORM sd_first_release_check(NEW.law_id, NEW.approval_basis, NEW.approved_by_staff, TG_OP = 'INSERT' OR (OLD.first_published_at IS NULL AND OLD.version = 1), NEW.run_id, NEW.approval_ref, 'duty ' || NEW.id);
    PERFORM aip_gate_assert('state-duties', NEW.run_id, NEW.id, NULL, NEW.created_at);
    NEW.first_published_at := coalesce(CASE WHEN TG_OP = 'UPDATE' THEN OLD.first_published_at END, NEW.first_published_at, now());
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS sd_duties_guard ON sd_duties;
CREATE TRIGGER sd_duties_guard BEFORE INSERT OR UPDATE ON sd_duties FOR EACH ROW EXECUTE FUNCTION sd_duties_guard();

CREATE OR REPLACE FUNCTION sd_delivery_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE law text;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id OR NEW.duty_id IS DISTINCT FROM OLD.duty_id OR NEW.unit_code IS DISTINCT FROM OLD.unit_code OR NEW.period IS DISTINCT FROM OLD.period THEN
      RAISE EXCEPTION 'sd_delivery: the duty, unit and period of delivery record % never change', OLD.id USING ERRCODE = 'check_violation';
    END IF;
    NEW.updated_at := now();
  END IF;
  IF NEW.state = 'published' AND (TG_OP = 'INSERT' OR OLD.state IS DISTINCT FROM 'published') THEN
    SELECT law_id INTO law FROM sd_duties WHERE id = NEW.duty_id;
    PERFORM sd_first_release_check(law, NEW.approval_basis, NEW.approved_by_staff, TG_OP = 'INSERT' OR (OLD.first_published_at IS NULL AND OLD.version = 1), NEW.run_id, NEW.approval_ref, 'delivery record ' || NEW.id);
    PERFORM aip_gate_assert('state-duties', NEW.run_id, NEW.id::text, sd_gate_origin(NEW.origin), NEW.created_at);
    NEW.first_published_at := coalesce(CASE WHEN TG_OP = 'UPDATE' THEN OLD.first_published_at END, NEW.first_published_at, now());
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS sd_delivery_guard ON sd_delivery;
CREATE TRIGGER sd_delivery_guard BEFORE INSERT OR UPDATE ON sd_delivery FOR EACH ROW EXECUTE FUNCTION sd_delivery_guard();

-- One guard for both ledgers (TG_ARGV[0]: 'duty' | 'delivery'): identity, append-only, kind fits, approval.
CREATE OR REPLACE FUNCTION sd_ledger_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE law text; item text; prev record; s_new integer; s_prev integer; first_kind boolean;
  -- what may change after publication, and the generated columns (not computed yet in a BEFORE trigger)
  loose text[] := ARRAY['superseded_at','superseded_by','state','review_note','content_hash','deadline_on_precision','due_on_precision','delivered_on_precision','evidence_date_precision'];
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id OR NEW.version_no IS DISTINCT FROM OLD.version_no OR NEW.created_at IS DISTINCT FROM OLD.created_at
       OR (to_jsonb(NEW) ->> (TG_ARGV[0] || '_id')) IS DISTINCT FROM (to_jsonb(OLD) ->> (TG_ARGV[0] || '_id')) THEN
      RAISE EXCEPTION 'ledger_identity: the % and the number of version % never change', TG_ARGV[0], OLD.id USING ERRCODE = 'check_violation';
    END IF;
    IF OLD.state IN ('published','withdrawn','rejected') THEN
      IF (to_jsonb(NEW) - loose) IS DISTINCT FROM (to_jsonb(OLD) - loose) THEN
        RAISE EXCEPTION 'ledger_immutable: % version % is % and its content never changes (publish a new version instead)', TG_ARGV[0], OLD.id, OLD.state USING ERRCODE = 'check_violation';
      END IF;
      IF (NEW.state IS DISTINCT FROM OLD.state OR NEW.review_note IS DISTINCT FROM OLD.review_note) AND NOT (OLD.state = 'published' AND NEW.state = 'withdrawn') THEN
        RAISE EXCEPTION 'ledger_immutable: % version % is %; the only later state is withdrawn, with its note', TG_ARGV[0], OLD.id, OLD.state USING ERRCODE = 'check_violation';
      END IF;
      IF OLD.superseded_at IS NOT NULL AND (NEW.superseded_at IS DISTINCT FROM OLD.superseded_at OR NEW.superseded_by IS DISTINCT FROM OLD.superseded_by) THEN
        RAISE EXCEPTION 'ledger_immutable: % version % was superseded once; the stamp never changes', TG_ARGV[0], OLD.id USING ERRCODE = 'check_violation';
      END IF;
      RETURN NEW;
    END IF;
  END IF;

  IF TG_ARGV[0] = 'duty' THEN
    item := NEW.duty_id; first_kind := NEW.change_kind = 'first_coding';
    SELECT law_id INTO law FROM sd_duties WHERE id = NEW.duty_id;
    IF law IS DISTINCT FROM NEW.law_id THEN RAISE EXCEPTION 'ledger: duty % is not a duty of law %', NEW.duty_id, NEW.law_id USING ERRCODE = 'check_violation'; END IF;
    IF NEW.version_no IS NULL THEN SELECT coalesce(max(version_no), 0) + 1 INTO NEW.version_no FROM sd_duty_versions WHERE duty_id = NEW.duty_id; END IF;
    IF NEW.prev_version_id IS NOT NULL THEN
      SELECT duty_id, text_version_id, codebook_version INTO prev FROM sd_duty_versions WHERE id = NEW.prev_version_id;
      IF prev.duty_id IS DISTINCT FROM NEW.duty_id THEN RAISE EXCEPTION 'kind_fits: a duty version follows a version of the same duty' USING ERRCODE = 'check_violation'; END IF;
      IF NEW.change_kind IN ('correction','codebook_change') AND prev.text_version_id <> NEW.text_version_id THEN
        RAISE EXCEPTION 'kind_fits: a % keeps the text version of the duty version it follows; a new text is a text_change', NEW.change_kind USING ERRCODE = 'check_violation';
      END IF;
      IF NEW.change_kind = 'correction' AND prev.codebook_version <> NEW.codebook_version THEN RAISE EXCEPTION 'kind_fits: a correction keeps the codebook version' USING ERRCODE = 'check_violation'; END IF;
      IF NEW.change_kind = 'codebook_change' AND prev.codebook_version = NEW.codebook_version THEN RAISE EXCEPTION 'kind_fits: a codebook_change needs another codebook version' USING ERRCODE = 'check_violation'; END IF;
      IF NEW.change_kind = 'text_change' THEN
        SELECT seq INTO s_new FROM lpm_text_versions WHERE id = NEW.text_version_id;
        SELECT seq INTO s_prev FROM lpm_text_versions WHERE id = prev.text_version_id;
        IF prev.text_version_id = NEW.text_version_id OR s_new <= s_prev THEN
          RAISE EXCEPTION 'kind_fits: a text_change moves to a later text version of the same law (a change of our reading of the same text is a correction)' USING ERRCODE = 'check_violation';
        END IF;
      END IF;
    END IF;
  ELSE
    item := NEW.delivery_id::text; first_kind := NEW.change_kind = 'first_record';
    SELECT d.law_id INTO law FROM sd_delivery x JOIN sd_duties d ON d.id = x.duty_id WHERE x.id = NEW.delivery_id;
    IF NEW.version_no IS NULL THEN SELECT coalesce(max(version_no), 0) + 1 INTO NEW.version_no FROM sd_delivery_versions WHERE delivery_id = NEW.delivery_id; END IF;
    IF NEW.prev_version_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sd_delivery_versions p WHERE p.id = NEW.prev_version_id AND p.delivery_id = NEW.delivery_id) THEN
      RAISE EXCEPTION 'kind_fits: a delivery version follows a version of the same delivery record' USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  IF NEW.state = 'published' AND (TG_OP = 'INSERT' OR OLD.state IS DISTINCT FROM 'published') THEN
    NEW.published_at := coalesce(NEW.published_at, now());
    PERFORM sd_first_release_check(law, NEW.approval_basis, NEW.approved_by_staff, first_kind, NEW.run_id, NEW.approval_ref, TG_ARGV[0] || ' version ' || NEW.id);
    PERFORM aip_gate_assert('state-duties', NEW.run_id, item, CASE WHEN TG_ARGV[0] = 'delivery' THEN sd_gate_origin(to_jsonb(NEW) ->> 'origin') END, NEW.created_at);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS sd_duty_versions_guard ON sd_duty_versions;
CREATE TRIGGER sd_duty_versions_guard BEFORE INSERT OR UPDATE ON sd_duty_versions FOR EACH ROW EXECUTE FUNCTION sd_ledger_guard('duty');
DROP TRIGGER IF EXISTS sd_delivery_versions_guard ON sd_delivery_versions;
CREATE TRIGGER sd_delivery_versions_guard BEFORE INSERT OR UPDATE ON sd_delivery_versions FOR EACH ROW EXECUTE FUNCTION sd_ledger_guard('delivery');

-- ------------------------------------------------------------------ sd_absence_listed (deferred: read at commit)
-- "No official notice found as of [date]" is a statement about a list of places read on that day.
CREATE OR REPLACE FUNCTION sd_absence_problem(p_delivery bigint, p_as_of date) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT CASE
    WHEN p_as_of IS NULL THEN 'it has no "as of" day'
    WHEN NOT EXISTS (SELECT 1 FROM sd_searches s WHERE s.delivery_id = p_delivery AND s.searched_on = p_as_of) THEN 'no place was searched on ' || p_as_of
    ELSE (SELECT 'required place ' || p.id || ' was not read with the result "nothing found" on ' || p_as_of
            FROM sd_delivery x JOIN sd_units u ON u.duty_id = x.duty_id AND u.unit_code = x.unit_code
            JOIN sd_duties d ON d.id = x.duty_id JOIN lpm_laws l ON l.id = d.law_id
            JOIN sd_search_places p ON p.active AND p.required AND (p.duty_ids IS NULL OR x.duty_id = ANY(p.duty_ids))
             AND ((p.unit_code = u.unit_code AND p.jurisdiction = u.jurisdiction)                              -- the unit's own place
               OR (p.unit_code LIKE 'each %' AND u.unit_code <> 'self' AND p.jurisdiction = l.jurisdiction))   -- a place for every member unit of the law's group duties
           WHERE x.id = p_delivery AND NOT EXISTS (SELECT 1 FROM sd_searches s WHERE s.delivery_id = x.id AND s.place_id = p.id AND s.searched_on = p_as_of AND s.result = 'nothing_found')
           ORDER BY p.id LIMIT 1) END
$$;
CREATE OR REPLACE FUNCTION sd_absence_listed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r record; why text;
BEGIN
  IF TG_TABLE_NAME = 'sd_delivery' THEN SELECT id AS delivery_id, status, state, as_of INTO r FROM sd_delivery WHERE id = NEW.id;
  ELSE SELECT delivery_id, status, state, as_of INTO r FROM sd_delivery_versions WHERE id = NEW.id; END IF;
  IF r.status = 'no_official_notice_found' AND r.state IN ('candidate','published') THEN
    why := sd_absence_problem(r.delivery_id, r.as_of);
    IF why IS NOT NULL THEN
      RAISE EXCEPTION 'sd_absence_listed: "no official notice found" for delivery record % cannot be said: %', r.delivery_id, why USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS sd_absence_listed ON sd_delivery;
CREATE CONSTRAINT TRIGGER sd_absence_listed AFTER INSERT OR UPDATE OF status, state, as_of ON sd_delivery DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION sd_absence_listed();
DROP TRIGGER IF EXISTS sd_absence_listed ON sd_delivery_versions;
CREATE CONSTRAINT TRIGGER sd_absence_listed AFTER INSERT OR UPDATE OF status, state, as_of ON sd_delivery_versions DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION sd_absence_listed();

-- ------------------------------------------------------------------ append-only searches, no delete, frozen run stamps
CREATE OR REPLACE FUNCTION sd_searches_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'append_only: a search is what was looked at on a day; it is never changed' USING ERRCODE = 'check_violation'; END $$;
DROP TRIGGER IF EXISTS sd_searches_append_only ON sd_searches;
CREATE TRIGGER sd_searches_append_only BEFORE UPDATE ON sd_searches FOR EACH ROW EXECUTE FUNCTION sd_searches_append_only();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['sd_settings','sd_law_scope','sd_duties','sd_duty_versions','sd_units','sd_delivery','sd_delivery_versions','sd_search_places','sd_searches'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', t || '_no_delete', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE DELETE ON %I FOR EACH ROW EXECUTE FUNCTION aip_no_delete()', t || '_no_delete', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['sd_duties','sd_duty_versions','sd_delivery','sd_delivery_versions'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', t || '_run_stamp_frozen', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OF run_id, collector_job_id ON %I FOR EACH ROW EXECUTE FUNCTION aip_run_stamp_frozen()', t || '_run_stamp_frozen', t);
  END LOOP;
END $$;

-- ------------------------------------------------------------------ record types (record contract, migration 362)
INSERT INTO aip_record_types (code, family_table, id_prefix, dataset_id, is_database, is_observatory_view, note) VALUES
  ('sd_duties',            'sd_duties',            'SD', 'state-duties', true, false, 'id SD-<law>-<nnn>'),
  ('sd_delivery',          'sd_delivery',          NULL, 'state-duties', true, false, 'bigserial ids; one row per duty × unit × period'),
  ('sd_duty_versions',     'sd_duty_versions',     NULL, 'state-duties', true, false, 'append-only ledger of sd_duties'),
  ('sd_delivery_versions', 'sd_delivery_versions', NULL, 'state-duties', true, false, 'append-only ledger of sd_delivery (the time series)')
ON CONFLICT (code) DO NOTHING;
