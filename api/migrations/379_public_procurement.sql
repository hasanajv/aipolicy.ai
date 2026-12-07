-- Public AI Procurement Database (database 10, group "The systems"; Monday prompt of 7 Dec 2026, Phase 2 C;
-- docs/PROCUREMENT.md). Approved name and description: "Public AI Procurement Database" — "What governments buy: public
-- contracts and tenders for AI systems, linked to the official notice."
--
-- A NEW database, not the old one: the AI Procurement & Vendor Database (dataset 'procurement', table pr_procurements)
-- was removed for good on 25 Nov 2026 (migrations 256, 273) and stays retired. This one has its own id
-- ('public-procurement'), its own table and its own pages (/public-procurement/), so nothing of the old one returns.
--
-- ONE RECORD = ONE CONTRACT AWARD OR TENDER, as one official notice states it. Built on the shared observatory scaffold
-- (066): obs_records holds state, publication, provenance; ppr_contracts holds the notice's own fields. Every value is the
-- notice's: a field with no support reads "not stated" (rule 7); each field's supporting quote is an ev_claims row.
--
--   ppr_contracts        CONTRACTS (dataset 'public-procurement', public ids PP-…): record versions (rec_versions),
--                        verification, review list, search, dated snapshots (from the first record) — the shared layers.
--   ppr_search_rules     the written, repeatable search rules, one row per version and jurisdiction (docs/PROCUREMENT.md §3);
--                        a rule change is a new version with its reason (the rule-change log), never an edit.
--   ppr_search_coverage  what a search run covered: jurisdiction, portal, notice kind, period, rules version, counts,
--                        and whether it is complete. The go-live threshold reads it (jobs/public-procurement-live.ts).
--
-- Hard rules here:
--   * ppr_owner_decision_needs_passed_check: published by the owner's decision P only when the independent check passed.
--   * ppr_contract_complete: a published record names its buyer, the official notice (id and link), the purpose in the
--     notice's words and the words that make it count as AI (why_ai_quote): generic IT is never published.
--   * register_status ('not_found' = "bought but not registered") is INTERNAL: shown in admin only, as a lead for the owner's
--     review, never published as a finding (the public field list leaves it out).
-- The ds_datasets row is in development and NOT public: the pages stay hidden (site feature publicProcurement) until the
-- go-live threshold (one jurisdiction complete for 2024–2026, with checked records and its search rules published).
-- No AI. Nothing is deleted.
--
-- ROLLBACK (reversible; the same statements are in migrations/down/379_public_procurement.down.sql):
--   DROP TRIGGER IF EXISTS ppr_publish_rules ON obs_records; DROP FUNCTION IF EXISTS ppr_publish_rules();
--   UPDATE obs_records SET state = 'unpublished' … WHERE dataset = 'public-procurement' AND state = 'published';
--   UPDATE ds_datasets SET status = 'retired', public = false WHERE id = 'public-procurement' (every public record answers 404);
--   the tables, their rows and the list-constraint values stay (records are never deleted).

CREATE TABLE IF NOT EXISTS ppr_contracts (
  id                    text PRIMARY KEY REFERENCES obs_records(id) ON DELETE CASCADE,
  notice_kind           text CHECK (notice_kind IS NULL OR notice_kind IN ('award','tender')),
  portal                text CHECK (portal IS NULL OR portal IN ('ted','sam_gov','usaspending','contracts_finder','find_a_tender','other_official')),
  search_jurisdiction   text,                     -- the jurisdiction of the search rules that found it: 'EU', 'US', 'UK'
  buyer_name            text,                     -- the public body, as the notice names it
  buyer_level           text CHECK (buyer_level IS NULL OR buyer_level IN ('supranational','national','regional','local','other')),
  buyer_level_stated    text,                     -- the notice's own words for the buyer's kind or level
  suppliers             text[] NOT NULL DEFAULT '{}',   -- as the notice names them (none for an open tender)
  purpose_quote         text,                     -- the purpose, quoted from the notice
  purpose_summary       text,                     -- a plain summary, OURS (marked "summary: aipolicy" wherever shown)
  value_amount          numeric,                  -- as stated; NULL when the notice states none
  value_currency        text CHECK (value_currency IS NULL OR value_currency ~ '^[A-Z]{3}$'),
  value_label           text,                     -- the notice's label for the amount ("awarded value", "estimated value", …)
  procedure_type        text,                     -- as stated
  notice_date           text CHECK (notice_date IS NULL OR notice_date ~ '^\d{4}-\d{2}-\d{2}$'),
  award_date            text CHECK (award_date IS NULL OR award_date ~ '^\d{4}-\d{2}-\d{2}$'),
  contract_start        text CHECK (contract_start IS NULL OR contract_start ~ '^\d{4}-\d{2}-\d{2}$'),
  contract_end          text CHECK (contract_end IS NULL OR contract_end ~ '^\d{4}-\d{2}-\d{2}$'),
  contract_period       text,                     -- the period in the notice's words, where it is not two dates
  notice_id             text,                     -- the official notice id (TED publication number, SAM.gov notice id, OCID …)
  notice_url            text,                     -- the official notice
  related_notice_ids    text[] NOT NULL DEFAULT '{}',   -- earlier notices of the same procurement
  classification_codes  text[] NOT NULL DEFAULT '{}',   -- as stated (CPV, PSC, NAICS …)
  cpv_families          text[] NOT NULL DEFAULT '{}' CHECK (cpv_families <@ ARRAY['48000000','72000000']::text[]),
  why_ai_quote          text,                     -- the notice's words that make it count as AI
  matched_terms         text[] NOT NULL DEFAULT '{}',   -- the search-rule terms that matched
  search_rules_version  text,                     -- e.g. 'UK-1' (ppr_search_rules)
  register_entry_id     text REFERENCES algo_systems(id) ON DELETE SET NULL,   -- the Global Algorithm Register entry, if the same system is there
  register_status       text CHECK (register_status IS NULL OR register_status IN ('linked','not_found','not_checked')),   -- INTERNAL
  register_note         text,                     -- internal: how the register was searched
  possible_duplicate_of text,                     -- internal: a likely pair on another portal
  date_retrieved        text CHECK (date_retrieved IS NULL OR date_retrieved ~ '^\d{4}-\d{2}-\d{2}$'),
  check_status          text CHECK (check_status IS NULL OR check_status IN ('passed','uncertain','failed')),   -- internal
  check_notes           text,
  held_reason           text,
  research_notes        text,
  research_id           text
);
CREATE INDEX IF NOT EXISTS ppr_contracts_notice_idx ON ppr_contracts (portal, notice_id);
CREATE INDEX IF NOT EXISTS ppr_contracts_register_idx ON ppr_contracts (register_entry_id) WHERE register_entry_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS ppr_search_rules (
  version        text PRIMARY KEY CHECK (version ~ '^[A-Z]{2}-[0-9]+$'),   -- '<jurisdiction>-<n>'
  jurisdiction   text NOT NULL,
  written_on     date NOT NULL,                 -- written BEFORE the search was run
  replaces       text REFERENCES ppr_search_rules(version),
  change_reason  text,                          -- the rule-change log: why this version differs from the one it replaces
  document       text NOT NULL,                 -- where the full rules are written (docs/PROCUREMENT.md §…, the methodology page)
  recorded_by    text NOT NULL DEFAULT 'migration 379',
  recorded_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (replaces IS NULL OR change_reason IS NOT NULL)
);
INSERT INTO ppr_search_rules (version, jurisdiction, written_on, document) VALUES
  ('UK-1', 'UK', '2026-12-07', 'docs/PROCUREMENT.md §3 and api/data/research-2026-12/procurement/SEARCH-RULES-batch1.md'),
  ('EU-1', 'EU', '2026-12-07', 'docs/PROCUREMENT.md §3'),
  ('US-1', 'US', '2026-12-07', 'docs/PROCUREMENT.md §3')
ON CONFLICT (version) DO NOTHING;
INSERT INTO ppr_search_rules (version, jurisdiction, written_on, replaces, change_reason, document) VALUES
  ('UK-2', 'UK', '2026-12-07', 'UK-1', 'Nine clarifications written during the first UK search, before any record was published (exclusions made explicit, held cases added, Find a Tender paging): api/data/research-2026-12/procurement/SEARCH-RULES-batch1.md "Rule changes".',
   'docs/PROCUREMENT.md §3 and api/data/research-2026-12/procurement/SEARCH-RULES-batch1.md')
ON CONFLICT (version) DO NOTHING;

CREATE TABLE IF NOT EXISTS ppr_search_coverage (
  id             bigserial PRIMARY KEY,
  jurisdiction   text NOT NULL,
  portal         text NOT NULL CHECK (portal IN ('ted','sam_gov','usaspending','contracts_finder','find_a_tender','other_official')),
  notice_kind    text NOT NULL CHECK (notice_kind IN ('award','tender')),
  period_from    date NOT NULL,
  period_to      date NOT NULL,
  rules_version  text NOT NULL REFERENCES ppr_search_rules(version),
  searched_on    date NOT NULL,
  complete       boolean NOT NULL DEFAULT false,  -- every page of every query was read to the end
  candidates     integer CHECK (candidates IS NULL OR candidates >= 0),
  records        integer CHECK (records IS NULL OR records >= 0),
  excluded       integer CHECK (excluded IS NULL OR excluded >= 0),
  note           text,
  recorded_by    text NOT NULL,
  recorded_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (period_to >= period_from),
  UNIQUE (jurisdiction, portal, notice_kind, rules_version, period_from, period_to)
);

CREATE OR REPLACE FUNCTION ppr_publish_rules() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r ppr_contracts%ROWTYPE;
BEGIN
  IF NEW.state <> 'published' OR (TG_OP = 'UPDATE' AND OLD.state = 'published' AND NEW.approval_basis IS NOT DISTINCT FROM OLD.approval_basis) THEN RETURN NEW; END IF;
  SELECT * INTO r FROM ppr_contracts WHERE id = NEW.id;
  IF NOT FOUND OR coalesce(btrim(r.buyer_name), '') IN ('', 'not stated') OR coalesce(btrim(r.notice_id), '') = '' OR coalesce(btrim(r.notice_url), '') = ''
     OR coalesce(btrim(r.purpose_quote), '') IN ('', 'not stated') OR coalesce(btrim(r.why_ai_quote), '') IN ('', 'not stated') THEN
    RAISE EXCEPTION 'A published contract names its buyer, the official notice (id and link), the purpose in the notice''s words and the words that make it count as AI. (ppr_contract_complete)'
      USING ERRCODE = '23514', CONSTRAINT = 'ppr_contract_complete';
  END IF;
  IF NEW.approval_basis = 'owner_decision' AND r.check_status IS DISTINCT FROM 'passed' THEN
    RAISE EXCEPTION 'Under decision P a contract is published only after the independent check passed; an uncertain or failed one is held for the owner. (ppr_owner_decision_needs_passed_check)'
      USING ERRCODE = '23514', CONSTRAINT = 'ppr_owner_decision_needs_passed_check';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ppr_publish_rules ON obs_records;
CREATE TRIGGER ppr_publish_rules BEFORE INSERT OR UPDATE OF state, approval_basis ON obs_records
  FOR EACH ROW WHEN (NEW.dataset = 'public-procurement') EXECUTE FUNCTION ppr_publish_rules();

INSERT INTO ds_datasets (id, number, name, short_name, kind, status, public, description, coverage, update_frequency, update_policy, licence, licence_name, licence_url, licence_scope,
    citation, limitations, methodology_url, page_url, api_url, record_unit, position, updated_by) VALUES
  ('public-procurement', NULL, 'Public AI Procurement Database', 'Public AI procurement', 'observatory', 'in_development', false,
   $t$What governments buy: public contracts and tenders for AI systems, linked to the official notice.$t$,
   $t$Contract awards and tenders published from 2024 on the official portals of the European Union (Tenders Electronic Daily), the United States federal government (SAM.gov, USAspending) and the United Kingdom (Contracts Finder, Find a Tender), as far as each search is recorded as complete. Not every public purchase of AI is published as a notice.$t$,
   'monthly', $t$Searched again once a month with the written search rules. A new record is published after an independent check against its notice and shows that it has not yet been reviewed by a person.$t$,
   'CC-BY-4.0', 'Creative Commons Attribution 4.0 International', 'https://creativecommons.org/licenses/by/4.0/',
   $t$aipolicy's own work (selection, structure, summaries) is available under CC BY 4.0. Quoted words of the notices remain their publishers' and keep the portal's own terms; see each source.$t$,
   $t$aipolicy ({year}). Public AI Procurement Database, {edition}. https://aipolicy.ai/public-procurement/ (accessed {accessed}).$t$,
   $j$["A record says what the official notice says, on the date retrieved. A notice is not proof that a system was delivered or used.", "A contract counts only when the notice itself describes an AI or automated-decision system; purchases described in other words are not found.", "A field the notice does not address reads \"not stated\"."]$j$::jsonb,
   '/public-procurement/methodology/', '/public-procurement/', '/v1/public-procurement', 'contract', 96, 'migration 379')
ON CONFLICT (id) DO NOTHING;

INSERT INTO aip_targets (id, kind, label, ds_dataset, record_tables, collector, run, gated, default_frequency, label_follows_schedule, sla_days, expected_items_per_run, min_precision, datasets, first_release_open, fail_closed)
VALUES ('public-procurement', 'database', 'Public AI Procurement Database', true, '{obs_records,ppr_contracts}', '{"kind":"admin_entry"}'::jsonb, false, false, 'monthly', true, 40, NULL, 0.95, '{}', true, false)
ON CONFLICT (id) DO NOTHING;
INSERT INTO aip_record_types (code, family_table, id_prefix, dataset_id, is_database, is_observatory_view, note)
VALUES ('ppr_contracts', 'obs_records', 'PP', 'public-procurement', true, false, 'one contract award or tender, as one official notice states it')
ON CONFLICT (code) DO NOTHING;

-- Its record type in the shared list constraints (as migrations 311, 377).
DO $$
DECLARE t record; def text; cname text; vals text[];
BEGIN
  FOR t IN SELECT * FROM (VALUES
      ('rec_versions', 'subject_type', 'ppr_contracts', 'intel_records'),
      ('ev_verification', 'subject_type', 'ppr_contracts', 'intel_records'),
      ('reader_downloads', 'database', 'public-procurement', 'intel'),
      ('search_documents', 'doc_type', 'public-procurement', 'record')) AS v(tbl, col, val, known) LOOP
    SELECT c.conname, pg_get_constraintdef(c.oid) INTO cname, def FROM pg_constraint c
      WHERE c.conrelid = t.tbl::regclass AND c.contype = 'c' AND pg_get_constraintdef(c.oid) ~ ('\(+' || t.col || ' = ANY') ORDER BY c.conname LIMIT 1;
    IF def IS NULL THEN CONTINUE; END IF;
    IF position(t.val IN def) > 0 AND (position(quote_literal(t.val) IN def) > 0 OR def ~ ('[{,]"?' || t.val || '"?[,}]')) THEN CONTINUE; END IF;
    SELECT array_agg(DISTINCT v ORDER BY v) INTO vals FROM (
      SELECT m[1] AS v FROM regexp_matches(def, '''([A-Za-z_-]+)''::text', 'g') AS m
      UNION SELECT btrim(x, ' "') FROM unnest(string_to_array(substring(def from '''\{([^}]*)\}'''), ',')) AS x) y WHERE v IS NOT NULL AND v <> '';
    IF vals IS NULL OR NOT (t.known = ANY (vals)) THEN RAISE EXCEPTION 'migration 379: % could not be read: %', cname, def; END IF;
    EXECUTE format('ALTER TABLE %I DROP CONSTRAINT %I', t.tbl, cname);
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (%I = ANY (%L::text[]))', t.tbl, cname, t.col, array_append(vals, t.val));
  END LOOP;
END $$;

-- Site search: published records of a listed dataset only, so nothing is indexed before the go-live threshold.
SELECT aip_search_register('public-procurement', 'obs_search_source', 'public-procurement', 'observatories', 'obs_records', 124);
