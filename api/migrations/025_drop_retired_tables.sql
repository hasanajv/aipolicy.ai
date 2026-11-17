-- Retired tables. No server code reads or writes these any more:
--   briefing_deliveries                                  (006) per-subscriber delivery log of the first briefing mailer
--   hub_document_events, policy_proposals, hub_documents (005/006) the first hub document library; its rows were copied
--                                                        into intel_records, intel_evidence and intel_record_versions by 017
--
-- Each table is dropped ONLY IF it is empty. A table that still holds rows is left exactly as it is, with a notice in
-- the migration output, so that nothing is lost on a database where the old tables were in use. hub_documents is
-- referenced by hub_document_events and policy_proposals, so those go first and hub_documents is kept while either
-- of them remains.
DO $$
DECLARE
  t text;
  n bigint;
BEGIN
  FOREACH t IN ARRAY ARRAY['briefing_deliveries', 'hub_document_events', 'policy_proposals', 'hub_documents'] LOOP
    IF to_regclass(t) IS NULL THEN CONTINUE; END IF;
    EXECUTE format('SELECT count(*) FROM %I', t) INTO n;
    IF n > 0 THEN
      RAISE NOTICE 'Retired table % kept: it still holds % row(s)', t, n;
    ELSIF t = 'hub_documents' AND (to_regclass('hub_document_events') IS NOT NULL OR to_regclass('policy_proposals') IS NOT NULL) THEN
      RAISE NOTICE 'Retired table hub_documents kept: a table that refers to it was kept';
    ELSE
      EXECUTE format('DROP TABLE %I', t);
    END IF;
  END LOOP;
END $$;
