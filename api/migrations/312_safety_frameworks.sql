-- AI Safety & Alignment Observatory, step 2 (docs/OBSERVATORIES.md §0, §25). A SAFETY FRAMEWORK VERSION is one published
-- version of an AI developer's frontier safety framework or policy: its name and version as the document states them, the
-- date the document (or its official page) states, the risk domains it covers (codebook, assigned by written keyword rules
-- over the document's own words, or by a person) and its thresholds as stated (verbatim excerpts). One item per version, so
-- the version history is the list of a developer's items.
--
--   osf_frameworks   SAFETY FRAMEWORKS (dataset 'safety-frameworks', public ids SF-…), on the observatory scaffold (066).
--
-- Hard rules: the document's address and the words that state its version and date (osf_quoted); every risk domain code is in
-- the codebook and comes with the words it was read from (osf_domains_with_words). Collectors create CANDIDATES only. Not
-- listed as a database. No AI. Rollback: DROP TRIGGER osf_never_ranks ON obs_records; DROP FUNCTION osf_never_ranks();
-- UPDATE obs_records SET state = 'archived' WHERE dataset = 'safety-frameworks'; UPDATE ds_datasets SET status = 'retired'
-- WHERE id = 'safety-frameworks'.

CREATE TABLE IF NOT EXISTS osf_frameworks (
  id                   text PRIMARY KEY REFERENCES obs_records(id) ON DELETE CASCADE,
  developer_name       text,
  developer_entity_id  text REFERENCES ent_entities(id) ON DELETE SET NULL,
  framework_name       text,                     -- as the document titles it
  version_label        text,                     -- as the document states it ("Version 3.0", "Beta")
  published_on         text CHECK (published_on IS NULL OR published_on ~ '^\d{4}(-\d{2}(-\d{2})?)?$'),
  date_quote           text,                     -- the document's (or its official page's) words that state version and date
  date_basis           text CHECK (date_basis IS NULL OR date_basis IN ('stated_in_document','developer_page','document_metadata','file_name')),
  date_evidence        text,                     -- e.g. "PDF metadata: CreationDate 2025-02-11"; "file name 2025.02.20"
  needs_person         text,                     -- internal: why a person must check the date (metadata or file-name dates)
  document_url         text,
  landing_url          text,                     -- the developer's page that announces or dates it
  risk_domains         text[] NOT NULL DEFAULT '{}',
  domains_basis        text CHECK (domains_basis IS NULL OR domains_basis IN ('keyword_rule','person')),
  domain_quotes        text[] NOT NULL DEFAULT '{}', -- the document's words the domains were read from
  thresholds_stated    text[] NOT NULL DEFAULT '{}', -- excerpts, verbatim
  not_read_note        text,                     -- why the document itself could not be read (e.g. robots.txt)
  selection_basis      text,
  CONSTRAINT osf_domains_known CHECK (risk_domains <@ ARRAY['cbrn','cyber','autonomy','ai_rnd','loss_of_control','manipulation','other']::text[]),
  CONSTRAINT osf_domains_with_words CHECK (cardinality(risk_domains) = 0 OR cardinality(domain_quotes) + cardinality(thresholds_stated) > 0)
);
CREATE OR REPLACE FUNCTION osf_quoted() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM osf_frameworks f WHERE f.id = NEW.id AND (f.developer_name IS NULL OR coalesce(btrim(f.framework_name), '') = ''
      OR coalesce(btrim(f.document_url), '') = '' OR coalesce(btrim(f.date_quote), '') = '')) THEN
    RAISE EXCEPTION 'A framework version needs its developer, its name, the document''s address and the words that state its version and date. (osf_quoted)'
      USING ERRCODE = '23514', CONSTRAINT = 'osf_quoted';
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS osf_quoted ON osf_frameworks;
CREATE CONSTRAINT TRIGGER osf_quoted AFTER INSERT OR UPDATE ON osf_frameworks DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION osf_quoted();
CREATE INDEX IF NOT EXISTS osf_frameworks_dev_idx ON osf_frameworks (lower(developer_name), published_on);

-- Our own words (title, summary) never rank, score or pass a verdict; the sources' words stay in their quote fields.
CREATE OR REPLACE FUNCTION osf_never_ranks() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (coalesce(NEW.title, '') || ' ' || coalesce(NEW.summary, '')) ~*
     '(\m(best|worst|most (capable|powerful|responsible|safe)|state[- ]of[- ]the[- ]art|leading|laggards?|top[- ]ranked|number one|world''s first|breakthrough|failed|broke (its|their) promise)\M|\m(beats|outperforms|surpasses)\M)'
  THEN
    RAISE EXCEPTION 'Never a ranking or a verdict: our own title and summary describe the item neutrally; the source''s words are quoted. (osf_never_ranks)'
      USING ERRCODE = '23514', CONSTRAINT = 'osf_never_ranks';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS osf_never_ranks ON obs_records;
CREATE TRIGGER osf_never_ranks BEFORE INSERT OR UPDATE OF title, summary ON obs_records
  FOR EACH ROW WHEN (NEW.dataset = 'safety-frameworks') EXECUTE FUNCTION osf_never_ranks();

INSERT INTO ds_datasets (id, number, name, short_name, kind, status, public, description, coverage, update_frequency, update_policy, licence, licence_name, licence_url, licence_scope,
    citation, limitations, methodology_url, page_url, api_url, record_unit, position, updated_by) VALUES
  ('safety-frameworks', NULL, 'Safety Frameworks', 'Frameworks', 'observatory', 'in_development', false,
   $t$DRAFT — wording for the owner's approval. Published versions of AI developers' frontier safety frameworks and policies: version history, dates, the risk domains each covers and its thresholds as stated. Shown on the AI Safety & Alignment observatory page; not a database of its own.$t$,
   $t$DRAFT — The frameworks of the developers in the curated list, each version whose document or official page states its date. Not every policy of every developer.$t$,
   'monthly', $t$DRAFT — Checked once a month inside the monthly update: each listed document is read again; a changed or new document is a candidate that a person checks.$t$,
   'CC-BY-4.0', 'Creative Commons Attribution 4.0 International', 'https://creativecommons.org/licenses/by/4.0/',
   $t$aipolicy's own work (selection, classification, structure). Quoted words remain their authors' and keep their own terms; see each source.$t$,
   $t$aipolicy ({year}). Safety Frameworks, {edition}. https://aipolicy.ai/observatories/ai-safety/ (accessed {accessed}).$t$,
   $j$["DRAFT — Thresholds are excerpts in the document's own words; read the document for the full text. Domains are assigned by written keyword rules over the quoted words. Not an assessment of a framework."]$j$::jsonb,
   '/observatories/ai-safety/', '/observatories/ai-safety/', '/v1/observatories/ai-safety', 'framework version', 232, 'migration 312')
ON CONFLICT (id) DO NOTHING;

DO $$
DECLARE t record; def text; cname text; vals text[];
BEGIN
  FOR t IN SELECT * FROM (VALUES
      ('rec_versions', 'subject_type', 'osf_frameworks', 'intel_records'),
      ('ev_verification', 'subject_type', 'osf_frameworks', 'intel_records'),
      ('reader_downloads', 'database', 'safety-frameworks', 'intel'),
      ('search_documents', 'doc_type', 'safety-frameworks', 'record')) AS v(tbl, col, val, known) LOOP
    SELECT c.conname, pg_get_constraintdef(c.oid) INTO cname, def FROM pg_constraint c
      WHERE c.conrelid = t.tbl::regclass AND c.contype = 'c' AND pg_get_constraintdef(c.oid) ~ ('\(+' || t.col || ' = ANY') ORDER BY c.conname LIMIT 1;
    IF def IS NULL THEN RAISE EXCEPTION 'migration 312: no list constraint found on %.%', t.tbl, t.col; END IF;
    IF position(t.val IN def) > 0 AND (position(quote_literal(t.val) IN def) > 0 OR def ~ ('[{,]"?' || t.val || '"?[,}]')) THEN CONTINUE; END IF;
    SELECT array_agg(DISTINCT v ORDER BY v) INTO vals FROM (
      SELECT m[1] AS v FROM regexp_matches(def, '''([A-Za-z_-]+)''::text', 'g') AS m
      UNION SELECT btrim(x, ' "') FROM unnest(string_to_array(substring(def from '''\{([^}]*)\}'''), ',')) AS x) y WHERE v IS NOT NULL AND v <> '';
    IF vals IS NULL OR NOT (t.known = ANY (vals)) THEN RAISE EXCEPTION 'migration 312: % could not be read: %', cname, def; END IF;
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', t.tbl, cname);
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (%I = ANY (%L::text[]))', t.tbl, cname, t.col, array_append(vals, t.val));
  END LOOP;
END $$;
