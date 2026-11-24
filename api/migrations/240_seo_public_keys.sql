-- SEO programme WP-2 (docs/SEO-ARCHITECTURE.md §2.1, §2.2): a stable public address key for Law & Standards records,
-- and the table of permanent redirects between public keys.
--
-- intel_records.public_key: lower-case words of the title and the country code ("artificial-intelligence-act-eu"),
-- given once, when a record is first published, and never taken away. Incident Map and observatory ids (IM-…, EN-…) are
-- already short and stable, so they need no key of their own (their key is the lower-cased id).
-- If a person changes a key by hand, the old key is recorded in seo_redirects (old → new, a single hop: earlier
-- redirects to the old key are pointed at the new one) and can never be given to another record.

ALTER TABLE intel_records ADD COLUMN IF NOT EXISTS public_key text;
CREATE UNIQUE INDEX IF NOT EXISTS intel_records_public_key ON intel_records (public_key) WHERE public_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS seo_redirects (
  id bigserial PRIMARY KEY,
  dataset text NOT NULL,                  -- 'law-and-standards' (the only dataset with editable keys today)
  from_key text NOT NULL,
  to_key text NOT NULL,
  reason text NOT NULL DEFAULT 'public key changed',
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (from_key <> to_key),
  UNIQUE (dataset, from_key)
);

-- The key a title and country give, made unique among keys in use and keys ever redirected.
CREATE OR REPLACE FUNCTION aip_seo_law_key(p_title text, p_country text, p_id uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  base text := left(trim(both '-' from regexp_replace(aip_fold(coalesce(p_title, '')), '[^a-z0-9]+', '-', 'g')), 80);
  k text;
  i int := 1;
BEGIN
  base := trim(both '-' from base);
  IF base = '' THEN base := 'record'; END IF;
  base := base || '-' || lower(regexp_replace(coalesce(p_country, 'int'), '[^A-Za-z0-9]+', '', 'g'));
  k := base;
  WHILE EXISTS (SELECT 1 FROM intel_records WHERE public_key = k AND id <> p_id)
     OR EXISTS (SELECT 1 FROM seo_redirects WHERE dataset = 'law-and-standards' AND from_key = k) LOOP
    i := i + 1;
    k := base || '-' || i;
  END LOOP;
  RETURN k;
END $$;

CREATE OR REPLACE FUNCTION aip_seo_law_key_trg() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.public_key IS NOT NULL AND NEW.public_key IS DISTINCT FROM OLD.public_key THEN
    IF NEW.public_key IS NULL THEN
      NEW.public_key := OLD.public_key;   -- a key is never taken away
    ELSE
      NEW.public_key := lower(NEW.public_key);
      IF NEW.public_key !~ '^[a-z0-9]+(-[a-z0-9]+)*$' OR length(NEW.public_key) > 120 THEN
        RAISE EXCEPTION 'public_key must be lower-case words joined by hyphens (at most 120 characters)';
      END IF;
      IF EXISTS (SELECT 1 FROM seo_redirects WHERE dataset = 'law-and-standards' AND from_key = NEW.public_key) THEN
        RAISE EXCEPTION 'public_key % was used before and is never reused', NEW.public_key;
      END IF;
      IF NEW.public_key <> OLD.public_key THEN
        UPDATE seo_redirects SET to_key = NEW.public_key WHERE dataset = 'law-and-standards' AND to_key = OLD.public_key;
        INSERT INTO seo_redirects (dataset, from_key, to_key, reason) VALUES ('law-and-standards', OLD.public_key, NEW.public_key, 'public key changed')
          ON CONFLICT (dataset, from_key) DO UPDATE SET to_key = EXCLUDED.to_key;
      END IF;
    END IF;
  ELSIF NEW.public_key IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.public_key IS NULL) THEN
    NEW.public_key := lower(NEW.public_key);
    IF EXISTS (SELECT 1 FROM seo_redirects WHERE dataset = 'law-and-standards' AND from_key = NEW.public_key) THEN
      RAISE EXCEPTION 'public_key % was used before and is never reused', NEW.public_key;
    END IF;
  END IF;
  -- Fixed at first publication.
  IF NEW.public_key IS NULL AND NEW.state = 'published' AND NEW.deleted_at IS NULL THEN
    NEW.public_key := aip_seo_law_key(NEW.title, NEW.country, NEW.id);
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS intel_records_public_key_trg ON intel_records;
CREATE TRIGGER intel_records_public_key_trg BEFORE INSERT OR UPDATE OF public_key, state, deleted_at ON intel_records
  FOR EACH ROW EXECUTE FUNCTION aip_seo_law_key_trg();

-- Records already published: in order of publication, so the earliest record keeps the plain key.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT id, title, country FROM intel_records WHERE state = 'published' AND deleted_at IS NULL AND public_key IS NULL ORDER BY published_at NULLS LAST, created_at, id LOOP
    UPDATE intel_records SET public_key = aip_seo_law_key(r.title, r.country, r.id) WHERE id = r.id;
  END LOOP;
END $$;
