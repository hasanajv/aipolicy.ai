-- M7.5 Corrections and organisation responses for every public dataset (docs/CORRECTIONS.md; brief §3 layer 4, §8,
-- §15 "correction route"; CLAUDE.md rule 7 "corrections are public").
--
--   corr_requests    what a member of the public (or a person on the staff, for a request received by e-mail) asks:
--                    a correction of a published record, or an organisation's response to a record naming it. Minimal
--                    personal data: name, e-mail and role are OPTIONAL and only used to answer; they are erased by the
--                    retention schedule (modules/corrections/retention.ts). Never public.
--   corr_decisions   every change of a request's status, with the reason and the person (append-only).
--   corr_entries     the dated PUBLIC correction history per record. Written by a person; public only once a person has
--                    published it; a published entry is never edited or deleted — it can only be withdrawn with a public
--                    note. An entry may point to the record version (rec_versions, news_story_versions,
--                    gov_indicator_versions) in which the change was made. It holds no requester data at all.
--   corr_responses   organisations' responses a person has reviewed: published next to the record ONLY with the
--                    organisation's consent (corr_response_published_with_consent), never edited silently (a shortened
--                    text needs a public note), withdrawn only with a note.
--   corr_public_history  view: published and withdrawn entries, plus the Incident Map's existing public corrections
--                    (im_corrections, unchanged and still managed in the case screen).
--
-- rev_tasks.kind gains 'correction' and 'organisation_response' (the CHECK is rebuilt from BOTH stored forms —
-- IN (...) and = ANY ('{...}'::text[]) — keeping every value already allowed). Additive; no existing row changes; no AI.

CREATE TABLE IF NOT EXISTS corr_requests (
  id               text PRIMARY KEY CHECK (id ~ '^CR-[0-9A-F]{8}$'),
  kind             text NOT NULL CHECK (kind IN ('correction','organisation_response')),
  dataset          text NOT NULL,                       -- ds_datasets id, or 'news' for an AIPolicy News article
  subject_type     text NOT NULL CHECK (subject_type ~ '^[a-z][a-z_]{2,40}$'),
  subject_id       text NOT NULL CHECK (char_length(subject_id) BETWEEN 1 AND 120),
  subject_title    text NOT NULL,                       -- the record's public title when the request arrived
  part             text CHECK (part IS NULL OR char_length(part) <= 200),            -- which part of the record (free text)
  message          text CHECK (message IS NULL OR char_length(message) BETWEEN 10 AND 5000),   -- NULL only once erased (spam)
  source_url       text CHECK (source_url IS NULL OR (source_url ~ '^https?://' AND char_length(source_url) <= 1000)),
  organisation     text CHECK (organisation IS NULL OR char_length(organisation) <= 200),
  -- contact (optional, used only to answer; erased by the retention schedule)
  requester_name   text CHECK (requester_name IS NULL OR char_length(requester_name) <= 200),
  requester_email  text CHECK (requester_email IS NULL OR char_length(requester_email) <= 254),
  requester_role   text CHECK (requester_role IS NULL OR char_length(requester_role) <= 200),
  contact_erased_at timestamptz,
  content_erased_at timestamptz,
  -- consent: an organisation response may be published next to the record with the organisation's name only if given
  consent_publish  boolean NOT NULL DEFAULT false,
  consent_at       timestamptz,
  origin           text NOT NULL DEFAULT 'public' CHECK (origin IN ('public','staff')),
  recorded_by      text,                                -- staff: who entered a request received another way
  status           text NOT NULL DEFAULT 'received' CHECK (status IN ('received','in_review','needs_information','accepted','partly_accepted','rejected',
                     'published','declined','duplicate','spam','withdrawn')),
  assignee         text,
  decision_reason  text,
  decided_by       text,
  decided_at       timestamptz,
  duplicate_of     text REFERENCES corr_requests(id),
  fingerprint      text NOT NULL,                       -- keyed hash of the record and the message (repeat submissions)
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT corr_response_names_the_organisation CHECK (kind <> 'organisation_response' OR (organisation IS NOT NULL AND btrim(organisation) <> '')),
  CONSTRAINT corr_consent_dated CHECK (NOT consent_publish OR consent_at IS NOT NULL),
  CONSTRAINT corr_status_fits_kind CHECK ((kind = 'correction' AND status NOT IN ('published','declined'))
                                       OR (kind = 'organisation_response' AND status NOT IN ('accepted','partly_accepted','rejected'))),
  CONSTRAINT corr_decided_with_reason CHECK (status IN ('received','in_review') OR (decision_reason IS NOT NULL AND btrim(decision_reason) <> '' AND decided_by IS NOT NULL AND decided_at IS NOT NULL)),
  CONSTRAINT corr_staff_origin_named CHECK (origin <> 'staff' OR recorded_by IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS corr_requests_subject_idx ON corr_requests (subject_type, subject_id);
CREATE INDEX IF NOT EXISTS corr_requests_open_idx ON corr_requests (status, created_at);
CREATE INDEX IF NOT EXISTS corr_requests_fp_idx ON corr_requests (fingerprint, created_at);

CREATE TABLE IF NOT EXISTS corr_decisions (
  id           bigserial PRIMARY KEY,
  request_id   text NOT NULL REFERENCES corr_requests(id),
  from_status  text,
  to_status    text NOT NULL,
  reason       text,
  by_id        uuid,
  by_name      text NOT NULL,
  at           timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS corr_decisions_request_idx ON corr_decisions (request_id, at);

CREATE TABLE IF NOT EXISTS corr_entries (
  id               bigserial PRIMARY KEY,
  dataset          text NOT NULL,
  subject_type     text NOT NULL CHECK (subject_type ~ '^[a-z][a-z_]{2,40}$'),
  subject_id       text NOT NULL,
  kind             text NOT NULL CHECK (kind IN ('correction','clarification','update')),
  entry_date       date NOT NULL,
  summary          text NOT NULL CHECK (char_length(btrim(summary)) BETWEEN 5 AND 1000),   -- public: what was wrong and what changed
  fields           text[] NOT NULL DEFAULT '{}',        -- public labels of the parts changed
  version          integer CHECK (version IS NULL OR version >= 1),
  version_source   text CHECK (version_source IS NULL OR version_source IN ('rec_versions','news_story_versions','gov_indicator_versions')),
  request_id       text REFERENCES corr_requests(id),   -- internal link, never public
  origin           text NOT NULL DEFAULT 'staff',       -- staff | news.editStory | backfill:news_stories.corrections
  state            text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft','published','withdrawn')),
  created_by       text NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  published_by     text,
  published_at     timestamptz,
  withdrawn_by     text,
  withdrawn_at     timestamptz,
  withdrawal_note  text,
  CONSTRAINT corr_entry_version_pair CHECK ((version IS NULL) = (version_source IS NULL)),
  CONSTRAINT corr_entry_published_by_a_person CHECK (state = 'draft' OR (published_by IS NOT NULL AND btrim(published_by) <> '' AND published_at IS NOT NULL)),
  CONSTRAINT corr_entry_withdrawn_with_note CHECK (state <> 'withdrawn' OR (withdrawn_by IS NOT NULL AND withdrawn_at IS NOT NULL AND withdrawal_note IS NOT NULL AND char_length(btrim(withdrawal_note)) >= 5))
);
CREATE INDEX IF NOT EXISTS corr_entries_subject_idx ON corr_entries (subject_type, subject_id, entry_date);
CREATE INDEX IF NOT EXISTS corr_entries_public_idx ON corr_entries (state, published_at);

CREATE TABLE IF NOT EXISTS corr_responses (
  id               bigserial PRIMARY KEY,
  request_id       text NOT NULL UNIQUE REFERENCES corr_requests(id),
  dataset          text NOT NULL,
  subject_type     text NOT NULL,
  subject_id       text NOT NULL,
  organisation     text NOT NULL CHECK (btrim(organisation) <> '' AND char_length(organisation) <= 200),
  entity_id        text,                                -- the canonical entity, when a person matched it
  response_text    text NOT NULL,                       -- as received (internal)
  public_text      text NOT NULL CHECK (char_length(btrim(public_text)) BETWEEN 10 AND 5000),
  edit_note        text,                                -- public: why the published text differs from what was received
  source_url       text CHECK (source_url IS NULL OR source_url ~ '^https?://'),   -- the organisation's own public statement
  received_on      date NOT NULL,
  consent_publish  boolean NOT NULL,
  state            text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft','published','withdrawn')),
  review_note      text,                                -- internal
  created_by       text NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  published_by     text,
  published_at     timestamptz,
  withdrawn_by     text,
  withdrawn_at     timestamptz,
  withdrawal_note  text,
  CONSTRAINT corr_response_published_with_consent CHECK (state = 'draft' OR consent_publish),
  CONSTRAINT corr_response_published_by_a_person CHECK (state = 'draft' OR (published_by IS NOT NULL AND published_at IS NOT NULL)),
  CONSTRAINT corr_response_edit_is_noted CHECK (public_text = response_text OR (edit_note IS NOT NULL AND char_length(btrim(edit_note)) >= 5)),
  CONSTRAINT corr_response_withdrawn_with_note CHECK (state <> 'withdrawn' OR (withdrawn_by IS NOT NULL AND withdrawn_at IS NOT NULL AND withdrawal_note IS NOT NULL AND char_length(btrim(withdrawal_note)) >= 5))
);
CREATE INDEX IF NOT EXISTS corr_responses_subject_idx ON corr_responses (subject_type, subject_id);

-- A published entry or response is part of the public record: its content never changes and it is never deleted. The
-- only change allowed is published → withdrawn (with the person, the time and a public note).
CREATE OR REPLACE FUNCTION corr_published_is_final() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.state <> 'draft' THEN
      RAISE EXCEPTION 'A published correction or response is never deleted; withdraw it with a public note. (corr_published_is_final)' USING ERRCODE = '23514', CONSTRAINT = 'corr_published_is_final';
    END IF;
    RETURN OLD;
  END IF;
  IF OLD.state = 'withdrawn' AND (to_jsonb(NEW) - 'updated_at') IS DISTINCT FROM (to_jsonb(OLD) - 'updated_at') THEN
    RAISE EXCEPTION 'A withdrawn correction or response is final. (corr_published_is_final)' USING ERRCODE = '23514', CONSTRAINT = 'corr_published_is_final';
  END IF;
  IF OLD.state = 'published' AND ((to_jsonb(NEW) - 'state' - 'updated_at' - 'withdrawn_by' - 'withdrawn_at' - 'withdrawal_note' - 'review_note')
        IS DISTINCT FROM (to_jsonb(OLD) - 'state' - 'updated_at' - 'withdrawn_by' - 'withdrawn_at' - 'withdrawal_note' - 'review_note')
      OR NEW.state NOT IN ('published','withdrawn')) THEN
    RAISE EXCEPTION 'A published correction or response is never edited; withdraw it with a public note and publish a new one. (corr_published_is_final)' USING ERRCODE = '23514', CONSTRAINT = 'corr_published_is_final';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS corr_entries_final ON corr_entries;
CREATE TRIGGER corr_entries_final BEFORE UPDATE OR DELETE ON corr_entries FOR EACH ROW EXECUTE FUNCTION corr_published_is_final();
DROP TRIGGER IF EXISTS corr_responses_final ON corr_responses;
CREATE TRIGGER corr_responses_final BEFORE UPDATE OR DELETE ON corr_responses FOR EACH ROW EXECUTE FUNCTION corr_published_is_final();

-- The decision log is append-only.
CREATE OR REPLACE FUNCTION corr_decisions_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'The decision log of correction requests is append-only. (corr_decisions_append_only)' USING ERRCODE = '23514', CONSTRAINT = 'corr_decisions_append_only';
END $$;
DROP TRIGGER IF EXISTS corr_decisions_append_only ON corr_decisions;
CREATE TRIGGER corr_decisions_append_only BEFORE UPDATE OR DELETE ON corr_decisions FOR EACH ROW EXECUTE FUNCTION corr_decisions_append_only();

-- The public history of every record: entries a person published (or later withdrew, with the note), and the Incident
-- Map's existing public corrections. Whether the record itself is public is checked in code before anything is shown.
CREATE OR REPLACE VIEW corr_public_history AS
  SELECT 'entry'::text AS source, e.id::text AS entry_id, e.dataset, e.subject_type, e.subject_id, e.kind, e.entry_date AS date, e.summary AS text, e.fields,
         e.version, e.version_source, e.state, e.published_at, e.withdrawn_at, e.withdrawal_note
  FROM corr_entries e WHERE e.state IN ('published','withdrawn')
  UNION ALL
  SELECT 'incident_map'::text, 'im-' || c.id::text, 'incident-map', 'im_cases', c.case_id, 'correction', c.date, c.note, '{}'::text[],
         NULL::integer, NULL::text, 'published', c.created_at, NULL::timestamptz, NULL::text
  FROM im_corrections c;

-- rev_tasks.kind: keep every value already allowed, in either stored form, and add the two kinds of M7.5.
DO $$
DECLARE def text; vals text[];
BEGIN
  SELECT pg_get_constraintdef(c.oid) INTO def FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid
    WHERE t.relname = 'rev_tasks' AND c.contype = 'c' AND c.conname LIKE '%kind%' AND pg_get_constraintdef(c.oid) LIKE '%kind%' LIMIT 1;
  IF def IS NULL OR def NOT LIKE '%organisation_response%' THEN
    -- Both forms quote each value: kind IN ('a','b') is stored as kind = ANY (ARRAY['a'::text, …]); a literal array is
    -- stored as '{a,b}'::text[]. Read the quoted values, and the members of any brace list.
    SELECT coalesce(array_agg(DISTINCT m[1]), '{}') INTO vals FROM regexp_matches(coalesce(def, ''), '''([a-z_]+)''', 'g') AS m;
    vals := vals || coalesce((SELECT array_agg(DISTINCT btrim(x)) FROM regexp_matches(coalesce(def, ''), '''\{([^}]*)\}''', 'g') AS b, unnest(string_to_array(b[1], ',')) AS x WHERE btrim(x) ~ '^[a-z_]+$'), '{}');
    vals := vals || ARRAY['new_record','update','editorial_review','held','candidate','duplicate','source_trust','triage','approval','independence','source_change','source_unavailable',
                          'correction','organisation_response'];
    SELECT array_agg(DISTINCT v ORDER BY v) INTO vals FROM unnest(vals) AS v;
    IF def IS NOT NULL THEN
      EXECUTE (SELECT 'ALTER TABLE rev_tasks DROP CONSTRAINT ' || quote_ident(c.conname) FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid
        WHERE t.relname = 'rev_tasks' AND c.contype = 'c' AND c.conname LIKE '%kind%' AND pg_get_constraintdef(c.oid) LIKE '%kind%' LIMIT 1);
    END IF;
    EXECUTE 'ALTER TABLE rev_tasks ADD CONSTRAINT rev_tasks_kind_check CHECK (kind IN (' || (SELECT string_agg(quote_literal(v), ',') FROM unnest(vals) AS v) || '))';
  END IF;
END $$;

-- Intake switch (rollback = off: the public endpoint answers 503 and nothing is stored; everything else keeps working).
INSERT INTO settings (key, value) VALUES ('corrections.intake', '{"open": true}'::jsonb) ON CONFLICT (key) DO NOTHING;
