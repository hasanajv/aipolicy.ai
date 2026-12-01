-- aipolicy 2.0 Phase 6, part 6 of 6: revenue snapshots (docs/COMMERCE.md §11).
--
-- Revenue figures are always computed live from the payments, refunds, invoices, licences and subscriptions
-- (api/src/commerce/revenue.ts) and keep ACTUAL (collected), CONTRACTED, INVOICED and PROJECTED apart. A Finance or Super
-- Administrator can freeze a month's figures as a snapshot (e.g. after the month closes), for reporting that does not
-- move when a late refund arrives. Snapshots are append-only; a later snapshot of the same month supersedes the earlier
-- one in the list but never replaces it.
-- Rollback: DROP TABLE commerce_revenue_snapshots.

CREATE TABLE IF NOT EXISTS commerce_revenue_snapshots (
  id           bigserial PRIMARY KEY,
  period       text NOT NULL CHECK (period ~ '^\d{4}-\d{2}$'),
  figures      jsonb NOT NULL,
  note         text,
  taken_by     text NOT NULL,
  taken_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS commerce_revenue_snapshots_period_idx ON commerce_revenue_snapshots (period, taken_at DESC);
DROP TRIGGER IF EXISTS commerce_revenue_snapshots_append_only ON commerce_revenue_snapshots;
CREATE TRIGGER commerce_revenue_snapshots_append_only BEFORE UPDATE OR DELETE ON commerce_revenue_snapshots FOR EACH ROW EXECUTE FUNCTION aip_commerce_append_only();
