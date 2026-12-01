-- "Last updated", staleness and the public update label per target (technical backbone review of 1 Dec 2026, G3, D9 and
-- §7 item 8; owner decision of 1 Dec 2026: every database, tracker and the Provision Matrix re-check has its own "last
-- updated" and staleness flag; nothing is hard-wired to "monthly").
--
-- aip_target_status: one row per registry target (aip_targets) with
--   frequency / custom_days   the schedule (auto_schedules, else the registry's default): the ONLY source of the
--                             frequency; public_frequency is derived from it (ds_datasets.update_frequency is used only
--                             where the registry marks the label as a reviewed exception: label_follows_schedule = false)
--   last_run_at               the last finished monthly run (completed or partial) covering the target, or its last
--                             interim run (auto_schedules.last_run_at)
--   last_approval_at          the owner's last approval of a run for the target
--   last_published_change     the newest publication of one of its items
--   last_updated              the later of last_published_change and last_approval_at (what the public sees as updated)
--   sources_linked / sources_failing   enabled sources of the target, and those failing twice or more in a row
--   queue_size                items waiting for review
--   stale, stale_reason       stale when the expected run is more than sla_days overdue (frequency interval + sla_days
--                             after the last run); an observatory view is stale when one of its datasets is; a target
--                             that has never run is 'not_started', not stale (nothing has been promised yet)
-- Read by GET /v1/datasets (update.frequency, last_updated, stale), System health (target:stale and source:broken alerts)
-- and the workspace Overview.
--
-- Rollback: DROP VIEW aip_target_status; DROP FUNCTION aip_target_status_rows(); DROP FUNCTION aip_target_last_change(text, text);

CREATE OR REPLACE FUNCTION aip_target_last_change(p_id text, p_table text) RETURNS timestamptz LANGUAGE plpgsql STABLE AS $$
DECLARE r timestamptz;
BEGIN
  BEGIN
    CASE p_table
      WHEN 'obs_records' THEN SELECT max(greatest(published_at, coalesce(public_updated_at, published_at))) INTO r FROM obs_records WHERE dataset = p_id AND state = 'published';
      WHEN 'intel_records' THEN SELECT max(greatest(published_at, updated_at)) INTO r FROM intel_records WHERE state = 'published' AND deleted_at IS NULL;
      WHEN 'im_cases' THEN SELECT max(greatest(published_at, coalesce(public_updated_at, published_at))) INTO r FROM im_cases WHERE state = 'published';
      WHEN 'algo_systems' THEN SELECT max(updated_at) INTO r FROM algo_systems WHERE hidden_at IS NULL AND withdrawn_at IS NULL;
      WHEN 'gov_observations' THEN SELECT max(confirmed_at) INTO r FROM gov_observations WHERE review_state = 'confirmed';
      WHEN 'lpm_cells' THEN SELECT max(approved_at) INTO r FROM lpm_cells WHERE state = 'published';
      WHEN 'lpm_threshold_values' THEN SELECT max(approved_at) INTO r FROM lpm_threshold_values WHERE state = 'published';
      WHEN 'news_stories' THEN SELECT max(published_at) INTO r FROM news_stories WHERE status = 'published';
      ELSE r := NULL;
    END CASE;
  EXCEPTION WHEN undefined_table OR undefined_column THEN r := NULL;
  END;
  RETURN r;
END $$;

CREATE OR REPLACE FUNCTION aip_target_queue(p_id text, p_table text) RETURNS integer LANGUAGE plpgsql STABLE AS $$
DECLARE n integer;
BEGIN
  BEGIN
    CASE p_table
      WHEN 'obs_records' THEN SELECT count(*)::int INTO n FROM obs_records WHERE dataset = p_id AND state IN ('candidate','in_review');
      WHEN 'intel_records' THEN SELECT count(*)::int INTO n FROM intel_proposals WHERE status IN ('pending','needs_research');
      WHEN 'gov_observations' THEN SELECT count(*)::int INTO n FROM gov_observations WHERE review_state = 'proposed';
      WHEN 'lpm_cells' THEN SELECT count(*)::int INTO n FROM lpm_cells WHERE state = 'candidate' OR recheck;
      WHEN 'lpm_threshold_values' THEN SELECT count(*)::int INTO n FROM lpm_threshold_values WHERE state = 'candidate';
      ELSE n := NULL;
    END CASE;
  EXCEPTION WHEN undefined_table OR undefined_column THEN n := NULL;
  END;
  RETURN n;
END $$;

CREATE OR REPLACE FUNCTION aip_target_status_rows() RETURNS TABLE (
  target_id text, kind text, label text, frequency text, custom_days integer, public_frequency text, interval_days integer, sla_days integer,
  last_run_at timestamptz, last_approval_at timestamptz, last_published_change timestamptz, last_updated timestamptz,
  sources_linked integer, sources_failing integer, failing_sources text[], queue_size integer, stale boolean, status text, stale_reason text
) LANGUAGE sql STABLE AS $$
  WITH base AS (
    SELECT t.id, t.kind, t.label, t.run, t.sla_days, t.label_follows_schedule, t.record_tables, t.datasets, t.default_frequency,
      s.frequency AS sched_frequency, s.custom_days AS sched_days, s.last_run_at AS interim_at, d.update_frequency AS ds_label
    FROM aip_targets t
    LEFT JOIN auto_schedules s ON s.target_id = t.id AND s.target_type = CASE WHEN t.kind = 'observatory_view' THEN 'observatory' ELSE 'database' END
    LEFT JOIN ds_datasets d ON d.id = t.id
    WHERE t.retired_at IS NULL
  ), f AS (
    SELECT b.*, coalesce(b.sched_frequency, b.default_frequency) AS freq,
      CASE coalesce(b.sched_frequency, b.default_frequency) WHEN 'daily' THEN 1 WHEN 'weekly' THEN 7 WHEN 'biweekly' THEN 14 WHEN 'monthly' THEN 31
        WHEN 'custom' THEN coalesce(b.sched_days, 30) ELSE NULL END AS ival,
      (SELECT max(r.finished_at) FROM mu_runs r WHERE r.status IN ('completed','partial') AND b.run
         AND (r.options->'datasets' IS NULL OR jsonb_typeof(r.options->'datasets') <> 'array' OR (r.options->'datasets') @> to_jsonb(b.id))) AS run_at,
      (SELECT max(a.decided_at) FROM mu_dataset_approvals a WHERE a.dataset = b.id AND a.decision = 'approved') AS approval_at,
      aip_target_last_change(b.id, b.record_tables[1]) AS change_at,
      aip_target_queue(b.id, b.record_tables[1]) AS queue,
      (SELECT count(*)::int FROM src_sources x WHERE b.id = ANY(x.datasets) AND x.enabled) AS linked,
      (SELECT array_agg(x.id ORDER BY x.id) FROM src_sources x WHERE b.id = ANY(x.datasets) AND x.enabled AND x.consecutive_failures >= 2) AS failing
    FROM base b
  ), own AS (
    SELECT f.*, greatest(f.run_at, f.interim_at) AS last_run,
      CASE WHEN f.ival IS NULL OR NOT f.run THEN NULL
           WHEN greatest(f.run_at, f.interim_at) IS NULL THEN NULL
           WHEN now() > greatest(f.run_at, f.interim_at) + make_interval(days => f.ival + f.sla_days) THEN true ELSE false END AS own_stale
    FROM f
  )
  SELECT o.id, o.kind, o.label, o.freq, CASE WHEN o.freq = 'custom' THEN o.sched_days END,
    CASE WHEN NOT o.label_follows_schedule THEN coalesce(o.ds_label, o.freq)
         WHEN o.freq = 'custom' THEN 'every ' || coalesce(o.sched_days, 30) || ' days' ELSE o.freq END,
    o.ival, o.sla_days, o.last_run, o.approval_at, o.change_at, greatest(o.change_at, o.approval_at),
    o.linked, coalesce(cardinality(o.failing), 0), coalesce(o.failing, '{}'), o.queue,
    CASE WHEN o.kind = 'observatory_view' THEN EXISTS (SELECT 1 FROM own x WHERE x.id = ANY(o.datasets) AND x.own_stale) ELSE coalesce(o.own_stale, false) END,
    CASE WHEN o.kind = 'observatory_view' THEN CASE WHEN EXISTS (SELECT 1 FROM own x WHERE x.id = ANY(o.datasets) AND x.own_stale) THEN 'stale' ELSE 'ok' END
         WHEN NOT o.run OR o.ival IS NULL THEN 'not_scheduled'
         WHEN o.last_run IS NULL THEN 'not_started'
         WHEN o.own_stale THEN 'stale' ELSE 'ok' END,
    CASE WHEN o.kind = 'observatory_view' THEN (SELECT 'stale tracker(s): ' || string_agg(x.id, ', ') FROM own x WHERE x.id = ANY(o.datasets) AND x.own_stale)
         WHEN o.own_stale THEN 'last run ' || to_char(o.last_run, 'YYYY-MM-DD') || '; expected every ' || o.ival || ' days plus ' || o.sla_days || ' days of grace' END
  FROM own o
$$;
CREATE OR REPLACE VIEW aip_target_status AS SELECT * FROM aip_target_status_rows();
