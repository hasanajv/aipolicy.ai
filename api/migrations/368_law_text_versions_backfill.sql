-- AI Law Provision Matrix: changes over time (S2), THE DATA MOVE (docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md
-- §2.3; docs/architecture/MIGRATIONS.md rule 3: a data migration is a separate, idempotent file with a move ledger and
-- its backups in the `archive` schema). Nothing is deleted and no existing value is changed: the move only ADDS text
-- versions and ledger rows, and sets the two new pointers of lpm_cells (text_version_id, current_version_id).
--
-- What this file does when it is applied:
--   1. BACK-UP FIRST: archive.lpm_cells_backup_368, archive.lpm_cell_history_backup_368, archive.lpm_laws_backup_368
--      (full copies), and the move ledger archive.lpm_versions_move_368 (source row, target row, rule used, and the
--      source row as it stood).
--   2. It creates the function lpm_versions_backfill(seed, by), which performs the move. The function is NOT called
--      here: the text versions come from a hand-checked seed file (api/data/law-provisions/text-versions/seed.json: slug,
--      stage, text form, official reference, dates, amendment check, next change — nothing is guessed in SQL), which is
--      read at data-release time by the release step `text-versions-backfill` (api/src/jobs/law-text-versions-backfill.ts,
--      npm run provisions:backfill-versions). On a fresh database there is no law to move yet.
--
-- lpm_versions_backfill(seed jsonb, by text) → jsonb report. Idempotent (a second call adds nothing):
--   a. tops the three backups up with every row they do not hold yet (the rows as they stand before the move);
--   b. TEXT VERSIONS: for every law without one, a row per seed entry of that law (exactly one is the current text);
--      a law missing from the seed gets one row "<law>@as-coded" (stage adopted, text form not recorded, amendment check
--      not completed) and an open review task with a signal that says so;
--   c. LEDGER: for every cell that is or was published, one row per published state found in lpm_cell_history
--      (reconstructed = true, basis migration_carry_over, naming its trail line) and one row for its current state
--      (reconstructed = false, the cell's own approval copied). The first state is a first_coding, every later state of
--      the same text a correction (the old trail does not record a codebook version per state);
--   d. lpm_cells.text_version_id and current_version_id are set;
--   e. CHECK (raises, so the whole call rolls back): every published cell has a published ledger row with the same
--      content hash; the number of laws, of cells (in all and per law) and of history lines is the same before and after;
--      no row of the backups is missing from its table.
-- After a successful move the mirror check can be switched on: UPDATE lpm_settings SET ledger_mirror = true (migration
-- 367 refuses the switch while a published cell has no matching ledger row). That is package P1's step, once store.ts
-- writes the ledger.
--
-- Rollback: nothing to undo in the old tables (only the two new pointer columns were written); the ledger rows may stay.

CREATE TABLE IF NOT EXISTS archive.lpm_cells_backup_368 AS SELECT * FROM lpm_cells;
CREATE TABLE IF NOT EXISTS archive.lpm_cell_history_backup_368 AS SELECT * FROM lpm_cell_history;
CREATE TABLE IF NOT EXISTS archive.lpm_laws_backup_368 AS SELECT * FROM lpm_laws;
CREATE TABLE IF NOT EXISTS archive.lpm_versions_move_368 (
  id            bigserial PRIMARY KEY,
  moved_at      timestamptz NOT NULL DEFAULT now(),
  source_table  text NOT NULL,
  source_id     text NOT NULL,
  target_table  text,
  target_id     text,
  rule          text NOT NULL,
  source_row    jsonb,                  -- the source row as it stood when it was moved
  moved_by      text NOT NULL
);
CREATE INDEX IF NOT EXISTS lpm_versions_move_368_source_idx ON archive.lpm_versions_move_368 (source_table, source_id);

CREATE OR REPLACE FUNCTION lpm_versions_backfill(p_seed jsonb DEFAULT '[]'::jsonb, p_by text DEFAULT 'migration 368') RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  l record; e jsonb; c record; h record; cur record;
  tv text; n_entries integer; n_current integer; is_cur boolean; seq_no integer;
  laws_before integer; cells_before integer; hist_before integer; per_law_before jsonb; per_law_after jsonb;
  hist_ids bigint[]; hist_hashes text[]; cell_hash text; hh text; prev_id bigint; new_id bigint; i integer; last_from bigint; basis text; reason text; task_id bigint;
  r_text_versions integer := 0; r_missing text[] := '{}'; r_unknown text[]; r_files integer := 0; r_current integer := 0; r_reconstructed integer := 0; r_withdrawn integer := 0; r_skipped integer := 0; r_pointers integer := 0;
  n_bad integer;
BEGIN
  IF jsonb_typeof(p_seed) <> 'array' THEN RAISE EXCEPTION 'lpm_versions_backfill: the seed is a JSON array of text-version entries' USING ERRCODE = 'check_violation'; END IF;
  LOCK TABLE lpm_laws, lpm_cells, lpm_cell_history IN SHARE ROW EXCLUSIVE MODE;
  SELECT count(*)::int INTO laws_before FROM lpm_laws;
  SELECT count(*)::int INTO cells_before FROM lpm_cells;
  SELECT count(*)::int INTO hist_before FROM lpm_cell_history;
  SELECT coalesce(jsonb_object_agg(law_id, n), '{}'::jsonb) INTO per_law_before FROM (SELECT law_id, count(*)::int AS n FROM lpm_cells GROUP BY 1) x;

  -- a. the backups hold every row as it stands before the move (columns added after 368 are simply not in the copy)
  INSERT INTO archive.lpm_laws_backup_368 SELECT (jsonb_populate_record(NULL::archive.lpm_laws_backup_368, to_jsonb(x))).* FROM lpm_laws x
    WHERE NOT EXISTS (SELECT 1 FROM archive.lpm_laws_backup_368 b WHERE b.id = x.id);
  INSERT INTO archive.lpm_cells_backup_368 SELECT (jsonb_populate_record(NULL::archive.lpm_cells_backup_368, to_jsonb(x))).* FROM lpm_cells x
    WHERE NOT EXISTS (SELECT 1 FROM archive.lpm_cells_backup_368 b WHERE b.id = x.id);
  INSERT INTO archive.lpm_cell_history_backup_368 SELECT (jsonb_populate_record(NULL::archive.lpm_cell_history_backup_368, to_jsonb(x))).* FROM lpm_cell_history x
    WHERE NOT EXISTS (SELECT 1 FROM archive.lpm_cell_history_backup_368 b WHERE b.id = x.id);

  SELECT coalesce(array_agg(DISTINCT s->>'law' ORDER BY s->>'law'), '{}') INTO r_unknown FROM jsonb_array_elements(p_seed) s WHERE NOT EXISTS (SELECT 1 FROM lpm_laws x WHERE x.id = s->>'law');

  -- b. text versions
  FOR l IN SELECT * FROM lpm_laws ORDER BY position, id LOOP
    IF EXISTS (SELECT 1 FROM lpm_text_versions t WHERE t.law_id = l.id) THEN CONTINUE; END IF;
    SELECT count(*)::int, count(*) FILTER (WHERE (s->>'current')::boolean)::int INTO n_entries, n_current FROM jsonb_array_elements(p_seed) s WHERE s->>'law' = l.id;
    IF n_entries > 1 AND n_current <> 1 THEN
      RAISE EXCEPTION 'lpm_versions_backfill: law % has % seed entries; exactly one must say "current": true (found %)', l.id, n_entries, n_current USING ERRCODE = 'check_violation';
    END IF;
    IF n_entries = 0 THEN
      -- a law missing from the seed: nothing is guessed; a person completes the row
      tv := l.id || '@as-coded';
      INSERT INTO lpm_text_versions (id, law_id, seq, stage, text_form, standing, language, language_note, source_url, source_note, text_style, retrieved_at, retrieved_at_estimated,
          amendment_check_result, amendment_check_note, codebook_version, coded_on, coded_on_basis, coder, is_current, state, first_release_open, first_release_closed_at, first_release_closed_by)
        VALUES (tv, l.id, 10, 'adopted', NULL, 'law', l.language, l.language_note, l.source_url, l.source_note, l.text_style, l.coded_on::timestamptz, true,
          'not_completed', 'Not in the text-versions seed of migration 368: stage, text form, official reference and dates are to be completed by a person. Text as described when coded: ' || l.text_version,
          l.codebook_version, l.coded_on, 'person_entered', l.coder, true,
          CASE WHEN EXISTS (SELECT 1 FROM lpm_cells x WHERE x.law_id = l.id AND x.state = 'published') THEN 'published' ELSE 'coded' END,
          l.first_release_open, CASE WHEN l.first_release_open THEN NULL ELSE coalesce(l.first_release_closed_at, now()) END, CASE WHEN l.first_release_open THEN NULL ELSE coalesce(l.first_release_closed_by, p_by) END);
      INSERT INTO lpm_recode_tasks (law_id, from_text_version_id, status) VALUES (l.id, tv, 'open') ON CONFLICT DO NOTHING RETURNING id INTO task_id;
      INSERT INTO lpm_text_signals (law_id, text_version_id, kind, detail, evidence, task_id)
        VALUES (l.id, tv, 'manual', 'The law was not in the text-versions seed: its text version needs a person (stage, text form, official reference, dates, amendment check).', jsonb_build_object('by', p_by), task_id);
      INSERT INTO archive.lpm_versions_move_368 (source_table, source_id, target_table, target_id, rule, source_row, moved_by) VALUES ('lpm_laws', l.id, 'lpm_text_versions', tv, 'text version: law not in the seed (default row, review task)', to_jsonb(l), p_by);
      r_missing := r_missing || l.id; r_text_versions := r_text_versions + 1;
    ELSE
      seq_no := 0;
      FOR e IN SELECT s FROM jsonb_array_elements(p_seed) s WHERE s->>'law' = l.id ORDER BY coalesce((s->>'seq')::int, 2147483647), s->>'text_date' NULLS LAST, s->>'slug' LOOP
        seq_no := seq_no + 10;
        is_cur := n_entries = 1 OR coalesce((e->>'current')::boolean, false);
        tv := l.id || '@' || (e->>'slug');
        INSERT INTO lpm_text_versions (id, law_id, seq, stage, text_form, standing, standing_reason, standing_quote, standing_url, standing_retrieved_at, official_ref, amending_act,
            text_date, text_date_basis, effective_from, effective_from_basis, effective_to, effective_to_basis, effective_quote, effective_articles,
            next_change_on, next_change_on_basis, next_change_note, next_change_url, language, language_note, source_url, source_note, text_style, retrieved_at, retrieved_at_estimated,
            amendment_check_on, amendment_check_on_basis, amendment_check_result, amendment_check_note, codebook_version, coded_on, coded_on_basis, coder, is_current, state,
            first_release_open, first_release_closed_at, first_release_closed_by)
          VALUES (tv, l.id, coalesce((e->>'seq')::int, seq_no), e->>'stage', e->>'text_form', coalesce(e->>'standing', 'law'), e->>'standing_reason', e->>'standing_quote', e->>'standing_url', (e->>'standing_retrieved_at')::timestamptz,
            e->>'official_ref', e->>'amending_act',
            e->>'text_date', (e->>'text_date_basis')::aip_date_basis, e->>'effective_from', (e->>'effective_from_basis')::aip_date_basis, e->>'effective_to', (e->>'effective_to_basis')::aip_date_basis, e->>'effective_quote', e->>'effective_articles',
            e->>'next_change_on', (e->>'next_change_on_basis')::aip_date_basis, e->>'next_change_note', e->>'next_change_url',
            coalesce(e->>'language', l.language), CASE WHEN is_cur THEN coalesce(e->>'language_note', l.language_note) ELSE e->>'language_note' END,
            CASE WHEN is_cur THEN coalesce(e->>'source_url', l.source_url) ELSE e->>'source_url' END, CASE WHEN is_cur THEN coalesce(e->>'source_note', l.source_note) ELSE e->>'source_note' END,
            coalesce(e->>'text_style', CASE WHEN is_cur THEN l.text_style END),
            coalesce((e->>'retrieved_at')::timestamptz, l.coded_on::timestamptz), e->>'retrieved_at' IS NULL,
            (e->>'amendment_check_on')::date, CASE WHEN e->>'amendment_check_on' IS NOT NULL THEN coalesce((e->>'amendment_check_on_basis')::aip_date_basis, 'person_entered') END, e->>'amendment_check_result', e->>'amendment_check_note',
            CASE WHEN is_cur THEN l.codebook_version END, CASE WHEN is_cur THEN l.coded_on END, CASE WHEN is_cur THEN 'person_entered'::aip_date_basis END, CASE WHEN is_cur THEN l.coder END, is_cur,
            CASE WHEN NOT is_cur THEN 'planned' WHEN EXISTS (SELECT 1 FROM lpm_cells x WHERE x.law_id = l.id AND x.state = 'published') THEN 'published' ELSE 'coded' END,
            CASE WHEN is_cur THEN l.first_release_open ELSE true END,
            CASE WHEN is_cur AND NOT l.first_release_open THEN coalesce(l.first_release_closed_at, now()) END, CASE WHEN is_cur AND NOT l.first_release_open THEN coalesce(l.first_release_closed_by, p_by) END);
        INSERT INTO lpm_text_files (text_version_id, file_name, sha256, bytes, storage, source_url, retrieved_at, position)
          SELECT tv, f->>'file_name', f->>'sha256', (f->>'bytes')::int, coalesce(f->>'storage', 'repo'), f->>'source_url', coalesce((f->>'retrieved_at')::timestamptz, (e->>'retrieved_at')::timestamptz, l.coded_on::timestamptz), (ord - 1)::int
            FROM jsonb_array_elements(coalesce(e->'files', '[]'::jsonb)) WITH ORDINALITY AS x(f, ord)
          ON CONFLICT (text_version_id, sha256) DO NOTHING;
        GET DIAGNOSTICS i = ROW_COUNT; r_files := r_files + i;
        INSERT INTO archive.lpm_versions_move_368 (source_table, source_id, target_table, target_id, rule, source_row, moved_by)
          VALUES ('lpm_laws', l.id, 'lpm_text_versions', tv, CASE WHEN is_cur THEN 'text version: the current text, from the seed' ELSE 'text version: an earlier or later text, from the seed (planned)' END, to_jsonb(l), p_by);
        r_text_versions := r_text_versions + 1;
      END LOOP;
    END IF;
  END LOOP;

  -- c. the ledger
  FOR c IN SELECT x.* FROM lpm_cells x WHERE x.current_version_id IS NULL AND NOT EXISTS (SELECT 1 FROM lpm_cell_versions v WHERE v.cell_id = x.id)
      AND (x.state IN ('published','unpublished') OR x.first_published_at IS NOT NULL
           OR EXISTS (SELECT 1 FROM lpm_cell_history hh WHERE hh.cell_id = x.id AND hh.action IN ('approved','edited') AND hh.snapshot->>'state' = 'published')) ORDER BY x.id LOOP
    SELECT id INTO tv FROM lpm_text_versions WHERE law_id = c.law_id AND is_current;
    IF tv IS NULL THEN RAISE EXCEPTION 'lpm_versions_backfill: law % has no current text version', c.law_id USING ERRCODE = 'check_violation'; END IF;
    cell_hash := lpm_content_hash(c.value, c.structured, c.articles, c.quote, c.quote_translation, c.note, c.source_url);
    hist_ids := '{}'; hist_hashes := '{}';
    FOR h IN SELECT * FROM lpm_cell_history x WHERE x.cell_id = c.id AND x.action IN ('approved','edited') AND x.snapshot->>'state' = 'published' ORDER BY x.id LOOP
      hh := lpm_content_hash(h.snapshot->>'value', coalesce(h.snapshot->'structured', '{}'::jsonb), h.snapshot->>'articles', h.snapshot->>'quote', h.snapshot->>'quote_translation', h.snapshot->>'note', h.snapshot->>'source_url');
      IF cardinality(hist_hashes) > 0 AND hist_hashes[cardinality(hist_hashes)] = hh THEN CONTINUE; END IF;   -- the same content approved again
      hist_ids := hist_ids || h.id; hist_hashes := hist_hashes || hh;
    END LOOP;
    -- the last trail line with the cell's present content IS the current state (written below from the cell itself)
    last_from := NULL;
    IF c.state = 'published' AND cardinality(hist_ids) > 0 AND hist_hashes[cardinality(hist_hashes)] = cell_hash THEN
      last_from := hist_ids[cardinality(hist_ids)];
      hist_ids := hist_ids[1:cardinality(hist_ids) - 1];
    END IF;
    prev_id := NULL;
    FOR i IN 1 .. cardinality(hist_ids) LOOP
      SELECT * INTO h FROM lpm_cell_history WHERE id = hist_ids[i];
      BEGIN
        INSERT INTO lpm_cell_versions (law_id, provision_key, codebook_version, text_version_id, cell_id, change_kind, prev_version_id, value, structured, articles, quote, quote_language, quote_translation,
            source_url, note, coded_on, coder, change_reason, state, approval_basis, approval_ref, approved_by_name, approved_at, published_at, reconstructed, reconstructed_from, created_by_kind)
          VALUES (c.law_id, c.provision_key, c.codebook_version, tv, c.id, CASE WHEN prev_id IS NULL THEN 'first_coding' ELSE 'correction' END, prev_id,
            h.snapshot->>'value', coalesce(h.snapshot->'structured', '{}'::jsonb), h.snapshot->>'articles', h.snapshot->>'quote', h.snapshot->>'quote_language', h.snapshot->>'quote_translation',
            h.snapshot->>'source_url', h.snapshot->>'note', coalesce((h.snapshot->>'coded_on')::date, c.coded_on), coalesce(h.snapshot->>'coder', c.coder),
            CASE WHEN prev_id IS NULL THEN NULL ELSE coalesce(NULLIF(btrim(h.note), ''), 'No reason was recorded for this change (rebuilt from the answer''s trail).') END,
            'published', 'migration_carry_over', 'lpm_cell_history:' || h.id, h.actor, h.at, h.at, true, h.id, 'system')
          RETURNING id INTO new_id;
      EXCEPTION WHEN check_violation OR not_null_violation OR invalid_text_representation OR foreign_key_violation THEN
        INSERT INTO archive.lpm_versions_move_368 (source_table, source_id, target_table, target_id, rule, source_row, moved_by)
          VALUES ('lpm_cell_history', h.id::text, NULL, NULL, 'ledger: earlier published state NOT rebuilt (' || SQLERRM || ')', to_jsonb(h), p_by);
        r_skipped := r_skipped + 1;
        CONTINUE;
      END;
      IF prev_id IS NOT NULL THEN UPDATE lpm_cell_versions SET superseded_at = h.at, superseded_by = new_id WHERE id = prev_id; END IF;
      INSERT INTO archive.lpm_versions_move_368 (source_table, source_id, target_table, target_id, rule, source_row, moved_by)
        VALUES ('lpm_cell_history', h.id::text, 'lpm_cell_versions', new_id::text, 'ledger: earlier published state rebuilt from the trail (reconstructed)', to_jsonb(h), p_by);
      prev_id := new_id; r_reconstructed := r_reconstructed + 1;
    END LOOP;

    IF c.state = 'published' THEN
      -- the stale label of a cell approved on the AI check and later corrected by a person: the approver is a person
      basis := CASE WHEN c.approval_basis = 'first_release_ai_checked' AND NOT EXISTS (SELECT 1 FROM staff_users s WHERE s.id = c.approved_by_staff AND s.account_kind = 'ai_check') THEN 'person_review' ELSE c.approval_basis END;
      IF prev_id IS NOT NULL THEN
        last_from := coalesce(last_from, hist_ids[cardinality(hist_ids)]);
        SELECT NULLIF(btrim(x.note), '') INTO reason FROM lpm_cell_history x WHERE x.id = last_from;
      END IF;
      INSERT INTO lpm_cell_versions (law_id, provision_key, codebook_version, text_version_id, cell_id, change_kind, prev_version_id, value, structured, articles, quote, quote_language, quote_translation,
          source_url, note, coded_on, coder, second_pass, change_reason, state, approval_basis, approval_ref, approved_by_staff, approved_by_name, approved_at, review_note, published_at,
          reconstructed, reconstructed_from, run_id, collector_job_id, created_by_kind, retrieved_at, text_file_sha256)
        VALUES (c.law_id, c.provision_key, c.codebook_version, tv, c.id, CASE WHEN prev_id IS NULL THEN 'first_coding' ELSE 'correction' END, prev_id, c.value, c.structured, c.articles, c.quote, c.quote_language, c.quote_translation,
          c.source_url, c.note, c.coded_on, c.coder, c.second_pass,
          CASE WHEN prev_id IS NULL THEN NULL ELSE coalesce(reason, 'No reason was recorded for this change (rebuilt from the answer''s trail).') END,
          'published', basis, c.approval_ref, c.approved_by_staff, c.approved_by_name, c.approved_at, c.review_note, coalesce(c.approved_at, c.first_published_at, now()),
          false, CASE WHEN prev_id IS NULL THEN NULL ELSE last_from END, c.run_id, c.collector_job_id, c.created_by_kind, c.retrieved_at, c.text_file_sha256)
        RETURNING id INTO new_id;
      IF prev_id IS NOT NULL THEN UPDATE lpm_cell_versions SET superseded_at = coalesce(c.approved_at, now()), superseded_by = new_id WHERE id = prev_id; END IF;
      UPDATE lpm_cells SET text_version_id = tv, current_version_id = new_id WHERE id = c.id;
      INSERT INTO archive.lpm_versions_move_368 (source_table, source_id, target_table, target_id, rule, source_row, moved_by)
        VALUES ('lpm_cells', c.id::text, 'lpm_cell_versions', new_id::text, 'ledger: the current published state of the cell', to_jsonb(c), p_by);
      r_current := r_current + 1; r_pointers := r_pointers + 1;
    ELSIF prev_id IS NOT NULL THEN
      -- published once, not published now: its last published state is withdrawn in the ledger, with the cell's reason
      UPDATE lpm_cell_versions SET state = 'withdrawn', review_note = coalesce(NULLIF(btrim(c.review_note), ''), 'Not published when the ledger was built (cell state: ' || c.state || ').') WHERE id = prev_id;
      INSERT INTO archive.lpm_versions_move_368 (source_table, source_id, target_table, target_id, rule, source_row, moved_by)
        VALUES ('lpm_cells', c.id::text, 'lpm_cell_versions', prev_id::text, 'ledger: the cell is not published now; its last published state is withdrawn', to_jsonb(c), p_by);
      r_withdrawn := r_withdrawn + 1;
    END IF;
  END LOOP;

  -- d. every cell names the text it was coded on
  UPDATE lpm_cells x SET text_version_id = t.id FROM lpm_text_versions t WHERE t.law_id = x.law_id AND t.is_current AND x.text_version_id IS NULL;
  GET DIAGNOSTICS i = ROW_COUNT; r_pointers := r_pointers + i;

  -- e. the check
  SELECT count(*)::int INTO n_bad FROM lpm_cells_unmirrored();
  IF n_bad > 0 THEN RAISE EXCEPTION 'lpm_versions_backfill: % published cell(s) have no published ledger row with the same content (first: %)', n_bad, (SELECT u.cell_id || ' ' || u.problem FROM lpm_cells_unmirrored() u ORDER BY 1 LIMIT 1) USING ERRCODE = 'check_violation'; END IF;
  SELECT coalesce(jsonb_object_agg(law_id, n), '{}'::jsonb) INTO per_law_after FROM (SELECT law_id, count(*)::int AS n FROM lpm_cells GROUP BY 1) x;
  IF (SELECT count(*)::int FROM lpm_laws) <> laws_before OR (SELECT count(*)::int FROM lpm_cells) <> cells_before OR (SELECT count(*)::int FROM lpm_cell_history) <> hist_before OR per_law_after <> per_law_before THEN
    RAISE EXCEPTION 'lpm_versions_backfill: the number of laws, cells or history lines changed during the move' USING ERRCODE = 'check_violation';
  END IF;
  SELECT (SELECT count(*) FROM archive.lpm_laws_backup_368 b WHERE NOT EXISTS (SELECT 1 FROM lpm_laws x WHERE x.id = b.id))
       + (SELECT count(*) FROM archive.lpm_cells_backup_368 b WHERE NOT EXISTS (SELECT 1 FROM lpm_cells x WHERE x.id = b.id))
       + (SELECT count(*) FROM archive.lpm_cell_history_backup_368 b WHERE NOT EXISTS (SELECT 1 FROM lpm_cell_history x WHERE x.id = b.id)) INTO n_bad;
  IF n_bad > 0 THEN RAISE EXCEPTION 'lpm_versions_backfill: % row(s) of the backups are missing from their tables (no row is ever removed)', n_bad USING ERRCODE = 'check_violation'; END IF;

  RETURN jsonb_build_object('laws', laws_before, 'cells', cells_before, 'history_lines', hist_before,
    'text_versions_added', r_text_versions, 'text_files_added', r_files, 'laws_not_in_seed', to_jsonb(r_missing), 'seed_laws_not_in_matrix', to_jsonb(r_unknown),
    'ledger_current_rows', r_current, 'ledger_reconstructed_rows', r_reconstructed, 'ledger_withdrawn', r_withdrawn, 'history_states_not_rebuilt', r_skipped, 'cells_pointed_to_their_text', r_pointers,
    'published_cells', (SELECT count(*)::int FROM lpm_cells WHERE state = 'published'), 'published_cells_in_ledger', (SELECT count(*)::int FROM lpm_cells x JOIN lpm_cell_versions v ON v.id = x.current_version_id WHERE x.state = 'published'),
    'check', 'ok');
END $$;
