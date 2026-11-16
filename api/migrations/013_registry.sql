-- Registry v3: triage, analyst coding and organisation matching.
--   * priority / flags are computed from the coded answers when a report arrives (never from free text,
--     except the yes/no "the text seems to contain identifiers" flag).
--   * org_key is a keyed hash of the normalised organisation name: reports about the same organisation can be
--     grouped without decrypting the name. Useless without the server secret.
ALTER TABLE reports ADD COLUMN IF NOT EXISTS priority smallint NOT NULL DEFAULT 0;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS flags text[] NOT NULL DEFAULT '{}';
ALTER TABLE reports ADD COLUMN IF NOT EXISTS org_key text;
CREATE INDEX IF NOT EXISTS reports_priority_idx ON reports (priority DESC, submitted_on DESC);
CREATE INDEX IF NOT EXISTS reports_org_key_idx ON reports (org_key) WHERE org_key IS NOT NULL;
UPDATE reports SET priority = GREATEST(severity - 1, 0) WHERE priority = 0;

-- The analyst's coding of a report: how far it is verified, what it is about, how it relates to others.
CREATE TABLE IF NOT EXISTS report_coding (
  report_id     uuid PRIMARY KEY REFERENCES reports(id) ON DELETE CASCADE,
  verification  text NOT NULL DEFAULT 'unverified' CHECK (verification IN ('unverified','plausible','corroborated','verified','not_credible')),
  ai_role       text NOT NULL DEFAULT 'unknown' CHECK (ai_role IN ('unknown','likely','confirmed','not_ai')),
  frameworks    text[] NOT NULL DEFAULT '{}',
  tags          text[] NOT NULL DEFAULT '{}',
  duplicate_of  uuid REFERENCES reports(id) ON DELETE SET NULL,
  summary_enc   bytea,          -- analyst's de-identified one-paragraph summary, encrypted like the story
  updated_by    text,
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS report_coding_verification_idx ON report_coding (verification);
