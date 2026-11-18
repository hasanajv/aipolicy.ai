-- M4.2 — one view over every job run (brief §14.4; docs/architecture/automation-architecture.md §2 "One view of runs").
--
-- automation_jobs   the catalogue of jobs the automation centre shows: the worker's scheduled jobs, the queue's job
--                   types and jobs started by hand elsewhere (the Lab's AI benchmark). Written from the code
--                   (modules/jobs/catalog.ts, kept in step by the worker and the admin API); never edited by hand.
-- automation_runs   a plain view (always current, nothing to refresh) that unions the run tables into one shape:
--                   job_runs (worker ticks; an unfinished tick without a live lock = interrupted), intel_jobs (queue
--                   jobs incl. news cycles; failed = dead letter), intel_verification_runs (Hub monthly runs and
--                   verification rechecks), algo_runs (Register refresh), im_runs (Incident Map check),
--                   newsletter_editions (one Weekly preparation each) and experiment_ai_runs (one Lab benchmark run
--                   per press of "Run"). Counts come from each table's own stats where they exist, else NULL.
--                   Estimated cost: ai_runs linked by ref (verification runs, editions) or the run's own cost
--                   (experiment_ai_runs, a monthly run's recorded AI cost); 0 otherwise.
-- Status vocabulary: queued, running, waiting (for a person), succeeded, partial, failed, interrupted, dead (queue job
-- after its last attempt), discarded, paused, cancelled.

CREATE TABLE IF NOT EXISTS automation_jobs (
  kind             text NOT NULL CHECK (kind IN ('worker','queue','manual')),
  name             text NOT NULL,
  label            text NOT NULL,
  dataset          text,
  area             text NOT NULL,                          -- admin area whose roles may read it (auth.ts AREAS)
  schedule         text NOT NULL,
  schedule_source  text NOT NULL CHECK (schedule_source IN ('code','setting','queue','manual')),
  run_tables       text[] NOT NULL DEFAULT '{}',
  synced_at        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, name)
);

-- The first numeric value among the given keys of a jsonb object (stats shapes differ between jobs).
CREATE OR REPLACE FUNCTION aip_jint(j jsonb, VARIADIC keys text[]) RETURNS bigint LANGUAGE sql IMMUTABLE AS $$
  SELECT (j ->> k)::numeric::bigint FROM unnest(keys) WITH ORDINALITY AS u(k, o)
  WHERE j IS NOT NULL AND jsonb_typeof(j) = 'object' AND jsonb_typeof(j -> k) = 'number' ORDER BY o LIMIT 1
$$;

CREATE OR REPLACE VIEW automation_runs AS
SELECT u.*, extract(epoch FROM (u.finished_at - u.started_at))::int AS duration_s, c.dataset, c.area, c.label
FROM (
  -- worker ticks (every scheduled job writes one row per run)
  SELECT 'worker'::text AS job_kind, r.job AS job, 'job_runs'::text AS source_table, r.id::text AS run_id, r.started_at AS at, r.started_at, r.finished_at,
    CASE WHEN r.finished_at IS NOT NULL THEN CASE WHEN r.ok THEN 'succeeded' ELSE 'failed' END
         WHEN EXISTS (SELECT 1 FROM job_locks l WHERE l.job = r.job AND l.locked_until > now()) THEN 'running' ELSE 'interrupted' END AS status,
    aip_jint(r.stats, 'processed', 'jobs', 'checked', 'total', 'entries', 'sent') AS processed,
    aip_jint(r.stats, 'created', 'new', 'inserted', 'queued', 'crawlsQueued') AS created,
    aip_jint(r.stats, 'updated', 'changed') AS updated,
    aip_jint(r.stats, 'rejected', 'skipped') AS rejected,
    CASE WHEN r.ok = false THEN 1 ELSE coalesce(aip_jint(r.stats, 'errors'), 0) END AS errors,
    0::bigint AS retries, r.error, 0::numeric AS cost_usd, NULL::text AS triggered_by, NULL::text AS period
  FROM job_runs r
  UNION ALL
  -- queue jobs (Hub and News types, news cycles, registered types)
  SELECT 'queue', j.type, 'intel_jobs', j.id::text, j.created_at, j.started_at, j.finished_at,
    CASE WHEN j.status = 'failed' AND j.discarded_at IS NOT NULL THEN 'discarded' WHEN j.status = 'failed' THEN 'dead' ELSE j.status END,
    aip_jint(j.stats, 'processed', 'items', 'fetched', 'documents', 'records', 'found'),
    aip_jint(j.stats, 'created', 'new', 'inserted', 'queued', 'proposals'),
    aip_jint(j.stats, 'updated', 'changed', 'versions'),
    aip_jint(j.stats, 'rejected', 'dropped', 'skipped'),
    (j.status = 'failed')::int + coalesce(aip_jint(j.stats, 'errors'), 0),
    greatest(j.attempts - 1, 0)::bigint, j.error, 0::numeric, j.requested_by, NULL
  FROM intel_jobs j
  UNION ALL
  -- Hub monthly runs (hub-monthly) and verification rechecks (hub-verify)
  SELECT 'worker', CASE WHEN v.kind = 'monthly' THEN 'hub-monthly' ELSE 'hub-verify' END, 'intel_verification_runs', v.id::text, v.created_at, v.started_at, v.finished_at,
    CASE v.status WHEN 'completed' THEN 'succeeded' ELSE v.status END,
    coalesce(aip_jint(v.stats -> 'countries', 'total'), aip_jint(v.stats -> 'records', 'assessed') + coalesce(aip_jint(v.stats -> 'institutions', 'assessed'), 0), aip_jint(v.stats, 'subjects')),
    aip_jint(v.stats -> 'totals', 'new_candidates', 'documents_new'),
    aip_jint(v.stats -> 'totals', 'proposed_updates', 'documents_changed'),
    NULL::bigint,
    coalesce(aip_jint(v.stats -> 'countries', 'failed'), 0) + coalesce(aip_jint(v.stats, 'failed_jobs', 'failed_subjects'), 0) + (v.status = 'failed')::int,
    0::bigint, v.error,
    coalesce(nullif((SELECT sum(a.cost_usd) FROM ai_runs a WHERE a.ref = v.id::text), 0), (v.stats -> 'ai' ->> 'cost_usd')::numeric, 0),
    v.requested_by, v.period
  FROM intel_verification_runs v
  UNION ALL
  -- Global Algorithm Register refresh
  SELECT 'worker', 'register-monthly', 'algo_runs', a.id::text, a.requested_at, a.started_at, a.finished_at,
    CASE a.status WHEN 'completed' THEN 'succeeded' ELSE a.status END,
    aip_jint(a.stats, 'rows'), aip_jint(a.stats, 'new'), coalesce(aip_jint(a.stats, 'changed'), 0) + coalesce(aip_jint(a.stats, 'restored'), 0), aip_jint(a.stats, 'withdrawn'),
    coalesce(aip_jint(a.stats, 'failed'), 0) + (a.status = 'failed')::int,
    coalesce(aip_jint(a.stats, 'retries'), greatest(coalesce(aip_jint(a.stats, 'attempts'), 1) - 1, 0)), a.error, 0::numeric, a.requested_by, a.period
  FROM algo_runs a
  UNION ALL
  -- AI Incident Map monthly check
  SELECT 'worker', 'incidents-monthly', 'im_runs', m.id::text, m.requested_at, m.started_at, m.finished_at,
    CASE m.status WHEN 'completed' THEN 'succeeded' ELSE m.status END,
    aip_jint(m.stats, 'items_read'), aip_jint(m.stats, 'candidates_new'), aip_jint(m.stats, 'links_checked'), NULL::bigint,
    coalesce(aip_jint(m.stats, 'feeds_failed'), 0) + (m.status = 'failed')::int,
    coalesce(aip_jint(m.stats, 'retries'), greatest(coalesce(aip_jint(m.stats, 'attempts'), 1) - 1, 0)), m.error, 0::numeric, m.requested_by, m.period
  FROM im_runs m
  UNION ALL
  -- AIPolicy Weekly: one preparation per edition
  SELECT 'worker', 'weekly', 'newsletter_editions', e.id::text, e.created_at, e.created_at,
    coalesce(e.distributed_at, CASE WHEN e.status IN ('failed', 'archived') THEN e.updated_at END),
    CASE WHEN e.status = 'distributed' THEN 'succeeded' WHEN e.status = 'failed' THEN 'failed' WHEN e.status = 'archived' THEN 'cancelled'
         WHEN e.status IN ('draft', 'data_check', 'generating', 'sending') THEN 'running' ELSE 'waiting' END,
    NULLIF(e.recipients, 0)::bigint, NULL::bigint, NULL::bigint, NULL::bigint,
    e.failures + (e.status = 'failed')::int, 0::bigint, coalesce(e.last_error, e.block_reason),
    coalesce((SELECT sum(a.cost_usd) FROM ai_runs a WHERE a.ref = e.id::text), 0), e.created_by, to_char(e.period_start, 'YYYY-MM-DD')
  FROM newsletter_editions e
  UNION ALL
  -- Research Lab AI benchmark: one row per press of "Run"
  SELECT 'manual', 'lab-benchmark', 'experiment_ai_runs', x.experiment_id::text || ':' || x.run_id, min(x.created_at), min(x.created_at), max(x.created_at),
    CASE WHEN count(*) FILTER (WHERE x.error IS NOT NULL) = count(*) THEN 'failed' WHEN count(*) FILTER (WHERE x.error IS NOT NULL) > 0 THEN 'partial' ELSE 'succeeded' END,
    count(*), count(*) FILTER (WHERE x.parse_ok), NULL::bigint, count(*) FILTER (WHERE NOT x.parse_ok),
    count(*) FILTER (WHERE x.error IS NOT NULL), 0::bigint, max(x.error), coalesce(sum(x.cost_usd), 0), max(x.started_by), NULL
  FROM experiment_ai_runs x GROUP BY x.experiment_id, x.run_id
) u
LEFT JOIN automation_jobs c ON c.kind = u.job_kind AND c.name = u.job;
