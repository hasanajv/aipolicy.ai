-- aipolicy 2.0 Phase 6, part 3 of 6: CRM — customers (organisations and individuals), contacts, notes and the deal
-- pipeline for institutional deals and advisory, training and research services (docs/COMMERCE.md §8).
--
-- Minimum personal data: an organisation's name, segment, country and e-mail domain; a contact's name, role and an
-- optional work e-mail address. A contact can be ERASED (name and address blanked, erased_at set) on request; the row
-- itself stays so the history keeps its shape. Notes and deal stage changes are append-only. Nothing is deleted.
--
-- Advisory firewall (CLAUDE.md rule 8): the CRM holds no Bias Registry case, no unpublished research and no firewall
-- register entry, and has no foreign key to any of them. An advisory deal links to its Advisory engagement only to read
-- the engagement's stage and whether its independence review is cleared (never the reason or the register's names); it
-- cannot be marked won before that review is cleared. Advisors have no access to the CRM (permissions.ts).
-- Rollback: DROP TABLE commerce_deal_events, commerce_deals, commerce_notes, commerce_contacts, commerce_organisations.

CREATE TABLE IF NOT EXISTS commerce_organisations (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name               text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 200),
  kind               text NOT NULL DEFAULT 'organisation' CHECK (kind IN ('organisation','individual')),
  segment            text NOT NULL CHECK (segment IN ('individual','professional','academic','institutional','enterprise','government','international_org','civil_society','company')),
  country            text CHECK (country IS NULL OR country ~ '^[A-Z]{2}$'),
  domain             text CHECK (domain IS NULL OR domain ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'),
  billing_customer_id uuid REFERENCES commerce_billing_customers(id),
  renewal_owner      text,
  created_by         text NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  archived_at        timestamptz
);
CREATE INDEX IF NOT EXISTS commerce_organisations_name_idx ON commerce_organisations (lower(name));

CREATE TABLE IF NOT EXISTS commerce_contacts (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id  uuid NOT NULL REFERENCES commerce_organisations(id),
  name             text CHECK (name IS NULL OR char_length(btrim(name)) BETWEEN 1 AND 160),
  role             text CHECK (role IS NULL OR length(role) <= 120),
  email            text CHECK (email IS NULL OR (length(email) <= 254 AND email ~ '^[^@\s]+@[^@\s]+$')),
  created_by       text NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  erased_at        timestamptz,
  CHECK (erased_at IS NULL OR (name IS NULL AND email IS NULL))
);
CREATE INDEX IF NOT EXISTS commerce_contacts_org_idx ON commerce_contacts (organisation_id);

CREATE TABLE IF NOT EXISTS commerce_deals (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organisation_id   uuid NOT NULL REFERENCES commerce_organisations(id),
  title             text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 200),
  service           text NOT NULL CHECK (service IN ('institutional_subscription','enterprise','data_licence','api_access','training','research_service','advisory','sponsorship','report')),
  stage             text NOT NULL DEFAULT 'lead' CHECK (stage IN ('lead','qualified','proposal','negotiation','won','lost')),
  value_usd         numeric(12,2) CHECK (value_usd IS NULL OR value_usd >= 0),   -- estimated before won; contracted once won
  probability_pct   integer CHECK (probability_pct IS NULL OR probability_pct BETWEEN 0 AND 100),
  expected_close    date,
  engagement_id     uuid REFERENCES engagements(id),      -- advisory deals: the Advisory engagement (stage and cleared/not cleared only)
  owner_name        text,
  created_by        text NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  closed_at         timestamptz
);
CREATE INDEX IF NOT EXISTS commerce_deals_org_idx ON commerce_deals (organisation_id);
CREATE INDEX IF NOT EXISTS commerce_deals_stage_idx ON commerce_deals (stage);

CREATE TABLE IF NOT EXISTS commerce_deal_events (
  id          bigserial PRIMARY KEY,
  deal_id     uuid NOT NULL REFERENCES commerce_deals(id),
  from_stage  text,
  to_stage    text,
  actor       text NOT NULL,
  reason      text,
  at          timestamptz NOT NULL DEFAULT now()
);
DROP TRIGGER IF EXISTS commerce_deal_events_append_only ON commerce_deal_events;
CREATE TRIGGER commerce_deal_events_append_only BEFORE UPDATE OR DELETE ON commerce_deal_events FOR EACH ROW EXECUTE FUNCTION aip_commerce_append_only();

CREATE TABLE IF NOT EXISTS commerce_notes (
  id               bigserial PRIMARY KEY,
  organisation_id  uuid NOT NULL REFERENCES commerce_organisations(id),
  deal_id          uuid REFERENCES commerce_deals(id),
  kind             text NOT NULL DEFAULT 'note' CHECK (kind IN ('note','call','email','meeting','renewal')),
  body             text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 4000),
  author           text NOT NULL,
  at               timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS commerce_notes_org_idx ON commerce_notes (organisation_id, at DESC);
DROP TRIGGER IF EXISTS commerce_notes_append_only ON commerce_notes;
CREATE TRIGGER commerce_notes_append_only BEFORE UPDATE OR DELETE ON commerce_notes FOR EACH ROW EXECUTE FUNCTION aip_commerce_append_only();

DROP TRIGGER IF EXISTS commerce_organisations_no_delete ON commerce_organisations;
CREATE TRIGGER commerce_organisations_no_delete BEFORE DELETE ON commerce_organisations FOR EACH ROW EXECUTE FUNCTION aip_commerce_no_delete();
DROP TRIGGER IF EXISTS commerce_contacts_no_delete ON commerce_contacts;
CREATE TRIGGER commerce_contacts_no_delete BEFORE DELETE ON commerce_contacts FOR EACH ROW EXECUTE FUNCTION aip_commerce_no_delete();
DROP TRIGGER IF EXISTS commerce_deals_no_delete ON commerce_deals;
CREATE TRIGGER commerce_deals_no_delete BEFORE DELETE ON commerce_deals FOR EACH ROW EXECUTE FUNCTION aip_commerce_no_delete();
