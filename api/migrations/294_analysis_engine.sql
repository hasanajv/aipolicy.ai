-- aipolicy 2.0, Phase 3, WP3.3 — the Intelligence and Analytical Engine (spec Pillar 4; Part VIII). The methodology DRAFT
-- for the owner is docs/ANALYSIS-METHODOLOGY.md, generated from api/src/modules/analysis/definitions.ts.
--
-- Every output is a DETERMINISTIC computation over PUBLISHED records only (ke_public_records, the stated graph ke_edges, the
-- observatory and Governance Implementation tables). No AI. The engine stores what it computed so that every number can be
-- reproduced and traced:
--
--   an_computations   one row per (output, input content hash): the query version, the reference month, the configuration
--                     used, the result (with the record ids or counts behind every number), coverage, duration. A refresh
--                     whose inputs hash to a stored row reuses it (nothing is recomputed when nothing changed); the latest
--                     row of an output is what the public API serves.
--   an_runs           one row per refresh (the monthly-cycle job, the admin "Recompute", the CLI) with its statistics.
--   an_methodologies  the methodology text of each part of the engine, generated from the definitions; a new version is a
--                     DRAFT until the owner (a Super Administrator) approves it. The Global AI Governance Benchmark ranking
--                     can only be switched on while the benchmark methodology of the current definitions is approved.
--   settings          'analysis.config' (thresholds, minimum coverage; editable by administrators) and 'analysis.switches'
--                     (benchmark_ranking: OFF — no overall ranking is published until the owner approves the methodology).
--
-- Additive; no existing table changes. Rollback: DROP TABLE an_computations, an_runs, an_methodologies;
-- DELETE FROM settings WHERE key IN ('analysis.config', 'analysis.switches').

CREATE TABLE IF NOT EXISTS an_runs (
  id           bigserial PRIMARY KEY,
  run_by       text NOT NULL,
  mode         text NOT NULL DEFAULT 'B' CHECK (mode IN ('B', 'manual', 'on_request')),   -- B: the monthly cycle
  started_at   timestamptz NOT NULL DEFAULT now(),
  finished_at  timestamptz,
  stats        jsonb NOT NULL DEFAULT '{}',
  error        text
);

CREATE TABLE IF NOT EXISTS an_computations (
  id               bigserial PRIMARY KEY,
  output           text NOT NULL,                    -- signals, early_warning, benchmark, effectiveness, policy_tech_gap, comparison, timelines, trends
  query_version    text NOT NULL,                    -- '<output>@<n>': raised with every change of a rule or query
  reference_month  text NOT NULL CHECK (reference_month ~ '^\d{4}-\d{2}$'),
  input_hash       text NOT NULL CHECK (input_hash ~ '^sha256:[0-9a-f]{64}$'),
  config           jsonb NOT NULL DEFAULT '{}',      -- the part of analysis.config the output used
  result           jsonb NOT NULL,
  coverage         jsonb NOT NULL DEFAULT '{}',
  input_counts     jsonb NOT NULL DEFAULT '{}',      -- published records read, per input
  run_id           bigint REFERENCES an_runs(id) ON DELETE SET NULL,
  computed_by      text NOT NULL,
  computed_at      timestamptz NOT NULL DEFAULT now(),
  last_checked_at  timestamptz NOT NULL DEFAULT now(),   -- the last refresh that found the same inputs
  duration_ms      integer,
  UNIQUE (output, input_hash)
);
CREATE INDEX IF NOT EXISTS an_computations_latest_idx ON an_computations (output, last_checked_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS an_methodologies (
  id                 bigserial PRIMARY KEY,
  part               text NOT NULL,                  -- signals, early_warning, benchmark, effectiveness, policy_tech_gap, outputs
  version            integer NOT NULL,
  content_hash       text NOT NULL,
  body               text NOT NULL,                  -- the generated text (Markdown)
  status             text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'superseded')),
  created_at         timestamptz NOT NULL DEFAULT now(),
  approved_by_staff  uuid REFERENCES staff_users(id) ON DELETE SET NULL,
  approved_by_name   text,
  approved_at        timestamptz,
  approval_note      text,
  UNIQUE (part, version),
  UNIQUE (part, content_hash),
  -- an approval names the person and gives a note; nobody approves without both
  CONSTRAINT an_methodology_approved_by_a_person CHECK (status <> 'approved' OR (approved_by_staff IS NOT NULL AND approved_by_name IS NOT NULL AND approved_at IS NOT NULL
    AND approval_note IS NOT NULL AND btrim(approval_note) <> ''))
);

INSERT INTO settings (key, value, updated_by) VALUES
  ('analysis.config', '{}'::jsonb, 'migration 294'),
  ('analysis.switches', '{"benchmark_ranking": false}'::jsonb, 'migration 294')
ON CONFLICT (key) DO NOTHING;
