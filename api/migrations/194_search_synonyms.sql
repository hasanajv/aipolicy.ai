-- M5.7 Search v2, backend parts (docs/SEARCH.md §8): a synonyms table for the public search.
--
--   search_synonyms   a term and the expressions it also stands for ("GDPR" → "General Data Protection Regulation"),
--                     each folded with the index's own folding (aip_search_fold) on insert. A row is applied to
--                     /v1/search ONLY once a person has approved it (state = 'approved', with name and date); proposed
--                     rows change nothing. Both directions are written as separate rows when wanted.
--   search_synonym_history  every change of state (append-only).
--
-- The seed below is PROPOSED only (common abbreviations of instruments in the Law & Standards database), so search
-- results do not change until a person approves a row. No public wording changes (the facets added in M5.7 are
-- additive response fields; /search/ does not show them until the owner approves their labels).

CREATE TABLE IF NOT EXISTS search_synonyms (
  id            bigserial PRIMARY KEY,
  term          text NOT NULL CHECK (char_length(btrim(term)) BETWEEN 2 AND 80),
  term_fold     text NOT NULL,
  expands_to    text NOT NULL CHECK (char_length(btrim(expands_to)) BETWEEN 2 AND 160),
  expands_fold  text NOT NULL,
  language      text CHECK (language IS NULL OR language ~ '^[a-z]{2,3}$'),
  note          text,
  state         text NOT NULL DEFAULT 'proposed' CHECK (state IN ('proposed','approved','withdrawn')),
  proposed_by   text NOT NULL,
  proposed_at   timestamptz NOT NULL DEFAULT now(),
  approved_by   text,
  approved_at   timestamptz,
  CONSTRAINT search_synonym_approved_by_a_person CHECK (state <> 'approved' OR (approved_by IS NOT NULL AND approved_at IS NOT NULL)),
  CONSTRAINT search_synonym_not_itself CHECK (term_fold <> expands_fold)
);
CREATE UNIQUE INDEX IF NOT EXISTS search_synonyms_pair ON search_synonyms (term_fold, expands_fold);
CREATE INDEX IF NOT EXISTS search_synonyms_approved ON search_synonyms (term_fold) WHERE state = 'approved';

CREATE OR REPLACE FUNCTION aip_search_synonym_fold() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.term_fold := btrim(regexp_replace(aip_search_fold(NEW.term), '\s+', ' ', 'g'));
  NEW.expands_fold := btrim(regexp_replace(aip_search_fold(NEW.expands_to), '\s+', ' ', 'g'));
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS search_synonyms_fold ON search_synonyms;
CREATE TRIGGER search_synonyms_fold BEFORE INSERT OR UPDATE OF term, expands_to ON search_synonyms FOR EACH ROW EXECUTE FUNCTION aip_search_synonym_fold();

CREATE TABLE IF NOT EXISTS search_synonym_history (
  id          bigserial PRIMARY KEY,
  synonym_id  bigint NOT NULL REFERENCES search_synonyms(id),
  from_state  text,
  to_state    text NOT NULL,
  note        text,
  changed_by  text NOT NULL,
  changed_at  timestamptz NOT NULL DEFAULT now()
);
CREATE OR REPLACE FUNCTION aip_search_synonym_history_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'The synonym history is append-only (search_synonym_history_append_only)' USING ERRCODE = '23514'; END $$;
DROP TRIGGER IF EXISTS search_synonym_history_guard ON search_synonym_history;
CREATE TRIGGER search_synonym_history_guard BEFORE UPDATE OR DELETE ON search_synonym_history FOR EACH ROW EXECUTE FUNCTION aip_search_synonym_history_guard();

INSERT INTO search_synonyms (term, term_fold, expands_to, expands_fold, language, note, proposed_by) VALUES
  ('GDPR', '', 'General Data Protection Regulation', '', 'en', 'Regulation (EU) 2016/679', 'migration 194'),
  ('AI Act', '', 'Artificial Intelligence Act', '', 'en', 'Regulation (EU) 2024/1689', 'migration 194'),
  ('AI', '', 'artificial intelligence', '', 'en', NULL, 'migration 194'),
  ('DSA', '', 'Digital Services Act', '', 'en', 'Regulation (EU) 2022/2065', 'migration 194'),
  ('RGPD', '', 'Règlement général sur la protection des données', '', 'fr', 'GDPR in French, Spanish, Portuguese', 'migration 194'),
  ('DSGVO', '', 'Datenschutz-Grundverordnung', '', 'de', 'GDPR in German', 'migration 194'),
  ('LGPD', '', 'Lei Geral de Proteção de Dados', '', 'pt', 'Brazil, Lei nº 13.709/2018', 'migration 194')
ON CONFLICT DO NOTHING;
