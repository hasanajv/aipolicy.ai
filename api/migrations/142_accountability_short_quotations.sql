-- Short quotations at entry in the AI Accountability & Remedy Observatory (decision of 23 Nov 2026,
-- docs/architecture/DECISIONS.md; docs/ACCOUNTABILITY-REMEDY.md §7).
--
-- Text quoted from institution pages, guidance and reports whose licence does not allow reuse (CC BY-ND, all rights
-- reserved, ©, own use only, no licence stated, not checked) is limited to a short quotation of at most 300 characters
-- when a person enters it, so the record pages follow the same rule as the downloads (EXPORT_QUOTE, migration 141). Texts
-- quoted from openly licensed sources (EU reuse, OGL, CC0, CC BY, public domain …) are not limited. The fields: the
-- practical availability as the source states it, the nine content texts and the evidence of use — each checked against
-- the licence of the source it cites (its *_source address among the record's sources → src_sources.licence). A source the
-- registry does not know, or whose licence is not recognised as open, counts as restricted. The legal-basis text (quoted
-- from the official text of a law) is not limited.
--
-- The same rule is applied by the code (modules/observatory/licence.ts: refused on save, a blocking checklist item, a
-- live counter in the admin form); aip_open_reuse_licence applies the same rules in the same order as isOpenReuseLicence.
--
-- EXISTING ROWS ARE NOT CHANGED OR REFUSED: the check runs only for a text or a source address that is written or changed
-- after this migration (an INSERT, or an UPDATE where that text or its source changed). It is a deferred constraint
-- trigger, so it sees the record's sources written later in the same transaction (store.ts writes the columns first).

CREATE OR REPLACE FUNCTION aip_open_reuse_licence(l text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN nullif(btrim(coalesce(l, '')), '') IS NULL THEN false
    -- 1. terms that never allow reuse beyond a quotation
    WHEN l ~ '\y(ND|NC|SA)\y'
      OR l ~* '(no[[:space:]-]?deriv|non[[:space:]-]?commercial|share[[:space:]-]?alike|all rights reserved|own[[:space:]-]use|\yODbL\y|open database licen[cs]e)' THEN false
    -- 2. public domain and its equivalents (not when negated or unconfirmed: "CC0 is NOT stated on the site")
    WHEN l ~* '(public domain|17 U\.?S\.?C\.?[[:space:]]*(§[[:space:]]*)?105|\yCC0\y|\yCC[[:space:]-]?zero\y|\yPDDL\y)'
     AND l !~* '(not stated|not verified|not checked|not determined)' THEN true
    -- 3. unknown or reserved
    WHEN l ~* '(not stated|no (explicit |formal |reuse )?licen[cs]e|no (reuse )?licen[cs]e or terms|not verified|not checked|not determined|not established|unknown|©|\(c\)|\ycopyright\y|own terms)' THEN false
    -- 4. open reuse licences
    ELSE l ~* '(\yCC[[:space:]-]?BY\y|creative commons attribution|\yOGL\y|open government licen[cs]e|\yEU[[:space:]-]reuse\y|2011/833|licence ouverte|etalab|\yODC[[:space:]-]?BY\y|public information freely reusable|FR-public-information|US-Gov-public-information)'
  END
$$;

CREATE OR REPLACE FUNCTION acc_short_quotation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  pairs text[] := ARRAY['practical_text','practical_source', 'eligibility_text','eligibility_source', 'procedure_text','procedure_source',
    'time_limits_text','time_limits_source', 'costs_text','costs_source', 'human_review_text','human_review_source', 'appeal_text','appeal_source',
    'remedies_text','remedies_source', 'languages_text','languages_source', 'accessibility_text','accessibility_source', 'use_text','use_source'];
  jnew jsonb := to_jsonb(NEW);
  jold jsonb := CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) END;
  jcur jsonb;
  t text; s text; i int;
BEGIN
  -- the row as it stands at the end of the transaction
  SELECT to_jsonb(x) INTO jcur FROM acc_mechanisms x WHERE x.id = NEW.id;
  IF jcur IS NULL THEN RETURN NULL; END IF;
  FOR i IN 1 .. array_length(pairs, 1) / 2 LOOP
    t := pairs[2 * i - 1]; s := pairs[2 * i];
    IF (TG_OP = 'INSERT' OR jnew->>t IS DISTINCT FROM jold->>t OR jnew->>s IS DISTINCT FROM jold->>s)
       AND char_length(coalesce(jcur->>t, '')) > 300
       AND NOT EXISTS (SELECT 1 FROM obs_sources o JOIN src_sources src ON src.id = o.source_id
                       WHERE o.record_id = NEW.id AND o.url = jcur->>s AND aip_open_reuse_licence(src.licence)) THEN
      RAISE EXCEPTION 'Shorten this quotation to 300 characters: the source''s licence does not allow longer reuse. (% on %, acc_short_quotation)', t, NEW.id
        USING ERRCODE = '23514', CONSTRAINT = 'acc_short_quotation';
    END IF;
  END LOOP;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS acc_short_quotation ON acc_mechanisms;
CREATE CONSTRAINT TRIGGER acc_short_quotation AFTER INSERT OR UPDATE ON acc_mechanisms
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION acc_short_quotation();
