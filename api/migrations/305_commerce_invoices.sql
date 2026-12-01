-- aipolicy 2.0 Phase 6, part 5 of 6: manual invoices for institutions and refunds (docs/COMMERCE.md §7, §10).
--
-- Institutional customers pay by invoice outside Stripe. An invoice is recorded by a Finance or Super Administrator:
--   draft → issued (gets its number, counts as INVOICED) → paid (counts as COLLECTED, on the day it was received)
--   draft/issued → void (with a reason) · issued → written_off (with a reason; never collected)
-- Its amount is fixed once issued; nothing is deleted; every step is in commerce_invoice_events (append-only).
-- commerce_refunds: every refund, of a Stripe payment (from the charge.refunded webhook, idempotent by the provider's
-- refund id) or of a paid invoice (recorded by hand). Collected revenue is always net of refunds in the month they occur.
-- Rollback: DROP TABLE commerce_refunds, commerce_invoice_events, commerce_invoices; DROP SEQUENCE commerce_invoice_number_seq.

CREATE SEQUENCE IF NOT EXISTS commerce_invoice_number_seq;

CREATE TABLE IF NOT EXISTS commerce_invoices (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number             text UNIQUE CHECK (number IS NULL OR number ~ '^AIP-[0-9]{4}-[0-9]{4,6}$'),   -- given when issued
  organisation_id    uuid NOT NULL REFERENCES commerce_organisations(id),
  licence_id         uuid REFERENCES commerce_licences(id),
  deal_id            uuid REFERENCES commerce_deals(id),
  description        text NOT NULL CHECK (char_length(btrim(description)) BETWEEN 2 AND 500),
  amount_usd         numeric(12,2) NOT NULL CHECK (amount_usd > 0),
  service_start      date,
  service_end        date,
  status             text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','issued','paid','void','written_off')),
  issued_on          date,
  due_on             date,
  paid_on            date,
  paid_amount_usd    numeric(12,2) CHECK (paid_amount_usd IS NULL OR paid_amount_usd > 0),
  payment_reference  text CHECK (payment_reference IS NULL OR length(payment_reference) <= 120),
  closed_reason      text,
  created_by         text NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CHECK (status = 'draft' OR status = 'void' OR (number IS NOT NULL AND issued_on IS NOT NULL)),
  CHECK (status <> 'paid' OR (paid_on IS NOT NULL AND paid_amount_usd IS NOT NULL)),
  CHECK (service_end IS NULL OR service_start IS NULL OR service_end >= service_start)
);
CREATE INDEX IF NOT EXISTS commerce_invoices_org_idx ON commerce_invoices (organisation_id);
CREATE INDEX IF NOT EXISTS commerce_invoices_licence_idx ON commerce_invoices (licence_id) WHERE licence_id IS NOT NULL;

-- The amount, the customer and the number never change once an invoice has been issued; invoices are never deleted.
CREATE OR REPLACE FUNCTION aip_commerce_invoice_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'invoices are voided, never deleted' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF OLD.status <> 'draft' AND (NEW.amount_usd IS DISTINCT FROM OLD.amount_usd OR NEW.organisation_id IS DISTINCT FROM OLD.organisation_id
      OR NEW.number IS DISTINCT FROM OLD.number OR NEW.issued_on IS DISTINCT FROM OLD.issued_on) THEN
    RAISE EXCEPTION 'an issued invoice keeps its amount, customer, number and date' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF OLD.status IN ('void','written_off') AND NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'a voided or written-off invoice stays closed' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS commerce_invoices_guard ON commerce_invoices;
CREATE TRIGGER commerce_invoices_guard BEFORE UPDATE OR DELETE ON commerce_invoices FOR EACH ROW EXECUTE FUNCTION aip_commerce_invoice_guard();

CREATE TABLE IF NOT EXISTS commerce_invoice_events (
  id          bigserial PRIMARY KEY,
  invoice_id  uuid NOT NULL REFERENCES commerce_invoices(id),
  kind        text NOT NULL,   -- created, edited, issued, paid, void, written_off, refunded
  actor       text NOT NULL,
  reason      text,
  detail      jsonb,
  at          timestamptz NOT NULL DEFAULT now()
);
DROP TRIGGER IF EXISTS commerce_invoice_events_append_only ON commerce_invoice_events;
CREATE TRIGGER commerce_invoice_events_append_only BEFORE UPDATE OR DELETE ON commerce_invoice_events FOR EACH ROW EXECUTE FUNCTION aip_commerce_append_only();

CREATE TABLE IF NOT EXISTS commerce_refunds (
  id            bigserial PRIMARY KEY,
  payment_id    bigint REFERENCES subscription_payments(id),
  invoice_id    uuid REFERENCES commerce_invoices(id),
  amount_usd    numeric(12,2) NOT NULL CHECK (amount_usd > 0),
  provider_ref  text UNIQUE,      -- re_… (Stripe) or NULL for a refund recorded by hand
  reason        text,
  actor         text NOT NULL,
  at            timestamptz NOT NULL DEFAULT now(),
  CHECK ((payment_id IS NOT NULL) <> (invoice_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS commerce_refunds_at_idx ON commerce_refunds (at);
DROP TRIGGER IF EXISTS commerce_refunds_append_only ON commerce_refunds;
CREATE TRIGGER commerce_refunds_append_only BEFORE UPDATE OR DELETE ON commerce_refunds FOR EACH ROW EXECUTE FUNCTION aip_commerce_append_only();
