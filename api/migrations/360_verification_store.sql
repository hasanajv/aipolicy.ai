-- Verification verdicts are data (technical backbone review of 1 Dec 2026, D4 and §5). Until now the independent checks
-- (Fable 5.2, 1 Dec 2026) lived in JSON files passed on the command line, in jsonb blobs and in prose ("22/22"); only
-- summaries reached the audit log. From now on:
--   aip_verify_campaigns  one check of one target: kind (first_release | monthly_sample | recheck | precision_sample),
--                         the rule version, how the sample was drawn (sampler, n, seed), who checked (program,
--                         ai:<model>, person), status and cost; for an import, the file and its sha256.
--   aip_verdicts          one verdict per item and field, APPEND-ONLY (a trigger refuses UPDATE and DELETE; a later
--                         verdict on the same item is a new row, e.g. a re-check).
--   aip_quality_metrics   per campaign: decided items, precision with a Wilson 95 % interval, quote-found rate,
--                         reachability, and whether it passes the target's minimum precision (aip_targets.min_precision).
-- The first-release job (jobs/first-release-approve.ts) and the Provision Matrix's first-release tool read verdicts from
-- here and store the verdict ids in the approval (approval_ref) and in the activity log.
-- Verdict vocabulary: confirmed | corrected | not_found | contradicted | unreachable | out_of_scope | needs_person
-- ('needs_person': the checker found the facts but a person must decide, e.g. an inclusion rule; never approvable).
--
-- Rollback: DROP VIEW aip_quality_metrics; DROP TABLE aip_verdicts; DROP TABLE aip_verify_campaigns;
CREATE TABLE IF NOT EXISTS aip_verify_campaigns (
  id             bigserial PRIMARY KEY,
  target_id      text NOT NULL REFERENCES aip_targets(id) ON DELETE RESTRICT,
  kind           text NOT NULL CHECK (kind IN ('first_release','monthly_sample','recheck','precision_sample')),
  rule_version   text,
  sampler        text NOT NULL DEFAULT 'all',          -- 'all' | 'random:<n>' | 'stratified:<…>'
  n              integer NOT NULL DEFAULT 0 CHECK (n >= 0),
  seed           text,
  checker        text NOT NULL CHECK (checker IN ('program','person') OR checker ~ '^ai:[a-z0-9.:-]+$'),
  status         text NOT NULL DEFAULT 'completed' CHECK (status IN ('planned','running','completed','cancelled')),
  cost_usd       numeric(10,2),
  checked_at     timestamptz NOT NULL DEFAULT now(),   -- when the checker read the sources (items changed after it need a re-check)
  source_file    text,                                 -- an imported verdict file, relative to api/
  source_sha256  text,
  note           text,
  created_by     text NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source_file, target_id)
);
CREATE INDEX IF NOT EXISTS aip_verify_campaigns_target_idx ON aip_verify_campaigns (target_id, checked_at DESC);

CREATE TABLE IF NOT EXISTS aip_verdicts (
  id               bigserial PRIMARY KEY,
  campaign_id      bigint NOT NULL REFERENCES aip_verify_campaigns(id) ON DELETE RESTRICT,
  pid              text,                               -- the item's platform id (obs_records.id, 'lpm:<law>/<provision>', …)
  subject_ref      text NOT NULL,                      -- as the checker named it (a pid, or a name when no id was known)
  field            text NOT NULL,
  verdict          text NOT NULL CHECK (verdict IN ('confirmed','corrected','not_found','contradicted','unreachable','out_of_scope','needs_person')),
  first_verdict    text,                               -- the checker's first verdict before its own re-check, as written
  rechecked        boolean NOT NULL DEFAULT false,
  expected         text,                               -- the stored value checked
  found            text,                               -- what the source says
  source_url       text,
  quote_found      boolean,
  quote_offset     integer,
  document_sha256  text,
  retrieved_at     timestamptz,
  note             text,
  raw              jsonb NOT NULL DEFAULT '{}',        -- the verdict as imported (nothing is lost)
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS aip_verdicts_pid_idx ON aip_verdicts (pid, id);
CREATE INDEX IF NOT EXISTS aip_verdicts_campaign_idx ON aip_verdicts (campaign_id);

CREATE OR REPLACE FUNCTION aip_verdicts_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'aip_verdicts is append-only: record a new verdict (e.g. a re-check) instead of changing or deleting one' USING ERRCODE = 'check_violation';
END $$;
DROP TRIGGER IF EXISTS aip_verdicts_append_only ON aip_verdicts;
CREATE TRIGGER aip_verdicts_append_only BEFORE UPDATE OR DELETE ON aip_verdicts FOR EACH ROW EXECUTE FUNCTION aip_verdicts_append_only();
DROP TRIGGER IF EXISTS aip_verify_campaigns_no_delete ON aip_verify_campaigns;
CREATE TRIGGER aip_verify_campaigns_no_delete BEFORE DELETE ON aip_verify_campaigns FOR EACH ROW EXECUTE FUNCTION aip_verdicts_append_only();

-- Precision = confirmed / decided (decided: confirmed, corrected, contradicted, not_found); Wilson score interval, z = 1.96.
CREATE OR REPLACE VIEW aip_quality_metrics AS
WITH v AS (
  SELECT c.id AS campaign_id, c.target_id, c.kind, c.checker, c.checked_at,
    count(*)::int AS verdicts,
    count(*) FILTER (WHERE d.verdict IN ('confirmed','corrected','contradicted','not_found'))::int AS decided,
    count(*) FILTER (WHERE d.verdict = 'confirmed')::int AS confirmed,
    count(*) FILTER (WHERE d.verdict = 'needs_person')::int AS needs_person,
    count(*) FILTER (WHERE d.verdict = 'unreachable')::int AS unreachable,
    count(*) FILTER (WHERE d.quote_found IS NOT NULL)::int AS quote_checked,
    count(*) FILTER (WHERE d.quote_found)::int AS quote_found
  FROM aip_verify_campaigns c LEFT JOIN aip_verdicts d ON d.campaign_id = c.id
  GROUP BY c.id
), p AS (
  SELECT v.*, CASE WHEN decided > 0 THEN confirmed::numeric / decided END AS precision FROM v
)
SELECT p.campaign_id, p.target_id, p.kind, p.checker, p.checked_at, p.verdicts, p.decided, p.confirmed, p.needs_person, p.unreachable,
  round(p.precision, 4) AS precision,
  CASE WHEN p.decided > 0 THEN round(((p.precision + 1.9208 / p.decided - 1.96 * sqrt((p.precision * (1 - p.precision) + 0.9604 / p.decided) / p.decided)) / (1 + 3.8416 / p.decided))::numeric, 4) END AS precision_ci_low,
  CASE WHEN p.decided > 0 THEN round(((p.precision + 1.9208 / p.decided + 1.96 * sqrt((p.precision * (1 - p.precision) + 0.9604 / p.decided) / p.decided)) / (1 + 3.8416 / p.decided))::numeric, 4) END AS precision_ci_high,
  CASE WHEN p.quote_checked > 0 THEN round(p.quote_found::numeric / p.quote_checked, 4) END AS quote_found_rate,
  CASE WHEN p.verdicts > 0 THEN round(1 - p.unreachable::numeric / p.verdicts, 4) END AS reachability,
  t.min_precision,
  (t.min_precision IS NULL OR (p.precision IS NOT NULL AND p.precision >= t.min_precision AND p.decided >= 20)) AS passes
FROM p JOIN aip_targets t ON t.id = p.target_id;
